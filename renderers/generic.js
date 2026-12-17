// Generic folder: any folder that is not one of the special sections. Lists
// its pages and subfolders A-Z, each with a small kind label ("folder",
// "page", "plain text").

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, parseProperties, markdownTitle, outputName,
    displayName, folderDisplayName, publicLabel, isTextOutput, urlPath,
    sortEntries, isHiddenContent,
  } = ctx;

  function renderFolderListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() || (entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'index.md' && !isHiddenContent(path.join(relativeDir, entry.name))));
    if (!entries.length) return '<p>No entries yet.</p>';
    const items = entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        return `<li class="folder-entry"><a class="folder-entry-link DIR" href="${urlPath(relativePath)}/"><span class="folder-entry-title">${escapeHtml(publicLabel(folderDisplayName(entry.name)))}</span><span class="folder-entry-kind">folder</span></a></li>`;
      }
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const note = parseProperties(sourceText);
      const destinationName = outputName(entry.name, relativePath);
      const destinationPath = path.join(relativeDir, destinationName);
      const linkPath = isTextOutput(entry.name, relativePath) ? `${destinationPath}.html` : destinationPath;
      const title = markdownTitle(note.body, publicLabel(displayName(entry.name)), note.fields);
      const kind = isTextOutput(entry.name, relativePath) ? 'plain text' : 'page';
      return `<li class="folder-entry"><a class="folder-entry-link EXEC" href="${urlPath(linkPath)}"><span class="folder-entry-title">${escapeHtml(title)}</span><span class="folder-entry-kind">${kind}</span></a></li>`;
    });
    return `<ul class="folder-list">${items.join('')}</ul>`;
  }

  return { renderFolderListing };
};
