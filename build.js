// ---------------------------------------------------------------------------
// AMNSHK personal site - build orchestrator.
//
// This file wires the pieces together:
//   lib/markdown.js  text -> HTML, slugs, section tests, frontmatter
//   renderers/*.js   one module per kind of page (readings, music, books ...)
//   styles/*.css     the stylesheet, split by section
//
// It reads every .md in Content/, writes HTML into public/, and then runs the
// same checks validate.js performs so a broken note fails the build.
// ---------------------------------------------------------------------------

const fs = require('fs');
const path = require('path');

const { dayFromName, formatDay } = require('./lib/daycount');
const md = require('./lib/markdown');
const { makeRenderers } = require('./renderers');
const { loadStyles } = require('./lib/styles');

const root = __dirname;
const contentRoot = path.join(root, 'Content');
const outputRoot = path.join(root, 'public');
const builtAtDate = new Date();
const builtAt = `${new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata'
}).format(builtAtDate)} IST`;

// Add future header buttons here. Each item becomes one link in the header.
const navigation = [
  { label: 'Home', href: '/', path: '/' },
  { label: 'File Tree', href: '/file-tree/', path: '/file-tree/' },
  { label: 'Tags', href: '/tags/', path: '/tags/' },
];

const SITE_CSS = loadStyles(path.join(root, 'styles'));
const CSS_HASH = md.contentHash(SITE_CSS);

// Renderers get one shared context: filesystem access, the markdown helpers,
// and the two roots. Each renderer file documents the line format its section
// expects; validate.js enforces the same rules before a deploy.
const renderers = makeRenderers({
  fs,
  path,
  dayFromName,
  formatDay,
  ...md,
  contentRoot,
  outputRoot,
});

// Link rewriting needs to know the Content tree, so the build installs its own
// resolver over the fallback in lib/markdown.js.
md.setContentLinkResolver((relativePath) => {
  const candidate = findContentFile(relativePath);
  if (!candidate) return `/${relativePath}`;
  const relative = path.relative(contentRoot, candidate);
  const fileName = path.basename(relative);
  const destinationName = md.outputName(fileName, relative);
  const destinationPath = path.join(path.dirname(relative), destinationName);
  return md.urlPath(md.isTextOutput(fileName, relative) ? `${destinationPath}.html` : destinationPath);
});

function findContentFile(target) {
  const normalized = target.replace(/^\.\//, '').replace(/\.(md|txt|html)$/i, '');
  const directCandidates = [normalized, `${normalized}.md`, `${normalized}.txt`, `${normalized}.html`];
  for (const candidate of directCandidates) {
    const filePath = path.join(contentRoot, candidate);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath;
  }
  const targetName = path.basename(normalized).toLowerCase();
  const matches = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(filePath);
      else if (entry.name.replace(/\.(md|txt|html)$/i, '').toLowerCase() === targetName) matches.push(filePath);
    }
  };
  walk(contentRoot);
  return matches[0] || null;
}

function toUsAscii(value) {
  const replacements = {
    '\u201c': '"', '\u201d': '"', '\u2018': "'", '\u2019': "'", '\u2013': '-', '\u2014': '--',
    '\u2026': '...', '\u2022': '*', '\u2192': '->', '\u2190': '<-', '\u00a9': '(c)', '\u2122': '(tm)'
  };
  const normalized = value.replace(/[\u201c\u201d\u2018\u2019\u2013\u2014\u2026\u2022\u2192\u2190\u00a9\u2122]/g, (character) => replacements[character]);
  return normalized.normalize('NFKD').replace(/[^\x00-\x7F]/g, '?');
}

function renderTagLinks(tags) {
  if (!tags.length) return '';
  const links = tags.map((tag) => `<a href="${md.urlPath(path.join('tags', renderers.tagSlug(tag)) + path.sep)}">#${md.escapeHtml(tag)}</a>`).join(' ');
  return `<p class="note-tags" aria-label="Tags">Tags: ${links}</p>`;
}

function layout(title, body, currentPath = '/', tags = []) {
  const description = 'AMNSHK, Amaan Shaik\'s personal site, journals, lists, and books.';
  const navLink = ({ label, href, path: linkPath }) => `<li><a href="${href}"${currentPath === linkPath || (linkPath !== '/' && currentPath.startsWith(linkPath)) ? ' aria-current="page"' : ''}>${label}</a></li>`;
  const trailParts = currentPath.split('/').filter(Boolean);
  // A real link to the parent page, not history.back(): history is unreliable on a
  // fresh tab and misleading when the reader arrived from an external site.
  const parentHref = trailParts.length > 1
    ? `/${trailParts.slice(0, -1).join('/')}/`
    : '/';
  const backLink = currentPath === '/'
    ? ''
    : `<a class="back-link" href="${parentHref}" rel="prev">&lt;&lt; Back</a>`;
  const breadcrumbs = currentPath === '/' ? '' : `<nav class="breadcrumbs" aria-label="Breadcrumb">${backLink}<a href="/">Home</a>${trailParts.map((part, index, parts) => {
    const isLast = index === parts.length - 1;
    const cleanName = decodeURIComponent(part).replace(/\.(txt|html)$/i, '').replaceAll('-', ' ');
    const label = md.publicLabel(cleanName);
    const href = `/${parts.slice(0, index + 1).join('/')}${isLast && !currentPath.endsWith('/') ? '' : '/'}`;
    return isLast ? ` <span aria-hidden="true">/</span> ${md.escapeHtml(label)}` : ` <span aria-hidden="true">/</span> <a href="${href}">${md.escapeHtml(label)}</a>`;
  }).join('')}</nav>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta name="description" content="${description}">
  <meta property="og:title" content="${md.escapeHtml(title)} \u00b7 AMNSHK">
  <meta property="og:description" content="${description}">
  <meta property="og:type" content="website">
  <title>${md.escapeHtml(title)} \u00b7 AMNSHK</title>
  <link rel="preload" href="/fonts/lora_normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/lora_italic.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.${CSS_HASH}.css">
  <style>/* Critical: paint text in the right face and colour before style.css lands. */
    html{background:#fbf9f3}body{margin:0;background:#fbf9f3;color:#111;font-family:Lora,Georgia,'Times New Roman',serif;font-size:18px;font-weight:400;line-height:1.5}a{color:blue}</style>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <div class="site-shell">
  <header>
    <div class="masthead">
      <h1 class="masthead-brand"><a href="/">AMNSHK</a></h1>
    </div>
    ${renderers.latestJournalTicker(contentRoot)}
    <nav aria-label="Primary navigation">
      <ul>
        ${navigation.map(navLink).join('\n        ')}
      </ul>
    </nav>
    <div class="header-rule" aria-hidden="true"></div>
  </header>
  <main id="main-content">${breadcrumbs}${renderTagLinks(tags)}${body}</main>
  <footer>
    <div class="footer-rule" aria-hidden="true"></div>
    <div class="footer-inner">
      <div class="footer-meta">
        <p>Email: <a href="mailto:amaanshaik.work@gmail.com">amaanshaik.work@gmail.com</a></p>
        <p>Last updated: ${builtAt}</p>
      </div>
      <div class="badges" aria-label="Web badges">
        <span class="badge"><img src="/badges/free-speech.png" width="80" height="15" alt="Free speech"></span>
        <span class="badge"><img src="/badges/bestvieweddesktop.gif" width="88" height="31" alt="Best viewed on desktop"></span>
        <span class="badge"><img src="/badges/cookie-free.png" width="88" height="31" alt="This site is certified 100% cookie free"></span>
        <span class="badge"><img src="/badges/y2k-compliant.png" width="160" height="36" alt="Y2K compliant"></span>
        <span class="badge"><img src="/badges/no-ai-human-content.png" width="160" height="36" alt="No AI human content"></span>
      </div>
      <div class="visit-counter"><img src="/api/visitors" alt="Visitor count" width="114" height="22" decoding="async" fetchpriority="low"></div>
    </div>
  </footer>
  </div>
  <script>
    // The counter is served with no-store, so opening the page is what counts the
    // visit and the image already shows the new total. One request per page view.
    (function () {
      var visitImg = document.querySelector('.visit-counter img');
      if (!visitImg) return;
      var refreshVisit = function () { visitImg.src = '/api/visitors?v=' + Date.now(); };
      if (document.readyState === 'complete') refreshVisit();
      else window.addEventListener('load', refreshVisit, { once: true });
    })();

    // Keep the journal ticker running across page loads. On a full navigation the
    // CSS animation restarts at 0, so seek it forward by however long the page has
    // been open instead of by anything written to the device.
    //
    // No storage of any kind is touched here: no cookies, no sessionStorage, no
    // localStorage. Ticker state is derived from the document that is already in
    // memory and from performance.now(), so the site stays certifiably cookie
    // free, and a reader who blocks storage still gets a moving line.
    //
    // This must not wait on anything else - it runs inline right after the markup.
    (function () {
      var track = document.querySelector('.journal-ticker-track');
      if (!track) return;
      var DURATION = 180; // seconds; keep in step with --ticker-duration
      // Where this page picked up in the loop. On the first page it starts a
      // little way in so the line is already travelling; pages reached from it
      // (browser back/forward cache, same tab) carry the offset along.
      var elapsed = track.dataset.tickerOffset
        ? Number(track.dataset.tickerOffset)
        : DURATION * 0.15;
      elapsed = (elapsed + performance.now() / 1000) % DURATION;
      // A negative delay seeks forward into the loop, so it is moving immediately
      // instead of sitting still for the first fraction of a cycle.
      track.style.animationDelay = '-' + elapsed.toFixed(2) + 's';
      var startedAt = performance.now();
      window.addEventListener('pagehide', function () {
        track.dataset.tickerOffset = String((elapsed + (performance.now() - startedAt) / 1000) % DURATION);
      });
      window.addEventListener('pageshow', function (event) {
        if (!event.persisted) return;
        track.style.animationDelay = '-' + (((elapsed + (performance.now() - startedAt) / 1000) % DURATION)).toFixed(2) + 's';
      });
    })();
  </script>
</body>
</html>
`;
}

function buildFolder(sourceDir, relativeDir = '') {
  const outputDir = path.join(outputRoot, relativeDir);
  fs.mkdirSync(outputDir, { recursive: true });

  for (const entry of md.sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))) {
    const sourcePath = path.join(sourceDir, entry.name);
    const relativePath = path.join(relativeDir, entry.name);

    if (entry.isDirectory()) {
      buildFolder(sourcePath, relativePath);
      continue;
    }

    if (!entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase() === 'index.md' || md.isHiddenContent(relativePath)) continue;
    const destinationName = md.outputName(entry.name, relativePath);
    const destinationPath = path.join(outputDir, destinationName);
    const sourceText = fs.readFileSync(sourcePath, 'utf8');
    const note = md.parseProperties(sourceText);
    if (md.isTextOutput(entry.name, relativePath)) {
      const text = toUsAscii(note.body);
      fs.writeFileSync(destinationPath, text, 'ascii');
      const readerPath = `${destinationPath}.html`;
      const readerTitle = md.markdownTitle(note.body, md.publicLabel(md.displayName(entry.name)), note.fields);
      const readerBody = `<article class="text-viewer">${md.markdownToHtml(text, relativeDir)}</article>`;
      fs.writeFileSync(readerPath, layout(readerTitle, readerBody, md.urlPath(path.join(relativeDir, destinationName)), note.tags));
    } else {
      const title = md.markdownTitle(note.body, md.publicLabel(md.displayName(entry.name)), note.fields);
      const isBookFile = md.isBooksPath(relativeDir) && !entry.isDirectory();
      const body = md.isMusicFile(entry.name, relativePath)
        ? renderers.renderMusicPage(sourceText)
        : md.isReadingsPath(relativeDir)
          ? renderers.renderReadingCategory(note.body, relativeDir)
          : isBookFile
            ? `<article class="book-viewer">${md.markdownToHtml(note.body, relativeDir, { preserveLines: true })}</article>`
            // Journal entries open as pages, in the same reading column the old
            // text reader used.
            : md.isJournalPath(relativeDir)
              ? `<article class="text-viewer">${md.markdownToHtml(note.body, relativeDir)}</article>`
              : md.markdownToHtml(md.isArticlesPath(relativeDir) ? renderers.sortArticleLinks(note.body) : note.body, relativeDir);
      fs.writeFileSync(destinationPath, layout(title, body, md.urlPath(path.join(relativeDir, destinationName)), note.tags));
      // The plain-text file is still published, and is what the file tree links to.
      if (md.isJournalPath(relativeDir)) {
        const day = dayFromName(entry.name);
        if (day !== null) fs.writeFileSync(path.join(outputDir, `${formatDay(day)}.txt`), toUsAscii(note.body), 'ascii');
      }
    }
  }

  const title = relativeDir ? path.basename(relativeDir) : 'Home';
  const folderIndexPath = path.join(sourceDir, 'index.md');
  const folderDescription = fs.existsSync(folderIndexPath)
    ? `<div class="folder-intro">${md.markdownToHtml(md.parseProperties(fs.readFileSync(folderIndexPath, 'utf8')).body, relativeDir)}</div>`
    : '';
  const listing = md.isJournalPath(relativeDir)
    ? renderers.renderJournalListing(sourceDir, relativeDir)
    : md.isArticlesPath(relativeDir)
      ? renderers.renderArticlesListing(sourceDir, relativeDir)
    : md.isReadingsPath(relativeDir)
      ? renderers.renderReadingsListing(sourceDir, relativeDir)
    : md.isBooksPath(relativeDir)
      ? renderers.renderBooksListing(sourceDir, relativeDir)
    : md.isBadAboutPath(relativeDir)
      ? renderers.renderBadAboutCollection(sourceDir, relativeDir)
    : renderers.renderFolderListing(sourceDir, relativeDir);
  const currentPath = relativeDir ? `${md.urlPath(relativeDir)}/` : '/';
  // No folder-name heading on any page: the breadcrumb already names it, and a
  // generated <h2> would be a label the author never wrote. index.md content
  // comes first, then the listing.
  const pageBody = `${folderDescription}${listing}`;
  fs.writeFileSync(path.join(outputDir, 'index.html'), layout(md.publicLabel(title), pageBody, currentPath));
}

// --- build -----------------------------------------------------------------

fs.rmSync(outputRoot, { recursive: true, force: true });
fs.mkdirSync(outputRoot, { recursive: true });
const badgesSourceDir = path.join(root, 'assets', 'badges');
const badgesOutputDir = path.join(outputRoot, 'badges');
fs.mkdirSync(badgesOutputDir, { recursive: true });
for (const badge of fs.readdirSync(badgesSourceDir)) {
  fs.copyFileSync(path.join(badgesSourceDir, badge), path.join(badgesOutputDir, badge));
}
const faviconSource = path.join(root, 'assets', 'favicon.svg');
if (fs.existsSync(faviconSource)) fs.copyFileSync(faviconSource, path.join(outputRoot, 'favicon.svg'));
// Lora, self-hosted so every device gets the same face. Lora is licensed under
// the SIL Open Font License; OFL.txt travels with the font files.
const fontsSourceDir = path.join(root, 'assets', 'fonts');
const fontsOutputDir = path.join(outputRoot, 'fonts');
if (fs.existsSync(fontsSourceDir)) {
  fs.mkdirSync(fontsOutputDir, { recursive: true });
  for (const file of fs.readdirSync(fontsSourceDir)) {
    fs.copyFileSync(path.join(fontsSourceDir, file), path.join(fontsOutputDir, file));
  }
}
// The stylesheet is one file for the whole site instead of 23KB of inline CSS on
// every page, so it downloads once and is reused for every later navigation.
fs.writeFileSync(path.join(outputRoot, `style.${CSS_HASH}.css`), SITE_CSS);
// Keep the old plain name working so anything that bookmarked it does not 404.
fs.writeFileSync(path.join(outputRoot, 'style.css'), SITE_CSS);
buildFolder(contentRoot);

const welcomeSource = fs.existsSync(path.join(contentRoot, 'Welcome.md'))
  ? fs.readFileSync(path.join(contentRoot, 'Welcome.md'), 'utf8')
  : '';
const welcomeNote = md.parseProperties(welcomeSource);
const welcomeHeading = md.markdownTitle(welcomeNote.body, '', welcomeNote.fields);
const homeBody = `<div class="home-page">${welcomeHeading ? '' : '<h2>Welcome</h2>'}${md.markdownToHtml(welcomeNote.body, '')}${renderers.renderHomeCategories(contentRoot)}</div>`;
fs.writeFileSync(path.join(outputRoot, 'index.html'), layout('Home', homeBody, '/', welcomeNote.tags));

const taggedEntries = renderers.collectTaggedEntries(contentRoot);
const tagsDir = path.join(outputRoot, 'tags');
fs.mkdirSync(tagsDir, { recursive: true });
fs.writeFileSync(path.join(tagsDir, 'index.html'), layout('Tags', renderers.renderTagIndex(taggedEntries), '/tags/'));
const tagNames = [...new Set(taggedEntries.flatMap((entry) => entry.tags))]
  .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
for (const tag of tagNames) {
  const tagPath = path.join('tags', renderers.tagSlug(tag));
  const tagDir = path.join(outputRoot, tagPath);
  fs.mkdirSync(tagDir, { recursive: true });
  fs.writeFileSync(path.join(tagDir, 'index.html'), layout(`#${tag}`, renderers.renderTaggedNotes(taggedEntries, tag), `${md.urlPath(tagPath)}/`));
}

const fileTreeDir = path.join(outputRoot, 'file-tree');
fs.mkdirSync(fileTreeDir, { recursive: true });
const rootTree = renderers.renderTree(contentRoot);
const rootListing = rootTree.length ? `<pre>${rootTree.join('\n')}</pre>` : '<p>No entries yet.</p>';
fs.writeFileSync(path.join(fileTreeDir, 'index.html'), layout('File Tree', `<h2>File Tree</h2>${rootListing}<p>${renderers.countDirectories(contentRoot)} directories, ${renderers.countFiles(contentRoot)} files</p>`, '/file-tree/'));
fs.writeFileSync(path.join(outputRoot, '404.html'), layout('Page not found', '<h2>Page not found</h2><p><a href="/">Return home</a> or <a href="/file-tree/">browse the File Tree</a>.</p>', ''));

console.log(`Built ${outputRoot}`);

// Validate straight after the build so a note in the wrong shape fails the
// deploy instead of quietly dropping out of its list. validate.js is one file;
// the require is here (not at the top) because the checks read public/.
if (require.main === module) {
  const { checkAll, failures } = require('./validate');
  checkAll();
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
}

// Exported so the markdown engine can be unit-tested without running a build.
if (require.main !== module) module.exports = { markdownToHtml: md.markdownToHtml, inlineMarkdown: md.inlineMarkdown };
