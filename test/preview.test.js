const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildPreview } = require('../scripts/build-netlify-preview.js');
const catalog = require('../data/catalog.json');

test('Netlify preview contains the public catalog and no local database configuration', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-preview-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  buildPreview(directory);
  const read = name => fs.readFileSync(path.join(directory, name), 'utf8');
  assert.deepEqual(JSON.parse(read('preview-catalog.json')), catalog);
  assert.match(read('index.html'), /<meta name="manaveduka-preview" content="true">/);
  assert.match(read('index.html'), /<title>Mana Veduka<\/title>/);
  for (const asset of ['logo-primary.svg', 'logo-telugu.png', 'favicon.ico', 'app-icon.png']) {
    assert.ok(fs.statSync(path.join(directory, 'assets', 'branding', asset)).size > 0);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8'), /manaveduka-preview/);
  assert.equal(fs.existsSync(path.join(directory, '.env')), false);
  assert.equal(fs.existsSync(path.join(directory, 'server.js')), false);
  assert.equal(fs.existsSync(path.join(directory, 'staff.html')), false);
  assert.equal(fs.existsSync(path.join(directory, 'scripts', 'provision-staff.js')), false);
});
