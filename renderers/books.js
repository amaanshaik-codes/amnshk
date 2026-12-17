// Books index: a two-column list of book pages with the author in muted type.
//
// A book note's frontmatter can name the book and author explicitly:
//
//   ---
//   title: The Accountant's Story
//   author: David Fisher
//   ---
//
// Without frontmatter the build falls back to the first `# Heading` for the
// title and the first line that starts with "By " for the author, which is the
// shape most of the book texts already use.

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, parseProperties, markdownTitle, publicLabel,
    displayName, folderDisplayName, outputName, isTextOutput, urlPath,
    sortEntries, isHiddenContent,
  } = ctx;

  function bookMeta(sourceText, fallbackTitle) {
    const note = parseProperties(sourceText);
    const sourceLines = note.body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const authorLine = sourceLines.find((line) => /^by\s+/i.test(line));
    return {
      title: markdownTitle(note.body, fallbackTitle, note.fields),
      author: note.fields.author || (authorLine ? authorLine.replace(/^by\s+/i, '') : ''),
    };
  }

  function renderBooksListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() || (entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'index.md' && !isHiddenContent(path.join(relativeDir, entry.name))));
    if (!entries.length) return '<p>No books yet.</p>';
    // Same shape as the readings and music pages: a two-column list of links, with
    // secondary information kept in muted type on the same line.
    const items = entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        return `<li><a href="${urlPath(relativePath)}/">${escapeHtml(publicLabel(folderDisplayName(entry.name)))}</a></li>`;
      }
      const destinationName = outputName(entry.name, relativePath);
      const linkPath = isTextOutput(entry.name, relativePath) ? `${path.join(relativeDir, `${destinationName}.html`)}` : path.join(relativeDir, destinationName);
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const { title, author } = bookMeta(sourceText, publicLabel(displayName(entry.name)));
      return `<li><a href="${urlPath(linkPath)}">${escapeHtml(title)}</a>${author ? ` <span class="item-note">${escapeHtml(author)}</span>` : ''}</li>`;
    }).join('');
    return `<ul class="two-col-list">${items}</ul>`;
  }

  return { renderBooksListing, bookMeta };
};
