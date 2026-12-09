---
"@tanrei/docs": patch
"@tanrei/studio": patch
---

The documentation site (not published) draws a page in the look the reader chose from its first frame in every
engine, on a component's page of 1 MB and on a slow machine too. Before, the head's script appended the look's
stylesheet to the head, which only Chromium holds the first paint for; Firefox and WebKit had the page hidden until
the sheet came, for at most three seconds, and drew it in the default system when it had not: their main thread took
the sheet (or the worker's answer, for the reader's own theme) only after the parse of the page. Now the head's script
writes the look's stylesheet where the parser reads it, and every engine holds the first paint for it as for any
stylesheet of the head: a gallery example's `<link>`; the reader's own theme's sheet from localStorage, where it is now
kept with its key (`tanrei-docs-custom-sheet` holds `{ key, css }`; IndexedDB is no longer used); and, where no sheet is
kept for the build and the theme, the worker's file as a classic script of the head, which computes the sheet before
the body is read. The page is no longer hidden for its look (`data-docs-appearance-pending` and the three-second limit
are gone, and so is `data-docs-custom-missing`); a sheet that cannot be had still leaves the page in the default system
and says so. The first page under a theme no page has kept waits for the worker's file (about 1 MB) and the sheet's
computation before it is drawn.

Theme Studio's page sheet worker (`src/sheet-worker.ts`) can also be run by a page as a classic script, where a host
bundles it as one (`worker.format: 'iife'`): it then gives its own element the page sheet in a `tanrei-page-sheets`
event (`PAGE_SHEETS_EVENT`, `@tanrei/studio/page-sheets-event`) instead of serving messages. `adoptSheetWorker` is
removed: no host starts the worker itself any more.
