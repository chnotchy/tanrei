# @tanrei/studio

## 0.1.0-next.1

### Minor Changes

- bc3a954: Theme Studio (not published on its own; `tanrei studio` serves it) is a full-page tool with a rail and an editing
  panel, five preview screens, Inspect, undo and redo, a start point, file import, Export and Share. Breaking for a host
  of `mountStudio`: it takes the whole page and draws its own bar (`bar: { start, end }`); `setLevel` is replaced by
  `show({ section })` and `getState()` returns `section` instead of `level`; the host loads the stylesheets the Studio
  uses; the paste import is removed (use Import a file or `importLayer`); and the dictionaries gain `screens` and lose
  the old sample's words.

### Patch Changes

- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
- Updated dependencies [bc3a954]
  - @tanrei/token-engine@0.1.0-next.1
  - @tanrei/tokens-build@0.1.0-next.1
  - @tanrei/web@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [f181fc2]
  - @tanrei/web@0.1.0-next.0
  - @tanrei/token-engine@0.1.0-next.0
  - @tanrei/tokens-build@0.1.0-next.0
