# How journal entries are written

Each entry is one note named by its date: `DD-MM-YYYY.md` (e.g. `17-11-2026.md`).
The URL is the day-of-life number, so that file becomes `07768.html`.

```
9:10 AM Wednesday 2 December 2026

oh shit

[old man has died](https://youtu.be/...). This man is ...
```

- The first line is a date line. Its date must match the file name -
  `npm run build` checks this and fails if they disagree.
- Everything after it is the entry, in ordinary Markdown.
- The newest entry is what scrolls in the header ticker.
- Older entries that start straight into the prose are still fine; the build
  just does not check their date line.

Optional frontmatter at the very top (`---` block) can set a `title`.
