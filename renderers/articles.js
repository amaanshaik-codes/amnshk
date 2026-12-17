// Articles: a flat archive of articles. Each is either a folder (a collection)
// or a link note, and both flatten to the same list.
//
// A link note is one link per line:
//
//   [Some article](https://example.com/post)
//   [Another article](https://example.com/other)
//
// Note files are sorted A-Z by title.

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, parseProperties, outputName, publicLabel, displayName,
    folderDisplayName, urlPath, sortEntries, isHiddenContent,
  } = ctx;

  function sortArticleLinks(sourceText) {
    const lines = sourceText.split(/\r?\n/);
    const nonEmptyLines = lines.map((line) => line.trim()).filter(Boolean);
    const linkLines = nonEmptyLines.filter((line) => /^\[[^\]]+\]\([^)]+\)$/.test(line));
    if (linkLines.length < 2 || linkLines.length !== nonEmptyLines.length) return sourceText;
    return [...linkLines].sort((a, b) => {
      const aLabel = a.match(/^\[([^\]]+)\]/)[1];
      const bLabel = b.match(/^\[([^\]]+)\]/)[1];
      return aLabel.localeCompare(bLabel, undefined, { sensitivity: 'base' });
    }).join('\n\n');
  }

  function collectArticles(sourceDir, relativeDir) {
    const articles = [];
    for (const entry of sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))) {
      const relativePath = path.join(relativeDir, entry.name);
      if (isHiddenContent(relativePath) || entry.name.toLowerCase() === 'index.md') continue;
      if (entry.isDirectory()) {
        articles.push({
          title: publicLabel(folderDisplayName(entry.name)),
          href: `${urlPath(relativePath)}/`,
        });
        continue;
      }
      if (!entry.name.toLowerCase().endsWith('.md')) continue;
      const note = parseProperties(fs.readFileSync(path.join(sourceDir, entry.name), 'utf8'));
      const destinationName = outputName(entry.name, relativePath);
      const linkPath = path.join(relativeDir, destinationName);
      articles.push({
        title: note.fields.title || publicLabel(displayName(entry.name)),
        href: urlPath(linkPath),
      });
    }
    return articles;
  }

  function renderArticlesListing(sourceDir, relativeDir) {
    const articles = collectArticles(sourceDir, relativeDir);
    if (!articles.length) return '<p>No articles yet.</p>';
    const items = articles.map((article) => `<li><a href="${article.href}">${escapeHtml(article.title)}</a></li>`).join('');
    return `<ul class="plain-list">${items}</ul>`;
  }

  return { sortArticleLinks, collectArticles, renderArticlesListing };
};
