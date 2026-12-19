// Day numbers remain the permalinks. Calendar dates are derived from those
// numbers in UTC, including when a note has no written timestamp.
const { dayToDate } = require('../lib/daycount');
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

module.exports = (ctx) => {
  const { fs, path, dayFromName, formatDay, urlPath, escapeHtml, parseProperties } = ctx;
  const dateLine = /^((?:\d{1,2}:\d{2}[ \t]*(?:am|pm)?[ \t]*)?(?:\w+[ \t]+)?\d{1,2}[ \t]+\w+[ \t]+\d{4})[ \t]*(?:\r?\n|$)/i;
  const cache = new Map();
  function journalEntries(sourceDir) {
    if (!cache.has(sourceDir)) {
      const entries = fs.readdirSync(sourceDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && ctx.isListed(sourceDir, entry))
        .map(entry => ({ entry, day: dayFromName(entry.name) }))
        .filter(item => item.day !== null)
        .sort((a, b) => b.day - a.day);
      cache.set(sourceDir, entries);
    }
    return cache.get(sourceDir);
  }

  function journalHref(dir, day) {
    return urlPath(path.join(dir, formatDay(day) + '.html'));
  }

  function renderJournalListing(sourceDir, relativeDir) {
    const months = new Map();
    for (const { day } of journalEntries(sourceDir)) {
      const date = dayToDate(day);
      const month = monthFormat.format(date);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(`<li><a href="${journalHref(relativeDir, day)}"><span>${formatDay(day)}</span> <time datetime="${date.toISOString().slice(0, 10)}">${date.getUTCDate()} ${month.split(' ')[0].slice(0, 3)}</time></a></li>`);
    }
    if (!months.size) return '<p>No journal entries yet.</p>';
    return '<p class="archive-key">Each number marks a day of my life.</p>' +
      Array.from(months, ([month, items]) => `<h2 class="month">${month}</h2><ul class="journal-list">${items.join('')}</ul>`).join('');
  }

  function journalPage(sourceDir, relativeDir, name, note) {
    const entries = journalEntries(sourceDir);
    const index = entries.findIndex(item => item.entry.name === name);
    const day = dayFromName(name);
    if (day === null) throw new Error(`${relativeDir}/${name} needs a valid journal date or day number`);
    const number = formatDay(day);
    const date = dateFormat.format(dayToDate(day));
    const title = note.fields.title || `Day ${number}`;
    const adjacent = (item, label) => item ? `<a href="${journalHref(relativeDir, item.day)}">${label}</a>` : '<span></span>';
    const pager = `<nav class="pager" aria-label="Journal entries">${adjacent(entries[index + 1], '← Older')}<a href="${urlPath(path.join(relativeDir, number + '.txt'))}">Plain text</a>${adjacent(entries[index - 1], 'Newer →')}</nav>`;
    const timestamp = note.body.trim().match(dateLine);
    const body = timestamp ? note.body.trim().slice(timestamp[0].length) : note.body;
    const dateline = timestamp ? timestamp[1] : date;
    return { title, body: `<article class="reader"><p class="dateline">${escapeHtml(dateline)}</p>${ctx.markdownToHtml(body, relativeDir)}${pager}</article>` };
  }

  function latestJournal(contentRoot) {
    const dir = ctx.sortEntries(fs.readdirSync(contentRoot, { withFileTypes: true })).find(entry => entry.isDirectory() && ctx.isJournalPath(entry.name));
    if (!dir) return '';
    const root = path.join(contentRoot, dir.name);
    const latest = journalEntries(root)[0];
    if (!latest) return '';
    const { day, entry } = latest;
    const source = parseProperties(fs.readFileSync(path.join(root, entry.name), 'utf8')).body;
    const line = ctx.firstContentLine(source.trim().replace(dateLine, ''));
    const preview = ctx.stripInline(line || '');
    const snippet = preview.length > 130 ? preview.slice(0, 130).replace(/\s+\S*$/, '') + '…' : preview;
    return `<aside class="latest"><strong>Latest journal entry</strong> &nbsp; <a href="${journalHref(dir.name, day)}">Day ${formatDay(day)}</a> &middot; ${dateFormat.format(dayToDate(day))}${snippet ? `<p>${escapeHtml(snippet)}</p>` : ''}</aside>`;
  }

  return { journalEntries, renderJournalListing, journalPage, latestJournal };
};
