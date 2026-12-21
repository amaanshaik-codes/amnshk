// File names are the short labels for this collection.
module.exports = (ctx) => {
  const {
    fs, path, outputName, publicLabel, displayName, urlPath,
    sortEntries,
  } = ctx;

  function badAboutEntries(sourceDir, relativeDir) {
    return sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => ctx.isListed(sourceDir, entry))
      .map((entry) => ({
        label: publicLabel(displayName(entry.name)),
        href: entry.isDirectory() ? urlPath(path.join(relativeDir, entry.name)) + '/'
          : urlPath(path.join(relativeDir, outputName(entry.name, path.join(relativeDir, entry.name)))),
        count: entry.isDirectory() ? ctx.folderCount(path.join(sourceDir, entry.name)) : null,
      }));
  }

  function renderBadAboutCollection(sourceDir, relativeDir) {
    const entries = badAboutEntries(sourceDir, relativeDir);
    if (!entries.length) return '<p>No entries yet.</p>';
    const rows = entries.map(({ href, label, count }) => `<li>${ctx.listingLink(href, label, count)}</li>`).join('');
    return `<ul class="archive-list">${rows}</ul>`;
  }

  return { badAboutEntries, renderBadAboutCollection };
};
