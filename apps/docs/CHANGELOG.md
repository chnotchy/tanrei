# @tanrei/docs

## 0.1.0-next.2

### Patch Changes

- ac1faba: Fixtures drawn at a control height of 32. A fixture may name `controlHeight` (in px): every harness, baseline and
  gallery sets the control height and the minimum target to it on the fixture's stage, as a product's layer sets them, so
  the picture shows the component in a denser system. Each component whose height reads the size ladder has one such
  fixture per size (`<fixture>-control-height-32`): the accordion, Button, button group, button with menu, chip, color
  input, combobox, copy button, main action button, menu, navigation drawer, number input, search, segmented button, select, slider, tab view, table, table of contents, tabs, text input, toolbar and tree view.
  The fixtures' gallery draws them in the page's contrast. Their web baselines are recorded with the record-baselines
  workflow; the native platforms draw them once they catch up with the web.
- c3e7e49: The documentation site (not published) names the shipped systems other than the default by the gallery in its
  Appearance panel, as Theme Studio and the Theme Studio page do: each system's line reads "Gallery · <name>" and the
  note under the list says what the gallery's systems are. In English the label was "Showcase", in Hindi "शोकेस"
  (now "गैलरी") and in Simplified Chinese "案例展示" (now "主题库", the word Theme Studio uses for its theme gallery);
  Japanese, Spanish and Arabic already said gallery. The frame's strings `showcase` and `showcaseNote` are renamed
  `gallery` and `galleryNote`, with no alias.
- 3cf986a: The documentation site (not published) draws a page in the look the reader chose from its first frame in every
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
- 87c0ec2: The documentation site (not published) no longer moves the head of a component's page while the browser is still
  reading the page. A browser draws a long page before it has read all of it, and the head's facts and platforms are
  description lists laid out in as many columns as the facts read so far: a frame drawn with three of the five
  platforms read gave each a third of the width, and they moved when the other two were read. A component page's
  document head now asks the browser not to draw the page until the platforms under its head have been read whole
  (`<link rel="expect" blocking="render">`; engines that do not know it draw the page as before). A status tag holds the
  room of its glyph from its own start tag (`data-icon`) instead of from its glyph's `span`, so a frame drawn between the
  two no longer moves its word 18 px along the line.
- c81e311: The list, list row and pagination have their fixtures drawn at a control height of 32, as every other component whose
  height reads the size ladder does: `single-selected-control-height-32` and `size-small-control-height-32` for the list,
  `one-line-control-height-32` and `small-control-height-32` for the list row, `default-control-height-32` and
  `small-control-height-32` for the pagination. Their web baselines are recorded with the record-baselines workflow.
- a35a9f1: studio: the page sheet's worker (`@tanrei/studio/page-sheet`) now says when it has started, and a worker that has not started within 20 seconds is given up: every request waiting on it fails, as for a worker that could not start, and the next request starts another. A worker whose script the network held and never answered used to leave its requests waiting for good, since no engine reports an error then. docs: "Apply now" on a page whose look came too late now applies the reader's own theme even when the worker the page started while it loaded never started; it used to wait for that worker forever.
- 9a04523: The documentation site (not published) imports the presets from the gallery packages in every language:
  `@tanrei/web-gallery/<id>`, `@tanrei/web-gallery/systems/<id>.css` and `@tanrei/react-gallery/<id>`, and a preset's
  facts name its stylesheet there.
- 10755c8: Size and density: a live example of a dense layout — a navigation drawer, a toolbar, tabs, a search field, a select, a
  switch, a Button and a menu — that the reader switches between a control height of 32 and 36, in all six languages. Its
  stage sets `--tanrei-dial-control-height` and `--tanrei-sys-target-minimum` on itself, as a product's layer sets them,
  and is drawn in the page's contrast and look. The page also says what keeps a height of its own on purpose: a tag, a
  keyboard shortcut, a small chip, and the bars that frame a page.
- Updated dependencies [9b20cd1]
- Updated dependencies [e0b9554]
- Updated dependencies [268f02c]
- Updated dependencies [1e60db4]
- Updated dependencies [75c3f53]
- Updated dependencies [7c0b122]
- Updated dependencies [c358743]
- Updated dependencies [43c6b8a]
- Updated dependencies [0e7ed9a]
- Updated dependencies [eb9323a]
- Updated dependencies [d6b1733]
- Updated dependencies [4311826]
- Updated dependencies [9fd9242]
- Updated dependencies [636b3fb]
- Updated dependencies [32312a3]
- Updated dependencies [b733777]
- Updated dependencies [4db4313]
- Updated dependencies [c7df6dd]
- Updated dependencies [71a409d]
- Updated dependencies [e54b4dd]
- Updated dependencies [10fd213]
- Updated dependencies [4756a5e]
- Updated dependencies [2d7342a]
- Updated dependencies [64355e8]
- Updated dependencies [db7d086]
- Updated dependencies [3cf986a]
- Updated dependencies [b07083b]
- Updated dependencies [8fc6fa9]
- Updated dependencies [73730ac]
- Updated dependencies [309cae9]
- Updated dependencies [115ca36]
- Updated dependencies [045ed1d]
- Updated dependencies [4dad5af]
- Updated dependencies [43c8429]
- Updated dependencies [0906377]
- Updated dependencies [d377f0b]
- Updated dependencies [f019352]
- Updated dependencies [d0d34a7]
- Updated dependencies [4fa9a8f]
- Updated dependencies [de513dd]
- Updated dependencies [820a9f2]
- Updated dependencies [834d09e]
- Updated dependencies [123b7bc]
- Updated dependencies [137afb1]
- Updated dependencies [ecf0a0b]
- Updated dependencies [067870f]
- Updated dependencies [f4a1970]
- Updated dependencies [844486d]
- Updated dependencies [a624c38]
- Updated dependencies [85fc170]
- Updated dependencies [0ff732c]
- Updated dependencies [1495827]
- Updated dependencies [9a37001]
- Updated dependencies [5612b2c]
- Updated dependencies [a35a9f1]
- Updated dependencies [8a94169]
- Updated dependencies [e7bbd78]
- Updated dependencies [5b8528c]
- Updated dependencies [69180a9]
- Updated dependencies [59cfdb6]
- Updated dependencies [23d2e80]
- Updated dependencies [851428c]
- Updated dependencies [3ea4f59]
- Updated dependencies [e191156]
- Updated dependencies [a2ea1de]
- Updated dependencies [3dab194]
- Updated dependencies [f183862]
- Updated dependencies [ba3ea48]
- Updated dependencies [27e06b9]
- Updated dependencies [ccf5036]
- Updated dependencies [a099b20]
- Updated dependencies [6563c73]
- Updated dependencies [eda9a30]
- Updated dependencies [97e28b8]
- Updated dependencies [b51dd1a]
- Updated dependencies [1aa2d5c]
- Updated dependencies [32769b0]
- Updated dependencies [fea7df5]
- Updated dependencies [067b81b]
- Updated dependencies [7e94421]
- Updated dependencies [9e747ac]
- Updated dependencies [4f9ebb2]
- Updated dependencies [686bdde]
- Updated dependencies [7cf4e33]
- Updated dependencies [7600541]
- Updated dependencies [1bf3881]
- Updated dependencies [8fb29c4]
- Updated dependencies [5d9df72]
- Updated dependencies [dba5eb3]
- Updated dependencies [bfbce2e]
- Updated dependencies [36cd601]
- Updated dependencies [9e3f5ed]
- Updated dependencies [91488f2]
- Updated dependencies [91d60f6]
- Updated dependencies [27776d8]
  - @tanrei/web@0.1.0-next.2
  - @tanrei/studio@0.1.0-next.2
  - @tanrei/web-gallery@0.1.0-next.2
  - @tanrei/token-engine@0.1.0-next.2

## 0.1.0-next.1

### Minor Changes

- bc3a954: The documentation site (not published) documents every new component in its six languages, and gains anatomy and
  measure figures, state matrices, color role maps, focus order and keyboard maps, playgrounds and motion demos; an
  Appearance panel; a Markdown version of every page with `llms.txt` and `llms-full.txt`; per-page Open Graph images and
  JSON-LD; install commands for npm, pnpm, yarn and bun; and new pages on presets, brand, size and density, motion, and
  using Tanrei with AI agents. Theme Studio has its own page at `/studio/`, and the site enforces its content security
  policy.

### Patch Changes

- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
  - @tanrei/studio@0.1.0-next.1
  - @tanrei/token-engine@0.1.0-next.1
  - @tanrei/web@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [f181fc2]
  - @tanrei/web@0.1.0-next.0
  - @tanrei/studio@0.1.0-next.0
