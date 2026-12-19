// Keep every public top-level note or folder discoverable. The familiar
// sections have a reading order and live totals, new ones follow A-Z.
module.exports = ctx => {
  const { fs, path, displayName, publicLabel, escapeHtml, urlPath, outputName } = ctx;
  const order = ['journal', 'films', 'readings', 'games', 'books', 'music', "what's bad about", 'links'];
  const units = new Map([['films', 'film'], ['games', 'game'], ['links', 'site']]);
  const amount = (n, unit, plural = unit + 's') => n + ' ' + (n === 1 ? unit : plural);

  function renderHomeCategories(root, renderers) {
    const entries = ctx.sortEntries(fs.readdirSync(root, { withFileTypes: true }))
      .filter(entry => entry.name.toLowerCase() !== 'welcome.md' && ctx.isListed(root, entry))
      .map(entry => {
        const name = entry.name;
        const key = ctx.isJournalPath(name) ? 'journal' : displayName(name).toLowerCase();
        const file = path.join(root, name);
        const href = entry.isDirectory() ? urlPath(name) + '/' : urlPath(outputName(name, name));
        let detail = '';
        if (entry.isDirectory()) {
          if (key === 'journal') detail = amount(renderers.journalEntries(file).length, 'entry', 'entries');
          if (key === 'readings') detail = amount(renderers.readingCategories(file, name).reduce((sum, c) => sum + c.count, 0), 'article');
          if (key === 'books') detail = amount(fs.readdirSync(file, { withFileTypes: true }).filter(e => e.isFile() && ctx.isListed(file, e)).length, 'book');
          if (ctx.isBadAboutPath(name)) detail = amount(renderers.badAboutEntries(file, name).length, 'essay');
        } else {
          const source = fs.readFileSync(file, 'utf8');
          if (key === 'music') detail = amount(renderers.parseAlbums(source).albums.length, 'album');
          const unit = units.get(key);
          if (unit) detail = amount(renderers.catalogue(ctx.parseProperties(source).body, key).count, unit);
        }
        const rank = order.indexOf(key);
        return { rank: rank < 0 ? order.length : rank, href, detail, label: publicLabel(displayName(name)) };
      }).sort((a,b) => a.rank - b.rank);
    if (!entries.length) return '';
    const links = entries.map(({href, detail, label}) =>
      `<li><a href="${href}">${escapeHtml(label)}</a>${detail ? `<span class="leader"></span><span class="total">${detail}</span>` : ''}</li>`).join('');
    return `<nav class="contents" aria-label="Contents"><h2>Contents</h2><ul>${links}</ul></nav>`;
  }
  return { renderHomeCategories };
};
