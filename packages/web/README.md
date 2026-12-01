# @tanrei/web

<!-- tanrei:status -->
<!-- Written by `pnpm generate` (packages/tools/src/readme.js) from the specs and tanrei.config.json: edit those, not this block. -->
> **Prerelease.** `0.1.0-next.1` is published under the npm dist-tag `next`: until `0.1.0`, install `@tanrei/web@next`. During the 0.x prereleases backward compatibility is not kept: any prerelease may break anything, with no deprecation period first, and its changeset says what broke.

**Components:** 16 alpha · 83 lagging (*alpha*: implemented and tested; the API may change · *lagging*: an implementation exists but has not caught up with the current spec). The [component status matrix](https://github.com/chnotchy/tanrei/blob/main/docs/status/STATUS.md) has each one, computed from the repository.

<!-- /tanrei:status -->

Tanrei on the web: the design tokens as CSS custom properties, and Web Components built with Lit that read nothing
else. No framework is required; [`@tanrei/react`](https://www.npmjs.com/package/@tanrei/react) wraps the same elements
for React.

**Documentation: <https://tanrei.chnotchy.com/getting-started/web/>** — and a page for every component, with its
props, states, keyboard and accessibility, in six languages.

## Install

```sh
npm install @tanrei/web
```

## Use

```js
import '@tanrei/web/tokens.css';   // the default system's tokens, once, as early as possible
import '@tanrei/web';              // the elements the default system ships; or one at a time: '@tanrei/web/components/button'
// on a preset, its entry instead: '@tanrei/web-showcase/<id>' (m3-like, cupertino);
// every element of the package: '@tanrei/web/all'
```

```html
<tanrei-button variant="filled">Deploy</tanrei-button>
<tanrei-button variant="outlined" size="small" disabled>Cancel</tanrei-button>
```

The tokens are in a cascade layer (`tanrei.tokens`), so your own styles always win. The `@tanrei/web/…` specifiers
are the package's `exports`, resolved by a bundler (Vite, webpack, esbuild). Without one, serve the package's `dist/`
and link the files by path; `tanrei.bundle.js` is one self-contained module, Lit included, that registers every
element:

```html
<link rel="stylesheet" href="/node_modules/@tanrei/web/dist/tokens.css" />
<script type="module" src="/node_modules/@tanrei/web/dist/tanrei.bundle.js"></script>
```

**Your product's words.** Tanrei ships no interface text of its own: the text of a requirement tag, the name of a close
button and the like are yours. Give them once, per language, or on each element.

```js
import { setWords } from '@tanrei/web';

setWords({ requiredText: 'Required', optionalText: 'Optional', closeLabel: 'Close' });
```

### ARIA on a component

A control whose role is carried by a native element inside it (`tanrei-button`, `tanrei-checkbox`,
`tanrei-text-input`, `tanrei-select` and the others whose spec says so) takes the `aria-*` attributes you put on it and
exposes them on that element. To keep the control one node for assistive technology, it **moves** each of them to the
`data-aria-*` attribute of the same name:

```html
<tanrei-button aria-current="page" aria-describedby="hint">Inbox</tanrei-button>
<!-- becomes -->
<tanrei-button data-aria-current="page" data-aria-describedby="hint">Inbox</tanrei-button>
```

- Select it by the moved name: `tanrei-button[data-aria-current="page"]`. `getAttribute('aria-current')` on it is
  `null`, and so is the `ariaCurrent` property; read `data-aria-current`.
- Removing the `aria-*` attribute you set (`removeAttribute`, `toggleAttribute`, or a React, Vue or Lit binding set to
  nothing) takes the moved value away, and so does setting its ARIA property to `null` (`el.ariaLabel = null`,
  `el.ariaDescribedByElements = null`, Lit's `.ariaLabel=${nothing}`); you may also remove `data-aria-*` yourself.
- An id reference (`aria-labelledby`, `aria-describedby`, `aria-controls`, `aria-details`, `aria-errormessage`) must
  name an element in the same tree as the control, or in a tree around it (the shadow root of a component that holds
  it), never inside another component's shadow root. It follows the element as it is added, removed or changed.
- `aria-errormessage` is read with the description while the control is invalid (`aria-invalid="true"`).
- `aria-hidden` stays on the control: it hides the whole control.
- What the control says itself — a toggle's `aria-pressed`, a checkbox's `aria-checked`, a destination's
  `aria-current`, `aria-disabled` — moves too and is not exposed; each spec names them. A debug build reports each one
  you set, once (`console.warn`, citing the spec's sentence of this rule). A composed field (`tanrei-text-field`,
  `tanrei-select-field` and the others) passes the rest on to its control, and a checkbox group or a radio group to
  the group of its field group, but its name is its `label`: `aria-label` and `aria-labelledby` on it are reported and
  not exposed. So it is for a field group, a chat composer and a file upload, on their group. An embedded text input
  takes its name, its description and its states as props alone.
- A navigation drawer exposes what you write on it on its navigation landmark, or on its dialog while it is a modal
  drawer that is shown; a tab view on the tab list of the row it draws. A tab view linked to tabs placed elsewhere
  draws no row, so what you write on it reaches nothing and is reported: write it on the linked `tanrei-tabs`.
- The surfaces expose it on their dialog, or their region while they are not modal: the dialog, the modal layer, the
  image preview, the side sheet, the bottom sheet, the date-time picker and the popover. The breadcrumbs, the
  pagination and the table of contents expose it on their navigation landmark, a tag group on its list, and a handle
  on its separator or its button (its `aria-disabled` and `aria-expanded` are its own). A calendar, a code block and a
  file picker expose it on their group, which each one becomes while it has a name: its `label`, or the one you give.
- Where a control's `label` is empty, the `aria-label` or the `aria-labelledby` you give it is its name, and a debug
  build does not report it as unnamed. Where its `label` is set (or the label of the Field that frames it), that label
  is its whole name: your `aria-label` and `aria-labelledby` are kept out, on the controls named by their content (a
  chip, a main action button) too.
- An item whose host has a role of its own keeps what it says there: a navigation destination is a list item, so its
  `aria-posinset` and `aria-setsize` stay on its host, and what you write moves to its link or its button. A tab's
  host is the tab itself, so nothing written on a `tanrei-tab` is moved.
- Playwright sees the name and the description: `getByRole({ name })`, `getByLabel()`, `ariaSnapshot()` and
  `toHaveAccessibleDescription()`. Its own computation does not follow the element references a shadow root needs, so
  the control also gives its native element the name's text and keeps a hidden copy of the description's text in its
  shadow root. `toHaveAccessibleErrorMessage()` reads nothing: the error message is part of the description.

## Systems, themes and contrast

The default system is `tanrei`. Two presets ship beside it, in
[`@tanrei/web-showcase`](https://www.npmjs.com/package/@tanrei/web-showcase) — `m3-like` and `cupertino` — and a
product's own design system, built from one layer file with [`@tanrei/cli`](https://www.npmjs.com/package/@tanrei/cli)
(`tanrei build`), works the same way: one more stylesheet, scoped to `[data-tanrei-system="<id>"]`. Put the attribute
on `<html>` or on any subtree; several systems can live on one page.

```js
import '@tanrei/web-showcase/systems/m3-like.css';
import '@tanrei/web-showcase/m3-like'; // the components m3-like ships, in place of `@tanrei/web`
```

```html
<section data-tanrei-system="m3-like">…</section>
```

What each shipped system ships is listed in its components manifest — `@tanrei/web/systems/tanrei.components.json` for
the default, `@tanrei/web-showcase/systems/<id>.components.json` for a preset: its
components, each with its element or class and the module that registers it, and those it does not have, with what to
use instead.

`data-tanrei-theme="light|dark"` and `data-tanrei-contrast="medium|high"` choose the scheme the same way, on the root
or on a subtree. Every color pair of every scheme is checked for contrast when the tokens are built.

A program that needs values and not custom properties — a canvas, a chart, a native app, a language model — reads them
resolved, one file per scheme, from `tanrei build`'s `tokens` output (`<id>.<scheme>.json`). Every token is there by its
id, with no alias and no expression: a color is `#rrggbb` (`#rrggbbaa` when it is not opaque), a dimension or a duration
one string with its unit. The shipped systems' values, with their types, are the resolved DTCG files in the
repository's `design/tokens/`. This package does not carry them: every install would.

The browser paints its own interface (the address bar, a window's title bar) in the page's theme color.
`themeColorMeta()` from `@tanrei/web/theme-script` writes a `<meta name="theme-color">` per scheme from a system's
theme colors, `@tanrei/web/systems/tanrei.theme-color.json` (`@tanrei/web-showcase/systems/<id>.theme-color.json` for a
preset: the surface of each scheme). Put the tags in `<head>` before
`themeScript()`, and they follow a theme a person chose as well:

```js
import { themeColorMeta, themeScript } from '@tanrei/web/theme-script';
import colors from '@tanrei/web/systems/tanrei.theme-color.json' with { type: 'json' };

const head = `${themeColorMeta(colors)}<script>${themeScript()}</script>`;
```

Motion is reduced where the person's system asks for it (`prefers-reduced-motion: reduce`). An app that has a "reduce
motion" setting of its own reduces it the same way with one attribute on the root element:

```html
<html data-tanrei-motion="reduce">
```

Every component then moves as it does under the media query: no movement, scaling or blur, a short cross-fade in their
place, and sizes that change at once. The attribute can only reduce motion — nothing turns it back on where the person
asked for less — and it is read as it changes. It needs style container queries (Chrome and Edge
111, Safari 18, current Firefox); an older browser inside the floor below follows the media query alone, and the
attribute only for motion played from script.

## Stylesheets for your own markup

Some components are your own HTML with a class or a light-DOM element around it, so they are drawn before any script
runs. Import the stylesheet of each one you use (or link `dist/<name>.css`):

| Stylesheet | Draws |
|---|---|
| `icons.css` | `.tanrei-icon`, an icon from the system's icon font, named by its text or by `data-icon` |
| `text.css` | `.tanrei-text-<role>`, the sixteen text styles |
| `prose.css` | `.tanrei-prose`, long-form text (rendered Markdown, a CMS's content) |
| `link.css` | `.tanrei-link`, a text link on your own `<a>` |
| `shape.css` | corner smoothing on your own boxes |
| `code.css` | `.tanrei-code`, `<tanrei-code-block>` and `<tanrei-copy-button>` |
| `steps.css`, `timeline.css`, `previous-next-links.css` | your own ordered lists and `nav` |
| `table.css`, `description-list.css`, `figure.css`, `accordion.css`, `tree-view.css`, `table-of-contents.css` | the element around your own `<table>`, `<dl>`, `<figure>`, `<details>` and lists |
| `app-shell.css`, `page-header.css`, `breadcrumbs.css`, `link-card.css` | a page's frame, its header, its trail and its cards |
| `app-bar.css`, `avatar.css`, `callout.css`, `empty-state.css`, `skeleton.css`, `menu.css`, `menubar.css` | those components, before their elements are defined |

`tanrei.css` is every stylesheet of the package in one file — the default system's tokens, these, and `base.css` (the
page on the surface, its text on-surface in the body face, no margin on `<body>`); a preset's stylesheet is not
in it, and neither is the cloak.

## Your own focus ring

Every Tanrei element draws its own keyboard focus indicator, from the system's focus tokens
(`--tanrei-sys-focus-offset`, `-inner-width`, `-outer-width`, `--tanrei-sys-color-focus-ring`, `-ring-inner`): change
those to change it. A rule of your page for every focused element — `:focus-visible { outline: … }`, a reset's — can
stay. An element whose host takes focus itself (a tab, a tab panel, a list item, a menubar's menu) draws its ring on a
box inside it and says `outline: none !important` on its host: a page's own rules win over a shadow root's, except
over an important one, so your outline is not drawn around it as well.

The stylesheets for your own markup (`table.css`, `link.css`, `prose.css`, `code.css` and the others above) are in
`@layer tanrei.components`, and a rule outside any layer wins over every layered one: unlayered, your focus rule
replaces their rings with yours. Put it in a layer of your own named before Tanrei's, in the first stylesheet the page
loads, and theirs are drawn as they are:

```css
@layer base, tanrei;

@layer base {
  :focus-visible {
    outline: var(--tanrei-sys-focus-outer-width) solid var(--tanrei-sys-color-focus-ring);
    outline-offset: var(--tanrei-sys-focus-offset);
  }
}
```

## Before the elements are defined

Until its script has run, an element is unknown to the browser: the page shows what is written between its tags,
unstyled, and moves when the element is defined. `cloak.css` hides every Tanrei element until it is defined, holds
each element whose height its tokens give at that height — a control (a button, a text input, a checkbox, tabs…), a
field with its label and its help (a text field, a select field…), a group of fields or of choices, a list row, a
stepper, a snackbar, a calendar and others — and takes an element whose surface is in the top layer (a dialog, a popover) out of
the page:

```js
import '@tanrei/web/cloak.css';
```

Opt in: it is in no other stylesheet, `tanrei.css` included, because an element stays hidden for as long as it is not
defined — on a page whose script never arrives, its content is never shown. A control's width is held: its words —
from an attribute (a tag's `label`, a chip's, a checkbox's, a radio button's, a switch's, a main action button's, a button with
menu's, a segment's) or written between its tags (a button's label) — in the label's text style, with the glyph's box
in place of a glyph's name, between its paddings; a button group, a segmented button, a tag group and a text input's
entries lay their items out as they will, and a button defined before its connected group keeps the room the group will
give it. Whichever of a button and its button group or toolbar is defined first, the button is drawn, and held, at the
size the group or the toolbar sets: a button reads the size of a group or a toolbar that is not defined yet from its
`size` attribute. Write a button's glyph before its label (`<span slot="icon">arrow_forward</span>Next`), also where it is drawn
after it (`icon-position="trailing"`): the cloak gives the first thing written in a button the glyph's box. Two widths
are not held: a button named by `label` that has words beside its glyph is held as an icon-only one, and a labelled
copy button is as wide as the texts it is given as attributes (`label`, `copied-label`,
`failed-label`), not the words of the page's language it falls back to. A text is held at one line — but the label a checkbox, a radio button or a
switch draws, which wraps where it will: a label or a help that wraps moves what is below it by the lines it adds. The
stylesheet's comment lists what it does not hold.

A keyboard shortcut in a line of text is not held by the cloak: its width is its keys, and the keys are the reader's
(⇧⌘K on Apple's platforms, Ctrl+Shift+K elsewhere). A page written on a server writes the keys the element will draw
between its tags, and `keyboard-shortcut.css` draws them until it is defined, in the reader's convention:

```js
import { keyboardPlatformScript, keyboardShortcutContent } from '@tanrei/web/keyboard-convention';
import '@tanrei/web/keyboard-shortcut.css';

const head = `<script>${keyboardPlatformScript()}</script>`; // the platform's convention on <html>, by the element's own test
const shortcut = `<tanrei-keyboard-shortcut keys="mod+k" label="Command K">${keyboardShortcutContent('mod+k', { label: 'Command K' })}</tanrei-keyboard-shortcut>`;
```

The content holds the keys in both conventions and the text read in their place; the stylesheet shows the shortcut's
own `convention`, else an ancestor's `data-tanrei-keyboard-convention`, else the platform's, as the element does.

## Browser support

Chrome and Edge 125, Firefox 126, Safari 17.5 (macOS and iOS), and later. Each is the newest of the features Tanrei
cannot draw without, none of which has a fallback:

| Feature | Chrome, Edge | Firefox | Safari |
|---|---|---|---|
| `light-dark()`: every color | 123 | 120 | **17.5** |
| CSS `round()`: sizes and type sizes | **125** | 118 | 15.4 |
| Custom states, `:state()`: the components' styles | **125** | **126** | 17.4 |
| The Popover API: menus, tooltips, snackbars | 114 | 125 | 17 |
| Cascade layers: every stylesheet | 99 | 97 | 15.4 |
| ES2022 syntax (class static blocks, its newest) | 94 | 93 | 16.4 |

The JavaScript is ES2022: the package's build parses every file of `dist/` again as ES2022 and fails on anything
later. Compiling it for an older target does not lower the floor, since the CSS stays what it is. Newer features are
used only where a browser without them still works (an opening animation by `@starting-style`, `corner-shape`).

Telling a visitor their browser is too old is your entry point's job: test the features, and only then load the app,
and Tanrei with it, by `import()`; a static `import` would load it before the test runs.

```html
<p id="unsupported" hidden>This site needs Chrome or Edge 125, Firefox 126 or Safari 17.5, or a later version.</p>
<script type="module">
  const supported =
    CSS.supports('color', 'light-dark(red, red)') &&
    CSS.supports('width', 'round(1px, 1px)') &&
    CSS.supports('selector(:state(open))');
  if (supported) import('./app.js'); // your app, which imports @tanrei/web
  else document.getElementById('unsupported').hidden = false;
</script>
```

## Fonts

Tanrei references fonts by name and bundles none. Make the families your system names available, with `@font-face`
or a font service, under exactly those names; `tanrei build` lists them. For the default system: `Inter`,
`Noto Sans JP`, `Noto Sans`, `Roboto Mono`, and `Material Symbols Rounded` for icons (use `font-display: block` for
the icon font, so that an icon does not flash as its name). The whole icon font is several megabytes: load only the
glyphs your product draws, starting from the names `tanrei build` prints, as the
[Web guide's Icons section](https://tanrei.chnotchy.com/getting-started/web/#icons) describes.

`font-display: block` hides an icon's name only for the browser's block period, about 3 seconds; on a slower line the
name is then drawn in a text face. To keep it hidden until the font can draw, set `--tanrei-icon-visibility: hidden` on
the root while the icon font loads, and take it off once it can draw: every glyph the stylesheets draw in the light DOM
(`.tanrei-icon`, a slotted one too, and the glyphs `link.css`, `prose.css` and the others generate) is not painted while
it is set, and keeps its box, so nothing moves when it is taken off. The components' own marks need nothing: each
draws nothing until the icon set can draw it. Set the switch from a script, so that a page whose script does not run
is never left with it on, and say so when the font fails to load rather than leaving the icons hidden without a word:

```html
<script>
  // In the head, after the stylesheet that registers the icon face (whose faces `load` reads), before the body.
  const root = document.documentElement;
  root.style.setProperty('--tanrei-icon-visibility', 'hidden');
  document.fonts.load('24px "Material Symbols Rounded"', 'home').then(
    (faces) => faces.length ? root.style.removeProperty('--tanrei-icon-visibility') : console.warn('The icon font is not registered: icons stay hidden.'),
    () => console.warn('The icon font failed to load: icons stay hidden.'),
  );
</script>
```

## Editors and tools

The package ships its [custom elements manifest](https://custom-elements-manifest.open-wc.org/)
(`custom-elements.json`, the `customElements` field of `package.json`): editors and tools read every element's
attributes, properties, events, slots and CSS parts from it.

## How it is built

The record of how each element is built and why — every element's behaviour in detail, the web's limits, the
builder's guides for a new component, the tests — is
[`IMPLEMENTATION.md`](https://github.com/chnotchy/tanrei/blob/main/packages/web/IMPLEMENTATION.md) in the repository.
It is not part of the package.

## License

Apache-2.0. The package carries its `LICENSE` and `NOTICE`.
