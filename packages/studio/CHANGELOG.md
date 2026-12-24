# @tanrei/studio

## 0.1.0-next.2

### Patch Changes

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
- a35a9f1: studio: the page sheet's worker (`@tanrei/studio/page-sheet`) now says when it has started, and a worker that has not started within 20 seconds is given up: every request waiting on it fails, as for a worker that could not start, and the next request starts another. A worker whose script the network held and never answered used to leave its requests waiting for good, since no engine reports an error then. docs: "Apply now" on a page whose look came too late now applies the reader's own theme even when the worker the page started while it loaded never started; it used to wait for that worker forever.
- fea7df5: Theme Studio's address follows the last step. The layer is written into the page's address a moment after each step,
  packed asynchronously; when a page took longer to pack a step's layer than the person took to the next step (an undo
  right after an edit, on a busy machine), the step before's layer came back after the next step's address was written
  and was written over it, so the address kept a layer the Studio no longer showed. Now a packed layer is written only if
  no later step asked for its own write and no link's layer arrived in the address meanwhile.
- 9e747ac: Tabs: the track's inset now follows the control height below the default. `comp.tabs.track.padding` was the space step
  4 whatever the control height, so a product that set its control height to 32 drew a small row of tabs 28 high (the
  label's line and 4 above and below) beside small Buttons 24 high. It now gives up half of what a small row loses below
  the control height's reference, as the rows' paddings do (`pad` of `sys.space.space75` over
  `comp.tabs.container.height.small`), and takes none of it back above the default: it is never more than
  `sys.space.space50`. It is 2 at a control height of 32, 4 in the default system as before, and 4 at 40, so a small row
  is as tall as a small Button at each of them (24, 28 and 32). The cupertino preset keeps the 4 it drew at every control
  height; m3-like keeps no inset.
  
  The rule language's `pad` takes an optional ceiling, `max` (a token in the unit of `of`), applied last:
  `min(max, max(0, of × by + (height − height₁) / 2))`. The engine evaluates it, the web writes it as `min()` in CSS, the
  native platforms receive the values, and Theme Studio and the MCP server's rule summary show it. A layer's `scale` is
  refused on a padding that has a ceiling, since the ceiling would keep it where it is: the layer sets the ceiling's token
  or the padding's value instead.
  
  `comp.tabs.primary.underline.thickness` is now `sys.border.thick` in the default system, 2 where it was 3: each tab's
  label keeps clear of the underline at the bottom edge, so with a line of 3 a small primary row at a control height of
  32 stayed 26 high. It is now 24, as a small Button is. The default system draws the underline transparent, so nothing
  it draws moves. What breaks: a product on the default system that colors the primary underline now gets a line of 2,
  the same as secondary's; to keep 3, it sets `comp.tabs.primary.underline.thickness` itself (and its small rows at a
  control height of 32 are then 26 high). The m3-like and cupertino presets keep the 3 they drew.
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
- Updated dependencies [b07083b]
- Updated dependencies [8fc6fa9]
- Updated dependencies [73730ac]
- Updated dependencies [309cae9]
- Updated dependencies [115ca36]
- Updated dependencies [045ed1d]
- Updated dependencies [4dad5af]
- Updated dependencies [43c8429]
- Updated dependencies [0906377]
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
- Updated dependencies [c1e8f91]
- Updated dependencies [eda9a30]
- Updated dependencies [97e28b8]
- Updated dependencies [b51dd1a]
- Updated dependencies [1aa2d5c]
- Updated dependencies [32769b0]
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
  - @tanrei/tokens-build@0.1.0-next.2
  - @tanrei/token-engine@0.1.0-next.2

## 0.1.0-next.1

### Minor Changes

- bc3a954: Theme Studio (not published on its own; `tanrei studio` serves it) is a full-page tool with a rail and an editing
  panel, five preview screens, Inspect, undo and redo, a start point, file import, Export and Share. Breaking for a host
  of `mountStudio`: it takes the whole page and draws its own bar (`bar: { start, end }`); `setLevel` is replaced by
  `show({ section })` and `getState()` returns `section` instead of `level`; the host loads the stylesheets the Studio
  uses; the paste import is removed (use Import a file or `importLayer`); and the dictionaries gain `screens` and lose
  the old sample's words.

### Patch Changes

- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
  - @tanrei/token-engine@0.1.0-next.1
  - @tanrei/tokens-build@0.1.0-next.1
  - @tanrei/web@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [f181fc2]
  - @tanrei/web@0.1.0-next.0
  - @tanrei/token-engine@0.1.0-next.0
  - @tanrei/tokens-build@0.1.0-next.0
