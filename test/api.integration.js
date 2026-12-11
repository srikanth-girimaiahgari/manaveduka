const { randomInt } = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../data/catalog.json');

const base = process.env.TEST_BASE_URL ?? 'http://localhost:3000';
const vendor = catalog[0];
const packageName = vendor.packages[0].name;
const phone = '600' + randomInt(1000000, 10000000);
const eventDate = randomInt(2100, 9900) + '-04-17';

test('session, profile, wishlist and bookings persist across sign-in', async () => {
  async function request(path, status, { method, body, cookie } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
      body: body && JSON.stringify(body)
    });
    const json = await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    return { json, session: response.headers.get('set-cookie') };
  }

  await request('/health', 200);
  await request('/api/me', 401);
  const credentials = { phone, name: 'Integration Fixture', otp: '5387' };
  await request('/api/login', 400, { method: 'POST', body: { ...credentials, otp: '1234' } });
  const registered = await request('/api/login', 200, { method: 'POST', body: credentials });
  assert.match(registered.session, /HttpOnly/i);
  assert.match(registered.session, /SameSite=Strict/i);
  const cookie = registered.session.split(';')[0];
  const initial = await request('/api/me', 200, { cookie });
  assert.equal(initial.json.name, credentials.name);
  const profile = { name: 'Updated Fixture', email: 'integration@example.invalid', location: 'Balkonda', language: 'Telugu' };
  await request('/api/me', 200, { method: 'PUT', cookie, body: profile });

  await request('/api/wishlist', 200, { method: 'POST', cookie, body: { vendor: vendor.name } });
  await request('/api/wishlist', 200, { method: 'POST', cookie, body: { vendor: vendor.name } });
  const availability = '/api/availability?' + new URLSearchParams({ vendor: vendor.name, date: eventDate });
  assert.equal((await request(availability, 200)).json.available, true);
  const body = {
    vendor: vendor.name, package: packageName, date: eventDate, time: '09:30', address: 'Synthetic venue',
    customerName: profile.name, contactPhone: phone, eventType: 'Reception'
  };
  await request('/api/bookings', 400, { method: 'POST', cookie, body: { ...body, date: '2100-02-30' } });
  const booked = await request('/api/bookings', 201, { method: 'POST', cookie, body });
  assert.equal(booked.json.total, vendor.packages[0].price * 1.01);
  assert.equal(booked.json.event_type, 'Reception');
  await request('/api/bookings', 409, { method: 'POST', cookie, body });
  assert.equal((await request(availability, 200)).json.available, false);

  const loggedIn = await request('/api/login', 200, { method: 'POST', body: { phone, otp: '5387' } });
  const freshCookie = loggedIn.session.split(';')[0];
  assert.notEqual(cookie, freshCookie);
  const restored = await request('/api/me', 200, { cookie: freshCookie });
  for (const [key, value] of Object.entries(profile)) assert.equal(restored.json[key], value);
  assert.deepEqual((await request('/api/wishlist', 200, { cookie: freshCookie })).json, [vendor.category + '|' + vendor.name]);
  assert.equal((await request('/api/bookings', 200, { cookie: freshCookie })).json[0].id, booked.json.id);
  await request('/api/logout', 200, { method: 'POST', cookie: freshCookie });
  await request('/api/me', 401, { cookie: freshCookie });
});
