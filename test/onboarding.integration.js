const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const test = require('node:test');
const { Pool } = require('pg');
const { provisionAccount } = require('./staff-credentials');
const { hash } = require('./server');

const db = new Pool();
const base = 'http://127.0.0.1:3000';

async function request(path, status, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie })
    },
    body: body && JSON.stringify(body)
  });
  const json = await response.json();
  assert.ok([status].flat().includes(response.status), `${method} ${path}: ${response.status} ${JSON.stringify(json)}`);
  return { json, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

test('vendors own their applications and only approved listings become public', async t => {
  const key = randomBytes(8).toString('hex');
  const password = randomBytes(24).toString('base64url');
  const ids = [];
  const testScopes = ['vendor', 'admin'].flatMap(role =>
    ['127.0.0.1', '::ffff:127.0.0.1'].map(ip => hash(`${role}|${ip}`)));
  t.after(async () => {
    try {
      await db.query('DELETE FROM vendor_review_events WHERE account_id = ANY($1::integer[])', [ids]);
      await db.query('DELETE FROM vendor_applications WHERE account_id = ANY($1::integer[])', [ids]);
      await db.query('DELETE FROM staff_sessions WHERE account_id = ANY($1::integer[])', [ids]);
      await db.query('DELETE FROM staff_accounts WHERE id = ANY($1::integer[])', [ids]);
      await db.query('DELETE FROM staff_login_limits WHERE scope = ANY($1::text[])', [testScopes]);
    } finally {
      await db.end();
    }
  });
  await db.query('DELETE FROM staff_login_limits WHERE scope = ANY($1::text[])', [testScopes]);

  async function create(role, label) {
    const email = `${label}-${key}@example.invalid`;
    const account = await provisionAccount(db, role, email, password);
    ids.push(account.id);
    const login = await request(`/api/${role}/login`, 200, { method: 'POST', body: { email, password } });
    return { id: account.id, cookie: login.cookie };
  }

  const vendor = await create('vendor', 'vendor');
  const second = await create('vendor', 'second');
  const admin = await create('admin', 'reviewer');
  const businessName = `Onboarding Fixture ${key}`;
  const profile = {
    businessName, ownerName: 'Private Owner', phone: '6000000000', address: 'Private Address',
    state: 'Telangana', district: 'Nizamabad', city: 'Armoor', serviceAreas: ['Armoor', 'Nizamabad'],
    categories: ['Reels Makers', 'Photographers'], startingPrice: 4500, experience: 2,
    description: 'Event coverage and edited reels.', instagram: 'https://www.instagram.com/example/',
    portfolio: ['https://example.invalid/portfolio']
  };
  const applicationUrl = '/api/vendor/application';
  const reviewUrl = `/api/admin/applications/${vendor.id}`;
  const published = async () => (await request('/api/vendors', 200)).json.filter(item => item.name === businessName);
  const save = (version, profile, status = 200) => request(applicationUrl, status, { method: 'PUT', body: { profile, version }, cookie: vendor.cookie });
  const submit = (version, status = 200) => request(applicationUrl + '/submit', status, { method: 'POST', body: { version }, cookie: vendor.cookie });
  const review = (decision, version, status = 200, note = '') =>
    request(reviewUrl + '/review', status, { method: 'POST', body: { decision, version, note }, cookie: admin.cookie });

  await request(applicationUrl, 401);
  await request(applicationUrl, 403, { cookie: admin.cookie });
  await request(reviewUrl, 403, { cookie: vendor.cookie });
  await save(0, { ...profile, portfolio: ['javascript:alert(1)'] }, 400);
  const draft = (await save(0, { businessName })).json;
  assert.equal(draft.status, 'draft');
  await request(reviewUrl, 404, { cookie: admin.cookie });
  await submit(draft.version, 422);
  assert.equal((await request(applicationUrl + `?accountId=${vendor.id}`, 200, { cookie: second.cookie })).json.application, null);
  assert.deepEqual(await published(), []);

  const ready = (await save(draft.version, profile)).json;
  await save(draft.version, profile, 409);
  const submitted = (await submit(ready.version)).json;
  await save(submitted.version, profile, 409);
  assert.deepEqual(await published(), []);
  const queue = (await request('/api/admin/applications?status=submitted', 200, { cookie: admin.cookie })).json;
  assert.ok(queue.applications.some(item => item.account_id === vendor.id));
  await review('needs_info', submitted.version, 400);
  const underReview = (await review('under_review', submitted.version)).json;
  const needsInfo = (await review('needs_info', underReview.version, 200, 'Please update your description.')).json;
  assert.equal((await request(applicationUrl, 200, { cookie: vendor.cookie })).json.application.review_note, 'Please update your description.');
  const updated = (await save(needsInfo.version, { ...profile, description: 'Updated business description' })).json;
  const resubmitted = (await submit(updated.version)).json;
  const rejected = (await review('rejected', resubmitted.version, 200, 'Review requires another update.')).json;
  const fixed = (await save(rejected.version, profile)).json;
  const pending = (await submit(fixed.version)).json;

  await review('approve', pending.version, 400);
  const decisions = await Promise.all([
    review('approved', pending.version, [200, 409]),
    review('approved', pending.version, [200, 409])
  ]);
  assert.deepEqual(decisions.map(result => result.status).sort(), [200, 409]);
  const approved = decisions.find(result => result.status === 200).json;
  await review('rejected', pending.version, 409, 'Stale decision');
  assert.equal(approved.status, 'approved');
  const listings = await published();
  assert.deepEqual(listings.map(item => item.category).sort(), ['Photographers', 'Reels Makers']);
  assert.equal(new Set(listings.map(item => item.listingId)).size, 1);
  for (const item of listings) {
    assert.equal(item.startingPrice, 4500);
    for (const key of ['ownerName', 'phone', 'address', 'account_id', 'email', 'review_note']) {
      assert.equal(Object.hasOwn(item, key), false, key);
    }
  }
  const suspended = (await review('suspended', approved.version, 200, 'Temporarily paused.')).json;
  assert.deepEqual(await published(), []);
  const reactivated = (await review('approved', suspended.version)).json;
  assert.equal((await published()).length, 2);
  const audit = await db.query('SELECT actor_id, to_status FROM vendor_review_events WHERE account_id = $1 ORDER BY id', [vendor.id]);
  assert.deepEqual(audit.rows.map(item => item.to_status),
    ['submitted', 'under_review', 'needs_info', 'submitted', 'rejected', 'submitted', 'approved', 'suspended', 'approved']);
  assert.equal(audit.rows.at(-1).actor_id, admin.id);

  const directoryPath = `/api/admin/vendors/${vendor.id}`;
  await request('/api/admin/vendors', 403, { cookie: vendor.cookie });
  const directory = (await request('/api/admin/vendors?search=' + encodeURIComponent(key), 200, { cookie: admin.cookie })).json;
  assert.deepEqual(directory.vendors.map(item => item.account_id), [vendor.id]);
  const managed = (await request(directoryPath, 200, { cookie: admin.cookie })).json;
  assert.equal(managed.listing.profile.ownerName, undefined);
  const update = (profile, version, status = 200) => request(directoryPath, status, {
    method: 'PUT', cookie: admin.cookie, body: { profile, version, note: 'Reviewed changes.' }
  });
  await update({ ownerName: 'Changed owner' }, reactivated.version, 400);
  const edited = (await update({ startingPrice: 5500 }, reactivated.version)).json;
  await update({ startingPrice: 6000 }, reactivated.version, 409);
  assert.equal((await published())[0].startingPrice, 5500);
  const visibility = (action, version, note, status = 200) => request(directoryPath + '/visibility', status, {
    method: 'POST', cookie: admin.cookie, body: { action, version, note }
  });
  await visibility('archive', edited.version, '', 400);
  const archived = (await visibility('archive', edited.version, 'Business stopped taking requests.')).json;
  assert.ok(archived.archived_at);
  assert.deepEqual(await published(), []);
  await update({ startingPrice: 6000 }, archived.version, 409);
  await review('suspended', archived.version, 409, 'Already archived');
  const archivedList = (await request('/api/admin/vendors?status=archived', 200, { cookie: admin.cookie })).json;
  assert.ok(archivedList.vendors.some(item => item.account_id === vendor.id));
  const restored = (await visibility('restore', archived.version, 'Business reopened.')).json;
  assert.equal(restored.archived_at, null);
  assert.equal((await published()).length, 2);
  const managementHistory = await db.query(
    "SELECT actor_id, action FROM vendor_review_events WHERE account_id = $1 AND action <> 'status_changed' ORDER BY id",
    [vendor.id]);
  assert.deepEqual(managementHistory.rows.map(item => item.action), ['listing_edited', 'listing_archived', 'listing_restored']);
  assert.ok(managementHistory.rows.every(item => item.actor_id === admin.id));
});
