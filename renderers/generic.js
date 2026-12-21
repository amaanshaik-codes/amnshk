// Folders show the number of visible children. Catalogues show their items.
module.exports = (ctx) => {
  const {
    fs, path, parseProperties, markdownTitle, outputName,
    displayName, folderDisplayName, publicLabel, urlPath, sortEntries,
  } = ctx;

  function renderFolderListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter(entry => ctx.isListed(sourceDir, entry));
    if (!entries.length) return '<p>No entries yet.</p>';
    const items = entries.map(entry => {
      const sourcePath = path.join(sourceDir, entry.name);
      const relativePath = path.join(relativeDir, entry.name);
      let title, href, count;
      if (entry.isDirectory()) {
        title = publicLabel(folderDisplayName(entry.name));
        href = urlPath(relativePath) + '/';
        count = ctx.folderCount(sourcePath);
      } else {
        const source = fs.readFileSync(sourcePath, 'utf8');
        const note = parseProperties(source);
        title = markdownTitle(note.body, publicLabel(displayName(entry.name)), note.fields);
        href = urlPath(path.join(relativeDir, outputName(entry.name, relativePath)));
        count = ctx.catalogueCount(ctx.noteKind(relativePath), source);
      }
      return `<li>${ctx.listingLink(href, title, count)}</li>`;
    });
    return `<ul class="folder-list">${items.join('')}</ul>`;
  }

  return { renderFolderListing };
};
