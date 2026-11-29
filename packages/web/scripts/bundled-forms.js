// The bundled form of a module (IMPLEMENTATION.md, "Debug builds"): for each compiled module that is guarded by
// `DEBUG`, and for each element's module, `dist/bundled/<its path>` — the same module, with the constant written in
// place as the bare `process.env.NODE_ENV !== 'production'`, and its relative imports pointed at the forms of the
// modules that have one (else at the modules themselves). A browser bundler takes it instead of the module: by the
// package's `browser` field for a module another one imports, and by the `browser` condition of `exports` for a module a
// product imports by its name. The bundler replaces `process.env.NODE_ENV` while it reads the module — before it decides
// what code is used — so a production build leaves out what the constant guards, and everything only that code uses: a
// function that only reports (`report()`), the lists a check compares with, the message. The constant imported from
// another module cannot do that in esbuild, which puts it in place only after it has decided what is used.
//
// A form keeps its module's file name, in a directory of its own, so that a product's bundler names a chunk made of it
// as it names one made of the module.
//
// `scripts/build.js` writes the forms into dist/ last, after every module there is written in full;
// `test/debug-code.test.mjs` holds the package's `browser` field, its `exports` and its `sideEffects` to the forms.
import fs from 'node:fs';
import path from 'node:path';

/** How a module guarded by the constant imports it: the one form the compiler writes for it. */
const DEBUG_IMPORT = /^import \{ DEBUG \} from '(?:\.\/|(?:\.\.\/)+)(?:primitives\/)?debug\.js';\n/m;
/** Any reference to the module that defines the constant. */
const DEBUG_MODULE = /['"](?:\.\/|(?:\.\.\/)+)(?:[\w-]+\/)*debug\.js['"]/g;
/** A relative module specifier, as the compiler writes it: `from '…'`, `import '…'`, `import('…')`. */
const RELATIVE = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\2/g;
/** The constant, as the bundler replaces it. In parentheses: it is written where `DEBUG` stood, `!DEBUG` among them. */
const BARE = "(process.env.NODE_ENV !== 'production')";
/** The directory of dist/ the forms are written in. */
const DIR = 'bundled';

/** The bundled form's path of a module's, both relative to dist/: `a/b.js` → `bundled/a/b.js`. */
export const bundledPath = (file) => `${DIR}/${file}`;

/** The same for a path the package names (`./dist/a/b.js` → `./dist/bundled/a/b.js`), and for an `exports` pattern. */
export const bundledPackagePath = (file) => file.replace(/^\.\/dist\//, `./dist/${DIR}/`);

/**
 * The module a bundled form is the form of, for any path that goes through dist/ (relative, absolute, or as the
 * package names it): `…/dist/bundled/a/b.js` → `…/dist/a/b.js`; any other path as it is.
 */
export const moduleOf = (file) => file.replace(/(^|[\\/])dist([\\/])bundled[\\/]/, '$1dist$2');

/** Whether a dist module (a path relative to dist/, `/`-separated) is an element's module: `components/<dir>/<dir>.js`. */
export const isElementModule = (file) => /^components\/([^/]+)\/\1\.js$/.test(file);

/**
 * The bundled form of a compiled module (`file` relative to dist/) before its imports are pointed at the forms, or null
 * when it has none: a module that does not import the constant and is not an element's module. An element's module
 * always has one, so that `exports` can name every element's form with one pattern.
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

/** Every compiled module of dist/ a bundled form may be written for (relative to dist/, `/`-separated), sorted. */
function modules(dist) {
  return fs
    .readdirSync(dist, { recursive: true })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.js') && file !== 'tanrei.bundle.js' && !file.startsWith('links/') && !file.startsWith(`${DIR}/`))
    .sort();
}

/** Writes each bundled form into `dist`/bundled/; returns the modules that have one (relative to dist/). */
export function writeBundledForms(dist) {
  if (fs.existsSync(path.join(dist, DIR))) throw new Error(`dist/${DIR}/ exists: the bundled forms are written once, into a dist/ the compiler has just written`);
  const forms = new Map();
  for (const file of modules(dist)) {
    const form = bundledForm(fs.readFileSync(path.join(dist, file), 'utf8'), file);
    if (form !== null) forms.set(file, form);
  }
  for (const [file, form] of forms) {
    const from = path.posix.dirname(file);
    const written = form.replace(RELATIVE, (whole, before, quote, specifier) => {
      const target = path.posix.normalize(path.posix.join(from, specifier));
      if (!fs.existsSync(path.join(dist, target))) throw new Error(`dist/${file}: imports ${specifier}, which is not in dist/`);
      const to = path.posix.relative(path.posix.dirname(bundledPath(file)), forms.has(target) ? bundledPath(target) : target);
      return `${before}${quote}${to.startsWith('.') ? to : `./${to}`}${quote}`;
    });
    fs.mkdirSync(path.join(dist, path.posix.dirname(bundledPath(file))), { recursive: true });
    fs.writeFileSync(path.join(dist, bundledPath(file)), written);
  }
  return [...forms.keys()];
}

/** The package's `browser` field the forms in `dist` ask for: `./dist/<module>` → `./dist/bundled/<module>`, sorted. */
export function browserField(dist) {
  return Object.fromEntries(
    modules(dist)
      .filter((file) => fs.existsSync(path.join(dist, bundledPath(file))))
      .map((file) => [`./dist/${file}`, bundledPackagePath(`./dist/${file}`)]),
  );
}
