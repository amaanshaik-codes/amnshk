// Only index the HTML fragments the renderer chose to publish. Never walk
// the vault, or include source metadata, link destinations or site chrome.
const { publicLabel } = require('./markdown');
const { words } = require('../assets/search');

function text(html) {
  return html.replace(/<[^>]+>/g, ' ')
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"').replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
}

function createSearchIndex() {
  const pages = [];

  function record(href, title, section, body, extra = '') {
    // Keep a short excerpt plus the remaining vocabulary. In particular, a
    // long book needn't be downloaded in full to match its later chapters.
    const preview = body.length > 135 ? body.slice(0, 134).replace(/\s+\S*$/, '') + '…' : body;
    const terms = [...new Set(words((body.length > 135 ? body : '') + ' ' + extra))].sort().join(' ');
    pages.push({ href, title, section, preview, terms });
  }

  function add(href, title, html, day) {
    const parents = href.split('/').filter(Boolean).slice(0, -1)
      .map(part => publicLabel(decodeURIComponent(part)));
    const section = parents.join(' / ');
    // Catalogue rows already have stable anchors. Point a reader directly to
    // the matched album, film, game, link or reading on the local page.
    const content = html.replace(/<nav\b[^>]*>[\s\S]*?<\/nav>|<button\b[^>]*>[\s\S]*?<\/button>/g, '')
      .replace(/<li id="(item-[^"]+)"[^>]*>\s*<a [^>]*>([\s\S]*?)<\/a>([\s\S]*?)<\/li>/g,
        (_, id, label, detail) => {
          record(href + '#' + id, text(label), [...parents, title].join(' / '), text(detail));
          return '';
        });
    const date = day && html.match(/<time datetime="([^"]+)"/)?.[1];
    const label = date && new Date(date).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
    // Keep the printed contents searchable without filling excerpts with
    // chapter numbers, disclosure labels or alphabet dividers.
    let extra = date ? date + ' ' + day : '';
    const summary = text(content
      .replace(/<time\b[^>]*>.*?<\/time>/g, '')
      .replace(/<h2\b[^>]*class="(?:album-letter|readings-letter|letter-heading)"[^>]*>.*?<\/h2>/g, '')
      .replace(/<details class="printed"><summary>.*?<\/summary>([\s\S]*?)<\/details>/g, (_, printed) => {
        extra += ' ' + text(printed);
        return '';
      }));
    record(href, title, date ? [section, label].join(' / ') : section, summary, extra);
  }

  return { add, pages };
}

module.exports = { createSearchIndex };
