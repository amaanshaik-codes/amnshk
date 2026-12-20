// Build one index from the same notes and catalogue items that produce the
// pages. Each tag has one URL and each destination appears once per tag.
const { dayFromName, dayToDate } = require('../lib/daycount');

function inlineTags(body) {
  const text = body
    .replace(/^ *(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\1 *$/gm, '')
    .replace(/`[^`\n]*`|\[\[.*?\]\]|\]\([^\n]*?\)/g, '');
  const tags = [];
  for (const match of text.matchAll(/(?:^|\s)#([\p{L}\p{M}\p{N}_-]+(?:\/[\p{L}\p{M}\p{N}_-]+)*)/gu)) {
    if (/\p{L}/u.test(match[1])) tags.push(match[1]);
  }
  return tags;
}

module.exports = ctx => {
  const { path, slugify, escapeHtml, isJournalPath, isBooksPath, isBadAboutPath, isReadingsPath } = ctx;
  const index = new Map();
  const tagSlug = value => slugify(value.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1'));

  function add(tag, entry) {
    if (!index.has(tag)) index.set(tag, new Map());
    index.get(tag).set(entry.href, entry);
  }

  function indexNote({ relativePath, note, href, title, author, items }) {
    if (!note.body.trim()) return [];
    const [folder] = relativePath.split(path.sep);
    const kind = ctx.displayName(relativePath).toLowerCase();
    const section = isJournalPath(folder) ? 'journal'
      : isBooksPath(folder) ? 'books'
      : isBadAboutPath(folder) ? 'essays'
      : folder !== relativePath ? tagSlug(folder)
      : kind === 'welcome' ? '' : ['music', 'games', 'films', 'links'].includes(kind) ? kind : 'notes';
    const topics = new Set([...note.tags, ...inlineTags(note.body)].map(tagSlug));
    for (const name of (author || '').split(/,\s+|\s+(?:and|&)\s+/i)) {
      if (name.trim()) topics.add(tagSlug(name));
    }
    const category = isReadingsPath(folder) ? tagSlug(title) : '';
    if (category) topics.add(category);
    topics.delete(section);

    let date = note.fields.date || '';
    if (isJournalPath(folder)) {
      const day = dayFromName(path.basename(relativePath));
      if (day !== null) date = dayToDate(day).toISOString().slice(0, 10);
    }
    const entry = { title, href, date };
    if (items?.length) {
      for (const item of items) {
        const target = { title: item.title || item.name, href: href + '#' + item.id, detail: item.artist };
        add(section, target);
        if (category) add(category, target);
        if (item.artist) add(tagSlug(item.artist), target);
      }
    } else if (section) {
      add(section, entry);
    }
    for (const topic of topics) {
      if (topic !== category || !items?.length) add(topic, entry);
    }
    return [section, ...topics].filter(Boolean);
  }

  function tagNames() {
    return [...index.keys()].sort((a, b) => a.localeCompare(b, 'en'));
  }

  function renderTagIndex() {
    if (!index.size) return '<p>No tags yet.</p>';
    const links = tagNames().map(tag => {
      const count = index.get(tag).size;
      return `<li><a href="${ctx.urlPath('tags/' + tag)}/"><span>#${escapeHtml(tag)}</span><span class="leader"></span><span class="total">${count}<span class="sr-only"> ${count === 1 ? 'item' : 'items'}</span></span></a></li>`;
    });
    return `<ul class="tag-list">${links.join('')}</ul>`;
  }

  function renderTaggedNotes(tag) {
    const entries = [...index.get(tag).values()].sort((a, b) =>
      (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
    const items = entries.map(({ href, title, date, detail }) => {
      const label = date || detail;
      return `<li><a href="${href}"><span>${escapeHtml(title)}</span>${label ? ` <span class="item-note">${escapeHtml(label)}</span>` : ''}</a></li>`;
    }).join('');
    return `<ul class="plain-list tagged">${items}</ul>`;
  }

  return { tagSlug, indexNote, tagNames, renderTagIndex, renderTaggedNotes, inlineTags };
};
