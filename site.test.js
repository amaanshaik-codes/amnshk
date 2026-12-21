// Run after the build. Exercise renderer contracts without depending on the
// names, dates, or quantity of notes currently in the vault.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const md = require('./lib/markdown');
const { makeRenderers } = require('./renderers');
const render = makeRenderers({ ...md, fs, path, ...require('./lib/daycount') });

const games = 'Intro with [hardware](https://example.org)\n# A\n---\n[A](https://example.org/A_(game)) *PC*\nA note.\n\n[Another](https://example.org/b) second\n# B\n[B](https://example.org/c)';
const catalogue = render.renderCatalogue(games, 'games');
assert.equal(render.catalogue(games, 'games').count, 3);
assert.equal((catalogue.match(/id="game-A"/g) || []).length, 1);
assert.match(catalogue, /A_\(game\)"/);
assert.match(catalogue, /PC<\/em><p>A note\.<\/p><\/li>/);
assert.match(render.renderCatalogue('[Film](https://example.org)\nAn *excellent* film.', 'films'), /<p>An <em>excellent<\/em> film\.<\/p>/);
assert.equal(render.parseAlbums('[Title](https://example.org/A_(album)) - Artist  note').albums[0].href, 'https://example.org/A_(album)');
for (const page of [
  render.renderReadingCategory('Intro\n# A\n[A](https://example.org)', 'Readings'),
  render.renderMusicPage('Intro\n\n[A](https://example.org) - Artist'),
  render.renderCatalogue('Intro\n\n[A](https://example.org)', 'links'),
  catalogue,
]) {
  assert.match(page, /id="intro-text"><div class="intro-body"><p>Intro/);
  assert.match(page, /hidden aria-expanded="false" aria-controls="intro-text">Read more/);
}
assert.equal(md.isHiddenContent('folder/.private/note.md'), true);
assert.match(md.inlineMarkdown('[**Label**](https://example.org/__x__)'), /__x__".*><strong>Label<\/strong>/);
assert.match(md.inlineMarkdown('[A & B](https://example.org/?a=1&b=2)'), /a=1&amp;b=2".*>A &amp; B<\/a>/);
assert.equal(md.inlineMarkdown('![Pic](https://example.org/a.png)'), '<img src="https://example.org/a.png" alt="Pic" loading="lazy" decoding="async">');
const book = render.renderBook('The Book\nBy Jane Doe\n\n=====\nONE\n\nProse.\n=====\nChapter Two\n\n12. Note.', 'Fallback', 'books');
assert.equal(book.title, 'The Book');
assert.match(book.body, /href="#chapter-2"/);
assert.match(book.body, /id="chapter-2">Chapter Two/);
assert.match(book.body, /12\. Note\./);

const scan = render.renderBook([
  'Example', 'By Jane', '', 'Contents', 'Chapter 1', 'Chapter 2', '====',
  'CHAPTER 1', 'First section', 'CHAPTER 1', 'Second section',
].join('\n'), 'Fallback', 'books');
assert.match(scan.body, /<details class="printed">.*Contents.*<\/details>.*id="chapter-1">CHAPTER 1/s);
assert.match(scan.body, /href="#chapter-1-2" aria-label="Chapter 2".*?>2<\/a>/);
assert.match(scan.body, /id="chapter-1-2">CHAPTER 1<\/h2>.*Second section/s);
assert.doesNotMatch(book.body, /class="printed"/);
const notes = render.renderBook('====\nONE\nBody\n====\nTWO\nEnd\nNotes\n====\nChapter 1: Sources', 'Title', 'books');
assert.equal((notes.body.match(/<h2 id="chapter-/g) || []).length, 2);
const alphabet = [...'ABCDEFGH'].map(c => `[${c} title](https://example.org/${c})`).join('\n');
const albums = render.renderMusicPage(alphabet);
const readings = render.renderReadingCategory(alphabet, 'Readings');
const excerpts = require('./lib/search-index').createSearchIndex();
excerpts.add('/readings.html', 'Readings', readings);
excerpts.add('/books/example.html', 'Example', scan.body);
assert.equal(excerpts.pages.find(item => item.title === 'Readings').preview, '');
const bookResult = excerpts.pages.find(item => item.title === 'Example');
assert.doesNotMatch(bookResult.preview, /Front matter|Contents/);
assert.match(bookResult.preview, /First section/);
assert.match(bookResult.terms, /\bcontents\b/);
for (const letter of 'ABCDEFGH') {
  for (const [page, prefix] of [[albums, 'album'], [readings, 'reading']]) {
    assert.ok(page.includes(`href="#${prefix}-${letter}"`));
    assert.ok(page.includes(`id="${prefix}-${letter}"`));
  }
}
const { counterSvg } = require('./api/visitors');
assert.match(counterSvg(12), /Visitors: 000012/);
assert.match(counterSvg(1000000), /Visitors: 1000000/);

assert.equal(require('./lib/daycount').dayFromName('31-02-2027.md'), null);

const root = path.join(__dirname, 'public');
// Exercise the hidden-tab cycle without depending on browser timer throttling.
{
  const original = 'Example';
  const document = Object.assign(new EventTarget(), { title: original, visibilityState: 'hidden' });
  const window = new EventTarget();
  const timers = new Set();
  require('node:vm').runInNewContext(fs.readFileSync(path.join(root, 'tab-title.js'), 'utf8'), {
    document, window,
    setInterval(callback, delay) { assert.equal(delay, 30000); timers.add(callback); return callback; },
    clearInterval(callback) { timers.delete(callback); },
  });
  function visibility(state) {
    document.visibilityState = state;
    document.dispatchEvent(new Event('visibilitychange'));
  }
  window.dispatchEvent(new Event('pageshow'));
  assert.equal(document.title, original);
  assert.equal(timers.size, 0);
  visibility('visible');
  visibility('hidden');
  visibility('hidden');
  assert.equal(timers.size, 1);
  const [tick] = timers;
  const seen = new Set();
  for (let i = 0; i < 13; i++) {
    seen.add(document.title);
    tick();
  }
  assert.equal(seen.size, 13);
  assert.ok(!seen.has('Let him cook'));
  assert.equal(document.title, 'Bruh.');
  visibility('visible');
  assert.equal(document.title, original);
  assert.equal(timers.size, 0);
  visibility('hidden');
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(document.title, original);
  assert.equal(timers.size, 0);
}
const policy = require('./vercel.json').headers.find(rule => rule.source === '/(.*)')
  .headers.find(header => header.key === 'Content-Security-Policy').value;
assert.doesNotMatch(policy, /'unsafe-inline'/i);
const pages = fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.html'));
const index = JSON.parse(fs.readFileSync(path.join(root, 'search-index.json'), 'utf8'));
assert.equal(new Set(index.map(item => item.href)).size, index.length);
for (const { href } of index) {
  const url = new URL(href, 'https://local.test');
  assert.equal(url.origin, 'https://local.test');
  const file = decodeURIComponent(url.pathname.slice(1)).replace(/(^|\/)$/, '$1index.html');
  assert.ok(pages.includes(file), 'Missing search result ' + href);
  if (url.hash) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(html.includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), 'Missing result anchor ' + href);
  }
}
assert.ok(pages.includes('index.html'));
assert.ok(!pages.some(file => file.startsWith('tags/')));
let checked = 0;
for (const file of pages) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  assert.doesNotMatch(html, /<style\b|<script\b(?![^>]*\ssrc=)|<[a-z][^>]*\s(?:style|on\w+)\s*=/i, file + ' uses inline CSS or JavaScript');
  assert.equal((html.match(/<h1\b/g) || []).length, 1, file + ' should have one page heading');
  assert.equal((html.match(/<div\b/g) || []).length, (html.match(/<\/div>/g) || []).length, file + ' has unbalanced divs');
  const journal = md.isJournalPath(file) && path.basename(file) !== 'index.html';
  assert.equal((html.match(/src="\/visitors.js"/g) || []).length, 1);
  assert.match(html, /<link rel="icon" href="\/beetle\.svg"/);
  assert.doesNotMatch(html, /<title>[^<]* · AMNSHK<\/title>/);
  assert.equal((html.match(/class="search-trigger"/g) || []).length, 1);
  assert.equal((html.match(/id="search-query"/g) || []).length, 1);
  assert.match(html, /<main [^>]*>[\s\S]*<section id="site-search"[\s\S]*<\/main>/);
  assert.equal((html.match(/<script src="\/tab-title\.js" defer><\/script>/g) || []).length, 1);
  assert.equal((html.match(/src="\/api\/visitors"/g) || []).length, journal ? 0 : 1);
  assert.deepEqual(Array.from(html.matchAll(/src="\/badges\/([^"]+)"/g), m => m[1]), journal ? [] : ['y2k-compliant.png', 'no-ai-human-content.png']);
  assert.equal(html.includes('id="intro-text"'), html.includes('src="/intro.js"'));
  assert.doesNotMatch(html, /class="parent"|class="back-link"|← /);
  const sections = [...html.matchAll(/<ul class="sections">.*?<\/ul>/gs)].map(match => match[0]);
  const home = file === 'index.html';
  assert.equal(sections.length, home ? 1 : 0, file + ' section navigation');
  if (home) {
    assert.doesNotMatch(html, /class="byline"/);
    assert.match(html, /<header>\s*<h1 class="masthead">/);
    assert.match(html, /<nav class="contents"[^>]*><h2>Contents<\/h2>.*?<\/nav>\s*<main id="main-content">/s);
  } else {
    assert.doesNotMatch(html, /<header|class="contents"/);
    assert.match(html, /<main [^>]*>\s*<h1 class="page-title"><span class="path-part"><a href="\/">Home<\/a><span class="separator"/);
  }
  assert.doesNotMatch(html, /class="readings-count">folder<|class="folder-entry-kind"/);
  if (journal) {
    assert.match(html, /<article class="reader journal-entry">/);
    assert.doesNotMatch(html, /<header|<footer|class="contents"/);
  } else {
    assert.doesNotMatch(html, /<details class="menu">|class="note-tags"|href="\/tags\//);
    assert.match(html, /<a href="\/file-tree\/"[^>]*><img src="\/badges\/no-ai-human-content.png"/);
  }
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), match => match[1]);
  assert.equal(new Set(ids).size, ids.length, file + ' has ambiguous fragment targets');
  for (const [, value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = value.replaceAll('&amp;', '&').replaceAll('&#39;', "'");
    if (href.startsWith('#')) {
      assert.ok(html.includes(`id="${href.slice(1)}"`), file + ' missing target ' + href);
    } else {
      const url = new URL(href, 'https://local.test/' + file);
      if (url.origin !== 'https://local.test' || url.pathname === '/api/visitors') continue;
      const target = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
      const destination = path.join(root, target);
      assert.ok(fs.existsSync(destination), file + ' links to missing ' + target);
      if (url.hash) {
        const id = decodeURIComponent(url.hash.slice(1));
        assert.ok(fs.readFileSync(destination, 'utf8').includes(`id="${id}"`), file + ' links to missing ' + href);
      }
    }
    checked++;
  }
}
console.log(`Renderer tests passed. Checked ${pages.length} pages and ${checked} local links and assets.`);
