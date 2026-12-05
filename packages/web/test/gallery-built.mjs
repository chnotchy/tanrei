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
// load, and a listing runs no global setup) and `pnpm test:node` call this first: when the gallery's dist/ is missing,
// or older than anything its build reads, it runs that package's own `build` script, once, before any test starts.
// Where the gallery is current (after turbo's or CI's build) it reads modification times and does nothing. A build that
// fails stops the run with its error: no test is skipped for want of the gallery.
//
// It runs the script's text from the gallery's package.json in that package's folder, rather than through a package
// manager, so the pnpm found first on PATH (whatever its version) plays no part.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(web, '../..');
const gallery = path.join(repo, 'packages/web-gallery');
const rel = (file) => path.relative(repo, file);

/** Every file under `dir` (recursively), or none where it does not exist. */
const filesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name)) : []);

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

/** Why the gallery's dist/ must be built again, or null where it is current. */
export function galleryStale() {
  const built = path.join(web, 'dist/tokens.css');
  if (!fs.existsSync(built)) throw new Error(`${rel(built)} does not exist: build @tanrei/web first (pnpm --filter @tanrei/web build)`);
  const outputs = filesIn(path.join(gallery, 'dist'));
  if (outputs.length === 0) return `${rel(path.join(gallery, 'dist'))} does not exist`;
  const sheets = filesIn(path.join(gallery, 'src/generated/systems')).filter((file) => file.endsWith('.css'));
  const absent = sheets.map((file) => path.join(gallery, 'dist/systems', path.basename(file))).find((file) => !fs.existsSync(file));
  if (absent) return `${rel(absent)} does not exist`;
  const oldest = Math.min(...outputs.map((file) => fs.statSync(file).mtimeMs));
  const newer = inputs().find((file) => fs.existsSync(file) && fs.statSync(file).mtimeMs > oldest);
  return newer ? `${rel(newer)} is newer than ${rel(path.join(gallery, 'dist'))}` : null;
}

/** Builds the gallery package when its dist/ is missing or stale (above); throws when its build fails. */
export default function galleryBuilt() {
  const why = galleryStale();
  if (!why) return;
  const manifest = JSON.parse(fs.readFileSync(path.join(gallery, 'package.json'), 'utf8'));
  console.log(`gallery-built: ${why}; running ${manifest.name}'s build: ${manifest.scripts.build}`);
  const result = spawnSync(manifest.scripts.build, { cwd: gallery, shell: true, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${manifest.name}'s build failed (exit ${result.status ?? result.signal}); this package's tests read it`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    galleryBuilt();
  } catch (error) {
    console.error(`gallery-built: ${error.message}`);
    process.exit(1);
  }
}
