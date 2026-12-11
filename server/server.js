const express = require('express');
const { Pool } = require('pg');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../data/catalog.json');
const { approvedListings, withCalendarTransaction, findBookableVendor, validDate, today } = require('./vendor-onboarding');
const { registerPublicMedia, registerProfilePhoto, sameOrigin } = require('./media-routes');

const app = express();
const db = new Pool(process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {});
const demo = process.env.NODE_ENV === 'development' && process.env.DEMO_MODE === 'true';
const demoOtp = '5387';
const sessionAge = 24 * 60 * 60 * 1000;
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const route = handler => (req, res, next) =>
  Promise.resolve().then(() => handler(req, res, next)).catch(next);
const error = (res, status, code) => res.status(status).json({ error: code });
const validName = value => typeof value === 'string' && value.trim().length >= 2 && value.length <= 100;
const validEmail = value => typeof value === 'string' && value.length <= 254 &&
  (value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
registerPublicMedia(app, db, { route, hash });
app.get('/health', route(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ ok: true });
}));
app.get('/api/config', (req, res) => res.json(demo ? { demo, demoOtp } : { demo }));
app.get('/api/vendors', route(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json([...catalog, ...await approvedListings(db)]);
}));
app.get('/api/availability', route(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { vendor, date } = req.query;
  const listing = await findBookableVendor(db, vendor);
  if (!validDate(date) || !listing?.packages.length || (listing.accountId && date < today())) {
    return error(res, 400, 'INVALID_DATE');
  }
  const result = await db.query(`
    SELECT 1 FROM bookings WHERE vendor = $1 AND event_date = $2
    UNION ALL SELECT 1 FROM vendor_blocked_dates WHERE account_id = $3 AND event_date = $2
  `, [vendor, date, listing.accountId ?? null]);
  res.json({ available: result.rowCount === 0 });
}));

app.post('/api/login', route(async (req, res) => {
  if (!demo) return error(res, 503, 'AUTH_UNAVAILABLE');
  const { phone, name, email = '', otp } = req.body ?? {};
  if (typeof phone !== 'string' || !/^[6-9]\d{9}$/.test(phone)) return error(res, 400, 'INVALID_PHONE');
  if (otp !== demoOtp) return error(res, 400, 'INVALID_OTP');
  if (name !== undefined && (!validName(name) || !validEmail(email))) return error(res, 400, 'INVALID_PROFILE');

  const token = crypto.randomBytes(32).toString('hex');
  const { rows: [customer] } = await db.query(`
    WITH registered AS (
      INSERT INTO customers (phone, name, email)
      SELECT $1, $2, $3 WHERE $2::text IS NOT NULL
      ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
      RETURNING id, phone, name, email, location, language, photo IS NOT NULL AS "hasPhoto"
    ), account AS (
      SELECT * FROM registered
      UNION ALL
      SELECT id, phone, name, email, location, language, photo IS NOT NULL FROM customers
        WHERE phone = $1 AND $2::text IS NULL
    ), session AS (
      INSERT INTO sessions (token, customer_id)
      SELECT $4, id FROM account RETURNING customer_id
    )
    SELECT account.* FROM account JOIN session ON account.id = session.customer_id
  `, [phone, name?.trim() ?? null, email, hash(token)]);
  if (!customer) return error(res, 404, 'ACCOUNT_NOT_FOUND');
  res.cookie('mv_session', token, {
    httpOnly: true, sameSite: 'strict', maxAge: sessionAge,
    secure: process.env.COOKIE_SECURE === 'true'
  }).json({ ok: true, customer });
}));

require('./staff-routes')(app, db, { route, hash, error, demo });

app.use('/api', route(async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const token = (req.headers.cookie || '').match(/(?:^|;\s*)mv_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return error(res, 401, 'SIGN_IN_REQUIRED');
  const { rows: [customer] } = await db.query(`
    SELECT c.id, c.phone, c.name, c.email, c.location, c.language, c.photo IS NOT NULL AS "hasPhoto"
    FROM customers c JOIN sessions s ON c.id = s.customer_id
    WHERE s.token = $1 AND s.created_at > now() - interval '1 day'
  `, [hash(token)]);
  if (!customer) return error(res, 401, 'SIGN_IN_REQUIRED');
  req.user = customer;
  req.sessionToken = hash(token);
  next();
}));

app.post('/api/logout', route(async (req, res) => {
  await db.query('DELETE FROM sessions WHERE token = $1', [req.sessionToken]);
  res.clearCookie('mv_session', {
    httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true'
  }).json({ ok: true });
}));
app.get('/api/me', (req, res) => res.json(req.user));
registerProfilePhoto(app, db, {
  path: '/api/me/photo', role: 'customer', accountId: req => req.user.id, route, error, sameOrigin
});
app.put('/api/me', route(async (req, res) => {
  const { name, email = '', location = '', language } = req.body ?? {};
  if (!validName(name) || !validEmail(email) || typeof location !== 'string' ||
      location.length > 120 || !['English', 'Telugu'].includes(language)) {
    return error(res, 400, 'INVALID_PROFILE');
  }
  const { rows: [customer] } = await db.query(`
    UPDATE customers SET name = $1, email = $2, location = $3, language = $4
    WHERE id = $5 RETURNING id, phone, name, email, location, language, photo IS NOT NULL AS "hasPhoto"
  `, [name.trim(), email, location.trim(), language, req.user.id]);
  res.json({ ok: true, customer });
}));

app.get('/api/wishlist', route(async (req, res) => {
  const result = await db.query('SELECT vendor FROM wishlist WHERE customer_id = $1 ORDER BY vendor', [req.user.id]);
  res.json(result.rows.map(row => row.vendor));
}));
app.post('/api/wishlist', route(async (req, res) => {
  const key = req.body?.vendor;
  const vendor = await findBookableVendor(db, key);
  if (!vendor) return error(res, 400, 'INVALID_VENDOR');
  await db.query('INSERT INTO wishlist (customer_id, vendor) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [req.user.id, vendor.accountId ? key : vendor.category + '|' + vendor.name]);
  res.json({ ok: true });
}));

app.get('/api/bookings', route(async (req, res) => {
  const result = await db.query(`
    SELECT id, COALESCE(vendor_name, vendor) AS vendor, package, event_date::text AS event_date, event_time, address, total, created_at,
      customer_name, contact_phone, event_type
    FROM bookings WHERE customer_id = $1 ORDER BY id DESC
  `, [req.user.id]);
  res.json(result.rows);
}));
app.post('/api/bookings', route(async (req, res) => {
  const b = req.body ?? {};
  const customerName = b.customerName ?? req.user.name;
  const contactPhone = b.contactPhone ?? req.user.phone;
  const eventType = b.eventType ?? 'Wedding';
  if (!validDate(b.date) || typeof b.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(b.time) ||
      typeof b.address !== 'string' || !b.address.trim() || b.address.length > 500 ||
      !validName(customerName) || typeof contactPhone !== 'string' || !/^[6-9]\d{9}$/.test(contactPhone) ||
      !['Wedding', 'Engagement', 'Reception', 'Birthday', 'Anniversary', 'Housewarming',
        'Baby Shower', 'Corporate Event', 'Festival', 'Other'].includes(eventType)) {
    return error(res, 400, 'INVALID_BOOKING');
  }
  const booking = await withCalendarTransaction(db, async client => {
    const vendor = await findBookableVendor(client, b.vendor, true);
    const pkg = vendor?.packages.find(item => item.name === b.package);
    if (!pkg || (vendor.accountId && b.date < today())) return false;
    if (vendor.accountId && b.price !== pkg.price) return 'PRICE_CHANGED';
    const total = vendor.accountId ? pkg.price : pkg.price + Math.round(pkg.price * 0.01);
    const { rows: [created] } = await client.query(`
      INSERT INTO bookings (customer_id, vendor, package, event_date, event_time, address, total,
        customer_name, contact_phone, event_type, vendor_name)
      SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
      WHERE NOT EXISTS (SELECT 1 FROM vendor_blocked_dates WHERE account_id = $12 AND event_date = $4)
      ON CONFLICT (vendor, event_date) DO NOTHING
      RETURNING id, COALESCE(vendor_name, vendor) AS vendor, package, event_date::text AS event_date,
        event_time, address, total, customer_name, contact_phone, event_type
    `, [req.user.id, b.vendor, pkg.name, b.date, b.time, b.address.trim(), total,
      customerName.trim(), contactPhone, eventType, vendor.name, vendor.accountId ?? null]);
    return created;
  });
  if (booking === false) return error(res, 400, 'INVALID_BOOKING');
  if (booking === 'PRICE_CHANGED') return error(res, 409, 'PRICE_CHANGED');
  if (!booking) return error(res, 409, 'DATE_UNAVAILABLE');
  res.status(201).json(booking);
}));

if (demo) require('./dev-reload')(app);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return error(res, 400, 'INVALID_REQUEST');
  if (err.type === 'entity.too.large') return error(res, 413, 'INVALID_REQUEST');
  console.error('Request failed', req.method, err.code ?? err.name);
  error(res, 500, 'SERVER_ERROR');
});

async function start() {
  await db.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('ManaVeduka listening'));
}
if (require.main === module) start().catch(err => {
  console.error('Startup failed', err.code ?? err.name);
  process.exit(1);
});
module.exports = { hash, catalog };
