# @tanrei/react

## 0.1.0-next.2

### Minor Changes

- e7e2cd3: The React entries of the presets move out of `@tanrei/react` into `@tanrei/react-gallery`, which depends on
  `@tanrei/react` at the same version and is versioned with it. Each entry exports the same wrappers as before, typed for
  its system, taken from `@tanrei/react/all`.
  
  What broke (no alias is kept): `import { … } from '@tanrei/react/m3-like'` and `'@tanrei/react/cupertino'` →
  `'@tanrei/react-gallery/m3-like'` and `'@tanrei/react-gallery/cupertino'`. The preset's stylesheet is
  `@tanrei/web-gallery/systems/<id>.css`. `@tanrei/react`, `@tanrei/react/advanced` and `@tanrei/react/all` are
  unchanged.
  
  `@tanrei/react-gallery` is new: the presets' React entries.

### Patch Changes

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
- Updated dependencies [eda9a30]
- Updated dependencies [97e28b8]
- Updated dependencies [b51dd1a]
- Updated dependencies [1aa2d5c]
- Updated dependencies [32769b0]
- Updated dependencies [067b81b]
- Updated dependencies [7e94421]
- Updated dependencies [9e747ac]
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
