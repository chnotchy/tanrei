// The rules the package ships, read from the build (`dist/`) for the node checks that read selectors: every rule an
// element's shadow root adopts, and every light-DOM stylesheet.
//
// The source alone does not say them all. A component writes a rule in a `css` template, but also in a plain string it
// hands to `unsafeCSS()` (the one-time-code input's hover, `:where(.input:hover ~ .row) :is(.cell, .mark)`, is written
// so), in an interpolation (`${selector}:hover`), or in a primitive the template composes (`stateRules()`,
// `focusRing()`): a reader of the `css` templates' static text (scripts/css-literals.js) sees none of those whole. So
// this reads what an element ends with. Lit's Node build (the `node` export condition, the one lit's server rendering
// runs on) puts a registry of custom elements on `globalThis`, and every module of the package can be imported in Node
// with it; each element's `elementStyles` is then the list of `CSSResult`s its shadow root adopts, each with its whole
// text, interpolations written in, as the build wrote it. No browser is needed. Run after the build: the node checks
// read `dist/` already (`pnpm --filter @tanrei/web test:node`).
//
// What a script writes into a sheet of its own at run time (an open axis's sheet for a product's own value,
// src/primitives/axes.ts; the code block's light sheet; the glyph and style-query probes) is not an element's style and
// is not read here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ALL } from '../scripts/stylesheets.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(pkg, 'dist');

/** The folders of `dist/` whose modules export the elements and the styles they compose. */
const MODULES = ['components', 'primitives', 'styles'];

/** `dist/<folder>/<…>.js` as the source module it was built from: `components/<name>/<name>.styles.ts`. */
const sourceOf = (file) => path.relative(dist, file).split(path.sep).join('/').replace(/\.js$/, '.ts');

/** Whether `value` is a Lit `CSSResult`. */
const isResult = (value) => value !== null && typeof value === 'object' && typeof value.cssText === 'string';

/**
 * Every element the package defines, with the shadow-root rules it ships: `{ tag, module, styles }`, `styles` its
 * `elementStyles` (the `CSSResult`s its shadow root adopts, in order). Also each module that exports a `CSSResult` or
 * an element, by the value: a sheet is named by the module that writes it. Read once a process: a module runs once.
 */
let read;
function definitions() {
  read ??= readDefinitions();
  return read;
}

async function readDefinitions() {
  if (!fs.existsSync(path.join(dist, 'all.js'))) throw new Error(`${path.relative(pkg, dist)}/all.js is missing: build the package first`);
  // Lit's Node build puts its registry on globalThis when it is first imported; every define is recorded from then on.
  await import('lit');
  const defined = [];
  const define = customElements.define.bind(customElements);
  customElements.define = (tag, element, options) => {
    defined.push({ tag, element });
    return define(tag, element, options);
  };
  const owners = new Map();
  const files = MODULES.flatMap((folder) =>
    fs
      .readdirSync(path.join(dist, folder), { recursive: true })
      .filter((name) => name.endsWith('.js'))
      .map((name) => path.join(dist, folder, name)),
  ).sort();
  for (const file of files) {
    const exported = await import(pathToFileURL(file).href);
    for (const value of Object.values(exported)) {
      for (const each of Array.isArray(value) ? value : [value]) {
        // A module that writes the value names it, not an index that passes it on.
        if ((isResult(each) || typeof each === 'function') && (!owners.has(each) || owners.get(each).endsWith('/index.ts'))) owners.set(each, sourceOf(file));
      }
    }
  }
  await import(pathToFileURL(path.join(dist, 'all.js')).href);
  const elements = defined.map(({ tag, element }) => {
    // Reading `observedAttributes` finalizes the class, which writes its `elementStyles`.
    void element.observedAttributes;
    return { tag, module: owners.get(element) ?? null, styles: element.elementStyles.filter(isResult) };
  });
  return { elements, owners };
}

/**
 * The rules each element's shadow root adopts, one entry per sheet (a sheet several elements share is read once):
 * `{ name, css, elements }` — `name` the source module that writes it (`components/<name>/<name>.styles.ts`), or, for
 * a sheet no module exports, the module of the first element that adopts it; `css` its whole text as built;
 * `elements` the tags that adopt it.
 */
export async function shadowSheets() {
  const { elements, owners } = await definitions();
  const sheets = new Map();
  for (const { tag, module, styles } of elements) {
    for (const result of styles) {
      if (!sheets.has(result)) sheets.set(result, { name: owners.get(result) ?? module ?? tag, css: result.cssText, elements: [] });
      sheets.get(result).elements.push(tag);
    }
  }
  return [...sheets.values()];
}

/** The tags of every element the package defines. */
export async function definedTags() {
  return (await definitions()).elements.map(({ tag }) => tag);
}

/** The light-DOM stylesheets as built: every `.css` of `dist/` but the one that holds them all. `{ name, css }`. */
export function lightSheets() {
  return fs
    .readdirSync(dist)
    .filter((name) => name.endsWith('.css') && `./${name}` !== ALL)
    .sort()
    .map((name) => ({ name, css: fs.readFileSync(path.join(dist, name), 'utf8') }));
}

/** Every rule the package ships: the shadow roots' sheets, then the light-DOM stylesheets. `{ name, css }`. */
export async function shippedSheets() {
  return [...(await shadowSheets()), ...lightSheets()];
}
