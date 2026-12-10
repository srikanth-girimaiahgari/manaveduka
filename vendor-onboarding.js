const catalog = require('./catalog.json');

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
  'startingPrice', 'experience', 'instagram', 'website', 'logo', 'portfolio'];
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
  if (clean.logo && !validLink(clean.logo)) return null;
  if (clean.instagram && (!validLink(clean.instagram) ||
      !['instagram.com', 'www.instagram.com'].includes(new URL(clean.instagram).hostname))) return null;
  for (const [name, max, valid] of [
    ['categories', categories.length, item => categories.includes(item)],
    ['serviceAreas', 12, item => boundedString(item, 100) && item.trim().length > 0],
    ['portfolio', 8, validLink]
  ]) {
    const array = input[name] ?? [];
    if (!Array.isArray(array) || array.length > max || !array.every(valid)) return null;
    clean[name] = [...new Set(array.map(item => item.trim()))];
  }
  for (const [name, max] of [['experience', 100], ['startingPrice', 100000000]]) {
    const value = input[name] ?? null;
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > max)) return null;
    clean[name] = value;
  }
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

function registerVendorOnboarding(app, db, { role, route, error, sameOrigin }) {
  if (role === 'vendor') {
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
      const { rows: [application] } = await db.query(query,
        version === 0 ? [id, profile] : [id, profile, version, editable]);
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
    return;
  }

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
    const updated = await manageListing(db, id, req.staff.account.id, version, 'edit', note.trim(), updatedProfile);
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
        CASE $4 WHEN 'edit' THEN 'listing_edited' WHEN 'archive' THEN 'listing_archived' ELSE 'listing_restored' END
      FROM changed
    )
    SELECT * FROM changed
  `, [id, actor, version, action, note, profile, listingStates]);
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
    logo: profile.logo, portfolio: profile.portfolio
  })));
}

module.exports = { registerVendorOnboarding, approvedListings };
