// `verify:component <component>`: the plan it builds for a component of the repository as it is, and, with a runner
// that only pretends to run each step, that it runs the steps in order, stops at the first that fails, records each
// step's command, exit code, duration, engines, counts and failure files in evidence.json, and draws the contact sheet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { CONFIG, loadSpecs } from '../src/conventions.js';
import { featureMap } from '../src/feature-map.js';
import { ENGINES, WORKERS, decodePng, encodePng, inNodeScript, nodeCounts, planVerify, propertyTests, runVerify } from '../src/verify-component.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after);
const specs = loadSpecs();
const menu = featureMap('menu', { specs });
const scope = CONFIG.packages.npmScope;

test('menu: the steps, in order, from its feature map', () => {
  const plan = planVerify('menu', { map: menu, baselineHost: true });
  const ids = plan.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ['build', 'lint']);
  const nodeSteps = ids.filter((id) => id.startsWith('node:'));
  const run = menu.nodeTests.filter((f) => !f.startsWith('packages/studio/test/browser/'));
  assert.deepEqual(nodeSteps, [...new Set(run.map((f) => `node:${f.split('/')[1]}`))]);
  const skipped = plan.filter((s) => s.skip);
  assert.deepEqual(ids.slice(2 + nodeSteps.length, ids.length - skipped.length), ['browser', 'snapshots', 'harsh', 'property:property-anchored-surfaces', 'axe']);
  // Studio's browser tests build the app first (`pnpm test:browser`): they are listed, with why, and not run as node tests.
  assert.deepEqual(skipped.map((s) => s.command), menu.nodeTests.filter((f) => f.startsWith('packages/studio/test/browser/')));

  const step = Object.fromEntries(plan.map((s) => [s.id, s]));
  assert.equal(step.build.command, `pnpm exec turbo run build --filter=${scope}/web --filter=${scope}/web-showcase`);
  assert.equal(step.lint.command, '(cd packages/web && pnpm exec oxlint --deny-warnings src/components/menu)');
  for (const id of nodeSteps) assert.match(step[id].command, /run-node-tests\.js test\//);
  const files = 'src/components/menu/menu.test.ts src/components/menu/menu.perf.test.ts';
  const three = ENGINES.map((e) => `--project=${e}`).join(' ');
  assert.equal(step.browser.command, `(cd packages/web && pnpm exec playwright test ${files} ${three} --workers=${WORKERS} --grep-invert 'snapshot: ')`);
  assert.deepEqual(step.browser.engines, ENGINES);
  assert.equal(step.harsh.command, `(cd packages/web && TANREI_HARSH=1 pnpm exec playwright test ${files} ${three} --workers=${WORKERS} --grep-invert 'snapshot: ')`);
  assert.deepEqual(step.harsh.env, { TANREI_HARSH: '1' });
  assert.deepEqual(step.snapshots.engines, ['chromium'], 'the baselines are compared in Chromium only');
  assert.equal(step.snapshots.gating, true, 'on the machine the baselines are recorded on, a snapshot failure stops the run');
  assert.match(step['property:property-anchored-surfaces'].command, /src\/property-anchored-surfaces\.test\.ts .*--grep '\\\(menu, '/);
  assert.match(step.axe.command, /menu\.test\.ts --project=chromium --project=firefox --project=webkit --workers=2 --grep '\\baxe\\b'\)$/);
  assert.ok(!step.axe.command.includes('perf.test.ts'), 'only the files that have an axe test');
});

test('--fast runs every browser step in Chromium only; elsewhere than Linux x86_64 the snapshot step does not stop the run', () => {
  const plan = planVerify('menu', { map: menu, fast: true, baselineHost: false });
  for (const s of plan.filter((each) => each.playwright)) {
    assert.deepEqual(s.engines, ['chromium'], s.id);
    assert.ok(!/--project=(firefox|webkit)/.test(s.command), s.id);
  }
  assert.equal(plan.find((s) => s.id === 'snapshots').gating, false);
});

test('the property test file is found by its COMPONENTS list, and only for a component it lists', () => {
  assert.deepEqual(propertyTests('menu'), [{ file: 'src/property-anchored-surfaces.test.ts', grep: '\\(menu, ' }]);
  assert.deepEqual(propertyTests('button'), []);
  const plan = planVerify('button', { map: featureMap('button', { specs }), baselineHost: true });
  assert.ok(!plan.some((s) => s.id.startsWith('property:')));
});

test("a node test is one its package's node test script runs", () => {
  const root = path.resolve(import.meta.dirname, '../../..');
  assert.equal(inNodeScript(root, 'packages/studio/test/browser/page.test.js'), false, 'studio: "test/*.test.js" only');
  assert.equal(inNodeScript(root, 'packages/web/test/filed-selectors.test.mjs'), true);
  assert.equal(inNodeScript(root, 'packages/tools/test/feature-map.test.js'), true, 'tools: no pattern, every test file');
});

test('an unknown component is refused with what exists', () => {
  assert.throws(() => planVerify('no-such-thing'), /no component "no-such-thing"/);
});

test('node --test summaries are counted, TAP and spec alike', () => {
  assert.deepEqual(nodeCounts('ok 1 - a\n# tests 3\n# pass 2\n# fail 1\n# skipped 0\n# todo 1\n'), { passed: 2, failed: 1, flaky: 0, skipped: 1 });
  assert.deepEqual(nodeCounts('✔ a\nℹ tests 4\nℹ pass 4\nℹ fail 0\n'), { passed: 4, failed: 0, flaky: 0, skipped: 0 });
  assert.equal(nodeCounts('no summary'), null);
});

/** A small PNG of one colour. */
const png = (width, height, rgba) => {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(rgba, i * 4);
  return encodePng({ width, height, data });
};

/** A plan of a fake component whose files exist only in `root`: build, a node step, the browser and snapshot steps, axe. */
function fakePlan(root) {
  fs.mkdirSync(path.join(root, 'packages/web/snapshots/thing'), { recursive: true });
  fs.writeFileSync(path.join(root, 'packages/web/snapshots/thing/plain.png'), png(40, 20, [0, 0, 255, 255]));
  fs.writeFileSync(path.join(root, 'packages/web/snapshots/thing/wide.png'), png(80, 20, [0, 255, 0, 255]));
  for (const dir of ['packages/web', 'packages/tools']) fs.mkdirSync(path.join(root, dir), { recursive: true });
  const map = {
    files: [{ platform: 'web', files: ['packages/web/src/components/thing/thing.ts', 'packages/web/src/components/thing/thing.test.ts'], snapshots: { dir: 'packages/web/snapshots/thing/', count: 2 } }],
    nodeTests: ['packages/tools/test/thing.test.js'],
  };
  return planVerify('thing', { map, root, baselineHost: false });
}

/** A Playwright JSON report with the given results, each `[title, project, status]`. */
function report(results) {
  const stats = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
  for (const [, , status] of results) stats[status]++;
  return { stats, suites: [{ title: 'thing.test.ts', specs: [], suites: [{ title: 'fixtures', specs: results.map(([title, projectName, status]) => ({ title, tests: [{ projectName, status }] })) }] }] };
}

/** A runner that runs nothing: it answers each step as `answers[id]` says, writing what Playwright would have written. */
function fakeRunner(answers, ran) {
  let clock = 0;
  return {
    now: () => (clock += 1000),
    runner: async ({ argv, cwd, env, step }) => {
      ran.push({ id: step.id, argv, cwd, env });
      const answer = answers[step.id] ?? { exitCode: 0 };
      if (step.playwright) {
        const output = argv.find((a) => a.startsWith('--output=')).slice('--output='.length);
        fs.writeFileSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify(report(answer.results ?? [['a test', 'chromium', 'expected']])));
        for (const [file, bytes] of Object.entries(answer.writes ?? {})) {
          fs.mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
          fs.writeFileSync(path.join(output, file), bytes);
        }
      }
      return { exitCode: answer.exitCode, output: answer.output ?? '' };
    },
  };
}

test('a run that passes: every step in order, its evidence, and a contact sheet with the failed fixture framed', async () => {
  const root = tempDir('verify-pass');
  const plan = fakePlan(root);
  const ran = [];
  const actual = png(40, 20, [255, 255, 0, 255]);
  const { runner, now } = fakeRunner(
    {
      'node:tools': { exitCode: 0, output: '# tests 5\n# pass 5\n# fail 0\n' },
      // Not on the machine the baselines are recorded on: a snapshot failure is recorded, and the run goes on.
      snapshots: { exitCode: 1, results: [['snapshot: plain', 'chromium', 'unexpected'], ['snapshot: wide', 'chromium', 'expected']], writes: { 'thing-fixtures/thing/plain-actual.png': actual, 'thing-fixtures/thing/plain-diff.png': actual } },
    },
    ran,
  );
  const evidence = await runVerify('thing', plan, { root, runner, now, log: () => {} });
  assert.deepEqual(ran.map((r) => r.id), plan.map((s) => s.id));
  assert.equal(evidence.ok, true);
  assert.equal(evidence.failedAt, null);
  assert.deepEqual(evidence.notRun, []);
  const written = JSON.parse(fs.readFileSync(path.join(root, 'verify/thing/evidence.json'), 'utf8'));
  assert.deepEqual(written, evidence);

  const step = Object.fromEntries(evidence.steps.map((s) => [s.id, s]));
  for (const s of evidence.steps) {
    assert.equal(s.durationMs, 1000, s.id);
    assert.equal(typeof s.command, 'string');
  }
  assert.deepEqual(step['node:tools'].counts, { passed: 5, failed: 0, flaky: 0, skipped: 0 });
  assert.equal(step.build.counts, null);
  assert.deepEqual(step.browser.counts, { passed: 1, failed: 0, flaky: 0, skipped: 0 });
  assert.deepEqual(step.browser.engines, ENGINES);
  assert.equal(step.snapshots.ok, false);
  assert.equal(step.snapshots.gating, false);
  assert.match(step.snapshots.why, /Linux x86_64/);
  assert.deepEqual(step.snapshots.artifacts, ['verify/thing/snapshots/test-results/thing-fixtures/thing/plain-actual.png', 'verify/thing/snapshots/test-results/thing-fixtures/thing/plain-diff.png']);
  // The browser steps write their JSON report and their output into the step's own folder.
  const browserRun = ran.find((r) => r.id === 'browser');
  assert.equal(browserRun.env.PLAYWRIGHT_JSON_OUTPUT_FILE, path.join(root, 'verify/thing/browser/report.json'));
  assert.ok(browserRun.argv.includes('--reporter=list,json'));
  assert.equal(browserRun.cwd, path.join(root, 'packages/web'));
  assert.equal(ran.find((r) => r.id === 'harsh').env.TANREI_HARSH, '1');

  const sheet = evidence.contactSheet;
  assert.equal(sheet.path, 'verify/thing/contact-sheet.png');
  assert.deepEqual(sheet.tiles.map((t) => [t.fixture, t.status, t.source]), [['plain', 'unexpected', 'actual'], ['wide', 'expected', 'baseline']]);
  const picture = decodePng(fs.readFileSync(path.join(root, sheet.path)));
  const at = (x, y) => [...picture.data.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 4)];
  const [plain, wide] = sheet.tiles;
  assert.deepEqual(at(plain.x + 1, plain.y + 1), [0xd0, 0x20, 0x20, 0xff], 'a failed fixture is framed in red');
  assert.deepEqual(at(plain.x + 10, plain.y + 8), [255, 255, 0, 255], 'and shows its actual picture');
  assert.deepEqual(at(wide.x + 10, wide.y + 8), [0, 255, 0, 255], 'a passed one shows the baseline it matched');
  assert.equal(wide.width, 80 / 2 + 12, 'at half size, in its frame');
});

test('a run that fails stops there: the failed step is recorded with its counts and files, the rest as not run', async () => {
  const root = tempDir('verify-fail');
  const plan = fakePlan(root);
  const ran = [];
  const { runner, now } = fakeRunner(
    { browser: { exitCode: 1, results: [['a', 'chromium', 'expected'], ['b', 'firefox', 'unexpected'], ['c', 'webkit', 'flaky']], writes: { 'b-firefox/error-context.md': 'what the page held' } } },
    ran,
  );
  const evidence = await runVerify('thing', plan, { root, runner, now, log: () => {} });
  assert.equal(evidence.ok, false);
  assert.equal(evidence.failedAt, 'browser');
  assert.deepEqual(ran.map((r) => r.id), ['build', 'lint', 'node:tools', 'browser']);
  const browser = evidence.steps.at(-1);
  assert.equal(browser.exitCode, 1);
  assert.deepEqual(browser.counts, { passed: 1, failed: 1, flaky: 1, skipped: 0 });
  assert.deepEqual(browser.artifacts, ['verify/thing/browser/test-results/b-firefox/error-context.md']);
  assert.deepEqual(evidence.notRun.map((s) => s.id), ['snapshots', 'harsh', 'axe'].filter((id) => plan.some((s) => s.id === id)));
  assert.equal(evidence.contactSheet.path, null);
  assert.match(evidence.contactSheet.note, /no snapshot step ran/);
});

test('a flaky test fails its step though Playwright exits 0', async () => {
  const root = tempDir('verify-flaky');
  const plan = fakePlan(root);
  const { runner, now } = fakeRunner({ browser: { exitCode: 0, results: [['a', 'webkit', 'flaky']] } }, []);
  const evidence = await runVerify('thing', plan, { root, runner, now, log: () => {} });
  assert.equal(evidence.failedAt, 'browser');
});

test('a node step that exits 0 with a failure in its summary is failed', async () => {
  const root = tempDir('verify-node');
  const plan = fakePlan(root);
  const { runner, now } = fakeRunner({ 'node:tools': { exitCode: 0, output: '# pass 3\n# fail 1\n' } }, []);
  const evidence = await runVerify('thing', plan, { root, runner, now, log: () => {} });
  assert.equal(evidence.failedAt, 'node:tools');
});
