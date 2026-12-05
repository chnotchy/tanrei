// The workspace packages the docs app loads built, refused at once when one has not been built.
//
// The docs app depends on workspace packages (package.json, `workspace:*`). Some it loads as they are (Theme Studio and
// the token engine export their sources); others export only what their build writes (the web package and its
// gallery: `dist/`). `test:node` imports them, and in a checkout where they were never built it stopped at
// ERR_MODULE_NOT_FOUND for `node_modules/@tanrei/web-gallery`, which said nothing of a build. So `test:node` runs this
// first: where a file a workspace dependency's `exports` (or `main`) points at does not exist, it stops with one line
// naming the packages and the command that builds every package the docs app depends on.
//
// It does not build them itself. CI builds the web package and its gallery in the step before (ci.yml, docs-build),
// so there this finds every file and does nothing; locally the web package's build takes minutes, and the docs app's
// other scripts (scripts/fixture-documents.mjs, test/browser/site-built.mjs) refuse the same way and name the command.
// It checks that the files exist, not that they are current: a build that is older than its sources is the browser
// tests' concern (site-built.mjs), where a site built from it would show it.
//
//   node test/packages-built.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BUILD_COMMAND = 'pnpm --filter "@tanrei/docs^..." build';

/** Every string target of a package.json `exports` value, at any depth of its conditions. */
const targets = (value) => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(targets);
  if (value && typeof value === 'object') return Object.values(value).flatMap(targets);
  return [];
};

/**
 * The first file a package's manifest points at that does not exist, or null. A target with a `*` stands for the
 * folder before it, which must exist.
 * @param {string} dir the package's folder
 * @param {{ exports?: unknown, main?: string }} manifest
 */
export function missingTarget(dir, manifest) {
  const all = [...targets(manifest.exports), ...(manifest.main ? [manifest.main] : [])];
  for (const target of all) {
    const file = target.includes('*') ? path.dirname(target.slice(0, target.indexOf('*')) + 'x') : target;
    if (!fs.existsSync(path.join(dir, file))) return target;
  }
  return null;
}

/**
 * The workspace dependencies of the package in `docs` whose built files are missing, as { name, target } (target null:
 * the package is not installed in the docs app's node_modules at all).
 * @param {string} docs the docs app's folder
 */
export function unbuilt(docs) {
  const manifest = JSON.parse(fs.readFileSync(path.join(docs, 'package.json'), 'utf8'));
  const deps = { ...manifest.dependencies, ...manifest.devDependencies };
  return Object.entries(deps)
    .filter(([, range]) => String(range).startsWith('workspace:'))
    .map(([name]) => {
      const link = path.join(docs, 'node_modules', name);
      if (!fs.existsSync(link)) return { name, target: null };
      const dir = fs.realpathSync(link);
      const target = missingTarget(dir, JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')));
      return target ? { name, target } : null;
    })
    .filter(Boolean);
}

/** The one line that says what is missing and what builds it, or null where nothing is. */
export function report(missing) {
  if (missing.length === 0) return null;
  const absent = missing.filter(({ target }) => target === null);
  if (absent.length > 0) return `✖ packages built: not installed: ${absent.map(({ name }) => name).join(', ')}; run \`pnpm install\` first`;
  const what = missing.map(({ name, target }) => `${name} (${target})`).join(', ');
  return `✖ packages built: not built: ${what}; run \`${BUILD_COMMAND}\` first`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const line = report(unbuilt(fileURLToPath(new URL('../', import.meta.url))));
  if (line) {
    console.error(line);
    process.exit(1);
  }
}
