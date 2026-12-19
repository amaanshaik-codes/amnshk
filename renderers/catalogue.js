// Films and links start with a link per entry. Games add letter headings and
// may have an italic platform after the title. Preserve the prose before them.
const { byLetter, assignIds } = require('../lib/catalogue');

module.exports = ({ parseLinkLine, markdownToHtml, inlineMarkdown, anchor, escapeHtml, resolveMarkdownLink }) => {
  function catalogue(body, kind) {
    const intro = [];
    const items = [];
    let current;
    const lines = body.split(/\r?\n/);
    const hasLetters = kind === 'games' && lines.some(line => /^#{1,2}\s+[A-Z0-9]\s*$/i.test(line));
    let inIntro = hasLetters;
    for (const line of lines) {
      if (kind === 'games' && /^#{1,2}\s+[A-Z0-9]\s*$/i.test(line)) {
        inIntro = false;
        current = null;
        continue;
      }
      if (!inIntro && /^-{3,}\s*$/.test(line)) continue;
      const link = !inIntro && parseLinkLine(line);
      if (link) {
        const platform = kind === 'games' && link.note.match(/^\*([^*]+)\*/);
        const note = platform ? link.note.slice(platform[0].length) : link.note;
        current = { ...link, platform: platform && platform[1], notes: [kind === 'links' ? note.replace(/^-\s*/, '') : note] };
        items.push(current);
      } else if (current) {
        current.notes.push(line);
      } else {
        intro.push(line);
      }
    }
    assignIds(items, item => item.title);
    const groups = kind === 'games' ? byLetter(items, item => item.title) : [{ letter: '', items }];
    return { intro, groups, items, count: items.length };
  }

  function renderCatalogue(body, kind, parsed = catalogue(body, kind)) {
    const { intro, groups } = parsed;
    const letters = groups.filter(g => g.letter && g.items.length);
    const jumps = letters.length > 1
      ? `<nav class="letters" aria-label="Jump to letter">${letters.map(g => `<a href="#game-${g.letter}">${g.letter}</a>`).join(' ')}</nav>` : '';
    const renderItem = item => {
      const title = anchor(resolveMarkdownLink(item.href, ''), escapeHtml(item.title.trim()));
      const platform = item.platform ? ` <em class="item-note">${inlineMarkdown(item.platform)}</em>` : '';
      return `<li id="${item.id}">${title}${platform}${markdownToHtml(item.notes.join('\n').trim())}</li>`;
    };
    const list = groups.filter(g => g.items.length).map(group => {
      const head = group.letter ? `<h2 id="game-${group.letter}" class="letter-heading">${group.letter}</h2>` : '';
      return `${head}<ul class="catalogue">${group.items.map(renderItem).join('')}</ul>`;
    }).join('');
    return `<div class="reader">${markdownToHtml(intro.join('\n'))}${jumps}${list}</div>`;
  }

  return { catalogue, renderCatalogue };
};
