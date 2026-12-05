// The browser tests' refusal of a built site that is missing or older than its sources (test/browser/site-built.mjs),
// against a repository of its own whose files' modification times are set: what counts as a source, which time is the
// build's, and what the refusal says.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { tempDir } from '../../../packages/tools/src/test-tmp.js';
import { BUILD, SOURCES, siteBuilt, siteStale } from './browser/site-built.mjs';

const T = Date.parse('2026-12-01T00:00:00Z');
const MINUTE = 60_000;

/** A repository of its own, with each file written and given its modification time (ms since the epoch). */
function repoOf(files) {
  const repo = tempDir('docs-site-built');
  for (const [file, time] of Object.entries(files)) {
    const at = path.join(repo, file);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, file);
    fs.utimesSync(at, new Date(time), new Date(time));
  }
  return repo;
}

/** A site built at T from sources older than it. */
const BUILT = {
  'apps/docs/src/content/docs/index.mdx': T - 10 * MINUTE,
  'specs/button.spec.json': T - 10 * MINUTE,
  'packages/web/src/button.ts': T - 10 * MINUTE,
  'apps/docs/dist/index.html': T,
  'apps/docs/dist/components/button/index.html': T + MINUTE,
  'apps/docs/dist/sitemap-index.xml': T + MINUTE,
};

describe('a built site the browser tests refuse (test/browser/site-built.mjs)', () => {
  test('a site built after every source is tested', () => {
    assert.equal(siteStale({ repo: repoOf(BUILT) }), null);
  });

  test('a site that is not built, or lacks the file a test reads first, is refused, naming the file', () => {
    assert.equal(siteStale({ repo: repoOf({ 'specs/button.spec.json': T }) }), 'apps/docs/dist/index.html does not exist');
    const repo = repoOf(BUILT);
    assert.equal(siteStale({ repo, needs: 'studio/index.html' }), 'apps/docs/dist/studio/index.html does not exist');
    assert.equal(siteStale({ repo, needs: 'sitemap-index.xml' }), null);
  });

  test('a source changed after the oldest page was written makes the site old, and the newest such source is named', () => {
    const repo = repoOf({ ...BUILT, 'specs/button.spec.json': T + 30_000, 'apps/docs/astro.config.mjs': T + 2 * MINUTE });
    assert.equal(
      siteStale({ repo }),
      'apps/docs/dist was built at 2026-12-01 00:00:00 UTC, before apps/docs/astro.config.mjs changed at 2026-12-01 00:02:00 UTC',
    );
  });

  for (const source of ['apps/docs/src/lib/appearance.ts', 'apps/docs/public/_headers', 'tokens/sys/color.tokens.json', 'design/tokens/core/tokens.json', 'docs/status/status.json', 'tanrei.config.json', 'packages/web/src/components/button.ts', 'packages/web-gallery/scripts/build.js', 'packages/studio/src/index.ts', 'packages/token-engine/src/index.js']) {
    test(`${source} is a source of the site`, () => {
      const why = siteStale({ repo: repoOf({ ...BUILT, [source]: T + 2 * MINUTE }) });
      assert.match(why ?? '', new RegExp(`before ${source.replace(/[.]/g, '\\.')} changed`));
    });
  }

  test('what the build writes itself (`*.generated.*`), the packages’ builds and the repository’s tooling are not sources', () => {
    const later = T + 2 * MINUTE;
    const repo = repoOf({
      ...BUILT,
      'apps/docs/src/styles/fonts.generated.css': later,
      'apps/docs/src/fixture-documents.generated.json': later,
      'packages/web/dist/index.js': later,
      'packages/tools/src/font-faces.js': later,
      'README.md': later,
    });
    assert.equal(siteStale({ repo }), null);
  });

  test('the build’s time is its oldest page, not a file public/ copied with its own time, nor its newest page', () => {
    const copied = repoOf({ ...BUILT, 'apps/docs/dist/_headers': T - 30 * MINUTE, 'apps/docs/public/_headers': T - 30 * MINUTE });
    assert.equal(siteStale({ repo: copied }), null, 'a file public/ copied keeps its time');
    const between = repoOf({ ...BUILT, 'specs/button.spec.json': T + 30_000 });
    assert.match(siteStale({ repo: between }) ?? '', /before specs\/button\.spec\.json changed/, 'changed after the first page, before the last');
  });

  test('every source it names is in this repository', () => {
    const repo = path.resolve(import.meta.dirname, '../../..');
    assert.deepEqual(SOURCES.filter((source) => !fs.existsSync(path.join(repo, source))), []);
  });

  test('the refusal names the command that builds the site and the packages it loads', () => {
    assert.equal(BUILD, 'pnpm --filter "@tanrei/docs..." build');
    try {
      siteBuilt('a file no build writes.html');
      assert.fail('siteBuilt did not throw');
    } catch (error) {
      assert.equal(error.message, `apps/docs/dist/a file no build writes.html does not exist: build the site with \`${BUILD}\`, then run the tests again`);
    }
  });
});
