// Exercise successive content pushes without ever writing to the real vault.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { dayFromName, formatDay } = require('./lib/daycount');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'amnshk-build-'));
const page = name => fs.readFileSync(path.join(tmp, 'public', name), 'utf8');
const source = name => fs.readFileSync(path.join(tmp, 'Content', name), 'utf8');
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
  assert.equal(source('INDEX.md'), '');
  assert.equal(source('Journal Entries/INDEX.md'), '');
  assert.equal(source('books/INDEX.md'), '');
  assert.doesNotMatch(page('Journal Entries/index.html'), /id="intro-text"/);
  assert.match(page('Readings/index.html'), /Reading introduction/);
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'Content/Readings')).filter(f => /^index\.md$/i.test(f)), ['Index.md']);

  write('INDEX.md', 'Home **intro**.');
  write('Journal Entries/INDEX.md', 'A *new* introduction.\n<!-- hidden -->');
  write('Journal Entries/01-01-2027.md', '---\ntags: [Work, journal]\n---\n10:00 AM Friday 1 January 2027\n\nNew year #work #coding\nSecond line.\n\n<!-- #secret -->');
  write('Journal Entries/02-01-2027.md', '');
  write('Journal Entries/.draft.md', '#secret');
  write('Journal Entries/JournalEntryTemplate.md', '{{time:h:mm A}} {{date:dddd DD MMMM YYYY}}');
  write('.private/note.md', '#secret');
  write('Readings/README.md', 'Not a listing #secret');
  write('Readings/Science.md', '# Z\n[Zinc](https://example.org/z)\n[Ants](https://example.org/a)');
  write('music.md', '[Zulu](https://example.org/z) - One Artist\n[Alpha](https://example.org/a) - One Artist  review');
  write('Games.md', '# W\n[Watch Dogs](https://example.org/w)\n[Ant](https://example.org/a) *PC*\nGreat.');
  write('Films.md', '[Rains](https://example.org/r)\nMy review');
  write('books/z-new.md', '---\ntitle: Another Book\nauthor: Jane Doe\n---\n## Arrival\n\nText\n\n## Departure\n\nEnd');
  write('Stuff I Use.md', 'A few favourites.\n\n# Websites\n\nLinks here.\n\n# Hardware\n\nLaptop.');
  write('Trips/Weekend.md', 'A new section. [[01-01-2027]] and [December](../Journal Entries/31-12-2026.md)');
  write('Trips/Day trips/Place.md', '# Getting there\n\nA nested note.');
  write('Trips/Day trips/.hidden.md', 'Private');
  write('Trips/Day trips/Empty.md', '');
  write('Trips/Day trips/README.md', 'Instructions');
  write('Trips/Day trips/Hidden.md', '<!-- NeverIndexThis -->');
  build();

  const home = page('index.html');
  const index = JSON.parse(page('search-index.json'));
  const search = require('./assets/search').createSearch(index);
  assert.doesNotMatch(JSON.stringify(index), /NeverIndexThis|#secret|\.private|\.draft|README|hidden\.html|empty\.html/i);
  assert.equal(search('what should I watch')[0].href, '/films.html');
  assert.equal(search('what should I watch')[1].href, '/films.html#item-rains');
  assert.equal(search('Watch Dogs')[0].title, 'Watch Dogs');
  assert.equal(search('diary')[0].href, '/Journal%20Entries/');
  assert.equal(search('songs')[0].href, '/music.html');
  assert.equal(search('music by one artist')[0].href, '/music.html#item-alpha');
  assert.equal(search('scinece')[0].href, '/Readings/science.html');
  assert.equal(search('cafe')[0].title, 'Day ' + formatDay(dayFromName('31-12-2026.md')));
  assert.equal(search('January 1 2027')[0].title, 'Day ' + formatDay(dayFromName('01-01-2027.md')));
  assert.deepEqual(search(''), []);
  for (const label of ['2 entries', '2 books', '2 articles', '2 albums', '2 games', '1 film', 'Trips', 'New year']) {
    assert.ok(home.includes(label), label);
  }
  assert.match(home, /href="\/Trips\/"><span>Trips<\/span>.*?title="2 items"/);
  assert.match(page('Trips/index.html'), /Day trips<\/span><span class="leader"><\/span><span class="total">1</);
  assert.match(page('music.html'), /<h1 class="page-title"><span class="path-part"><a href="\/">Home<\/a>.*>Music</);
  const stuff = page('stuff-i-use.html');
  assert.match(stuff, /aria-current="page">Stuff I Use<\/span>/);
  assert.match(stuff, /<title>Stuff I Use<\/title>/);
  assert.match(stuff, /<h2>Websites<\/h2>.*<h2>Hardware<\/h2>/s);
  assert.equal(index.find(item => item.href === '/stuff-i-use.html').title, 'Stuff I Use');
  assert.match(home, /Home <strong>intro<\/strong>/);
  assert.match(page('Trips/weekend.html'), /<h1 class="page-title"><span class="path-part"><a href="\/">Home<\/a>.*<a href="\/Trips\/">Trips<\/a>.*>\/<.*>Weekend</);
  assert.match(page('Trips/Day trips/place.html'), /<h1 .*href="\/Trips\/".*href="\/Trips\/Day%20trips\/".*aria-current="page">Place<\/span>/);
  assert.match(page('Trips/Day trips/place.html'), /<h2>Getting there<\/h2>/);
  assert.match(page('Trips/Day trips/index.html'), /href="\/Trips\/Day%20trips\/place\.html">Place<\/a>/);
  assert.equal(source('Trips/Day trips/INDEX.md'), '');
  assert.ok(!fs.existsSync(path.join(tmp, 'Content/.private/INDEX.md')));
  assert.match(page('file-tree/index.html'), /<details open><summary>.*href="\/Trips\/">Trips<\/a>/s);
  assert.doesNotMatch(page('music.html'), /\.private|\.draft/);
  const oldDay = formatDay(dayFromName('31-12-2026.md'));
  const newDay = formatDay(dayFromName('01-01-2027.md'));
  assert.match(page('Journal Entries/index.html'), /January 2027.*December 2026/s);
  assert.match(page('Journal Entries/index.html'), /A <em>new<\/em> introduction/);
  assert.doesNotMatch(page('Journal Entries/index.html'), /<!-- hidden -->/);
  const link = day => '/Journal%20Entries/' + day + '.html';
  for (const file of ['index.html', 'Journal Entries/index.html',
    'file-tree/index.html', 'Trips/weekend.html']) {
    assert.ok(page(file).includes(link(newDay)), 'Missing journal link in ' + file);
  }
  assert.ok(page('Trips/weekend.html').includes(link(oldDay)));
  const older = page('Journal Entries/' + oldDay + '.html');
  const newer = page('Journal Entries/' + newDay + '.html');
  assert.ok(older.includes('rel="next" href="' + link(newDay) + '"'));
  assert.ok(newer.includes('rel="prev" href="' + link(oldDay) + '"'));
  assert.doesNotMatch(older, /rel="prev"/);
  assert.doesNotMatch(newer, /rel="next"/);
  assert.match(older, /December — café\..*<a href="https:\/\/example.org".*>Link<\/a>/s);
  assert.match(newer, /<h1 .*href="\/">Home<\/a>.*href="\/Journal%20Entries\/">Journal Entries<\/a>.*aria-current="page">\d{5}</);
  assert.match(newer, /<time datetime="2027-01-01">10:00 AM Friday 1 January 2027<\/time>/);
  assert.match(newer, /New year #work #coding<br>Second line\./);
  assert.doesNotMatch(newer, /#secret|tags:|<header|<footer|<details/);
  assert.doesNotMatch(page('Readings/index.html'), /README/);
  assert.match(page('Readings/index.html'), /Reading introduction/);
  assert.match(page('Readings/science.html'), />A<.*Ants.*>Z<.*Zinc/s);
  assert.match(page('music.html'), />A<.*Alpha.*review.*>Z<.*Zulu/s);
  assert.match(page('games.html'), /game-A.*Ant.*Great\..*Watch Dogs/s);
  assert.match(page('books/index.html'), /Another Book.*Zen/s);
  assert.match(page('books/z-new.html'), /href="#chapter-2".*id="chapter-2">Departure/s);

  write('Journal Entries/29-02-2028.md', 'Leap day');
  write('music.md', '[New](https://example.org/n) - New Artist');
  write('Trips/Day trips/INDEX.md', 'Somewhere **nearby**.');
  write('Trips/Day trips/Place.md', '---\ntitle: Lakeside\n---\n# Getting there\n\nBy train.');
  write('Journal Entries/INDEX.md', '');
  build();
  const leap = formatDay(dayFromName('29-02-2028.md'));
  const archive = page('Journal Entries/index.html');
  assert.match(archive, /<table class="calendar"><caption>February 2028/);
  assert.match(archive, /<tr><td>28<\/td><td><a [^>]*><time datetime="2028-02-29">29<\/time><\/a><\/td><td><\/td>/);
  assert.ok(!archive.includes(link(formatDay(dayFromName('02-01-2027.md')))));
  assert.ok(page('Journal Entries/' + newDay + '.html').includes('rel="next" href="' + link(leap) + '"'));
  assert.equal(source('Trips/Day trips/INDEX.md'), 'Somewhere **nearby**.');
  assert.match(page('Trips/Day trips/index.html'), /Somewhere <strong>nearby<\/strong>/);
  assert.match(page('Trips/Day trips/index.html'), /href="\/Trips\/Day%20trips\/place\.html">Lakeside<\/a>/);
  assert.match(page('Trips/Day trips/place.html'), /aria-current="page">Lakeside<\/span>.*<h2>Getting there<\/h2>/s);
  assert.doesNotMatch(page('Journal Entries/index.html'), /id="intro-text"|introduction/);
  assert.doesNotMatch(page('file-tree/index.html'), />INDEX<\/a>/i);
  assert.ok(!fs.existsSync(path.join(tmp, 'public/tags')));
  assert.match(page('index.html'), />1 album</);
  // Reorganising the vault must preserve the formats of nested collections.
  const move = (from, to) => fs.renameSync(path.join(tmp, 'Content', from), path.join(tmp, 'Content', to));
  move('books', 'Readings/books');
  write('Readings/books/essay.md', 'A Book\nBy A. Writer\n\n# A\n[1] A footnote, not a reading link.');
  write('Readings/Trips/Day.md', '# A\nA paragraph, not a list.');
  write("My Writings/What's Bad About/Traffic.md", '# Why the roads are busy\n\nAn essay.');
  for (const file of ['music.md', 'Games.md', 'Films.md']) move(file, 'My Writings/' + file);
  build();
  assert.match(page('Readings/index.html'), /href="\/Readings\/books\/"/);
  assert.match(page('Readings/books/essay.html'), /book-viewer.*A footnote/s);
  assert.match(page('Readings/Trips/day.html'), /A paragraph, not a list/);
  assert.match(page('My Writings/music.html'), /class="album-list"/);
  assert.match(page('My Writings/games.html'), /id="game-A"/);
  assert.match(page('My Writings/films.html'), /class="catalogue"/);
  assert.match(page("My Writings/What's Bad About/index.html"), /class="archive-list".*>Traffic<\/a>/);
  const essay = page("My Writings/What's Bad About/traffic.html");
  assert.match(essay, /aria-current="page">Traffic<\/span>/);
  assert.match(essay, /<h2>Why the roads are busy<\/h2>/);
  move('Readings', 'My Readings');
  build();
  assert.match(page('My Readings/index.html'), /href="\/My%20Readings\/books\/">Books<\/a><span class="readings-count">3</);
  assert.match(page('My Readings/science.html'), /class="readings-category"/);
  assert.doesNotMatch(page('search-index.json'), /item-alpha|item-zulu/);
  assert.ok(JSON.parse(page('search-index.json')).some(item => item.href === '/My%20Readings/books/essay.html'));
  console.log('Five isolated builds passed, including calendar navigation, moves, renames and removal.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
