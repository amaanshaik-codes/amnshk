# How a readings category is written

Each category is one note in this folder (`People.md`, `Psychology.md`, ...).
Add one link per line. Letter headings are optional.

```
these are the people that i have read about, admired or hated.

# A
[Aaron Swartz](https://en.wikipedia.org/wiki/Aaron_Swartz)
- [Anne Boleyn](https://en.wikipedia.org/wiki/Anne_Boleyn)
[Al Capone](https://en.wikipedia.org/wiki/Al_Capone) a 1920s gangster
```

- A link may be bare (`[Title](url)`) or bulleted (`- [Title](url)`).
- Text after the link on the same line is kept beside it as a small muted note.
- Append links in any order. The build sorts and groups them by title.
- Put introductory prose above the first entry or letter heading. Once the list
  begins, the build reports malformed lines with the filename and line number.

The number beside each category on the readings index is counted automatically.
