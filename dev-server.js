// Tiny local preview server: `npm run serve`.
//
// Serves public/ at http://localhost:3000 with the same clean URLs the site
// uses (a folder URL serves its index.html), and rebuilds when a file changes.
// No dependencies - just Node's http module.

const http = require('http');
const { isJournalPath, urlPath } = require('./lib/markdown');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const publicRoot = path.join(root, 'public');
const port = Number(process.env.PORT) || 3000;

function build() {
  try {
    execFileSync(process.execPath, [path.join(root, 'build.js')], { stdio: 'inherit' });
  } catch (error) {
    console.error('Build failed. Preview may be incomplete.');
  }
}

function send(res, status, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    const type = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.woff2': 'font/woff2',
      '.txt': 'text/plain; charset=utf-8',
    }[ext] || 'application/octet-stream';
    res.writeHead(status, { 'Content-Type': type });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); }
  catch { res.writeHead(400); res.end('Bad request'); return; }
  if (url === '/api/visitors') {
    // The preview does not count visits or need production credentials.
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    res.end(require('./api/visitors').counterSvg(0));
    return;
  }
  let filePath = path.join(publicRoot, url);
  // Keep requests inside public/.
  if (filePath !== publicRoot && !filePath.startsWith(publicRoot + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  // Preserve bookmarks from the former HTML journal reader.
  if (isJournalPath(url) && /\/\d{5}\.html$/i.test(url)) {
    const textPath = url.slice(1, -5) + '.txt';
    if (fs.existsSync(path.join(publicRoot, textPath))) {
      res.writeHead(308, { Location: urlPath(textPath) });
      res.end();
      return;
    }
  }
  if (url.endsWith('/')) filePath = path.join(filePath, 'index.html');
  // A path with no extension that matches a directory serves its index.
  if (!fs.existsSync(filePath) && fs.existsSync(`${filePath}.html`)) filePath = `${filePath}.html`;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
  if (!fs.existsSync(filePath)) { send(res, 404, path.join(publicRoot, '404.html')); return; }
  send(res, 200, filePath);
});

build();
server.listen(port, 'localhost', () => {
  console.log(`Serving public/ at http://localhost:${port}`);
});

// Rebuild on Content changes; the page picks the new files up on reload.
let timer = null;
fs.watch(path.join(root, 'Content'), { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(build, 150);
});
