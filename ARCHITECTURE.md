# AMNSHK Personal Site — Architecture Overview

This document explains how the site works in plain English, for someone who isn't a developer.

---

## 1. What happens, step by step, from git push to a live page

1. **You write content** in the `Content/` folder as Markdown files (`.md`). A section’s `README.md` contains writing instructions. Its `INDEX.md` is a public introduction. Builds create a blank one if missing. Existing case variants are supported. HTML comments in notes are stripped before rendering.

2. **You commit and push** to GitHub (or whatever Git host you use).

3. **Vercel detects the push** and starts a build. It runs `npm run build`, which executes `node build.js`. The build runs `validate.js` at the end, so a note in the wrong shape stops the deploy with a `file:line` message instead of quietly disappearing from its list.

4. **`build.js` reads the public Markdown files** in `Content/` and writes the site to `public/`. All notes, including journal entries, become UTF-8 HTML pages. The script also does the following.
   - Copies static assets (badges, favicon and beetle illustration) into `public/`
   - Joins `styles/*.css` into a single stylesheet (`style.<hash>.css`)
   - Creates index pages for each folder (like a table of contents)
   - Builds special pages: Tags, File Tree, 404, Home

5. **Vercel deploys the `public/` folder** as a static website. Every file in `public/` becomes a URL on your live site.

6. **When someone visits a page**, their browser loads the stylesheet and uses a local serif font. Long introductions have a two-line preview. Journal entries have a compact reading layout.

7. **The visitor badge** is the only live endpoint. A visible page requests it once. The server returns an SVG showing the size of a Redis set of unique visitors.

---

## 2. What each folder and important file does

| Path | Purpose |
|------|---------|
| `Content/` | **Your source content.** All Markdown files live here. Subfolders become site sections. Start with `Content/README.md`. |
| `Content/Journal Entries/` | Daily journal entries. Filenames are dates (e.g., `17-11-2026.md`). The day of life sets the filename (e.g., `07768.html`). The archive stays at `/Journal%20Entries/`. |
| `Content/Readings/` | Category index files (e.g., `People.md`, `Psychology.md`). The build groups links by their title. Letter headings are optional. |
| `Content/books/` | Full book texts as Markdown. Each book is one large `.md` file. |
| `Content/What's Bad About/` | An archive of short essays. The home page shows the essay count. |
| `Content/Films.md`, `Games.md`, `music.md`, `links.md` | Catalogues of films, games, albums and websites with their notes. |
| `Content/Welcome.md` | The introduction on the home page. The build also keeps `/welcome.html` available. |
| `README.md` in any folder | Notes to yourself about how that folder is written. Never published. Anything whose name starts with `.` is hidden the same way. |
| Empty Markdown notes | The URL still works. Empty journal pages keep the path and date. Other empty pages show an empty-entry message. Listings skip notes with no body after removing frontmatter and HTML comments. Prefix private notes or folders with a dot to keep them out of the build entirely. |
| `public/` | **Generated output.** This is what gets deployed. Do not edit files here — they are overwritten on every build. |
| `build.js` | **The build script.** Reads `Content/`, writes `public/`. Wires the pieces below together. |
| `lib/catalogue.js` | Shared alphabetical grouping and unique link targets for catalogue items. |
| `lib/markdown.js` | Text → HTML, file-name → URL, section detection, frontmatter. |
| `lib/styles.js` | Joins `styles/*.css` into the one stylesheet. |
| `lib/daycount.js` | Converts dates to "day of life" numbers (born 12 Aug 2005 = day 1). Used for journal entry URLs. |
| `lib/visits.js` | Visitor counter logic. Uses Upstash Redis. No cookies, no stored IPs — hashes IP with a salt. |
| `renderers/` | One small module per kind of page (`readings.js`, `music.js`, `books.js`, ...), each documenting its section's line format. |
| `styles/` | The stylesheet, split by section (`base.css`, `readings.css`, `music.css`, `mobile.css`). |
| `api/visitors.js` | Serverless function. Called by the footer image. Returns the SVG badge and records eligible visits. |
| `assets/fonts/` | Original Lora files and SIL OFL license, retained in the repository. The build uses system fonts. |
| `assets/badges/` | Small pixel-art badges shown in the footer. |
| `vercel.json` | Vercel configuration: build command, output directory, security headers, cache rules. |
| `package.json` | Run `npm run serve` for a local preview and `npm test` to check Markdown, rebuild, validate notes and check generated pages. No npm dependencies. |
| `validate.js` | Post-build check: every `.md` has an output file; journal entries use the HTML reader; each section's notes match its line format; frontmatter is readable. |
| `dev-server.js` | Local preview on http://localhost:3000 that rebuilds when `Content/` changes. |
| `assets/intro.js`, `renderers/intro.js` | Shared preview for folder and catalogue introductions. |
| `assets/icons.svg` | A single strip of 16-pixel icons for the section list and email. |
| `assets/filter.js` | Filters the File Tree and Tags in the browser. |
| `assets/jumps.js` | Measures the chapter or letter shortcuts and folds them into a button when space is tight. |
| `assets/visitors.js` | Requests the counter on first visibility. |
| `visits.test.js` | Checks anonymous visitor grouping, traffic filters and service failures without contacting production. |
| `markdown.test.js` | Unit tests for the Markdown engine. |
| `publishing.test.js` | Builds a temporary vault three times to check that adding and removing notes updates the site. |
| `site.test.js` | Renderer tests and a scan of generated pages for missing internal links, images, jump targets and heading issues. External sites are never contacted. |
| `index.html` (root) | A placeholder outside the deployment directory. The generated homepage lives in `public/index.html`. |

---

## 3. How some pages get custom formatting, and which files control it

### Where things live

- **`build.js`** holds the page shell (`layout()`: head, masthead, page title, parent links and footer) and the build loop.
- **`lib/markdown.js`** holds the Markdown engine (`markdownToHtml()`, `inlineMarkdown()`), frontmatter (`parseProperties()`), URL naming (`outputName()`), and section tests (`isJournalPath()`, ...).
- **`renderers/<section>.js`** holds that section's listing/page renderer.
- **`styles/<section>.css`** holds that section's CSS.

### Special page types (detected by folder name)

| Section | Folder name match | Custom rendering |
|---------|-------------------|------------------|
| Home | `Welcome.md` | `renderers/home.js` builds the shared contents list and calculates counts using the section renderers. New public top-level items follow the known sections in alphabetical order. |
| Journal | `journal`, `journalish`, `journal entries` | `renderers/journal.js` groups the day numbers by month. The archive, tags, tree, homepage and note links point to the HTML reader. The reader preserves the written timestamp and line breaks. Older text bookmarks use an internal rewrite to avoid a loop with cached redirects. |
| Readings | `readings` | `renderers/readings.js` counts articles per category and keeps letter groups together. `INDEX.md` supplies the introduction. |
| Books | `books` or `book` | `renderers/books.js` displays titles and bylines in the index and reader. It preserves printed numbers and line breaks. Use `##` for chapter headings. Older books can use a divider followed by a number word or a plain numbered chapter line. The reader creates jump links when it recognizes at least two chapters. |
| Films, Games, Links | Top-level `Films.md`, `Games.md`, `links.md` | `renderers/catalogue.js` keeps notes under their titles. Games sort by title and get letter jump links. Films and websites keep their written order. |
| Music | Top-level `music.md` | `renderers/music.js` sorts albums and keeps artists and listening notes with the album title. |
| Articles | `articles` | `renderers/articles.js` lists articles and subfolders. |
| What's Bad About | `what's bad about` or `whats bad about` | `renderers/bad-about.js` uses file names as short archive labels. The individual page uses the full title. |
| Other folders | Any other name | `renderers/generic.js` lists folders and pages with type labels. |

The shared `isListed()` helper in `build.js` decides which files can appear in a listing. The catalogue renderers and validation use `parseLinkLine()` in `lib/markdown.js` so a URL containing parentheses is read consistently.

### Automatic tags and catalogues

The build calls `renderers/tags.js` as each page is rendered. It creates tags from the section, book authors, album artist and reading category. Tags from frontmatter and inline Obsidian hashtags join this index. The index uses a single URL for duplicate names and counts each destination once. Catalogue tags link to individual entries on their pages. The journal tag lists the newest days first.

The build recreates this index from scratch. Removing the last item with a tag also removes the tag page. The build only creates missing `INDEX.md` files. It leaves existing notes intact. The two published web badges are selected in the `badges` array in `build.js`. The visitor counter is a separate image.

### Layout and typography

The masthead links home. Home, File Tree and Tags sit at the upper right. Inner headings link each ancestor in a path such as `Readings/Economics`. A journal day shows just the path, date and entry. The desktop Contents column shows every public section, live counts and the current page’s tags. The same list appears below the introduction on small home screens and in a native Contents menu on other small screens. In File Tree, the folder link opens its index. The count and plus or minus independently expand or collapse its files. Folders with at least 12 children start closed. The File Tree filter matches names, day numbers and dates. Clearing a filter restores open folders.

The `.site-shell` sets the overall width. The narrower `.reader` column limits the length of lines. The desktop paper frame stays off individual journal pages. `styles/print.css` removes navigation and expands introductions for printing. Reading lists and albums use CSS columns where there is room. Chapter and letter shortcuts fit on a single sticky line on taller screens. Narrow views get a button to reveal the links. Without scripting the complete index wraps in normal page flow. Book shortcuts follow reading order and preserve the old fragment URLs, including for duplicated numbers in scans. When a printed contents list has a recognizable end, a disclosure labelled “Front matter and printed contents” keeps it available above the text.

### How to add a new special section

1. Add a detection function in `lib/markdown.js` (like `isJournalPath`, `isBooksPath`).
2. Add `renderers/<name>.js` exporting the render function(s); wire it into `renderers/index.js`.
3. Add a branch in `buildFolder()` in `build.js` that calls it.
4. Add `styles/<name>.css` for any new classes (it is picked up automatically), and a rule in `validate.js` for the section's line format.
5. Write the format down in the folder's `README.md`.

---

## 4. Where JavaScript runs and what it does

### In the browser

Links, journal entries and navigation work without JavaScript. With scripting enabled, `assets/intro.js` measures each introduction at its rendered width. The **Read more** control appears only when the text exceeds two lines. Without JavaScript the complete text is visible.

The File Tree and Tags filters work only on the current page. Search terms stay in memory.

On the first visible view, `assets/visitors.js` requests `/api/visitors?visit=1`. The footer displays the SVG. Journal pages omit the footer but participate in the same count. Automated browsers and the fallback badge for readers who disable scripts use the read-only `/api/visitors` URL. The local preview always shows zero and never contacts Redis.

### On the server (Vercel serverless function)

- Only same-origin browser image requests with the visit flag can add a visitor. Known bots, previews, prefetches, non-production deployments and requests without a valid address are excluded.
- The function reads the Vercel address and groups rotating IPv6 addresses by /64. A private `IP_HASH_SALT` keys an HMAC-SHA256 digest. Redis receives that digest without the raw address. No cookies or local storage are used.
- The fresh set `visitor:unique:v2` starts empty and stays in place across deploys. A single Upstash transaction adds the digest with `SADD` and reads the size with `SCARD`. Duplicate visits leave the size unchanged. The old `visitor:total` and per-address keys are unused.
- This estimates unique networks. People sharing a public address can count as one. Changing networks can make one person count twice. Keep the salt stable to preserve deduplication.
- Responses use `Cache-Control: no-store`. A write error triggers a read of the saved count. If the count cannot be read, the badge shows dashes.

### At build time (Node.js)

- **`build.js`** runs entirely in Node. No browser APIs used.
- **`validate.js`** runs automatically at the end of the build (and on its own with `npm run validate`).

---

## 5. "If I want to change X, edit Y"

| Want to change… | Edit this file / location |
|-----------------|---------------------------|
| **Site colours** | `styles/base.css` → `:root` variables (`--surface`, `--text`, `--link`, `--hover`, `--ink`, `--rule`) |
| **Fonts** | Set `--font-serif` in `styles/base.css`. Journal entries share this font. |
| **Font weights used** | `styles/base.css` → body, headings, masthead and link rules |
| **Column width** | `styles/base.css` → `--content-w` (site, `62rem`) and `--measure` (prose, `42rem`) |
| **Gutter/padding** | `styles/base.css` → `--gutter` (default `1.5rem`); mobile override in `styles/mobile.css` |
| **Home page content** | `Content/Welcome.md` |
| **Site contents** | `renderers/home.js` sets the order and count labels. Public sections appear automatically. To hide one, prefix its name with `.` or add it to `isHiddenContent()` in `lib/markdown.js`. |
| **Navigation links (header)** | `build.js` → `navigation` array for the site shortcuts and `pageHeading()` for the linked path |
| **Footer badges** | `build.js` → `badges` array. Source images in `assets/badges/`. |
| **Footer email / text** | `build.js` → footer template in `layout()` |
| **Masthead** | `build.js` → header block in `layout()`; `.masthead` in `styles/base.css` |
| **Journal date format / day-zero** | `lib/daycount.js` → `BIRTH` constant, `DAY_DIGITS`, `formatDay()` |
| **Journal entry URL format** | `lib/markdown.js` → `outputName()` — journal branch uses `formatDay(day)` |
| **Readings page** | `renderers/readings.js` + `styles/readings.css` |
| **Music page** | `renderers/music.js` + `styles/music.css` |
| **Books page** | `renderers/books.js` (+ `.book-viewer` in `styles/base.css`) |
| **Films, Games and Links** | `renderers/catalogue.js` and the `.catalogue` rules in `styles/base.css` |
| **Add a new special section** | See "How to add a new special section" above |
| **Markdown parsing behaviour** | `lib/markdown.js` → `markdownToHtml()` and `inlineMarkdown()`; tests in `markdown.test.js` |
| **Visitor counter storage** | `lib/visits.js` — Redis set and address grouping. Env vars: `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `IP_HASH_SALT`. |
| **Cache headers** | `vercel.json` → `headers` array |
| **Security headers (CSP, etc.)** | `vercel.json` → first headers entry |
| **Build validation rules** | `validate.js` |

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
Browser loads HTML + style.<hash>.css
       │
       ▼
Visible page requests /api/visitors?visit=1 → serverless function → Upstash Redis → SVG badge
```

One build script, one stylesheet (assembled from `styles/`), one renderer module per page kind, static files, one tiny API endpoint.
