// What `npm pack` puts in the tarball of @tanrei/web-showcase, read from the build (`dist/`): the presets' stylesheets,
// manifests and entries, and nothing of the repository's own (packages/tools/src/pack-contents.js says what). Run after
// the build, by `pnpm --filter @tanrei/web-showcase test`.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { packed } from '../../tools/src/pack-contents.js';

const { files, findings } = packed(fileURLToPath(new URL('..', import.meta.url)));

test('the tarball holds nothing a product should not get', () => {
  assert.deepEqual(findings, []);
});

test('the tarball holds the presets’ entries and stylesheets', () => {
  // The premise of the test above: it read a built package, not an empty `dist/`.
  for (const file of ['package.json', 'README.md', 'NOTICE', 'dist/m3-like.js', 'dist/m3-like.d.ts', 'dist/systems/m3-like.css', 'dist/systems/m3-like.components.json', 'dist/cupertino.js', 'dist/systems/cupertino.css']) {
    assert.ok(files.includes(file), `${file} is packed`);
  }
});
