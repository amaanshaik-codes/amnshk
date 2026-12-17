# AMNSHK Personal Site — Architecture Overview

This document explains how the site works in plain English, for someone who isn't a developer.

---

## 1. What happens, step by step, from git push to a live page

1. **You write content** in the `Content/` folder as Markdown files (`.md`). Each section's `README.md` (or `index.md`) says exactly how its lines should look.

2. **You commit and push** to GitHub (or whatever Git host you use).

3. **Vercel detects the push** and starts a build. It runs `npm run build`, which executes `node build.js`. The build runs `validate.js` at the end, so a note in the wrong shape stops the deploy with a `file:line` message instead of quietly disappearing from its list.

4. **`build.js` reads every `.md` file** in `Content/`, converts each one to HTML, and writes the result into the `public/` folder. It also:
   - Copies static assets (fonts, badges, favicon) into `public/`
   - Joins `styles/*.css` into a single stylesheet (`style.<hash>.css`)
   - Creates index pages for each folder (like a table of contents)
   - Builds special pages: Tags, File Tree, 404, Home

5. **Vercel deploys the `public/` folder** as a static website. Every file in `public/` becomes a URL on your live site.

6. **When someone visits a page**, their browser downloads the HTML, the CSS file, and the two Lora font files. The visitor counter (in the footer) makes one extra request to `/api/visitors` to get the current count as an SVG image.

7. **No server-side code runs on page load** — everything is pre-built static files. The only live endpoint is `/api/visitors`, which is a tiny serverless function that increments a counter in Upstash Redis and returns an SVG.

---

## 2. What each folder and important file does

| Path | Purpose |
|------|---------|
| `Content/` | **Your source content.** All Markdown files live here. Subfolders become site sections. Start with `Content/README.md`. |
| `Content/Journal Entries/` | Daily journal entries. Filenames are dates (e.g., `17-11-2026.md`). The build converts each to a page named by "day of life" (e.g., `07768.html`). |
| `Content/Readings/` | Category index files (e.g., `People.md`, `Psychology.md`). Each contains links grouped by letter headings (`# A`, `# B`). |
| `Content/books/` | Full book texts as Markdown. Each book is one large `.md` file. |
| `Content/What's Bad About/` | A collection of short entries, shown as an inline list on the home page and as a two-column archive on its own page. |
| `Content/Films.md`, `Games.md`, `music.md`, `links.md` | Standalone pages rendered as link lists. |
| `Content/Welcome.md` | The home page content. |
| `README.md` in any folder | Notes to yourself about how that folder is written. Never published. Anything whose name starts with `.` is hidden the same way. |
| `public/` | **Generated output.** This is what gets deployed. Do not edit files here — they are overwritten on every build. |
| `build.js` | **The build script.** Reads `Content/`, writes `public/`. Wires the pieces below together. |
| `lib/markdown.js` | Text → HTML, file-name → URL, section detection, frontmatter. |
| `lib/styles.js` | Joins `styles/*.css` into the one stylesheet. |
| `lib/daycount.js` | Converts dates to "day of life" numbers (born 12 Aug 2005 = day 1). Used for journal entry URLs. |
| `lib/visits.js` | Visitor counter logic. Uses Upstash Redis. No cookies, no stored IPs — hashes IP with a salt. |
| `renderers/` | One small module per kind of page (`readings.js`, `music.js`, `books.js`, ...), each documenting its section's line format. |
| `styles/` | The stylesheet, split by section (`base.css`, `readings.css`, `music.css`, `mobile.css`). |
| `api/visitors.js` | Serverless function. Called by the footer image. Increments counter, returns SVG badge. |
| `assets/fonts/` | Self-hosted Lora variable font (normal + italic). Licensed under SIL OFL. |
| `assets/badges/` | Small pixel-art badges shown in the footer. |
| `vercel.json` | Vercel configuration: build command, output directory, security headers, cache rules. |
| `package.json` | Scripts: `build`, `serve` (local preview), `validate`, `test:markdown`. No dependencies. |
| `validate.js` | Post-build check: every `.md` has an output file; journal entries have `.txt` copies; each section's notes match its line format; frontmatter is readable. |
| `dev-server.js` | Local preview on http://localhost:3000 that rebuilds when `Content/` changes. |
| `markdown.test.js` | Unit tests for the Markdown engine. |
| `index.html` (root) | A tiny placeholder shown only before the first build. Replaced by `public/index.html` after build. |

---

## 3. How some pages get custom formatting, and which files control it

### Where things live

- **`build.js`** holds the page shell (`layout()`: head, masthead, nav, footer, inline script) and the build loop.
- **`lib/markdown.js`** holds the Markdown engine (`markdownToHtml()`, `inlineMarkdown()`), frontmatter (`parseProperties()`), URL naming (`outputName()`), and section tests (`isJournalPath()`, ...).
- **`renderers/<section>.js`** holds that section's listing/page renderer.
- **`styles/<section>.css`** holds that section's CSS.

### Special page types (detected by folder name)

| Section | Folder name match | Custom rendering |
|---------|-------------------|------------------|
| Journal | `journal`, `journalish`, `journal entries` (any spacing) | `renderers/journal.js` — grid of day numbers, newest first |
| Readings | `readings` | `renderers/readings.js` — index + two-column letter groups |
| Books | `books` or `book` | `renderers/books.js` — two-column list + `book-viewer` CSS class |
| Music | `music.md` file | `renderers/music.js` — two-column album catalogue |
| Articles | `articles` | `renderers/articles.js` — simple bullet list |
| What's Bad About | `what's bad about` / `whats bad about` | `renderers/bad-about.js` — home inline strip + archive |
| Generic folder | anything else | `renderers/generic.js` — folder entries with kind labels |

### CSS classes that trigger special layouts

| Class | Used on | Effect |
|-------|---------|--------|
| `.text-viewer` | Journal entries, generic Markdown pages | Standard reading column (52rem max, 1.8 line-height) |
| `.book-viewer` | Book pages | Wider measure, 1.85 line-height, printed-page indents (`.prose`), `.short` for contents lines |
| `.journal-list` | Journal index | CSS grid of day-number links |
| `.readings-category` | Readings category page | Two columns, letter headings (`.readings-letter`), bullet/non-bullet items |
| `.album-index` | Music page | Two explicit CSS grid columns, unbreakable letter groups |
| `.two-col-list` | Books index, What's Bad About archive | Two-column bullet list with muted secondary text (`.item-note`) |
| `.folder-list` | Generic folder index | List with title + kind label |
| `.home-page` | Home page | Centered grid, welcome prose + Browse strip |
| `.category-links` | Home page Browse strip | Inline flex row with separators |

### How to add a new special section

1. Add a detection function in `lib/markdown.js` (like `isJournalPath`, `isBooksPath`).
2. Add `renderers/<name>.js` exporting the render function(s); wire it into `renderers/index.js`.
3. Add a branch in `buildFolder()` in `build.js` that calls it.
4. Add `styles/<name>.css` for any new classes (it is picked up automatically), and a rule in `validate.js` for the section's line format.
5. Write the format down in the folder's `README.md`.

---

## 4. Where JavaScript runs and what it does

### In the browser (inline in every page's `<script>` tag, inside `layout()` in `build.js`)

1. **Visitor counter refresh**:
   - The footer loads an SVG from `/api/visitors` as an `<img>`.
   - On page load, the script re-requests that image with a cache-busting query (`?v=timestamp`) so the number updates immediately.

2. **Journal ticker persistence**:
   - The scrolling "latest journal entry" line in the header uses a CSS animation.
   - On navigation, the animation would restart from 0. This script:
     - Reads a `data-ticker-offset` attribute (carried over via browser back/forward cache).
     - Adds `performance.now()` to compute how far into the 180-second loop we are.
     - Sets a negative `animation-delay` to seek into the loop.
     - On `pagehide`, saves the new offset back to the element's dataset.
     - On `pageshow` (bfcache restore), recalculates and re-seeks.
   - **No cookies, localStorage, or sessionStorage** — state lives only in the DOM and `performance.now()`.

### On the server (Vercel serverless function)

- **`/api/visitors`** → `api/visitors.js`:
  - Reads client IP from `x-forwarded-for` header.
  - Hashes it with a salt (`IP_HASH_SALT` env var) using SHA-256.
  - Runs an atomic Lua script in Upstash Redis:
    - `SET visitor:<hash> 1 NX EX 400days` — only succeeds first time.
    - If first visit, `INCR visitor:total`.
    - Returns total.
  - Draws a tiny SVG pill (`VISITORS 000123`) and returns it with `Cache-Control: no-store`.

### At build time (Node.js)

- **`build.js`** runs entirely in Node. No browser APIs used.
- **`validate.js`** runs automatically at the end of the build (and on its own with `npm run validate`).

---

## 5. "If I want to change X, edit Y"

| Want to change… | Edit this file / location |
|-----------------|---------------------------|
| **Site colours** | `styles/base.css` → `:root` variables (`--surface`, `--text`, `--link`, `--hover`, `--muted`, `--exec`) |
| **Fonts** | Replace `assets/fonts/lora_normal.woff2` and `lora_italic.woff2`, update `@font-face` in `styles/base.css`, update `OFL.txt` |
| **Font weights used** | `styles/base.css` → `--w-body`, `--w-link`, `--w-subhead`, `--w-heading` |
| **Column width** | `styles/base.css` → `--content-w` (default `52rem`) |
| **Gutter/padding** | `styles/base.css` → `--gutter` (default `1.5rem`); mobile override in `styles/mobile.css` |
| **Home page content** | `Content/Welcome.md` |
| **Home page Browse links** | Automatic — every top-level item in `Content/` appears. To hide one, prefix its name with `.` or add it to `isHiddenContent()` in `lib/markdown.js`. |
| **Navigation links (header)** | `build.js` → `navigation` array at the top |
| **Footer badges** | `build.js` → footer template in `layout()` — add/remove `<span class="badge"><img …></span>` lines. Source images in `assets/badges/`. |
| **Footer email / text** | `build.js` → footer template in `layout()` |
| **Masthead** | `build.js` → header block in `layout()`; `.masthead` in `styles/base.css` |
| **Journal date format / day-zero** | `lib/daycount.js` → `BIRTH` constant, `DAY_DIGITS`, `formatDay()` |
| **Journal entry URL format** | `lib/markdown.js` → `outputName()` — journal branch uses `formatDay(day)` |
| **Readings page** | `renderers/readings.js` + `styles/readings.css` |
| **Music page** | `renderers/music.js` + `styles/music.css` |
| **Books page** | `renderers/books.js` (+ `.book-viewer` in `styles/base.css`) |
| **Add a new special section** | See "How to add a new special section" above |
| **Markdown parsing behaviour** | `lib/markdown.js` → `markdownToHtml()` and `inlineMarkdown()`; tests in `markdown.test.js` |
| **Visitor counter storage** | `lib/visits.js` — Redis keys, TTL, Lua script. Env vars: `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `IP_HASH_SALT`. |
| **Cache headers** | `vercel.json` → `headers` array |
| **Security headers (CSP, etc.)** | `vercel.json` → first headers entry |
| **Build validation rules** | `validate.js` |

---

## Things I'm unsure about

- **Exact Vercel deployment flow** — I can see `vercel.json` and `.vercel/` config, but I haven't seen the actual Vercel project settings (environment variables, custom domains, etc.). The `.env.local` shows some Vercel-injected vars.
- **Upstash Redis setup** — The code expects `KV_REST_API_URL` and `KV_REST_API_TOKEN` in the environment. These would be set in Vercel project settings, not in the repo.
- **Whether `IP_HASH_SALT` is set in production** — `.env.local` shows it as empty string. In production it should be a secret random string.
- **The `.andromity/` and `.agent-cache/` folders** — Not referenced anywhere in the codebase. Might be from other tools.

---

## Quick mental model

```
Content/ (your writing + READMEs on how each folder is written)
       │
       ▼
build.js (orchestrates: lib/markdown.js + renderers/*.js + styles/*.css)
       │
       ▼
public/ (static site)
       │  build ends by running validate.js → fails on bad format
       ▼
Vercel deploys public/ → live URLs
       │
       ▼
Browser loads HTML + style.<hash>.css + Lora fonts
       │
       ▼
Footer <img src="/api/visitors"> → serverless function → Upstash Redis → SVG badge
```

One build script, one stylesheet (assembled from `styles/`), one renderer module per page kind, static files, one tiny API endpoint.
