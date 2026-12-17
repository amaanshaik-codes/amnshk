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

module.exports = (ctx) => {
  const { escapeHtml, escapeAttr, inlineMarkdown } = ctx;

  function parseAlbums(sourceText) {
    const lines = ctx.parseProperties(sourceText).body.split(/\r?\n/);
    const intro = [];
    const albums = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      // `---` lines carry the author's own grouping; the catalogue draws one divider
      // between letter groups regardless, so they are dropped here.
      if (/^-{3,}$/.test(line)) continue;

      const heading = line.match(/^#{1,6}\s+(.+)$/);
      if (heading) continue; // letter headings are visual only

      const isAlbum = line.match(/^\[([^\]]+)\]\(([^)\s]+)[^)]*\)\s*(?:-\s*(.+))?$/);
      if (isAlbum) {
        const name = isAlbum[1].trim();
        const href = isAlbum[2];
        let artist = '';
        let note = '';
        const tail = (isAlbum[3] || '').trim();
        if (tail) {
          const split = tail.split(/\s{2,}/);
          artist = split[0].trim();
          note = split.slice(1).join(' ').trim();
        }
        albums.push({ name, href, artist, note, letter: name.charAt(0).toUpperCase() });
        continue;
      }

      // Prose only counts before the catalogue starts.
      if (!albums.length) intro.push(line);
    }
    albums.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return { intro, albums };
  }

  function renderMusicPage(sourceText) {
    const { intro, albums } = parseAlbums(sourceText);

    const introHtml = intro.length
      ? `<div class="music-intro">${intro.map((para) => `<p>${inlineMarkdown(para, '')}</p>`).join('')}</div>`
      : '';
    if (!albums.length) return `<section class="music-page">${introHtml}<p>No albums yet.</p></section>`;

    // Two columns, split at whichever letter boundary gives the closest balance.
    // Letters stay in alphabetical order down the left column and continue down the
    // right.
    const letterGroups = [];
    for (const album of albums) {
      const last = letterGroups[letterGroups.length - 1];
      if (last && last.letter === album.letter) last.albums.push(album);
      else letterGroups.push({ letter: album.letter, albums: [album] });
    }

    // Split the letters into two columns at the boundary that balances them best.
    // Weights are in pixels, calibrated against the rendered heights of this layout
    // (letter heading + one line per album + artist/note lines). Order stays
    // alphabetical down the left column and continues down the right.
    const weightOf = (groups) => groups.reduce((sum, group) => {
      const lines = group.albums.reduce((inner, album) => {
        let px = 62;                                   // title line + row padding
        if (album.artist) px += 20;                    // artist line
        if (album.note) px += 20 * Math.max(1, Math.ceil(album.note.length / 46)); // wrapped note
        return inner + px;
      }, 0);
      return sum + lines + 21;                         // letter heading + group gap
    }, 0);

    let split = letterGroups.length;
    let best = Infinity;
    for (let k = 1; k <= letterGroups.length; k += 1) {
      const delta = Math.abs(weightOf(letterGroups.slice(0, k)) - weightOf(letterGroups.slice(k)));
      if (delta < best) { best = delta; split = k; }
    }

    const renderGroup = (group) => {
      const items = group.albums.map((album) => {
        const artist = album.artist ? `<span class="album-artist">${escapeHtml(album.artist)}</span>` : '';
        const note = album.note ? `<span class="album-note">${escapeHtml(album.note)}</span>` : '';
        return `<li><a class="album-name" href="${escapeAttr(album.href)}">${escapeHtml(album.name)}</a>${artist}${note}</li>`;
      }).join('');
      return `<div class="album-group"><h3 class="album-letter">${escapeHtml(group.letter)}</h3><ul class="album-list">${items}</ul></div>`;
    };

    // A rule between one letter's albums and the next letter's, never under the
    // last group in a column where it would have nothing to separate.
    const renderColumn = (groups) => groups
      .map((group, index) => (index ? '<hr class="album-rule">' : '') + renderGroup(group))
      .join('');

    return `<section class="music-page">${introHtml}<div class="album-index"><div class="album-column">${renderColumn(letterGroups.slice(0, split))}</div><div class="album-column">${renderColumn(letterGroups.slice(split))}</div></div></section>`;
  }

  return { renderMusicPage, parseAlbums };
};
