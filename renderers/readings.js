// Readings pages.
//
// Each category is one note in Content/Readings/ (People, Psychology, ...).
// A category note is grouped by letter headings (`# A`, `# B`, ...) and each
// entry is one line:
//
//   [Title](url)          bare link - no bullet
//   - [Title](url)        bulleted link
//
// Anything else (a line of prose) sits under the current heading as a note.
// The build never reorders entries: they appear under the letter you wrote
// them under, in the order you wrote them. `validate.js` checks that each
// entry's first letter matches its heading.

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, escapeAttr, inlineMarkdown, sortEntries,
    outputName, urlPath, publicLabel, displayName,
  } = ctx;

  // Splits one entry line into { bulleted, title, href, note }.
  //
  //   [Title](url)
  //   - [Title](url)
  //   [Title](url) any note after the link
  //
  // The URL may itself contain parentheses (Wikipedia does: ..._(psychology)),
  // so the href is read with a small scan that balances brackets instead of a
  // regex that would stop at the first `)` and leave it as a note.
  function parseReadingLine(line) {
    const match = line.match(/^\s*(?:([-*+])\s+)?\[([^\]]+)\]\(/);
    if (!match) return null;
    const bulleted = Boolean(match[1]);
    const title = match[2];
    let depth = 1;
    let i = match[0].length;
    for (; i < line.length; i += 1) {
      const char = line[i];
      if (char === '\\') { i += 1; continue; }
      if (char === '(') depth += 1;
      else if (char === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) return null;
    const href = line.slice(match[0].length, i).trim();
    if (!href) return null;
    return { bulleted, title, href, note: line.slice(i + 1).trim() };
  }

  function renderReadingCategory(body, relativeDir) {
    const lines = ctx.parseProperties(body).body.split(/\r?\n/);
    const groups = [];
    let current = { letter: '', items: [], prose: [] };
    for (const line of lines) {
      const heading = line.match(/^#{1,6}\s+(.+)$/);
      // Track whether the author actually wrote a bullet: only then print one.
      const entry = heading ? null : parseReadingLine(line);
      if (heading) {
        if (current.items.length || current.prose.length) groups.push(current);
        current = { letter: heading[1].trim(), items: [], prose: [] };
      } else if (entry) {
        current.items.push(entry);
      } else if (line.trim() && !/^-{3,}$/.test(line.trim())) {
        current.prose.push(line);
      }
      // A `---` divider separates letters and carries no meaning of its own.
    }
    if (current.items.length || current.prose.length || current.letter) groups.push(current);

    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    const rendered = groups.map((group) => {
      const prose = group.prose.length ? `<p>${inlineMarkdown(group.prose.join(' '), relativeDir)}</p>` : '';
      if (!group.items.length) return prose;
      const letter = group.letter && group.letter.length <= 2 ? `<h3 class="readings-letter">${escapeHtml(group.letter)}</h3>` : '';
      const items = group.items.map((item) => {
        const note = item.note ? ` <span class="item-note">${escapeHtml(item.note)}</span>` : '';
        return `<li class="${item.bulleted ? 'has-bullet' : 'no-bullet'}"><a href="${escapeAttr(item.href)}">${escapeHtml(item.title)}</a>${note}</li>`;
      }).join('');
      return `${prose}${letter}<ul class="readings-list">${items}</ul>`;
    }).join('');

    return `<div class="readings-category" data-count="${total}">${rendered}</div>`;
  }

  function renderReadingsListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => !entry.isDirectory() && entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'index.md');
    if (!entries.length) return '<p>No categories yet.</p>';
    const categories = entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const note = ctx.parseProperties(sourceText);
      const readingCount = note.body.split(/\r?\n/).filter((line) => parseReadingLine(line)).length;
      return {
        title: publicLabel(displayName(entry.name)),
        href: urlPath(path.join(relativeDir, outputName(entry.name, relativePath))),
        count: readingCount,
      };
    });
    const items = categories
      .map((category) => `<li><a href="${category.href}">${escapeHtml(category.title)}</a><span class="readings-count">${category.count}</span></li>`)
      .join('');
    return `<ul class="readings-index">${items}</ul>`;
  }

  return { renderReadingCategory, renderReadingsListing, parseReadingLine };
};
