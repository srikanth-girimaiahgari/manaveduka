const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { roles, normalizeEmail, validPassword, verifyPassword, provisionAccount } = require('./staff-credentials');
const { registerVendorOnboarding } = require('./vendor-onboarding');
const { registerProfilePhoto, sameOrigin } = require('./media-routes');

const portal = path.join(__dirname, 'views', 'staff.html');
const durations = { vendor: 8 * 60 * 60 * 1000, admin: 2 * 60 * 60 * 1000 };
const cookieName = 'mv_staff';

module.exports = function registerStaffRoutes(app, db, { route, hash, error, demo }) {
  const cookieOptions = {
    httpOnly: true, sameSite: 'strict', path: '/',
    secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true'
  };

  async function loadSession(req) {
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)mv_staff=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!token) return null;
    const tokenHash = hash(token);
    const { rows: [account] } = await db.query(`
      SELECT a.id, a.email, a.role, a.photo IS NOT NULL AS "hasPhoto"
      FROM staff_sessions s JOIN staff_accounts a ON a.id = s.account_id
      WHERE s.token = $1 AND s.expires_at > now() AND a.active
    `, [tokenHash]);
    return account ? { account, tokenHash } : null;
  }

  function requireRole(role) {
    return route(async (req, res, next) => {
      const session = await loadSession(req);
      if (!session) return error(res, 401, 'SIGN_IN_REQUIRED');
      if (session.account.role !== role) return error(res, 403, 'ROLE_REQUIRED');
      req.staff = session;
      next();
    });
  }

  async function allowAttempt(req, role) {
    const scope = hash(`${role}|${req.ip}`);
    const { rows: [window] } = await db.query(`
      INSERT INTO staff_login_limits (scope, attempts, reset_at)
      VALUES ($1, 1, now() + interval '15 minutes')
      ON CONFLICT (scope) DO UPDATE SET
        attempts = CASE WHEN staff_login_limits.reset_at <= now() THEN 1
          ELSE LEAST(staff_login_limits.attempts + 1, 16) END,
        reset_at = CASE WHEN staff_login_limits.reset_at <= now() THEN EXCLUDED.reset_at
          ELSE staff_login_limits.reset_at END
      RETURNING attempts, GREATEST(1, CEIL(EXTRACT(EPOCH FROM reset_at - now())))::integer AS retry_after
    `, [scope]);
    return window;
  }

  function sendPortal(req, res) {
    res.set('Cache-Control', 'no-store');
    res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' https://*.cdninstagram.com https://*.fbcdn.net; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.sendFile(portal);
  }

  if (demo) {
    app.get('/vendor/register', sendPortal);
    app.post('/api/vendor/register', sameOrigin, route(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const attempt = await allowAttempt(req, 'vendor-registration');
      if (attempt.attempts > 15) {
        res.set('Retry-After', String(attempt.retry_after));
        return error(res, 429, 'TOO_MANY_ATTEMPTS');
      }
      const { email, password, confirmPassword, role } = req.body ?? {};
      if (role !== undefined || !normalizeEmail(email) || !validPassword(password)) {
        return error(res, 400, 'INVALID_REGISTRATION');
      }
      if (password !== confirmPassword) return error(res, 400, 'PASSWORD_MISMATCH');
      try {
        const account = await provisionAccount(db, 'vendor', email, password);
        res.status(201).json(account);
      } catch (err) {
        if (err.code !== 'STAFF_ACCOUNT_EXISTS') throw err;
        error(res, 409, 'VENDOR_ACCOUNT_EXISTS');
      }
    }));
  }

  for (const role of roles) {
    const prefix = `/api/${role}`;
    app.use(prefix, (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    });
    app.post(`${prefix}/login`, sameOrigin, route(async (req, res) => {
      const attempt = await allowAttempt(req, role);
      if (attempt.attempts > 15) {
        res.set('Retry-After', String(attempt.retry_after));
        return error(res, 429, 'TOO_MANY_ATTEMPTS');
      }
      const email = normalizeEmail(req.body?.email);
      const password = req.body?.password;
      if (!email || !validPassword(password)) return error(res, 401, 'INVALID_CREDENTIALS');
      const { rows: [account] } = await db.query(`
        SELECT id, email, role, password_hash, photo IS NOT NULL AS "hasPhoto"
        FROM staff_accounts WHERE role = $1 AND email = $2 AND active
      `, [role, email]);
      if (!(await verifyPassword(password, account?.password_hash)) || !account) {
        return error(res, 401, 'INVALID_CREDENTIALS');
      }
      const token = randomBytes(32).toString('hex');
      const previous = await loadSession(req);
      await db.query(`
        WITH retired AS (DELETE FROM staff_sessions WHERE token = $4 AND account_id = $2)
        INSERT INTO staff_sessions (token, account_id, expires_at)
        VALUES ($1, $2, now() + $3::integer * interval '1 millisecond')
      `, [hash(token), account.id, durations[role], previous?.tokenHash ?? null]);
      res.cookie(cookieName, token, { ...cookieOptions, maxAge: durations[role] })
        .json({ id: account.id, role: account.role, email: account.email, hasPhoto: account.hasPhoto });
    }));
    app.use(prefix, requireRole(role));
    app.get(`${prefix}/me`, (req, res) => res.json(req.staff.account));
    registerProfilePhoto(app, db, {
      path: `${prefix}/me/photo`, role, accountId: req => req.staff.account.id, route, error, sameOrigin
    });
    app.post(`${prefix}/logout`, sameOrigin, route(async (req, res) => {
      await db.query('DELETE FROM staff_sessions WHERE token = $1', [req.staff.tokenHash]);
      res.clearCookie(cookieName, cookieOptions).json({ ok: true });
    }));
    registerVendorOnboarding(app, db, { role, route, error, sameOrigin, allowAttempt });
    app.use(prefix, (req, res) => error(res, 404, 'INVALID_REQUEST'));

    app.get(`/${role}`, (req, res) => res.redirect(`/${role}/dashboard`));
    app.get(`/${role}/login`, sendPortal);
    const dashboardRoutes = [`/${role}/dashboard`];
    if (role === 'vendor') dashboardRoutes.push('/vendor/onboarding', '/vendor/calendar');
    else dashboardRoutes.push('/admin/vendors');
    app.get(dashboardRoutes, route(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const session = await loadSession(req);
      if (session?.account.role !== role) return res.redirect(`/${role}/login`);
      sendPortal(req, res);
    }));
  }
};
