const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../data/catalog.json');

function buildPreview(directory) {
  fs.cpSync(path.join(__dirname, '..', 'public'), directory, { recursive: true });
  const index = path.join(directory, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  fs.writeFileSync(index, html.replace('</head>', '  <meta name="manaveduka-preview" content="true">\n</head>'));
  fs.writeFileSync(path.join(directory, 'preview-catalog.json'), JSON.stringify(catalog));
}

if (require.main === module) buildPreview(path.join(__dirname, '..', 'dist'));
module.exports = { buildPreview };
