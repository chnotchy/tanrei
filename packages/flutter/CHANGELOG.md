# Changelog

All Tanrei packages version in lockstep; release notes are produced from changesets at the
repository root. This file is filled in at release time.

## 0.1.0-next.2

### Minor Changes

- 7f0d406: Flutter: the retired floating action button and extended floating action button are removed. The specs replaced
  both with the main action button, and their component tokens no longer exist, so the Flutter package named token
  types the token build no longer emits and did not compile.
  
  What broke (no alias is kept): `TanreiFloatingActionButton` and `TanreiExtendedFloatingActionButton` are gone, with
  their gallery entries, tests and baselines. The main action button is not implemented on Flutter yet. The FAB menu
  (`TanreiFabMenu`) stays: it has its own tokens and never used the removed components.

### Patch Changes

- 73730ac: Navigation drawer: a section heading's height now follows the control height. `comp.navigation-drawer.heading.height`
  was four times nine and four times seven size units (36 and 28), whatever the control height; it is now the size
  ladder's medium and small step (`sys.control.height.medium`, `.small`), with no minimum target under it, since nothing
  is pressed on a heading. In the default system nothing moves (36 and 28). A product that sets its control height to 32
  gets headings 32 high, as the items under them, where they stayed 36. The m3-like and cupertino presets, whose control
  height is 40, draw a medium heading 40 high and a small one 32 (they were 36 and 28): their baselines that show a
  section heading change for that reason alone.
- 890f817: React Native and Flutter: the FAB menu's tokens are now only in the systems that have the component. The FAB menu
  lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a product that includes it from
  there value it; the web stylesheets already worked this way. The generated `tanrei` and `cupertino` systems used to
  carry a `fabMenu` valued from their own tokens, as though they had the component.
  
  What broke (no alias is kept): in React Native, `TanreiComponents.fabMenu` is optional and absent from
  `tanrei` and `cupertino`. In Flutter, `TanreiSystem.fabMenu` is a nullable `TanreiFabMenuTokens?`, no longer a
  required constructor parameter, and null in `tanreiSystem` and `cupertinoSystem`. A product built with `tanrei build`
  for `react-native` or `flutter` gets `fabMenu` only when its layer includes the component
  (`{ "name": "fab-menu", "from": "m3-like" }`). The SwiftUI and Compose outputs are unchanged.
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

- bc3a954: The Flutter package carries this release's generated tokens: the root layer `core`, the control-height ladder and the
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

## 0.0.0

- Unreleased. Theme layer, interaction primitives and `TanreiButton`.
- **Breaking: tokens are read from a design system instance.** The static token classes
  (`TanreiSpace.space100`, `TanreiButtonTokens.containerHeightMedium`, `TanreiColors.light`, ...)
  are gone. `TanreiThemeData.system` carries a `TanreiSystem` (default: the generated
  `tanreiSystem`); read `TanreiTheme.of(context).system.space.space100`,
  `tanreiSystem.schemes.light`, and so on. A product or preset supplies its own generated
  `const TanreiSystem`. All constructor parameters are required; every part has `copyWith`.
- **Colors are paints.** Component color tokens are `TanreiPaint` (`role`, `mix`, `alpha`, `none`,
  `literal`), evaluated against the current scheme with `theme.paint(...)` / `paint.resolve(colors)`
  (premultiplied, identical to CSS `color-mix(in srgb)`). `TanreiColorRole` is now an open
  `extension type` over the role name instead of an enum; `TanreiColors.extra` holds roles a
  system declares beyond the vocabulary.
- **`TanreiButton` draws each state from that state's tokens** (container, label, outline,
  elevation, opacity, shape), easing between states with the component's motion tokens; pressed
  applies immediately. `TanreiStateLayer` is removed; the pure precedence function is
  `tanreiInteractionStateOf`. The default system renders exactly as before (golden baselines are
  unchanged).
- Button padding is directional: `padding-inline-start` / `-end` / `-start-with-icon` (RTL-aware)
  and `padding-block` per size. Heights stay minimums.
- Focus indicator: signed `offset`, optional inner stroke (`inner-width`, role `focus-ring-inner`),
  outer stroke (`outer-width`, role `focus-ring`). `focusRingGap` / `focusRingWidth` are removed.
- `TanreiTapTarget.minSize` is nullable and defaults to the system's touch target token.
