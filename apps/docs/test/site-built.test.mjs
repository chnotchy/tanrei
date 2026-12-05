// The browser tests' refusal of a built site that is missing or older than its sources (test/browser/site-built.mjs),
// against a repository of its own whose files' modification times are set: what counts as a source, which time is the
// build's, and what the refusal says.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import ts from 'typescript';
import { tempDir } from '../../../packages/tools/src/test-tmp.js';
import { BUILD, SOURCES, buildTools, siteBuilt, siteCode, siteStale } from './browser/site-built.mjs';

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

/** Every character of `text` but its line breaks, as a space: a part of a file that is not code keeps its lines. */
const blank = (text) => text.replace(/[^\n]/g, ' ');

/**
 * The code of `file` whose text is `text`, line for line: an Astro component's frontmatter and its `<script>` elements,
 * an MDX page's ESM blocks (from a line that begins with `import` or `export` to the next empty line), all of any other.
 */
function codeOf(file, text) {
  if (file.endsWith('.astro')) {
    const front = /^(\s*---\r?\n)([\s\S]*?)(\r?\n---)/.exec(text);
    let out = blank(text);
    const keep = (start, code) => (out = out.slice(0, start) + code + out.slice(start + code.length));
    if (front) keep(front[1].length, front[2]);
    for (const match of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) keep(match.index + match[1].length, match[2]);
    return out;
  }
  if (file.endsWith('.mdx')) {
    let esm = false;
    return text
      .split('\n')
      .map((line) => {
        if (/^(?:import|export)\b/.test(line)) esm = true;
        else if (line.trim() === '') esm = false;
        return esm ? line : blank(line);
      })
      .join('\n');
  }
  return text;
}

/**
 * Each `import()` and `require()` in `files` (relative to `repo`) whose specifier is not written out — not a string,
 * nor a template without a substitution — as `file:line: call`: buildTools() cannot follow it, so a file it would load
 * is not counted as a source of the site.
 * @param {string} repo
 * @param {string[]} files
 * @returns {string[]}
 */
function computedImports(repo, files) {
  const out = [];
  for (const file of files) {
    if (!/\.(?:[cm]?js|tsx?|astro|mdx)$/.test(file)) continue;
    const source = ts.createSourceFile(file, codeOf(file, fs.readFileSync(path.join(repo, file), 'utf8')), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
        const [spec] = node.arguments;
        if (!spec || !(ts.isStringLiteral(spec) || ts.isNoSubstitutionTemplateLiteral(spec))) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
          out.push(`${file}:${line}: ${node.getText(source).replace(/\s+/g, ' ')}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return out;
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

    test('an import() or require() whose specifier is computed when it runs is found, naming the file and line; one written out is not', () => {
      const repo = toolsRepo({
        ...TOOLS,
        'packages/tools/src/font-faces.js': [
          "import { a } from './font-metrics.js';",
          "const icon = () => import('./icon-font.js');",
          'const cut = () => import(`./subset.js`);',
          "const attrs = () => import('./data.json', { with: { type: 'json' } });",
          "// import(name) in a comment, and 'import(name)' in a string, are not calls",
          'const named = (name) => import(name);',
          'const per = (system) => import(`../../tokens-build/src/${system}.js`);',
          "const joined = (dir) => import(dir + '/fonts.js');",
          'const cjs = (name) => require(name);',
          "const fixed = require('./fixed.cjs');",
        ].join('\n'),
        'apps/docs/src/components/Faces.astro': ["---", "const page = await import(Astro.props.path);", "---", '<p>import(this) is prose</p>', '<script>', "  const lazy = import('./lazy.js');", '  const chosen = (name) => import(name);', '</script>'].join('\n'),
        'apps/docs/src/content/docs/page.mdx': ["import A from './a.astro';", "export const b = await import(`./${'b'}.js`);", '', 'Prose that says import(it) is not code.'].join('\n'),
      });
      assert.deepEqual(computedImports(repo, [...siteCode(repo), ...buildTools(repo)]), [
        'apps/docs/src/components/Faces.astro:2: import(Astro.props.path)',
        'apps/docs/src/components/Faces.astro:7: import(name)',
        "apps/docs/src/content/docs/page.mdx:2: import(`./${'b'}.js`)",
        'packages/tools/src/font-faces.js:6: import(name)',
        'packages/tools/src/font-faces.js:7: import(`../../tokens-build/src/${system}.js`)',
        "packages/tools/src/font-faces.js:8: import(dir + '/fonts.js')",
        'packages/tools/src/font-faces.js:9: require(name)',
      ]);
    });

    /**
     * The computed imports of this repository that load no file of packages/tools or packages/tokens-build, so hide
     * none from buildTools(), by file and call (not line, which moves), each with where it loads from.
     */
    const ELSEWHERE = new Map([
      ["apps/docs/src/components/frame/Search.astro: import(/* @vite-ignore */ `${base.replace(/\\/$/, '')}/pagefind/pagefind.js`)", 'the search index of the built site, in the reader’s browser'],
      ['packages/studio/src/sheet-node.js: import(pathToFileURL(path.join(mcuRoot, file)).href)', 'a leaf module of @material/material-color-utilities, whose `exports` block a deep specifier'],
      ['packages/tokens-build/src/mcu.js: import(pathToFileURL(path.join(root, p)).href)', 'a leaf module of @material/material-color-utilities, whose `exports` block a deep specifier'],
      ['packages/web/src/links/node/cli.js: import(pathToFileURL(file).href)', 'the config its command line is given (the docs’ links.config.mjs, itself a source)'],
    ]);

    test('in this repository: no file the walk reads imports a specifier computed when it runs, but those that load no tooling', () => {
      const repo = path.resolve(import.meta.dirname, '../../..');
      const found = computedImports(repo, [...siteCode(repo), ...buildTools(repo)]);
      const key = (hit) => hit.replace(/:\d+: /, ': ');
      assert.deepEqual(found.filter((hit) => !ELSEWHERE.has(key(hit))), [], 'write the specifier out, so that buildTools() follows it');
      assert.deepEqual([...ELSEWHERE.keys()].filter((each) => !found.some((hit) => key(hit) === each)), [], 'no longer in the repository: take it out of ELSEWHERE');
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
