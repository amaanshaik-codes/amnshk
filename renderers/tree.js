// The nested lists draw their own branches, including when a title wraps.
const { dayToDate } = require('../lib/daycount');
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, outputName, publicLabel, displayName,
    folderDisplayName, urlPath, sortEntries, isJournalPath,
    dayFromName,
  } = ctx;

  function renderTree(sourceDir, relativeDir = '') {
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

    entries.forEach(entry => {
      const sourcePath = path.join(sourceDir, entry.name);
      const relativePath = path.join(relativeDir, entry.name);

      if (entry.isDirectory()) {
        const name = escapeHtml(publicLabel(folderDisplayName(entry.name)));
        const children = renderTree(sourcePath, relativePath);
        const link = `<a class="DIR" href="${urlPath(relativePath)}/">${name}</a><span class="total">${children.length}</span>`;
        lines.push(children.length
          ? `<li><details open><summary>${link}</summary><ul>${children.join('')}</ul></details></li>`
          : `<li>${link}</li>`);
        return;
      }

      if (entry.name.toLowerCase().endsWith('.md')) {
        const destinationName = outputName(entry.name, relativePath);
        const publicPath = path.join(relativeDir, destinationName);
        const label = escapeHtml(inJournal ? displayName(destinationName) : displayName(entry.name));
        const date = inJournal ? dayToDate(dayFromName(entry.name)) : null;
        const time = date ? `<time datetime="${date.toISOString().slice(0, 10)}">${shortDate.format(date)}</time>` : '';
        lines.push(`<li><a class="EXEC" href="${urlPath(publicPath)}">${label}${time}</a></li>`);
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
