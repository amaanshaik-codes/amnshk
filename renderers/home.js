// Keep every public top-level note or folder discoverable. The familiar
// sections have a reading order and live totals, new ones follow A-Z.
module.exports = ctx => {
  const { fs, path, displayName, publicLabel, escapeHtml, urlPath, outputName } = ctx;
  const order = ['journal', 'readings', 'books', "what's bad about", 'films', 'games', 'music', 'links'];
  const icons = new Map(order.map(key => [key, key === "what's bad about" ? 'essays' : key]));
  const units = new Map([['films', 'film'], ['games', 'game'], ['links', 'site']]);
  const amount = (n, unit, plural = unit + 's') => ({ n, label: n + ' ' + (n === 1 ? unit : plural) });

  function siteSections(root, renderers) {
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
        const icon = icons.get(key) || (entry.isDirectory() ? 'folder' : 'page');
        return { rank: rank < 0 ? order.length : rank, href, detail, label: publicLabel(displayName(name)), icon };
      }).sort((a,b) => a.rank - b.rank);
    return entries;
  }

  function sectionList(sections, currentPath) {
    const links = sections.map(({ href, detail, label, icon }) => {
      const current = currentPath === href;
      const ancestor = href.endsWith('/') && currentPath.startsWith(href);
      const count = detail ? `<span class="leader"></span><span class="total" title="${detail.label}"><span aria-hidden="true">${detail.n}</span><span class="sr-only">${detail.label}</span></span>` : '';
      const content = `<span>${escapeHtml(label)}</span>${count}`;
      const link = current
        ? `<span aria-current="page">${content}</span>`
        : `<a href="${href}"${ancestor ? ' aria-current="location"' : ''}>${content}</a>`;
      return `<li data-icon="${icon}">${link}</li>`;
    }).join('');
    return '<ul class="sections">' + links + '</ul>';
  }

  return { siteSections, sectionList };
};
