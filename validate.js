// Post-build checks. Run automatically at the end of `npm run build`, or
// directly with `node validate.js`.
//
// Two jobs:
//   1. Every .md in Content/ produced its output page; journal entries have
//      their plain-text copy; text files are US-ASCII.
//   2. Each special section's notes match the line format its renderer expects,
//      and frontmatter is well formed. A typo that would silently drop an entry
//      from a list fails here, with the file and line number.
//
// Run with `npm run validate` or automatically at the end of `npm run build`.

const fs = require('fs');
const path = require('path');
const { dayFromName } = require('./lib/daycount');
const md = require('./lib/markdown');

const root = __dirname;
const contentRoot = path.join(root, 'Content');
const outputRoot = path.join(root, 'public');
const failures = [];

function fail(message) {
  failures.push(message);
}

function outputName(fileName, relativePath) {
  return md.outputName(fileName, relativePath);
}

function isJournalPath(relativePath) {
  return md.isJournalPath(relativePath);
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filePath) : [filePath];
  });
}

// ---------------------------------------------------------------------------
// Output checks
// ---------------------------------------------------------------------------

for (const sourcePath of walk(contentRoot).filter((filePath) => filePath.endsWith('.md'))) {
  const relativePath = path.relative(contentRoot, sourcePath);
  if (md.isHiddenContent(relativePath)) continue;
  const outputPath = path.join(outputRoot, path.dirname(relativePath), outputName(path.basename(relativePath), relativePath));
  if (!fs.existsSync(outputPath)) fail(`Missing output: ${relativePath}`);
  if (isJournalPath(relativePath) && !fs.existsSync(outputPath.replace(/\.html$/i, '.txt'))) {
    fail(`Missing journal text file: ${relativePath}`);
  }
  if (outputPath.endsWith('.txt') && fs.existsSync(outputPath) && /[^\x00-\x7F]/.test(fs.readFileSync(outputPath, 'ascii'))) {
    fail(`Not US-ASCII: ${relativePath}`);
  }
}

if (!fs.existsSync(path.join(outputRoot, 'index.html'))) fail('Missing public/index.html');
if (!fs.existsSync(path.join(outputRoot, '404.html'))) fail('Missing public/404.html');

// ---------------------------------------------------------------------------
// Format checks
//
// One rule set per section, matching the renderer that builds the page:
//   Readings/  # A headings, then `[Title](url)` or `- [Title](url)` entries
//   music.md   `[Album](url) - Artist` after the intro prose
//   books/     title on the first line, `By Author` after it (or frontmatter)
//   Journal    file name date matches the date line at the top of the note
// ---------------------------------------------------------------------------

const HEADING = /^#{1,6}\s+(.+)$/;
const DATE_LINE = /^\s*(?:\d{1,2}:\d{2}\s*(?:am|pm)?\s*)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*)?(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*$/i;

// Reads `[Title](url)` (with or without a leading bullet) from the start of a
// line. The URL may contain parentheses - Wikipedia URLs do, e.g.
// `.../wiki/Compartmentalization_(psychology)` - so brackets are balanced
// rather than stopping at the first `)`. Returns { bulleted, title, href, note }
// or null. The same scan lives in renderers/readings.js; keep them in step.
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

function readNote(relativePath) {
  const sourcePath = path.join(contentRoot, relativePath);
  const sourceText = fs.readFileSync(sourcePath, 'utf8');
  const note = md.parseProperties(sourceText);
  // HTML comments are authoring notes, never shown: the markdown engine strips
  // them, so the checks look at the text the engine will see.
  const body = note.body.replace(/<!--[\s\S]*?-->/g, '');
  return { sourceText, note, lines: body.split(/\r?\n/) };
}

function checkFrontmatter(relativePath, note) {
  for (const error of note.errors) fail(`Frontmatter in ${relativePath}: ${error}`);
}

function checkReadings(relativePath) {
  const { note, lines } = readNote(relativePath);
  checkFrontmatter(relativePath, note);
  let letter = null;
  lines.forEach((raw, index) => {
    const line = raw.trim();
    const where = `${relativePath}:${index + 1}`;
    if (!line || /^-{3,}$/.test(line)) return;
    const heading = line.match(HEADING);
    if (heading) {
      const text = heading[1].trim();
      if (/^[A-Za-z]$/.test(text)) letter = text.toUpperCase();
      return;
    }
    // After a letter heading every non-blank line is either a link entry or
    // prose. A link may carry a note after the URL - the renderer keeps it
    // beside the link - so any line that does not start with a link is prose,
    // and once a letter heading exists that prose is a mistake.
    const entry = parseLinkLine(line);
    if (!entry) {
      if (letter) fail(`${where} is not a link entry (write "[Title](url)" or "- [Title](url)")`);
      return;
    }
    if (letter) {
      const first = entry.title.trim().charAt(0).toUpperCase();
      if (/[A-Z]/.test(first) && first !== letter) {
        fail(`${where} "${entry.title}" sits under # ${letter} but starts with "${first}"`);
      }
    }
  });
}

function checkMusic(relativePath) {
  const { note, lines } = readNote(relativePath);
  checkFrontmatter(relativePath, note);
  let started = false;
  lines.forEach((raw, index) => {
    const line = raw.trim();
    const where = `${relativePath}:${index + 1}`;
    if (!line || /^-{3,}$/.test(line)) return;
    if (HEADING.test(line)) { started = started || /^\s*#/.test(line); return; }
    const entry = parseLinkLine(line);
    if (entry) { started = true; return; }
    if (started) fail(`${where} is not an album line (write "[Album](url) - Artist" or "[Album](url) - Artist  note")`);
  });
}

function checkBooks(relativePath) {
  const { note, note: { body } } = readNote(relativePath);
  checkFrontmatter(relativePath, note);
  const lines = body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) { fail(`${relativePath} is empty`); return; }
  if (!note.fields.title) {
    const first = lines[0];
    if (HEADING.test(first)) return;
  }
  // A title is expected on the first line, or in frontmatter.
  if (!note.fields.title && /^by\s+/i.test(lines[0])) {
    fail(`${relativePath} starts with "By ..." - put the title on the first line`);
  }
}

function checkJournal(relativePath) {
  const { note, lines } = readNote(relativePath);
  checkFrontmatter(relativePath, note);
  const fileName = path.basename(relativePath);
  const day = dayFromName(fileName);
  if (day === null) {
    fail(`${relativePath}: file name carries no date (use DD-MM-YYYY.md)`);
    return;
  }
  // Older entries start straight into the prose; only check the date when the
  // note has one. Newer daily entries should open with a date line.
  const dateLine = lines.find((line) => DATE_LINE.test(line));
  if (!dateLine) return;
  const [, lineDay, lineMonth, lineYear] = dateLine.match(DATE_LINE);
  const ymd = dayToYmd(day);
  const monthNumber = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
    .indexOf(lineMonth.toLowerCase()) + 1;
  const lineYmd = `${lineYear}-${String(monthNumber).padStart(2, '0')}-${String(lineDay).padStart(2, '0')}`;
  // Only a note that opens with its date line is checked against the file name;
  // older entries start straight into the prose.
  const firstLine = lines.find((line) => line.trim());
  if (firstLine === dateLine && ymd && lineYmd !== ymd) {
    fail(`${relativePath}: the date line (${lineYmd}) does not match the file name (${ymd})`);
  }
}

function dayToYmd(day) {
  const { dayToDate } = require('./lib/daycount');
  const d = dayToDate(day);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function checkAll() {
  for (const sourcePath of walk(contentRoot).filter((filePath) => filePath.endsWith('.md'))) {
    const relativePath = path.relative(contentRoot, sourcePath);
    if (md.isHiddenContent(relativePath)) continue;
    if (md.isReadingsPath(relativePath) && path.basename(relativePath).toLowerCase() !== 'index.md') {
      checkReadings(relativePath);
    } else if (md.isMusicFile(path.basename(relativePath), relativePath)) {
      checkMusic(relativePath);
    } else if (md.isBooksPath(relativePath) && path.basename(relativePath).toLowerCase() !== 'index.md') {
      checkBooks(relativePath);
    } else if (md.isJournalPath(relativePath) && path.basename(relativePath).toLowerCase() !== 'index.md') {
      checkJournal(relativePath);
    } else {
      checkFrontmatter(relativePath, md.parseProperties(fs.readFileSync(sourcePath, 'utf8')));
    }
  }
}

if (require.main === module) {
  checkAll();
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log('Build validation passed.');
}

module.exports = { checkAll, failures };
