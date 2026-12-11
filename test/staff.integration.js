const assert = require('node:assert/strict');
const { randomBytes, randomInt } = require('node:crypto');
const fs = require('node:fs');
const test = require('node:test');
const { Pool } = require('pg');
const { provisionAccount } = require('./server/staff-credentials');
const { hash } = require('./server/server');

const db = new Pool();
const base = 'http://127.0.0.1:3000';

async function request(path, status, { method = 'GET', body, cookie, origin } = {}) {
  const binary = Buffer.isBuffer(body);
  const response = await fetch(base + path, {
    method,
    redirect: 'manual',
    headers: {
      ...(body && { 'Content-Type': binary ? 'image/jpeg' : 'application/json' }),
      ...(cookie && { Cookie: cookie }),
      ...(origin && { Origin: origin })
    },
    body: binary ? body : body && JSON.stringify(body)
  });
  assert.equal(response.status, status, `${method} ${path}: ${response.status}`);
  return response;
}

test('staff sign-in isolates all roles, accounts, and revoked sessions', async t => {
  const suffix = randomBytes(8).toString('hex');
  const password = randomBytes(24).toString('base64url');
  const accounts = [];
  const phone = '600' + randomInt(1000000, 10000000);
  const scopes = ['vendor', 'admin', 'vendor-registration'].flatMap(role =>
    ['127.0.0.1', '::ffff:127.0.0.1'].map(ip => hash(`${role}|${ip}`)));
  t.after(async () => {
    try {
      await db.query('DELETE FROM staff_sessions WHERE account_id = ANY($1::integer[])', [accounts.map(item => item.id)]);
      await db.query('DELETE FROM staff_accounts WHERE id = ANY($1::integer[])', [accounts.map(item => item.id)]);
      await db.query('DELETE FROM sessions WHERE customer_id IN (SELECT id FROM customers WHERE phone = $1)', [phone]);
      await db.query('DELETE FROM customers WHERE phone = $1', [phone]);
      await db.query('DELETE FROM staff_login_limits WHERE scope = ANY($1::text[])', [scopes]);
    } finally {
      await db.end();
    }
  });
  await db.query('DELETE FROM staff_login_limits WHERE scope = ANY($1::text[])', [scopes]);

  assert.equal((await request('/vendor/dashboard', 302)).headers.get('location'), '/vendor/login');
  assert.equal((await request('/admin/dashboard', 302)).headers.get('location'), '/admin/login');
  await request('/api/vendor/me', 401);
  await request('/api/admin/register', 401, { method: 'POST', body: { role: 'admin' } });
  await request('/admin/register', 404);
  await request('/api/vendor/login', 403, {
    method: 'POST', body: { email: 'vendor@example.invalid', password }, origin: 'https://other.example.invalid'
  });
  const registration = { email: `first-${suffix}@example.invalid`, password, confirmPassword: password };
  const register = (body, status) => request('/api/vendor/register', status, { method: 'POST', body });
  await register({ ...registration, role: 'admin' }, 400);
  await register({ ...registration, confirmPassword: 'Different password' }, 400);
  const registered = await register(registration, 201);
  assert.equal(registered.headers.get('set-cookie'), null);
  accounts.push(await registered.json());
  assert.equal(accounts[0].role, 'vendor');
  await register(registration, 409);
  for (const [role, name] of [['vendor', 'second'], ['admin', 'operator']]) {
    accounts.push(await provisionAccount(db, role, `${name}-${suffix}@example.invalid`, password));
  }
  const [first, second, admin] = accounts;
  await assert.rejects(provisionAccount(db, 'admin', admin.email, password), /already exists/);
  const getCookie = response => response.headers.get('set-cookie').split(';')[0];
  async function signIn(account, suppliedRole = account.role) {
    const response = await request(`/api/${account.role}/login`, 200, {
      method: 'POST', body: { email: account.email, password, role: suppliedRole }
    });
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/i);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { ...account, hasPhoto: false });
    return getCookie(response);
  }
  for (const email of [first.email, admin.email, 'unknown@example.invalid']) {
    const response = await request('/api/vendor/login', 401, {
      method: 'POST', body: { email, password: email === admin.email ? password : password + 'wrong' }
    });
    assert.deepEqual(await response.json(), { error: 'INVALID_CREDENTIALS' });
  }
  const firstCookie = await signIn(first, 'admin');
  const secondCookie = await signIn(second);
  const adminCookie = await signIn(admin);
  const customerCookie = getCookie(await request('/api/login', 200, {
    method: 'POST', body: { phone, name: 'Role Test Customer', otp: '5387' }
  }));
  await request('/api/admin/me', 403, { cookie: firstCookie });
  await request('/api/vendor/me', 403, { cookie: adminCookie });
  await request('/api/vendor/me', 401, { cookie: customerCookie });
  await request('/api/admin/me', 401, { cookie: customerCookie });
  await request('/api/bookings', 401, { cookie: firstCookie });
  await request('/api/me', 401, { cookie: adminCookie });
  await request('/vendor/dashboard', 200, { cookie: firstCookie });
  await request('/admin/dashboard', 200, { cookie: adminCookie });
  await request('/admin/dashboard', 302, { cookie: firstCookie });
  assert.deepEqual(await (await request(`/api/vendor/me?id=${second.id}`, 200, { cookie: firstCookie })).json(), { ...first, hasPhoto: false });
  assert.deepEqual(await (await request('/api/vendor/me', 200, { cookie: secondCookie })).json(), { ...second, hasPhoto: false });
  assert.deepEqual(await (await request('/api/admin/me', 200, { cookie: adminCookie })).json(), { ...admin, hasPhoto: false });
  const photo = fs.readFileSync('./public/portfolio/fresh15.jpg');
  for (const [endpoint, cookie] of [['/api/vendor/me/photo', firstCookie], ['/api/admin/me/photo', adminCookie], ['/api/me/photo', customerCookie]]) {
    await request(endpoint, 401);
    await request(endpoint, 403, { method: 'PUT', cookie, body: photo, origin: 'https://other.example.invalid' });
    await request(endpoint, 400, { method: 'PUT', cookie, body: Buffer.from('<svg/>') });
    await request(endpoint, 413, { method: 'PUT', cookie, body: Buffer.alloc(524289) });
    await request(endpoint, 200, { method: 'PUT', cookie, body: photo });
    const storedPhoto = await request(endpoint, 200, { cookie });
    assert.equal(storedPhoto.headers.get('content-type'), 'image/jpeg');
    assert.equal(storedPhoto.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Buffer.from(await storedPhoto.arrayBuffer()), photo);
    if (cookie === firstCookie) await request(endpoint, 404, { cookie: secondCookie });
    await request(endpoint, 200, { method: 'DELETE', cookie });
    await request(endpoint, 404, { cookie });
  }
  const stored = await db.query('SELECT token FROM staff_sessions WHERE account_id = $1', [first.id]);
  assert.equal(stored.rows[0].token, hash(firstCookie.split('=')[1]));
  await db.query('UPDATE staff_sessions SET expires_at = now() - interval \'1 second\' WHERE account_id = $1', [second.id]);
  await request('/api/vendor/me', 401, { cookie: secondCookie });
  await db.query('UPDATE staff_accounts SET active = false WHERE id = $1', [admin.id]);
  await request('/api/admin/me', 401, { cookie: adminCookie });
  await request('/api/vendor/logout', 200, { method: 'POST', cookie: firstCookie });
  await request('/api/vendor/me', 401, { cookie: firstCookie });
  for (let attempt = 1; attempt < 15; attempt++) {
    await request('/api/admin/login', 401, { method: 'POST', body: {} });
  }
  const limited = await request('/api/admin/login', 429, { method: 'POST', body: {} });
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
