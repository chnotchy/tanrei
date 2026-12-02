// Every element of this package draws its first frames at rest (MOT-3, docs/architecture/motion.md): it settles from
// each time it is connected until two frames after its first update (and again from the first frame it is drawn in,
// where it was connected undrawn), and nothing in it starts a transition meanwhile.
// That is written once, in the two base classes of src/primitives/element.ts, so an element has it by extending one of
// them — and a class that extends Lit's own does not. An element that draws in the light DOM has its rules in the
// document's stylesheet, so the build writes the settling rule into that stylesheet (`settleRule()`, scripts/build.js):
// into the page's copy (`dist/<name>.css`, and a system's own copy of it) and into the element's.
//
// What settling does in the browsers is held by `src/primitives/motion.test.ts` and, over every fixture of every spec,
// by `src/first-frame-all.test.ts`.
//
// That no element extends Lit's own classes is the lint rule `tanrei/element-base` (lint/element-base.js), run over
// src/ by `pnpm --filter @tanrei/web lint`: read from the syntax, it sees a Lit class imported under another name or
// handed to a mixin. Held here: the package passes it, and it refuses each way and passes the base classes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileOf, fixture, lintPackage } from './oxlint.js';
import { fileURLToPath } from 'node:url';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(pkg, 'src');

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : files(file);
    return /\.ts$/.test(entry.name) && !/\.(test|d)\.ts$/.test(entry.name) ? [file] : [];
  });

test('no element extends LitElement or ReactiveElement itself: each extends TanreiElement or TanreiLightElement', () => {
  const { diagnostics } = lintPackage();
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(element-base)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('the rule refuses a Lit class extended by any name, through a mixin or a namespace, and passes the base classes', () => {
  const { root, run } = fixture('element-base', {
    'a/a.ts': `import { LitElement, ReactiveElement as Reactive } from 'lit';
import * as lit from 'lit';
import { TanreiElement, TanreiLightElement } from '../../primitives/element.js';
const Mixed = <T extends abstract new (...args: never[]) => object>(base: T) => base;
export class A extends LitElement {}
export class B extends Reactive {}
export const C = class extends Mixed(LitElement) {};
export class D extends lit.LitElement {}
export class E extends TanreiElement {}
export class F extends TanreiLightElement {}
export class G extends Mixed(TanreiElement) {}
`,
  });
  const { diagnostics } = run();
  assert.deepEqual(diagnostics.map((d) => `${fileOf(d, root)}:${d.labels[0].span.line} ${d.message.match(/extends `(\w+)`/)[1]}`).sort(), [
    'a/a.ts:5 LitElement',
    'a/a.ts:6 ReactiveElement',
    'a/a.ts:7 LitElement',
    'a/a.ts:8 LitElement',
  ]);
  for (const { message } of diagnostics) assert.match(message, /TanreiElement.*TanreiLightElement.*src\/primitives\/element\.ts/);
});

/** The elements that draw in the light DOM: each has the text of its stylesheet written into it by the build (`TANREI_<NAME>_CSS`). */
const light = files(path.join(src, 'components'))
  .filter((file) => /\bdeclare const TANREI_[A-Z_]+_CSS\b/.test(fs.readFileSync(file, 'utf8')))
  .map((file) => path.basename(file, '.ts'))
  .sort();

test('there are elements that draw in the light DOM to look at', () => {
  assert.ok(light.includes('tree-view') && light.includes('table') && light.length >= 10, light.join(', '));
});

const built = fs.existsSync(path.join(pkg, 'dist/tanrei.bundle.js'));
const quiet = (name) => `:where(tanrei-${name}):is([data-tanrei-settling], [data-tanrei-still-pointer]:hover)`;
// The element's own copy is printed without the whitespace that changes nothing (scripts/build.js, `carried()`): a
// selector list's `, ` is `,` there. Both are read the same way.
const tight = (text) => text.replace(/,\s+/g, ',');
const settles = (text, name) => [`${quiet(name)}:not([data-tanrei-appear])`, `${quiet(name)} :not([data-tanrei-appear])`].every((rule) => tight(text).includes(tight(rule)));

test('the stylesheet of each element that draws in the light DOM settles it: the page\'s copy, a system\'s copy and the element\'s own', { skip: !built && 'run the build first' }, () => {
  const missing = [];
  for (const name of light) {
    const sheets = [`dist/${name}.css`, ...fs.readdirSync(path.join(pkg, '../web-showcase/dist/systems')).filter((file) => file.endsWith(`.${name}.css`)).map((file) => `../web-showcase/dist/systems/${file}`), `dist/components/${name}/${name}.js`];
    for (const sheet of sheets) if (!settles(fs.readFileSync(path.join(pkg, sheet), 'utf8'), name)) missing.push(sheet);
  }
  assert.deepEqual(missing, []);
});
