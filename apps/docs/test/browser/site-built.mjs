// The built site the browser tests read (apps/docs/dist/), refused at once when it is missing or older than what it is
// built from.
//
// Every file of `test:browser` reads `dist/` as the last build left it (host.mjs serves it). A checkout whose `dist/`
// was built weeks before ran the appearance test against it: all 43 tests failed, in 532 s, each saying only that a
// subtest failed, and nothing said that the site was old. Once built again, every test passed. So each file calls
// `siteBuilt()` where it loads, before it launches a browser, and `test:browser` runs this file first: where the site
// is missing, or a file it is built from changed after it was built, the run stops with what is newer and the command
// that builds it.
//
// What the site is built from (SOURCES): the docs app's own files; the specs, the tokens, design/ and the status
// files it reads; tanrei.config.json; and the sources of the workspace packages it loads (the web package and its
// gallery, which it loads built; Theme Studio and the token engine, which it loads as they are). The packages' sources
// rather than their builds: `pnpm --filter "@tanrei/docs..." build` builds them again before the site, and in CI the
// packages' builds arrive with the site in one artifact, unpacked after the checkout, whose files are written in no
// order this could rely on. A file named `*.generated.*` is not a source: git ignores every one of them, and the
// site's build writes them itself (the faces' stylesheets, the fixture documents), as `test:node` does after it.
// Of the repository's tooling, packages/tools and the token pipeline (packages/tokens-build), only what the build runs
// (buildTools): counting all of it would call the site old after any change to a check, a generator for another
// platform or a command the build never runs. The list is read from the repository each time, not kept by hand: the
// tooling scripts the build scripts of the docs app and of the packages it loads run with `node` (package.json, `build`
// and its `pre`/`post` hooks), the tooling files a source of the site imports (a test file is not one), and every
// tooling file those import in turn — by a relative path, or by a package's name and a subpath of its `exports` (the
// Theme Studio's `@tanrei/tokens-build/emit/css`). The faces' script, which the docs' build runs to check that every
// shipped system's faces are registered, imports the pipeline that resolves the systems: about half of
// packages/tokens-build is counted, and not its command line, its other platforms' emitters or the component audit.
// Not packages/tools/src/cli.js, which the web package's build runs to check the syntax of what it built: it imports
// every check of the repository, and it writes nothing into the site. An import whose specifier is computed when it
// runs is not seen: the tooling the build runs writes its specifiers out, and site-built.test.mjs fails, naming the
// file and line, on an `import()` or `require()` of a computed specifier in any file the walk reads.
//
// When it was built: the oldest page of `dist/` (`*.html`). The build writes its pages after it has read its sources,
// so a source changed after the oldest page was written may not be in the site; and it empties `dist/` first, so no
// page of an earlier build is left to seem old. Not the oldest file of `dist/`: the build copies public/ there with the
// files' own times.
//
// In CI the site is built in one job and tested in others, which check the repository out and then unpack the site
// (ci.yml, docs-build and docs-browser): the unpacked files are written as they are unpacked, after every file of the
// checkout, so the site is never called old there.
//
// It reads modification times (a few thousand files) and the text of the site's code, for what it imports; it hashes
// nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = fileURLToPath(new URL('../../../../', import.meta.url));

/** The command that builds the site and the workspace packages it loads, the ones a stale site most often lacks. */
export const BUILD = 'pnpm --filter "@tanrei/docs..." build';

/** What the site is built from, relative to the repository (above): a folder stands for every file under it. */
export const SOURCES = [
  'apps/docs/src',
  'apps/docs/public',
  'apps/docs/i18n',
  'apps/docs/scripts',
  'apps/docs/astro.config.mjs',
  'apps/docs/links.config.mjs',
  'apps/docs/link-data.lock.json',
  'apps/docs/package.json',
  'apps/docs/tsconfig.json',
  'specs',
  'tokens',
  'design',
  'docs/status',
  'tanrei.config.json',
  'packages/web/src',
  'packages/web/scripts',
  'packages/web/custom-elements.json',
  'packages/web/package.json',
  'packages/web-gallery/src',
  'packages/web-gallery/scripts',
  'packages/web-gallery/package.json',
  'packages/studio/src',
  'packages/studio/vite-plugin.js',
  'packages/studio/package.json',
  'packages/token-engine/src',
  'packages/token-engine/package.json',
];

/** A file the site's build writes, not one it is built from (above). */
const written = (file) => path.basename(file).includes('.generated.');

/** The tooling the site's build runs only some files of, which buildTools() picks out (above). */
const TOOLS = ['packages/tools', 'packages/tokens-build'];

/** The packages/tools script the build runs that is the repository's whole checker, not a step of the build (above). */
const CHECKER = 'packages/tools/src/cli.js';

/** Code, whose imports are followed; and a test, which is not a source of the site. */
const CODE = /\.(?:[cm]?js|tsx?|astro|mdx)$/;
const TEST = /(?:^|\/)test\/|\.test\.[^/]+$/;

/** The relative and scoped package specifiers `text` imports (static, dynamic or re-exported), as written. */
function importsOf(text) {
  const out = [];
  for (const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+|@[^'"/]+\/[^'"]+)\1/g)) out.push(match[2]);
  return out;
}

/**
 * The files of TOOLS a package specifier names, by the name and `exports` (subpath → file) of its package.json, in
 * `repo`: `@tanrei/tokens-build/emit/css` is packages/tokens-build/src/emit/css.js.
 * @param {string} repo
 * @returns {Map<string, string>} specifier → absolute file
 */
function exportsOf(repo) {
  const out = new Map();
  for (const each of TOOLS) {
    const dir = path.join(repo, each);
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    const exports = typeof pkg.exports === 'string' ? { '.': pkg.exports } : (pkg.exports ?? {});
    for (const [subpath, target] of Object.entries(exports)) {
      if (typeof target === 'string') out.set(subpath === '.' ? pkg.name : `${pkg.name}/${subpath.slice(2)}`, path.resolve(dir, target));
    }
  }
  return out;
}

/**
 * The files of TOOLS the site's build runs, relative to `repo` and sorted (see the head of this file): the tooling
 * scripts `node` runs in the build scripts of the package.json files among SOURCES (except CHECKER), the tooling files
 * a source of the site that is not a test imports, and the tooling files those import, followed within TOOLS.
 * @param {string} [repo]
 * @returns {string[]}
 */
export function buildTools(repo = REPO) {
  const tools = TOOLS.map((each) => path.join(repo, each) + path.sep);
  const exported = exportsOf(repo);
  const rel = (file) => path.relative(repo, file).split(path.sep).join('/');
  const resolve = (from, spec) => (spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : exported.get(spec));
  const found = new Set();
  const queue = [];
  const take = (file) => {
    if (!file || found.has(file) || !tools.some((each) => file.startsWith(each)) || rel(file) === CHECKER) return;
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return;
    found.add(file);
    queue.push(file);
  };
  for (const source of SOURCES) {
    for (const file of filesOf(path.join(repo, source))) {
      if (path.basename(file) !== 'package.json') continue;
      const scripts = JSON.parse(fs.readFileSync(file, 'utf8')).scripts ?? {};
      for (const step of ['prebuild', 'build', 'postbuild']) {
        for (const match of (scripts[step] ?? '').matchAll(/\bnode\s+(\S+)/g)) take(path.resolve(path.dirname(file), match[1]));
      }
    }
  }
  for (const file of siteCode(repo).map((name) => path.join(repo, name))) {
    for (const spec of importsOf(fs.readFileSync(file, 'utf8'))) take(resolve(file, spec));
  }
  while (queue.length) {
    const file = queue.pop();
    if (CODE.test(file)) for (const spec of importsOf(fs.readFileSync(file, 'utf8'))) take(resolve(file, spec));
  }
  return [...found].map(rel).sort();
}

/**
 * The code among SOURCES whose imports buildTools() follows, relative to `repo` and sorted: not a test, and not a file
 * the build writes.
 * @param {string} [repo]
 * @returns {string[]}
 */
export function siteCode(repo = REPO) {
  return SOURCES.flatMap((source) => filesOf(path.join(repo, source)))
    .map((file) => path.relative(repo, file).split(path.sep).join('/'))
    .filter((name) => CODE.test(name) && !TEST.test(name) && !written(name))
    .sort();
}

/** Every file under `entry`, or `entry` itself where it is a file, or none where it does not exist. */
function filesOf(entry) {
  let stat;
  try {
    stat = fs.statSync(entry);
  } catch {
    return [];
  }
  if (stat.isFile()) return [entry];
  return fs
    .readdirSync(entry, { recursive: true, withFileTypes: true })
    .filter((each) => each.isFile())
    .map((each) => path.join(each.parentPath, each.name));
}

const day = (ms) => new Date(ms).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');

/**
 * Why the site in `<repo>/apps/docs/dist` cannot be tested as it is, or null where it can: `needs` (relative to
 * `dist/`) is missing, `dist/` holds no page, or a source is newer than its oldest page (the newest such source named).
 * @param {{ repo?: string, needs?: string }} [options]
 * @returns {string | null}
 */
export function siteStale({ repo = REPO, needs = 'index.html' } = {}) {
  const dist = path.join(repo, 'apps/docs/dist');
  const rel = (file) => path.relative(repo, file).split(path.sep).join('/');
  if (!fs.existsSync(path.join(dist, needs))) return `${rel(path.join(dist, needs))} does not exist`;
  const pages = filesOf(dist).filter((file) => file.endsWith('.html'));
  if (pages.length === 0) return `${rel(dist)} holds no page`;
  const built = Math.min(...pages.map((file) => fs.statSync(file).mtimeMs));
  let newest = null;
  for (const source of [...SOURCES, ...buildTools(repo)]) {
    for (const file of filesOf(path.join(repo, source))) {
      if (written(file)) continue;
      const changed = fs.statSync(file).mtimeMs;
      if (changed > built && (!newest || changed > newest.changed)) newest = { file, changed };
    }
  }
  return newest ? `${rel(dist)} was built at ${day(built)}, before ${rel(newest.file)} changed at ${day(newest.changed)}` : null;
}

/**
 * Throws, naming the build command, where the site cannot be tested as it is (`siteStale`); a browser test file calls
 * it where it loads, before it launches a browser.
 * @param {string} [needs] the file of `dist/` the test reads first
 */
export function siteBuilt(needs = 'index.html') {
  const why = siteStale({ needs });
  if (why) throw new Error(`${why}: build the site with \`${BUILD}\`, then run the tests again`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    siteBuilt();
  } catch (error) {
    console.error(`site-built: ${error.message}`);
    process.exit(1);
  }
}
