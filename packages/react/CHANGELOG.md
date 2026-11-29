# @tanrei/react

## 0.1.0-next.1

### Minor Changes

- bc3a954: The React wrappers follow `@tanrei/web` 0.1.0-next.1 — its new components, props, sizes, motion and every break it
  lists, under the wrappers' own names (`<Card flush>` as `<tanrei-card flush>`). What is specific to React is below.
  
  ### Breaking
  
  - One entry per design system. `@tanrei/react` exports the default system's components only; the others come from
    `@tanrei/react/m3-like`, `@tanrei/react/cupertino`, `@tanrei/react/advanced` and `@tanrei/react/all`:
    - `FabMenu`, `FabMenuItem`: import from `@tanrei/react/m3-like` (or `/all`).
    - `SegmentedButton`, `Segment`: import from `@tanrei/react/m3-like` or `/cupertino` (or `/all`).
    - `TextInput`, `NumberInput`, `ColorInput`, `OneTimeCodeInput`, `EmbeddedTextInput`, `Combobox`, `FilePicker`,
      `ModalLayer`: import from `@tanrei/react/advanced`, or use the component built from them (`TextField`,
      `NumberField`, `ColorField`, `OneTimeCodeField`, `ChatComposer`, `ComboboxField`, `FileUpload`, `Dialog`, …).
    - In `@tanrei/react`, `variant` accepts only the default system's values: `<TextField variant="outlined">` (or
      `"filled"`) is a type error there; import from the preset's entry or `/all`.
    - Removed `@tanrei/react/m3-expressive-like`: use `@tanrei/react/m3-like`.
    - The main module is `dist/entries/generated/index.js`: a deep import of `dist/index.js` no longer resolves.
  - Event props are camel case, as React names its own: `onAttachmentschange` → `onAttachmentsChange`,
    `onContextrequest` → `onContextRequest`, `onControlshiddenchange` → `onControlsHiddenChange`, `onCopyfailed` →
    `onCopyFailed`, `onCurrentchange` → `onCurrentChange`, `onDetentchange` → `onDetentChange`, `onEntryerror` →
    `onEntryError`, `onExpandedchange` → `onExpandedChange`, `onIndexchange` → `onIndexChange`, `onLoaderror` →
    `onLoadError`, `onNavigationopenchange` → `onNavigationOpenChange`, `onPausedchange` → `onPausedChange`,
    `onPickerrequest` → `onPickerRequest`, `onPresentationchange` → `onPresentationChange`, `onResizeend` →
    `onResizeEnd`, `onResizestart` → `onResizeStart`, `onRowschange` → `onRowsChange`, `onSelectionchange` →
    `onSelectionChange`, `onSendablechange` → `onSendableChange`, `onSendblocked` → `onSendBlocked`,
    `onWindowclasschange` → `onWindowClassChange`, `onZoomchange` → `onZoomChange`. The elements' DOM events keep their
    lowercase names.
  - The package declares `"sideEffects": false`: a bare `import '@tanrei/react'` defines no element. Import the
    wrappers you render.
  - Props follow the element renames of `@tanrei/web`: boolean props are spelt as their attribute (`flush`, `noHandle`,
    `noInset`, `fixedWidth`, `freeScroll`, `noPlaybackControl`, `notRemovable`, `noWrap`, `collapsed`, `noScrim`,
    `notClosable`, `noDescribe` replace `inset`, `handle`, `fluidWidth`, `snap`, `playbackControl`, `removable`, `wrap`,
    `extended`, `scrim`, `closable`, `describes` set to false); `headline` replaces `title` on `CodeBlock` and `Tooltip`
    and `heading` on `NavigationDrawerSection`; `required`/`optional` replace `requirement`; `Switch` takes `checked`;
    `size` replaces `density`; `Popover` is opened through `onToggle`.
  - A wrapper passes no default `size`: an element without one takes its container's size.
  
  ### New
  
  - Wrappers for every new component: `DropZone`, `Handle`, `ListRow`, `Meter`, `MarqueeText`, `ModalLayer`,
    `NumberTicker`, `Pagination`, `Rating`, `ResizableFrame`, `ScrollArea`, `SizeTransition`, `SplitView`, `Stepper` and
    `StepperStep`, `Swatch`, `ToolbarGroup`.
  - Every entry exports `setWords`, `missingWords` and `TanreiEvent`, and the entries are generated from the components
    manifests.
  
  ### Server rendering
  
  - On the server, string, number and boolean props are written as the element's attributes (`maxLength` →
    `maxlength`), and so are lists (`value`, `values`, `keys`, `accept`, disabled dates); a default writes nothing.
  - A form reset after hydration returns to the first value, as on the client. The React guide has a section on Next.js
    (App Router); `@lit-labs/ssr-react` is not supported.
  
  ### Fixes
  
  - Tree-shaking works: importing one wrapper bundles that component, not every one (`Calendar` alone is about 154 kB
    minified, was about 2.4 MB).
  - `autoFocus` focuses the control on mount, as on a native input, and not on hydration.
  - An event prop for one of the platform's own events (`onClick`, `onInput`, `onKeyDown`, …) no longer replaces the
    element's own handler (a toggle `Button` given `onClick` keeps toggling).

### Patch Changes

- Updated dependencies [bc3a954]
  - @tanrei/web@0.1.0-next.1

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

### Patch Changes

- Updated dependencies [f181fc2]
  - @tanrei/web@0.1.0-next.0
