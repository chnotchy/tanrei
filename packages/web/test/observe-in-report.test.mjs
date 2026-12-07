// The lint rule `tanrei/observe-in-report` (lint/observe-in-report.js): what runs in a resize observer's report gives
// no element to a resize observer there that the frame cannot deliver — nothing at all in an observer's own report,
// and not the root element in the frame's read phase — and the sites written before the rule are the lines of
// lint/observe-in-report.allowlist, a list that only shrinks.
//
// Held here, by running oxlint as `pnpm --filter @tanrei/web lint` does:
//   - the package makes exactly the sites the list holds, and every line names a linted file and a call the rule reads;
//   - both forms `FollowController` once took are refused, each with its path from the report: the root element
//     observed again in the read phase's write, and an element observed through a callback a report runs now; the form
//     that observes in the next frame callback, and keeps the root element observed, passes;
//   - an observe is refused however the report reaches it (a callback written in place, a method, a field, a bound
//     method, a function of the module, a static member, a callback run now, a resize watch's report and `resume()`,
//     a report handler of the first observer), with a message that says why and what to do instead;
//   - what runs later (a frame callback, a timer, a promise, a listener, a turn's read, the next phase), another kind
//     of observer, a resize watch's `watch()`, an observe outside any report, a branch a fixed argument does not take,
//     and an element other than the root observed in the read phase are not refused.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileOf, fixture as lintFixture, lintPackage, pkg } from './oxlint.js';

const ALLOWLIST = path.join(pkg, 'lint/observe-in-report.allowlist');

/** Components of a test's own, linted by this rule alone with an allowlist of their own. */
const fixture = (sources, allowlist = '') => lintFixture('observe-in-report', sources, { allowlist });

/** Which report a diagnostic speaks of: `own` (an observer's own report), `root` (the read phase), or `stale`. */
const kind = (message) => (message.includes("in a resize observer's report") ? 'own' : message.includes('root element to a resize observer') ? 'root' : message.includes('than this file makes') ? 'stale' : message);

/** Each diagnostic as `<file>:<line> <kind> <path>`, the stale ones as `<file> stale: …`. */
const summary = (diagnostics, root) =>
  diagnostics
    .map((d) => {
      const file = fileOf(d, root);
      if (kind(d.message) === 'stale') return `${file} stale: ${d.message.match(/`[^`]+` in `[^`]+`/)[0]}`;
      return `${file}:${d.labels[0].span.line} ${kind(d.message)} ${d.message.match(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)\. A frame/)[1]}`;
    })
    .sort();

/** Each diagnostic of `sources`, linted by the rule alone with no allowlist. */
const refused = (sources) => {
  const { root, run } = fixture(sources);
  return summary(run().diagnostics, root);
};

// The two forms `FollowController` (src/primitives/follow.ts) once took. A check in the read phase's write, or in its
// own report through `holdSized`, found what it follows changed, let go of everything and watched it all again: the
// root element observed again in the round that had just delivered it, and the surface in a report of any round.
const LET_GO_AND_WATCH_AGAIN = `import { readInPhase } from '../../primitives/read-phase.js';
export class Follow {
  private resizes: ResizeObserver | null = null;
  private reobserve = 0;
  private sized: Element[] = [];
  start() {
    this.resizes = new ResizeObserver(this.onResize);
    this.watch();
    readInPhase(this, this.phaseStep);
  }
  private readonly phaseStep = () => {
    const changed = this.sized.length > 0;
    return () => {
      if (changed) this.run();
    };
  };
  private run() {
    this.unwatch();
    this.watch();
  }
  private now() {
    this.run();
  }
  private watch() {
    this.resizes?.observe(document.documentElement);
    for (const element of this.sized) this.resizes?.observe(element);
  }
  private unwatch() {
    this.resizes?.disconnect();
  }
  private readonly onResize = (entries: ResizeObserverEntry[]) => {
    if (entries.length) this.holdSized(() => this.now());
  };
  holdSized(during?: () => void) {
    for (const element of this.sized) this.resizes?.unobserve(element);
    during?.();
    if (this.reobserve) return;
    this.reobserve = requestAnimationFrame(() => {
      this.reobserve = 0;
      for (const element of this.sized) this.resizes?.observe(element);
    });
  }
}
`;

// The form it takes now: watched anew with the observer's own observations kept (`watch(…, false)`), and what is
// newly watched given to the observer in the next frame callback.
const OBSERVE_LATER = `import { readInPhase } from '../../primitives/read-phase.js';
export class Follow {
  private resizes: ResizeObserver | null = null;
  private reobserve = 0;
  private sized: Element[] = [];
  private readonly toObserve = new Set<Element>();
  start() {
    this.resizes = new ResizeObserver(this.onResize);
    this.watch();
    readInPhase(this, this.phaseStep);
  }
  private readonly phaseStep = () => () => this.run();
  private run() {
    this.rewatch([...this.sized]);
  }
  private rewatch(sized: Element[]) {
    const before = new Set(this.sized);
    this.unwatch(false);
    for (const element of before) if (!sized.includes(element)) this.resizes?.unobserve(element);
    this.watch(sized, false);
    this.observeLater(sized.filter((element) => !before.has(element)));
  }
  private observeLater(elements: Element[]) {
    for (const element of elements) this.toObserve.add(element);
    if (this.reobserve) return;
    this.reobserve = requestAnimationFrame(() => {
      this.reobserve = 0;
      for (const element of this.toObserve) this.resizes?.observe(element);
      this.toObserve.clear();
    });
  }
  private watch(sized = [...this.sized], observe = true) {
    this.sized = sized;
    if (observe) {
      this.resizes?.observe(document.documentElement);
      for (const element of sized) this.resizes?.observe(element);
    }
  }
  private unwatch(sizes = true) {
    if (sizes) this.resizes?.disconnect();
  }
  private readonly onResize = () => this.run();
}
`;

test('the package makes exactly the sites lint/observe-in-report.allowlist holds: no site more, and no line no site matches', () => {
  const { report, diagnostics } = lintPackage();
  assert.ok(report.number_of_files > 300, `oxlint linted ${report.number_of_files} files of src`);
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(observe-in-report)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('every line of the allowlist is "<file> <where> <call>" and names a module of src/ that is linted', () => {
  const lines = fs
    .readFileSync(ALLOWLIST, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  const problems = [];
  for (const line of lines) {
    const [file, where, call, ...rest] = line.split(/\s+/);
    if (rest.length || !call) problems.push(`not three fields: ${line}`);
    else if (call !== 'observe' && call !== 'resume') problems.push(`not a call the rule reads: ${line}`);
    else if (file.endsWith('.test.ts') || file.startsWith('generated/') || !fs.existsSync(path.join(pkg, 'src', file))) problems.push(`names no linted file: ${line}`);
    else if (!where) problems.push(`no place: ${line}`);
  }
  assert.deepEqual(problems, []);
});

test('letting go and observing again in a report is refused in both forms it took, each with its path from the report', () => {
  assert.deepEqual(refused({ 'follow/follow.ts': LET_GO_AND_WATCH_AGAIN }), [
    'follow/follow.ts:25 root readInPhase(phaseStep) → (returned) → run → watch',
    'follow/follow.ts:26 own new ResizeObserver(onResize) → holdSized(…) → now → run → watch',
  ]);
});

test('keeping the observations and observing what is new in the next frame callback passes', () => {
  assert.deepEqual(refused({ 'follow/follow.ts': OBSERVE_LATER }), []);
});

test("an observe is refused however an observer's own report reaches it, with a message that says why and what to do", () => {
  const source = `import { firstObserver, reports } from '../../primitives/first-observer.js';
import { ResizeWatch } from '../../primitives/resize-watch.js';
const shared = new ResizeObserver((entries) => {
  for (const entry of entries) shared.observe(entry.target.parentElement!);
});
function measure(observer: ResizeObserver, element: Element) {
  observer.observe(element);
}
export class TanreiThing extends HTMLElement {
  private static sizes: ResizeObserver | null = null;
  private readonly inner = new ResizeObserver(this.resized);
  private readonly bound = new ResizeObserver(this.measureBound.bind(this));
  private readonly lines = new ResizeObserver(() => TanreiThing.watchSizes().observe(this));
  private readonly each = new ResizeObserver((entries) => entries.forEach((entry) => this.inner.observe(entry.target)));
  private readonly module = new ResizeObserver(() => measure(this.inner, this));
  private readonly held = new ResizeWatch(() => this.held.resume(this));
  private static watchSizes() {
    return (TanreiThing.sizes ??= new ResizeObserver(() => {}));
  }
  connectedCallback() {
    reports.set(this, () => {
      firstObserver?.observe(this.firstElementChild!);
    });
  }
  resized() {
    this.inner.observe(this);
  }
  measureBound() {
    this.bound.observe(this);
  }
}
`;
  const { root, run } = fixture({ 'thing/thing.ts': source });
  const { status, diagnostics } = run();
  assert.equal(status, 1);
  assert.deepEqual(summary(diagnostics, root), [
    'thing/thing.ts:22 own reports.set(…)',
    'thing/thing.ts:26 own new ResizeObserver(resized)',
    'thing/thing.ts:29 own new ResizeObserver(measureBound)',
    'thing/thing.ts:4 own new ResizeObserver(…)',
    'thing/thing.ts:7 own new ResizeObserver(…) → measure',
    'thing/thing.ts:13 own new ResizeObserver(…)',
    'thing/thing.ts:14 own new ResizeObserver(…) → forEach(…)',
    'thing/thing.ts:16 own new ResizeWatch(…)',
  ].sort());
  for (const { message } of diagnostics) {
    assert.match(message, /ResizeObserver loop completed with undelivered notifications/);
    assert.match(message, /no deeper than that, is left for the next frame/);
    assert.match(message, /may come in any round/);
    assert.match(message, /readInPhase\(\)/);
    assert.match(message, /observeLater\(\)/);
    assert.match(message, /only shrinks/);
  }
});

test('the read phase may observe any element but the root, which it is the report of', () => {
  const source = `import { readInPhase } from '../../primitives/read-phase.js';
export class TanreiThing extends HTMLElement {
  private readonly sizes = new ResizeObserver(() => this.hold());
  hold() {
    const input = this.firstElementChild!;
    this.sizes.unobserve(input);
    readInPhase(this, () => {
      if (input.isConnected) this.sizes.observe(input);
    });
  }
  place() {
    readInPhase(this, () => () => this.sizes.observe(this.ownerDocument.documentElement));
  }
}
`;
  const { diagnostics, root } = (() => {
    const { root, run } = fixture({ 'thing/thing.ts': source });
    return { root, diagnostics: run().diagnostics };
  })();
  assert.deepEqual(summary(diagnostics, root), ['thing/thing.ts:12 root readInPhase(…) → (returned)']);
  assert.match(diagnostics[0].message, /in the frame's first round/);
  assert.match(diagnostics[0].message, /src\/primitives\/read-phase\.ts/);
});

test('what runs later, another kind of observer, a watch, an observe outside a report and a branch not taken are not refused', () => {
  const source = `import { readInPhase, readTogether } from '../../primitives/read-phase.js';
import { ResizeWatch } from '../../primitives/resize-watch.js';
export class TanreiThing extends HTMLElement {
  private readonly sizes = new ResizeObserver(() => this.later());
  private readonly places = new IntersectionObserver(() => {});
  private readonly records = new MutationObserver(() => {});
  private readonly watch = new ResizeWatch(() => this.watch.watch(this));
  private readonly other = new ResizeObserver(() => this.observeAll(false));
  connectedCallback() {
    this.sizes.observe(this);
    this.observeAll();
  }
  later() {
    this.places.observe(this);
    this.records.observe(this, { attributes: true });
    requestAnimationFrame(() => this.sizes.observe(this));
    setTimeout(() => this.sizes.observe(this));
    void Promise.resolve().then(() => this.sizes.observe(this));
    readTogether(() => () => this.sizes.observe(this));
    readInPhase(this, () => this.sizes.observe(this));
    this.addEventListener('load', () => this.sizes.observe(this));
    const kept = () => this.sizes.observe(this);
    return kept;
  }
  observeAll(observe = true) {
    if (!observe) return;
    this.other.observe(this);
  }
}
`;
  assert.deepEqual(refused({ 'thing/thing.ts': source }), []);
});

test('the allowlist: a listed site passes, a site more of the same is refused, and a line no site matches is refused', () => {
  const source = `export class TanreiThing extends HTMLElement {
  private readonly sizes = new ResizeObserver(() => this.watch());
  watch() {
    this.sizes.observe(this);
    this.sizes.observe(this.firstElementChild!);
  }
  other() {
    return 0;
  }
}
`;
  const listed = (lines) => fixture({ 'thing/thing.ts': source }, lines.join('\n'));
  const exact = listed(['thing/thing.ts TanreiThing.watch observe', 'thing/thing.ts TanreiThing.watch observe']).run();
  assert.deepEqual(exact.diagnostics, []);

  const short = listed(['# a comment', 'thing/thing.ts TanreiThing.watch observe']);
  assert.deepEqual(summary(short.run().diagnostics, short.root), ['thing/thing.ts:5 own new ResizeObserver(…) → watch']);

  const stale = listed(['thing/thing.ts TanreiThing.watch observe', 'thing/thing.ts TanreiThing.watch observe', 'thing/thing.ts TanreiThing.other observe']);
  assert.deepEqual(summary(stale.run().diagnostics, stale.root), ['thing/thing.ts stale: `observe` in `TanreiThing.other`']);
});
