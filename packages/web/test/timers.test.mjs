// The lint rule `tanrei/timers` (lint/timers.js): a component starts no timer, frame callback or microtask of its own,
// but waits through the primitive that owns the moment (src/primitives/), and the sites written before the rule are the
// lines of lint/timers.allowlist, a list that only shrinks.
//
// Held here, by running oxlint as `pnpm --filter @tanrei/web lint` does:
//   - the components make exactly the sites the list holds: a site more is refused, and so is a line no site matches;
//   - every line names a file that is linted and a call the rule refuses;
//   - the package's config refuses a timer in a file the list holds nothing for, and holds nothing against the
//     primitives, which own these moments;
//   - a timer is refused in every form (a global call, on any receiver, handed on as a value, destructured), each time
//     with a message that names the primitive and says why; a feature check, a type, a cancel and a local name of
//     the same spelling are not refused, and waiting through the primitives passes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { TIMERS } from '../lint/timers.js';
import { tempDir } from '../../tools/src/test-tmp.js';
import { fileOf, fixture as lintFixture, lint, lintPackage, pkg } from './oxlint.js';

const ALLOWLIST = path.join(pkg, 'lint/timers.allowlist');

/** Components of a test's own, linted by this rule alone with an allowlist of their own. */
const fixture = (sources, allowlist = '') => lintFixture('timers', sources, { allowlist });

/** Each diagnostic as `<file>:<line> <the call named>`, the stale ones as `<file> stale: …`. */
const summary = (diagnostics, root) =>
  diagnostics
    .map((d) => {
      const file = fileOf(d, root);
      const stale = d.message.includes('than this file makes');
      return stale ? `${file} stale: ${d.message.match(/`[^`]+` in `[^`]+`/)[0]}` : `${file}:${d.labels[0].span.line} ${d.message.match(/calls `(\w+)`/)[1]}`;
    })
    .sort();

const DIRECT = `import { LitElement } from 'lit';
export class TanreiThing extends LitElement {
  wait(list: HTMLElement) {
    setTimeout(() => this.requestUpdate(), 100);
    const tick = window.setInterval(() => list.scrollBy(0, 1), 16);
    requestAnimationFrame(() => requestAnimationFrame(() => this.place()));
    this.ownerDocument.defaultView?.requestIdleCallback(() => this.place());
    queueMicrotask(() => this.place());
    const frame = new Promise(requestAnimationFrame);
    const { setTimeout: later } = globalThis;
    const next = globalThis['queueMicrotask'];
    return [tick, frame, later, next];
  }
  place() {}
}
`;

const NOT_STARTED = `import { LitElement } from 'lit';
let warm: ReturnType<typeof setTimeout> | undefined;
const frames = typeof requestAnimationFrame === 'function';
export class TanreiThing extends LitElement {
  private timer: ReturnType<typeof setInterval> | undefined;
  stop() {
    clearTimeout(warm);
    clearInterval(this.timer);
    cancelAnimationFrame(0);
    return frames;
  }
  run(setTimeout: (done: () => void) => void, queueMicrotask = (done: () => void) => done()) {
    setTimeout(() => queueMicrotask(() => this.stop()));
  }
}
`;

const THROUGH_THE_PRIMITIVES = `import { LitElement } from 'lit';
import { readInPhase } from '../../primitives/read-phase.js';
import { readTogether } from '../../primitives/read-together.js';
import { AppearController, afterFirstPaint, afterTwoFrames, startFromNextFrame } from '../../primitives/motion.js';
import { ShowDelay } from '../../primitives/show-delay.js';
export class TanreiThing extends LitElement {
  private readonly appear = new AppearController(this, { surface: () => null });
  private readonly delay = new ShowDelay(this as never, () => this.requestUpdate());
  override willUpdate() {
    readTogether(() => {
      const shown = this.isConnected;
      return () => this.toggleAttribute('shown', shown);
    });
  }
  override updated() {
    readInPhase(this, () => () => this.place());
    afterTwoFrames(() => this.place());
    void afterFirstPaint().then(() => startFromNextFrame(this.getAnimations()));
  }
  async close() {
    await this.appear.exit();
  }
  place() {
    this.delay.start();
  }
}
`;

test('the components make exactly the sites lint/timers.allowlist holds: no site more, and no line no site matches', () => {
  const { report, diagnostics } = lintPackage();
  assert.ok(report.number_of_files > 300, `oxlint linted ${report.number_of_files} files of src`);
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(timers)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('every line of the allowlist is "<file> <where> <call>" and names a component module that is linted', () => {
  const lines = fs
    .readFileSync(ALLOWLIST, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  assert.ok(lines.length > 0);
  const problems = [];
  for (const line of lines) {
    const [file, where, call, ...rest] = line.split(/\s+/);
    if (rest.length || !call) problems.push(`not three fields: ${line}`);
    else if (!TIMERS.has(call)) problems.push(`not a call the rule refuses: ${line}`);
    else if (file.endsWith('.test.ts') || !fs.existsSync(path.join(pkg, 'src/components', file))) problems.push(`names no linted file: ${line}`);
    else if (!where) problems.push(`no place: ${line}`);
  }
  assert.deepEqual(problems, []);
});

test("the package's config refuses a timer in a file the allowlist holds nothing for", () => {
  const dir = tempDir('timers-config');
  const file = path.join(dir, 'thing.ts');
  fs.writeFileSync(file, 'export const later = (done: () => void) => setTimeout(done, 0);\n');
  const { status, diagnostics } = lint([file]);
  assert.equal(status, 1);
  assert.deepEqual(
    diagnostics.map((d) => d.code),
    ['tanrei(timers)'],
  );
});

test('the primitives are linted and not held: they own the frames and the timers', () => {
  const { diagnostics } = lint(['src/primitives']);
  for (const [file, call] of [
    ['motion.ts', 'requestAnimationFrame('],
    ['read-phase.ts', 'requestAnimationFrame('],
    ['read-together.ts', 'queueMicrotask('],
    ['show-delay.ts', 'setTimeout('],
  ])
    assert.ok(fs.readFileSync(path.join(pkg, 'src/primitives', file), 'utf8').includes(call), `src/primitives/${file} calls ${call}`);
  assert.deepEqual(diagnostics.filter((d) => d.code === 'tanrei(timers)'), []);
});

test('a timer is refused in every form, on any receiver, with a message that names the primitive and why', () => {
  const { root, run } = fixture({ 'thing/thing.ts': DIRECT });
  const { status, diagnostics } = run();
  assert.equal(status, 1);
  assert.deepEqual(summary(diagnostics, root), [
    'thing/thing.ts:10 setTimeout',
    'thing/thing.ts:11 queueMicrotask',
    'thing/thing.ts:4 setTimeout',
    'thing/thing.ts:5 setInterval',
    'thing/thing.ts:6 requestAnimationFrame',
    'thing/thing.ts:6 requestAnimationFrame',
    'thing/thing.ts:7 requestIdleCallback',
    'thing/thing.ts:8 queueMicrotask',
    'thing/thing.ts:9 requestAnimationFrame',
  ]);
  for (const { message } of diagnostics) {
    assert.match(message, /patches over an ordering problem/);
    assert.match(message, /first-frame and timing tests flaky/);
    assert.match(message, /Use the primitive that owns the moment/);
    assert.match(message, /src\/primitives\//);
    assert.match(message, /only shrinks/);
  }
  const named = (call) => diagnostics.find((d) => d.message.includes(`calls \`${call}\``)).message;
  assert.match(named('requestAnimationFrame'), /readInPhase\(/);
  assert.match(named('setTimeout'), /ShowDelay/);
  assert.match(named('queueMicrotask'), /readTogether\(/);
});

test('a feature check, a type, a cancel and a name bound in the module are not refused', () => {
  const { run } = fixture({ 'thing/thing.ts': NOT_STARTED });
  const { status, diagnostics } = run();
  assert.deepEqual(diagnostics, []);
  assert.equal(status, 0);
});

test('waiting through the primitives passes', () => {
  const { run } = fixture({ 'thing/thing.ts': THROUGH_THE_PRIMITIVES });
  const { status, diagnostics } = run();
  assert.deepEqual(diagnostics, []);
  assert.equal(status, 0);
});

test('the allowlist: a listed site passes, a site more of the same is refused, and a line no site matches is refused', () => {
  const source = `export class TanreiThing extends HTMLElement {
  later() {
    setTimeout(() => this.other(), 0);
    window.setTimeout(() => this.other(), 0);
  }
  other() {
    return 0;
  }
}
`;
  const listed = (lines) => fixture({ 'thing/thing.ts': source }, lines.join('\n'));
  const exact = listed(['thing/thing.ts TanreiThing.later setTimeout', 'thing/thing.ts TanreiThing.later setTimeout']).run();
  assert.deepEqual(exact.diagnostics, []);

  const short = listed(['# a comment', 'thing/thing.ts TanreiThing.later setTimeout']);
  assert.deepEqual(summary(short.run().diagnostics, short.root), ['thing/thing.ts:3 setTimeout']);

  const stale = listed(['thing/thing.ts TanreiThing.later setTimeout', 'thing/thing.ts TanreiThing.later setTimeout', 'thing/thing.ts TanreiThing.other requestAnimationFrame']);
  assert.deepEqual(summary(stale.run().diagnostics, stale.root), ['thing/thing.ts stale: `requestAnimationFrame` in `TanreiThing.other`']);

  // A line is the place it names: the same call listed for another member does not hold it.
  const elsewhere = listed(['thing/thing.ts TanreiThing.other setTimeout', 'thing/thing.ts TanreiThing.other setTimeout']);
  assert.deepEqual(summary(elsewhere.run().diagnostics, elsewhere.root), ['thing/thing.ts stale: `setTimeout` in `TanreiThing.other`', 'thing/thing.ts:3 setTimeout', 'thing/thing.ts:4 setTimeout']);
});
