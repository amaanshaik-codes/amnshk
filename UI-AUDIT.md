# AMNSHK usability audit

20 December 2026 · Baseline `c092678`

The strongest parts of the site were its short direct paths to the writing, clear underlined links and quiet journal reader. The main friction came from small targets, long indexes and controls that behaved differently with a keyboard.

## What changed

| Priority | Finding | Change and result |
| --- | --- | --- |
| High | File Tree nested a folder link inside its expand control. Keyboard and assistive technology users encountered two actions on the same control. | The folder name opens the folder. The separately focusable count and plus or minus expand and collapse its children. |
| High | Tabbing past the collapsed Readings introduction focused a hidden link and unexpectedly expanded the text. | Clipped links stay out of the tab order. Activating **Read more** with the keyboard puts focus at the start of the text. |
| High | At 390 px wide, a tag link was about 20 px tall and the Economics link covered only 80 × 27 px. The nearby counts looked clickable. | Both now have 358 × 44 px targets including their counts. Book titles and bylines also share one link. |
| High | The chapter shortcuts in *Bury My Heart at Wounded Knee* occupied 125 px at a screen width of 320 px. | The closed bar takes 48 px. It shows individual links when they fit. The expanded grid has targets at least 44 px wide and tall. Escape closes it and restores focus. |
| Medium | In File Tree, 28 days stood between the Journal Entries folder and the next section. The day numbers alone gave no calendar context. | Folders with 12 or more children start folded. Journal rows include dates. A local filter finds names, day numbers and dates inside closed folders. Clearing it restores the prior folder state. Tags has its own filter. |
| Medium | The archive had little visual separation between adjacent day and date pairs. Long book lines also made it harder to find the next line. | The archive uses aligned dates and dotted leaders. The book reader uses a 39 rem measure and increased line spacing. Print styles show full introductions and remove navigation. |
| Visual | All section links had nearly identical silhouettes. Wide screens left a large undifferentiated background around short pages. | Small pixel icons distinguish sections. An ink frame and stippled desktop define the page on wide screens. Smaller screens use the available width for the text. Journal days retain their plain reading layout. |

## Verification

- Compared 13 representative views before and after in Chromium. These covered Home, Readings, People, Books, a book reader, Games, Music, Links, File Tree, Tags, a tag page, the journal archive and a journal day.
- Checked all 88 generated HTML pages at widths of 320, 390, 667, 780 and 1280 px. No horizontal page overflow or browser errors appeared in 440 checks.
- Ran axe-core 4.11.1 at 390 and 1280 px on the 13 views. The initial scan flagged nested controls and target size. The follow-up reported no violations in those checks.
- Exercised keyboard navigation, opening and closing introductions, filtering with and without matches, restoring folder state, mobile Contents, chapter and letter jumps, and returning to the top. Checked the no-script fallback and print media separately.
- Ran `npm test` for the build, links, renderer contracts and visitor counter. The browser checks used a local preview.

## Scope

The filters search labels and dates on the current index. They do not search inside personal writing. The changes add no runtime dependencies, external fonts or analytics. These checks used Chromium viewport emulation. Physical touch devices, Safari, Firefox and screen-reader speech output were outside this pass.
