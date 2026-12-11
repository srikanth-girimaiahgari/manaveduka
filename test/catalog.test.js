const test=require('node:test'),assert=require('node:assert/strict'),catalog=require('../data/catalog.json');
test('seven categories with unique vendors and valid packages', () => {
  assert.equal(new Set(catalog.map(vendor => vendor.name)).size, catalog.length);
  assert.equal(new Set(catalog.map(vendor => vendor.category)).size, 7);
  assert.equal(catalog.filter(vendor => vendor.category === 'Reels Makers').length, 2);
  for (const vendor of catalog) {
    assert.equal(vendor.packages.length, 3);
    for (const pkg of vendor.packages) assert.ok(pkg.price > 0);
  }
});
