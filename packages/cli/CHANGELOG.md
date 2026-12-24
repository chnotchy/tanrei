# @tanrei/cli

## 0.1.0-next.2

### Minor Changes

- c1e8f91: The components manifests, `tanrei audit` and the MCP server's `list_components`, `get_component` and `check_usage`
  name a preset's entries in the gallery packages: `@tanrei/web-gallery/<id>` and `@tanrei/react-gallery/<id>` in place
  of `@tanrei/web/<id>` and `@tanrei/react/<id>`. An import from either package is read as an import of a Tanrei entry.
  The generator writes the presets' web stylesheets into `packages/web-gallery/src/generated/systems/` and their React
  Native values into `packages/react-native-gallery/src/generated/systems/`.

### Patch Changes

- 1b9a99b: SwiftUI and Compose: the FAB menu's tokens are now only in the systems that have the component, as on the web, React
  Native and Flutter. The FAB menu lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a
  product that includes it from there value it. The generated `tanrei` and `cupertino` systems used to carry a `fabMenu`
  valued from their own tokens, as though they had the component.
  
  What broke (no alias is kept): in SwiftUI, `TanreiSystem.fabMenu` is a `TanreiFabMenuTokens?` whose initializer label
  defaults to `nil`, and it is `nil` in `.tanrei` and `.cupertino`. In Compose, `TanreiSystem.fabMenu` is a nullable
  `TanreiFabMenuTokens?` defaulting to `null`, and null in `TanreiSystem.Tanrei` and `TanreiSystem.Cupertino`. Code that
  reads `fabMenu` from the system must unwrap it. A product built with `tanrei build` for `swiftui` or `compose` gets
  `fabMenu` only when its layer includes the component (`{ "name": "fab-menu", "from": "m3-like" }`).
- 890f817: React Native and Flutter: the FAB menu's tokens are now only in the systems that have the component. The FAB menu
  lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a product that includes it from
  there value it; the web stylesheets already worked this way. The generated `tanrei` and `cupertino` systems used to
  carry a `fabMenu` valued from their own tokens, as though they had the component.
  
  What broke (no alias is kept): in React Native, `TanreiComponents.fabMenu` is optional and absent from
  `tanrei` and `cupertino`. In Flutter, `TanreiSystem.fabMenu` is a nullable `TanreiFabMenuTokens?`, no longer a
  required constructor parameter, and null in `tanreiSystem` and `cupertinoSystem`. A product built with `tanrei build`
  for `react-native` or `flutter` gets `fabMenu` only when its layer includes the component
  (`{ "name": "fab-menu", "from": "m3-like" }`). The SwiftUI and Compose outputs are unchanged.
- 4f9ebb2: Tokens: a count is a whole number, and an opacity, a fraction or a share lies between 0 and 1, and the build now says
  so. `$extensions["dev.tanrei.range"]` takes, beside one lower bound (`minimum` or `exclusiveMinimum`), one upper bound
  (`maximum` or `exclusiveMaximum`) and `multipleOf`, with JSON Schema's meaning. `multipleOf` takes only 1 (a whole
  number): it is the one step a meaning fixes, and a fractional step cannot be held exactly in binary floating point.
  A declaration with two lower or two upper bounds, an unknown key, a bound that is not a finite number, another
  `multipleOf`, or bounds that leave no value (`minimum` above `maximum`) is refused.
  
  Newly failing, in every system (the default system, a preset, and a product's layer in `tanrei build`, the error naming
  the token, the value and the layer file or document that wrote it):
  
  - a fractional count: `comp.code-block.syntax.max-length`, the `tab-size` of the code block and the text input,
    `sys.scroll-edge.blur.layers` and `comp.scroll-area.blur.layers`, and the `max-lines` of the link card and the
    snackbar (`2.5` lines is refused);
  - a value below 0 or above 1 for the opacities, fractions and shares: the seven `sys.state.*` opacities,
    `sys.motion.appear.opacity`, `sys.shape.corner-smoothing`, the bottom sheet's `container.partial-fraction`, the
    busy pulse floor of the button and the button with menu, `comp.button.tone.container.opacity`, the callout's and the
    snackbar's icon opacity, the carousel's `container.min-scale`, the date-time picker's `time.unavailable-opacity`, the
    figure's `pattern.clear-extent`, the link's `site-icon.disabled-opacity`, the pulse floor of the loading and the
    progress indicators, the menu control's and the radio button's `ring.selected-width-share` and `fill.opacity`, the
    skeleton's `placeholder.last-line-inline-size` and `placeholder.dim-opacity`, the snackbar's
    `supporting-text.under-title.opacity`, `outline.opacity` and `action.tonal-layer.opacity`, and the Tab view's
    `transition.distance-fraction` and `transition.opacity` (`1.5` is refused).
  
  No shipped value changes.
- 686bdde: Tokens: a count or a limit is never below zero, and the build now says so. A `number` token whose meaning has a bound
  declares it in `$extensions["dev.tanrei.range"]` (`{ "minimum": 0 }`, or `{ "exclusiveMinimum": 0 }` where zero
  means nothing), and every system is refused a value outside it: the default system, a preset, and a product's layer in
  `tanrei build`. The error names the token, the value, and the layer file or document that wrote it (through an alias,
  the token at the end of it). Before, a negative value reached each platform, which read it its own way: the web drew a
  code block whose `syntax.max-length` was -5 as "no limit", where it used to mean "always plain".
  
  Bounded now: `comp.code-block.syntax.max-length`, the `tab-size` of the code block and the text input,
  `sys.scroll-edge.blur.layers` and `comp.scroll-area.blur.layers`, the `max-lines` of the link card and the snackbar,
  and the `measure` of prose, the empty state and the page header (all at least 0); `comp.marquee-text.speed` must be
  above 0, as its spec already treats a speed that is not positive as unset.
  
  Breaking for a product layer that set one of these below its bound: `tanrei build` now fails on it. No shipped value
  changes.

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
