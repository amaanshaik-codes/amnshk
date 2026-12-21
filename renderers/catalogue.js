// Films and links start with a link per entry. Games add letter headings and
// may have an italic platform after the title. Preserve the prose before them.
const { byLetter, assignIds, letterIndex } = require('../lib/catalogue');
const { renderIntro } = require('./intro');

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

  function renderCatalogue(body, kind, parsed = catalogue(body, kind), relativeDir = '') {
    const { intro, groups } = parsed;
    const jumps = letterIndex(groups, 'game');
    const renderItem = item => {
      const title = anchor(resolveMarkdownLink(item.href, relativeDir), escapeHtml(item.title.trim()));
      const platform = item.platform ? ` <em class="item-note">${inlineMarkdown(item.platform, relativeDir)}</em>` : '';
      return `<li id="${item.id}">${title}${platform}${markdownToHtml(item.notes.join('\n').trim(), relativeDir)}</li>`;
    };
    const list = groups.filter(g => g.items.length).map(group => {
      const head = group.letter ? `<h2 id="game-${group.letter}" class="letter-heading">${group.letter}</h2>` : '';
      return `${head}<ul class="catalogue">${group.items.map(renderItem).join('')}</ul>`;
    }).join('');
    return `${renderIntro(intro.join('\n'), relativeDir)}${jumps}<div class="reader">${list}</div>`;
  }

  return { catalogue, renderCatalogue };
};
