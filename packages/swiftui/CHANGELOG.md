# @tanrei/swiftui

## 0.1.0-next.2

### Minor Changes

- c3e7abe: SwiftUI: the retired floating action button and extended floating action button are removed. The specs replaced
  both with the main action button, and their component tokens no longer exist, so the SwiftUI package named token
  types the token build no longer emits.
  
  What broke (no alias is kept): `TanreiFloatingActionButton` and `TanreiExtendedFloatingActionButton` are gone, with
  `TanreiFabSize`, `TanreiFabVariant`, `TanreiExtendedFabSize`, `TanreiExtendedFabVariant` and the `fab` and
  `extendedFab` members of `TanreiSystem`, and the `fab` and `extended-fab` entries of the gallery. The main action
  button is not implemented on SwiftUI yet. The FAB menu (`TanreiFabMenu`) stays: it has its own tokens and never used
  the removed components.

### Patch Changes

- 73730ac: Navigation drawer: a section heading's height now follows the control height. `comp.navigation-drawer.heading.height`
  was four times nine and four times seven size units (36 and 28), whatever the control height; it is now the size
  ladder's medium and small step (`sys.control.height.medium`, `.small`), with no minimum target under it, since nothing
  is pressed on a heading. In the default system nothing moves (36 and 28). A product that sets its control height to 32
  gets headings 32 high, as the items under them, where they stayed 36. The m3-like and cupertino presets, whose control
  height is 40, draw a medium heading 40 high and a small one 32 (they were 36 and 28): their baselines that show a
  section heading change for that reason alone.
- 1b9a99b: SwiftUI and Compose: the FAB menu's tokens are now only in the systems that have the component, as on the web, React
  Native and Flutter. The FAB menu lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a
  product that includes it from there value it. The generated `tanrei` and `cupertino` systems used to carry a `fabMenu`
  valued from their own tokens, as though they had the component.
  
  What broke (no alias is kept): in SwiftUI, `TanreiSystem.fabMenu` is a `TanreiFabMenuTokens?` whose initializer label
  defaults to `nil`, and it is `nil` in `.tanrei` and `.cupertino`. In Compose, `TanreiSystem.fabMenu` is a nullable
  `TanreiFabMenuTokens?` defaulting to `null`, and null in `TanreiSystem.Tanrei` and `TanreiSystem.Cupertino`. Code that
  reads `fabMenu` from the system must unwrap it. A product built with `tanrei build` for `swiftui` or `compose` gets
  `fabMenu` only when its layer includes the component (`{ "name": "fab-menu", "from": "m3-like" }`).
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

## 0.1.0-next.1

### Minor Changes

- bc3a954: The SwiftUI package carries this release's generated tokens: the root layer `core`, the control-height ladder and the
  minimum target, the motion roles, the renamed and removed tokens, and the removal of the `m3-expressive-like` preset.
  Its components follow the specs, but the platform's CI is paused until it catches up with the web, and a paused
  platform is not released: the status matrix says what it draws today.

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
