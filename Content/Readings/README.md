# How a readings category is written

Each category is one note in this folder (`People.md`, `Psychology.md`, ...).
Group entries under single-letter headings, one link per line:

```
these are the people that i have read about, admired or hated.

# A
[Aaron Swartz](https://en.wikipedia.org/wiki/Aaron_Swartz)
- [Anne Boleyn](https://en.wikipedia.org/wiki/Anne_Boleyn)
[Al Capone](https://en.wikipedia.org/wiki/Al_Capone) a 1920s gangster
```

- A link may be bare (`[Title](url)`) or bulleted (`- [Title](url)`).
- Text after the link on the same line is kept beside it as a small muted note.
- Entries appear in the order written, under the letter you put them under.
- `npm run build` fails if an entry under `# A` does not start with "A", or if
  a line after a letter heading is not a link at all.

The number beside each category on the readings index is counted automatically.
