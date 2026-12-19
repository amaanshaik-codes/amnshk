// A shared alphabetical index for games, albums and readings. Ignore punctuation
// before a title and group accented initials with the base letter.
const { slugify } = require('./markdown');
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function byLetter(items, getTitle) {
  const groups = new Map();
  for (const item of items) {
    const title = getTitle(item).normalize('NFD');
    const letter = title.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || 'Other';
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(item);
  }
  return Array.from(groups, ([letter, group]) => ({
    letter,
    items: group.sort((a, b) => collator.compare(getTitle(a), getTitle(b))),
  })).sort((a, b) => collator.compare(a.letter, b.letter));
}

// The tag index links to a particular item in long catalogues. Keep anchor
// names independent of order, including when titles share a slug.
function assignIds(items, getTitle) {
  const used = new Set();
  for (const item of items) {
    const base = 'item-' + slugify(getTitle(item));
    let id = base;
    for (let suffix = 2; used.has(id); suffix++) id = base + '-' + suffix;
    used.add(id);
    item.id = id;
  }
}

module.exports = { byLetter, assignIds };
