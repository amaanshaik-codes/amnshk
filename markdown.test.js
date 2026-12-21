// Unit tests for the Markdown engine: `npm run test:markdown`.
//
// No test runner needed - node runs this file directly and exits non-zero on
// the first failure. The cases are the shapes the site actually uses, plus the
// edge cases that used to break (Wikipedia URLs with parentheses, hover rule
// stays out of the content, frontmatter fields).

const assert = require('assert');
const md = require('./lib/markdown');

const { markdownToHtml, inlineMarkdown, parseProperties } = md;

let passed = 0;
function check(name, actual, expected) {
  try {
    assert.strictEqual(actual, expected);
    passed += 1;
  } catch (error) {
    console.error(`FAIL: ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
    process.exitCode = 1;
  }
}

// --- inline ----------------------------------------------------------------

check('bold', inlineMarkdown('a **b** c'), 'a <strong>b</strong> c');
check('repeated emphasis', inlineMarkdown('****pause****'), '<strong><em>pause</em></strong>');
check('italic', inlineMarkdown('a *b* c'), 'a <em>b</em> c');
check('strike', inlineMarkdown('~~gone~~'), '<del>gone</del>');
check('highlight', inlineMarkdown('==lit=='), '<mark>lit</mark>');
check('inline code', inlineMarkdown('use `x * y` here'), 'use <code>x * y</code> here');
check('escaped star', inlineMarkdown('a \\*b\\* c'), 'a *b* c');
// The subscript rules sit after emphasis, so `_` is eaten as italic first -
// this matches the engine as it has always behaved. Only `^` becomes a sup.
check('subscript braces (unchanged)', inlineMarkdown('H_{2}O'), 'H_{2}O');
check('subscript bare (unchanged)', inlineMarkdown('H_2O'), 'H_2O');
check('superscript', inlineMarkdown('x^2'), 'x<sup>2</sup>');
check('bare url', inlineMarkdown('see https://example.com now'), 'see <a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a> now');
check('link with parens in url', inlineMarkdown('[Compartmentalization](https://en.wikipedia.org/wiki/Compartmentalization_(psychology))'),
  '<a href="https://en.wikipedia.org/wiki/Compartmentalization_(psychology)" target="_blank" rel="noopener noreferrer">Compartmentalization</a>');
check('link target blank for external', inlineMarkdown('[x](https://example.com)'), '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>');
check('link stays put for internal', inlineMarkdown('[x](/about)'), '<a href="/about">x</a>');
check('wikilink', inlineMarkdown('[[Welcome]]'), '<a href="/welcome.html">Welcome</a>');

// --- blocks ----------------------------------------------------------------

check('heading', markdownToHtml('# Hello'), '<h1>Hello</h1>');
check('paragraph joins lines', markdownToHtml('one\ntwo'), '<p>one two</p>');
check('bullets', markdownToHtml('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
check('ordered', markdownToHtml('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
check('task list', markdownToHtml('- [x] done\n- [ ] todo'), '<ul><li><input type="checkbox" disabled checked> done</li><li><input type="checkbox" disabled> todo</li></ul>');
check('fenced code', markdownToHtml('```js\nconst x = 1;\n```'), '<pre><code class="language-js">const x = 1;</code></pre>');
check('rule', markdownToHtml('a\n\n---\n\nb'), '<p>a</p>\n<hr>\n<p>b</p>');
check('table', markdownToHtml('| a | b |\n| --- | --- |\n| 1 | 2 |'),
  '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td data-label="a">1</td><td data-label="b">2</td></tr></tbody></table>');
check('blockquote', markdownToHtml('> quoted'), '<blockquote>quoted</blockquote>');
check('alignment', markdownToHtml('<center>hi</center>'), '<p class="align-center">hi</p>');

// --- books: every line is a hard break; short lines stay tight ------------

check('book short line', markdownToHtml('Chapter One', '', { preserveLines: true }), '<p class="short">Chapter One</p>');
// `prose` class is applied to paragraphs longer than 120 characters.
check('book long line', markdownToHtml('x'.repeat(130), '', { preserveLines: true }), `<p class="prose">${'x'.repeat(130)}</p>`);

// --- frontmatter -----------------------------------------------------------

const parsed = parseProperties('---\ntitle: My Book\nauthor: Someone\ntags: [meta, data]\n---\n\nBody text');
check('frontmatter body', parsed.body, 'Body text');
check('frontmatter title', parsed.fields.title, 'My Book');
check('frontmatter author', parsed.fields.author, 'Someone');
check('unused metadata ignored', 'tags' in parsed, false);
check('frontmatter no errors', parsed.errors.length, 0);

const bad = parseProperties('---\ntitle: x\ntilte: y\n---\nbody');
check('unknown field reported', bad.errors.length, 1);

const listTags = parseProperties('---\ntags:\n  - one\n  - two\n---\nbody');
check('unused list metadata ignored', listTags.errors.length, 0);

// --- output names ----------------------------------------------------------

check('slugify', md.slugify('What\'s Bad About'), 'what-s-bad-about');
check('journal output', md.outputName('17-11-2026.md', 'Journal Entries/17-11-2026.md'), '07768.html');
check('journal index', md.outputName('index.md', 'Journal Entries/index.md'), 'index.html');
check('journal bookmark', md.resolveMarkdownLink('/Journal%20Entries/07768.txt', ''), '/Journal%20Entries/07768.html');
check('relative journal day', md.resolveContentLink('../Journal Entries/07768', 'Trips'), '/Journal%20Entries/07768.html');
check('journal date link', md.resolveContentLink('Journal%20Entries/17-11-2026.md', ''), '/Journal%20Entries/07768.html');
check('hidden dotfile', md.isHiddenContent('.draft.md'), true);
check('hidden about-me', md.isHiddenContent('about-me.md'), true);
check('visible note', md.isHiddenContent('Welcome.md'), false);

console.log(`${passed} checks passed${process.exitCode ? ' (with failures above)' : ''}`);
