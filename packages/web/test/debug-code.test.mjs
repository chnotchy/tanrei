// A production bundle leaves out everything `DEBUG` guards. What a debug build tells the developer (`report()`, a
// missing word's `effect`, the checks that decide to report) is guarded where it starts by `DEBUG`
// (src/primitives/debug.ts), never by a call. A browser bundler never reads that constant from its module: it takes
// each guarded module's bundled form (scripts/bundled-forms.js) — by the package's `browser` field for a module another
// imports, by the `browser` condition of `exports` for one a product names — where the constant is the bare
// `process.env.NODE_ENV !== 'production'`, which the bundler replaces while it reads the module. Without a bundler (and
// in Node) the module is the one that reads `process` in a try: a value at run time, true where there is no `process`.
//
// Why a sample of messages is not enough: esbuild puts a constant imported from another module in place only after it
// has decided what code is used, so `if (DEBUG && …) report(…, 'message')` lost its message — the expression folds when
// it is printed — while `report()`'s body, the lists a check compares with and the functions only a check calls stayed
// in every bundle (with a `!1` where each guard was). So the bundles are compared whole: each production bundle a
// product makes, as made from the modules with `DEBUG` written as `false` in each before esbuild reads it.
//
// Run after the build (`dist/`), by `pnpm --filter @tanrei/web test:node`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';
import { browserField, bundledPackagePath, bundledPath, isElementModule, moduleOf } from '../scripts/bundled-forms.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

/** Reports a debug build makes, each written where its guard starts; the source each comes from. */
const SAMPLES = {
  'the menu-button slot is for a frame without a header': 'src/components/app-shell/app-shell.ts (APS-34)',
  'whose radio buttons are controls; spacing': 'src/components/field-group/field-group.ts (FGR-25)',
  'is not a finite, non-negative number of milliseconds': 'src/components/loading-indicator/loading-indicator.ts (LDG-14)',
  'nothing tells people who cannot see the arc': "src/components/button/button.ts (BTN-37, a missing word's effect)",
  'the more button is drawn and opens its menu, and has no accessible name': "src/components/app-bar/app-bar.ts (APB-33, a missing word's effect)",
  'the clear button has no accessible name; give it one': 'src/components/combobox/combobox.ts (CMB-20, a word recorded as lacking in every build)',
  "does not extend: its stylesheet has none of the component's tokens": 'src/primitives/availability-read.ts (AVL-1, a message builder only the reading uses)',
  'is left out of ': 'src/primitives/availability-read.ts (AVL-3, a message builder only the reading uses)',
  // `report()` itself: the line every report is written in.
  '[tanrei] <': 'src/primitives/report.ts (the body of report())',
};

/** Every compiled module of dist/ (relative to dist/, `/`-separated). */
const compiled = fs
  .readdirSync(dist, { recursive: true })
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => file.endsWith('.js'));
const DEBUG_IMPORT = /^import \{ DEBUG \} from '[^']*debug\.js';\n/m;
const elements = compiled.filter(isElementModule).map((file) => file.split('/')[1]);

/** What a product names: `@tanrei/web/all`, and each element's module. */
const entries = { all: `${pkg.name}/all`, ...Object.fromEntries(elements.map((dir) => [dir, `${pkg.name}/components/${dir}`])) };

/** The modules as they would be if each wrote `false` for `DEBUG`: a bundled form is read as its module, folded. */
const folded = {
  name: 'debug-folded',
  setup(builder) {
    builder.onLoad({ filter: /\.js$/ }, (args) => {
      if (!args.path.startsWith(dist)) return undefined;
      const file = moduleOf(args.path);
      const source = fs.readFileSync(file, 'utf8');
      return { contents: DEBUG_IMPORT.test(source) ? source.replace(DEBUG_IMPORT, '').replace(/\bDEBUG\b/g, 'false') : source, loader: 'js', resolveDir: path.dirname(file) };
    });
  },
};

/**
 * Each entry bundled for the browser as a product's esbuild bundles it. Identifiers are left as they are, so that two
 * bundles of the same code are the same text (a minified name depends on how often each name is written in the input).
 */
const bundle = async (mode, { plugins = [], only } = {}) => {
  const { outputFiles, metafile } = await build({
    entryPoints: Object.entries(only ? { [only]: entries[only] } : entries).map(([out, input]) => ({ in: input, out })),
    absWorkingDir: root,
    outdir: 'debug-code',
    bundle: true,
    format: 'esm',
    target: 'es2022',
    platform: 'browser',
    minifySyntax: true,
    minifyWhitespace: true,
    write: false,
    metafile: true,
    logLevel: 'silent',
    plugins,
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
  });
  return { text: Object.fromEntries(outputFiles.map((file) => [path.basename(file.path, '.js'), file.text])), inputs: Object.keys(metafile.inputs) };
};
const [production, ideal, development] = await Promise.all([bundle('production'), bundle('production', { plugins: [folded] }), bundle('development', { only: 'all' })]);

test('every module guarded by DEBUG, and every element module, has a bundled form; no other does', () => {
  const plain = compiled.filter((file) => !file.startsWith('bundled/') && file !== 'tanrei.bundle.js' && !file.startsWith('links/'));
  for (const file of plain) {
    const source = fs.readFileSync(path.join(dist, file), 'utf8');
    const expected = DEBUG_IMPORT.test(source) || isElementModule(file);
    assert.equal(fs.existsSync(path.join(dist, bundledPath(file))), expected, `dist/${file}: ${expected ? 'no' : 'a'} bundled form`);
  }
  for (const file of compiled.filter((name) => name.startsWith('bundled/'))) {
    const source = fs.readFileSync(path.join(dist, file), 'utf8');
    assert.ok(!/['"][^'"]*\/debug\.js['"]/.test(source), `dist/${file} imports debug.js`);
    assert.ok(!/\bDEBUG\b/.test(source.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), `dist/${file} still names DEBUG`);
  }
});

test('the package leads a browser bundler to the bundled forms: its browser field, exports and sideEffects', () => {
  // Every form, by the module another imports.
  assert.deepEqual(pkg.browser, browserField(dist));
  // Every form a product names: an export whose module has a form has the `browser` condition, and only such an export.
  for (const [key, value] of Object.entries(pkg.exports)) {
    const target = typeof value === 'string' ? value : value.default;
    const formed = target === './dist/components/*/*.js' || Boolean(pkg.browser[target]);
    if (!formed) {
      assert.ok(typeof value === 'string' || !('browser' in value), `${key} has a browser condition, and its module has no bundled form`);
      continue;
    }
    assert.deepEqual(Object.keys(value), [...('types' in value ? ['types'] : []), 'browser', 'default'], `${key}: the browser condition before the default`);
    assert.equal(value.browser, bundledPackagePath(target), `${key}: the browser condition names the bundled form`);
  }
  // A module with side effects keeps them in its form; a pattern under dist/components/ names every element's form.
  for (const entry of pkg.sideEffects) {
    const form = pkg.browser[entry] ?? (entry.startsWith('./dist/components/') && entry.includes('*') ? bundledPackagePath(entry) : undefined);
    if (form) assert.ok(pkg.sideEffects.includes(form), `sideEffects names ${entry} and not ${form}`);
  }
});

test('a production bundle is made from the bundled forms only, and never reads process', () => {
  const plain = production.inputs.filter((input) => pkg.browser[`./${input}`]);
  assert.deepEqual(plain, [], 'modules with a bundled form, taken as they are');
  assert.ok(!production.inputs.includes('dist/primitives/debug.js'), 'the run-time reading of process is in the bundle');
  for (const [name, text] of Object.entries(production.text)) assert.ok(!/\bprocess\./.test(text), `${name}: the production bundle reads process`);
  assert.ok(!/\bprocess\./.test(development.text.all), 'the development bundle reads process');
});

test('each production bundle is the bundle of its modules with DEBUG false: nothing DEBUG guards is left', () => {
  assert.equal(Object.keys(production.text).length, elements.length + 1);
  for (const [name, text] of Object.entries(production.text)) {
    // Not assert.equal on the text: a bundle is hundreds of kilobytes, so the message says where the two part.
    if (text === ideal.text[name]) continue;
    let at = 0;
    while (text[at] === ideal.text[name][at]) at += 1;
    assert.fail(`${name}: the production bundle carries code DEBUG guards; from ${JSON.stringify(text.slice(Math.max(0, at - 80), at + 80))}\nwhere the bundle with DEBUG false has ${JSON.stringify(ideal.text[name].slice(Math.max(0, at - 80), at + 80))}`);
  }
});

test('every call of report() is guarded: no production bundle has the function', () => {
  // `report()` checks the constant again, so an unguarded call makes no report in production — but it ships its
  // message, and keeps the function. With every call guarded nothing uses it, and the bundler leaves it out.
  assert.ok(/\bfunction report\d*\(/.test(development.text.all), 'the development bundle has report() (the check reads the names esbuild leaves)');
  const kept = Object.entries(production.text)
    .filter(([, text]) => /[^\w.]report\d*\(/.test(text))
    .map(([name]) => name);
  assert.deepEqual(kept, [], 'report() is in these production bundles: guard each call of it with DEBUG, and write debug-only code inside `if (DEBUG) { … }`, not after `if (!DEBUG) return;`');
});

test('a development bundle carries every sampled report', () => {
  for (const [text, from] of Object.entries(SAMPLES)) assert.ok(development.text.all.includes(text), `${from}: "${text}" is not in the development bundle`);
});

test('a production bundle carries none of them', () => {
  for (const [text, from] of Object.entries(SAMPLES)) assert.ok(!production.text.all.includes(text), `${from}: "${text}" is in the production bundle`);
});

test('without a bundler the constant is read at run time: true without process, false under NODE_ENV "production"', () => {
  const source = fs.readFileSync(path.join(dist, 'primitives/debug.js'), 'utf8');
  assert.equal((source.match(/export const DEBUG\b/g) ?? []).length, 1);
  const script = source.replace(/export const DEBUG\b/, 'var DEBUG');
  const read = (context) => vm.runInNewContext(`${script}; DEBUG`, context);
  assert.equal(read({}), true);
  assert.equal(read({ process: { env: {} } }), true);
  assert.equal(read({ process: { env: { NODE_ENV: 'development' } } }), true);
  assert.equal(read({ process: { env: { NODE_ENV: 'production' } } }), false);
});
