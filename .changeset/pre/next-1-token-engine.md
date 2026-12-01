---
'@tanrei/token-engine': minor
---

The engine resolves the new root layer `core`, the motion roles and the control-height ladder, and its rule language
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
