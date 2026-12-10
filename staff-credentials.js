const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const roles = ['vendor', 'admin'];
const dummyHash = `scrypt-v1:${randomBytes(16).toString('hex')}:${randomBytes(64).toString('hex')}`;

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function validPassword(password) {
  return typeof password === 'string' && [...password].length >= 15 && Buffer.byteLength(password) <= 256;
}

async function verifyPassword(password, passwordHash) {
  const [version, salt, digest] = (passwordHash ?? dummyHash).split(':');
  if (version !== 'scrypt-v1' || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(digest)) return false;
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64, options);
  return timingSafeEqual(actual, Buffer.from(digest, 'hex')) && Boolean(passwordHash);
}

async function provisionAccount(db, role, inputEmail, password) {
  const email = normalizeEmail(inputEmail);
  if (!roles.includes(role)) throw Error('Choose either the vendor or admin role.');
  if (!email) throw Error('Enter a valid email address for the new account.');
  if (!password) throw Error('No password was received. Run scripts/provision-staff.ps1 and type the password at its prompt.');
  if (!validPassword(password)) throw Error('Use a password with at least 15 characters and at most 256 UTF-8 bytes.');
  const salt = randomBytes(16);
  const digest = await derive(password, salt, 64, options);
  const result = await db.query(`
    INSERT INTO staff_accounts (role, email, password_hash)
    VALUES ($1, $2, $3) ON CONFLICT (role, email) DO NOTHING RETURNING id, role, email
  `, [role, email, `scrypt-v1:${salt.toString('hex')}:${digest.toString('hex')}`]);
  if (!result.rowCount) {
    const error = Error('An account already exists for this role and email.');
    error.code = 'STAFF_ACCOUNT_EXISTS';
    throw error;
  }
  return result.rows[0];
}

module.exports = { roles, normalizeEmail, validPassword, verifyPassword, provisionAccount };
