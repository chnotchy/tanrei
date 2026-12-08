// The gallery package's build (@tanrei/react-gallery, packages/react-gallery/), written before this package's tests read it.
//
// test/tree-shaking.test.mjs bundles every entry a product can import, the gallery package's among them, from that
// package's built files (packages/react-gallery/dist/), and that package's build compiles against this one's
// (packages/react/dist/). turbo.json says so (`@tanrei/react#test` depends on `@tanrei/react-gallery#build`), and CI
// builds both packages before it tests, but this package's own script — `pnpm --filter @tanrei/react test` — runs no
// turbo task. After building this package alone, in a checkout that never built the gallery, the test stopped at
// esbuild's "Cannot read file: packages/react-gallery/dist/entries/generated/<id>.js".
//
// So `pnpm test` calls this first. The check, the lock that keeps two runs started at once from building over each
// other, and the build are packages/tools/src/built-before-tests.js; what is particular to this package is below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildWhenStale, filesIn, runPackageScript } from '../../tools/src/built-before-tests.js';

const react = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(react, '../..');
const gallery = path.join(repo, 'packages/react-gallery');

/** What the gallery's build reads (its tsconfig.json): its sources, its package.json and tsconfig, and this package's build. */
const inputs = () => [...filesIn(path.join(gallery, 'src')), path.join(gallery, 'package.json'), path.join(gallery, 'tsconfig.json'), ...filesIn(path.join(react, 'dist'))];

/** Every file the gallery's package.json exports. */
const expected = () =>
  Object.values(JSON.parse(fs.readFileSync(path.join(gallery, 'package.json'), 'utf8')).exports)
    .flatMap((entry) => Object.values(entry))
    .map((file) => path.join(gallery, file));

/** Builds the gallery package when its dist/ is missing or stale; throws when its build fails. */
export default function galleryBuilt() {
  const dist = path.join(react, 'dist');
  if (filesIn(dist).length === 0) throw new Error(`${path.relative(repo, dist)} does not exist: build @tanrei/react first (pnpm --filter @tanrei/react build)`);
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
