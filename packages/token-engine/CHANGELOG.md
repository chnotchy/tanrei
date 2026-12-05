# @tanrei/token-engine

## 0.1.0-next.2

### Minor Changes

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

- bc3a954: The engine resolves the new root layer `core`, the motion roles and the control-height ladder, and its rule language
  grows.
  
  ### Breaking
  
  - The layer schema refuses `unavailable`: write `components` (`omit`, `include`, `variants`). A merged chain starts at
    `core`, and the presets extend `core`.
  - Removed the preset `m3-expressive-like`.
  - Removed the tokens kept for compatibility and the `$deprecated` path; a layer that declares again under `vocabulary`
    what the core has is an error.
  
  ### API
  
  - New rule functions `add`, `sub` (for concentric corners), `pad` (the padding of a box whose height moves) and
    `pick`; `mul` gains `round` and `min`. New exports `roundToStep` and `unscaledLookup`.
  - The amount of a `mix` or `alpha` rule may be a context map naming tokens.
  - The merged system records `paletteLayers`, and the palette engine exposes `roleOperation`.
  - New vocabulary: `tanrei.dial.control.height`, `sys.control.height.*`, `sys.target.minimum`, `sys.motion.role.*`,
    `sys.motion.easing.*`, `sys.motion.appear.*` and `sys.behavior.appearance`.
  
  ### Fixes
  
  - A palette a layer names after a color intent (`primary`) reaches that intent's roles; it was generated and never
    read.
  - A `contrast-pick` whose candidates are palette tones resolves, and its per-state colors follow it.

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
