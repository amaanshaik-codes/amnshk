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
  return md.urlPath(md.isTextOutput(fileName, relative) ? `${destinationPath}.html` : destinationPath);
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
  const links = tags.map((tag) => `<a href="${md.urlPath(path.join('tags', tag) + path.sep)}">#${md.escapeHtml(tag)}</a>`).join(' ');
  return `<p class="note-tags" aria-label="Tags">${links}</p>`;
}

function layout(title, body, currentPath = '/', tags = []) {
  const description = 'AMNSHK, Amaan Shaik\'s personal site, journals, lists, and books.';
  const home = currentPath === '/';
  const navLink = ({ label, href, path: linkPath }) => currentPath === linkPath
    ? `<li><span aria-current="page">${label}</span></li>`
    : `<li><a href="${href}">${label}</a></li>`;
  const parents = currentPath.split('/').filter(Boolean).slice(0, -1);
  const trail = parents.map((part, index) => {
    const label = md.publicLabel(decodeURIComponent(part));
    return `<a href="/${parents.slice(0, index + 1).join('/')}/">${md.escapeHtml(label)}</a>`;
  });
  const breadcrumbs = trail.length ? `<nav class="breadcrumbs" aria-label="Parent sections">${trail.join(' / ')}</nav>` : '';
  // The masthead (home) or page title owns the single top-level heading.
  body = body.replace(/<(\/?)h1>/g, '<$1h2>');
  const heading = home ? '' : `<h1>${md.escapeHtml(title)}</h1>`;
  const brandTag = home ? 'h1' : 'div';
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
  <link rel="stylesheet" href="/style.${CSS_HASH}.css">
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <div class="site-shell${home ? ' home' : ''}">
  <header>
    <${brandTag} class="masthead"><a href="/">A<span>MN</span>S<span>HK</span></a></${brandTag}>
    ${home ? '<p class="byline">Personal website of Amaan Shaik</p>' : ''}
    <nav aria-label="Primary navigation">
      <ul>${navigation.map(navLink).join('')}</ul>
    </nav>
  </header>
  <main id="main-content">${breadcrumbs}${heading}${renderTagLinks(tags)}${body}</main>
  <footer>
    <div class="footer-inner">
      <div class="footer-meta">
        <p><a href="mailto:amaanshaik.work@gmail.com">amaanshaik.work@gmail.com</a></p>
        <p>Updated ${builtAt}</p>
      </div>
      <div class="badges" aria-label="Web badges">
        ${badges.map(([file, label]) => `<span class="badge"><img src="/badges/${file}" width="160" height="36" alt="${label}"></span>`).join('')}
      </div>
      <div class="visit-counter"><img src="/api/visitors" alt="Visitor count" width="131" height="22" decoding="async" fetchpriority="low"></div>
    </div>
  </footer>
  </div>
</body>
</html>
`;
}

function buildFolder(sourceDir, relativeDir = '') {
  const outputDir = path.join(outputRoot, relativeDir);
  fs.mkdirSync(outputDir, { recursive: true });

  const entries = md.sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }));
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
    if (md.isTextOutput(entry.name, relativePath)) {
      const text = toUsAscii(note.body);
      fs.writeFileSync(destinationPath, text, 'ascii');
      const readerPath = `${destinationPath}.html`;
      const readerTitle = md.markdownTitle(note.body, md.publicLabel(md.displayName(entry.name)), note.fields);
      const readerBody = `<article class="reader">${md.markdownToHtml(text, relativeDir)}</article>`;
      const tags = renderers.indexNote({ relativePath, note, title: readerTitle, href: href + '.html' });
      fs.writeFileSync(readerPath, layout(readerTitle, readerBody, href, tags));
    } else {
      const fallback = md.publicLabel(md.displayName(entry.name));
      let title = md.markdownTitle(note.body, fallback, note.fields);
      const kind = md.displayName(relativePath).toLowerCase();
      let body, author, items;
      if (!note.body.trim()) {
        body = '<p class="archive-key">This entry is empty. <a href="/">Return home</a></p>';
      } else if (md.isJournalPath(relativeDir)) {
        ({ title, body } = renderers.journalPage(sourceDir, relativeDir, entry.name, note));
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
      // The plain-text file is still published, and is what the file tree links to.
      if (md.isJournalPath(relativeDir)) {
        const day = dayFromName(entry.name);
        if (day !== null) fs.writeFileSync(path.join(outputDir, `${formatDay(day)}.txt`), toUsAscii(note.body), 'ascii');
      }
    }
  }

  if (!relativeDir) return; // The home page is built from Welcome.md below.
  const title = path.basename(relativeDir);
  const index = entries.find(entry => entry.isFile() && entry.name.toLowerCase() === 'index.md');
  const folderDescription = index
    ? `<div class="folder-intro">${md.markdownToHtml(md.parseProperties(fs.readFileSync(path.join(sourceDir, index.name), 'utf8')).body, relativeDir)}</div>`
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
  const currentPath = `${md.urlPath(relativeDir)}/`;
  const pageBody = `${folderDescription}${listing}`;
  fs.writeFileSync(path.join(outputDir, 'index.html'), layout(md.publicLabel(title), pageBody, currentPath));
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
const homeBody = `<div class="welcome"><img src="/beetle.svg" width="150" height="166" alt=""><div>${md.markdownToHtml(welcomeNote.body, '')}</div></div>
  ${renderers.renderHomeCategories(contentRoot, renderers)}
  ${renderers.latestJournal(contentRoot)}`;
fs.writeFileSync(path.join(outputRoot, 'index.html'), layout('Home', homeBody, '/', welcomeNote.tags.map(renderers.tagSlug)));

const tagsDir = path.join(outputRoot, 'tags');
fs.mkdirSync(tagsDir, { recursive: true });
fs.writeFileSync(path.join(tagsDir, 'index.html'), layout('Tags', renderers.renderTagIndex(), '/tags/'));
for (const tag of renderers.tagNames()) {
  const tagPath = path.join('tags', tag);
  const tagDir = path.join(outputRoot, tagPath);
  fs.mkdirSync(tagDir, { recursive: true });
  fs.writeFileSync(path.join(tagDir, 'index.html'), layout(`#${tag}`, renderers.renderTaggedNotes(tag), `${md.urlPath(tagPath)}/`));
}

const fileTreeDir = path.join(outputRoot, 'file-tree');
fs.mkdirSync(fileTreeDir, { recursive: true });
const rootTree = renderers.renderTree(contentRoot);
const rootListing = rootTree.length ? `<pre class="tree">${rootTree.join('\n')}</pre>` : '<p>No entries yet.</p>';
fs.writeFileSync(path.join(fileTreeDir, 'index.html'), layout('File Tree', `${rootListing}<p>${renderers.countDirectories(contentRoot)} directories, ${renderers.countFiles(contentRoot)} files</p>`, '/file-tree/'));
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
