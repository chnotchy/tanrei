# @tanrei/mcp

## 0.1.0-next.2

### Minor Changes

- c1e8f91: The components manifests, `tanrei audit` and the MCP server's `list_components`, `get_component` and `check_usage`
  name a preset's entries in the gallery packages: `@tanrei/web-gallery/<id>` and `@tanrei/react-gallery/<id>` in place
  of `@tanrei/web/<id>` and `@tanrei/react/<id>`. An import from either package is read as an import of a Tanrei entry.
  The generator writes the presets' web stylesheets into `packages/web-gallery/src/generated/systems/` and their React
  Native values into `packages/react-native-gallery/src/generated/systems/`.

### Patch Changes

- 2b36327: The MCP server's transitive `cross-spawn` (through `@modelcontextprotocol/sdk`) is raised from 7.0.6 to 7.1.2, past the
  Windows advisory GHSA-ghv9-86vm-4v8m: 7.0.x let arguments inject commands when it spawned a batch file on Windows.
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

- bc3a954: Four tools for components, answers that follow the `core` layer and the new size tokens, and a dependency update for a
  security advisory.
  
  ### Breaking
  
  - `list_systems`: `root` is `core`, and a new field `default` is `tanrei`. Preset chains read `core → m3-like → …` in
    `list_systems`, `resolve` and `validate_layer`.
  - `validate_layer` and `resolve` take a layer's `components` (`omit`, `include`, `variants`), not `unavailable`.
  - `validate_layer` returns `valid: false` where the build refuses a layer (a pointer or touch target below the minimum
    target, a declaration again of what the core has); `validate_layer` and `propose_extension` return no `notices`, and
    token answers no `deprecated` field.
  - Removed the preset `m3-expressive-like`. The fidelity `reference` of a system is a list.
  - The specs under `dist/vocabulary/specs/` are trimmed to what the server reads, and its `component.schema.json`
    no longer validates a spec: read specs from the repository.
  
  ### Tools
  
  - `list_components` (with `layerFile`, and what to use instead of an omitted component), `get_component` (props,
    events, slots, rules, accessibility and an example), `find_component` and `check_usage` (the check `tanrei audit`
    runs), with the resource `tanrei://components/<id>`. The server's instructions tell an agent to call
    `list_components` first.
  - Returned specs carry the web parts and the anatomy fixture; the system summary reports cupertino's fidelity to
    Apple's Human Interface Guidelines.
  - `validate_layer` accepts the rule terms `add`, `sub`, `pad` and the new form of `mul`, and a layer's `include`.
  
  ### Security
  
  - `@modelcontextprotocol/sdk` is `^1.32.1`, outside the versions affected by GHSA-6qxp-vccf-f47h.
  
  ### Package
  
  - About 0.9 MB smaller unpacked. `server.json` describes the server for the MCP registry.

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
