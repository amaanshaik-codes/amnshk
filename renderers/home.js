// Home page: the Browse strip. Everything at the top level of Content/ appears
// in it - pages and folders alike - so anything added to the vault shows up
// without a code change. Welcome.md is the home page itself and is excluded.

module.exports = (ctx) => {
  const {
    fs, escapeHtml, outputName, publicLabel, displayName, urlPath,
    sortEntries, isHiddenContent, isTextOutput,
  } = ctx;

  function renderHomeCategories(contentRoot) {
    const entries = sortEntries(fs.readdirSync(contentRoot, { withFileTypes: true }))
      .filter((entry) => !['index.md', 'welcome.md'].includes(entry.name.toLowerCase()) && !isHiddenContent(entry.name))
      .filter((entry) => entry.isDirectory() || entry.name.toLowerCase().endsWith('.md'));
    if (!entries.length) return '';
    const links = entries.map((entry, index) => {
      const separator = index ? '<span class="category-separator" aria-hidden="true"> | </span>' : '';
      if (entry.isDirectory()) {
        return `${separator}<a class="category-link" href="${urlPath(entry.name)}/">${escapeHtml(publicLabel(entry.name))}</a>`;
      }
      const relativePath = entry.name;
      const destinationName = outputName(entry.name, relativePath);
      const linkPath = isTextOutput(entry.name, relativePath) ? `${destinationName}.html` : destinationName;
      return `${separator}<a class="category-link" href="${urlPath(linkPath)}">${escapeHtml(publicLabel(displayName(destinationName)))}</a>`;
    }).join('');
    return links ? `<h2>Browse</h2><div class="category-links">${links}</div>` : '';
  }

  return { renderHomeCategories };
};
