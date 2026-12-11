const catalog = require('../data/catalog.json');
const { isJpeg, jpegBody, vendorMediaPattern } = require('./media-routes');
const { instagramUsername, discoverInstagram, instagramPhoto } = require('./instagram');
const listingKey = /^listing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const onlinePackage = 'Standard event package';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
const validDate = value => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
};

const categories = [...new Set(catalog.map(item => item.category))];
const editable = ['draft', 'needs_info', 'rejected'];
const decisions = {
  under_review: ['submitted'],
  needs_info: ['submitted', 'under_review'],
  approved: ['submitted', 'under_review', 'suspended'],
  rejected: ['submitted', 'under_review'],
  suspended: ['approved']
};
const statuses = ['draft', 'submitted', 'under_review', 'needs_info', 'approved', 'rejected', 'suspended'];
const applicationFields = 'account_id, profile, status, version, review_note, updated_at, archived_at';
const listingStates = ['approved', 'suspended'];
const publicFields = ['businessName', 'city', 'serviceAreas', 'categories', 'description',
  'startingPrice', 'onlinePrice', 'experience', 'instagram', 'website', 'logo', 'portfolio'];
const boundedString = (value, max) => typeof value === 'string' && value.trim().length <= max;

function validLink(value) {
  if (!boundedString(value, 500)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function normalizeProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const clean = {};
  for (const [name, max] of Object.entries({
    ownerName: 100, businessName: 120, phone: 10, address: 350,
    state: 100, district: 100, city: 100, description: 1600,
    website: 500, instagram: 500, logo: 500
  })) {
    const value = input[name] ?? '';
    if (!boundedString(value, max)) return null;
    clean[name] = value.trim();
  }
  if (clean.phone && !/^[6-9]\d{9}$/.test(clean.phone)) return null;
  if (clean.website && !validLink(clean.website)) return null;
  if (clean.logo && !validLink(clean.logo) && !vendorMediaPattern.test(clean.logo)) return null;
  if (clean.instagram && (!validLink(clean.instagram) ||
      !['instagram.com', 'www.instagram.com'].includes(new URL(clean.instagram).hostname))) return null;
  for (const [name, max, valid] of [
    ['categories', categories.length, item => categories.includes(item)],
    ['serviceAreas', 12, item => boundedString(item, 100) && item.trim().length > 0],
    ['portfolio', 8, item => typeof item === 'string' && (validLink(item) || vendorMediaPattern.test(item))]
  ]) {
    const array = input[name] ?? [];
    if (!Array.isArray(array) || array.length > max || !array.every(valid)) return null;
    clean[name] = [...new Set(array.map(item => item.trim()))];
  }
  for (const [name, max] of [['experience', 100], ['startingPrice', 100000000], ['onlinePrice', 100000000]]) {
    const value = input[name] ?? null;
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > max)) return null;
    clean[name] = value;
  }
  if (clean.onlinePrice !== null && (!clean.onlinePrice || clean.onlinePrice < (clean.startingPrice ?? 0))) return null;
  return clean;
}

function complete(profile) {
  return ['ownerName', 'businessName', 'phone', 'address', 'state', 'district', 'city', 'description']
    .every(key => profile[key]) && profile.categories.length > 0 && profile.serviceAreas.length > 0 &&
    profile.experience !== null && profile.startingPrice > 0;
}

function versionNumber(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 2147483647;
}

async function saveWithVendorMedia(db, account, profile, save) {
  const ids = [...new Set([profile.logo, ...profile.portfolio]
    .filter(url => vendorMediaPattern.test(url)).map(url => url.split('/').at(-1)))];
  if (!ids.length) return save(db);
  return withCalendarTransaction(db, async client => {
    await client.query('SELECT id FROM staff_accounts WHERE id = $1 FOR UPDATE', [account]);
    const result = await client.query('SELECT id FROM vendor_media WHERE account_id = $1 AND id = ANY($2::uuid[])', [account, ids]);
    return result.rowCount === ids.length ? save(client) : 'INVALID_IMAGE';
  });
}

async function transition(db, { accountId, actorId, version, target, allowed, note = '' }) {
  const { rows: [application] } = await db.query(`
    WITH prior AS (
      SELECT account_id, status FROM vendor_applications
      WHERE account_id = $1 AND version = $3 AND status = ANY($5::text[]) AND archived_at IS NULL
      FOR UPDATE
    ), changed AS (
      UPDATE vendor_applications a
      SET status = $4, version = a.version + 1, review_note = $6, updated_at = now()
      FROM prior p WHERE a.account_id = p.account_id
      RETURNING a.*, p.status AS previous_status
    ), audit AS (
      INSERT INTO vendor_review_events (account_id, actor_id, from_status, to_status, note)
      SELECT account_id, $2, previous_status, status, $6 FROM changed
    )
    SELECT ${applicationFields} FROM changed
  `, [accountId, actorId, version, target, allowed, note]);
  return application;
}

function saveVendorMedia(db, account, image) {
  return withCalendarTransaction(db, async client => {
    await client.query('SELECT id FROM staff_accounts WHERE id = $1 FOR UPDATE', [account]);
    await client.query(`
      DELETE FROM vendor_media m WHERE account_id = $1 AND created_at < now() - interval '1 day'
        AND NOT EXISTS (SELECT 1 FROM vendor_applications p WHERE p.account_id = m.account_id
          AND (p.profile->>'logo' = '/media/vendor/' || m.id::text
            OR (p.profile->'portfolio') ? ('/media/vendor/' || m.id::text)))
    `, [account]);
    const { rows: [created] } = await client.query(`
      INSERT INTO vendor_media (account_id, image)
      SELECT $1, $2 WHERE (SELECT count(*) FROM vendor_media WHERE account_id = $1) < 28
      RETURNING id
    `, [account, image]);
    return created;
  });
}

function registerVendorOnboarding(app, db, { role, route, error, sameOrigin, allowAttempt }) {
  if (role === 'vendor') {
    const suggestions = new Map();
    app.post('/api/vendor/instagram-import', sameOrigin, route(async (req, res) => {
      const username = instagramUsername(req.body?.instagram);
      if (!username) return error(res, 400, 'INVALID_INSTAGRAM_PROFILE');
      const account = req.staff.account.id;
      const attempt = await allowAttempt(req, 'instagram-discovery:' + account);
      if (attempt.attempts > 15) return error(res, 429, 'INSTAGRAM_BUSY');
      let profile;
      try { profile = await discoverInstagram(username); } catch (err) {
        if (err.message === 'INSTAGRAM_PROFILE_UNAVAILABLE') return error(res, 404, err.message);
        if (err.message === 'INSTAGRAM_BUSY') return error(res, 429, err.message);
        return error(res, 503, err.message === 'INSTAGRAM_NOT_CONFIGURED' ? err.message : 'INSTAGRAM_UNAVAILABLE');
      }
      suggestions.delete(account);
      if (suggestions.size >= 256) suggestions.delete(suggestions.keys().next().value);
      suggestions.set(account, { until: Date.now() + 10 * 60 * 1000, images: new Set([profile.logo, ...profile.photos].filter(Boolean)) });
      res.json(profile);
    }));
    app.post('/api/vendor/instagram-photo', sameOrigin, route(async (req, res) => {
      const account = req.staff.account.id;
      const suggestion = suggestions.get(account);
      const url = req.body?.url;
      if (!suggestion || suggestion.until < Date.now() || !suggestion.images.delete(url)) return error(res, 400, 'INSTAGRAM_IMAGE_EXPIRED');
      let image;
      try { image = await instagramPhoto(url); } catch { }
      if (!isJpeg(image)) return error(res, 422, 'INSTAGRAM_IMAGE_UNAVAILABLE');
      const media = await saveVendorMedia(db, account, image);
      if (!media) return error(res, 409, 'MEDIA_LIMIT');
      res.status(201).json({ url: '/media/vendor/' + media.id });
    }));
    app.get('/api/vendor/overview', route(async (req, res) => {
      const { rows: [metrics] } = await db.query(`
        WITH periods AS (
          SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS month_start,
            date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS week_start
        )
        SELECT count(b.id) FILTER (WHERE b.created_at >= p.month_start)::int AS "monthBookings",
          COALESCE(sum(b.total) FILTER (WHERE b.created_at >= p.month_start), 0)::text AS "monthValue",
          count(b.id) FILTER (WHERE b.created_at >= p.week_start)::int AS "weekBookings",
          COALESCE(sum(b.total) FILTER (WHERE b.created_at >= p.week_start), 0)::text AS "weekValue"
        FROM periods p LEFT JOIN vendor_applications a ON a.account_id = $1
        LEFT JOIN bookings b ON b.vendor = 'listing:' || a.listing_id::text
          AND b.created_at >= LEAST(p.month_start, p.week_start)
      `, [req.staff.account.id]);
      res.json(metrics);
    }));
    app.post('/api/vendor/media', sameOrigin, jpegBody, route(async (req, res) => {
      if (!isJpeg(req.body)) return error(res, 400, 'INVALID_IMAGE');
      const account = req.staff.account.id;
      const media = await saveVendorMedia(db, account, req.body);
      if (!media) return error(res, 409, 'MEDIA_LIMIT');
      res.status(201).json({ url: '/media/vendor/' + media.id });
    }));
    app.get('/api/vendor/application', route(async (req, res) => {
      const { rows: [application] } = await db.query(
        `SELECT ${applicationFields} FROM vendor_applications WHERE account_id = $1`, [req.staff.account.id]);
      res.json({ application: application ?? null, categories });
    }));
    app.put('/api/vendor/application', sameOrigin, route(async (req, res) => {
      const profile = normalizeProfile(req.body?.profile);
      const version = req.body?.version;
      if (!profile || !versionNumber(version)) return error(res, 400, 'INVALID_APPLICATION');
      const id = req.staff.account.id;
      const query = version === 0
        ? `INSERT INTO vendor_applications (account_id, profile) VALUES ($1, $2)
           ON CONFLICT DO NOTHING RETURNING ${applicationFields}`
        : `UPDATE vendor_applications SET profile = $2, version = version + 1, updated_at = now()
           WHERE account_id = $1 AND version = $3 AND status = ANY($4::text[]) RETURNING ${applicationFields}`;
      const application = await saveWithVendorMedia(db, id, profile, async client => {
        const { rows } = await client.query(query, version === 0 ? [id, profile] : [id, profile, version, editable]);
        return rows[0];
      });
      if (application === 'INVALID_IMAGE') return error(res, 400, 'INVALID_IMAGE');
      if (!application) return error(res, 409, 'APPLICATION_CHANGED');
      res.json(application);
    }));
    app.post('/api/vendor/application/submit', sameOrigin, route(async (req, res) => {
      const id = req.staff.account.id;
      const version = req.body?.version;
      if (!versionNumber(version) || version === 0) return error(res, 400, 'INVALID_APPLICATION');
      const { rows: [current] } = await db.query(
        'SELECT profile, status FROM vendor_applications WHERE account_id = $1 AND version = $2', [id, version]);
      if (!current || !editable.includes(current.status)) return error(res, 409, 'APPLICATION_CHANGED');
      if (!complete(current.profile)) return error(res, 422, 'APPLICATION_INCOMPLETE');
      const updated = await transition(db, { accountId: id, actorId: id, version, target: 'submitted', allowed: editable });
      if (!updated) return error(res, 409, 'APPLICATION_CHANGED');
      res.json(updated);
    }));
    app.put('/api/vendor/listing', sameOrigin, route(async (req, res) => {
      const { version, profile } = req.body ?? {};
      if (!versionNumber(version) || version === 0) return error(res, 400, 'INVALID_APPLICATION');
      const clean = normalizeProfile(profile);
      if (!clean || !complete(clean)) return error(res, 400, 'INVALID_APPLICATION');
      const id = req.staff.account.id;
      const updated = await saveWithVendorMedia(db, id, clean, client =>
        manageListing(client, id, id, version, 'vendor_edit', '', clean));
      if (updated === 'INVALID_IMAGE') return error(res, 400, 'INVALID_IMAGE');
      if (!updated) return error(res, 409, 'APPLICATION_CHANGED');
      res.json(updated);
    }));
    app.get('/api/vendor/calendar', route((req, res) =>
      sendCalendar(db, req, res, error, req.staff.account.id)));
    app.put('/api/vendor/calendar', sameOrigin, route(async (req, res) => {
      const { date, blocked } = req.body ?? {};
      if (!validDate(date) || date < today() || typeof blocked !== 'boolean') {
        return error(res, 400, 'INVALID_CALENDAR');
      }
      const id = req.staff.account.id;
      const result = await withCalendarTransaction(db, async client => {
        const { rows: [listing] } = await client.query(`
          SELECT listing_id FROM vendor_applications
          WHERE account_id = $1 AND status = 'approved' AND archived_at IS NULL FOR UPDATE
        `, [id]);
        if (!listing) return 'APPLICATION_CHANGED';
        const booked = await client.query('SELECT 1 FROM bookings WHERE vendor = $1 AND event_date = $2',
          ['listing:' + listing.listing_id, date]);
        if (booked.rowCount) return 'DATE_UNAVAILABLE';
        await client.query(blocked
          ? 'INSERT INTO vendor_blocked_dates (account_id, event_date) VALUES ($1, $2) ON CONFLICT DO NOTHING'
          : 'DELETE FROM vendor_blocked_dates WHERE account_id = $1 AND event_date = $2', [id, date]);
        return null;
      });
      if (result) return error(res, 409, result);
      res.json({ date, blocked });
    }));
    return;
  }

  app.get('/api/admin/overview', route(async (req, res) => {
    const { rows: [counts] } = await db.query(`
      SELECT count(*) FILTER (WHERE status IN ('submitted', 'under_review') AND archived_at IS NULL)::int AS review,
        count(*) FILTER (WHERE status = 'approved' AND archived_at IS NULL AND a.active)::int AS live,
        count(*) FILTER (WHERE status = 'suspended' AND archived_at IS NULL)::int AS suspended,
        count(*) FILTER (WHERE archived_at IS NOT NULL)::int AS archived
      FROM vendor_applications JOIN staff_accounts a ON a.id = account_id
    `);
    const [{ rows: byService }, { rows: [fees] }] = await Promise.all([
      db.query(`
        SELECT service.category, count(*)::int AS total, count(*) FILTER (WHERE p.status = 'approved')::int AS count
        FROM vendor_applications p JOIN staff_accounts a ON a.id = p.account_id AND a.active
        CROSS JOIN LATERAL jsonb_array_elements_text(p.profile->'categories') AS service(category)
        WHERE p.archived_at IS NULL GROUP BY service.category
      `),
      db.query(`
        SELECT COALESCE(sum(collected_platform_fee), 0)::text AS "totalFees",
          COALESCE(sum(collected_platform_fee) FILTER (WHERE created_at >=
            date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'), 0)::text AS "monthFees"
        FROM bookings WHERE collected_platform_fee > 0
      `)
    ]);
    const serviceCounts = new Map(byService.map(item => [item.category, item]));
    res.json({ ...counts, ...fees, services: categories.map(category => serviceCounts.get(category) ?? { category, count: 0, total: 0 }) });
  }));
  app.get('/api/admin/vendors/:id/calendar', route((req, res) => {
    const id = Number(req.params.id);
    if (!versionNumber(id) || id === 0) return error(res, 400, 'INVALID_APPLICATION');
    return sendCalendar(db, req, res, error, id);
  }));

  app.get('/api/admin/applications', route(async (req, res) => {
    const status = req.query.status ?? 'submitted';
    const after = Number(req.query.after ?? 0);
    if (status === 'draft' || !statuses.includes(status) || !versionNumber(after)) return error(res, 400, 'INVALID_APPLICATION');
    const { rows } = await db.query(`
      SELECT account_id, profile->>'businessName' AS business_name, status, updated_at
      FROM vendor_applications WHERE status = $1 AND account_id > $2 AND archived_at IS NULL ORDER BY account_id LIMIT 26
    `, [status, after]);
    res.json({ applications: rows.slice(0, 25), next: rows.length === 26 ? rows[24].account_id : null });
  }));
  app.get('/api/admin/applications/:id', route(async (req, res) => {
    const id = Number(req.params.id);
    if (!versionNumber(id) || id === 0) return error(res, 400, 'INVALID_APPLICATION');
    const { rows: [application] } = await db.query(
      `SELECT ${applicationFields}, a.email FROM vendor_applications
       JOIN staff_accounts a ON a.id = account_id WHERE account_id = $1 AND status <> 'draft'`, [id]);
    if (!application) return error(res, 404, 'APPLICATION_NOT_FOUND');
    const { rows: history } = await db.query(
      'SELECT from_status, to_status, action, note, created_at FROM vendor_review_events WHERE account_id = $1 ORDER BY id DESC LIMIT 30',
      [id]);
    res.json({ application, history });
  }));
  app.post('/api/admin/applications/:id/review', sameOrigin, route(async (req, res) => {
    const id = Number(req.params.id);
    const { decision, version, note = '' } = req.body ?? {};
    if (!versionNumber(id) || id === 0 || !versionNumber(version) || version === 0 ||
        typeof decision !== 'string' || !Object.hasOwn(decisions, decision) || !boundedString(note, 700) ||
        (['needs_info', 'rejected', 'suspended'].includes(decision) && !note.trim())) {
      return error(res, 400, 'INVALID_REVIEW');
    }
    const application = await transition(db, {
      accountId: id, actorId: req.staff.account.id, version, target: decision,
      allowed: decisions[decision], note: note.trim()
    });
    if (!application) return error(res, 409, 'APPLICATION_CHANGED');
    res.json(application);
  }));

  app.get('/api/admin/vendors', route(async (req, res) => {
    const status = req.query.status ?? 'active';
    const after = Number(req.query.after ?? 0);
    const search = req.query.search ?? '';
    if (!['active', 'approved', 'suspended', 'archived'].includes(status) ||
        !versionNumber(after) || !boundedString(search, 120)) return error(res, 400, 'INVALID_APPLICATION');
    const { rows } = await db.query(`
      SELECT account_id, profile->>'businessName' AS business_name, profile->>'city' AS city,
             status, archived_at, updated_at
      FROM vendor_applications
      WHERE status = ANY($4::text[]) AND account_id > $1
        AND CASE WHEN $2 = 'archived' THEN archived_at IS NOT NULL
          ELSE archived_at IS NULL AND ($2 = 'active' OR status = $2) END
        AND strpos(lower(profile->>'businessName'), lower($3)) > 0
      ORDER BY account_id LIMIT 26
    `, [after, status, search.trim(), listingStates]);
    res.json({ vendors: rows.slice(0, 25), next: rows.length === 26 ? rows[24].account_id : null });
  }));

  app.get('/api/admin/vendors/:id', route(async (req, res) => {
    const id = Number(req.params.id);
    if (!versionNumber(id) || id === 0) return error(res, 400, 'INVALID_APPLICATION');
    const { rows: [listing] } = await db.query(
      `SELECT ${applicationFields} FROM vendor_applications WHERE account_id = $1 AND status = ANY($2::text[])`,
      [id, listingStates]);
    if (!listing) return error(res, 404, 'APPLICATION_NOT_FOUND');
    const { rows: history } = await db.query(
      'SELECT from_status, to_status, action, note, created_at FROM vendor_review_events WHERE account_id = $1 ORDER BY id DESC LIMIT 30',
      [id]);
    res.json({ listing: { ...listing, profile: publicProfile(listing.profile) }, categories, history });
  }));

  app.put('/api/admin/vendors/:id', sameOrigin, route(async (req, res) => {
    const id = Number(req.params.id);
    const { version, profile, note } = req.body ?? {};
    if (!validListingChange(id, version, note) || !profile || typeof profile !== 'object' ||
        Array.isArray(profile) || !Object.keys(profile).length ||
        Object.keys(profile).some(key => !publicFields.includes(key))) return error(res, 400, 'INVALID_LISTING_CHANGE');
    const { rows: [current] } = await db.query(`
      SELECT profile FROM vendor_applications
      WHERE account_id = $1 AND version = $2 AND status = ANY($3::text[]) AND archived_at IS NULL
    `, [id, version, listingStates]);
    if (!current) return error(res, 409, 'APPLICATION_CHANGED');
    const updatedProfile = normalizeProfile({ ...current.profile, ...profile });
    if (!updatedProfile || !complete(updatedProfile)) return error(res, 400, 'INVALID_APPLICATION');
    const updated = await saveWithVendorMedia(db, id, updatedProfile, client =>
      manageListing(client, id, req.staff.account.id, version, 'edit', note.trim(), updatedProfile));
    if (updated === 'INVALID_IMAGE') return error(res, 400, 'INVALID_IMAGE');
    if (!updated) return error(res, 409, 'APPLICATION_CHANGED');
    res.json(updated);
  }));

  app.post('/api/admin/vendors/:id/visibility', sameOrigin, route(async (req, res) => {
    const id = Number(req.params.id);
    const { action, version, note } = req.body ?? {};
    if (!['archive', 'restore'].includes(action) || !validListingChange(id, version, note)) {
      return error(res, 400, 'INVALID_LISTING_CHANGE');
    }
    const updated = await manageListing(db, id, req.staff.account.id, version, action, note.trim());
    if (!updated) return error(res, 409, 'APPLICATION_CHANGED');
    res.json(updated);
  }));
}

function publicProfile(profile) {
  return Object.fromEntries(publicFields.map(key => [key, profile[key]]));
}

function validListingChange(id, version, note) {
  return versionNumber(id) && id > 0 && versionNumber(version) && version > 0 &&
    boundedString(note, 700) && Boolean(note.trim());
}

async function manageListing(db, id, actor, version, action, note, profile = null) {
  const { rows: [listing] } = await db.query(`
    WITH changed AS (
      UPDATE vendor_applications SET
        profile = COALESCE($6::jsonb, profile),
        archived_at = CASE $4 WHEN 'archive' THEN now() WHEN 'restore' THEN NULL ELSE archived_at END,
        version = version + 1,
        updated_at = now()
      WHERE account_id = $1 AND version = $3 AND status = ANY($7::text[])
        AND ((archived_at IS NOT NULL) = ($4 = 'restore'))
      RETURNING account_id, status, archived_at, version
    ), audit AS (
      INSERT INTO vendor_review_events (account_id, actor_id, from_status, to_status, note, action)
      SELECT account_id, $2,
        CASE WHEN $4 = 'restore' THEN 'archived' ELSE status END,
        CASE WHEN $4 = 'archive' THEN 'archived' ELSE status END, $5,
        CASE $4 WHEN 'edit' THEN 'listing_edited' WHEN 'vendor_edit' THEN 'vendor_listing_edited'
          WHEN 'archive' THEN 'listing_archived' ELSE 'listing_restored' END
      FROM changed
    )
    SELECT * FROM changed
  `, [id, actor, version, action, note, profile, action === 'vendor_edit' ? ['approved'] : listingStates]);
  return listing;
}

async function approvedListings(db) {
  const { rows } = await db.query(`
    SELECT listing_id, profile FROM vendor_applications
    JOIN staff_accounts a ON a.id = account_id
    WHERE status = 'approved' AND archived_at IS NULL AND a.active ORDER BY listing_id
  `);
  return rows.flatMap(({ listing_id, profile }) => profile.categories.map(category => ({
    listingId: listing_id, category, name: profile.businessName, city: profile.city,
    serviceAreas: profile.serviceAreas, description: profile.description, startingPrice: profile.startingPrice,
    experience: profile.experience, instagram: profile.instagram, website: profile.website,
    logo: profile.logo, portfolio: profile.portfolio,
    packages: profile.onlinePrice ? [{ name: onlinePackage, price: profile.onlinePrice, description: profile.description }] : []
  })));
}

async function withCalendarTransaction(db, run) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function sendCalendar(db, req, res, error, id) {
  const month = req.query.month ?? today().slice(0, 7);
  const start = typeof month === 'string' && month + '-01';
  if (!validDate(start)) return error(res, 400, 'INVALID_CALENDAR');
  const { rows: [listing] } = await db.query(`
    SELECT listing_id FROM vendor_applications WHERE account_id = $1 AND status IN ('approved', 'suspended')
  `, [id]);
  if (!listing) return error(res, 404, 'APPLICATION_NOT_FOUND');
  const vendorView = req.staff.account.role === 'vendor';
  const { rows: days } = await db.query(`
    SELECT event_date::text AS date, 'blocked' AS state, NULL::integer AS booking_id, NULL::text AS event_time,
      NULL::text AS event_type, NULL::text AS customer_name, NULL::text AS contact_phone, NULL::text AS address
    FROM vendor_blocked_dates
    WHERE account_id = $1 AND event_date >= $3::date AND event_date < $3::date + interval '1 month'
    UNION ALL
    SELECT event_date::text, 'booked', id, event_time::text, event_type,
      CASE WHEN $4 THEN customer_name END, CASE WHEN $4 THEN contact_phone END, CASE WHEN $4 THEN address END
    FROM bookings
    WHERE vendor = $2 AND event_date >= $3::date AND event_date < $3::date + interval '1 month'
    ORDER BY date
  `, [id, 'listing:' + listing.listing_id, start, vendorView]);
  res.json({ month, today: today(), days });
}

async function findBookableVendor(db, key, lock = false) {
  if (typeof key !== 'string') return null;
  if (!listingKey.test(key)) return catalog.find(item => item.name === key);
  const { rows: [listing] } = await db.query(`
    SELECT account_id, profile FROM vendor_applications
    JOIN staff_accounts a ON a.id = account_id
    WHERE listing_id = $1 AND status = 'approved' AND archived_at IS NULL AND a.active
    ${lock ? 'FOR UPDATE OF vendor_applications' : ''}
  `, [key.slice(8)]);
  if (!listing) return null;
  return {
    accountId: listing.account_id, name: listing.profile.businessName,
    packages: listing.profile.onlinePrice ? [{ name: onlinePackage, price: listing.profile.onlinePrice }] : []
  };
}

module.exports = { registerVendorOnboarding, approvedListings, withCalendarTransaction, findBookableVendor, validDate, today };
