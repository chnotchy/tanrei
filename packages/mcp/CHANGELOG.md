# @tanrei/mcp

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
