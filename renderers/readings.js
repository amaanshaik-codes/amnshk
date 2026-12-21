// Readings pages.
//
// Each category is one note in Content/Readings/ (People, Psychology, ...).
// Each link is assigned to its initial. Old letter headings can stay in
// the vault, and new links can be appended anywhere below the introduction.
const { byLetter, assignIds, letterIndex } = require('../lib/catalogue');
const { renderIntro } = require('./intro');

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, anchor, inlineMarkdown, sortEntries,
    outputName, urlPath, publicLabel, displayName,
  } = ctx;

  const parseReadingLine = ctx.parseLinkLine;

  function parseReadings(body) {
    const prose = [];
    const entries = [];
    for (const line of body.split(/\r?\n/)) {
      if (/^\s*(?:#{1,6}\s+[A-Z0-9]|-{3,})\s*$/i.test(line)) continue;
      const entry = parseReadingLine(line);
      if (entry) entries.push(entry);
      else prose.push(line);
    }
    assignIds(entries, item => item.title);
    return { entries, prose };
  }

  function renderReadingCategory(body, relativeDir, parsed = parseReadings(body)) {
    const { entries, prose } = parsed;
    const intro = renderIntro(prose.join('\n'), relativeDir);
    const groups = byLetter(entries, item => item.title);
    const jumps = groups.length >= 8 ? letterIndex(groups, 'reading') : '';
    const rendered = groups.map(group => {
      const letter = `<h2 class="readings-letter" id="reading-${group.letter}">${escapeHtml(group.letter)}</h2>`;
      const items = group.items.map((item) => {
        const note = item.note ? ` <span class="item-note">${inlineMarkdown(item.note, relativeDir)}</span>` : '';
        return `<li id="${item.id}" class="${item.bulleted ? 'has-bullet' : 'no-bullet'}">${anchor(ctx.resolveMarkdownLink(item.href, relativeDir), escapeHtml(item.title))}${note}</li>`;
      }).join('');
      return `<div class="reading-group">${letter}<ul class="readings-list">${items}</ul></div>`;
    }).join('');

    return `${intro}${jumps}<div class="readings-category" data-count="${entries.length}">${rendered}</div>`;
  }

  function readingCategories(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter(entry => ctx.isListed(sourceDir, entry));
    return entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        return {
          title: publicLabel(entry.name), href: urlPath(relativePath) + '/',
          isFolder: true, count: ctx.folderCount(path.join(sourceDir, entry.name)),
        };
      }
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const note = ctx.parseProperties(sourceText);
      const readingCount = parseReadings(note.body).entries.length;
      return {
        title: note.fields.title || publicLabel(displayName(entry.name)),
        href: urlPath(path.join(relativeDir, outputName(entry.name, relativePath))),
        count: readingCount,
      };
    });
  }

  function renderReadingsListing(sourceDir, relativeDir) {
    const categories = readingCategories(sourceDir, relativeDir);
    if (!categories.length) return '<p>No categories yet.</p>';
    const items = categories
      .map(({ href, title, count }) =>
        `<li><a href="${href}">${escapeHtml(title)}</a><span class="readings-count">${count}</span></li>`)
      .join('');
    return `<ul class="readings-index">${items}</ul>`;
  }

  return { parseReadings, readingCategories, renderReadingCategory, renderReadingsListing, parseReadingLine };
};
