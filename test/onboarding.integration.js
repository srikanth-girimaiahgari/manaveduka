const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const test = require('node:test');
const { Pool } = require('pg');
const { provisionAccount } = require('./server/staff-credentials');
const { hash } = require('./server/server');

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
  let customerId;
  const testScopes = ['vendor', 'admin'].flatMap(role =>
    ['127.0.0.1', '::ffff:127.0.0.1'].map(ip => hash(`${role}|${ip}`)));
  t.after(async () => {
    try {
      if (customerId) {
        await db.query('DELETE FROM bookings WHERE customer_id = $1', [customerId]);
        await db.query('DELETE FROM wishlist WHERE customer_id = $1', [customerId]);
        await db.query('DELETE FROM sessions WHERE customer_id = $1', [customerId]);
        await db.query('DELETE FROM customers WHERE id = $1', [customerId]);
      }
      await db.query('DELETE FROM vendor_blocked_dates WHERE account_id = ANY($1::integer[])', [ids]);
      await db.query('DELETE FROM vendor_media WHERE account_id = ANY($1::integer[])', [ids]);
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
  const jpeg = fs.readFileSync('./public/portfolio/fresh15.jpg');
  const upload = await fetch(base + '/api/vendor/media', {
    method: 'POST', headers: { Cookie: vendor.cookie, 'Content-Type': 'image/jpeg' }, body: jpeg
  });
  assert.equal(upload.status, 201);
  const { url: uploadedPhoto } = await upload.json();
  const viewPhoto = cookie => fetch(base + uploadedPhoto, { headers: cookie ? { Cookie: cookie } : {} });
  assert.equal((await viewPhoto()).status, 404);
  assert.equal((await viewPhoto(second.cookie)).status, 404);
  assert.equal((await viewPhoto(vendor.cookie)).status, 200);
  assert.equal((await viewPhoto(admin.cookie)).status, 200);
  const businessName = `Onboarding Fixture ${key}`;
  const profile = {
    businessName, ownerName: 'Private Owner', phone: '6000000000', address: 'Private Address',
    state: 'Telangana', district: 'Nizamabad', city: 'Armoor', serviceAreas: ['Armoor', 'Nizamabad'],
    categories: ['Reels Makers', 'Photographers'], startingPrice: 4500, experience: 2,
    description: 'Event coverage and edited reels.', instagram: 'https://www.instagram.com/example/',
    portfolio: ['https://example.invalid/portfolio'], logo: uploadedPhoto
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
  await request(applicationUrl, 400, { method: 'PUT', body: { profile, version: 0 }, cookie: second.cookie });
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
  assert.deepEqual(Buffer.from(await (await viewPhoto()).arrayBuffer()), jpeg);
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
  assert.equal((await viewPhoto()).status, 404);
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

  const editOwn = (cookie, version, status, logo = uploadedPhoto) => request('/api/vendor/listing', status, {
    method: 'PUT', cookie, body: {
      version, profile: { ...profile, logo, businessName: businessName + ' Studio', onlinePrice: 6500,
        portfolio: ['https://example.invalid/latest.jpg'] }
    }
  });
  await editOwn(second.cookie, restored.version, 400);
  await editOwn(second.cookie, restored.version, 409, '');
  await editOwn(vendor.cookie, edited.version, 409);
  await editOwn(vendor.cookie, restored.version, 200);
  const updatedCatalog = (await request('/api/vendors', 200)).json;
  const updatedListing = updatedCatalog.find(item => item.listingId === listings[0].listingId);
  assert.equal(updatedListing.name, businessName + ' Studio');
  assert.deepEqual(updatedListing.portfolio, ['https://example.invalid/latest.jpg']);
  assert.equal(updatedListing.packages[0].price, 6500);
  const overview = (await request('/api/admin/overview', 200, { cookie: admin.cookie })).json;
  assert.ok(overview.live >= 1);
  await request('/api/admin/overview', 403, { cookie: vendor.cookie });

  const token = randomBytes(32).toString('hex');
  const { rows: [customer] } = await db.query(
    "INSERT INTO customers (phone, name) VALUES ($1, 'Calendar Fixture') RETURNING id", ['fixture-' + key]);
  customerId = customer.id;
  await db.query('INSERT INTO sessions (token, customer_id) VALUES ($1, $2)', [hash(token), customerId]);
  const cookie = 'mv_session=' + token;
  const vendorKey = 'listing:' + updatedListing.listingId;
  const date = new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);
  const raceDate = new Date(Date.now() + 86400000 * 31).toISOString().slice(0, 10);
  const availability = date => '/api/availability?' + new URLSearchParams({ vendor: vendorKey, date });
  const calendar = '/api/vendor/calendar';
  const changeDate = (date, blocked, status, account = vendor) =>
    request(calendar, status, { method: 'PUT', cookie: account.cookie, body: { date, blocked } });
  const book = (date, price, status) => request('/api/bookings', status, {
    method: 'POST', cookie, body: { vendor: vendorKey, package: updatedListing.packages[0].name, price, date,
      time: '10:00', address: 'Fixture Address', contactPhone: '6000000000', eventType: 'Birthday' }
  });
  await request(calendar, 404, { cookie: second.cookie });
  await request(calendar + '?month=2027-13', 400, { cookie: vendor.cookie });
  await changeDate('2024-02-30', true, 400);
  await changeDate(date, true, 409, second);
  await changeDate(date, true, 200);
  assert.equal((await request(availability(date), 200)).json.available, false);
  await book(date, 6500, 409);
  await changeDate(date, false, 200);
  assert.equal((await request(availability(date), 200)).json.available, true);
  await book(date, 6400, 409);
  const booking = (await book(date, 6500, 201)).json;
  assert.equal(booking.total, 6500);
  assert.equal(booking.vendor, updatedListing.name);
  const vendorMetrics = (await request('/api/vendor/overview', 200, { cookie: vendor.cookie })).json;
  assert.equal(vendorMetrics.monthBookings, 1);
  assert.equal(vendorMetrics.weekBookings, 1);
  assert.equal(vendorMetrics.monthValue, '6500');
  assert.equal(vendorMetrics.weekValue, '6500');
  const adminMetrics = (await request('/api/admin/overview', 200, { cookie: admin.cookie })).json;
  const reels = adminMetrics.services.find(item => item.category === 'Reels Makers');
  assert.ok(reels.count >= 1 && reels.total >= reels.count);
  assert.equal(adminMetrics.totalFees, '0');
  await changeDate(date, true, 409);
  const month = '?month=' + date.slice(0, 7);
  const ownCalendar = (await request(calendar + month, 200, { cookie: vendor.cookie })).json;
  assert.equal(ownCalendar.days.find(day => day.booking_id === booking.id).address, 'Fixture Address');
  const adminCalendar = (await request(directoryPath + '/calendar' + month, 200, { cookie: admin.cookie })).json;
  assert.equal(adminCalendar.days.find(day => day.booking_id === booking.id).address, null);
  const race = await Promise.all([book(raceDate, 6500, [201, 409]), changeDate(raceDate, true, [200, 409])]);
  assert.equal(race.filter(result => result.status === 409).length, 1);
  await request('/api/wishlist', 200, { method: 'POST', cookie, body: { vendor: vendorKey } });
  assert.deepEqual((await request('/api/wishlist', 200, { cookie })).json, [vendorKey]);
});
