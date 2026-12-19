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
assert.match(render.renderReadingCategory('Intro\n# A\n[A](https://example.org)', 'Readings'), /^<p>Intro<\/p><div class="readings-category"/);
assert.equal(md.isHiddenContent('folder/.private/note.md'), true);
assert.match(md.inlineMarkdown('[**Label**](https://example.org/__x__)'), /__x__".*><strong>Label<\/strong>/);
assert.match(md.inlineMarkdown('[A & B](https://example.org/?a=1&b=2)'), /a=1&amp;b=2".*>A &amp; B<\/a>/);
assert.equal(md.inlineMarkdown('![Pic](https://example.org/a.png)'), '<img src="https://example.org/a.png" alt="Pic" loading="lazy" decoding="async">');
const book = render.renderBook('The Book\nBy Jane Doe\n\n=====\nONE\n\nProse.\n=====\nChapter Two\n\n12. Note.', 'Fallback', 'books');
assert.equal(book.title, 'The Book');
assert.match(book.body, /href="#chapter-2"/);
assert.match(book.body, /id="chapter-2">Chapter Two/);
assert.match(book.body, /12\. Note\./);

assert.deepEqual(render.inlineTags('A #new/tag #work-day #123 \u0060#code\u0060 https://site.test/#ref\n~~~\n#sample\n~~~'), ['new/tag', 'work-day']);
assert.equal(require('./lib/daycount').dayFromName('31-02-2027.md'), null);

const root = path.join(__dirname, 'public');
const pages = fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.html'));
assert.ok(pages.includes('index.html'));
let checked = 0;
for (const file of pages) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  assert.equal((html.match(/<h1\b/g) || []).length, 1, file + ' should have one page heading');
  assert.equal((html.match(/<div\b/g) || []).length, (html.match(/<\/div>/g) || []).length, file + ' has unbalanced divs');
  assert.equal((html.match(/src="\/api\/visitors"/g) || []).length, 1);
  assert.deepEqual(Array.from(html.matchAll(/src="\/badges\/([^"]+)"/g), m => m[1]), ['y2k-compliant.png', 'no-ai-human-content.png']);
  if (file === 'index.html') assert.match(html, />Personal website of Amaan Shaik<\/p>/);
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
