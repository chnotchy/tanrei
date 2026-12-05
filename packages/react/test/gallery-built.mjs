// The gallery package's build (@tanrei/react-gallery, packages/react-gallery/), written before this package's tests read it.
//
// test/tree-shaking.test.mjs bundles every entry a product can import, the gallery package's among them, from that
// package's built files (packages/react-gallery/dist/), and that package's build compiles against this one's
// (packages/react/dist/). turbo.json says so (`@tanrei/react#test` depends on `@tanrei/react-gallery#build`), and CI
// builds both packages before it tests, but this package's own script — `pnpm --filter @tanrei/react test` — runs no
// turbo task. After building this package alone, in a checkout that never built the gallery, the test stopped at
// esbuild's "Cannot read file: packages/react-gallery/dist/entries/generated/<id>.js".
//
// So `pnpm test` calls this first: when the gallery's dist/ is missing an entry its package.json exports, or is older
// than anything its build reads, it runs that package's own `build` script, once, before any test starts. Where the
// gallery is current (after turbo's or CI's build) it reads modification times and does nothing. A build that fails
// stops the run with its error: no test is skipped for want of the gallery.
//
// It runs the script's text from the gallery's package.json in that package's folder, with that package's own
// node_modules/.bin first on PATH, rather than through a package manager, so the pnpm found first on PATH (whatever its
// version) plays no part.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const react = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(react, '../..');
const gallery = path.join(repo, 'packages/react-gallery');
const rel = (file) => path.relative(repo, file);

/** Every file under `dir` (recursively), or none where it does not exist. */
const filesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name)) : []);

/** What the gallery's build reads (its tsconfig.json): its sources, its package.json and tsconfig, and this package's build. */
const inputs = () => [...filesIn(path.join(gallery, 'src')), path.join(gallery, 'package.json'), path.join(gallery, 'tsconfig.json'), ...filesIn(path.join(react, 'dist'))];

/** Why the gallery's dist/ must be built again, or null where it is current. */
export function galleryStale() {
  if (filesIn(path.join(react, 'dist')).length === 0) throw new Error(`${rel(path.join(react, 'dist'))} does not exist: build @tanrei/react first (pnpm --filter @tanrei/react build)`);
  const outputs = filesIn(path.join(gallery, 'dist'));
  if (outputs.length === 0) return `${rel(path.join(gallery, 'dist'))} does not exist`;
  const manifest = JSON.parse(fs.readFileSync(path.join(gallery, 'package.json'), 'utf8'));
  const absent = Object.values(manifest.exports)
    .flatMap((entry) => Object.values(entry))
    .map((file) => path.join(gallery, file))
    .find((file) => !fs.existsSync(file));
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
  const env = { ...process.env, PATH: [path.join(gallery, 'node_modules/.bin'), process.env.PATH].join(path.delimiter) };
  const result = spawnSync(manifest.scripts.build, { cwd: gallery, env, shell: true, stdio: 'inherit' });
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
