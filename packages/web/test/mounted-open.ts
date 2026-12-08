// An overlay mounted with open true, held to MOT-4 (docs/architecture/motion.md): written open in the page's markup it
// is there in the document's first frame, playing no entrance; mounted open after the document's first paint — a
// product that draws a view in answer to a click — it plays its entrance as if it had just opened.
//
//   expect(entrances(await loadOpen(page, spec, { fixtures: [fixture] }))).toEqual([]);   // in the page's markup
//   await mountOpenAgain(page);                                                          // the same, after the paint
//   expect(entrances(await runsAtRest(page))).not.toEqual([]);
//
// What is counted is what the engine announces: every `transitionrun` and `animationstart` in the document and in every
// shadow root, listened to from before the first element is defined (test/transitions.ts says why an event and not a
// question to the clock). The page is loaded by a navigation, not written into the window with `setContent`, whose
// navigation is over before it: the document's first paint is then the page's own.
//
// An event says only that something moved. A surface could still be drawn in its first frame at another opacity, size
// or transform than its open one and jump to it with no transition at all (a state written a frame late, a closed
// value its first render stood at). So what each surface that appears — the element an appearance moves
// (`data-tanrei-appear`, src/primitives/motion.ts), a `<dialog>`, with a modal one's scrim, and a docked surface that
// comes in by a motion of its own (`DOCKED`) — draws is read too, in
// every frame from the first, where it is painted; the first frame that draws it is kept, and once the page is at rest
// it is read again (`surfaceFrames`):
//
//   expect(changedFromFirstFrame(surfaceFrames(page))).toEqual([]);   // or, where the page draws a surface:
//   expectDrawnFromFirstFrame(page);
import { type Page, expect } from '@playwright/test';
import { type DocumentOptions, type Spec, fixturesDocument } from './harness.js';
import { motionEnded } from './motions.js';

/** One motion the engine started. */
export interface MotionRun {
  /** The element whose shadow root it ran in (its tag), or `document` for the light DOM. */
  host: string;
  /** That element as `localName.class.class` (a control told apart from its siblings by its class), or `document`. */
  owner: string;
  /** The element it runs on, as `localName.class.class`. */
  on: string;
  /**
   * Whether it runs on a surface that appears — the element an appearance moves (`data-tanrei-appear`,
   * src/primitives/motion.ts), a modal `<dialog>` or a docked surface (`DOCKED`) — or on that surface's `::backdrop` (its
   * scrim).
   */
  appear: boolean;
  /** The transitioned property, or the animation's name. */
  name: string;
  /** The pseudo-element it runs on (`::backdrop`), or an empty string; WebKit names none for a scrim's fade. */
  pseudo: string;
}

/**
 * The docked surfaces, by the tag of the element whose shadow root holds them: a surface that appears, though not by an
 * appearance, and carries no `data-tanrei-appear`. A docked view grows in by an animation of its own (a search's
 * `view-open`, SRC-23; a docked picker's `docked-open`, DTM-35). A standard sheet or drawer is a region of the layout
 * that comes in by a transition of its own when it is opened: a bottom sheet's slides up (BSH-1, BSH-4), a side sheet's
 * panel and a navigation drawer's are shown as their host widens (SSH-1, NVD-18), so the panel's box reads the width.
 */
const DOCKED: Record<string, string> = {
  'tanrei-search': 'div.view',
  'tanrei-date-time-picker': 'div.surface.docked',
  'tanrei-bottom-sheet': 'section.sheet.standard',
  'tanrei-side-sheet': 'aside.sheet.standard',
  'tanrei-navigation-drawer': 'nav.drawer.standard',
};

/** Records into `window.__motionRuns` from the first element made on: the first thing in the page's body. */
const RECORD = `<script>(() => {
  const runs = (window.__motionRuns = []);
  const docked = ${JSON.stringify(DOCKED)};
  const SURFACES = '[data-tanrei-appear], dialog';
  const surfacesIn = (host) => (docked[host] ? SURFACES + ', ' + docked[host] : SURFACES);
  const roots = [{ root: document, host: 'document' }];
  const listen = (root, host, owner) => {
    const note = (event) => {
      const target = event.target;
      runs.push({
        host,
        owner: owner ? [owner.localName, ...owner.classList].join('.') : 'document',
        on: [target.localName, ...target.classList].join('.'),
        appear: target.matches(surfacesIn(host)),
        name: event.propertyName || event.animationName,
        pseudo: event.pseudoElement || '',
      });
    };
    root.addEventListener('transitionrun', note);
    root.addEventListener('animationstart', note);
  };
  listen(document, 'document');
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    listen(root, this.localName, this);
    roots.push({ root, host: this.localName });
    return root;
  };
  // The surfaces that appear, read in each frame where it is painted — after its layout, from a resize observer made
  // anew each frame, as test/frames.ts reads — from the first frame of the page until loadOpen settles it (surfaceFrames).
  const labelOf = (el) => {
    const chain = [];
    for (let node = el; node; node = node.getRootNode().host) chain.unshift([node.localName, ...node.classList].join('.'));
    return chain.join(' > ');
  };
  const read = (el) => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const at = (n) => String(Math.round(n * 64) / 64);
    const values = {
      opacity: style.opacity,
      visibility: style.visibility,
      scale: style.scale,
      translate: style.translate,
      rotate: style.rotate,
      transform: style.transform,
      filter: style.filter,
      'clip-path': style.clipPath,
      size: at(box.width) + ' ' + at(box.height),
      place: at(box.left) + ' ' + at(box.top),
    };
    if (el.localName === 'dialog' && el.matches(':modal')) values['::backdrop opacity'] = getComputedStyle(el, '::backdrop').opacity;
    return values;
  };
  const surfaces = () => roots.flatMap(({ root, host }) => [...root.querySelectorAll(surfacesIn(host))]);
  const drawn = (el) => el.isConnected && el.getClientRects().length > 0;
  const first = new Map();
  let frame = 0;
  let settling = null;
  const next = () => {
    const observer = new ResizeObserver(() => {
      observer.disconnect();
      frame += 1;
      for (const el of surfaces()) if (!first.has(el) && drawn(el)) first.set(el, { frame, values: read(el) });
      if (!settling) return requestAnimationFrame(next);
      const seen = [...first].map(([el, kept]) => ({ surface: labelOf(el), frame: kept.frame, first: kept.values, rest: drawn(el) ? read(el) : null }));
      settling(seen);
    });
    observer.observe(document.documentElement);
  };
  requestAnimationFrame(next);
  window.__surfaceFrames = { settle: () => new Promise((resolve) => (settling = resolve)) };
})();</script>`;

/** A surface that appears, as the first frame that drew it and the page at rest draw it. */
export interface SurfaceFrame {
  /** The surface, as `localName.class.class` under each host it is in (`tanrei-dialog > dialog.container`). */
  surface: string;
  /** The frame of the page that drew it first, counted from 1. */
  frame: number;
  /**
   * What it draws: its opacity, visibility, scale, translate, rotate, transform, filter and clip-path, computed; its box's
   * size and place (as drawn, transforms included); and a modal dialog's `::backdrop` opacity.
   */
  first: Record<string, string>;
  /** The same at rest, or null where it is no longer drawn. */
  rest: Record<string, string> | null;
}

const settled = new WeakMap<Page, SurfaceFrame[]>();

/**
 * Every surface that appears that the page drew as it loaded (`loadOpen`), with what its first frame and the page at
 * rest draw — read in a frame after the page came to rest.
 */
export const surfaceFrames = (page: Page): SurfaceFrame[] => {
  const seen = settled.get(page);
  if (!seen) throw new Error('surfaceFrames: no page loaded with loadOpen');
  return seen;
};

/** What a surface draws in its first frame that it no longer draws at rest, as `<surface> <what>: <first> → <rest>`. */
export const changedFromFirstFrame = (seen: SurfaceFrame[]): string[] =>
  seen.flatMap(({ surface, frame, first, rest }) =>
    rest === null ? [] : Object.keys(first).filter((what) => first[what] !== rest[what]).map((what) => `${surface} ${what} in frame ${frame}: ${first[what]} → ${rest[what]}`),
  );

/**
 * The page loaded by `loadOpen` drew a surface that appears, still drawn at rest, and each such surface drew in its
 * first frame what it draws at rest. `name` heads the messages.
 */
export function expectDrawnFromFirstFrame(page: Page, name = 'in the page’s markup'): void {
  const seen = surfaceFrames(page);
  expect(seen.filter((surface) => surface.rest !== null).length, `${name}: a surface that appears is drawn`).toBeGreaterThan(0);
  expect(changedFromFirstFrame(seen), `${name}: each surface that appears draws in its first frame what it draws at rest`).toEqual([]);
}

/** Every motion that has started since the page was loaded, or since `mountOpenAgain`. */
export const motionRuns = (page: Page): Promise<MotionRun[]> => page.evaluate(() => [...(window as unknown as { __motionRuns: MotionRun[] }).__motionRuns]);

/** The motions of a surface that appears: on the surface itself and on its scrim. */
export const entrances = (runs: MotionRun[]): MotionRun[] => runs.filter((run) => run.appear);

/**
 * Loads a page of the spec's fixtures — `options.fixtures`, written as the harness writes them, open where they say so;
 * `options.lead`, markup of the test's own before them; and `options.tail`, markup at the end of the body, after the
 * bundle (a module that asks for something as the page is read) — by a navigation; waits until the spec's element is
 * defined, every element has updated and nothing moves; and returns every motion that started on the way.
 */
export async function loadOpen(page: Page, spec: Spec, { tail = '', ...options }: DocumentOptions & { tail?: string }): Promise<MotionRun[]> {
  const written = await fixturesDocument(spec, { fixtures: [], ...options, lead: `${RECORD}${options.lead ?? ''}` });
  const end = written.lastIndexOf('</body>');
  const markup = `${written.slice(0, end)}${tail}${written.slice(end)}`;
  const url = `http://${spec.name}.mounted-open.test/`;
  await page.route(url, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: markup }));
  await page.goto(url);
  await page.waitForFunction((tag) => !!customElements.get(tag), spec.platforms.web.name);
  const runs = await runsAtRest(page);
  settled.set(page, await page.evaluate(() => (window as unknown as { __surfaceFrames: { settle(): Promise<SurfaceFrame[]> } }).__surfaceFrames.settle()));
  return runs;
}

/**
 * Every motion seen once every element has updated, three frames have been drawn — the document's first paint as the
 * components count it is the second frame callback after the parse (MOT-4, src/primitives/motion.ts), and a motion
 * begun in a frame is announced in the next — and nothing moves any more.
 */
export async function runsAtRest(page: Page): Promise<MotionRun[]> {
  await page.evaluate(async () => {
    await Promise.all([...document.querySelectorAll('*')].map((el) => (el as Element & { updateComplete?: Promise<unknown> }).updateComplete));
    for (let frame = 0; frame < 3; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  await motionEnded(page);
  return motionRuns(page);
}

/**
 * Once the document has been painted, makes `selector`'s elements again — each a copy put in its place, as a product
 * draws a view in answer to a click — and forgets the motions seen until then. By default the fixtures' stages
 * (`[data-fixture]`); a copy's stage is `<id>-again`.
 */
export async function mountOpenAgain(page: Page, selector = '[data-fixture]'): Promise<void> {
  await page.evaluate((which) => {
    (window as unknown as { __motionRuns: unknown[] }).__motionRuns.length = 0;
    for (const element of document.querySelectorAll<HTMLElement>(which)) {
      const again = element.cloneNode(true) as HTMLElement;
      if (again.dataset.fixture) again.dataset.fixture = `${again.dataset.fixture}-again`;
      element.replaceWith(again);
    }
  }, selector);
}
