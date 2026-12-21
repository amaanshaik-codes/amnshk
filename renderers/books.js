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
    displayName, folderDisplayName, outputName, urlPath,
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

  // In older scans the printed index duplicates the navigation. Only fold
  // it when the end is identifiable, and keep every line available in HTML.
  function printedIndexEnd(lines) {
    const toc = lines.findIndex(line => /^(table of )?contents$/i.test(line.trim()));
    if (toc < 0 || toc > 100) return 0;
    const first = lines.slice(toc + 1).find(line => line.trim())?.trim();
    if (!first) return 0;
    for (let i = toc + 1; i < Math.min(lines.length, toc + 100); i++) {
      const line = lines[i].trim();
      if (/^#|^```|^~~~/.test(line)) return 0;
      if (first === 'Cover' && line === 'Back Cover') return i + 1;
      if (/^={3,}$/.test(line)) {
        // A list of plates is also front matter when bracketed by dividers.
        const next = lines.slice(i + 1).find(line => line.trim())?.trim();
        if (/^list of illustrations$/i.test(next)) {
          const end = lines.findIndex((text, index) => index > i && /^={3,}$/.test(text.trim()));
          if (end > i) return end + 1;
        }
        return i + 1;
      }
      // Some printed indexes include page numbers but have no divider.
      if (line && first !== line && first.replace(/\s+\d+$/, '') === line) return i;
    }
    return 0;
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
    // Skip the printed index before finding chapters. In plain-text books
    // only a divider can distinguish a bare number from a page number.
    const chapters = [];
    const numberWord = /^(?:chapter +)?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|\d+)$/i;
    const numbered = /^chapter\s+(\d+|[ivxlcdm]+)(?:[.: –—-]+.+)?$/i;
    const lines = text.split(/\r?\n/);
    const front = printedIndexEnd(lines);
    const candidates = [];
    let divider = front > 0;
    let fence = '';
    lines.forEach((raw, i) => {
      if (i < front) return;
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
      if (heading || numbered.test(label) || ((divider || /^chapter /i.test(label)) && numberWord.test(label))) {
        candidates.push({ i, heading: Boolean(heading), divider: divider && numberWord.test(label), label });
      }
      divider = false;
    });
    // Repeated dividers identify the chapters in scans that list them
    // again in the endnotes. One divider may just end the printed index.
    const marked = candidates.filter(c => c.heading || c.divider);
    const headings = marked.length > 1 || marked.some(c => c.heading) ? marked : candidates;
    const seen = new Map();
    let start = 0;
    const parts = [];
    const prose = end => ctx.markdownToHtml(lines.slice(start, end).join('\n'), dir, { preserveLines: true });
    if (front) {
      parts.push(`<details class="printed"><summary>Front matter and printed contents</summary>${prose(front)}</details>`);
      start = front;
    }
    for (const { i, label } of headings) {
      const n = label.match(numbered)?.[1] || String(chapters.length + 1);
      const count = (seen.get(n) || 0) + 1;
      seen.set(n, count);
      const id = 'chapter-' + n + (count > 1 ? '-' + count : '');
      // Scans may repeat a printed number. Use reading order for the
      // shortcuts, retaining old fragment URLs and the original heading.
      const position = chapters.length + 1;
      chapters.push(`<a href="#${id}" aria-label="Chapter ${position}" title="${ctx.escapeAttr(label)}">${position}</a>`);
      parts.push(prose(i), `<h2 id="${id}">${ctx.inlineMarkdown(label, dir)}</h2>`);
      start = i + 1;
    }
    parts.push(prose(lines.length));
    const html = parts.join('\n');
    const jumps = chapters.length > 1 ? `<nav class="chapters" aria-label="Chapters"><span>Chapters</span>${chapters.join(' ')}<a class="to-top" href="#top">↑ Top</a></nav>` : '';
    return { title, author, body: `${byline}${jumps}<article class="reader book-viewer">${html}</article>` };
  }

  function renderBooksListing(sourceDir, relativeDir) {
    const entries = sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => ctx.isListed(sourceDir, entry));
    if (!entries.length) return '<p>No books yet.</p>';
    const items = entries.map((entry) => {
      const relativePath = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        return {
          title: publicLabel(folderDisplayName(entry.name)), href: urlPath(relativePath) + '/',
          count: ctx.folderCount(path.join(sourceDir, entry.name)),
        };
      }
      const destinationName = outputName(entry.name, relativePath);
      const linkPath = path.join(relativeDir, destinationName);
      const sourceText = fs.readFileSync(path.join(sourceDir, entry.name), 'utf8');
      const { title, author } = bookMeta(sourceText, publicLabel(displayName(entry.name)));
      return { title, author, href: urlPath(linkPath) };
    }).sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }))
      .map(({ title, author, href, count }) => `<li>${ctx.listingLink(href, title, count)}${author ? ` <span class="item-note">${escapeHtml(author)}</span>` : ''}</li>`).join('');
    return `<ul class="archive-list">${items}</ul>`;
  }

  return { renderBook, renderBooksListing, bookMeta };
};
