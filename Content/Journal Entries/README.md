# How journal entries are written

Each entry is one note named by its date: `DD-MM-YYYY.md` (e.g. `17-11-2026.md`).
The URL is the day-of-life number, so that file becomes `07768.html`.
Edit `INDEX.md` to change the introduction above the archive.

```
9:10 AM Wednesday 2 December 2026

oh shit

[old man has died](https://youtu.be/...). This man is ...
```

- An optional first-line timestamp must match the date in the filename.
  `npm run build` checks this and fails if they disagree.
- Entries open in a single column with a clickable path to the archive.
  The reader keeps line breaks and Unicode and renders Markdown links.
- The build removes frontmatter and HTML comments from the displayed text.
- Old `.txt` bookmarks open the same HTML reader.
- The newest nonempty entry supplies the linked homepage excerpt.
- Older entries that start straight into the prose are still fine; the build
  just does not check their date line.

Optional frontmatter at the very top (`---` block) can set a `title`.
