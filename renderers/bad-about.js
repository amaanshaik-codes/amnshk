// "What's Bad About": a collection of short notes.
//
// Shown as an inline strip on the home page and as a two-column archive on
// its own page. Each note is a normal Markdown page in the folder; the title
// comes from frontmatter or the first `# Heading`, falling back to the file
// name.

module.exports = (ctx) => {
  const {
    fs, path, escapeHtml, outputName, publicLabel, displayName, urlPath,
    sortEntries, isHiddenContent,
  } = ctx;

  function badAboutEntries(sourceDir, relativeDir) {
    return sortEntries(fs.readdirSync(sourceDir, { withFileTypes: true }))
      .filter((entry) => entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'index.md' && !isHiddenContent(path.join(relativeDir, entry.name)))
      .map((entry) => ({
        label: publicLabel(displayName(entry.name)),
        href: urlPath(path.join(relativeDir, outputName(entry.name, path.join(relativeDir, entry.name)))),
      }));
  }

  // Homepage: a single inline strip, unchanged in spirit.
  function renderBadAboutLinks(sourceDir, relativeDir) {
    const entries = badAboutEntries(sourceDir, relativeDir);
    if (!entries.length) return '<p>No entries yet.</p>';
    const links = entries.map((entry, index) => `${index ? '<span class="bad-about-separator" aria-hidden="true"> | </span>' : ''}<a href="${entry.href}">${escapeHtml(entry.label)}</a>`).join('');
    return `<div class="bad-about-links"><span class="bad-about-label">What's bad about:</span> ${links}</div>`;
  }

  // Collection page: its own masthead, numbered archive, still part of the site.
  function renderBadAboutCollection(sourceDir, relativeDir) {
    const entries = badAboutEntries(sourceDir, relativeDir);
    if (!entries.length) return '<p>No entries yet.</p>';
    const rows = entries.map((entry) => `<li><a href="${entry.href}">${escapeHtml(entry.label)}</a></li>`).join('');
    return `<ul class="two-col-list">${rows}</ul>`;
  }

  return { badAboutEntries, renderBadAboutLinks, renderBadAboutCollection };
};
