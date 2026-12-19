// Books index and full-text reader.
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
    fs, path, escapeHtml, parseProperties, publicLabel,
    displayName, folderDisplayName, outputName, isTextOutput, urlPath,
    sortEntries,
  } = ctx;

  function bookMeta(sourceText, fallbackTitle) {
    const note = parseProperties(sourceText);
    const sourceLines = note.body.trim().split(/\r?\n/, 25).map((line) => line.trim()).filter(Boolean);
    const authorLine = sourceLines.slice(0, 5).find(line => /^by\s+/i.test(line));
    const heading = sourceLines[0]?.match(/^#\s+(.+)/);
    // Some scans split the cover title over several short lines.
    const cover = authorLine ? sourceLines.slice(0, sourceLines.indexOf(authorLine)).join(' ').replace(/^#\s+/, '') : '';
    const readable = text => /[a-z]/.test(text) ? text : text.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
    return {
      title: note.fields.title || heading?.[1] || (cover ? readable(cover) : fallbackTitle),
      author: note.fields.author || (authorLine ? readable(authorLine.replace(/^by\s+/i, '')) : ''),
    };
  }

  function renderBook(source, fallback, dir) {
    const { title, author } = bookMeta(source, fallback);
    let text = parseProperties(source).body.trim();
    const cover = text.match(/^((?:[^\n]+\n\s*){1,4}?)by[ \t]+([^\n]+)(?:\n|$)/i);
    if (cover && cover[1].replace(/^#\s+/, '').replace(/\s+/g, ' ').trim().toLowerCase() === title.toLowerCase()
        && cover[2].trim().toLowerCase() === author.toLowerCase()) {
      text = text.slice(cover[0].length);
    } else if (text.split('\n')[0].replace(/^#\s+/, '').trim() === title) {
      text = text.slice(text.split('\n')[0].length);
    }
    const byline = author ? `<p class="dateline">By ${escapeHtml(author)}</p>` : '';
    // Markdown books use headings. For plain text, prefer numbered markers
    // after a divider so a printed contents list doesn't steal the anchors.
    const chapters = [];
    const numberWord = /^(?:chapter +)?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|\d+)$/i;
    const numbered = /^chapter\s+(\d+|[ivxlcdm]+)(?:[.: –—-]+.+)?$/i;
    const lines = text.split(/\r?\n/);
    const candidates = [];
    let divider = false;
    let fence = '';
    lines.forEach((raw, i) => {
      const line = raw.trim();
      const marker = line.match(/^(`{3,}|~{3,})/);
      if (fence) {
        if (line.startsWith(fence)) fence = '';
        return;
      }
      if (marker) { fence = marker[1]; divider = false; return; }
      if (!line) return;
      if (/^(?:={3,}|-{3,})$/.test(line)) { divider = true; return; }
      const heading = line.match(/^#{1,2}\s+(.+)$/);
      const label = (heading ? heading[1] : line).replace(/^C H A P T E R +([0-9 ]+)$/i,
        (_, digits) => 'CHAPTER ' + digits.replaceAll(' ', ''));
      const explicit = Boolean(heading || (divider && numberWord.test(label)));
      if (explicit || numbered.test(label) || (/^chapter /i.test(label) && numberWord.test(label))) candidates.push({ i, explicit, label });
      divider = false;
    });
    const hasExplicit = candidates.some(c => c.explicit);
    const seen = new Map();
    let start = 0;
    const parts = [];
    const prose = end => ctx.markdownToHtml(lines.slice(start, end).join('\n'), dir, { preserveLines: true });
    for (const { i, explicit, label } of candidates) {
      if (hasExplicit && !explicit) continue;
      const n = label.match(numbered)?.[1] || String(chapters.length + 1);
      const count = (seen.get(n) || 0) + 1;
      seen.set(n, count);
      const id = 'chapter-' + n + (count > 1 ? '-' + count : '');
      const caption = count > 1 ? `${n} (${count})` : n;
      chapters.push(`<a href="#${id}" title="${ctx.escapeAttr(label)}">${caption}</a>`);
      parts.push(prose(i), `<h2 id="${id}">${ctx.inlineMarkdown(label, dir)}</h2>`);
      start = i + 1;
    }
    parts.push(prose(lines.length));
    const html = parts.join('\n');
    const jumps = chapters.length > 1 ? `<nav class="chapters" aria-label="Chapters">Chapters ${chapters.join(' ')}</nav>` : '';
    return { title, author, body: `<article class="reader book-viewer">${byline}${jumps}${html}<p><a href="#main-content">Back to top</a></p></article>` };
  }

  function renderBooksListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => ctx.isListed(sourceDir, entry));
    if (!entries.length) return '<p>No books yet.</p>';
    const items = entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        return { title: publicLabel(folderDisplayName(entry.name)), href: urlPath(relativePath) + '/' };
      }
      const destinationName = outputName(entry.name, relativePath);
      const linkPath = isTextOutput(entry.name, relativePath) ? `${path.join(relativeDir, `${destinationName}.html`)}` : path.join(relativeDir, destinationName);
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const { title, author } = bookMeta(sourceText, publicLabel(displayName(entry.name)));
      return { title, author, href: urlPath(linkPath) };
    }).sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }))
      .map(({ title, author, href }) => `<li><a href="${href}">${escapeHtml(title)}</a>${author ? ` <span class="item-note">${escapeHtml(author)}</span>` : ''}</li>`).join('');
    return `<ul class="archive-list">${items}</ul>`;
  }

  return { renderBook, renderBooksListing, bookMeta };
};
