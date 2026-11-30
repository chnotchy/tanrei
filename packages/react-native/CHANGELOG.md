# @tanrei/react-native

## 0.1.0-next.1

### Minor Changes

- bc3a954: The React Native package carries this release's generated tokens: the root layer `core`, the control-height ladder and the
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
