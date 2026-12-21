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
const { renderIntro } = require('./renderers/intro');
const { loadStyles } = require('./lib/styles');
const { createSearchIndex } = require('./lib/search-index');
const search = createSearchIndex();

const root = __dirname;
const contentRoot = path.join(root, 'Content');
const outputRoot = path.join(root, 'public');
const builtAtDate = new Date();
const builtAt = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'long',
  timeZone: 'Asia/Kolkata'
}).format(builtAtDate);

const welcomeSource = fs.existsSync(path.join(contentRoot, 'Welcome.md'))
  ? fs.readFileSync(path.join(contentRoot, 'Welcome.md'), 'utf8')
  : '';
const welcomeNote = md.parseProperties(welcomeSource);

const badges = [
  ['y2k-compliant.png', 'Y2K compliant'],
  ['no-ai-human-content.png', 'No AI Human Content', '/file-tree/'],
];

const SITE_CSS = loadStyles(path.join(root, 'styles'));
const CSS_HASH = md.contentHash(SITE_CSS);

// Renderers get one shared context: filesystem access, the markdown helpers,
// and the two roots. Each renderer file documents the line format its section
// expects; validate.js enforces the same rules before a deploy.
const listedNotes = new Map();
const renderers = makeRenderers({
  fs,
  path,
  dayFromName,
  formatDay,
  ...md,
  // Keep old URLs alive for empty notes, but do not send readers to them.
  isListed(dir, entry) {
    const relative = path.relative(contentRoot, path.join(dir, entry.name));
    if (md.isHiddenContent(relative)) return false;
    if (entry.isDirectory()) return true;
    if (!entry.isFile() || !/\.md$/i.test(entry.name) || entry.name.toLowerCase() === 'index.md') return false;
    if (!listedNotes.has(relative)) {
      const source = fs.readFileSync(path.join(dir, entry.name), 'utf8');
      listedNotes.set(relative, Boolean(md.parseProperties(source).body.trim()));
    }
    return listedNotes.get(relative);
  },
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
  return md.urlPath(destinationPath);
});

function findContentFile(target) {
  const normalized = target.replace(/^\.\//, '').replace(/\.(md|txt|html)$/i, '');
  const directCandidates = [normalized, `${normalized}.md`, `${normalized}.txt`, `${normalized}.html`];
  for (const candidate of directCandidates) {
    const filePath = path.join(contentRoot, candidate);
    if (md.isHiddenContent(path.relative(contentRoot, filePath))) continue;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath;
  }
  const targetName = path.basename(normalized).toLowerCase();
  const matches = [];
  const walk = (directory) => {
    for (const entry of md.sortEntries(fs.readdirSync(directory, { withFileTypes: true }))) {
      const filePath = path.join(directory, entry.name);
      if (md.isHiddenContent(path.relative(contentRoot, filePath))) continue;
      if (entry.isDirectory()) walk(filePath);
      else if (entry.name.replace(/\.(md|txt|html)$/i, '').toLowerCase() === targetName) matches.push(filePath);
    }
  };
  walk(contentRoot);
  return matches[0] || null;
}

function renderBadge([file, label, href]) {
  const image = `<img src="/badges/${file}" width="108" height="24" alt="${label}">`;
  return href ? `<a href="${href}" title="File Tree" aria-label="File Tree — ${label}">${image}</a>` : image;
}

const searchButton = `<button class="search-trigger" type="button" aria-label="Search site" aria-haspopup="dialog" aria-controls="site-search" title="Search site (/)" hidden>
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
  </svg>
</button>`;

function pageDocument(title, content) {
  const description = md.escapeAttr(welcomeNote.fields.description || title);
  const introScript = content.includes('id="intro-text"') ? '<script src="/intro.js" defer></script>' : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="icon" href="/beetle.svg" type="image/svg+xml" sizes="any">
  <meta name="description" content="${description}">
  <meta property="og:title" content="${md.escapeHtml(title)} \u00b7 AMNSHK">
  <meta property="og:description" content="${description}">
  <meta property="og:type" content="website">
  <title>${md.escapeHtml(title)}</title>
  <link rel="preload" href="/fonts/lora_normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.${CSS_HASH}.css">
  <script src="/visitors.js" defer></script>
  <script src="/tab-title.js" defer></script>
  <script src="/search.js" defer></script>
  ${introScript}
</head>
<body id="top">
  ${content}
  <dialog id="site-search" aria-labelledby="search-label">
    <div class="search-bar">
      <label id="search-label" for="search-query">Search</label>
      <button type="button" class="search-close" aria-label="Close search">×</button>
    </div>
    <input id="search-query" type="search" placeholder="Search the site…" autocomplete="off" maxlength="160" autofocus>
    <p class="search-status" role="status"></p>
    <ul class="search-results"></ul>
  </dialog>
</body>
</html>
`;
}

function pageHeading(title, currentPath) {
  const parents = currentPath.split('/').filter(Boolean).slice(0, -1);
  const trail = [md.anchor('/', 'Home')];
  parents.forEach((part, index) => {
    const href = '/' + parents.slice(0, index + 1).join('/') + '/';
    trail.push(md.anchor(href, md.escapeHtml(md.publicLabel(decodeURIComponent(part)))));
  });
  trail.push(`<span aria-current="page">${md.escapeHtml(title)}</span>`);
  return `<h1 class="page-title">${trail.join('<span class="separator" aria-hidden="true">/</span>')}</h1>${searchButton}`;
}

// Keep one page heading even when the source includes Markdown headings.
function pageBody(html) {
  return html.replace(/<(\/?)h1>/g, '<$1h2>');
}

function homeLayout(body) {
  const sections = renderers.siteSections(contentRoot, renderers);
  return `<header>
    <h1 class="masthead"><a href="/" aria-label="AMNSHK home">A<span>MN</span>S<span>HK</span></a></h1>
    ${searchButton}
  </header>
  <div class="page-grid">
    <nav class="contents" aria-label="Sections"><h2>Contents</h2>${renderers.sectionList(sections)}</nav>
    <main id="main-content">${body}${renderers.latestJournal(contentRoot)}</main>
  </div>`;
}

function layout(title, body, currentPath = '/') {
  const home = currentPath === '/';
  const content = home ? homeLayout(pageBody(body))
    : `<main id="main-content">${pageHeading(title, currentPath)}${pageBody(body)}</main>`;
  return pageDocument(title, `${home ? '<a class="skip-link" href="#main-content">Skip to content</a>' : ''}
  <div class="site-shell ${home ? 'home' : 'inner'}">
  ${content}
  <footer>
    <div class="contact"><a href="mailto:amaanshaik@tutamail.com">amaanshaik@tutamail.com</a>
      <span>Updated ${builtAt}</span></div>
    <div class="badges">
      ${badges.map(renderBadge).join('')}
      <noscript><img class="visit-counter" src="/api/visitors" alt="Estimated unique visitors" width="108" height="24"></noscript>
    </div>
    ${home ? '' : '<a class="back-top" href="#top">↑ Top</a>'}
  </footer>
  </div>`);
}

function folderIntro(sourceDir, relativeDir, entries) {
  const indexes = entries.filter(entry => entry.name.toLowerCase() === 'index.md');
  if (indexes.length > 1) throw new Error(`Multiple INDEX.md files in ${sourceDir}`);
  if (!indexes.length) {
    // Only create missing files. Never truncate a newly authored introduction.
    fs.writeFileSync(path.join(sourceDir, 'INDEX.md'), '', { flag: 'wx' });
    return '';
  }
  const source = fs.readFileSync(path.join(sourceDir, indexes[0].name), 'utf8');
  return renderIntro(md.parseProperties(source).body, relativeDir);
}

function buildFolder(sourceDir, relativeDir = '') {
  const outputDir = path.join(outputRoot, relativeDir);
  fs.mkdirSync(outputDir, { recursive: true });

  const entries = md.sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }));
  const introduction = folderIntro(sourceDir, relativeDir, entries);
  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const relativePath = path.join(relativeDir, entry.name);

    if (entry.isDirectory()) {
      buildFolder(sourcePath, relativePath);
      continue;
    }

    if (!entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase() === 'index.md' || md.isHiddenContent(relativePath)) continue;
    const destinationName = md.outputName(entry.name, relativePath);
    const destinationPath = path.join(outputDir, destinationName);
    if (fs.existsSync(destinationPath)) throw new Error(`Duplicate output for ${relativePath} at ${destinationName}`);
    const sourceText = fs.readFileSync(sourcePath, 'utf8');
    const note = md.parseProperties(sourceText);
    listedNotes.set(relativePath, Boolean(note.body.trim()));
    const href = md.urlPath(path.join(relativeDir, destinationName));
    const kind = md.noteKind(relativePath);
    if (kind === 'journal') {
      const number = md.displayName(destinationName);
      const title = note.fields.title || `Day ${number}`;
      const day = dayFromName(entry.name);
      const article = renderers.renderJournalEntry(note.body, relativeDir, day);
      if (note.body.trim()) search.add(href, title, article, number);
      const content = `<main class="site-shell journal-reader" id="main-content">
    ${pageHeading(number, href)}
    ${pageBody(article)}
    ${renderers.journalNavigation(sourceDir, relativeDir, day)}
  </main>`;
      fs.writeFileSync(destinationPath, pageDocument(title, content));
      continue;
    }

    const fallback = md.publicLabel(md.displayName(entry.name));
    // What's Bad About lists notes by filename. Keep the heading inside the essay.
    let title = kind === 'essays' ? fallback : md.markdownTitle(note.body, fallback, note.fields);
    let body;
    if (!note.body.trim()) {
      body = '<p class="archive-key">This entry is empty. <a href="/">Return home</a></p>';
    } else if (kind === 'music') {
      const parsed = renderers.parseAlbums(sourceText, relativeDir);
      body = renderers.renderMusicPage(sourceText, parsed, relativeDir);
    } else if (kind === 'readings') {
      const parsed = renderers.parseReadings(note.body);
      body = renderers.renderReadingCategory(note.body, relativeDir, parsed);
    } else if (kind === 'books') {
      ({ title, body } = renderers.renderBook(sourceText, fallback, relativeDir));
    } else if (['films', 'games', 'links'].includes(kind)) {
      const parsed = renderers.catalogue(note.body, kind);
      body = renderers.renderCatalogue(note.body, kind, parsed, relativeDir);
    } else {
      const content = md.isArticlesPath(relativeDir) ? renderers.sortArticleLinks(note.body) : note.body;
      const prose = content.replace(/^\s*#\s+([^\n]+)(?:\n|$)/, (line, text) => text.trim() === title ? '' : line);
      body = `<article class="reader">${md.markdownToHtml(prose, relativeDir)}</article>`;
    }
    if (note.body.trim() && !/^welcome\.md$/i.test(relativePath)) search.add(href, title, body);
    fs.writeFileSync(destinationPath, layout(title, body, href));
  }

  if (!relativeDir) return introduction;
  const title = path.basename(relativeDir);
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
  const currentPath = `${md.urlPath(relativeDir)}/`;
  search.add(currentPath, md.publicLabel(title), introduction);
  fs.writeFileSync(path.join(outputDir, 'index.html'), layout(md.publicLabel(title), introduction + listing, currentPath));
}

// --- build -----------------------------------------------------------------

fs.rmSync(outputRoot, { recursive: true, force: true });
fs.mkdirSync(outputRoot, { recursive: true });
const badgesSourceDir = path.join(root, 'assets', 'badges');
const badgesOutputDir = path.join(outputRoot, 'badges');
fs.mkdirSync(badgesOutputDir, { recursive: true });
for (const [badge] of badges) {
  fs.copyFileSync(path.join(badgesSourceDir, badge), path.join(badgesOutputDir, badge));
}
fs.copyFileSync(path.join(root, 'assets', 'beetle.svg'), path.join(outputRoot, 'beetle.svg'));
fs.cpSync(path.join(root, 'assets', 'fonts'), path.join(outputRoot, 'fonts'), { recursive: true });
// Keep the previous icon URL working for older bookmarks.
fs.copyFileSync(path.join(outputRoot, 'beetle.svg'), path.join(outputRoot, 'favicon.svg'));
// The stylesheet is one file for the whole site instead of 23KB of inline CSS on
// every page, so it downloads once and is reused for every later navigation.
fs.writeFileSync(path.join(outputRoot, `style.${CSS_HASH}.css`), SITE_CSS);
// Keep the old plain name working so anything that bookmarked it does not 404.
fs.writeFileSync(path.join(outputRoot, 'style.css'), SITE_CSS);
for (const script of ['intro.js', 'visitors.js', 'tab-title.js', 'search.js']) {
  fs.copyFileSync(path.join(root, 'assets', script), path.join(outputRoot, script));
}
const rootIntro = buildFolder(contentRoot);

const homeBody = `<section class="welcome"><img src="/beetle.svg" width="150" height="166" alt=""><h2>Welcome</h2>${md.markdownToHtml(welcomeNote.body, '')}${rootIntro}</section>`;
search.add('/', 'Home', homeBody);
fs.writeFileSync(path.join(outputRoot, 'index.html'), layout('Home', homeBody));

const fileTreeDir = path.join(outputRoot, 'file-tree');
fs.mkdirSync(fileTreeDir, { recursive: true });
const rootTree = renderers.renderTree(contentRoot);
const rootListing = rootTree.length ? `<ul class="tree">${rootTree.join('')}</ul>` : '<p>No entries yet.</p>';
fs.writeFileSync(path.join(fileTreeDir, 'index.html'), layout('File Tree', `${rootListing}<p class="tree-count">${renderers.countDirectories(contentRoot)} directories, ${renderers.countFiles(contentRoot)} files</p>`, '/file-tree/'));
fs.writeFileSync(path.join(outputRoot, '404.html'), layout('Page not found', '<p><a href="/">Return home</a> or <a href="/file-tree/">browse the File Tree</a>.</p>', ''));
search.add('/file-tree/', 'File Tree', '');
fs.writeFileSync(path.join(outputRoot, 'search-index.json'), JSON.stringify(search.pages));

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
