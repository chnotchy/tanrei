// The browser tests' refusal of a built site that is missing or older than its sources (test/browser/site-built.mjs),
// against a repository of its own whose files' modification times are set: what counts as a source, which time is the
// build's, and what the refusal says.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { tempDir } from '../../../packages/tools/src/test-tmp.js';
import { BUILD, SOURCES, buildTools, siteBuilt, siteStale } from './browser/site-built.mjs';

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

  describe('of packages/tools and packages/tokens-build, what the build runs is a source, read from the repository', () => {
    /** A repository whose site is built at T, with files of their own text (time T - 10 minutes, unless given). */
    function toolsRepo(texts, times = {}) {
      const repo = repoOf({ ...BUILT, ...Object.fromEntries(Object.keys(texts).map((file) => [file, times[file] ?? T - 10 * MINUTE])) });
      for (const [file, text] of Object.entries(texts)) {
        fs.writeFileSync(path.join(repo, file), text);
        const time = new Date(times[file] ?? T - 10 * MINUTE);
        fs.utimesSync(path.join(repo, file), time, time);
      }
      return repo;
    }
    const TOOLS = {
      'apps/docs/package.json': JSON.stringify({
        scripts: {
          build: 'node ../../packages/tools/src/font-faces.js out.css && astro build',
          clean: 'node ../../packages/tools/src/wipe.js dist',
          test: 'node ../../packages/tools/src/run-node-tests.js',
        },
      }),
      'packages/web/package.json': JSON.stringify({ scripts: { build: 'node ../tools/src/clean.js && node ../tools/src/cli.js syntax' } }),
      'packages/tools/src/font-faces.js': "import { a } from './font-metrics.js';\nconst icon = () => import('./icon-font.js');\nconst systems = () => import('../../tokens-build/src/fonts.js');\n",
      'packages/tools/src/font-metrics.js': "export * from './metrics-data.js';\n",
      'packages/tools/src/metrics-data.js': '',
      'packages/tools/src/icon-font.js': "import 'harfbuzzjs';\n",
      'packages/tools/src/clean.js': '',
      'packages/tools/src/cli.js': "import './checks.js';\n",
      'packages/tools/src/checks.js': '',
      'packages/tools/src/wipe.js': '',
      'packages/tools/src/run-node-tests.js': '',
      'packages/tools/src/from.js': '',
      'packages/tools/src/only-tested.js': '',
      'packages/tools/paused-platforms.json': '[]',
      'apps/docs/src/lib/repo.ts': "import { resolveFrom } from '../../../../packages/tools/src/from.js';\nimport paused from '../../../../packages/tools/paused-platforms.json';\n",
      'packages/web/src/icons.test.ts': "import { x } from '../../tools/src/only-tested.js';\n",
      'packages/tokens-build/package.json': JSON.stringify({
        name: '@tanrei/tokens-build',
        exports: { '.': './src/product.js', './emit/css': './src/emit/css.js', './emit/swift': './src/emit/swift.js' },
      }),
      'packages/tokens-build/src/fonts.js': "import { buildIR } from './ir.js';\n",
      'packages/tokens-build/src/ir.js': '',
      'packages/tokens-build/src/emit/css.js': "import { CONFIG } from '../config.js';\n",
      'packages/tokens-build/src/config.js': "import config from '../../../tanrei.config.json' with { type: 'json' };\n",
      'packages/tokens-build/src/emit/swift.js': '',
      'packages/tokens-build/src/product.js': '',
      'packages/tokens-build/src/cli.js': "import './fonts.js';\nimport './emit/swift.js';\n",
      'packages/studio/src/data.ts': "import { emitCss } from '@tanrei/tokens-build/emit/css';\nimport { other } from '@tanrei/elsewhere/thing';\n",
    };

    test('the scripts the build scripts run, what the site’s code imports, and what those import in turn', () => {
      assert.deepEqual(buildTools(toolsRepo(TOOLS)), [
        'packages/tokens-build/src/config.js',
        'packages/tokens-build/src/emit/css.js',
        'packages/tokens-build/src/fonts.js',
        'packages/tokens-build/src/ir.js',
        'packages/tools/paused-platforms.json',
        'packages/tools/src/clean.js',
        'packages/tools/src/font-faces.js',
        'packages/tools/src/font-metrics.js',
        'packages/tools/src/from.js',
        'packages/tools/src/icon-font.js',
        'packages/tools/src/metrics-data.js',
      ]);
    });

    for (const tool of ['packages/tools/src/font-faces.js', 'packages/tools/src/metrics-data.js', 'packages/tools/src/icon-font.js', 'packages/tools/src/clean.js', 'packages/tools/src/from.js', 'packages/tokens-build/src/fonts.js', 'packages/tokens-build/src/ir.js', 'packages/tokens-build/src/emit/css.js', 'packages/tokens-build/src/config.js']) {
      test(`a change to ${tool} makes the site old`, () => {
        const why = siteStale({ repo: toolsRepo(TOOLS, { [tool]: T + 2 * MINUTE }) });
        assert.match(why ?? '', new RegExp(`before ${tool.replace(/[.]/g, '\\.')} changed`));
      });
    }

    for (const tool of ['packages/tools/src/cli.js', 'packages/tools/src/checks.js', 'packages/tools/src/wipe.js', 'packages/tools/src/run-node-tests.js', 'packages/tools/src/only-tested.js', 'packages/tools/README.md', 'packages/tokens-build/src/cli.js', 'packages/tokens-build/src/emit/swift.js', 'packages/tokens-build/src/product.js', 'packages/tokens-build/package.json']) {
      test(`a change to ${tool}, which the build does not run, does not`, () => {
        assert.equal(siteStale({ repo: toolsRepo({ ...TOOLS, 'packages/tools/README.md': '' }, { [tool]: T + 2 * MINUTE }) }), null);
      });
    }

    test('in this repository: the faces’ script and what it imports, the token pipeline among it, never a command line, and every one exists', () => {
      const repo = path.resolve(import.meta.dirname, '../../..');
      const tools = buildTools(repo);
      for (const tool of ['packages/tools/src/font-faces.js', 'packages/tools/src/font-metrics.js', 'packages/tools/src/icon-font.js', 'packages/tools/src/clean.js', 'packages/tokens-build/src/bundle.js', 'packages/tokens-build/src/fonts.js', 'packages/tokens-build/src/ir.js', 'packages/tokens-build/src/model.js', 'packages/tokens-build/src/resolve.js', 'packages/tokens-build/src/emit/css.js']) assert.ok(tools.includes(tool), tool);
      for (const tool of ['packages/tools/src/cli.js', 'packages/tokens-build/src/cli.js', 'packages/tokens-build/src/emit/swift.js']) assert.ok(!tools.includes(tool), tool);
      assert.deepEqual(tools.filter((tool) => !fs.existsSync(path.join(repo, tool))), []);
    });
  });

  test('what the build writes itself (`*.generated.*`), the packages’ builds and the repository’s tooling are not sources', () => {
    const later = T + 2 * MINUTE;
    const repo = repoOf({
      ...BUILT,
      'apps/docs/src/styles/fonts.generated.css': later,
      'apps/docs/src/fixture-documents.generated.json': later,
      'packages/web/dist/index.js': later,
      'packages/tools/src/cli.js': later,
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
