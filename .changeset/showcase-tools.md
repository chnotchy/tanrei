---
"@tanrei/tokens-build": minor
"@tanrei/cli": minor
"@tanrei/mcp": minor
---

The components manifests, `tanrei audit` and the MCP server's `list_components`, `get_component` and `check_usage`
name a preset's entries in the showcase packages: `@tanrei/web-showcase/<id>` and `@tanrei/react-showcase/<id>` in place
of `@tanrei/web/<id>` and `@tanrei/react/<id>`. An import from either package is read as an import of a Tanrei entry.
The generator writes the presets' web stylesheets into `packages/web-showcase/src/generated/systems/` and their React
Native values into `packages/react-native-showcase/src/generated/systems/`.
