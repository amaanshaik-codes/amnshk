// Exercise successive content pushes without ever writing to the real vault.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { dayFromName, formatDay } = require('./lib/daycount');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'amnshk-build-'));
const page = name => fs.readFileSync(path.join(tmp, 'public', name), 'utf8');
const build = () => execFileSync(process.execPath, ['build.js'], { cwd: tmp });
function write(name, body) {
  const file = path.join(tmp, 'Content', name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

try {
  for (const name of ['assets', 'styles', 'lib', 'renderers', 'build.js', 'validate.js']) {
    fs.cpSync(path.join(__dirname, name), path.join(tmp, name), { recursive: true });
  }
  write('Welcome.md', 'Welcome');
  write('music.md', '[Zulu](https://example.org/z) - One Artist');
  write('Journal Entries/31-12-2026.md', 'December — café.\n\n[Link](https://example.org)');
  write('Readings/Index.md', 'Reading introduction');
  write('Readings/Science.md', '# Z\n[Zinc](https://example.org/z)');
  write('books/old.md', 'Zen\nBy J. Doe\n\nA short book.');
  build();
  assert.match(page('index.html'), />1 entry</);
  assert.match(page('index.html'), />1 album</);

  write('Journal Entries/01-01-2027.md', '---\ntags: [Work, journal]\n---\nNew year #work #coding\n\n<!-- #secret -->');
  write('Journal Entries/02-01-2027.md', '');
  write('Journal Entries/.draft.md', '#secret');
  write('.private/note.md', '#secret');
  write('Readings/README.md', 'Not a listing #secret');
  write('Readings/Science.md', '# Z\n[Zinc](https://example.org/z)\n[Ants](https://example.org/a)');
  write('music.md', '[Zulu](https://example.org/z) - One Artist\n[Alpha](https://example.org/a) - One Artist  review');
  write('Games.md', '# Z\n[Zebra](https://example.org/z)\n[Ant](https://example.org/a) *PC*\nGreat.');
  write('Films.md', '[Rains](https://example.org/r)\nMy review');
  write('books/z-new.md', '---\ntitle: Another Book\nauthor: Jane Doe\n---\n## Arrival\n\nText\n\n## Departure\n\nEnd');
  write('Trips/Weekend.md', 'A new section. [[01-01-2027]] and [December](../Journal Entries/31-12-2026.md)');
  build();

  const home = page('index.html');
  for (const label of ['2 entries', '2 books', '2 articles', '2 albums', '2 games', '1 film', 'Trips', 'New year']) {
    assert.ok(home.includes(label), label);
  }
  // A newly added public folder must be reachable from other sections.
  assert.match(page('music.html'), /<a href="\/Trips\/"><span>Trips<\/span>/);
  assert.match(page('music.html'), /<span aria-current="page"><span>Music<\/span>/);
  assert.match(page('Trips/weekend.html'), /<a href="\/Trips\/" aria-current="location">/);
  assert.match(page('Trips/weekend.html'), /<a class="parent" href="\/Trips\/">← Trips<\/a>/);
  assert.match(page('file-tree/index.html'), /<details open><summary>.*href="\/Trips\/">Trips<\/a>/s);
  assert.doesNotMatch(page('music.html'), /\.private|\.draft/);
  const oldDay = formatDay(dayFromName('31-12-2026.md'));
  const newDay = formatDay(dayFromName('01-01-2027.md'));
  assert.match(page('Journal Entries/index.html'), /January 2027.*December 2026/s);
  const link = day => '/Journal%20Entries/' + day + '.txt';
  for (const file of ['index.html', 'Journal Entries/index.html', 'tags/journal/index.html',
    'file-tree/index.html', 'tags/coding/index.html', 'tags/work/index.html', 'Trips/weekend.html']) {
    assert.ok(page(file).includes(link(newDay)), 'Missing plain-text link in ' + file);
  }
  assert.ok(page('Trips/weekend.html').includes(link(oldDay)));
  assert.equal(page('Journal Entries/' + oldDay + '.txt'), 'December — café.\n\n[Link](https://example.org)');
  assert.equal(page('Journal Entries/' + newDay + '.txt'), 'New year #work #coding\n\n');
  const journalFiles = fs.readdirSync(path.join(tmp, 'public', 'Journal Entries'));
  assert.deepEqual(journalFiles.filter(f => f.endsWith('.html')), ['index.html']);
  assert.match(page('tags/journal/index.html'), /2027-01-01.*2026-12-31/s);
  assert.equal(page('tags/work/index.html').split(link(newDay)).length - 1, 1);
  assert.doesNotMatch(page('tags/index.html'), /secret/);
  assert.doesNotMatch(page('Readings/index.html'), /README/);
  assert.match(page('Readings/index.html'), /Reading introduction/);
  assert.match(page('Readings/science.html'), />A<.*Ants.*>Z<.*Zinc/s);
  assert.match(page('music.html'), />A<.*Alpha.*review.*>Z<.*Zulu/s);
  assert.match(page('tags/one-artist/index.html'), /music.html#item-alpha.*music.html#item-zulu/s);
  assert.match(page('games.html'), /game-A.*Ant.*Great\..*Zebra/s);
  assert.match(page('books/index.html'), /Another Book.*Zen/s);
  assert.match(page('books/z-new.html'), /href="#chapter-2".*id="chapter-2">Departure/s);
  assert.match(page('tags/jane-doe/index.html'), /Another Book/);
  assert.match(page('tags/trips/index.html'), /Weekend/);

  write('music.md', '[New](https://example.org/n) - New Artist');
  build();
  assert.ok(!fs.existsSync(path.join(tmp, 'public/tags/one-artist')));
  assert.match(page('index.html'), />1 album</);
  console.log('Three isolated builds passed, including additions, grouping, tags and removal.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
