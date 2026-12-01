---
"@tanrei/web": minor
"@tanrei/web-showcase": minor
---

The presets other than the default system move out of `@tanrei/web` into a package of their own,
`@tanrei/web-showcase`, which depends on `@tanrei/web` at the same version and is versioned with it. A product on the
default system no longer installs the presets' stylesheets (about 3.3 MB of CSS); a product on a preset installs one
package and imports one entry.

What broke (no alias is kept):

- `import '@tanrei/web/m3-like'` and `import '@tanrei/web/cupertino'` → `import '@tanrei/web-showcase/m3-like'` and
  `import '@tanrei/web-showcase/cupertino'`.
- `@tanrei/web/systems/<id>.css` (`m3-like`, `cupertino`, and the root `core`) → `@tanrei/web-showcase/systems/<id>.css`,
  with any `systems/<id>.<sheet>.css` written for a system that moves a width.
- `@tanrei/web/systems/<id>.components.json`, `@tanrei/web/systems/<id>.theme-color.json` and
  `@tanrei/web/custom-elements/<id>.json` of a preset → the same paths under `@tanrei/web-showcase`. The default
  system's (`systems/tanrei.components.json`, `systems/tanrei.theme-color.json`, `custom-elements/tanrei.json`) stay
  in `@tanrei/web`.
- The components manifests name the new entries: a preset's components are imported from
  `@tanrei/web-showcase/<id>` (`web.import`). Their own modules (`@tanrei/web/components/<name>`) and
  `@tanrei/web/all` stay in `@tanrei/web`.

`@tanrei/web-showcase` is new: the presets' stylesheets, entries, components manifests, theme colors and elements'
manifests.
