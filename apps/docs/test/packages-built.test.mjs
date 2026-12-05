// The check `test:node` runs first (test/packages-built.mjs): a workspace package the docs app loads built is named,
// with the command that builds it, when a file its manifest points at is missing. On a docs app of its own, in a
// temporary folder; and on this checkout, where `test:node` got past it.
//
//   pnpm --filter @tanrei/docs test:node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../../../packages/tools/src/test-tmp.js';
import { BUILD_COMMAND, missingTarget, report, unbuilt } from './packages-built.mjs';

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A docs app in a temporary folder with two workspace packages: `built` (its dist/ written) and `bare` (none). */
function workspace() {
  const root = tempDir('docs-packages-built');
  const docs = path.join(root, 'apps/docs');
  const exportsOf = { '.': { types: './dist/index.d.ts', default: './dist/index.js' }, './systems/*.css': './dist/systems/*.css' };
  for (const name of ['built', 'bare', 'source']) {
    const dir = path.join(root, 'packages', name);
    const manifest = name === 'source' ? { name: `@x/${name}`, exports: { '.': './src/index.js' } } : { name: `@x/${name}`, exports: exportsOf };
    write(path.join(dir, 'package.json'), JSON.stringify(manifest));
    if (name === 'source') write(path.join(dir, 'src/index.js'), '');
    fs.mkdirSync(path.join(docs, 'node_modules/@x'), { recursive: true });
    fs.symlinkSync(dir, path.join(docs, 'node_modules/@x', name), 'dir');
  }
  for (const file of ['dist/index.d.ts', 'dist/index.js', 'dist/systems/a.css']) write(path.join(root, 'packages/built', file), '');
  write(path.join(docs, 'package.json'), JSON.stringify({ dependencies: { '@x/built': 'workspace:*', '@x/bare': 'workspace:*', other: '^1.0.0' }, devDependencies: { '@x/source': 'workspace:*' } }));
  return { root, docs };
}

describe('the workspace packages the docs app loads built', () => {
  test('a package whose exported files are missing is named, with the first missing target and the build command', () => {
    const { docs } = workspace();
    assert.deepEqual(unbuilt(docs), [{ name: '@x/bare', target: './dist/index.d.ts' }]);
    assert.equal(report(unbuilt(docs)), `✖ packages built: not built: @x/bare (./dist/index.d.ts); run \`${BUILD_COMMAND}\` first`);
  });

  test('a wildcard target stands for the folder before its `*`', () => {
    const { root } = workspace();
    const dir = path.join(root, 'packages/built');
    assert.equal(missingTarget(dir, { exports: { './systems/*.css': './dist/systems/*.css' } }), null);
    assert.equal(missingTarget(dir, { exports: { './x/*': './dist/x/*' } }), './dist/x/*');
    assert.equal(missingTarget(dir, { main: './lib/main.js' }), './lib/main.js');
  });

  test('once built, nothing is reported', () => {
    const { root, docs } = workspace();
    for (const file of ['dist/index.d.ts', 'dist/index.js', 'dist/systems/a.css']) write(path.join(root, 'packages/bare', file), '');
    assert.deepEqual(unbuilt(docs), []);
    assert.equal(report([]), null);
  });

  test('a workspace package missing from node_modules asks for an install, not a build', () => {
    const { docs } = workspace();
    fs.rmSync(path.join(docs, 'node_modules/@x/source'));
    assert.match(report(unbuilt(docs)), /^✖ packages built: not installed: @x\/source; run `pnpm install` first$/);
  });

  test('in this checkout, every workspace package the docs app loads is built', () => {
    assert.deepEqual(unbuilt(fileURLToPath(new URL('../', import.meta.url))), []);
  });
});
