# How to add things to the site

This file is for you, not the reader - `npm run build` never publishes a
`README.md`, and never publishes anything whose name starts with `.`.

The build reads your notes and generates the lists, labels, tags and links.
Keep writing in Markdown. Nothing in `public/` needs manual editing.

## Introductions

- Write a folder's introduction in its `INDEX.md`. Run `npm run build` locally
  or use `npm run serve` to create blank indexes in new public folders, even
  nested ones. Commit these files with your notes. Existing text stays intact.
- A blank index leaves the introduction out. Keep the introduction to a
  standalone list such as Games, Music, Films or Links in that file above
  its entries. Reading categories work the same way.
- Readers see up to two lines and can select **Read more** for the rest.
  Regular prose pages, journal entries and book chapters stay fully visible.
- The homepage uses `Welcome.md` for the welcome text, byline and site
  description. An optional `Content/INDEX.md` appears below the welcome.

## Everyday changes

- **Journal** — Save `DD-MM-YYYY.md` in `Journal Entries/`. A timestamp on the
  first line is optional. The filename determines the day number, month,
  HTML URL and latest entry on the homepage.
- **Books** — Put one Markdown file per book in `books/`. Start with a title
  and `By Author Name` on the next line, or use frontmatter. Use `##` for
  chapter headings. Two or more chapters get jump links.
- **Readings** — Add `[Title](url) optional note` to `Readings/Subject.md`.
  The script sorts links into letter groups, even when appended at the end.
- **Music** — Append `[Album](url) - Artist  optional note` to `music.md`.
  Use two spaces between artist and note. The build sorts albums by title.
- **Games** — Append `[Title](url) *Platform*` to `Games.md` with your notes
  on the next line. Keep the first letter heading to separate the device
  history from the games. Further letter headings are optional.
- **Films and links** — In `Films.md` or `links.md`, start each item with
  `[Title](url)` and add notes after it or on the next line. The page keeps
  the order you write.
- **Private drafts** — Prefix the filename or folder with a dot to exclude it
  from the website. This does not exclude it from Git.

## Automatic tags

Each section, book author, album artist and reading category gets a tag.
For additional topics, write `#history` or `#work/ideas` in the prose or use
the optional frontmatter below. The build combines duplicate tags and ignores
numeric references like `#2`. Only the website gets generated tags.

## Frontmatter (optional)

Ordinary pages use the filename for the breadcrumb, browser tab and search
results. Set `title` below to override it. A `# Heading` names a section even
when it comes first. Books and journal entries follow the formats above.

```
---
title: My title
author: Someone
date: 2026-11-16
tags: [meta, data]
---
```

Unknown fields and malformed
lines are reported by the build so a typo is never ignored.
