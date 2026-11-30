# @tanrei/web

## 0.1.0-next.1

### Minor Changes

- bc3a954: Fifteen new components, a new size system built on one control height, a motion system timed by role, one entry per
  design system, and much less forced layout and bundle weight. During the 0.x prereleases compatibility is not kept:
  every break below is listed with what to write instead, and nothing old is kept as an alias.
  
  ### Breaking
  
  Entry points and systems
  
  - `import '@tanrei/web'` registers only the default system's components. The FAB menu is imported from
    `@tanrei/web/m3-like` (or `@tanrei/web/all`, `@tanrei/web/components/fab-menu`); the segmented button from
    `@tanrei/web/m3-like`, `@tanrei/web/cupertino`, `@tanrei/web/all` or `@tanrei/web/components/segmented-button`.
    `@tanrei/web/m3-like` now registers the whole m3-like system.
  - Removed the `m3-expressive-like` preset (`@tanrei/web/m3-expressive-like`, `systems/m3-expressive-like.css`): use
    `m3-like`, which now follows current Material 3.
  - Every system descends from a new root layer, `core`, which is grey: Tanrei's own colors belong to the default system.
    A layer built on `core` declares its own accent, `*-quiet` and `syntax-*` palettes. The presets extend `core`, not
    `tanrei`. A layer's `unavailable` is now `components` (`omit` with `reason` and `insteadUse`, `include`, and
    `variants.<component>.omit|include`).
  - The package's `browser` field reads `process.env.NODE_ENV`: a bundler for the browser must define it (Vite, webpack,
    esbuild and Parcel do).
  - The menu module no longer exports `placeMenu`, `placeAtPoint`, `placeSubmenu` or `MenuBox`.
  
  Renamed and reworked components
  
  - Pagination is now numbered page navigation. The former Pagination is Previous and next links: `tanrei-pagination`
    (and `-item`, `-label`, `-title`) → `tanrei-previous-next-links…`, `@tanrei/web/pagination(.css)` →
    `@tanrei/web/previous-next-links(.css)`, `observePagination` → `observePreviousNextLinks`, `comp.pagination.*` →
    `comp.previous-next-links.*`.
  - List is a box for the product's own items: the row parts (`headline`, `overline`, `supporting-text`,
    `trailing-text`, icons, media, the `leading`/`trailing` slots, `divider`) are removed: put a `<tanrei-list-row>` (or
    any content) in the item. `reorder="buttons"` and `move-up-label`/`move-down-label` are removed: use `reorderable`.
    The row tokens are replaced by `container.height`, `content.*` and `gap.*`.
  - The text input's resize grip and the bottom sheet's grip are Handles: part `resize-grip` → `resize-handle`; the
    bottom sheet's `handle`/`grip` parts → the Handle's `container`/`line`. Removed `comp.text-input.resize-grip.*` and
    `comp.bottom-sheet.handle.grip-shape`.
  - Tabs: the part that draws hover, focus and press is `state-layer` (was `container`; `container` is now the whole
    tab). Removed `comp.tabs.active-indicator.height`. Tabs without panels are a radio group (`radiogroup`/`radio`,
    `aria-checked`), not a tab list.
  - Toolbar is `inline` by default: write `variant="docked"` for the bar at the bottom edge. Its overflow is `menu` by
    default: write `overflow="scroll"` to keep scrolling.
  - Navigation drawer is resizable by default (a resize handle, one more Tab stop): opt out with `resizable="false"`. It
    no longer sets `open` to false or fires `close` when the window widens, nor does the App shell change
    `navigationOpen`: read `presentation`/`windowClass`.
  - App shell: the menu button shows in every window class (`menu-button-placement="drawer"` for the former place) and,
    in a wide window, shows and hides the drawer through `standard-hidden`/`standardhiddenchange` (was `expanded`).
  - App bar: actions are no longer capped at three; what does not fit overflows into a menu. Use `overflow="hide"` or
    `app-bar-overflow="never"` on an action.
  - Dialog and Popover take the bottom sheet's appearance in a compact window (below 600 in the default system): write
    `compact-presentation="own"` to keep their own.
  - Popover answers its opener's press itself: remove the click handler that toggled `open` and answer the new `toggle`
    event (`detail.open`, `detail.reason`).
  - Search: suggestions start with a query row (`query-row="first"`), so Enter searches for what was typed; remove a
    suggestion that repeated the typed text. The first Down Arrow goes to the next row. A result's link is the result's
    light-DOM child.
  - Side sheet has a close button by default: the `closable` attribute is replaced by `not-closable`.
  - Chip: the remove action is not destructive by default: write `destructive-remove` for the error color;
    `no-destructive-remove` is no longer read.
  - Tag group: `spacing` defaults to `chips`: write `spacing="tags"` for a static set of tags.
  - Progress indicator waits `show-delay` (300 ms) before it shows: write `show-delay="0"` to show it at once.
  - Field: the error text replaces the help text (`comp.field.error-text.placement: append` for the former).
  - A Snackbar opened over a modal surface is drawn inside it: page CSS does not reach it there, and its events do not
    bubble to the document.
  - Slider: `::part(value-indicator)` is a top-layer popover: drop any `position` or `z-index` given to it.
  
  Names of attributes, properties and events
  
  - A heading's text is `headline` everywhere: Code block `title`, rich Tooltip `title` and Navigation drawer section
    `heading` → `headline`.
  - `requirement` is removed from every field and group: `requirement="required"` → `required`, `"optional"` →
    `optional`. Removed the `Tanrei*Requirement` types.
  - Switch: `selected` → `checked`, `selected-icon`/`unselected-icon` → `checked-icon`/`unchecked-icon`, `change`'s
    `detail.selected` → `detail.checked`.
  - A boolean property is spelt as its attribute and is false by default: Card and Figure `inset` → `flush`; Bottom sheet
    `handle`/`inset` → `noHandle`/`flush`; Popover `inset` → `noInset`; Carousel `fluidWidth`, `snap`, `playbackControl`
    → `fixedWidth`, `freeScroll`, `noPlaybackControl`; Chip `removable` → `notRemovable`; Combobox, Combobox field and
    Search `wrap` → `noWrap`; Main action button `extended` → `collapsed`; Modal layer `scrim` → `noScrim`; Side sheet
    `closable` → `notClosable`; Tooltip `describes` → `noDescribe`. The attributes are unchanged.
  - `density` is now `size` (`regular` → `medium`, `compact` → `small`) on Accordion, Description list, Table, Table of
    contents and Tree view, with their `Tanrei*Density` types (→ `Tanrei*Size`) and `.regular`/`.compact` tokens (→
    `.medium`/`.small`). Timeline has no `density`: its gap is `comp.timeline.item.gap`.
  - `size` is not written on an element that sets none (Button, Button with menu, Copy button, the input boxes, List,
    Table and the others): a selector such as `[size='medium']` no longer matches it. An input box with no `size` takes
    its container's size.
  - The ARIA a product writes on a control's host (`aria-label`, `aria-current`, …) moves to `data-aria-*` on that host
    and reaches the element with the role: select and read `data-aria-*`; `getAttribute('aria-…')` there is `null`. A
    given `label` wins over `aria-label`/`aria-labelledby`.
  - `anchoredSurfaceStyles()` takes `enter`/`exit` (was `open`/`close`). Element authors override `delegateFocus()`, not
    `focus()`; `keepFocusUntilRendered()` is removed.
  
  Tokens and CSS
  
  - The default control height is 36 (was 40), small is 28, and every pressable target is at least 36 (`sys.target.minimum`;
    `sys.target.pointer`/`touch` were 44/48): set them in a layer to keep larger targets. The ladder
    `sys.control.height.*` is 20/28/36/52/68. A stacked input box is as tall as a Button of the same size; a layer that
    resized it sets `comp.input-box.stacked.container.*`.
  - The type composites `--tanrei-sys-typescale-<role>-font` (and the components' `…-font`) are removed: compose `font`
    from the longhands, or use `text.css`.
  - Component motion takes its role: `comp.button.motion.state-duration` (and Main action button's, Segmented button's,
    Input box's) → `….state-duration.{small,medium,large}`; Chip's → `.{small,medium}`. Removed the `motion.enter-scale`
    tokens of Dialog, Image preview, the modal Date-time picker and Tooltip, and the `motion.enter-offset` tokens of
    Dialog and Tooltip: use `sys.motion.appear.*`.
  - Close buttons are small tonal Buttons: removed the Callout's `comp.callout.close.*`, `controls.*`, focus-ring and
    motion tokens, and the Snackbar's `comp.snackbar.close.*` and `controls.icon.size`: set `close-button.variant`. The
    Callout's part `close` → `close-button`. `comp.popover.close-button.variant` is tonal.
  - Menu, Select, Combobox, Search and List row tokens without a size suffix now end in `.medium`/`.small`; the
    Navigation drawer's item tokens end in `.medium`/`.small`, and
    `comp.navigation-drawer.collapsed.item.container.padding-inline` → `…collapsed.item.label.padding-inline`.
  - Removed `comp.checkbox.mark.width`, `comp.navigation-bar.item.container.{width,height}`,
    `comp.navigation-drawer.item.badge.*` (use `item.trailing-text.*`) and every `comp.navigation-rail.*` (use
    `comp.navigation-drawer.collapsed.*`). `$deprecated` is refused, and a layer that declares again what the core has
    is an error: move the value under `tokens`.
  - Under `m3-like`, Button sizes map by role: `xsmall` is removed, `small`/`medium`/`large`/`xlarge`/`xxlarge` follow
    Material 3's heights.
  - The Snackbar reads `--tanrei-app-shell-window-inset-top`/`-bottom` (was `--tanrei-app-shell-scroll-offset`/`-end`).
  - A system's scope no longer declares `color-scheme`: it takes the page's.
  - Button group dividers draw two layers, `::part(divider)::before` and `::after`. An input box's line is
    `::part(outline)::before`.
  - The menu, snackbar and FAB menu `entering`/`leaving` classes and their keyframes are removed; the menu surface says
    its side with `data-side`.
  
  Motion and timing
  
  - The floating surfaces (Popover, Select, Combobox, Tooltip, Menu, Dialog, Image preview, the sheets, Snackbar, FAB
    menu) appear and leave in a new way, and fade under reduced motion; the scrim goes at once on close. Avatar, Button
    busy, Button group, Callout, Field error, Link card, List, Tag group, File upload and Chat composer now move:
    a test that reads them in the frame after a change waits for their transitions. A leaving item stays a child with
    `inert`, `aria-hidden` and `data-leaving` until its motion ends: select `:not([data-leaving])`.
  
  For those building from main between releases: the Button `inline` variant, a link Button's `destructive`, the
  Dialog's close button and the density dial came and went after 0.1.0-next.0, and no release carried them.
  
  ### New components
  
  - Drop zone, Handle, List row, Meter, Marquee text, Modal layer, Number ticker, Pagination (numbered), Previous and
    next links, Rating, Resizable frame, Scroll area, Size transition, Split view, Stepper and Swatch, with React
    wrappers.
  
  ### New features
  
  - Button: `destructive`, `busy`/`busy-label`, `full-width`, `focusable-when-disabled`; Button with menu: `destructive`,
    `busy`, `full-width`. Button group and Toolbar pass their `size` to their items.
  - Menu: `trigger="context"`, `icon-space`, `current` link items, `size`. Popover: `trigger` (press, hover, focus).
    Dialog: `width`, a `cancel` reason, part `scroll`. Snackbar: `placement="top-end"`, F6 to reach it.
  - Fields: Text input `clearable`, `revealable` for passwords, counter sentences; Select `clearable`, `status`,
    `emptyText`, `icon-space` and a list that can widen; Combobox `selection="multiple"`; Checkbox, Radio and Switch
    `readonly`; time bounds in the Date-time picker.
  - Navigation: Tabs `orientation="vertical"`; Table `selection="single"` and the whole row as its target; Tag group
    `selection`; Toolbar groups, selection groups, fields and overflow menu; Segmented button `disabled` and
    `full-width`; Navigation drawer and Tree view `filterable`, compact rows, renaming in place, sticky parents; App bar
    `brand` and the `context` slot; App shell `footer-hidden`.
  - Search: query row, `inline-completion`, `no-wrap`, `icon-space`. Figure: `pattern`. Carousel: previous and next
    controls. Empty state: `level`.
  - New entry points: `base.css`, `tanrei.css`, `cloak.css` (holds each element's box until it is defined), `app-bar.css`,
    `keyboard-shortcut.css`, `theme-script` (`themeScript()`, `saveTheme()`, `loadTheme()`, `themeColorMeta()`),
    `setTokens()`, `words/en`, `availability` (`setAvailabilityMode()`, `unavailableUses()`), `systems/core.css`,
    `systems/<id>.components.json` and `systems/<id>.theme-color.json`.
  - `data-icon` names a glyph, `--tanrei-icon-visibility` hides glyphs until their font is ready, and `data-mirror`
    says which glyphs turn in a right-to-left context. `<html data-tanrei-motion="reduce">` reduces motion in an app.
  
  ### Sizing and density
  
  - One dial, `tanrei.dial.control.height`, sets the height of every control and row through the ladder
    `sys.control.height.*`; every pressable target is held at `sys.target.minimum`.
  - `size` (`small`, `medium`) replaces density on every row-based component, and a container's size reaches what it
    holds: Button group, Toolbar, the input boxes, Button with menu, Copy button.
  - Rows line up across Menu, Select, Combobox, Search, Tree view and the Navigation drawer, and menu rows are concentric
    with their sheet.
  
  ### Presets and theming
  
  - The root layer `core`; a layer can hold a whole component (the FAB menu lives in `m3-like`) and a product can
    `include` a component from another layer.
  - `m3-like` follows current Material 3; `cupertino` follows Apple's current Human Interface Guidelines, with its targets
    and lengths.
  - A brand palette reaches every primary role. A selected row is a layer of its own, told apart from hover; a checked
    menu row has no fill at standard contrast.
  - Motion by role: `sys.motion.role.*`, `sys.motion.easing.*` and `sys.behavior.appearance` (`fade-scale`, `fade`,
    `fade-slide`, `blur-slide`, `unfold`).
  - Titles follow their script's tracking; Japanese and Chinese text break by phrase.
  
  ### Performance
  
  - Far fewer forced style and layout passes: elements read their boxes together in the frame's read phase, share their
    resize observers, and build in linear time (a 1,000-item Menu or Tabs builds in a fraction of a second). Settling and
    the first frames ask nothing of content the page skips, and a press reads no style in its own task.
  - Every element draws its first frame at rest, also when it is first shown inside something hidden; a surface written
    open is open from the first frame, with no motion.
  - Smaller bundles: debug reports and the availability checks are out of production builds, CSS templates are minified,
    `icons.css`, unused text, classes and values are out of the components, and `dist/` ships no source maps.
    `sideEffects` names what ships. No element adds a rule to the page's stylesheets.
  
  ### Fixes
  
  - Adjacent targets meet in the middle of their gap, and minimum targets are centred in the element's own direction.
  - Right-to-left: glyphs and links turn inside shadow roots, and a change of direction is drawn at once.
  - Input methods: a composition's commit and cancel are handled on their events; `focus()` called early is kept; a form
    reset returns to the first value; labels and typeahead compare in the page's language.
  - Safari and WebKit: state colors move with the surface's motion after a long task; Firefox: a wheel at a scroll end
    stays in the element.
  - Many fixes to the Navigation drawer and App shell (modal focus, widths, scrim, classic scrollbars, skip link, the
    back gesture), the Date-time picker, the Carousel, the Search and the Toolbar.
  
  ### Accessibility
  
  - A host's ARIA reaches the element with the role, so a control is one node to assistive technology.
  - `aria-controls` names only a popup that is exposed; the Combobox's status is said once when shown; Search announces
    its active row after typing pauses.
  - The Snackbar is reachable with F6 and usable over a modal surface; read-only controls carry `aria-readonly`.
  - The Radio button's centre is held at 3:1; text under decorations is reached by contrast checks; a close button
    without a name is reported in debug builds.

## 0.1.0-next.0

### Minor Changes

- f181fc2: Initial release. Tanrei is one design system shipped to five platforms — Web Components (with React wrappers), SwiftUI,
  Jetpack Compose, Flutter and React Native — from one set of DTCG design tokens and platform-neutral component specs.
  This release includes the token pipeline and its generated outputs for every platform, the default `tanrei` system and
  the shipped presets, the components listed in the [status matrix](https://tanrei.chnotchy.com/status/) at the status shown there
  for each platform, the token engine, the CLI, and the MCP server.
  
  Every published package carries its LICENSE and NOTICE, and what a build bundles (Lit in `@tanrei/web`'s
  `dist/tanrei.bundle.js`; the code and fonts of the Theme Studio app in `@tanrei/cli`) ships with its licences in
  `THIRD_PARTY_LICENSES.md`.
