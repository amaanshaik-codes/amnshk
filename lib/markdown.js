// ---------------------------------------------------------------------------
// Inline and block Markdown, plus the small helpers that decide where a note
// goes on the site (file names, slugs, section tests, frontmatter).
//
// This module holds no knowledge of the filesystem or of any particular page:
// it only turns text into HTML and names into URLs.
// ---------------------------------------------------------------------------

const crypto = require('crypto');
const path = require('path');
const { dayFromName, formatDay } = require('./daycount');

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttr(value) {
  return escapeHtml(String(value)).replaceAll('`', '&#96;');
}

// External links open in a new tab; internal ones stay in place. Applied to every
// <a> that leaves the site (markdown links, bare URLs, catalogue rows), so the
// reader never loses their place mid-archive.
const EXTERNAL_ATTRS = ' target="_blank" rel="noopener noreferrer"';
function isExternalHref(href) {
  return /^(?:https?:)?\/\//i.test(String(href || '').trim());
}
function anchor(href, inner, attrs = '') {
  const extra = isExternalHref(href) ? EXTERNAL_ATTRS : '';
  return `<a href="${escapeAttr(href)}"${attrs}${extra}>${inner}</a>`;
}

function urlPath(relativePath) {
  return '/' + relativePath.split(path.sep).map(encodeURIComponent).join('/');
}

function slugify(value) {
  return value
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'page';
}

function firstSegment(relativePath) {
  return relativePath.split(/[\\/]/).filter(Boolean)[0]?.toLowerCase() || '';
}

function isJournalPath(relativePath) {
  // Matches journal, journalish, "journal entries", "journal-entries" and any
  // other spacing of the same name, so renaming the vault folder does not drop
  // the section back to a plain file listing.
  const name = firstSegment(relativePath);
  const compact = name.replace(/[\s_-]+/g, '');
  return compact === 'journal' || compact === 'journalish' || compact === 'journalentries';
}

// A specialised format applies to notes directly in that folder. For example,
// Readings/books is a book collection, and Readings/Trips is a normal folder.
function sectionName(relativePath) {
  const parts = relativePath.split(/[\\/]/).filter(Boolean);
  if (/\.md$/i.test(parts.at(-1))) parts.pop();
  return (parts.at(-1) || '').toLowerCase().replace(/[-_\s]+/g, ' ').replace(/^my /, '');
}

function isArticlesPath(relativePath) {
  return sectionName(relativePath) === 'articles';
}

function isReadingsPath(relativePath) {
  return sectionName(relativePath) === 'readings';
}

function isBadAboutPath(relativePath) {
  return sectionName(relativePath).replace(/['’]/g, '') === 'whats bad about';
}

function isBooksPath(relativePath) {
  return ['books', 'book'].includes(sectionName(relativePath));
}

// Rendering, validation and tags must agree even after moving a note.
function noteKind(relativePath) {
  const file = path.basename(relativePath).toLowerCase();
  if (file === 'index.md') return 'index';
  if (isJournalPath(relativePath)) return 'journal';
  if (isBooksPath(relativePath)) return 'books';
  if (isReadingsPath(relativePath)) return 'readings';
  if (isBadAboutPath(relativePath)) return 'essays';
  const name = displayName(file);
  return ['music', 'films', 'games', 'links'].includes(name) ? name : 'notes';
}

function isMusicFile(fileName, relativePath = fileName) {
  return noteKind(relativePath) === 'music';
}

// Notes that are never published. Prefixing a file or folder with "." hides it
// from every listing and from the build without touching code. README.md is the
// place to write notes on how a folder is organised; it never appears on the
// site. about-me.md stays hidden from before the dot convention existed.
function isHiddenContent(relativePath) {
  const base = path.basename(relativePath).toLowerCase();
  if (relativePath.split(/[\\/]/).some((part) => part.startsWith('.'))) return true;
  if (base === 'readme.md') return true;
  return relativePath.toLowerCase() === 'about-me.md';
}

function displayName(fileName) {
  return fileName.replace(/\.(md|txt|html)$/i, '');
}

// A-Z, case-insensitive, with dotfiles skipped. The single place every listing
// gets its default order, so "sorted A-Z" means the same thing everywhere.
function sortEntries(entries) {
  return entries
    .filter((entry) => !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

function folderDisplayName(folderName) {
  return folderName.replace(/\.html$/i, '');
}

function publicLabel(value) {
  const readable = value.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ['journal', 'journalish'].includes(readable.toLowerCase())
    ? 'Journal'
    : readable.toLowerCase() === 'books'
      ? 'Books'
      : readable.charAt(0).toUpperCase() + readable.slice(1);
}

// ---------------------------------------------------------------------------
// Frontmatter
//
// A note may open with a small block of a few common fields. It is optional:
// every field the site reads also has a fallback, so older notes keep working
// untouched.
//
//   ---
//   title: The Accountant's Story
//   author: David Fisher
//   date: 2026-11-16
//   tags: [meta, data]
//   ---
//
// Understands `tags: a, b`, `tags: [a, b]`, an indented `- item` list, quoted
// values, `# comments`, and `key: value` on any of the keys below. Malformed
// lines are reported so a typo is never silently ignored.
// ---------------------------------------------------------------------------

const KNOWN_FIELDS = new Set(['title', 'author', 'date', 'tags', 'byline', 'description']);

function unquote(value) {
  return value.replace(/^['"]|['"]$/g, '').trim();
}

// HTML comments are authoring notes, never shown. Stripped here so every
// renderer (markdown pages and the custom ones) sees the same clean body.
function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '');
}

function parseFrontmatter(sourceText) {
  const match = sourceText.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) return { body: stripComments(sourceText), tags: [], fields: {}, errors: [] };
  const fields = {};
  const tags = [];
  const errors = [];
  let readingTags = false;
  for (const rawLine of match[1].split(/\r?\n/)) {
    // Comments and blank lines are ignored anywhere except inside a tag list.
    const line = rawLine.replace(/\s+#.*$/, '');
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const listItem = line.match(/^\s*-\s+(.+)$/);
    if (listItem) {
      if (readingTags) { tags.push(unquote(listItem[1])); continue; }
      errors.push(`unexpected list item "${rawLine.trim()}"`);
      continue;
    }
    const pair = line.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (!pair) { errors.push(`cannot read line "${rawLine.trim()}"`); continue; }
    const key = pair[1].toLowerCase();
    const value = pair[2].trim();
    if (!KNOWN_FIELDS.has(key)) { errors.push(`unknown field "${pair[1]}"`); continue; }
    readingTags = false;
    if (key === 'tags') {
      readingTags = true;
      if (value) {
        tags.push(...unquote(value).replace(/^\[|\]$/g, '').split(',').map(unquote).filter(Boolean));
      }
      continue;
    }
    if (fields[key] !== undefined) { errors.push(`field "${key}" appears twice`); continue; }
    fields[key] = unquote(value);
  }
  const normalizedTags = [...new Set(tags.map((tag) => tag.replace(/^#/, '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  const body = stripComments(sourceText.slice(match[0].length));
  return { body, tags: normalizedTags, fields, errors };
}

// Older name kept so callers read naturally: properties are the frontmatter.
function parseProperties(sourceText) {
  return parseFrontmatter(sourceText);
}

// Reads `[Title](url)` (with or without a leading bullet) from the start of a
// line. The URL may contain parentheses - Wikipedia URLs do, e.g.
// `.../wiki/Compartmentalization_(psychology)` - so brackets are balanced
// rather than stopping at the first `)`. Returns { bulleted, title, href, note }
// or null. Shared across the catalogue renderers and validation.
function parseLinkLine(line) {
  const match = line.match(/^\s*(?:([-*+])\s+)?\[([^\]]+)\]\(/);
  if (!match) return null;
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
  return { bulleted: Boolean(match[1]), title: match[2], href, note: line.slice(i + 1).trim() };
}

function markdownTitle(body, fallback, fields = {}) {
  if (fields.title) return fields.title;
  // A single letter or digit is a grouping heading (`# A` in a readings list), not
  // a document title, so it is skipped in favour of the fallback.
  const heading = body.match(/^#\s+(.+)$/m);
  if (!heading) return fallback;
  const title = heading[1].trim();
  if (/^[A-Za-z0-9]$/.test(title)) return fallback;
  return title;
}

// A plain-text one-line preview of the first real line of a note.
function firstContentLine(body) {
  return body.split(/\r?\n/)
    .map((value) => value.trim())
    .find((value) => value && !/^#{1,6}\s+/.test(value)) || '';
}

function stripInline(value) {
  return value
    .replace(/^[-*+]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#=~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function outputName(fileName, relativePath) {
  if (fileName.toLowerCase() === 'index.md') return 'index.html';
  if (isJournalPath(relativePath)) {
    const day = dayFromName(fileName);
    if (day === null) throw new Error(`${relativePath} needs a valid journal date or day number`);
    return `${formatDay(day)}.html`;
  }
  const baseName = fileName.replace(/\.md$/i, '');
  if (/\.(txt|html)$/i.test(baseName)) return slugify(baseName);
  return `${slugify(baseName)}.html`;
}

// ---------------------------------------------------------------------------
// Markdown engine
//
// A block parser (headings, lists, checklists, quotes, rules, code fences,
// tables, alignment markers, paragraphs) driving an inline parser (emphasis,
// strikethrough, code, highlight, links, images, autolinks, math, escapes).
//
// Everything is escaped up front, so raw HTML in a note is inert except for the
// small allowlist of tags handled here (<u>, <br>, and the alignment wrappers).
// ---------------------------------------------------------------------------

// Opening and closing alignment wrappers, each on its own line. A closing tag
// simply resets alignment; it is never emitted as text.
const ALIGN_OPEN = /^<(justify|center|centre|right)>\s*$/i;
const ALIGN_CLOSE = /^<\/(justify|center|centre|right)>\s*$/i;

function isTableRow(line) {
  return /^\s*\|?.+\|.+\|?\s*$/.test(line);
}

function isTableDivider(line) {
  return /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(line);
}

function tableCells(line) {
  return line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

// Alignment for each column, from the :--- / :---: / ---: divider row.
function tableAlignments(divider) {
  return tableCells(divider).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

// Header text as it should appear in a data-label: no markdown syntax, no tags.
function plainCell(cell) {
  return cell
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~=]/g, '')
    .trim();
}

// Splits a fenced code block opening (``` or ~~~) into language and fence.
function codeFence(line) {
  const match = line.match(/^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/);
  if (!match) return null;
  return { fence: match[1], lang: match[2] || '' };
}

function indentWidth(line) {
  const match = line.match(/^[ \t]*/)[0];
  return match.replace(/\t/g, '    ').length;
}

// List item: bullet or ordered, with nesting depth from leading spaces.
function listItemMatch(line) {
  const match = line.match(/^([ \t]*)([-*+]|\d{1,9}[.)])\s+(.*)$/);
  if (!match) return null;
  const depth = Math.floor(match[1].replace(/\t/g, '    ').length / 2);
  const ordered = /\d/.test(match[2]);
  let text = match[3];
  let checked = null;
  const task = text.match(/^\[([ xX])\]\s+(.*)$/);
  if (task) {
    checked = task[1].toLowerCase() === 'x';
    text = task[2];
  }
  return { depth, ordered, text, checked };
}

// Renders a flat item list (each with a depth) into properly nested HTML.
// A stack keeps one <li> open at each level; a deeper item opens a new list
// inside the current <li>, a shallower one closes back up to its level.
function renderListTree(items, relativeDir) {
  if (!items.length) return '';
  let html = '';
  const open = []; // { tag } for each currently open list

  const closeToList = (index) => {
    while (open.length > index) {
      const list = open.pop();
      html += `</li></${list.tag}>`;
    }
  };

  for (const item of items) {
    const depth = item.depth;
    while (open.length > depth + 1) closeToList(open.length - 1);
    if (open.length === depth + 1) {
      html += '</li>';
    } else if (open.length < depth + 1) {
      for (let level = open.length; level < depth + 1; level += 1) {
        const tag = item.ordered ? 'ol' : 'ul';
        if (level > 0) html += '<li>';
        html += `<${tag}>`;
        open.push({ tag });
      }
    }
    html += '<li>';
    const box = item.checked === null ? '' : `<input type="checkbox" disabled${item.checked ? ' checked' : ''}> `;
    html += `${box}${inlineMarkdown(item.text, relativeDir)}`;
  }
  closeToList(0);
  return html;
}

function markdownToHtml(value, relativeDir = '', options = {}) {
  // preserveLines: treat every line break as a hard break. Plain-text books are
  // written that way - a chapter list, a dedication, an author line on its own
  // row - and joining those lines into one paragraph destroys the layout.
  const preserveLines = options.preserveLines === true;
  // HTML comments are notes to self, never shown: strip them before parsing so
  // a quick note in a content file cannot leak onto the page.
  value = value.replace(/<!--[\s\S]*?-->/g, '');
  const lines = value.split(/\r?\n/);
  const output = [];
  let paragraph = [];
  let alignment = null;
  let listBuffer = [];
  let inList = false;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = preserveLines ? paragraph.join('\n') : paragraph.join(' ');
    const classes = [];
    if (alignment) classes.push(`align-${alignment}`);
    if (text.length > 120) classes.push('prose');
    if (preserveLines && text.length <= 40 && !text.includes('\n')) classes.push('short');
    const cls = classes.length ? ` class="${classes.join(' ')}"` : '';
    output.push(`<p${cls}>${inlineMarkdown(text, relativeDir, preserveLines)}</p>`);
    paragraph = [];
    alignment = null;
  };

  const flushList = () => {
    if (!inList) return;
    output.push(renderListTree(listBuffer, relativeDir));
    listBuffer = [];
    inList = false;
  };

  const flushAll = () => {
    flushParagraph();
    flushList();
  };

  // Letter index: consecutive `# A`-style headings, each followed by entries, are
  // collected into ONE list so the whole run flows in two columns instead of every
  // letter opening its own narrow block.
  let letterRun = null; // [{ letter, items: [text] }]
  const emitLetterRun = () => {
    if (!letterRun) return;
    const items = letterRun
      .map((group) => group.items.map((text) => `<li><span class="letter-mark">${escapeHtml(group.letter)}</span>${inlineMarkdown(text, relativeDir)}</li>`).join('\n'))
      .join('\n');
    output.push(`<ul class="letter-index">${items}</ul>`);
    letterRun = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1] || '';

    // Fenced code block: consume verbatim until the matching fence.
    const fence = codeFence(line);
    if (fence) {
      flushAll();
      emitLetterRun();
      const body = [];
      let j = i + 1;
      while (j < lines.length && !new RegExp(`^\\s*${fence.fence[0]}{${fence.fence.length},}\\s*$`).test(lines[j])) {
        body.push(lines[j]);
        j += 1;
      }
      const langAttr = fence.lang ? ` class="language-${escapeAttr(fence.lang)}"` : '';
      output.push(`<pre><code${langAttr}>${escapeHtml(body.join('\n'))}</code></pre>`);
      i = j;
      continue;
    }

    // Alignment wrapper: either on its own line (applies to the next block) or
    // wrapping a paragraph inline, as in <justify>text</justify>.
    const inlineWrap = line.match(/^\s*<(justify|center|centre|right)>([\s\S]*?)<\/\1>\s*$/i);
    if (inlineWrap) {
      flushAll();
      emitLetterRun();
      const kind = inlineWrap[1].toLowerCase() === 'centre' ? 'center' : inlineWrap[1].toLowerCase();
      output.push(`<p class="align-${kind}">${inlineMarkdown(inlineWrap[2].trim(), relativeDir)}</p>`);
      continue;
    }
    const alignMatch = line.trim().match(ALIGN_OPEN);
    if (alignMatch) {
      flushAll();
      emitLetterRun();
      const kind = alignMatch[1].toLowerCase();
      alignment = kind === 'centre' ? 'center' : kind;
      continue;
    }
    if (ALIGN_CLOSE.test(line.trim())) {
      flushAll();
      emitLetterRun();
      alignment = null;
      continue;
    }

    // Thematic break (and a plain-text rule of ===, which books use as a divider).
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line) || /^\s*=+\s*$/.test(line)) {
      flushAll();
      // Directly under a letter heading this rule is the heading's underline, not
      // a section break: keep the letter run open so its entries stay in the list.
      if (!letterRun) output.push('<hr>');
      continue;
    }

    // Table: a row followed by a divider row.
    if (isTableRow(line) && isTableDivider(next)) {
      flushAll();
      emitLetterRun();
      alignment = null;
      const header = tableCells(line);
      const aligns = tableAlignments(next);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && isTableRow(lines[j])) {
        rows.push(tableCells(lines[j]));
        j += 1;
      }
      const cellAlign = (index) => aligns[index] && aligns[index] !== 'left' ? ` class="ta-${aligns[index]}"` : '';
      const head = header.map((cell, index) => `<th${cellAlign(index)}>${inlineMarkdown(cell, relativeDir)}</th>`).join('');
      const body = rows.map((row) => `<tr>${row.map((cell, index) => `<td${cellAlign(index)} data-label="${escapeAttr(plainCell(header[index] ?? ''))}">${inlineMarkdown(cell, relativeDir)}</td>`).join('')}</tr>`).join('');
      output.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
      i = j - 1;
      continue;
    }

    // Blank line closes a paragraph or list.
    if (!line.trim()) {
      // Inside a letter run a blank line separates entries; the list stays open
      // until the next non-letter heading, so the whole run flows as one list.
      if (letterRun) continue;
      // A blank line inside a list followed by another item keeps the list open.
      if (inList && listItemMatch(next)) continue;
      flushAll();
      continue;
    }

    // Heading.
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      const text = heading[2].trim();
      const html = `<h${level}>${inlineMarkdown(text, relativeDir)}</h${level}>`;
      // A single-letter heading starts or continues a letter run.
      if (level <= 2 && /^[A-Z]$/i.test(text)) {
        if (!letterRun) letterRun = [];
        letterRun.push({ letter: text, items: [] });
      } else {
        emitLetterRun();
        output.push(html);
      }
      continue;
    }

    // Blockquote (nested: >> and >>>).
    const quote = line.match(/^\s*(>{1,})\s?(.*)$/);
    if (quote) {
      flushAll();
      emitLetterRun();
      const depth = quote[1].length;
      output.push(`<blockquote${depth > 1 ? ` class="quote-${Math.min(depth, 3)}"` : ''}>${inlineMarkdown(quote[2], relativeDir)}</blockquote>`);
      continue;
    }

    // List item (bullet, ordered, or task).
    // A numbered line in a transcribed book can be a footnote, date or
    // contents entry. Keep the printed number even across blank lines.
    const item = preserveLines && /^\s*\d+[.)]\s/.test(line) ? null : listItemMatch(line);
    if (item) {
      flushParagraph();
      inList = true;
      listBuffer.push(item);
      continue;
    }

    // Inside a letter run, a non-blank line is an entry. A line directly after a
    // link is that entry's note, folded into the same item.
    if (letterRun) {
      flushParagraph();
      const group = letterRun[letterRun.length - 1];
      const isLinkLine = /^\s*\[[^\]]+\]\([^)\s]+[^)]*\)/.test(line);
      const last = group.items[group.items.length - 1];
      if (last !== undefined && !isLinkLine && /^\s*\[[^\]]+\]\([^)\s]+[^)]*\)/.test(last)) {
        group.items[group.items.length - 1] = `${last} \u2014 ${line.trim()}`;
      } else {
        group.items.push(line.trim());
      }
      continue;
    }

    // Continuation of the previous paragraph.
    if (inList && indentWidth(line) > 0) {
      listBuffer[listBuffer.length - 1].text += ` ${line.trim()}`;
      continue;
    }

    // Plain paragraph text.
    flushList();
    paragraph.push(line.trim());
  }

  flushAll();
  emitLetterRun();
  return output.join('\n');
}

function emphasis(text) {
  // Emphasis. Order matters: bold-italic, bold, italic, strike, highlight.
  return text
    .replace(/(\*{3,})(?=\S)([\s\S]*?\S)\1/g, '<strong><em>$2</em></strong>')
    .replace(/___(?=\S)([\s\S]*?\S)___/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(?<![\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, '<em>$1</em>')
    .replace(/(?<![\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g, '<em>$1</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/==(?=\S)([\s\S]*?\S)==/g, '<mark>$1</mark>');
}

// Inline formatting. Escapes first; placeholders protect code spans so their
// contents are never treated as markdown.
function inlineMarkdown(value, relativeDir = '', preserveLines = false) {
  // Hold finished links and images out of the emphasis and bare-URL passes.
  const links = [];
  function protect(html) {
    links.push(html);
    return `\u0002${links.length - 1}\u0002`;
  }
  // Destinations came through escapeHtml with the surrounding prose. Decode
  // once before resolving them, then escape once for the HTML attribute.
  const decode = (text) => text.replaceAll('&quot;', '"').replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const codeSpans = [];
  let text = escapeHtml(value);

  // Escaped punctuation first: swap \* for a placeholder that no formatting
  // rule can match, so it survives emphasis parsing and is restored at the end.
  const escaped = [];
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!|~=$>])/g, (_, char) => {
    escaped.push(char);
    return `\u0001${escaped.length - 1}\u0001`;
  });

  // Inline code: capture with a sentinel so emphasis inside it is left alone.
  text = text.replace(/(`+)([\s\S]*?)\1/g, (_, _ticks, code) => {
    codeSpans.push(`<code>${code.trim()}</code>`);
    return `\u0000${codeSpans.length - 1}\u0000`;
  });

  // Wikilinks first: [[Target]] or [[Target|Label]].
  text = text.replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, label) => {
    const href = resolveContentLink(decode(target.trim()), relativeDir);
    return protect(anchor(href, (label || target).trim()));
  });

  // Images and standard links. The destination is read with a small scan rather
  // than a regex so a URL may contain parentheses, as Wikipedia URLs do
  // (`.../wiki/Compartmentalization_(psychology)`).
  text = replaceBracketLinks(text, (isImage, label, dest, title) => {
    if (isImage) {
      const t = title ? ` title="${title}"` : '';
      return protect(`<img src="${escapeAttr(decode(dest))}" alt="${label}"${t} loading="lazy" decoding="async">`);
    }
    const hrefAttr = resolveMarkdownLink(decode(dest), relativeDir);
    const extra = title ? ` title="${title}"` : '';
    // `label` is already HTML-escaped: the whole text was escaped at the top of
    // inlineMarkdown, so escaping again would turn & into &amp;amp;.
    return protect(anchor(hrefAttr, emphasis(label), extra));
  });

  text = emphasis(text);

  // Math: block markers inline become display spans, then inline math.
  text = text
    .replace(/\$\$([\s\S]+?)\$\$/g, '<span class="math-block">$1</span>')
    .replace(/(?<![\\$])\$([^$\n]+?)\$(?!\d)/g, '<span class="math">$1</span>');

  // Subscript and superscript, after math so H_2O and x^2 read correctly.
  text = text
    .replace(/(?<![\\\w])_\{([^}]{1,20})\}/g, '<sub>$1</sub>')
    .replace(/(?<![\\\w])_([A-Za-z0-9]{1,3})(?![\w{])/g, '<sub>$1</sub>')
    .replace(/\^\{([^}]{1,20})\}/g, '<sup>$1</sup>')
    .replace(/\^([A-Za-z0-9]{1,3})(?![\w{])/g, '<sup>$1</sup>');

  // LaTeX-ish commands inside math spans become readable text.
  text = text
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '\u221a($1)');

  // Allowlisted raw HTML: <u>, <br> (already escaped, so they arrive as entities).
  text = text
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/&lt;u&gt;/gi, '<u>')
    .replace(/&lt;\/u&gt;/gi, '</u>');

  text = linkifyBareUrls(text);

  // In a plain-text book every source line is a deliberate line break.
  if (preserveLines) text = text.replace(/\n/g, '<br>');

  text = text.replace(/\u0002(\d+)\u0002/g, (_, index) => links[Number(index)]);
  // Escaped punctuation: restore the literal character.
  text = text.replace(/\u0001(\d+)\u0001/g, (_, index) => escapeHtml(escaped[Number(index)]));

  // Put code spans back last so nothing above could have altered them.
  text = text.replace(/\u0000(\d+)\u0000/g, (_, index) => codeSpans[Number(index)]);
  return text;
}

// Replaces `[label](dest)` and `![alt](dest)` with an HTML string from `render`.
//
// The destination is scanned with balanced parentheses rather than a regex, so
// a URL like `https://en.wikipedia.org/wiki/Compartmentalization_(psychology)`
// is read whole instead of being cut at the first `)`. An optional quoted title
// after the URL (`"..."`) is passed through as `title`.
function replaceBracketLinks(text, render) {
  let result = '';
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf('[', index);
    if (open === -1) { result += text.slice(index); break; }
    const isImage = open > 0 && text[open - 1] === '!';
    const labelEnd = text.indexOf(']', open + 1);
    // A `]` immediately followed by `(` is a link; anything else is literal.
    if (labelEnd === -1 || text[labelEnd + 1] !== '(') {
      result += text.slice(index, open + 1);
      index = open + 1;
      continue;
    }
    let depth = 1;
    let i = labelEnd + 2;
    for (; i < text.length; i += 1) {
      const char = text[i];
      if (char === '\\') { i += 1; continue; }
      if (char === '(') depth += 1;
      else if (char === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) {
      result += text.slice(index, open + 1);
      index = open + 1;
      continue;
    }
    const label = text.slice(open + 1, labelEnd);
    let dest = text.slice(labelEnd + 2, i).trim();
    let title = '';
    const titled = dest.match(/^(\S+)\s+&quot;([\s\S]*?)&quot;$/);
    if (titled) { dest = titled[1]; title = titled[2]; }
    result += text.slice(index, isImage ? open - 1 : open);
    result += render(isImage, label, dest, title);
    index = i + 1;
  }
  return result;
}

// Turns plain http(s):// URLs into links. Runs on already-escaped HTML, so URLs
// inside existing anchors or attributes are untouched and links never nest.
function linkifyBareUrls(html) {
  return html
    .split(/(<a\b[^>]*>[\s\S]*?<\/a>|<code>[\s\S]*?<\/code>)/g)
    .map((part) => (part.startsWith('<a') || part.startsWith('<code>') ? part : part.replace(/https?:\/\/[^\s<]+/g, (url) => {
      const trimmed = url.replace(/[.,;:!?)\]}]+$/, '');
      const trailing = url.slice(trimmed.length);
      return `<a href="${trimmed}" target="_blank" rel="noopener noreferrer">${trimmed}</a>${trailing}`;
    })))
    .join('');
}

// Resolves a content link to its public URL. The build installs a resolver that
// knows the Content tree (so it can rewrite `../People` style targets); the
// fallback below still gives the right URL for the common `note.md` case.
let contentLinkResolver = (relativePath) => {
  const fileName = path.posix.basename(relativePath);
  const destinationName = outputName(fileName, relativePath);
  const dir = path.posix.dirname(relativePath);
  return urlPath(path.posix.join(dir, destinationName));
};

function setContentLinkResolver(resolver) {
  contentLinkResolver = resolver;
}

function resolveMarkdownLink(href, relativeDir) {
  if (/^\/(?!\/)/.test(href) && isJournalPath(href.replace(/%20/gi, ' '))) {
    return href.replace(/(\/\d{5})(?:\.txt)?(?=[?#]|$)/i, '$1.html');
  }
  if (/^(?:[a-z]+:|\/|#)/i.test(href)) return href;
  return resolveContentLink(href, relativeDir);
}

function resolveContentLink(target, relativeDir) {
  const cleanTarget = target.split('#')[0].trim();
  if (!cleanTarget) return target;
  const relativePath = path.posix.join(relativeDir.replace(/\\/g, '/'), cleanTarget.replace(/^\.\//, ''));
  // A pasted journal permalink names the day, while the source file may
  // be named after its calendar date. Resolve either spelling directly.
  const decoded = relativePath.replace(/%20/gi, ' ');
  if (isJournalPath(decoded) && /\/\d{5}(?:\.(?:html|txt))?$/i.test(decoded)) {
    return urlPath(decoded.replace(/(\d{5})(?:\.(?:html|txt))?$/i, '$1.html'));
  }
  return contentLinkResolver(decoded);
}

// A stable short hash for a stylesheet name.
function contentHash(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 10);
}

module.exports = {
  EXTERNAL_ATTRS,
  escapeHtml,
  escapeAttr,
  isExternalHref,
  anchor,
  urlPath,
  slugify,
  firstSegment,
  isJournalPath,
  isArticlesPath,
  isReadingsPath,
  isBadAboutPath,
  isBooksPath,
  noteKind,
  isMusicFile,
  isHiddenContent,
  displayName,
  sortEntries,
  folderDisplayName,
  publicLabel,
  parseFrontmatter,
  parseProperties,
  parseLinkLine,
  markdownTitle,
  firstContentLine,
  stripInline,
  outputName,
  markdownToHtml,
  inlineMarkdown,
  resolveMarkdownLink,
  resolveContentLink,
  contentHash,
  setContentLinkResolver,
};
