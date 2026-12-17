// Builds the single stylesheet from the files in styles/.
//
// Each file is one page section, so to change the music page you edit
// styles/music.css, not a 400-line blob. Files are concatenated in this fixed
// order (base first, mobile last so its media queries win the cascade).

const fs = require('fs');
const path = require('path');

const ORDER = ['base.css', 'readings.css', 'music.css', 'mobile.css'];

function loadStyles(stylesDir) {
  const files = fs.existsSync(stylesDir)
    ? fs.readdirSync(stylesDir).filter((name) => name.endsWith('.css') && !name.startsWith('_'))
    : [];
  const ordered = [
    ...ORDER.filter((name) => files.includes(name)),
    ...files.filter((name) => !ORDER.includes(name)).sort(),
  ];
  return ordered
    .map((name) => `/* ---- ${name} ---- */\n${fs.readFileSync(path.join(stylesDir, name), 'utf8').trim()}\n`)
    .join('\n');
}

module.exports = { loadStyles, ORDER };
