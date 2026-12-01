# @tanrei/web-showcase

<!-- tanrei:status -->
<!-- Written by `pnpm generate` (packages/tools/src/readme.js) from the specs and tanrei.config.json: edit those, not this block. -->
> **Prerelease.** `0.1.0-next.1` is published under the npm dist-tag `next`: until `0.1.0`, install `@tanrei/web-showcase@next`. During the 0.x prereleases backward compatibility is not kept: any prerelease may break anything, with no deprecation period first, and its changeset says what broke.

<!-- /tanrei:status -->

The presets that ship beside Tanrei's default system, on the web: `m3-like` and `cupertino`. Each is a design system
layer over the same components — its stylesheet, the entry that registers the components it has, its components
manifest and its theme colors. The components themselves are [`@tanrei/web`](https://www.npmjs.com/package/@tanrei/web)'s,
which this package depends on at its own version, so one install brings the two.

```sh
npm install @tanrei/web-showcase
```

```js
import '@tanrei/web/tokens.css';
import '@tanrei/web-showcase/systems/m3-like.css';
import '@tanrei/web-showcase/m3-like'; // registers what m3-like has, in place of `@tanrei/web`
```

```html
<html data-tanrei-system="m3-like">
```

| Export | What |
|---|---|
| `@tanrei/web-showcase/<id>` | Registers the components system `<id>` has: those of `@tanrei/web`, and the system's own |
| `@tanrei/web-showcase/systems/<id>.css` | The system's tokens, scoped to `[data-tanrei-system="<id>"]` |
| `@tanrei/web-showcase/systems/<id>.components.json` | What the system ships, each component with the module that registers it, and what it leaves out |
| `@tanrei/web-showcase/systems/<id>.theme-color.json` | The surface of each scheme, for `themeColorMeta()` from `@tanrei/web/theme-script` |
| `@tanrei/web-showcase/custom-elements/<id>.json` | The custom elements manifest of the components the system has |

The presets are independent approximations, named for what they resemble; see `NOTICE`. A product on the default
system needs only `@tanrei/web`.

Documentation: https://tanrei.chnotchy.com/getting-started/presets/
