// What the components cost at run time, counted rather than timed, against the budgets in perf-budgets.json
// (`runtime`). A count is the same on a fast machine and on a loaded runner, so a budget can be held; a time can only be
// reported (the components' own *.perf.test.ts report it beside their counts).
//
// The page is what a product ships: every element of the package (`@tanrei/web/all`) bundled with
// `process.env.NODE_ENV` defined as "production" — no debug report runs, and reads nothing — and every stylesheet, in
// the one file a product links for them (`@tanrei/web/tanrei.css`: the base, the tokens and every other stylesheet), once.
// Each stylesheet beside it as well would declare every token and every rule twice, which no product's page does.
//
//   forced   the passes building N copies of a component's first fixture forced the browser to style or lay out the
//            page for, in the task and the work it queued (a Chromium trace: the style and layout events that carry a
//            script's stack, but the pass a frame's callbacks make first, which is that frame's own: `forcedPasses`),
//            at 100 against 10. Every component is held to 1: the hosts of one turn read the cascade and the layout
//            together after their renders (src/primitives/read-phase.ts), so a hundred instances cost
//            the passes ten do. A component that still reads in its own turn has a budget of its own (`forced`): the
//            growth it was measured at, a finding to bring down to 1. Paths the first fixtures do not take (another
//            fixture, or what is done to the instances once built: `VARIANTS`) are held to 1 the same way.
//   reads    what building N instances (or N items) reads of the page's layout and style — `getBoundingClientRect`,
//            `getClientRects`, the offset, client and scroll sizes, `getComputedStyle` — at 100 against 10: the reads
//            the 90 more cost. A read after a write makes the browser lay the page out again before it answers, so a
//            component whose every instance reads at build forces a layout per instance. 0 is a build that reads
//            nothing per instance; settling reads each element's display once, after the frame's style is up to date,
//            which forces nothing, so a component counts one read per element it draws.
//   updates  how many times the elements drew again (Lit's `updated`, every element counted) for one change of one
//            property: 1 is the change drawn once.
//   sheets   the stylesheets the instances' shadow roots adopt that are not shared, at 100 against 1: 0 is a component
//            whose every instance shares its sheets.
//
// Chromium only: the counts are the page's own and every engine makes them, but the budgets were measured in Chromium,
// and an engine that takes another branch (a style query it lacks) reads differently.
//
// A count over its budget is a finding. A count that falls is the budget's to follow: lower it in the same change.
// affected: every component — every element of the package on one page, read from disk: a change to any of them can fail any test here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { loadSpec, stageMarkup, withoutIconFont } from '../test/harness.js';
import { motionAtItsOwnSpeed } from '../test/harsh.js';
import { twoFrames } from '../test/work-count.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => fs.readFileSync(path.join(pkg, file), 'utf8');

interface Budget {
  budget: number;
  measured: number;
}
const budgets = JSON.parse(read('perf-budgets.json')).runtime as Record<'forced' | 'reads' | 'updates' | 'sheets', Record<string, Budget>>;

/** `@tanrei/web/all` as a product's production build makes it. */
let bundle: Promise<string> | undefined;
const production = () =>
  (bundle ??= build({
    entryPoints: [path.join(pkg, 'dist/all.js')],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    write: false,
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
  }).then((result) => result.outputFiles[0]!.text));

/**
 * Counts, on `__perf`, every layout and style read the page makes from the start (`reads`), and every `updated` of a
 * Tanrei element by its tag (`updates`). Installed before the bundle runs, so the elements' own references to the
 * prototypes are the counted ones.
 *
 * A trace's DOM snapshots are not the page's reads (`traced` counts them apart). Playwright's trace (CI records one on a
 * retry) snapshots the page before and after each action from a script of its own in the page's world, so through the
 * same prototypes: it reads every element's scroll offsets and the rectangle of each target, which took a build of 100
 * Buttons from 0 reads past 10 to 6480. Those reads all happen inside the snapshotter's synchronous `captureSnapshot`,
 * called on the object its init script puts on the window (before this script runs) under the name below; counted
 * apart while it runs, a traced attempt measures what an untraced one does, and a retry can pass or show the failure.
 */
function counters() {
  const perf = { reads: 0, traced: 0, updates: {} as Record<string, number> };
  (globalThis as { __perf?: typeof perf }).__perf = perf;
  let snapshotting = 0;
  for (const key of Object.keys(window)) {
    if (!key.startsWith('__playwright_snapshot_streamer_')) continue;
    const streamer = (window as unknown as Record<string, { captureSnapshot?: (...args: unknown[]) => unknown }>)[key]!;
    const capture = streamer.captureSnapshot;
    if (typeof capture !== 'function') continue;
    streamer.captureSnapshot = function (this: unknown, ...args: unknown[]) {
      snapshotting++;
      try {
        return capture.apply(this, args);
      } finally {
        snapshotting--;
      }
    };
  }
  const read = () => {
    if (snapshotting) perf.traced++;
    else perf.reads++;
  };
  const wrap = (owner: object, name: string) => {
    const descriptor = Object.getOwnPropertyDescriptor(owner, name)!;
    if (descriptor.get) {
      const get = descriptor.get;
      Object.defineProperty(owner, name, {
        ...descriptor,
        get(this: unknown) {
          read();
          return get.call(this);
        },
      });
    } else {
      const fn = descriptor.value as (...args: unknown[]) => unknown;
      Object.defineProperty(owner, name, {
        ...descriptor,
        value(this: unknown, ...args: unknown[]) {
          read();
          return fn.apply(this, args);
        },
      });
    }
  };
  for (const name of ['getBoundingClientRect', 'getClientRects', 'clientWidth', 'clientHeight', 'clientTop', 'clientLeft', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft']) wrap(Element.prototype, name);
  for (const name of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft', 'offsetParent']) wrap(HTMLElement.prototype, name);
  for (const name of ['getBoundingClientRect', 'getClientRects']) wrap(Range.prototype, name);
  wrap(window, 'getComputedStyle');
  // Every element class is defined by the bundle: its `updated` is counted from its definition on.
  const define = customElements.define;
  customElements.define = function (this: CustomElementRegistry, tag: string, element: CustomElementConstructor, options?: ElementDefinitionOptions) {
    const proto = element.prototype as { updated?: (...args: unknown[]) => unknown };
    const updated = proto.updated;
    if (tag.startsWith('tanrei-') && updated) {
      proto.updated = function (this: Element, ...args: unknown[]) {
        if (this.localName === tag) perf.updates[tag] = (perf.updates[tag] ?? 0) + 1;
        return updated.apply(this, args);
      };
    }
    return define.call(this, tag, element, options);
  };
}

/**
 * A page with every stylesheet of the package (`tanrei.css`, once), the counters, the production bundle, and an empty
 * `#pane`. The icon set names a family no machine has (`withoutIconFont`): its font is missing on every machine, as on
 * a page that has not loaded it yet. The default's family may be installed locally — a Mac with Material Symbols drew
 * every glyph and took none of the branches a missing face takes, where the Linux runner took them all — and a count
 * must not depend on which machine made it.
 */
async function budgetPage(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const head = `<meta charset="utf-8"><style>${read('dist/tanrei.css')}</style><style>body { margin: 0; }</style><script>(${counters.toString()})()</script>`;
  await page.setContent(`<!doctype html><html lang="en"><head>${head}</head><body><div id="pane"></div><script type="module">${await production()}</script></body></html>`);
  await page.waitForFunction(() => !!customElements.get('tanrei-chat-composer'));
  await withoutIconFont(page);
}

/** The counts from `act` to two frames after it (the work it queued for a microtask, an observer or a frame included). */
async function counted(page: Page, act: (page: Page) => Promise<unknown>) {
  await twoFrames(page);
  await page.evaluate(() => {
    const perf = (globalThis as unknown as { __perf: { reads: number; traced: number; updates: Record<string, number> } }).__perf;
    perf.reads = 0;
    perf.traced = 0;
    perf.updates = {};
  });
  await act(page);
  await twoFrames(page);
  await twoFrames(page);
  return page.evaluate(() => {
    const { reads, traced, updates } = (globalThis as unknown as { __perf: { reads: number; traced: number; updates: Record<string, number> } }).__perf;
    return { reads, traced, updates: { ...updates }, drawn: Object.values(updates).reduce((sum, count) => sum + count, 0) };
  });
}

/** Builds `markup` in the emptied `#pane`, counted. */
const built = (page: Page, markup: string) =>
  counted(page, async () => {
    await page.evaluate(() => {
      document.querySelector('#pane')!.innerHTML = '';
    });
    await twoFrames(page);
    await page.evaluate((html) => {
      const perf = (globalThis as unknown as { __perf: { reads: number; traced: number } }).__perf;
      perf.reads = 0;
      perf.traced = 0;
      document.querySelector('#pane')!.innerHTML = html;
    }, markup);
  });

const times = (n: number, item: (i: number) => string) => Array.from({ length: n }, (_, i) => item(i)).join('');

/** What building is measured at 10 and at 100: instances of a component, or items of one container. */
const BUILDS: Record<string, (n: number) => string> = {
  button: (n) => times(n, (i) => `<tanrei-button label="Button ${i}"></tanrei-button>`),
  'text-field, in error': (n) => times(n, (i) => `<tanrei-text-field label="Name ${i}" error error-text="Required"></tanrei-text-field>`),
  'menu, items': (n) => `<tanrei-menu open inline>${times(n, (i) => `<tanrei-menu-item label="Item ${i}"></tanrei-menu-item>`)}</tanrei-menu>`,
  'list, items': (n) => `<tanrei-list label="Many">${times(n, (i) => `<tanrei-list-item label="Item ${i}"></tanrei-list-item>`)}</tanrei-list>`,
  'dialog, closed': (n) => times(n, (i) => `<tanrei-dialog headline="Dialog ${i}">Body</tanrei-dialog>`),
  'side-sheet, closed': (n) => times(n, (i) => `<tanrei-side-sheet headline="Sheet ${i}">Body</tanrei-side-sheet>`),
  'popover, closed': (n) => times(n, (i) => `<tanrei-popover headline="Popover ${i}">Body</tanrei-popover>`),
  'chat-composer': (n) => times(n, (i) => `<tanrei-chat-composer label="Message ${i}"></tanrei-chat-composer>`),
  // BGR-7, BGR-17: whether a row fits, or is shared equally, is measured only for a debug build's report: a production
  // group reads nothing of its items' layout.
  'button-group': (n) => times(n, (i) => `<tanrei-button-group label="Group ${i}"><tanrei-button label="Back"></tanrei-button><tanrei-button label="Next"></tanrei-button></tanrei-button-group>`),
};

/** One change of one property, on markup built first: the element `#it` and what is changed on it. */
const CHANGES: Record<string, { markup: string; change: (it: HTMLElement & Record<string, unknown>) => void }> = {
  'button, disabled': { markup: '<tanrei-button id="it" label="Save"></tanrei-button>', change: (it) => (it.disabled = true) },
  'text-field, value': { markup: '<tanrei-text-field id="it" label="Name"></tanrei-text-field>', change: (it) => (it.value = 'Ada') },
  'text-field, error': { markup: '<tanrei-text-field id="it" label="Name" error-text="Required"></tanrei-text-field>', change: (it) => (it.error = true) },
  'menu item, label': { markup: `<tanrei-menu open inline>${times(10, (i) => `<tanrei-menu-item${i ? '' : ' id="it"'} label="Item ${i}"></tanrei-menu-item>`)}</tanrei-menu>`, change: (it) => (it.label = 'Renamed') },
  'list item, label': { markup: `<tanrei-list label="Many">${times(10, (i) => `<tanrei-list-item${i ? '' : ' id="it"'} label="Item ${i}"></tanrei-list-item>`)}</tanrei-list>`, change: (it) => (it.label = 'Renamed') },
  'tabs, value': {
    markup: `<tanrei-tabs id="it" label="Many" value="v0">${times(10, (i) => `<tanrei-tab value="v${i}" label="Tab ${i}"></tanrei-tab>`)}${times(10, (i) => `<tanrei-tab-panel value="v${i}">Panel ${i}</tanrei-tab-panel>`)}</tanrei-tabs>`,
    change: (it) => (it.value = 'v5'),
  },
};

/** The instances whose shadow roots' adopted sheets are counted, at 1 and at 100. */
const SHEETS: Record<string, (n: number) => string> = {
  button: BUILDS.button!,
  'text-field': (n) => times(n, (i) => `<tanrei-text-field label="Name ${i}"></tanrei-text-field>`),
  'chat-composer': BUILDS['chat-composer']!,
};

/** The adopted stylesheets of every shadow root in `#pane` that are not the same object. */
const uniqueSheets = (page: Page) =>
  page.evaluate(() => {
    const sheets = new Set<CSSStyleSheet>();
    const visit = (root: ParentNode) => {
      for (const element of root.querySelectorAll('*')) {
        if (!element.shadowRoot) continue;
        for (const sheet of element.shadowRoot.adoptedStyleSheets) sheets.add(sheet);
        visit(element.shadowRoot);
      }
    };
    visit(document.querySelector('#pane')!);
    return sheets.size;
  });

const held = (kind: 'reads' | 'updates' | 'sheets', name: string, count: number, detail: string) => {
  const entry = budgets[kind][name];
  const line = `${kind} ${name}: ${count} (budget ${entry?.budget}, measured ${entry?.measured}); ${detail}`;
  console.log(`perf-budget ${line}`);
  test.info().annotations.push({ type: 'cost', description: line });
  expect(entry, `perf-budgets.json has no runtime.${kind}["${name}"]`).toBeTruthy();
  expect(count, line).toBeLessThanOrEqual(entry!.budget);
};

/**
 * How many frames the work a build queues is waited for, each to its end. What a build queues runs in its first three
 * frames: the settling of its hosts (MOT-3) lets them go in the second; the resize observers report in the first; an
 * intersection observer reports in a task after the first, which a busy page runs after the callbacks of the second, and
 * what it asks of the read phase (src/primitives/read-phase.ts) is read in the frame after it — the third. The wait
 * starts in a task after the build's, which may come after its first frame: one frame more.
 */
const FRAMES_OF_WORK = 4;

/**
 * Waits for `FRAMES_OF_WORK` frames, each to its end: a task after its callbacks, when its style, layout, observers and
 * paint have run. The trace is ended from outside the page once the wait returns, while the page goes on: a wait that
 * returned from a frame's callbacks cut that frame's own work off where the end happened to arrive (a scroll area's read
 * phase, which follows the callbacks, was in the trace or not).
 */
const framesOfWork = (page: Page) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const frame = (left: number) => requestAnimationFrame(() => setTimeout(() => (left > 1 ? frame(left - 1) : resolve())));
        frame(count);
      }),
    FRAMES_OF_WORK,
  );

type Frame = { lineNumber: number; columnNumber?: number; functionName: string };
type TraceEvent = { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { beginData?: { stackTrace?: Frame[] } } };

/**
 * The passes script forced, out of the trace's events: the `UpdateLayoutTree` and `Layout` events that carry a stack (a
 * pass the frame makes for its own paint has none) — but the first of each kind forced in a frame's animation frame
 * callbacks. That one is the frame's own pass, made earlier: whatever was there to style or lay out, the frame was about
 * to style and lay out before its paint, and then has nothing left of it to do. Whether a script's read there finds
 * anything to do is the engine's order of the tasks between frames, not the instances' work: the hosts' settling
 * (`void document.documentElement.offsetWidth`, src/primitives/motion.ts) found a scroll area's edge, written by its
 * intersection observer's task, when that task ran before the next frame, and found nothing when the engine drew the
 * frame first — two passes counted, or none, at 10 or at 100. A second pass of a kind in the same callbacks is the
 * script's: something was written after the first.
 *
 * The callbacks of one frame run one after another in one task; any event between two of them that is not inside
 * either (the frame's paint, a task) ends that frame's run. Two frames with nothing traced between their callbacks are
 * taken for one, with one pass of each kind their own: the count can err toward more passes, never toward fewer.
 */
function forcedPasses(events: TraceEvent[]): TraceEvent[] {
  const timed = events.filter((event) => event.ph === 'X').sort((a, b) => a.ts - b.ts);
  const forced: TraceEvent[] = [];
  // Per thread: the end of the last callback, and the kinds of pass its frame has made its own.
  const threads = new Map<string, { callbackEnd: number; own: Set<string> | null }>();
  for (const event of timed) {
    const key = `${event.pid}:${event.tid}`;
    const thread = threads.get(key) ?? { callbackEnd: Number.NEGATIVE_INFINITY, own: null };
    threads.set(key, thread);
    const inCallback = event.ts <= thread.callbackEnd;
    if (event.name === 'FireAnimationFrame') {
      // A callback begun after anything else ended the last frame's run of them begins another frame's.
      thread.own ??= new Set();
      thread.callbackEnd = event.ts + (event.dur ?? 0);
      continue;
    }
    if (!inCallback) thread.own = null;
    if ((event.name !== 'Layout' && event.name !== 'UpdateLayoutTree') || !event.args?.beginData?.stackTrace?.length) continue;
    if (inCallback && thread.own && !thread.own.has(event.name)) {
      thread.own.add(event.name);
      continue;
    }
    forced.push(event);
  }
  return forced;
}

/**
 * The passes script forced the browser to style or lay out the page for while `act` ran and the work it queued settled
 * (`FRAMES_OF_WORK` frames, each to its end): `forcedPasses`. Each is named by the four innermost frames of its stack
 * (in the minified bundle: a hint).
 */
async function forcedDuring(page: Page, act: () => Promise<unknown>): Promise<{ forced: number; at: Record<string, number> }> {
  const cdp = await page.context().newCDPSession(page);
  const events: TraceEvent[] = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...(value as unknown as TraceEvent[])));
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.stack'] }, transferMode: 'ReportEvents' });
  await act();
  await framesOfWork(page);
  const complete = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
  await cdp.send('Tracing.end');
  await complete;
  await cdp.detach();
  const forced = forcedPasses(events);
  const at: Record<string, number> = {};
  for (const event of forced) {
    const stack = event.args!.beginData!.stackTrace!.slice(0, 4).map((frame) => `${frame.functionName || '(anonymous)'}:${frame.lineNumber}:${frame.columnNumber ?? 0}`);
    const where = `${event.name} ${stack.join(' < ')}`;
    at[where] = (at[where] ?? 0) + 1;
  }
  return { forced: forced.length, at };
}

/** Every component, by its spec. */
const SPECS = fs
  .readdirSync(path.join(pkg, '../../specs'))
  .filter((file) => file.endsWith('.spec.json'))
  .map((file) => file.replace('.spec.json', ''))
  .sort();

/** What every component without a budget of its own is held to: 100 instances force at most one pass more than 10. */
const FORCED_GROWTH = 1;

/** A spec fixture's markup, by id. */
const fixtureMarkup = (name: string, id: string) => {
  const spec = loadSpec(name);
  return stageMarkup(spec, spec.fixtures.find((fixture) => fixture.id === id)!, 'data-copy');
};

/**
 * Paths a first fixture does not take, held to the same growth: building other markup, or what is done to every
 * instance once they are built (`act`, after `prepare`; only the act is traced). `motion`: the page does not ask for
 * reduced motion, for a path that moves.
 */
const VARIANTS: Record<string, { markup: () => string; motion?: boolean; prepare?: string; act?: string }> = {
  // CRL-32, CRL-36: the clock and the current dot's fill follow the autoplay interval, which the cascade gives.
  'carousel, autoplay with its progress fill': { markup: () => fixtureMarkup('carousel', 'autoplay-progress'), motion: true },
  // CRL-8: an arrangement (a new item width) stops the motion running, and the row comes to rest where it was put.
  'carousel, arranged while it moves': {
    markup: () => fixtureMarkup('carousel', 'centered'),
    motion: true,
    prepare: `for (const carousel of document.querySelectorAll('tanrei-carousel')) carousel.shadowRoot.querySelector('tanrei-button.next').click()`,
    act: `for (const carousel of document.querySelectorAll('tanrei-carousel')) carousel.itemWidth = 150`,
  },
  // SCA-8, SCA-10: content 1.4px past the box. The scroll extents round it to 1px, within the sentinel's thickness, so
  // the sizes find that it fits; the bottom sentinel, out of the box, says that it does not — the fit the intersection
  // observer tells, which asks whether anything inside takes focus.
  'scroll-area, its fit told by the sentinels': {
    markup: () => `<tanrei-scroll-area label="Messages" style="inline-size: 280px; block-size: 100px"><div style="block-size: 101.4px"></div></tanrei-scroll-area>`,
  },
};

// Harsh mode leaves these pages' motion at its own speed: its rate in Chromium is the DevTools protocol's Animation
// domain, with which the engine skips some of the passes counted here.
test.describe('forced passes do not grow with the number of instances (a Chromium trace)', motionAtItsOwnSpeed('the passes counted are the engine’s own work, which the Animation domain changes'), () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the passes are counted from a Chromium trace');

  test('every forced budget names a component, and allows more than every other component is held to', () => {
    for (const [name, entry] of Object.entries(budgets.forced)) {
      expect(SPECS, `runtime.forced["${name}"] names no spec`).toContain(name);
      expect(entry.budget, `runtime.forced["${name}"] is no wider than ${FORCED_GROWTH}: remove it`).toBeGreaterThan(FORCED_GROWTH);
    }
  });

  for (const name of SPECS) {
    test(`forced: ${name} — building its first fixture 100 times forces no more passes than 10 times do, but one`, async ({ page }) => {
      await budgetPage(page);
      const spec = loadSpec(name);
      const stage = stageMarkup(spec, spec.fixtures[0]!, 'data-copy');
      const build = async (n: number) => {
        await page.evaluate(() => {
          document.querySelector('#pane')!.innerHTML = '';
        });
        await twoFrames(page);
        return forcedDuring(page, () =>
          page.evaluate((html) => {
            document.querySelector('#pane')!.innerHTML = html;
          }, times(n, () => stage)),
        );
      };
      // The first build compiles what the others run, and loads what they draw with.
      await build(10);
      const small = await build(10);
      const large = await build(100);
      const growth = large.forced - small.forced;
      const entry = budgets.forced[name];
      const sites = Object.entries(large.at)
        .sort((a, b) => b[1] - a[1])
        .filter(([, count]) => count >= 50)
        .map(([where, count]) => `${count} × ${where}`);
      const line = `forced ${name}: ${growth} more at 100 than at 10 (${small.forced} → ${large.forced}; ${entry ? `budget ${entry.budget}, measured ${entry.measured}` : `held to ${FORCED_GROWTH}`})`;
      console.log(`perf-budget ${line}`);
      test.info().annotations.push({ type: 'cost', description: line });
      expect(growth, [line, ...sites].join('\n')).toBeLessThanOrEqual(entry?.budget ?? FORCED_GROWTH);
    });
  }

  for (const [name, variant] of Object.entries(VARIANTS)) {
    test(`forced: ${name} — 100 instances force no more passes than 10 do, but one`, async ({ page }) => {
      await budgetPage(page);
      if (variant.motion) await page.emulateMedia({ reducedMotion: 'no-preference' });
      const stage = variant.markup();
      const run = async (n: number) => {
        await page.evaluate(() => {
          document.querySelector('#pane')!.innerHTML = '';
        });
        await twoFrames(page);
        const build = () =>
          page.evaluate((html) => {
            document.querySelector('#pane')!.innerHTML = html;
          }, times(n, () => stage));
        if (!variant.act) return forcedDuring(page, build);
        await build();
        await twoFrames(page);
        await twoFrames(page);
        if (variant.prepare) await page.evaluate(variant.prepare);
        return forcedDuring(page, () => page.evaluate(variant.act!));
      };
      // The first run compiles what the others run, and loads what they draw with.
      await run(10);
      const small = await run(10);
      const large = await run(100);
      const growth = large.forced - small.forced;
      const sites = Object.entries(large.at)
        .sort((a, b) => b[1] - a[1])
        .filter(([, count]) => count >= 50)
        .map(([where, count]) => `${count} × ${where}`);
      const line = `forced ${name}: ${growth} more at 100 than at 10 (${small.forced} → ${large.forced}; held to ${FORCED_GROWTH})`;
      console.log(`perf-budget ${line}`);
      test.info().annotations.push({ type: 'cost', description: line });
      expect(growth, [line, ...sites].join('\n')).toBeLessThanOrEqual(FORCED_GROWTH);
    });
  }
});

/**
 * Markup a page holds before the module that defines its elements runs, as a product's page loads: a Button that slots
 * an image (a glyph drawn whatever the font, marked the moment it renders) and one that slots a glyph's name, a
 * checkbox and a switch (glyphs their own shadow roots draw), a row of tabs, and a Tree view with a filter (its field
 * stays at the top of the scrolling box it stands in, which reads the cascade) — `PARSED_FIXTURES` adds more.
 */
const PARSED = [
  `<tanrei-button label="Add"><svg slot="icon" viewBox="0 0 24 24" width="24" height="24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"></path></svg></tanrei-button>`,
  `<tanrei-button label="Add"><span slot="icon" data-icon="add"></span></tanrei-button>`,
  `<tanrei-checkbox label="Email me" checked></tanrei-checkbox>`,
  `<tanrei-switch label="Wi-Fi" checked checked-icon="check" unchecked-icon="close"></tanrei-switch>`,
  `<tanrei-tabs label="Sections" value="a"><tanrei-tab value="a" label="Overview"></tanrei-tab><tanrei-tab value="b" label="Specifications"></tanrei-tab><tanrei-tab-panel value="a">One</tanrei-tab-panel><tanrei-tab-panel value="b">Two</tanrei-tab-panel></tanrei-tabs>`,
  fixtureMarkup('tree-view', 'filter'),
];
/** And the first fixture of each component a docs page holds that measures itself as it is drawn. */
const PARSED_FIXTURES = ['app-shell', 'app-bar', 'navigation-drawer', 'breadcrumbs', 'table-of-contents', 'menu', 'table', 'description-list'];
/**
 * And fixtures past the first that take other paths while the page loads: a responsive Navigation drawer with a main
 * action and a header button (the action's report, the header's sizes), and an open modal one (its focus moved into it).
 */
const PARSED_OTHER: [string, string][] = [
  ['navigation-drawer', 'responsive-wide'],
  ['navigation-drawer', 'modal'],
];
/**
 * Passes that page is still known to force before DOMContentLoaded, by the function of the package its stack names (a
 * method's name survives the minifier), with why each is left: a finding, not a budget. Each must still be seen —
 * remove its entry once it is gone. Nothing else is exempt.
 */
const LOADING_KNOWN: Record<string, string> = {
  // NVD-53, NVD-55: a responsive drawer reads its system's two widths from its computed style as it connects, so that
  // its first frame draws the presentation of the window's width. When it should read them is still to be decided.
  watchWidths: 'Navigation drawer: a responsive drawer reads its breakpoints from its computed style as it connects',
};
/** The address that page is served at (nothing else is fetched from it). */
const UPGRADE_PAGE = 'http://upgrade.test/';

// A page is parsed before its modules run, and while it loads each module upgrades its elements in a task of its own: a
// read of the cascade or the layout there — in an element's connection, its render, or a microtask after it — has the
// browser style and lay out the whole page for it, once for each module, before it is painted. On a long docs page in
// WebKit each of those passes took half a second or more. What the elements must read is read in the first frame, after
// its layout (src/primitives/read-phase.ts), or by an observer of sizes there; nothing is read in their upgrade.
test.describe('upgrading a page that is still loading (a Chromium trace)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the passes are counted from a Chromium trace');

  test('defining the elements of a parsed page forces no style or layout pass before DOMContentLoaded', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const bundle = await production();
    const html = (markup: string) =>
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${read('dist/tanrei.css')}</style><style>body { margin: 0; }</style></head><body><div id="pane">${markup}</div><script type="module">${bundle}</script></body></html>`;
    // The passes forced before the page's DOMContentLoaded: what its module and its elements' upgrade forced, in their
    // task and the microtasks it queued (a frame may come between them, and its own pass is not counted). What a frame
    // reads after its layout is the frame's, and held by the budgets above.
    const beforeLoaded = async () => {
      // Nothing of the page before it is in the trace: its frames go on after its load.
      await page.goto('about:blank');
      const events: TraceEvent[] = [];
      const cdp = await page.context().newCDPSession(page);
      cdp.on('Tracing.dataCollected', ({ value }) => events.push(...(value as unknown as TraceEvent[])));
      await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.stack'] }, transferMode: 'ReportEvents' });
      await page.goto(UPGRADE_PAGE);
      await framesOfWork(page);
      const complete = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
      await cdp.send('Tracing.end');
      await complete;
      await cdp.detach();
      const parsed = events.find((event) => event.name === 'MarkDOMContent');
      if (!parsed) throw new Error('the trace has no MarkDOMContent event');
      return forcedPasses(events)
        .filter((event) => event.ts < parsed.ts)
        .map((event) => `${event.name} ${event.args!.beginData!.stackTrace!.slice(0, 4).map((frame) => `${frame.functionName || '(anonymous)'}:${frame.lineNumber}:${frame.columnNumber ?? 0}`).join(' < ')}`);
    };
    // A navigation, not `setContent`: that writes into the document already loaded, which has been painted.
    let served = '';
    await page.route(UPGRADE_PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: served }));
    const markup = [
      ...PARSED,
      ...PARSED_FIXTURES.map((name) => fixtureMarkup(name, loadSpec(name).fixtures[0]!.id)),
      ...PARSED_OTHER.map(([name, id]) => fixtureMarkup(name, id)),
    ].join('');
    // Loaded once first: the runs counted compile nothing the first did not.
    served = html(markup);
    await page.goto(UPGRADE_PAGE);
    // And a page with none of its elements: the module itself forces nothing either (what it asks of the engine — its
    // probe of style queries, the wait on the faces — is asked in a frame).
    served = html('');
    const empty = await beforeLoaded();
    served = html(markup);
    const parsed = await beforeLoaded();
    const tags = ['tanrei-button', 'tanrei-checkbox', 'tanrei-switch', 'tanrei-tabs', 'tanrei-tree-view', ...PARSED_FIXTURES.map((name) => `tanrei-${name}`)];
    const defined = await page.evaluate((all) => all.every((tag) => !!customElements.get(tag)), tags);
    expect(defined, 'the bundle defined the elements').toBe(true);
    const knownAt = (pass: string) => Object.keys(LOADING_KNOWN).find((name) => pass.includes(` ${name}:`) || pass.includes(`.${name}:`));
    const known = parsed.filter((pass) => knownAt(pass));
    const unknown = parsed.filter((pass) => !knownAt(pass));
    const line = `${parsed.length} passes forced before DOMContentLoaded with the elements parsed (${known.length} known), ${empty.length} without them`;
    console.log(`perf-budget ${line}`);
    expect(empty, [line, ...empty].join('\n')).toEqual([]);
    expect(unknown, [line, ...parsed].join('\n')).toEqual([]);
    for (const [name, why] of Object.entries(LOADING_KNOWN)) {
      expect(known.some((pass) => knownAt(pass) === name), `LOADING_KNOWN.${name} (${why}) is no longer seen: remove it`).toBe(true);
    }
  });

  // A frame tells its observers of sizes one after another, in the order they were made, and an observer told after
  // another one wrote reads a page that is styled and laid out for nothing but that read. A docs page's Tag group was
  // told its list's first size after another element's observer had written, now and then, and read its members there:
  // a pass of the whole loading page for the group. Before the first paint it reads them with the read phase's reads
  // (src/primitives/read-phase.ts), whose observer comes first; its own first report then finds them as they were read.
  test('a Tag group put in a loading page after another observer of sizes was made reads nothing in its first report (TGR-5)', async ({ page }) => {
    const bundle = await production();
    // An observer of the page's own, made before the group's, that writes in its first report.
    const writer = `const box = document.getElementById('writer'); new ResizeObserver(() => { box.style.blockSize = '1px'; }).observe(box); document.getElementById('pane').innerHTML = ${JSON.stringify(fixtureMarkup('tag-group', 'tags'))};`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${read('dist/tanrei.css')}</style><style>body { margin: 0; }</style></head><body><div id="writer"></div><div id="pane"></div><script type="module">${bundle}</script><script type="module">${writer}</script></body></html>`;
    await page.route(UPGRADE_PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    // Loaded once first: the run counted compiles nothing the first did not.
    await page.goto(UPGRADE_PAGE);
    await page.goto('about:blank');
    const events: TraceEvent[] = [];
    const cdp = await page.context().newCDPSession(page);
    cdp.on('Tracing.dataCollected', ({ value }) => events.push(...(value as unknown as TraceEvent[])));
    await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.stack'] }, transferMode: 'ReportEvents' });
    await page.goto(UPGRADE_PAGE);
    await framesOfWork(page);
    const complete = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
    await cdp.send('Tracing.end');
    await complete;
    await cdp.detach();
    const rendered = await page.evaluate(() => document.querySelector('tanrei-tag-group')?.shadowRoot?.querySelector('.list') !== null);
    expect(rendered, 'the group rendered its list').toBe(true);
    const forced = forcedPasses(events).map((event) => `${event.name} ${event.args!.beginData!.stackTrace!.slice(0, 4).map((frame) => `${frame.functionName || '(anonymous)'}:${frame.lineNumber}:${frame.columnNumber ?? 0}`).join(' < ')}`);
    expect(forced, 'passes forced while the page loads and paints').toEqual([]);
  });
});

// MOT-3: an element connected where the page draws nothing settles again from the first frame it is drawn in, and the
// question settling asks then — whether a transition the showing began runs in it — is asked with the read phase's
// reads, in the report of the page's first resize observer (src/primitives/first-observer.ts), before any write. Asked
// in an observer of its own, told after the phase's writes, it had the browser style and lay out the page for it,
// and again after each element it held: on a docs page that was still loading, before DOMContentLoaded.
test.describe('settling what is first drawn (a Chromium trace)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the passes are counted from a Chromium trace');

  test('MOT-3: a container shown in the frame whose read phase writes, its elements let go undrawn, is drawn with no style or layout pass more than the same frame without it forces', async ({ page }) => {
    await budgetPage(page);
    // Elements that measure nothing as they are first drawn, so that what is counted is settling's alone: an element's
    // own observer told after the first one's writes reads a page styled for it (a glyph's, a Button's).
    const waiting = times(10, () => `${fixtureMarkup('card', 'outlined')}${fixtureMarkup('swatch', 'default')}`);
    // A table measures its sizes in the frame's read phase, and writes them there.
    const table = fixtureMarkup('table', loadSpec('table').fixtures[0]!.id);
    const run = async (hidden: boolean) => {
      await page.evaluate(
        ([html, hidden]) => {
          document.querySelector('#pane')!.innerHTML = `<div id="table"></div><div id="waiting"${hidden ? ' style="display: none"' : ''}>${html}</div>`;
        },
        [waiting, hidden] as const,
      );
      // Far longer than settling from the first update lasts: the elements are let go, undrawn where the container is hidden.
      for (let i = 0; i < 3; i++) await twoFrames(page);
      const counted = await forcedDuring(page, () =>
        page.evaluate((html) => {
          // In one task, as a product shows a panel: the table put in, and the container shown — both drawn first in
          // the next frame, whose read phase the table asks for.
          document.querySelector('#table')!.innerHTML = html;
          (document.querySelector('#waiting') as HTMLElement).style.removeProperty('display');
          // Whether the elements settle in the frame after the first one drawn (held as that one is drawn).
          requestAnimationFrame(() => requestAnimationFrame(() => ((globalThis as { __held?: boolean }).__held = [...document.querySelectorAll('#waiting [data-tanrei-settling]')].length > 0)));
        }, table),
      );
      const held = await page.evaluate(() => (globalThis as { __held?: boolean }).__held);
      const settled = await page.evaluate(() => !document.querySelector('#waiting [data-tanrei-settling]'));
      return { ...counted, held, settled };
    };
    // The first run compiles what the others run, and loads what they draw with.
    await run(true);
    const drawn = await run(false);
    const shown = await run(true);
    expect(drawn.held, 'drawn before, the elements are not held again').toBe(false);
    expect(shown.held, 'first drawn, the elements are held').toBe(true);
    expect(shown.settled, 'and let go').toBe(true);
    const line = `${shown.forced} passes forced with the container first drawn, ${drawn.forced} with it drawn before`;
    console.log(`perf-budget ${line}`);
    expect(shown.forced, [line, ...Object.keys(shown.at)].join('\n')).toBeLessThanOrEqual(drawn.forced);
  });
});

test.describe('the run-time budgets (perf-budgets.json)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the budgets are measured in Chromium');

  test('every budget is a case here, and every case has a budget', () => {
    expect(Object.keys(budgets.reads).sort()).toEqual(Object.keys(BUILDS).sort());
    expect(Object.keys(budgets.updates).sort()).toEqual(Object.keys(CHANGES).sort());
    expect(Object.keys(budgets.sheets).sort()).toEqual(Object.keys(SHEETS).sort());
  });

  for (const [name, markup] of Object.entries(BUILDS)) {
    test(`reads: ${name} — what 90 more cost to build, in layout and style reads, is within its budget`, async ({ page }) => {
      await budgetPage(page);
      // The first build compiles what the others run, and loads what they draw with.
      await built(page, markup(10));
      const small = await built(page, markup(10));
      const large = await built(page, markup(100));
      held('reads', name, large.reads - small.reads, `${small.reads} reads at 10, ${large.reads} at 100${small.traced || large.traced ? ` (and a trace's snapshots read ${small.traced} and ${large.traced}, not counted)` : ''}`);
    });
  }

  for (const [name, { markup, change }] of Object.entries(CHANGES)) {
    test(`updates: ${name} — one change is drawn within its budget of updates`, async ({ page }) => {
      await budgetPage(page);
      await built(page, markup);
      const made = await counted(page, (p) => p.evaluate(`(${change.toString()})(document.querySelector('#it'))`));
      held('updates', name, made.drawn, JSON.stringify(made.updates));
    });
  }

  for (const [name, markup] of Object.entries(SHEETS)) {
    test(`sheets: ${name} — 99 more instances adopt no more unshared sheets than the budget`, async ({ page }) => {
      await budgetPage(page);
      await built(page, markup(1));
      const one = await uniqueSheets(page);
      await built(page, markup(100));
      const hundred = await uniqueSheets(page);
      held('sheets', name, hundred - one, `${one} distinct sheets at 1, ${hundred} at 100`);
    });
  }
});
