// Journal pages: a grid of day-of-life numbers, newest first.
//
// Each entry is one note in the journal folder. Its file name carries the
// date (17-11-2026.md, 2026-11-17.md, "November 17 2026.md" or a bare day
// number) and the build turns that date into a day-of-life number, so the URL
// and the label always match: 07768, not 17-11-2026.

const path = require('path');

module.exports = (ctx) => {
  const {
    fs, dayFromName, formatDay, outputName, urlPath,
    isJournalPath, isHiddenContent, parseProperties, folderDisplayName,
  } = ctx;

  function journalEntries(sourceDir) {
    return fs.readdirSync(sourceDir, { withFileTypes: true })
      .filter((entry) => !entry.isDirectory() && entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'index.md' && !isHiddenContent(entry.name))
      .map((entry) => ({ entry, day: dayFromName(entry.name) }))
      .filter((item) => item.day !== null)
      .sort((a, b) => b.day - a.day);
  }

  function renderJournalListing(sourceDir, relativeDir) {
    // The label is always the day-of-life number, derived from the entry's date.
    // A filename that is already a bare number carries no other date, so its number
    // is used as-is; dated filenames are converted. Nothing is read from the body.
    const entries = journalEntries(sourceDir);
    if (!entries.length) return '<p>No journal entries yet.</p>';
    const items = entries
      .map(({ entry, day }) => {
        const href = urlPath(path.join(relativeDir, outputName(entry.name, path.join(relativeDir, entry.name))));
        return `<li><a href="${href}">${formatDay(day)}</a></li>`;
      })
      .join('');
    return `<ul class="journal-list">${items}</ul>`;
  }

  // The single line scrolling in the header: the newest entry, flattened to
  // plain text. Leading blank lines and the date line are skipped, so a note
  // that opens with an empty line or a timestamp still produces a sensible
  // preview.
  function latestJournalTicker(contentRoot) {
    const journalRoot = journalContentDir(contentRoot);
    if (!journalRoot) return '';
    const files = journalEntries(journalRoot);
    if (!files.length) return '';
    const source = parseProperties(fs.readFileSync(path.join(journalRoot, files[0].entry.name), 'utf8')).body;
    const preview = source
      .split(/\r?\n/)
      .map((value) => value.replace(/^\s*[-*+]\s+/, '').replace(/^\s*#{1,6}\s+/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`>#=~]/g, '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .filter((value, index) => !(index === 0 && /^\d{1,2}:\d{2}\s+(?:am|pm)?\s*\w*\s*\d{1,2}\s+\w+\s+\d{4}$/i.test(value)))
      .join(' ');
    if (!preview) return '';
    return `<div class="journal-ticker" aria-label="Latest journal entry"><div class="journal-ticker-track"><span>${ctx.escapeHtml(preview)}</span><span aria-hidden="true">${ctx.escapeHtml(preview)}</span></div></div>`;
  }

  function journalContentDir(contentRoot) {
    // Find the journal folder by name, whatever its spacing or capitalisation.
    for (const entry of fs.readdirSync(contentRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && isJournalPath(entry.name)) return path.join(contentRoot, entry.name);
    }
    return null;
  }

  return {
    journalEntries,
    renderJournalListing,
    latestJournalTicker,
    journalContentDir,
    folderDisplayName,
  };
};
