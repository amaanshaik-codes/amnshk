// File Tree: the classic `tree` listing of Content/, as on a Unix terminal.
// Each note links to its page. Journal entries use their day number.
const { dayToDate } = require('../lib/daycount');
const dateLabel = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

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
        const name = escapeHtml(publicLabel(folderDisplayName(entry.name)));
        const children = renderTree(sourcePath, relativePath, childIndent);
        const link = `<a class="DIR" href="${urlPath(relativePath)}/">${name}</a>`;
        // The folder link and the disclosure are two distinct controls.
        // Keep large archives folded so later sections remain easy to find.
        lines.push(children.length
          ? `<div class="tree-branch">${prefix}${link}</span>
              <details${children.length < 12 ? ' open' : ''}><summary><span class="sr-only">${name}, </span>${children.length}<span class="sr-only"> ${children.length === 1 ? 'item' : 'items'}</span></summary>${children.join('')}</details>
            </div>`
          : `${prefix}${link}</span>`);
        return;
      }

      if (entry.name.toLowerCase().endsWith('.md')) {
        const destinationName = outputName(entry.name, relativePath);
        const publicPath = path.join(relativeDir, destinationName);
        const date = inJournal ? dayToDate(dayFromName(entry.name)) : null;
        const stamp = date ? ` <time datetime="${date.toISOString().slice(0, 10)}">${dateLabel.format(date)}</time>` : '';
        const title = escapeHtml(inJournal ? displayName(destinationName) : displayName(entry.name));
        lines.push(`${prefix}<a class="EXEC" href="${urlPath(publicPath)}"><span>${title}</span>${stamp}</a></span>`);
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
