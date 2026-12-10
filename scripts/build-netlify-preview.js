const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../catalog.json');

function buildPreview(directory) {
  fs.cpSync(path.join(__dirname, '..', 'public'), directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'preview-config.json'), JSON.stringify({ demo: false, preview: true }));
  fs.writeFileSync(path.join(directory, 'preview-catalog.json'), JSON.stringify(catalog));
}

if (require.main === module) buildPreview(path.join(__dirname, '..', 'dist'));
module.exports = { buildPreview };
