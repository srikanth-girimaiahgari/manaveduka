const { Pool } = require('pg');
const { provisionAccount } = require('../server/staff-credentials');

async function main() {
  const [role, email] = process.argv.slice(2);
  if (!role || !email || process.stdin.isTTY) {
    throw Error('Usage: pipe a password to node scripts/provision-staff.js <vendor|admin> <email>');
  }
  process.stdin.setEncoding('utf8');
  let password = '';
  for await (const chunk of process.stdin) {
    password += chunk;
    if (Buffer.byteLength(password) > 258) throw Error('Password exceeds the input size limit.');
  }
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const account = await provisionAccount(db, role, email, password.replace(/\r?\n$/, ''));
    console.log(`Created ${account.role} account #${account.id}.`);
  } finally {
    await db.end();
  }
}

if (require.main === module) main().catch(error => {
  console.error(error.code && error.code !== 'STAFF_ACCOUNT_EXISTS' ? `Provisioning failed (${error.code}).` : error.message);
  process.exitCode = 1;
});
