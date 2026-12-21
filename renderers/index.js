// ---------------------------------------------------------------------------
// Page layouts, grouped by the page they produce.
//
// One module per kind of page. Each file is named after the page it controls
// and documents the exact line format that section's notes should use:
//
//   catalogue.js films, games and links
//   journal.js   journal listing (grid of day numbers, newest first)
//   readings.js  category index + a category page (letter groups)
//   books.js     books index (titles, authors and chapters)
//   music.js     the album catalogue on music.md
//   articles.js  article list (folders and link files)
//   bad-about.js the "What's Bad About" archive
//   generic.js   plain folder listing
//   home.js      site sections and live totals
//   tree.js      the File Tree page
// ---------------------------------------------------------------------------

const journal = require('./journal');
const catalogue = require('./catalogue');
const readings = require('./readings');
const books = require('./books');
const music = require('./music');
const articles = require('./articles');
const badAbout = require('./bad-about');
const generic = require('./generic');
const home = require('./home');
const tree = require('./tree');

// Every factory receives the shared context (fs, path, markdown helpers,
// contentRoot, outputRoot) and returns that section's functions.
function makeRenderers(ctx) {
  // Count exactly the direct children a reader can see in the folder.
  function folderCount(dir) {
    return ctx.fs.readdirSync(dir, { withFileTypes: true }).filter(entry => ctx.isListed(dir, entry)).length;
  }
  const musicPages = music(ctx);
  const catalogues = catalogue(ctx);
  function catalogueCount(kind, source) {
    if (kind === 'music') return musicPages.parseAlbums(source).albums.length;
    if (['films', 'games', 'links'].includes(kind)) {
      return catalogues.catalogue(ctx.parseProperties(source).body, kind).count;
    }
    return null;
  }
  function listingLink(href, title, count) {
    if (count == null) return ctx.anchor(href, ctx.escapeHtml(title));
    const total = `<span class="leader"></span><span class="total">${count}</span>`;
    return ctx.anchor(href, `<span>${ctx.escapeHtml(title)}</span>${total}`, ' class="folder-entry-link"');
  }
  const listings = { ...ctx, folderCount, catalogueCount, listingLink };
  return {
    ...journal(ctx),
    ...catalogues,
    ...readings(listings),
    ...books(listings),
    ...musicPages,
    ...articles(listings),
    ...badAbout(listings),
    ...generic(listings),
    ...home(listings),
    ...tree(ctx),
  };
}

module.exports = { makeRenderers };
