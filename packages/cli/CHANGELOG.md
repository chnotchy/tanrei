# @tanrei/cli

## 0.1.0-next.2

### Minor Changes

- c1e8f91: The components manifests, `tanrei audit` and the MCP server's `list_components`, `get_component` and `check_usage`
  name a preset's entries in the gallery packages: `@tanrei/web-gallery/<id>` and `@tanrei/react-gallery/<id>` in place
  of `@tanrei/web/<id>` and `@tanrei/react/<id>`. An import from either package is read as an import of a Tanrei entry.
  The generator writes the presets' web stylesheets into `packages/web-gallery/src/generated/systems/` and their React
  Native values into `packages/react-native-gallery/src/generated/systems/`.

### Patch Changes

- 890f817: React Native and Flutter: the FAB menu's tokens are now only in the systems that have the component. The FAB menu
  lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a product that includes it from
  there value it; the web stylesheets already worked this way. The generated `tanrei` and `cupertino` systems used to
  carry a `fabMenu` valued from their own tokens, as though they had the component.
  
  What broke (no alias is kept): in React Native, `TanreiComponents.fabMenu` is optional and absent from
  `tanrei` and `cupertino`. In Flutter, `TanreiSystem.fabMenu` is a nullable `TanreiFabMenuTokens?`, no longer a
  required constructor parameter, and null in `tanreiSystem` and `cupertinoSystem`. A product built with `tanrei build`
  for `react-native` or `flutter` gets `fabMenu` only when its layer includes the component
  (`{ "name": "fab-menu", "from": "m3-like" }`). The SwiftUI and Compose outputs are unchanged.

## 0.1.0-next.1

### Minor Changes

- bc3a954: New `tanrei audit` and `tanrei init --from`, a build that reports more of what it writes, and a reworked Theme Studio.
  The CLI follows the token changes of this release (the `core` layer, the control height, the minimum target).
  
  ### Breaking
  
  - A layer's `unavailable` is now `components`: `components.omit` (with `reason` and `insteadUse`),
    `components.include`, and `variants.<component>.omit|include`. The schema refuses `unavailable`.
  - Every system descends from the root layer `core`, and the presets extend `core`, not `tanrei`: chains print as
    `core → m3-like → acme`. `core` is not offered by `tanrei init --extends` or `tanrei systems`.
  - Removed the preset `m3-expressive-like`: extend `m3-like`.
  - `tanrei validate` exits 1 for a layer `tanrei build` refuses (a pointer or touch target below `sys.target.minimum`).
  - A layer that declares again under `vocabulary` what the core already has is an error, not a notice: move the value
    under `tokens`. `notices` is gone from the output, and `$deprecated` is refused.
  - A system's stylesheet no longer declares `color-scheme` on its scope.
  
  ### New commands and options
  
  - `tanrei audit <files…> [--system <id|layer file>] [--format text|json]` reports what code uses that the system does
    not have — elements, selectors, imports from the wrong entry, variants — with the line and what to write instead.
  - `tanrei init --from <id>.system.json` starts a product from a layer file, such as the one Theme Studio exports.
  - `tanrei init` names the dials, the control height and the minimum target.
  
  ### Build output
  
  - `tanrei build` writes the components manifest of the product's system (`<id>.components.json`, with each component's
    React entry and what to use instead of an omitted one), the resolved values per scheme, and `<id>.theme-color.json`.
  - It prints the Material Symbols glyph names the components draw and the icon axis values, for subsetting the icon
    font, and `a11y-report.json` counts the contrast pairs it checked.
  - New checks: the input chip's remove glyph and the radio button's centre are held at 3:1.
  - The product's stylesheet declares its unavailable components in its own scope, so debug warnings name the right
    system.
  
  ### Theme Studio (`tanrei studio`)
  
  - A full-page tool: a rail of the look with an editing panel, five preview screens in light and dark, Inspect,
    undo and redo, a start-point menu, Import a file, and an Export sheet (File, CSS, Command, What next) whose command
    is `tanrei init --from`.
  - Share shows the documentation in your theme. The Size row sets the minimum target and the control height.
  - Dragging, typing and arrow keys no longer recompute the whole layer on each move.
  
  ### Package
  
  - Smaller: the package no longer ships files it does not read.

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
