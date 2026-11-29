// The bundled form of a module (IMPLEMENTATION.md, "Debug builds"): beside each compiled module that is guarded by
// `DEBUG`, and beside each element's module, `<name>.bundled.js` — the same module, with the constant written in place
// as the bare `process.env.NODE_ENV !== 'production'`. A browser bundler takes it instead of `<name>.js`: by the
// package's `browser` field for a module another one imports, and by the `browser` condition of `exports` for a module a
// product imports by its name. The bundler replaces `process.env.NODE_ENV` while it reads the module — before it decides
// what code is used — so a production build leaves out what the constant guards, and everything only that code uses: a
// function that only reports (`report()`), the lists a check compares with, the message. The constant imported from
// another module cannot do that in esbuild, which puts it in place only after it has decided what is used.
//
// `scripts/build.js` writes the forms into dist/ last, after every module there is written in full;
// `test/debug-code.test.mjs` holds the package's `browser` field, its `exports` and its `sideEffects` to the forms.
import fs from 'node:fs';
import path from 'node:path';

/** How a module guarded by the constant imports it: the one form the compiler writes for it. */
const DEBUG_IMPORT = /^import \{ DEBUG \} from '(?:\.\/|(?:\.\.\/)+)(?:primitives\/)?debug\.js';\n/m;
/** Any reference to the module that defines the constant. */
const DEBUG_MODULE = /['"](?:\.\/|(?:\.\.\/)+)(?:[\w-]+\/)*debug\.js['"]/g;
/** The constant, as the bundler replaces it. In parentheses: it is written where `DEBUG` stood, `!DEBUG` among them. */
const BARE = "(process.env.NODE_ENV !== 'production')";
const SUFFIX = '.bundled.js';

/** The bundled form's path of a module's: `a/b.js` → `a/b.bundled.js`. */
export const bundledPath = (file) => file.replace(/\.js$/, SUFFIX);

/** The module a bundled form is the form of (a path, or an esbuild input): `a/b.bundled.js` → `a/b.js`; any other path as it is. */
export const moduleOf = (file) => file.replace(/\.bundled\.js$/, '.js');

/** Whether a dist module (a path relative to dist/, `/`-separated) is an element's module: `components/<dir>/<dir>.js`. */
export const isElementModule = (file) => /^components\/([^/]+)\/\1\.js$/.test(file);

/**
 * The bundled form of a compiled module (`file` relative to dist/), or null when it has none: a module that does not
 * import the constant and is not an element's module. An element's module always has one, so that `exports` can name
 * every element's form with one pattern.
 */
export function bundledForm(source, file) {
  const references = source.match(DEBUG_MODULE) ?? [];
  const guarded = DEBUG_IMPORT.test(source);
  if (references.length !== (guarded ? 1 : 0)) {
    throw new Error(`dist/${file}: imports debug.js other than as \`import { DEBUG } from '…/debug.js';\`, which its bundled form cannot write in place`);
  }
  if (!guarded) return isElementModule(file) ? source : null;
  return source.replace(DEBUG_IMPORT, '').replace(/\bDEBUG\b/g, BARE);
}

/** Every compiled module of dist/ a bundled form is written for (relative to dist/, `/`-separated), sorted. */
function modules(dist) {
  return fs
    .readdirSync(dist, { recursive: true })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.js') && file !== 'tanrei.bundle.js' && !file.startsWith('links/'))
    .sort();
}

/** Writes each bundled form beside its module in `dist`; returns the modules that have one (relative to dist/). */
export function writeBundledForms(dist) {
  const written = [];
  for (const file of modules(dist)) {
    if (file.endsWith(SUFFIX)) throw new Error(`dist/${file}: a bundled form is written by scripts/bundled-forms.js, never by the compiler`);
    const form = bundledForm(fs.readFileSync(path.join(dist, file), 'utf8'), file);
    if (form === null) continue;
    fs.writeFileSync(path.join(dist, bundledPath(file)), form);
    written.push(file);
  }
  return written;
}

/** The package's `browser` field the forms in `dist` ask for: `./dist/<module>` → `./dist/<its bundled form>`, sorted. */
export function browserField(dist) {
  return Object.fromEntries(
    modules(dist)
      .filter((file) => !file.endsWith(SUFFIX) && fs.existsSync(path.join(dist, bundledPath(file))))
      .map((file) => [`./dist/${file}`, `./dist/${bundledPath(file)}`]),
  );
}
