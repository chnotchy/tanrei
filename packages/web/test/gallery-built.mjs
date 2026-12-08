// The gallery package's build (@tanrei/web-gallery, packages/web-gallery/), written before this package's tests read it.
//
// Tests here mount the presets and read their stylesheets as that package builds them (packages/web-gallery/dist/:
// test/harness.ts, test/settling.test.mjs, test/keyed-selectors.test.mjs), and that package's build reads this one's
// (packages/web/dist/ and build/). turbo.json says so (`@tanrei/web#test` and `#test:node` depend on
// `@tanrei/web-gallery#build`), and CI builds both packages before it tests, but a package's own scripts —
// `pnpm --filter @tanrei/web test`, `test:node`, `playwright test` — run no turbo task. After building this package
// alone, in a checkout that never built the gallery, those tests stopped at ENOENT on dist/systems/<id>.css; after
// building it again, they read a gallery built from the previous build.
//
// So Playwright (playwright.config.ts, in the runner's process, before any test file loads: three read the gallery at
// load, and a listing runs no global setup) and `pnpm test:node` call this first. The check, the lock that keeps two
// runs started at once from building over each other, and the build are packages/tools/src/built-before-tests.js;
// what is particular to this package is below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildWhenStale, filesIn, runPackageScript } from '../../tools/src/built-before-tests.js';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(web, '../..');
const gallery = path.join(repo, 'packages/web-gallery');

/**
 * What the gallery's build reads (packages/web-gallery/scripts/build.js): its own script and generated stylesheets,
 * this package's build (dist/ is written whole by every build, so its tokens stand for all of it; build/conditioned/),
 * its manifest, the scripts of this package it imports, and each preset's components manifest and resolved tokens.
 */
const inputs = () => [
  ...filesIn(path.join(gallery, 'scripts')),
  ...filesIn(path.join(gallery, 'src')),
  path.join(gallery, 'package.json'),
  path.join(web, 'dist/tokens.css'),
  ...filesIn(path.join(web, 'build')),
  path.join(web, 'custom-elements.json'),
  ...filesIn(path.join(web, 'scripts')),
  ...filesIn(path.join(repo, 'tokens/generated')).filter((file) => file.endsWith('components.json')),
  ...filesIn(path.join(repo, 'design/tokens')),
];

/** One stylesheet in dist/systems/ for each generated in src/generated/systems/. */
const expected = () =>
  filesIn(path.join(gallery, 'src/generated/systems'))
    .filter((file) => file.endsWith('.css'))
    .map((file) => path.join(gallery, 'dist/systems', path.basename(file)));

/** Builds the gallery package when its dist/ is missing or stale; throws when its build fails. */
export default function galleryBuilt() {
  const built = path.join(web, 'dist/tokens.css');
  if (!fs.existsSync(built)) throw new Error(`${path.relative(repo, built)} does not exist: build @tanrei/web first (pnpm --filter @tanrei/web build)`);
  buildWhenStale({ name: 'gallery-built', outputDir: path.join(gallery, 'dist'), inputs, expected, root: repo, build: () => runPackageScript(gallery, 'build') });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    galleryBuilt();
  } catch (error) {
    console.error(`gallery-built: ${error.message}`);
    process.exit(1);
  }
}
