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

// Site shortcuts on the standard layout.
const navigation = [
  { label: 'Home', href: '/' },
  { label: 'File Tree', href: '/file-tree/' },
  { label: 'Tags', href: '/tags/' },
];

const badges = [
  ['y2k-compliant.png', 'Y2K compliant'],
  ['no-ai-human-content.png', 'No AI Human Content'],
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

// Read the directory once so headers, counts and links agree on every page.
const sections = renderers.siteSections(contentRoot, renderers);

function renderTagLinks(tags) {
  if (!tags.length) return '';
  const links = tags.map((tag) => `<a href="${md.urlPath(path.join('tags', tag) + path.sep)}">#${md.escapeHtml(tag)}</a>`).join(' ');
  return `<p class="note-tags" aria-label="Tags">${links}</p>`;
}

function pageDocument(title, content) {
  const description = md.escapeAttr(welcomeNote.fields.description || title);
  const scripts = ['visitors'];
  if (content.includes('id="intro-text"')) scripts.push('intro');
  if (content.includes('id="filter-list"')) scripts.push('filter');
  if (content.includes('id="jump-links"')) scripts.push('jumps');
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
  <link rel="stylesheet" href="/style.${CSS_HASH}.css">
  ${scripts.map(name => `<script src="/${name}.js" defer></script>`).join('\n  ')}
</head>
<body id="top">
  ${content}
</body>
</html>
`;
}

function pageHeading(title, currentPath) {
  const parents = currentPath.split('/').filter(Boolean).slice(0, -1);
  const trail = parents.map((part, index) => {
    const href = '/' + parents.slice(0, index + 1).join('/') + '/';
    return md.anchor(href, md.escapeHtml(md.publicLabel(decodeURIComponent(part)))) +
      '<span class="separator" aria-hidden="true">/</span>';
  }).join('');
  return `<h1 class="page-title">${trail}<span aria-current="page">${md.escapeHtml(title)}</span></h1>`;
}

// Keep one page heading even when the source includes Markdown headings.
function pageBody(html) {
  return html.replace(/<(\/?)h1>/g, '<$1h2>');
}

function layout(title, body, currentPath = '/', tags = []) {
  const home = currentPath === '/';
  const navLink = ({ label, href }) => currentPath === href
    ? `<span aria-current="page">${label}</span>`
    : `<a href="${href}">${label}</a>`;
  const list = renderers.sectionList(sections, currentPath);
  const topics = renderTagLinks(tags);
  const directory = `<nav class="contents" aria-label="Sections"><h2>Contents</h2>${list}${topics}</nav>`;
  const mobileMenu = `<details class="menu"><summary>Contents</summary>${list}${topics}</details>`;
  body = pageBody(body);
  const heading = home ? '' : pageHeading(title, currentPath);
  const brandTag = home ? 'h1' : 'div';
  const content = home
    ? `<main class="page-grid" id="main-content">${body}${directory}${renderers.latestJournal(contentRoot)}</main>`
    : `<div class="page-grid">
      ${directory}
      <main id="main-content">${heading}${body}</main>
    </div>`;
  return pageDocument(title, `<a class="skip-link" href="#main-content">Skip to content</a>
  <div class="site-shell${home ? ' home' : ''}">
  <header>
    <${brandTag} class="masthead"><a href="/">A<span>MN</span>S<span>HK</span></a></${brandTag}>
    ${welcomeNote.fields.byline ? `<p class="byline">${md.escapeHtml(welcomeNote.fields.byline)}</p>` : ''}
    <nav class="indexes" aria-label="Site navigation">${navigation.map(navLink).join('<span aria-hidden="true">·</span>')}</nav>
    ${home ? '' : mobileMenu}
  </header>
  ${content}
  <footer>
    <div class="contact"><a href="mailto:amaanshaik@tutamail.com">amaanshaik@tutamail.com</a>
      <span>Updated ${builtAt}</span></div>
    <div class="badges">
      ${badges.map(([file, label]) => `<img src="/badges/${file}" width="108" height="24" alt="${label}">`).join('')}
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
    if (md.isJournalPath(relativeDir)) {
      const number = md.displayName(destinationName);
      const title = note.fields.title || `Day ${number}`;
      renderers.indexNote({ relativePath, note, title, href });
      const article = renderers.renderJournalEntry(note.body, relativeDir, dayFromName(entry.name));
      const content = `<main class="site-shell journal-reader" id="main-content">
    ${pageHeading(number, href)}
    ${pageBody(article)}
  </main>`;
      fs.writeFileSync(destinationPath, pageDocument(title, content));
      continue;
    }

    const fallback = md.publicLabel(md.displayName(entry.name));
    let title = md.markdownTitle(note.body, fallback, note.fields);
    const kind = md.displayName(relativePath).toLowerCase();
    let body, author, items;
    if (!note.body.trim()) {
      body = '<p class="archive-key">This entry is empty. <a href="/">Return home</a></p>';
    } else if (md.isMusicFile(entry.name, relativePath)) {
      const parsed = renderers.parseAlbums(sourceText);
      items = parsed.albums;
      body = renderers.renderMusicPage(sourceText, parsed);
    } else if (md.isReadingsPath(relativeDir)) {
      const parsed = renderers.parseReadings(note.body);
      items = parsed.entries;
      body = renderers.renderReadingCategory(note.body, relativeDir, parsed);
    } else if (md.isBooksPath(relativeDir)) {
      ({ title, body, author } = renderers.renderBook(sourceText, fallback, relativeDir));
    } else if (['films', 'games', 'links'].includes(kind)) {
      const parsed = renderers.catalogue(note.body, kind);
      items = parsed.items;
      body = renderers.renderCatalogue(note.body, kind, parsed);
    } else {
      const content = md.isArticlesPath(relativeDir) ? renderers.sortArticleLinks(note.body) : note.body;
      const prose = content.replace(/^\s*#\s+([^\n]+)(?:\n|$)/, (line, text) => text.trim() === title ? '' : line);
      body = `<article class="reader">${md.markdownToHtml(prose, relativeDir)}</article>`;
    }
    const tags = renderers.indexNote({ relativePath, note, href, title, author, items });
    fs.writeFileSync(destinationPath, layout(title, body, href, tags));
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
const faviconSource = path.join(root, 'assets', 'favicon.svg');
if (fs.existsSync(faviconSource)) fs.copyFileSync(faviconSource, path.join(outputRoot, 'favicon.svg'));
// The stylesheet is one file for the whole site instead of 23KB of inline CSS on
// every page, so it downloads once and is reused for every later navigation.
fs.writeFileSync(path.join(outputRoot, `style.${CSS_HASH}.css`), SITE_CSS);
// Keep the old plain name working so anything that bookmarked it does not 404.
fs.writeFileSync(path.join(outputRoot, 'style.css'), SITE_CSS);
for (const asset of ['intro.js', 'visitors.js', 'filter.js', 'jumps.js', 'icons.svg']) {
  fs.copyFileSync(path.join(root, 'assets', asset), path.join(outputRoot, asset));
}
const rootIntro = buildFolder(contentRoot);

const homeBody = `<section class="welcome"><img src="/beetle.svg" width="150" height="166" alt=""><h2>Welcome</h2>${md.markdownToHtml(welcomeNote.body, '')}${rootIntro}</section>`;
fs.writeFileSync(path.join(outputRoot, 'index.html'), layout('Home', homeBody, '/', welcomeNote.tags.map(renderers.tagSlug)));

function filterable(label, list, hint = '') {
  return `<div class="filter" role="search" hidden>
    <label for="query">${label}</label>
    <input type="search" id="query" autocomplete="off" aria-controls="filter-list" placeholder="${hint}">
    <button type="button" hidden>Clear</button>
    <span role="status"></span>
  </div><div id="filter-list">${list}</div>`;
}

const tagsDir = path.join(outputRoot, 'tags');
fs.mkdirSync(tagsDir, { recursive: true });
const tagList = renderers.renderTagIndex();
fs.writeFileSync(path.join(tagsDir, 'index.html'), layout('Tags', renderers.tagNames().length ? filterable('Filter tags', tagList) : tagList, '/tags/'));
for (const tag of renderers.tagNames()) {
  const tagPath = path.join('tags', tag);
  const tagDir = path.join(outputRoot, tagPath);
  fs.mkdirSync(tagDir, { recursive: true });
  fs.writeFileSync(path.join(tagDir, 'index.html'), layout(`#${tag}`, renderers.renderTaggedNotes(tag), `${md.urlPath(tagPath)}/`));
}

const fileTreeDir = path.join(outputRoot, 'file-tree');
fs.mkdirSync(fileTreeDir, { recursive: true });
const rootTree = renderers.renderTree(contentRoot);
const rootListing = rootTree.length
  ? filterable('Filter files', `<div class="tree">${rootTree.join('')}</div>`, 'Name, day or date')
  : '<p>No entries yet.</p>';
fs.writeFileSync(path.join(fileTreeDir, 'index.html'), layout('File Tree', `${rootListing}<p class="tree-total">${renderers.countDirectories(contentRoot)} directories, ${renderers.countFiles(contentRoot)} files</p>`, '/file-tree/'));
fs.writeFileSync(path.join(outputRoot, '404.html'), layout('Page not found', '<p><a href="/">Return home</a> or <a href="/file-tree/">browse the File Tree</a>.</p>', ''));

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
