// File Tree: the classic `tree` listing of Content/, as on a Unix terminal.
// Each note links to its page; journal entries link to their plain-text file,
// because that is the version of the entry the tree is about.

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, outputName, publicLabel, displayName,
    folderDisplayName, urlPath, sortEntries, isJournalPath,
    dayFromName,
  } = ctx;

  // ASCII tree branches match tree 1.8.0's -A output style.
  function renderTree(sourceDir, relativeDir = '', indent = '') {
    const inJournal = isJournalPath(relativeDir);
    let entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => ctx.isListed(sourceDir, entry));
    // Journal entries are named by day number, not by date, so plain A-Z puts 0955
    // before 412 and reads as random. Newest-first is the only useful order.
    if (inJournal) {
      entries = entries.slice().sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
        const an = dayFromName(a.name);
        const bn = dayFromName(b.name);
        if (an !== null && bn !== null) return bn - an;
        if (an !== null) return -1;
        if (bn !== null) return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
    }
    const lines = [];

    entries.forEach((entry, index) => {
      const isLast = index === entries.length - 1;
      const branch = isLast ? '\u2514\u2500\u2500 ' : '\u251c\u2500\u2500 ';
      const prefix = `<span class="tree-line"><span aria-hidden="true">${indent}${branch}</span>`;
      const childIndent = indent + (isLast ? '    ' : '\u2502   ');
      const sourcePath = path.join(sourceDir, entry.name);
      const relativePath = path.join(relativeDir, entry.name);

      if (entry.isDirectory()) {
        lines.push(`${prefix}<a class="DIR" href="${urlPath(relativePath)}/">${escapeHtml(publicLabel(folderDisplayName(entry.name)))}</a></span>`);
        lines.push(...renderTree(sourcePath, relativePath, childIndent));
        return;
      }

      if (entry.name.toLowerCase().endsWith('.md')) {
        const destinationName = outputName(entry.name, relativePath);
        const publicPath = path.join(relativeDir, destinationName);
        // The tree is a source listing: journal entries link to their plain-text
        // file, everything else to its page.
        const linkPath = inJournal
          ? publicPath.replace(/\.html$/i, '.txt')
          : publicPath;
        lines.push(`${prefix}<a class="EXEC" href="${urlPath(linkPath)}">${escapeHtml(inJournal ? displayName(destinationName) : displayName(entry.name))}</a></span>`);
      }
    });

    return lines;
  }

  function countDirectories(directory) {
    return sortEntries(fs.readdirSync(directory, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .reduce((total, entry) => total + 1 + countDirectories(path.join(directory, entry.name)), 0);
  }

  function countFiles(directory) {
    return sortEntries(fs.readdirSync(directory, { withFileTypes: true }))
      .reduce((total, entry) => {
        if (entry.isDirectory()) return total + countFiles(path.join(directory, entry.name));
        return total + (entry.name.toLowerCase().endsWith('.md') && ctx.isListed(directory, entry) ? 1 : 0);
      }, 0);
  }

  return { renderTree, countDirectories, countFiles };
};
