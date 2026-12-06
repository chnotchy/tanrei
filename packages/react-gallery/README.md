# @tanrei/react-gallery

<!-- tanrei:status -->
<!-- Written by `pnpm generate` (packages/tools/src/readme.js) from the specs and tanrei.config.json: edit those, not this block. -->
> **Prerelease.** `0.1.0-next.2` is published under the npm dist-tag `next`: until `0.1.0`, install `@tanrei/react-gallery@next`. During the 0.x prereleases backward compatibility is not kept: any prerelease may break anything, with no deprecation period first, and its changeset says what broke.

<!-- /tanrei:status -->

The React entries of the presets that ship beside Tanrei's default system: `m3-like` and `cupertino`. Each entry
exports the wrappers of the components that system has, typed for it — a variant value it leaves out is not a value of
the prop there — and nothing it leaves out. The wrappers are [`@tanrei/react`](https://www.npmjs.com/package/@tanrei/react)'s,
which this package depends on at its own version, so one install brings the two. The preset's stylesheet is
[`@tanrei/web-gallery`](https://www.npmjs.com/package/@tanrei/web-gallery)'s.

```sh
npm install @tanrei/react-gallery @tanrei/web-gallery
```

```tsx
import '@tanrei/web/tokens.css';
import '@tanrei/web-gallery/systems/m3-like.css';
import { FabMenu, FabMenuItem, TextField } from '@tanrei/react-gallery/m3-like';
```

| Entry | What |
|---|---|
| `@tanrei/react-gallery/m3-like`, `@tanrei/react-gallery/cupertino` | The components of that preset, with its variants |

Every entry also exports `setWords`, `missingWords` and the `TanreiEvent` type. A product on the default system needs
only `@tanrei/react`.

Documentation: https://tanrei.chnotchy.com/getting-started/react/
