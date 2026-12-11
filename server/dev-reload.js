const fs = require('node:fs');
const path = require('node:path');

module.exports = app => {
  const directory = path.join(__dirname, '..', 'public');
  app.get('/__dev/version', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const version = fs.readdirSync(directory, { recursive: true }).sort().map(name => {
      const stat = fs.statSync(path.join(directory, name));
      return name + ':' + stat.mtimeMs + ':' + stat.size;
    }).join('|');
    res.json({ version });
  });
};
