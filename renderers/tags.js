// Tags: the tag index and the list of notes for one tag.
//
// Tags come from a note's frontmatter:
//
//   ---
//   tags: [meta, data]
//   ---
//
// or an indented list:
//
//   tags:
//     - meta
//     - data

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, parseProperties, markdownTitle, fixedJournalTitle,
    outputName, publicLabel, displayName, urlPath, sortEntries, isHiddenContent,
    isJournalPath, isTextOutput, slugify,
  } = ctx;

  function collectTaggedEntries(contentRoot) {
    const entries = [];
    const walk = (directory, relativeDir) => {
      for (const entry of sortEntries(fs.readdirSync(directory, { withFileTypes: true }))) {
        const sourcePath = path.join(directory, entry.name);
        const relativePath = path.join(relativeDir, entry.name);
        if (entry.isDirectory()) {
          walk(sourcePath, relativePath);
          continue;
        }
        if (!entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase() === 'index.md' || isHiddenContent(relativePath)) continue;
        const sourceText = fs.readFileSync(sourcePath, 'utf8');
        const note = parseProperties(sourceText);
        if (!note.tags.length) continue;
        const destinationName = outputName(entry.name, relativePath);
        const destinationPath = path.join(path.dirname(relativePath), destinationName);
        const linkPath = isTextOutput(entry.name, relativePath) ? `${destinationPath}.html` : destinationPath;
        entries.push({
          title: isJournalPath(path.dirname(relativePath))
            ? (note.fields.title || fixedJournalTitle(sourceText, publicLabel(displayName(entry.name))))
            : markdownTitle(note.body, publicLabel(displayName(entry.name)), note.fields),
          path: relativePath,
          href: urlPath(linkPath),
          tags: note.tags,
          date: entryDate(relativePath, entry.name, note.fields),
        });
      }
    };
    walk(contentRoot, '');
    return entries;
  }

  // A sortable YYYY-MM-DD date for an entry, or '' when it has none. Frontmatter
  // wins; journal files carry the day in their name; a YYYY folder is the last
  // resort.
  function entryDate(relativePath, fileName, fields = {}) {
    if (fields.date) return fields.date;
    const fromName = fileName.match(/^(\d{2})-(\d{2})-(\d{4})\.md$/i);
    if (fromName) return `${fromName[3]}-${fromName[2]}-${fromName[1]}`;
    const yearDir = relativePath.split(path.sep).find((part) => /^\d{4}$/.test(part));
    return yearDir ? `${yearDir}-01-01` : '';
  }

  function tagSlug(tag) {
    return slugify(tag);
  }

  function renderTagIndex(entries) {
    const tags = new Map();
    for (const entry of entries) {
      for (const tag of entry.tags) {
        if (!tags.has(tag)) tags.set(tag, []);
        tags.get(tag).push(entry);
      }
    }
    const sortedTags = [...tags.keys()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    if (!sortedTags.length) return '<p>No tags yet.</p>';
    const items = sortedTags
      .map((tag) => `<li><a href="${urlPath(path.join('tags', tagSlug(tag)))}/">${escapeHtml(tag)}</a>(${tags.get(tag).length})</li>`)
      .join('');
    return `<ul class="tag-list">${items}</ul>`;
  }

  function renderTaggedNotes(entries, tag) {
    const matching = entries
      .filter((entry) => entry.tags.some((entryTag) => entryTag.toLowerCase() === tag.toLowerCase()))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    const items = matching.map((entry) => `<li><a href="${entry.href}">${escapeHtml(entry.title)}</a></li>`).join('');
    const empty = matching.length ? '' : '<p>No notes with this tag.</p>';
    return `<h2>#${escapeHtml(tag)}</h2><ul class="plain-list">${items}</ul>${empty}`;
  }

  return { collectTaggedEntries, entryDate, tagSlug, renderTagIndex, renderTaggedNotes };
};
