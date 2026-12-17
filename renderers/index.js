// ---------------------------------------------------------------------------
// Page layouts, grouped by the page they produce.
//
// One module per kind of page. Each file is named after the page it controls
// and documents the exact line format that section's notes should use:
//
//   journal.js   journal listing (grid of day numbers, newest first)
//   readings.js  category index + a category page (letter groups)
//   books.js     books index (two-column list with author)
//   music.js     the album catalogue on music.md
//   articles.js  article list (folders and link files)
//   bad-about.js the "What's Bad About" strip and archive
//   generic.js   plain folder listing
//   tags.js      tag index + tagged-note list
//   home.js      the home page Browse strip
//   tree.js      the File Tree page
// ---------------------------------------------------------------------------

const journal = require('./journal');
const readings = require('./readings');
const books = require('./books');
const music = require('./music');
const articles = require('./articles');
const badAbout = require('./bad-about');
const generic = require('./generic');
const tags = require('./tags');
const home = require('./home');
const tree = require('./tree');

// Every factory receives the shared context (fs, path, markdown helpers,
// contentRoot, outputRoot) and returns that section's functions.
function makeRenderers(ctx) {
  return {
    ...journal(ctx),
    ...readings(ctx),
    ...books(ctx),
    ...music(ctx),
    ...articles(ctx),
    ...badAbout(ctx),
    ...generic(ctx),
    ...tags(ctx),
    ...home(ctx),
    ...tree(ctx),
  };
}

module.exports = { makeRenderers };
