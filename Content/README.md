# How to add things to the site

This file is for you, not the reader - `npm run build` never publishes a
`README.md`, and never publishes anything whose name starts with `.`.

Every folder below has a `README.md` or `index.md` with the exact line format
that folder uses. `npm run build` checks the format and fails with
`file:line: what is wrong` if a note is in the wrong shape, so nothing is lost
quietly.

## Everyday changes

- **Write a journal entry** - drop `DD-MM-YYYY.md` in `Journal Entries/`.
  The URL becomes the day-of-life number (07768). Start with a date line like
  `9:10 AM Wednesday 2 December 2026`.
- **Add a reading** - open `Readings/<Category>.md` and add a link under its
  letter heading: `[Title](url)` or `- [Title](url)`.
- **Add a film / game / album** - one line: `[Title](url)` plus your notes.
  A film's notes can be on the next line; an album's artist goes after ` - `.
- **Hide a page or folder** - rename it to start with `.` (e.g. `.draft.md`).

## Frontmatter (optional)

A note can start with a small block naming a few things. Every field is
optional - without it the page still builds from the file name and first line.

```
---
title: My title
author: Someone
date: 2026-11-16
tags: [meta, data]
---
```

`tags` makes the note show up in the Tags page. Unknown fields and malformed
lines are reported by the build so a typo is never ignored.
