// Music: the album catalogue on music.md.
//
// The note is written as loose groups: `# A` / `---` letter headings, then
// lines of the shape:
//
//   [Album](link) - Artist
//   [Album](link) - Artist  optional note
//
// The artist and note are split on TWO SPACES: one space keeps the run as
// part of the artist ("Tyler, the Creator"); two spaces start the note. Lines
// before the first heading are the intro prose. Albums are collected into one
// alphabetical run and each carries the first letter of its own title as the
// grouping letter, so the heading in the file is only a visual aid.

const { byLetter, assignIds, letterIndex } = require('../lib/catalogue');
const { renderIntro } = require('./intro');

module.exports = (ctx) => {
  const { escapeHtml, anchor, inlineMarkdown } = ctx;

  function parseAlbums(sourceText, relativeDir = '') {
    const lines = ctx.parseProperties(sourceText).body.split(/\r?\n/);
    const intro = [];
    const albums = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (!albums.length) intro.push('');
        continue;
      }
      // `---` lines carry the author's own grouping; the catalogue draws one divider
      // between letter groups regardless, so they are dropped here.
      if (/^-{3,}$/.test(line)) continue;

      const heading = line.match(/^#{1,6}\s+(.+)$/);
      if (heading) continue; // letter headings are visual only

      const entry = ctx.parseLinkLine(line);
      if (entry) {
        const name = entry.title.trim();
        const href = ctx.resolveMarkdownLink(entry.href, relativeDir);
        let artist = '';
        let note = '';
        const tail = entry.note.replace(/^-\s*/, '');
        if (tail) {
          const split = tail.split(/\s{2,}/);
          artist = split[0].trim();
          note = split.slice(1).join(' ').trim();
        }
        albums.push({ name, href, artist, note });
        continue;
      }

      // Prose only counts before the catalogue starts.
      if (!albums.length) intro.push(line);
    }
    assignIds(albums, album => album.name);
    return { intro, albums };
  }

  function renderMusicPage(sourceText, parsed, relativeDir = '') {
    const { intro, albums } = parsed || parseAlbums(sourceText, relativeDir);

    const introHtml = renderIntro(intro.join('\n'), relativeDir);
    if (!albums.length) return `<section class="music-page">${introHtml}<p>No albums yet.</p></section>`;

    const letterGroups = byLetter(albums, album => album.name);

    const renderGroup = (group) => {
      const items = group.items.map((album) => {
        const artist = album.artist ? `<span class="album-artist">${escapeHtml(album.artist)}</span>` : '';
        const note = album.note ? `<span class="album-note">${inlineMarkdown(album.note, relativeDir)}</span>` : '';
        return `<li id="${album.id}">${anchor(album.href, escapeHtml(album.name), ' class="album-name"')}${artist}${note}</li>`;
      }).join('');
      return `<div class="album-group"><h2 class="album-letter" id="album-${group.letter}">${escapeHtml(group.letter)}</h2><ul class="album-list">${items}</ul></div>`;
    };

    const jumps = letterGroups.length >= 6 ? letterIndex(letterGroups, 'album') : '';
    return `<section class="music-page">${introHtml}${jumps}<div class="album-index">${letterGroups.map(renderGroup).join('')}</div></section>`;
  }

  return { renderMusicPage, parseAlbums };
};
