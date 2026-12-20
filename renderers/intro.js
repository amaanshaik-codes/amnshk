const { markdownToHtml } = require('../lib/markdown');

// A page has at most one introduction. Keep it readable without JavaScript.
function renderIntro(source, relativeDir = '') {
  const html = markdownToHtml(source.trim(), relativeDir);
  if (!html) return '';
  return `<div class="intro">
    <div id="intro-text">${html}</div>
    <button type="button" hidden aria-expanded="false" aria-controls="intro-text">Read more</button>
  </div>`;
}

module.exports = { renderIntro };
