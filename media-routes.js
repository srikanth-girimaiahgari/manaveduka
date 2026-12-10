const express = require('express');

const limit = 512 * 1024;
const vendorMediaPattern = /^\/media\/vendor\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const jpegBody = express.raw({ type: 'image/jpeg', limit, inflate: false });

function isJpeg(body) {
  if (!Buffer.isBuffer(body) || body.length < 16 || body.length > limit ||
      body.readUInt16BE(0) !== 0xffd8 || body.readUInt16BE(body.length - 2) !== 0xffd9) return false;
  let offset = 2;
  let hasFrame = false;
  while (offset + 4 < body.length) {
    if (body[offset++] !== 0xff) return false;
    while (body[offset] === 0xff) offset++;
    const marker = body[offset++];
    if (offset + 2 >= body.length) return false;
    const length = body.readUInt16BE(offset);
    if (length < 2 || offset + length >= body.length) return false;
    if (marker === 0xc0 || marker === 0xc2) {
      if (hasFrame || length < 11 || body[offset + 2] !== 8) return false;
      const height = body.readUInt16BE(offset + 3);
      const width = body.readUInt16BE(offset + 5);
      if (!width || !height || width > 2048 || height > 2048) return false;
      hasFrame = true;
    }
    if (marker === 0xda) return hasFrame && length >= 6;
    offset += length;
  }
  return false;
}

function sendJpeg(res, photo) {
  res.set({
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox"
  });
  res.type('image/jpeg').send(photo);
}

function registerProfilePhoto(app, db, { path, role, accountId, route, error, sameOrigin }) {
  const table = role === 'customer' ? 'customers' : 'staff_accounts';
  app.get(path, route(async (req, res) => {
    const { rows: [account] } = await db.query(`SELECT photo FROM ${table} WHERE id = $1`, [accountId(req)]);
    if (!account?.photo) return res.status(404).end();
    sendJpeg(res, account.photo);
  }));
  app.put(path, sameOrigin, jpegBody, route(async (req, res) => {
    if (!isJpeg(req.body)) return error(res, 400, 'INVALID_IMAGE');
    await db.query(`UPDATE ${table} SET photo = $1 WHERE id = $2`, [req.body, accountId(req)]);
    res.json({ hasPhoto: true });
  }));
  app.delete(path, sameOrigin, route(async (req, res) => {
    await db.query(`UPDATE ${table} SET photo = NULL WHERE id = $1`, [accountId(req)]);
    res.json({ hasPhoto: false });
  }));
}

function sameOrigin(req, res, next) {
  const origin = req.get('Origin');
  if (req.get('Sec-Fetch-Site') === 'cross-site' ||
      (origin && !['http://', 'https://'].some(scheme => origin === scheme + req.get('Host')))) {
    return res.status(403).json({ error: 'INVALID_ORIGIN' });
  }
  next();
}

function registerPublicMedia(app, db, { route, hash }) {
  app.get('/media/vendor/:id', route(async (req, res) => {
    const key = '/media/vendor/' + req.params.id;
    if (!vendorMediaPattern.test(key)) return res.status(404).end();
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)mv_staff=([a-f0-9]{64})(?:;|$)/)?.[1];
    const { rows: [media] } = await db.query(`
      SELECT m.image
      FROM vendor_media m
      LEFT JOIN vendor_applications p ON p.account_id = m.account_id
      JOIN staff_accounts a ON a.id = m.account_id AND a.active
      WHERE m.id = $1 AND (
        (p.status = 'approved' AND p.archived_at IS NULL
          AND (p.profile->>'logo' = $2 OR (p.profile->'portfolio') ? $2))
        OR EXISTS (
          SELECT 1 FROM staff_sessions s JOIN staff_accounts viewer ON viewer.id = s.account_id
          WHERE s.token = $3 AND s.expires_at > now() AND viewer.active
            AND (viewer.id = a.id OR viewer.role = 'admin')
        )
      )
    `, [req.params.id, key, token ? hash(token) : null]);
    if (!media) return res.status(404).end();
    sendJpeg(res, media.image);
  }));
}

module.exports = { isJpeg, jpegBody, vendorMediaPattern, registerProfilePhoto, registerPublicMedia, sameOrigin };
