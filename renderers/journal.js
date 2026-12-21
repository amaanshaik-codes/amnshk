// Day numbers remain the permalinks. Calendar dates are derived from those
// numbers in UTC, including when a note has no written timestamp.
const { dayToDate } = require('../lib/daycount');
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

module.exports = (ctx) => {
  const { fs, path, dayFromName, formatDay, urlPath, escapeHtml, parseProperties } = ctx;
  const dateLine = /^((?:\d{1,2}:\d{2}[ \t]*(?:am|pm)?[ \t]*)?(?:\w+[ \t]+)?\d{1,2}[ \t]+\w+[ \t]+\d{4})[ \t]*(?:\r?\n|$)/i;
  const cache = new Map();
  function journalArchive(sourceDir) {
    if (!cache.has(sourceDir)) {
      const entries = fs.readdirSync(sourceDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && ctx.isListed(sourceDir, entry))
        .map(entry => ({ entry, day: dayFromName(entry.name) }))
        .filter(item => item.day !== null)
        .sort((a, b) => b.day - a.day);
      const positions = new Map(entries.map(({ day }, index) => [day, index]));
      cache.set(sourceDir, { entries, positions });
    }
    return cache.get(sourceDir);
  }

  function journalEntries(sourceDir) {
    return journalArchive(sourceDir).entries;
  }

  function journalHref(dir, day) {
    return urlPath(path.join(dir, formatDay(day) + '.html'));
  }

  function renderJournalEntry(body, dir, day) {
    const date = dayToDate(day);
    const text = body.trim();
    const timestamp = text.match(dateLine);
    const label = timestamp ? timestamp[1] : dateFormat.format(date);
    const prose = ctx.markdownToHtml(text.replace(dateLine, ''), dir, { preserveLines: true });
    return `<article class="reader journal-entry">
      <time datetime="${date.toISOString().slice(0, 10)}">${escapeHtml(label)}</time>
      ${prose}
    </article>`;
  }

  function journalNavigation(sourceDir, dir, day) {
    const { entries, positions } = journalArchive(sourceDir);
    const index = positions.get(day);
    if (index === undefined) return '';
    function link(item, rel, label) {
      return item
        ? `<a rel="${rel}" href="${journalHref(dir, item.day)}">${label}</a>`
        : `<span aria-disabled="true">${label}</span>`;
    }
    // The archive is newest first. Move between written days, skipping gaps.
    return `<nav class="entry-nav" aria-label="Journal entries">
      ${link(entries[index + 1], 'prev', '&lt; Previous entry')}
      ${link(entries[index - 1], 'next', 'Next entry &gt;')}
    </nav>`;
  }

  function calendarMonth(dir, month, days) {
    const date = dayToDate(days.values().next().value);
    const year = date.getUTCFullYear();
    const m = date.getUTCMonth();
    const offset = (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const headings = weekdays.map(name => `<th scope="col" aria-label="${name}">${name.slice(0, 2)}</th>`).join('');
    const weeks = [];
    for (let start = 1 - offset; start <= length; start += 7) {
      const cells = [];
      for (let n = start; n < start + 7; n++) {
        const day = days.get(n);
        if (day === undefined) {
          cells.push(`<td>${n >= 1 && n <= length ? n : ''}</td>`);
          continue;
        }
        const iso = dayToDate(day).toISOString().slice(0, 10);
        const label = `${n} ${month}, Day ${formatDay(day)}`;
        cells.push(`<td><a href="${journalHref(dir, day)}" aria-label="${label}" title="${label}"><time datetime="${iso}">${n}</time></a></td>`);
      }
      weeks.push(`<tr>${cells.join('')}</tr>`);
    }
    const count = days.size === 1 ? '1 entry' : `${days.size} entries`;
    return `<table class="calendar"><caption>${month}<span>${count}</span></caption>
      <thead><tr>${headings}</tr></thead><tbody>${weeks.join('')}</tbody></table>`;
  }

  function renderJournalListing(sourceDir, relativeDir) {
    const months = new Map();
    for (const { day } of journalEntries(sourceDir)) {
      const date = dayToDate(day);
      const month = monthFormat.format(date);
      if (!months.has(month)) months.set(month, new Map());
      months.get(month).set(date.getUTCDate(), day);
    }
    if (!months.size) return '<p>No journal entries yet.</p>';
    const tables = Array.from(months, ([month, days]) => calendarMonth(relativeDir, month, days));
    return `<div class="calendars">${tables.join('')}</div>`;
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
    return `<section class="latest"><h2>Latest journal entry</h2>
      <div><a href="${journalHref(dir.name, day)}">Day ${formatDay(day)}</a>
      <time datetime="${dayToDate(day).toISOString().slice(0, 10)}">${dateFormat.format(dayToDate(day))}</time></div>
      ${snippet ? `<p>${escapeHtml(snippet)}</p>` : ''}</section>`;
  }

  return { journalEntries, renderJournalListing, renderJournalEntry, journalNavigation, latestJournal };
};
