// `feature-map <component>`: what it prints for two components of the repository as it is, that it stays small, that
// its offsets point where they say, and that a name with no spec is refused with a message that says so.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CONFIG, REPO_ROOT, loadSpecs } from '../src/conventions.js';
import { FEATURE_MAP_CAP, featureMap, renderFeatureMap, sections } from '../src/feature-map.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/cli.js');
const specs = loadSpecs();
const maps = Object.fromEntries(['menu', 'button'].map((name) => [name, featureMap(name, { specs })]));

for (const [name, map] of Object.entries(maps)) {
  const { spec } = specs.find(({ spec: each }) => each.name === name);
  const text = renderFeatureMap(map);

  test(`${name}: the printed map is under ${FEATURE_MAP_CAP} bytes`, () => {
    assert.ok(Buffer.byteLength(text, 'utf8') <= FEATURE_MAP_CAP, `${Buffer.byteLength(text, 'utf8')} bytes`);
  });

  test(`${name}: the public surface is the spec's`, () => {
    assert.match(text, new RegExp(`^# ${spec.title} \\(${name}\\) — specs/${name}\\.spec\\.json$`, 'm'));
    assert.ok(text.includes(`role ${spec.accessibility.role}`));
    for (const prop of spec.props) assert.match(text, new RegExp(`(?:props: |· )${prop.name}[:=]`), prop.name);
    for (const event of spec.events ?? []) assert.ok(text.includes(event.name), event.name);
    for (const state of spec.states) assert.ok(map.surface.states.includes(state), state);
    assert.ok(text.includes(`<${spec.platforms.web.name}> parts `), 'the web element, from the manifest');
  });

  test(`${name}: every requirement is under exactly one topic`, () => {
    const listed = map.requirements.flatMap((group) => group.requirements.map((r) => r.id));
    assert.deepEqual([...listed].sort(), spec.behavior.map((r) => r.id).sort());
    for (const id of listed) assert.match(text, new RegExp(`\\b${id}\\b\\*?(?= |$)`, 'm'), id);
  });

  test(`${name}: its comp tokens, files per platform and status`, () => {
    assert.ok(text.includes(`## Tokens: ${CONFIG.namespace}.${spec.tokens} (`));
    assert.ok(map.tokens.count > 0);
    for (const platform of CONFIG.platforms) {
      const row = map.files.find((f) => f.platform === platform);
      assert.equal(row.status, spec.platforms[platform].status, platform);
      assert.match(text, new RegExp(`^${platform} ${spec.platforms[platform].status}\\b`, 'm'), platform);
    }
    assert.ok(text.includes(`packages/web/src/components/${name}/ ${name}.ts`), 'the web implementation');
  });

  test(`${name}: each section it points to starts at the offset it gives`, () => {
    assert.ok(map.docs.length > 0);
    for (const doc of map.docs) {
      const bytes = fs.readFileSync(path.join(REPO_ROOT, doc.file));
      const section = bytes.subarray(doc.offset, doc.offset + doc.bytes).toString('utf8');
      assert.ok(section.startsWith(`${'#'.repeat(section.indexOf(' '))} ${doc.heading}`), `${doc.file} @${doc.offset}`);
      const lines = bytes.toString('utf8').split('\n');
      assert.ok(lines[doc.lines[0] - 1].endsWith(doc.heading), `${doc.file} L${doc.lines[0]}`);
    }
  });

  test(`${name}: the commands that verify it`, () => {
    const browser = map.commands.find((c) => c.startsWith('pnpm --filter @tanrei/web exec playwright test '));
    assert.ok(browser, 'the Playwright run');
    for (const engine of ['chromium', 'firefox', 'webkit']) assert.ok(browser.includes(`--project=${engine}`), engine);
    assert.ok(browser.includes(`src/components/${name}/${name}.test.ts`));
    assert.ok(map.commands.includes(`TANREI_HARSH=1 ${browser}`), 'harsh mode');
    assert.ok(map.commands.includes(`TANREI_HARSH=1 TANREI_HARSH_PRESS_HOLD=0 ${browser}`), 'harsh mode, press-hold at its own length');
    assert.ok(map.commands.includes(`pnpm --filter @tanrei/web exec oxlint --deny-warnings src/components/${name}`), 'the lint');
    assert.ok(map.commands.some((c) => c.includes('run-node-tests.js')), 'node tests that name it');
    assert.ok(text.includes('TANREI_HARSH=1 <the playwright run above>'));
  });
}

test('menu: what only the menu has', () => {
  const text = renderFeatureMap(maps.menu);
  for (const piece of ['<tanrei-menu-item> parts container', 'item submenu:', 'prop trigger: MNU-2', 'packages/web/IMPLEMENTATION.md L', '`<tanrei-menu>`', 'unselected|selected|current|destructive|expanded: {container,']) {
    assert.ok(text.includes(piece), piece);
  }
  // Not the menubar or the FAB menu, whose names start alike.
  assert.ok(!maps.menu.docs.some((d) => /tanrei-(menubar|fab-menu)>/.test(d.heading) && !d.heading.includes('<tanrei-menu>')));
});

test('button: what only the button has', () => {
  const text = renderFeatureMap(maps.button);
  for (const piece of ['slots: default icon', 'prop toggle: BTN-', 'filled|tonal|elevated|outlined|text:', 'web-only confirming']) assert.ok(text.includes(piece), piece);
});

test('the requirements are cut to fit, or listed by id when the room is too small', () => {
  const roomy = renderFeatureMap(maps.button, { cap: 64 * 1024 });
  assert.match(roomy, /^ {2}BTN-1\*? \S/m, 'one line each when there is room');
  const tight = renderFeatureMap(maps.button, { cap: 1024 });
  assert.match(tight, /^prop toggle: BTN-\d+/m, 'ids per topic when there is not');
});

test('the sections of a Markdown file: fences skipped, each up to the next heading of its level or above', () => {
  const text = '# A\nx\n## B\n```\n# not a heading\n```\n### C\ny\n## D\n';
  const found = sections(text);
  assert.deepEqual(found.map((s) => [s.title, s.line, s.endLine]), [['A', 1, 10], ['B', 3, 8], ['C', 7, 8], ['D', 9, 10]]);
  for (const s of found) assert.ok(Buffer.from(text).subarray(s.byte, s.byte + s.bytes).toString().startsWith(`${'#'.repeat(s.level)} ${s.title}`));
});

test('an unknown component is refused with a message that names it', () => {
  assert.throws(() => featureMap('no-such-component', { specs }), /no component "no-such-component": specs\/no-such-component\.spec\.json does not exist/);
  assert.throws(() => featureMap('men', { specs }), /did you mean .*\bmenu\b/);
  const run = spawnSync(process.execPath, [CLI, 'feature-map', 'no-such-component'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no component "no-such-component"/);
  assert.equal(run.stdout, '');
});

test('the command prints the map, and --json the same map as data', () => {
  const printed = execFileSync(process.execPath, [CLI, 'feature-map', 'menu'], { encoding: 'utf8' });
  assert.equal(printed, `${renderFeatureMap(maps.menu)}\n`);
  const json = JSON.parse(execFileSync(process.execPath, [CLI, 'feature-map', 'menu', '--json'], { encoding: 'utf8' }));
  assert.deepEqual(json, JSON.parse(JSON.stringify(maps.menu)));
});
