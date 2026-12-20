// File names are the short labels for this collection.
module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, outputName, publicLabel, displayName, urlPath,
    sortEntries,
  } = ctx;

  function badAboutEntries(sourceDir, relativeDir) {
    return sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => entry.name.toLowerCase().endsWith('.md') && ctx.isListed(sourceDir, entry))
      .map((entry) => ({
        label: publicLabel(displayName(entry.name)),
        href: urlPath(path.join(relativeDir, outputName(entry.name, path.join(relativeDir, entry.name)))),
      }));
  }

  function renderBadAboutCollection(sourceDir, relativeDir) {
    const entries = badAboutEntries(sourceDir, relativeDir);
    if (!entries.length) return '<p>No entries yet.</p>';
    const rows = entries.map((entry) => `<li><a href="${entry.href}"><span>${escapeHtml(entry.label)}</span></a></li>`).join('');
    return `<ul class="archive-list">${rows}</ul>`;
  }

  return { badAboutEntries, renderBadAboutCollection };
};
