// Keep every public top-level note or folder discoverable. The familiar
// sections have a reading order and live totals, new ones follow A-Z.
module.exports = ctx => {
  const { fs, path, displayName, publicLabel, escapeHtml, urlPath, outputName } = ctx;
  const order = ['journal', 'readings', 'writings', 'books', "what's bad about", 'films', 'games', 'music', 'links'];
  const units = new Map([['films', 'film'], ['games', 'game'], ['links', 'site'], ['music', 'album']]);
  const amount = (n, unit, plural = unit + 's') => ({ n, label: n + ' ' + (n === 1 ? unit : plural) });

  function siteSections(root, renderers) {
    const entries = ctx.sortEntries(fs.readdirSync(root, { withFileTypes: true }))
      .filter(entry => entry.name.toLowerCase() !== 'welcome.md' && ctx.isListed(root, entry))
      .map(entry => {
        const name = entry.name;
        const key = entry.isDirectory()
          ? ctx.isJournalPath(name) ? 'journal' : name.toLowerCase().replace(/^my /, '')
          : displayName(name).toLowerCase();
        const file = path.join(root, name);
        const href = entry.isDirectory() ? urlPath(name) + '/' : urlPath(outputName(name, name));
        let detail = '';
        if (entry.isDirectory()) {
          if (key === 'journal') detail = amount(renderers.journalEntries(file).length, 'entry', 'entries');
          else if (ctx.isReadingsPath(name)) {
            const categories = renderers.readingCategories(file, name);
            detail = categories.some(c => c.isFolder)
              ? amount(categories.length, 'category', 'categories')
              : amount(categories.reduce((sum, c) => sum + c.count, 0), 'article');
          } else {
            const unit = ctx.isBooksPath(name) ? 'book' : ctx.isBadAboutPath(name) ? 'essay' : 'item';
            detail = amount(ctx.folderCount(file), unit);
          }
        } else {
          const unit = units.get(key);
          if (unit) detail = amount(ctx.catalogueCount(key, fs.readFileSync(file, 'utf8')), unit);
        }
        const rank = order.indexOf(key);
        return { rank: rank < 0 ? order.length : rank, href, detail, label: publicLabel(displayName(name)) };
      }).sort((a,b) => a.rank - b.rank);
    return entries;
  }

  function sectionList(sections) {
    const links = sections.map(({ href, detail, label }) => {
      const count = detail ? `<span class="leader"></span><span class="total" title="${detail.label}"><span aria-hidden="true">${detail.n}</span><span class="sr-only">${detail.label}</span></span>` : '';
      const content = `<span>${escapeHtml(label)}</span>${count}`;
      return `<li><a href="${href}">${content}</a></li>`;
    }).join('');
    return '<ul class="sections">' + links + '</ul>';
  }

  return { siteSections, sectionList };
};
