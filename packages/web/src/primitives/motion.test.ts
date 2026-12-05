// The motion primitives (src/primitives/motion.ts, src/styles/motion.ts), held to docs/architecture/motion.md on pages
// of their own: small elements made with Lit that compose them, and the package's tokens. No component uses them yet;
// what they promise is proved here once, in every engine, at moments that are the same on any machine — a motion is
// read frame by frame from a held clock (test/frames.ts), held where a test turns it round, or counted by the
// `transitionrun` the engine sends for it; the page clock is held where "no timer" is the claim.
//
//   appearStyles + AppearController   the first frame of an entrance is its start; turned round in the middle of
//                                     either motion it goes on from the value shown (MOT-2); `exit()` resolves when
//                                     the exit's transitions have finished and on nothing else (no timer); an overlay
//                                     mounted open before the document's first paint appears at once, after it enters
//                                     (MOT-4); reduced motion is a cross-fade (MOT-6); `unfold` scales one axis;
//                                     closed or leaving it takes no pointer (MOT-7)
//   AnimatedSize                      the content stays at its anchor edge and nothing scrolls while the box moves
//                                     (MOT-5); a change in the middle goes on as one motion, never cut short; at once
//                                     where it must be
//   Settle                            no transition in an element's first frames (MOT-3), its delayed ones included
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { buildSync } from 'esbuild';
import { type Frames, type Probe, expectAnchored, expectAnimated, expectFirstFrameAtRest, expectNoFlicker, sampleFrames } from '../../test/frames.js';
import { resolveToken, rootTokens } from '../../test/harness.js';
import { EVERY_ANIMATION } from '../../test/motions.js';
import { holdClock } from '../../test/page-clock.js';
import { rewrite } from '../../test/frame-asked.js';
import { restyle } from '../../test/restyle.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file: string) => fs.readFileSync(path.join(pkg, file), 'utf8');
const PAGE = 'http://motion.test/';

/** The primitives as they are built, with Lit, as one module a page can import. */
let bundled: string | undefined;
const motionModule = () =>
  (bundled ??= buildSync({
    stdin: {
      contents: "export * from './dist/primitives/motion.js';\nexport * from './dist/styles/motion.js';\nexport { LitElement, css, html, unsafeCSS } from 'lit';\n",
      resolveDir: pkg,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'esm',
  }).outputFiles[0]!.text);

/**
 * The elements the tests use, each composing the primitives as a component will:
 *
 *   <x-appear>    a surface that appears from its centre (role modal), with Settle; a row inside it writes its state
 *                 after the first render (a state written late, which settling must draw without a motion); its open
 *                 state is on a box round the motion element (`box`), as a placed box's is
 *   <x-own>       the same appearance with its open state on the motion element itself, as a menu's surface has it,
 *                 and a part inside that takes the pointer of its own (`pointer-events: auto`)
 *   <x-anchored>  one that appears from its anchor (role anchored, `data-side` from the `side` attribute), starting
 *                 8 px toward it (a test layer's own appearance, `--x-appear-*`), so that a side changed while it
 *                 leaves replaces the exit's transitions
 *   <x-size>      a box of `lines` lines of 20 px that follows them (AnimatedSize); the last line is scrolled into view
 *                 after each change, as a caret on a new line is
 *   <x-settle>    an element that writes a state after its first render and again in the next frame, with Settle;
 *                 <x-unsettled> the same without it
 *
 * Each keeps the transitions that begin in its shadow root (`runs`, `<class>:<property>`).
 */
const ELEMENTS = `
import { LitElement, html, css, unsafeCSS, appearStyles, AppearController, AnimatedSize, Settle, settleStyles, afterFirstPaint, documentPainted } from '/motion.js';
window.__motion = { afterFirstPaint, documentPainted };
const kept = (Base) => class extends Base {
  createRenderRoot() {
    const root = super.createRenderRoot();
    this.runs = [];
    root.addEventListener('transitionrun', (event) => this.runs.push(event.target.classList[0] + ':' + event.propertyName));
    return root;
  }
};
const surface = css\`
  :host { display: block; }
  .surface { position: absolute; inset-block-start: 100px; inset-inline-start: 100px; }
  .box { inline-size: 120px; block-size: 80px; background: rgb(0, 0, 255); }
  .row { block-size: 20px; background: rgb(255, 0, 0); transition: background-color var(--tanrei-sys-motion-role-state-default) linear; }
  .row[data-on] { background: rgb(0, 128, 0); }
\`;
class Appearing extends kept(LitElement) {
  static properties = { open: { type: Boolean }, side: {} };
  appear = new AppearController(this, { motion: () => this.renderRoot.querySelector('.motion') });
  constructor() { super(); this.open = false; this.side = 'bottom'; }
  render() {
    return html\`<div class=\${this.open ? 'surface open' : 'surface'} data-side=\${this.side}><div class="motion"><div class="box"><div class="row"></div></div></div></div>\`;
  }
  updated(changed) {
    // A state written after the first render, once the row was styled (a component that measures and then writes).
    const row = this.renderRoot.querySelector('.row');
    void row.offsetWidth;
    row.setAttribute('data-on', '');
    if (!changed.has('open')) return;
    if (this.open) this.appear.enter();
    else if (changed.get('open') !== undefined) this.left = this.appear.exit();
  }
}
customElements.define('x-appear', class extends Appearing {
  static styles = [surface, appearStyles({ motion: '.motion', open: '.surface.open', box: '.surface', role: 'modal', origin: 'center' }), settleStyles];
  settle = new Settle(this);
});
// Its open state on the motion element itself (a menu's surface), and a part inside that takes the pointer of its own.
customElements.define('x-own', class extends kept(LitElement) {
  static properties = { open: { type: Boolean } };
  static styles = [surface, css\`.box { pointer-events: auto; }\`, appearStyles({ motion: '.motion', open: '.motion.open', role: 'modal', origin: 'center' })];
  appear = new AppearController(this, { motion: () => this.renderRoot.querySelector('.motion') });
  constructor() { super(); this.open = false; }
  render() {
    return html\`<div class=\${this.open ? 'surface motion open' : 'surface motion'}><div class="box"><div class="row"></div></div></div>\`;
  }
  updated(changed) {
    if (!changed.has('open')) return;
    if (this.open) this.appear.enter();
    else if (changed.get('open') !== undefined) this.left = this.appear.exit();
  }
});
customElements.define('x-anchored', class extends Appearing {
  static styles = [
    surface,
    css\`:host { --x-appear-opacity: 0; --x-appear-scale: 0.96; --x-appear-distance: 8px; --x-appear-blur: 0px; --x-appear-origin: anchor; }\`,
    appearStyles({ motion: '.motion', open: '.surface.open', role: 'anchored', origin: 'anchor', appear: '--x-appear' }),
  ];
});
// Grown from its inline-end edge: under unfold along the one axis that leaves it, or on both (unfold: false).
customElements.define('x-edge', class extends Appearing {
  static styles = [surface, appearStyles({ motion: '.motion', open: '.surface.open', role: 'anchored', origin: 'inline-end' })];
});
customElements.define('x-edge-whole', class extends Appearing {
  static styles = [surface, appearStyles({ motion: '.motion', open: '.surface.open', role: 'anchored', origin: 'inline-end', unfold: false })];
});
customElements.define('x-size', class extends kept(LitElement) {
  static properties = { lines: { type: Number }, anchor: {}, axis: {}, text: {} };
  static styles = css\`
    :host { display: block; font: 16px/20px sans-serif; }
    .box { background: rgb(240, 240, 240); }
    :host([axis='inline']) .box { display: inline-block; white-space: nowrap; }
    :host([axis='inline']) .content { display: inline-block; }
    .line { block-size: 20px; background: rgb(0, 0, 0); color: rgb(255, 255, 255); }
  \`;
  size = new AnimatedSize(this, {
    box: () => this.renderRoot.querySelector('.box'),
    content: () => this.renderRoot.querySelector('.content'),
    anchor: () => this.anchor ?? 'auto',
    axis: this.getAttribute('axis') ?? 'block',
    still: () => this.still === true,
  });
  constructor() { super(); this.lines = 2; this.text = 'ab'; }
  render() {
    const lines = Array.from({ length: this.lines }, (_, i) => html\`<div class="line">\${this.text} \${i}</div>\`);
    return html\`<div class="box"><div class="content">\${lines}</div></div>\`;
  }
  updated(changed) {
    if (!this.hasUpdated || (!changed.has('lines') && !changed.has('text'))) return;
    if (changed.get('lines') === undefined && changed.get('text') === undefined) return;
    this.size.fit(this.animate !== false);
    this.renderRoot.querySelector('.line:last-child')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
});
const late = css\`
  :host { display: block; }
  .mark { block-size: 20px; background: rgb(255, 0, 0); transition: background-color var(--tanrei-sys-motion-role-state-default) linear; }
  .mark[data-on] { background: rgb(0, 128, 0); }
  .delayed { block-size: 20px; color: rgb(255, 0, 0); transition: color 0s linear var(--tanrei-sys-motion-role-state-default); }
  .delayed[data-on] { color: rgb(0, 128, 0); }
  .carrier { transition-property: none; transition-delay: var(--tanrei-sys-motion-duration-press-hold); }
\`;
class Late extends kept(LitElement) {
  render() { return html\`<div class="mark"></div><div class="delayed">d</div><span class="carrier"></span>\`; }
  firstUpdated() {
    // Measured, then written: the state's change follows a style, so it would move.
    const mark = this.renderRoot.querySelector('.mark');
    void mark.offsetWidth;
    mark.setAttribute('data-on', '');
    requestAnimationFrame(() => this.renderRoot.querySelector('.delayed').setAttribute('data-on', ''));
  }
}
customElements.define('x-settle', class extends Late {
  static styles = [late, settleStyles];
  settle = new Settle(this);
});
customElements.define('x-unsettled', class extends Late {
  static styles = [late];
});
customElements.define('x-settle-focus', class extends Late {
  static styles = [late, css\`:host(:focus) .mark { background: rgb(0, 0, 255); }\`, settleStyles];
  settle = new Settle(this);
});
`;

/** A page of the package's tokens with `body` in it and the elements defined by a module script at its end. */
async function open(page: Page, body: string, { head = '', html = '' }: { head?: string; html?: string } = {}) {
  await page.unroute(`${PAGE}**`);
  await page.route(`${PAGE}**`, (route) =>
    route.request().url().endsWith('/motion.js')
      ? route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: motionModule() })
      : route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="en" ${html}><head><meta charset="utf-8"><title>motion</title><style>${read('dist/tokens.css')}</style>${head}<style>body { margin: 0; font: 16px/20px sans-serif; } #stage { position: relative; block-size: 400px; }</style></head><body>${body}<script type="module">${ELEMENTS}</script></body></html>`,
        }),
  );
  await page.goto(PAGE);
  await page.waitForFunction(() => customElements.get('x-size') !== undefined);
}

/** The document has been painted once (as the module sees it), and two frames more have been drawn. */
const painted = (page: Page) =>
  page.evaluate(async () => {
    await (window as unknown as { __motion: { afterFirstPaint(): Promise<void> } }).__motion.afterFirstPaint();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });

/** Two frames drawn. */
const frames = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

const runs = (host: Locator) => host.evaluate((el: HTMLElement & { runs: string[] }) => [...el.runs]);

/**
 * Markup for the start of a body that reads what the page's frames paint, the same in every engine (where the
 * `transitionrun` events `runs()` keeps are not: Firefox and WebKit send none for a transition that ends in the task
 * that began it): from the first frame, in each frame where it is painted — after its layout, from a resize observer
 * made anew each frame, as test/frames.ts reads — `read` (the source of an in-page function of no argument that returns
 * a string, or null where there is nothing to read yet), until `count` frames have given a string. `paintedFrames()`
 * returns them.
 */
const readEachFrame = (read: string, count = 6) => `<script>(() => {
  const seen = (window.__painted = []);
  const frame = () => {
    const observer = new ResizeObserver(() => {
      observer.disconnect();
      const value = (${read})();
      if (value !== null) seen.push(value);
      if (seen.length < ${count}) requestAnimationFrame(frame);
    });
    observer.observe(document.documentElement);
  };
  requestAnimationFrame(frame);
})();</script>`;

/** What `readEachFrame()` read, once it has read `count` frames. */
const paintedFrames = async (page: Page, count = 6): Promise<string[]> => {
  const painted = () => page.evaluate(() => [...(window as unknown as { __painted: string[] }).__painted]);
  await expect.poll(async () => (await painted()).length).toBe(count);
  return painted();
};

/**
 * Sets `props` on `host` and, in the same task — once the update that draws them is done, before any frame has moved
 * what it started — holds every motion in `host`'s shadow root at `fraction` of its duration (paused there, so it
 * stays where it is however long the test takes). The motion is held from its start, never caught where the machine
 * has let it get to: a hold made a frame and a round trip later found a 300 ms motion over on a loaded machine, held
 * nothing, and the test read the surface at rest. A motion the page holds is the page's: test/frames.ts leaves it where
 * it is, and what the next change starts is sampled from there. Fails where the change started no motion to hold.
 */
const changeHeldAt = (host: Locator, props: Record<string, unknown>, fraction: number) =>
  host.evaluate(
    async (el, [source, change, at]) => {
      Object.assign(el, change);
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      // Asking flushes style: what the update started exists now (an appearance's, held at its start until the next
      // frame by the controller, which leaves one it finds held elsewhere alone).
      const every = (0, eval)(source as string) as (root: ShadowRoot) => Animation[];
      const held = every(el.shadowRoot!);
      if (!held.length) throw new Error(`${JSON.stringify(change)} started no motion to hold`);
      for (const animation of held) {
        animation.pause();
        animation.currentTime = Number(animation.effect!.getTiming().duration) * (at as number);
      }
      // Then two frames drawn with the motions standing still, so that what the test turns round is a held motion the
      // engine has drawn and sent the events of. Turned round before its first frame, in WebKit the entrance that
      // replaced a held exit was now and then missed by the sampling ("a motion began and ended between two frames":
      // 2 runs in 64 on a loaded machine, none in 64 with these frames). Held, the motions do not move meanwhile. A
      // frame is a resize observer's first report of the root, which every drawn frame gives and no page clock holds.
      for (let frame = 0; frame < 2; frame++)
        await new Promise<void>((resolve) => {
          const observer = new ResizeObserver(() => {
            observer.disconnect();
            resolve();
          });
          observer.observe(document.documentElement);
        });
    },
    [EVERY_ANIMATION, props, fraction] as const,
  );

/** Every motion in `host`'s shadow root played to its end at once — but those of the property `except`. */
const finishAll = (host: Locator, except = '') =>
  host.evaluate(
    (el, [source, kept]) => {
      const every = (0, eval)(source) as (root: ShadowRoot) => Animation[];
      for (const animation of every(el.shadowRoot!)) if (!kept || (animation as CSSTransition).transitionProperty !== kept) animation.finish();
    },
    [EVERY_ANIMATION, except] as const,
  );

/** The motion element of the surface in `root`: its opacity, its scale on each axis and its translation on the block axis. */
const surfaceProbe: Probe = (root) => {
  const motion = root.querySelector('x-appear, x-anchored')?.shadowRoot?.querySelector('.motion');
  if (!motion) return {};
  const style = getComputedStyle(motion);
  const [sx = '1', sy = sx] = style.scale === 'none' ? [] : style.scale.split(' ');
  const [, ty = '0px'] = style.translate === 'none' ? [] : style.translate.split(' ');
  return { opacity: Number(style.opacity), sx: Number(sx), sy: Number(sy), ty: Number.parseFloat(ty) };
};

const series = (seen: Frames, name: string) => [...seen.frames, seen.rest].map((frame) => Number(frame.probe[name]));

/**
 * What `name` of the probe takes over the frames of an entrance into a surface the act inserted (before the act there
 * is nothing to read, so `expectAnimated` does not apply): it moves over at least `least` frames.
 */
function expectEntered(seen: Frames, name: string, least = 4) {
  const values = series(seen, name);
  const steps = values.filter((value, i) => i > 0 && value !== values[i - 1]).length;
  expect(steps, `${name} changes in ${steps} frame(s): ${values.join(' → ')}`).toBeGreaterThanOrEqual(least);
}

test.describe('appearStyles and AppearController', () => {
  test('MOT-4: an overlay in the page\'s markup with open is open in the first frame, and no entrance runs — nor any transition into a state its contents write late (MOT-3)', async ({ page }) => {
    // The surface's fade and scale in each of the first six frames that draw it.
    const surface = `() => { const motion = document.querySelector('#a')?.shadowRoot?.querySelector('.motion'); return motion ? getComputedStyle(motion).opacity + ' ' + getComputedStyle(motion).scale : null; }`;
    await open(page, `${readEachFrame(surface)}<div id="stage"><x-appear id="a" open></x-appear></div>`);
    await painted(page);
    expect(await paintedFrames(page), 'open, whole, from the first frame that draws it').toEqual(Array(6).fill('1 none'));
    const host = page.locator('#a');
    expect(await runs(host)).toEqual([]);
    const motion = host.locator('.motion');
    await expect(motion).toHaveCSS('opacity', '1');
    await expect(motion).toHaveCSS('scale', 'none');
    await expect(motion).toHaveAttribute('data-tanrei-appear', '');
    await expect(host.locator('.row')).toHaveCSS('background-color', 'rgb(0, 128, 0)');
  });

  test('MOT-4: an overlay mounted open after the first paint plays its entrance from the start (opacity and scale from the appear tokens), while what is inside it settles', async ({ page }) => {
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const seen = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-appear id="a" open></x-appear>')), { probe: surfaceProbe });
    expect(seen.frames[0]!.probe).toMatchObject({ opacity: 0, sx: 0.96, sy: 0.96 });
    expect(seen.rest.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1 });
    expectEntered(seen, 'opacity');
    expectEntered(seen, 'sx');
    expectNoFlicker(seen);
    // The entrance is the role's (modal) on the enter curve; the row's late state is no motion.
    const opacity = seen.motions.find((motion) => motion.name === 'opacity')!;
    expect(opacity).toMatchObject({ on: 'div.motion', duration: await resolveToken(page, '--tanrei-sys-motion-role-appear-modal-enter', 'duration') });
    expect(seen.motions.filter((motion) => motion.on.startsWith('div.row'))).toEqual([]);
    expect(await runs(page.locator('#a'))).toEqual(expect.arrayContaining(['motion:opacity', 'motion:scale']));
    expect((await runs(page.locator('#a'))).filter((run) => run.startsWith('row:'))).toEqual([]);
  });

  test('an entrance begun at the end of a task that outlasts it starts in the first frame drawn after that task: none of it is over before it is drawn', async ({ page }) => {
    // WebKit dates a transition from the frame drawn last, which stands still while a task runs: a combobox's list,
    // opened by a key whose task rendered its rows for 200–340 ms on a two-core runner, had its 300 ms entrance over
    // before its first frame, dropped without a transition event. The task here is held for longer than the entrance
    // (modal: 350 ms under the default system) and the first frame after it is read in its frame callback, as drawn.
    await open(page, '<div id="stage"><x-appear id="a"></x-appear></div>');
    await painted(page);
    const host = page.locator('#a');
    const first = await host.evaluate(async (el) => {
      const appear = el as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
      const motion = el.shadowRoot!.querySelector('.motion')!;
      appear.open = true;
      await appear.updateComplete;
      const end = performance.now() + 500;
      while (performance.now() < end);
      return new Promise<{ opacity: number; scale: string }>((resolve) =>
        requestAnimationFrame(() => {
          const style = getComputedStyle(motion);
          resolve({ opacity: Number(style.opacity), scale: style.scale });
        }),
      );
    });
    expect(first, 'the first frame after the task draws the entrance at its start').toEqual({ opacity: 0, scale: '0.96' });
    await expect(host.locator('.motion')).toHaveCSS('opacity', '1');
    expect(await runs(host)).toEqual(expect.arrayContaining(['motion:opacity', 'motion:scale']));
  });

  test('an exit begun at the end of a task that outlasts it starts in the first frame drawn after that task, and exit() resolves true when it has played', async ({ page }) => {
    // The same for the way out: WebKit dated an exit begun in a task from the frame drawn before it, so a surface closed
    // at the end of a task longer than its exit (modal: 300 ms under the default system) was drawn at rest, gone, in the
    // first frame after it.
    await open(page, '<div id="stage"><x-appear id="a"></x-appear></div>');
    await painted(page);
    const host = page.locator('#a');
    await host.evaluate((el: HTMLElement & { open: boolean }) => (el.open = true));
    await expect(host.locator('.motion')).toHaveCSS('opacity', '1');
    await finishAll(host);
    const first = await host.evaluate(async (el) => {
      const appear = el as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
      const motion = el.shadowRoot!.querySelector('.motion')!;
      appear.open = false;
      await appear.updateComplete;
      const end = performance.now() + 500;
      while (performance.now() < end);
      return new Promise<{ opacity: number; scale: number; at: string[] }>((resolve) =>
        requestAnimationFrame(() => {
          const style = getComputedStyle(motion);
          const at = motion.getAnimations().map((animation) => `${(animation as CSSTransition).transitionProperty} at ${Math.round(Number(animation.currentTime))} ms`);
          // At rest the scale is `none`; held at the start of its exit, `1`.
          resolve({ opacity: Number(style.opacity), scale: style.scale === 'none' ? 1 : Number.parseFloat(style.scale), at });
        }),
      );
    });
    expect(first.at.length, `it moves out: ${first.at.join(', ')}`).toBeGreaterThan(0);
    expect(first.at.filter((motion) => !motion.endsWith(' at 0 ms')), 'every motion of the exit stands at its start').toEqual([]);
    expect({ opacity: first.opacity, scale: first.scale }, 'the first frame after the task draws the exit at its start: the surface whole').toEqual({ opacity: 1, scale: 1 });
    expect(await host.evaluate((el) => (el as HTMLElement & { left: Promise<boolean> }).left), 'exit() resolves true once its exit has played').toBe(true);
    await expect(host.locator('.motion')).toHaveCSS('opacity', '0');
  });

  test('appear.blur of 0 (every shipped system) is no filter at all: the surface has none closed or open, and no transition of filter runs; a blur a layer sets is drawn closed', async ({ page }) => {
    // WebKit (Playwright's build on Linux) crashes or stalls a page while a transition of `filter` runs, blur(0px) to
    // none included: a popover opened and closed in a loop lost its page within 150 rounds in 8 runs of 8.
    await open(page, '<div id="stage"><x-appear id="a"></x-appear></div><div id="blurred" style="--tanrei-sys-motion-appear-blur: 4px"><x-appear id="b"></x-appear></div>');
    await painted(page);
    const host = page.locator('#a');
    await expect(host.locator('.motion')).toHaveCSS('filter', 'none');
    await host.evaluate((el) => void ((el as HTMLElement & { open: boolean }).open = true));
    await expect(host.locator('.motion')).toHaveCSS('opacity', '1');
    await expect(host.locator('.motion')).toHaveCSS('filter', 'none');
    expect(await runs(host)).toEqual(expect.arrayContaining(['motion:opacity', 'motion:scale']));
    expect(await runs(host)).not.toContain('motion:filter');
    await expect(page.locator('#b .motion')).toHaveCSS('filter', 'blur(4px)');
  });

  test('appear.distance of 0 (every shipped system) is no translate at all: the surface has none closed or open, and no transition of translate runs, in and out; a distance a layer sets is moved', async ({ page }) => {
    // From `0px 0px` to `none`, which moves nothing, WebKit still runs a transition of `translate` beside the fade and
    // the scale. A browser without style container queries keeps `0px 0px` closed, and runs it.
    await open(page, '<div id="stage"><x-appear id="a"></x-appear><x-anchored id="b" style="--x-appear-distance: 0px"></x-anchored><x-anchored id="c"></x-anchored></div>');
    await painted(page);
    for (const id of ['a', 'b']) {
      const host = page.locator(`#${id}`);
      await expect(host.locator('.motion'), `#${id} closed`).toHaveCSS('translate', 'none');
      await host.evaluate((el) => void ((el as HTMLElement & { open: boolean }).open = true));
      await expect(host.locator('.motion')).toHaveCSS('opacity', '1');
      await expect(host.locator('.motion'), `#${id} open`).toHaveCSS('translate', 'none');
      await host.evaluate((el: HTMLElement & { open: boolean; updateComplete: Promise<unknown> }) => {
        el.open = false;
        return el.updateComplete;
      });
      expect(await host.evaluate(async (el: HTMLElement & { left: Promise<boolean> }) => el.left), `#${id}: the exit played to its end`).toBe(true);
      const seen = await runs(host);
      expect(seen, `#${id}: the entrance and the exit fade and scale`).toEqual(expect.arrayContaining(['motion:opacity', 'motion:scale']));
      expect(seen, `#${id}: no translate in or out`).not.toContain('motion:translate');
    }
    // 8 px toward the anchor (the layer's own distance): moved closed, and moved in.
    const moved = page.locator('#c');
    await expect(moved.locator('.motion')).toHaveCSS('translate', '0px -8px');
    await moved.evaluate((el) => void ((el as HTMLElement & { open: boolean }).open = true));
    await expect(moved.locator('.motion')).toHaveCSS('translate', 'none');
    expect(await runs(moved)).toContain('motion:translate');
  });

  test('MOT-2: an entrance turned round goes on from the value shown, and back again; the exit that was turned round resolves false', async ({ page, browserName }) => {
    // Firefox starts a transition that replaces one a script holds (paused and set to a time) from the held one's value
    // at the timeline's time, not at the time it was held at: held at 40 % of a linear fade drawn at 0.4, the fade that
    // replaces it starts from 0.003 to 0.12 (measured). A running motion turned round starts from its value at the
    // moment of the change there too, which a test can only hold by holding it. So in Firefox the start is not compared
    // with the value held; the rest — one continuous motion from wherever it starts, to the closed or the open state —
    // is held in every engine.
    const exact = browserName !== 'firefox';
    await open(page, '<div id="stage"><x-appear id="a"></x-appear></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#a');
    // Opened, and held 40 % of the way in.
    await changeHeldAt(host, { open: true }, 0.4);
    const out = await sampleFrames(stage, () => host.evaluate((el: HTMLElement & { open: boolean }) => (el.open = false)), { probe: surfaceProbe });
    const shown = Number(out.before.probe.opacity);
    expect(shown, 'held part of the way in').toBeGreaterThan(0.2);
    expect(shown).toBeLessThan(0.98);
    if (exact) {
      expect(Number(out.frames[0]!.probe.opacity), 'the exit starts from the opacity shown').toBeCloseTo(shown, 2);
      expect(Number(out.frames[0]!.probe.sx)).toBeCloseTo(Number(out.before.probe.sx), 3);
    }
    expect(out.rest.probe).toMatchObject({ opacity: 0, sx: 0.96 });
    expectNoFlicker(out);
    expectAnimated(out, 'opacity', { minSteps: 4 });
    expect(await host.evaluate((el: HTMLElement & { left: Promise<boolean> }) => el.left), 'the exit played to its end').toBe(true);
    // Open again, closed, held 40 % of the way out, and opened: back up from where it is.
    await host.evaluate((el: HTMLElement & { open: boolean }) => (el.open = true));
    await finishAll(host);
    await changeHeldAt(host, { open: false }, 0.4);
    const back = await sampleFrames(stage, () => host.evaluate((el: HTMLElement & { open: boolean }) => (el.open = true)), { probe: surfaceProbe });
    const left = Number(back.before.probe.opacity);
    expect(left).toBeGreaterThan(0.02);
    expect(left).toBeLessThan(0.98);
    if (exact) expect(Number(back.frames[0]!.probe.opacity), 'the entrance starts from the opacity shown').toBeCloseTo(left, 2);
    expect(back.rest.probe).toMatchObject({ opacity: 1, sx: 1 });
    expectNoFlicker(back);
    expectAnimated(back, 'opacity', { minSteps: 4 });
    expect(await host.evaluate((el: HTMLElement & { left: Promise<boolean> }) => el.left), 'an exit turned round did not leave').toBe(false);
  });

  test('exit() resolves when the exit\'s transitions have finished, on a held page clock (no timer, no frame callback), and not before', async ({ page }) => {
    await open(page, '<div id="stage"><x-appear id="a" open></x-appear></div>');
    await painted(page);
    const host = page.locator('#a');
    await holdClock(page);
    // Held half way out: the exit has not finished, and nothing has resolved it.
    await changeHeldAt(host, { open: false }, 0.5);
    await host.evaluate((el: HTMLElement & { left: Promise<boolean>; settledAs?: boolean }) => void el.left.then((left) => (el.settledAs = left)));
    await host.evaluate(() => new Promise((resolve) => queueMicrotask(() => resolve(null))));
    expect(await host.evaluate((el: HTMLElement & { settledAs?: boolean }) => el.settledAs), 'still leaving').toBeUndefined();
    await finishAll(host);
    expect(await host.evaluate(async (el: HTMLElement & { left: Promise<boolean> }) => el.left)).toBe(true);
  });

  test('exit() waits for the transitions that replace its own: the side it leaves toward changed while it ran', async ({ page }) => {
    await open(page, '<div id="stage"><x-anchored id="a" open></x-anchored></div>');
    await painted(page);
    const host = page.locator('#a');
    await changeHeldAt(host, { open: false }, 0.5);
    await host.evaluate((el: HTMLElement & { left: Promise<boolean>; settledAs?: boolean }) => void el.left.then((left) => (el.settledAs = left)));
    // Moved to the other side: the translation it leaves along is replaced (from where it is, toward the new side)…
    await changeHeldAt(host, { side: 'top' }, 0.5);
    await expect(host.locator('.motion')).not.toHaveCSS('translate', 'none');
    // …and while that one still runs (held), the others finish: the exit has not.
    await finishAll(host, 'translate');
    await frames(page);
    expect(await host.evaluate((el: HTMLElement & { settledAs?: boolean }) => el.settledAs), 'still leaving while the new translation runs').toBeUndefined();
    await finishAll(host);
    expect(await host.evaluate(async (el: HTMLElement & { left: Promise<boolean> }) => el.left)).toBe(true);
  });

  for (const tag of ['x-appear', 'x-own']) {
    test(`MOT-7: closed or leaving, the surface (${tag === 'x-appear' ? 'its open state on a box round it' : 'its open state on itself'}) takes no pointer — a press where it is still drawn reaches what lies under it, and the pointer on it is not hover; told to open again while it leaves, it takes the pointer at once`, async ({ page }) => {
      // What lies under the surface: a button where its box is drawn (100, 100; 120 × 80), before it in the document.
      await open(page, `<div id="stage"><button id="under" type="button" style="position: absolute; inset-block-start: 100px; inset-inline-start: 100px; inline-size: 120px; block-size: 80px; margin: 0">under</button><${tag} id="a" open></${tag}></div>`);
      await painted(page);
      await page.locator('#under').evaluate((el) => el.addEventListener('click', () => ((window as unknown as { pressed: number }).pressed = ((window as unknown as { pressed?: number }).pressed ?? 0) + 1)));
      const host = page.locator('#a');
      const at = { x: 160, y: 140 };
      const hit = () => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id ?? null, at);
      const pressed = () => page.evaluate(() => (window as unknown as { pressed?: number }).pressed ?? 0);
      // Open, it takes the press.
      expect(await hit(), 'open, the surface is what lies at its centre').toBe('a');
      // Leaving, held half way out: still drawn, and closed for the pointer.
      await changeHeldAt(host, { open: false }, 0.5);
      const opacity = Number(await host.locator('.motion').evaluate((el) => getComputedStyle(el).opacity));
      expect(opacity, 'still drawn while it leaves').toBeGreaterThan(0.05);
      expect(await hit(), 'leaving, what lies under it is at its centre').toBe('under');
      await page.mouse.click(at.x, at.y);
      expect(await pressed(), 'a click there reaches what lies under it').toBe(1);
      expect(await host.locator('.motion').evaluate((el) => el.matches(':hover')), 'the pointer on it is not hover').toBe(false);
      // Told to open again while it leaves: it takes the pointer from then on, while it enters.
      await changeHeldAt(host, { open: true }, 0.5);
      expect(await hit(), 'entering again, it takes the pointer').toBe('a');
      // Closed at rest (drawn transparent here, where a component takes it out of the top layer): still none.
      await host.evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<unknown>; left: Promise<boolean> }) => {
        el.open = false;
        await el.updateComplete;
      });
      await finishAll(host);
      expect(await host.evaluate(async (el: HTMLElement & { left: Promise<boolean> }) => el.left)).toBe(true);
      expect(await hit(), 'closed, what lies under it is at its centre').toBe('under');
      await page.mouse.click(at.x, at.y);
      expect(await pressed()).toBe(2);
    });
  }

  test('an anchored surface starts toward its anchor and grows from the edge that faces it; under unfold (m3-like) it scales along the one axis that leaves the anchor', async ({ page }) => {
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const below = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-anchored id="a" open></x-anchored>')), { probe: surfaceProbe });
    expect(below.frames[0]!.probe).toMatchObject({ opacity: 0, sx: 0.96, sy: 0.96, ty: -8 });
    await expect(page.locator('#a .motion')).toHaveCSS('transform-origin', '60px 0px');
    await stage.evaluate((el) => (el.innerHTML = ''));
    const above = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-anchored id="b" side="top" open></x-anchored>')), { probe: surfaceProbe });
    expect(above.frames[0]!.probe).toMatchObject({ ty: 8 });
    await expect(page.locator('#b .motion')).toHaveCSS('transform-origin', '60px 80px');

    await open(page, '<div id="stage"></div>', { head: `<style>${read('../web-gallery/dist/systems/m3-like.css')}</style>`, html: 'data-tanrei-system="m3-like"' });
    await painted(page);
    const unfolded = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-appear id="c" open></x-appear><x-anchored id="d" open style="--x-appear-scale: var(--tanrei-sys-motion-appear-scale); --x-appear-distance: 0px"></x-anchored>')), {
      probe: (root) => {
        const read = (tag: string) => {
          const motion = root.querySelector(tag)?.shadowRoot?.querySelector('.motion');
          if (!motion) return '';
          const [x = '1', y = x] = getComputedStyle(motion).scale.replace('none', '').split(' ').filter(Boolean);
          return `${Number(x)} ${Number(y)}`;
        };
        return { centre: read('x-appear'), anchored: read('x-anchored') };
      },
    });
    // From the centre both axes unfold; below an anchor the width is whole and the height unfolds from 0.
    expect(unfolded.frames[0]!.probe).toEqual({ centre: '0 0', anchored: '1 0' });
  });

  test('a surface grown from an edge unfolds under unfold along the one axis that leaves it, and on both axes from that edge where it asks for no unfolding (unfold: false, a FAB menu’s item)', async ({ page }) => {
    await open(page, '<div id="stage"></div>', { head: `<style>${read('../web-gallery/dist/systems/m3-like.css')}</style>`, html: 'data-tanrei-system="m3-like"' });
    await painted(page);
    const stage = page.locator('#stage');
    const seen = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-edge open></x-edge><x-edge-whole open></x-edge-whole>')), {
      probe: (root) => {
        const read = (tag: string) => {
          const motion = root.querySelector(tag)?.shadowRoot?.querySelector('.motion');
          if (!motion) return '';
          const style = getComputedStyle(motion);
          const [x = '1', y = x] = style.scale.replace('none', '').split(' ').filter(Boolean);
          return `${Number(x)} ${Number(y)} at ${style.transformOrigin}`;
        };
        return { unfolding: read('x-edge'), whole: read('x-edge-whole') };
      },
    });
    // m3-like starts a surface from scale 0: along the inline axis only, or on both; from the middle of the end edge.
    expect(seen.frames[0]!.probe).toEqual({ unfolding: '0 1 at 120px 40px', whole: '0 0 at 120px 40px' });
    expect(seen.rest.probe).toEqual({ unfolding: '1 1 at 120px 40px', whole: '1 1 at 120px 40px' });
  });

  test('enter(true) and exit(true) are made at once: no transition runs, and exit(true) resolves in the task that asks for it', async ({ page }) => {
    await open(page, '<div id="stage"><x-appear id="a"></x-appear></div>');
    await painted(page);
    const host = page.locator('#a');
    // Open and closed at once, each read in the task that asks: whole, then where it starts.
    // The open state written as a component writes it, and the controller told at once: whole, then where it starts —
    // each read in the task that asks, before anything has resolved.
    const seen = await host.evaluate(async (el: HTMLElement & { appear: { enter(at: boolean): void; exit(at: boolean): Promise<boolean> } }) => {
      const surface = el.shadowRoot!.querySelector('.surface')!;
      const motion = el.shadowRoot!.querySelector('.motion')!;
      surface.classList.add('open');
      el.appear.enter(true);
      const opened = [getComputedStyle(motion).opacity, getComputedStyle(motion).scale];
      surface.classList.remove('open');
      const leaving = el.appear.exit(true);
      const closed = [getComputedStyle(motion).opacity, getComputedStyle(motion).scale];
      return { opened, closed, settled: await leaving };
    });
    expect(seen).toEqual({ opened: ['1', 'none'], closed: ['0', '0.96'], settled: true });
    await frames(page);
    expect((await runs(host)).filter((run) => run.startsWith('motion:'))).toEqual([]);
  });

  test('enter(true) with an update of the host pending holds the transitions until that update: a read of the style before it starts no entrance, and enter() in the same turn still plays its entrance', async ({ page }) => {
    // A popover crossing back from a sheet to its anchor writes its open state outside its render (the top layer) and
    // is told at once while its own update is pending; another component's read of the style in that turn (a token
    // written on the root) came before that update, and started the fade the update then finished at once. The read
    // itself shows it in every engine (the start of the entrance, opacity 0); only Chromium also sent its
    // `transitionrun`, Firefox and WebKit dropping the transition finished before its event.
    await open(page, '<div id="stage"><x-appear id="a"></x-appear><x-appear id="b"></x-appear></div>');
    await painted(page);
    type Told = HTMLElement & { appear: { enter(at?: boolean): void }; requestUpdate(): void; isUpdatePending: boolean; updateComplete: Promise<unknown> };
    const host = page.locator('#a');
    const seen = await host.evaluate(async (el: Told) => {
      const surface = el.shadowRoot!.querySelector('.surface')!;
      const motion = el.shadowRoot!.querySelector('.motion') as HTMLElement;
      const transitions = () => `${motion.style.getPropertyValue('transition-property')} ${motion.style.getPropertyPriority('transition-property')}`.trim();
      el.requestUpdate();
      const pending = el.isUpdatePending;
      surface.classList.add('open');
      el.appear.enter(true);
      const held = transitions();
      // The turn's other read, before the update: the open look at once, not the start of an entrance.
      const read = [getComputedStyle(motion).opacity, getComputedStyle(motion).scale];
      await el.updateComplete;
      return { pending, held, read, released: transitions(), opened: [getComputedStyle(motion).opacity, getComputedStyle(motion).scale] };
    });
    expect(seen).toEqual({ pending: true, held: 'none important', read: ['1', 'none'], released: '', opened: ['1', 'none'] });
    await frames(page);
    expect((await runs(host)).filter((run) => run.startsWith('motion:')), 'no transition of the surface ran').toEqual([]);
    // Animated, the same turn (an update pending, a read before it) plays the entrance from its start: nothing is held.
    const stage = page.locator('#stage');
    const animated = page.locator('#b');
    let held = '';
    const entered = await sampleFrames(
      stage,
      async () => {
        held = await animated.evaluate(async (el: Told) => {
          const motion = el.shadowRoot!.querySelector('.motion') as HTMLElement;
          el.requestUpdate();
          el.shadowRoot!.querySelector('.surface')!.classList.add('open');
          el.appear.enter();
          const value = motion.style.getPropertyValue('transition-property');
          void getComputedStyle(motion).opacity;
          await el.updateComplete;
          return value;
        });
      },
      { probe: (root) => ({ opacity: Number(getComputedStyle(root.querySelector('#b')!.shadowRoot!.querySelector('.motion')!).opacity) }) },
    );
    expect(held, 'an animated entrance holds no transition').toBe('');
    expect(entered.frames[0]!.probe.opacity, 'its first frame is its start').toBe(0);
    expect(entered.rest.probe.opacity).toBe(1);
    expectEntered(entered, 'opacity');
    expect(await runs(animated)).toEqual(expect.arrayContaining(['motion:opacity', 'motion:scale']));
  });

  test('exit() of a surface that content-visibility skips — its box hidden, or auto and out of the window — resolves true at once with the surface in its closed state: nothing of it is drawn, and Firefox left its transitions pending there until the box was drawn again', async ({ page }) => {
    for (const [how, style] of [
      ['hidden', 'content-visibility: hidden'],
      ['auto, out of the window', 'content-visibility: auto; margin-block-start: 3000px'],
    ] as const) {
      await open(page, '<div id="stage"><div id="box"><x-appear id="a" open></x-appear></div></div>');
      await painted(page);
      const seen = await page.locator('#a').evaluate(async (el: HTMLElement & { open: boolean; left: Promise<boolean>; updateComplete: Promise<unknown> }, css) => {
        const twoFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        el.parentElement!.style.cssText = css;
        // Two frames drawn, in which the engine decides that the box is skipped (auto: out of the window).
        await twoFrames();
        const skipped = !el.checkVisibility({ contentVisibilityAuto: true });
        el.open = false;
        await el.updateComplete;
        let settled: boolean | undefined;
        void el.left.then((left) => (settled = left));
        await twoFrames();
        return { skipped, settled, opacity: getComputedStyle(el.shadowRoot!.querySelector('.motion')!).opacity };
      }, style);
      expect(seen, how).toEqual({ skipped: true, settled: true, opacity: '0' });
    }
  });

  test('drawAtOnce(): a surface placed on another side after its style was read starts its entrance from that side, not from the one its style gave it before', async ({ page }) => {
    await open(page, '<div id="stage"><x-anchored id="a"></x-anchored></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#a');
    // Read for its size below its anchor (as a placement reads it), then placed above it, then opened: in one task.
    const place = (drawn: boolean) =>
      host.evaluate((el: HTMLElement & { open: boolean; appear: { drawAtOnce(): void } }, draw) => {
        const surface = el.shadowRoot!.querySelector('.surface') as HTMLElement;
        void getComputedStyle(el.shadowRoot!.querySelector('.motion')!).translate;
        surface.dataset.side = 'top';
        if (draw) el.appear.drawAtOnce();
        el.open = true;
      }, drawn);
    const placed = await sampleFrames(stage, () => place(true), { probe: surfaceProbe });
    expect(placed.frames[0]!.probe).toMatchObject({ opacity: 0, ty: 8 });
    expectNoFlicker(placed);
    // Without it, the entrance starts from the side it was read on: moving across its anchor (the old code's frame).
    await host.evaluate((el: HTMLElement & { open: boolean }) => (el.open = false));
    await finishAll(host);
    await host.evaluate((el: HTMLElement) => ((el.shadowRoot!.querySelector('.surface') as HTMLElement).dataset.side = 'bottom'));
    // (Closed, it moves to the start of its new side: that too is played to its end.)
    await frames(page);
    await finishAll(host);
    await frames(page);
    const unplaced = await sampleFrames(stage, () => place(false), { probe: surfaceProbe });
    expect(Number(unplaced.frames[0]!.probe.ty)).toBeLessThan(0);
  });

  test('keep(): a surface taken out of the top layer and put back while it leaves goes on from the value shown when it is opened again, not from its start', async ({ page }) => {
    await open(page, '<div id="stage"><x-appear id="a" open></x-appear></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#a');
    await changeHeldAt(host, { open: false }, 0.5);
    const shown = Number(await host.locator('.motion').evaluate((el) => getComputedStyle(el).opacity));
    expect(shown).toBeGreaterThan(0.2);
    expect(shown).toBeLessThan(0.98);
    // Out of the layout and back (as `hidePopover()` and `showPopover()` take a popover out and put it back), then opened.
    const back = await sampleFrames(
      stage,
      () =>
        host.evaluate((el: HTMLElement & { open: boolean; appear: { keep(during: () => void): void } }) => {
          const surface = el.shadowRoot!.querySelector('.surface') as HTMLElement;
          el.appear.keep(() => {
            surface.style.display = 'none';
            void surface.offsetWidth;
            surface.style.display = '';
          });
          el.open = true;
        }),
      { probe: surfaceProbe },
    );
    expect(Number(back.frames[0]!.probe.opacity), 'the entrance starts from the opacity shown').toBeCloseTo(shown, 1);
    expect(back.rest.probe).toMatchObject({ opacity: 1, sx: 1 });
    expectNoFlicker(back);
  });

  test('MOT-6: under reduced motion an appearance is a cross-fade over role.reduced, with no scale and no distance', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const seen = await sampleFrames(stage, () => stage.evaluate((el) => el.insertAdjacentHTML('beforeend', '<x-anchored id="a" open></x-anchored>')), { probe: surfaceProbe });
    expect(seen.frames[0]!.probe).toMatchObject({ opacity: 0, sx: 1, sy: 1, ty: 0 });
    expect(seen.motions.filter((motion) => motion.on === 'div.motion').map((motion) => [motion.name, motion.duration])).toEqual([['opacity', 100]]);
    expectEntered(seen, 'opacity');
  });
});

/** The box of `<x-size>` in `root`: its edges, its first and last lines' edges, its first line's inline start, and its scroll. */
const sizeProbe: Probe = (root) => {
  const host = root.querySelector('x-size')!;
  const box = host.shadowRoot!.querySelector('.box')!;
  const lines = host.shadowRoot!.querySelectorAll('.line');
  const b = box.getBoundingClientRect();
  const first = lines[0]!.getBoundingClientRect();
  const last = lines[lines.length - 1]!.getBoundingClientRect();
  const content = host.shadowRoot!.querySelector('.content')!.getBoundingClientRect();
  return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height, width: b.width, first: first.top, last: last.bottom, contentLeft: content.left, contentRight: content.right, scrollTop: box.scrollTop, scrollLeft: box.scrollLeft };
};

const setLines = (host: Locator, lines: number) => host.evaluate((el: HTMLElement & { lines: number }, n) => (el.lines = n), lines);

/** The steps of a series, as fractions of the whole change: none is more than `most` of it, and none goes back. */
function expectOneMotion(values: number[], most = 0.35) {
  const total = values.at(-1)! - values[0]!;
  const steps = values.slice(1).map((value, i) => (value - values[i]!) / total);
  expect(steps.every((step) => step >= -0.001), `it never goes back: ${values.join(' → ')}`).toBe(true);
  expect(Math.max(...steps), `no step is more than ${most * 100} % of the change: ${values.join(' → ')}`).toBeLessThanOrEqual(most);
}

test.describe('AnimatedSize', () => {
  test('MOT-5: a box that grows and shrinks keeps its first line at its top, scrolls nothing (a line scrolled into view included) and moves in its layout', async ({ page }) => {
    await open(page, '<div id="stage"><x-size id="s"></x-size><div id="after" style="block-size: 10px; background: rgb(0, 0, 0)"></div></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#s');
    const probe: Probe = (root) => {
      const box = root.querySelector('x-size')!.shadowRoot!.querySelector('.box')!;
      const line = root.querySelector('x-size')!.shadowRoot!.querySelector('.line')!;
      return { top: box.getBoundingClientRect().top, bottom: box.getBoundingClientRect().bottom, height: box.getBoundingClientRect().height, first: line.getBoundingClientRect().top, scrollTop: box.scrollTop, after: root.querySelector('#after')!.getBoundingClientRect().top };
    };
    const grown = await sampleFrames(stage, () => setLines(host, 5), { probe });
    expect(grown.rest.probe.height).toBe(100);
    expectAnchored(grown, 'first', 'top');
    expectAnchored(grown, 'scrollTop', 0);
    // What stands after the box follows its edge in every frame: its size changes in its layout.
    expectAnchored(grown, 'after', 'bottom');
    expectAnimated(grown, 'height', { minSteps: 4 });
    expectNoFlicker(grown);
    expect(grown.motions.map((motion) => [motion.name, motion.duration])).toEqual([[expect.stringMatching(/^(block-size|height)$/), 300]]);
    const shrunk = await sampleFrames(stage, () => setLines(host, 1), { probe });
    expect(shrunk.rest.probe.height).toBe(20);
    expectAnchored(shrunk, 'first', 'top');
    expectAnchored(shrunk, 'scrollTop', 0);
    expectAnimated(shrunk, 'height', { minSteps: 4 });
    expectNoFlicker(shrunk);
    await expect(host.locator('.box')).not.toHaveAttribute('data-resizing');
    expect(await host.locator('.box').evaluate((box: HTMLElement) => box.style.cssText), 'nothing is left written on the box').toBe('');
  });

  test('MOT-5: docked to its container\'s end, the box keeps its content at its end edge (anchor auto) — or at its start, asked for', async ({ page }) => {
    const docked = '<div id="stage" style="display: flex; flex-direction: column; justify-content: flex-end; block-size: 300px"><x-size id="s"></x-size></div>';
    await open(page, docked);
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#s');
    const end = await sampleFrames(stage, () => setLines(host, 5), { probe: sizeProbe });
    expectAnchored(end, 'last', 'bottom');
    expectAnchored(end, 'bottom', 0);
    expectAnchored(end, 'scrollTop', 0);
    expectAnimated(end, 'top', { minSteps: 4 });
    expectNoFlicker(end);
    const shrunk = await sampleFrames(stage, () => setLines(host, 2), { probe: sizeProbe });
    expectAnchored(shrunk, 'last', 'bottom');
    expectAnchored(shrunk, 'scrollTop', 0);
    await host.evaluate((el: HTMLElement & { anchor: string }) => (el.anchor = 'start'));
    const start = await sampleFrames(stage, () => setLines(host, 5), { probe: sizeProbe });
    expectAnchored(start, 'first', 'top');
    expectAnchored(start, 'scrollTop', 0);
    expectAnimated(start, 'top', { minSteps: 4 });
  });

  test('a change while the box moves goes on from the size shown as one motion: the motion it replaces, and the late cancellation of its transition, end nothing', async ({ page }) => {
    await open(page, '<div id="stage"><x-size id="s"></x-size></div>');
    await painted(page);
    const stage = page.locator('#stage');
    const host = page.locator('#s');
    // 2 → 4 lines, held a third of the way.
    await changeHeldAt(host, { lines: 4 }, 1 / 3);
    const seen = await sampleFrames(stage, () => setLines(host, 6), { probe: sizeProbe });
    const heights = [Number(seen.before.probe.height), ...series(seen, 'height')];
    expect(heights[0], 'held part of the way').toBeGreaterThan(40);
    expect(heights[0]).toBeLessThan(80);
    expect(heights.at(-1)).toBe(120);
    expect(Number(seen.frames[0]!.probe.height), 'from the size shown').toBeCloseTo(heights[0]!, 1);
    expectOneMotion(heights);
    expectAnimated(seen, 'height', { minSteps: 8 });
    expectAnchored(seen, 'first', 'top');
    expectAnchored(seen, 'scrollTop', 0);
    expect(seen.complete).toBe(true);
  });

  test('fit(false) in the middle of a motion makes the change at once: the running transition is stopped, not left to hold the box', async ({ page }) => {
    await open(page, '<div id="stage"><x-size id="s"></x-size></div>');
    await painted(page);
    const host = page.locator('#s');
    await changeHeldAt(host, { lines: 4 }, 1 / 3);
    await host.evaluate(async (el) => {
      // The element's own `animate` switch shadows Element's animate() method, so it is not typed as an HTMLElement.
      const size = el as unknown as { animate: boolean; lines: number; updateComplete: Promise<unknown> };
      size.animate = false;
      size.lines = 5;
      await size.updateComplete;
    });
    await expect(host.locator('.box')).toHaveCSS('height', '100px');
    await frames(page);
    await expect(host.locator('.box')).toHaveCSS('height', '100px');
    await expect(host.locator('.box')).not.toHaveAttribute('data-resizing');
  });

  test('at once: under reduced motion (MOT-6), while still() answers true, and where the role takes no time', async ({ page }) => {
    for (const how of ['reduced', 'still', 'no time'] as const) {
      await page.emulateMedia({ reducedMotion: how === 'reduced' ? 'reduce' : 'no-preference' });
      await open(page, '<div id="stage"><x-size id="s"></x-size></div>');
      await painted(page);
      const host = page.locator('#s');
      if (how === 'still') await host.evaluate((el: HTMLElement & { still: boolean }) => (el.still = true));
      if (how === 'no time') await rootTokens(page, { '--tanrei-dial-motion-unit': '0ms' });
      const stage = page.locator('#stage');
      const seen = await sampleFrames(stage, () => setLines(host, 4), { probe: sizeProbe });
      expect(seen.motions, how).toEqual([]);
      expectFirstFrameAtRest(seen);
      expect(seen.rest.probe.height, how).toBe(80);
      await expect(host.locator('.box'), how).not.toHaveAttribute('data-resizing');
    }
  });

  test('on the inline axis the content keeps its place at the inline start, in either direction, and is not laid out again on the way', async ({ page }) => {
    for (const dir of ['ltr', 'rtl'] as const) {
      await open(page, `<div id="stage" dir="${dir}"><x-size id="s" axis="inline" lines="1"></x-size></div>`);
      await painted(page);
      const stage = page.locator('#stage');
      const host = page.locator('#s');
      const seen = await sampleFrames(stage, () => host.evaluate((el: HTMLElement & { text: string }) => (el.text = 'abcdefghijkl')), { probe: sizeProbe });
      expectAnimated(seen, 'width', { minSteps: 4 });
      if (dir === 'ltr') expectAnchored(seen, 'contentLeft', 'left');
      else expectAnchored(seen, 'contentRight', 'right');
      expectAnchored(seen, 'scrollLeft', 0);
      // The line is as tall as one line in every frame: it was never wrapped by the narrower box.
      expectAnchored(seen, 'last', 'first');
    }
  });
});

test.describe('Settle', () => {
  test('MOT-3: from its connection until two frames after its first update the host settles, and no transition starts in it — a delayed one included', async ({ page }) => {
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const seen = await page.locator('#stage').evaluate(async (stage) => {
      const el = document.createElement('x-settle') as HTMLElement & { updateComplete: Promise<unknown> };
      stage.append(el);
      const connected = el.hasAttribute('data-tanrei-settling');
      await el.updateComplete;
      const updated = el.hasAttribute('data-tanrei-settling');
      const carrier = getComputedStyle(el.shadowRoot!.querySelector('.carrier')!).transitionDelay;
      // In each of the next four frames, whether it settles as the frame is drawn (read after the element's own callbacks),
      // and what the frame paints of the two late states, read where it is painted (after its layout).
      const [mark, delayed] = [el.shadowRoot!.querySelector('.mark')!, el.shadowRoot!.querySelector('.delayed')!];
      const drawn: boolean[] = [];
      const paintedStates: string[] = [];
      await new Promise<void>((resolve) => {
        const tick = () => {
          drawn.push(el.hasAttribute('data-tanrei-settling'));
          const observer = new ResizeObserver(() => {
            observer.disconnect();
            paintedStates.push(`${getComputedStyle(mark).backgroundColor}, ${delayed.hasAttribute('data-on') ? getComputedStyle(delayed).color : 'not written yet'}`);
            if (drawn.length < 4) requestAnimationFrame(tick);
            else resolve();
          });
          observer.observe(document.documentElement);
        };
        requestAnimationFrame(tick);
      });
      return { connected, updated, drawn, carrier, paintedStates };
    });
    expect(seen).toMatchObject({ connected: true, updated: true });
    // The frame its first render is drawn in settles; the next is drawn without it.
    expect(seen.drawn).toEqual([true, false, false, false]);
    // No transition, read the same in every engine: each frame paints both late states where they rest.
    expect(seen.paintedStates, 'the mark, then the delayed state, as each frame paints them').toEqual(Array(4).fill('rgb(0, 128, 0), rgb(0, 128, 0)'));
    // The press-hold carrier keeps its delay while the host settles.
    expect(seen.carrier).not.toBe('0s');
    const host = page.locator('x-settle');
    expect(await runs(host)).toEqual([]);
    await expect(host.locator('.mark')).toHaveCSS('background-color', 'rgb(0, 128, 0)');
    await expect(host.locator('.delayed')).toHaveCSS('color', 'rgb(0, 128, 0)');
    // Settled, a change moves again.
    await host.evaluate((el) => el.shadowRoot!.querySelector('.mark')!.removeAttribute('data-on'));
    await expect.poll(() => runs(host)).toEqual(['mark:background-color']);
    // The same element without Settle: both late states move (what the test would see).
    const twin = page.locator('x-unsettled');
    await page.locator('#stage').evaluate((stage) => stage.append(document.createElement('x-unsettled')));
    await expect.poll(() => runs(twin)).toEqual(expect.arrayContaining(['mark:background-color', 'delayed:color']));
  });

  test('MOT-3: a state written after the last frame drawn while the host settles — before the frame callback that lets it go, as an image that loads in a task between two frames — starts no transition', async ({ page }) => {
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const host = page.locator('x-settle');
    await page.locator('#stage').evaluate((stage) => {
      const el = document.createElement('x-settle');
      // Asked for before the element is connected, these callbacks run before its own in each of the two frames it
      // settles over: in the second, before the one that lets it go, and after the first was drawn with the mark on.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const mark = el.shadowRoot!.querySelector('.mark')!;
          (el as HTMLElement & { written: unknown }).written = { settling: el.hasAttribute('data-tanrei-settling'), on: mark.hasAttribute('data-on') };
          mark.removeAttribute('data-on');
          // What this frame and the next three paint of the mark, read where each is painted (after its layout).
          const painted: string[] = ((el as HTMLElement & { painted: string[] }).painted = []);
          const frame = () => {
            const observer = new ResizeObserver(() => {
              observer.disconnect();
              painted.push(getComputedStyle(mark).backgroundColor);
              if (painted.length < 4) requestAnimationFrame(frame);
            });
            observer.observe(document.documentElement);
          };
          frame();
        }),
      );
      stage.append(el);
    });
    await expect.poll(() => host.evaluate((el) => (el as HTMLElement & { written?: unknown }).written)).toEqual({ settling: true, on: true });
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
    await frames(page);
    // No transition, read the same in every engine: from the frame it was written in, the mark is painted at rest.
    await expect.poll(() => host.evaluate((el) => (el as HTMLElement & { painted: string[] }).painted), 'the mark, as each frame paints it').toEqual(Array(4).fill('rgb(255, 0, 0)'));
    expect(await runs(host)).toEqual([]);
    await expect(host.locator('.mark')).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  });

  test('MOT-3: a host connected where the page draws nothing — display: none on an ancestor or on itself, a closed details, a host of display: contents in a hidden container — is let go with the others, carrying nothing while it is not drawn, settles again from the first frame it is drawn in until two frames after it, and what it writes in that frame starts no transition', async ({ page }) => {
    await open(page, '<div id="stage"></div>');
    await painted(page);
    const cases = {
      'hidden ancestor': { markup: '<div id="hide" style="display: none"><x-settle></x-settle></div>', show: 'ancestor' },
      'hidden itself': { markup: '<div id="hide"><x-settle style="display: none"></x-settle></div>', show: 'host' },
      'closed details': { markup: '<details id="hide"><summary>s</summary><x-settle></x-settle></details>', show: 'details' },
      'display: contents in a hidden container': { markup: '<div id="hide" style="display: none"><x-settle style="display: contents"></x-settle></div>', show: 'ancestor' },
    } as const;
    for (const [name, { markup, show }] of Object.entries(cases)) {
      const seen = await page.locator('#stage').evaluate(
        async (stage, { markup, show }) => {
          const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          stage.innerHTML = markup;
          const el = stage.querySelector('x-settle') as HTMLElement & { updateComplete: Promise<unknown>; runs: string[] };
          await el.updateComplete;
          // Far longer than settling from the first update lasts.
          for (let i = 0; i < 6; i++) await nextFrame();
          const whileHidden = el.hasAttribute('data-tanrei-settling');
          const mark = el.shadowRoot!.querySelector('.mark')!;
          // What the element measures as it is first drawn is written there: a resize observer's first report of a
          // box it has, as a component's own would be.
          let written = false;
          const watch = new ResizeObserver(() => {
            if (written || mark.getBoundingClientRect().height === 0) return;
            written = true;
            mark.removeAttribute('data-on');
          });
          watch.observe(mark);
          // Shown in a task of its own, as a product shows a panel (a click's), not in the frame callback the wait
          // above ended in: that frame would be the first drawn, before any callback asked for below.
          await new Promise<void>((resolve) => setTimeout(resolve));
          const hide = stage.querySelector('#hide') as HTMLElement;
          if (show === 'ancestor') hide.style.removeProperty('display');
          else if (show === 'host') el.style.removeProperty('display');
          else (hide as HTMLDetailsElement).open = true;
          // In each of the next four frames, whether it settles as the frame is drawn: read by a resize observer, which
          // is told after every frame callback of the frame (where settling ends), of a probe the frame callback resizes.
          const drawn: boolean[] = [];
          const probe = document.body.appendChild(document.createElement('div'));
          // At no width until the first frame resizes it: the observer's first report, of the probe as it is, reads nothing.
          probe.style.width = '0px';
          const reader = new ResizeObserver(() => {
            if (probe.offsetWidth > 0) drawn.push(el.hasAttribute('data-tanrei-settling'));
          });
          reader.observe(probe);
          for (let i = 1; i <= 4; i++) {
            requestAnimationFrame(() => (probe.style.width = `${i}px`));
            await nextFrame();
          }
          await nextFrame();
          reader.disconnect();
          probe.remove();
          watch.disconnect();
          return { whileHidden, written, drawn, runs: [...el.runs], color: getComputedStyle(mark).backgroundColor };
        },
        { markup, show },
      );
      expect(seen.whileHidden, `${name}: not settling while not drawn`).toBe(false);
      expect(seen.written, `${name}: the state was written as it was first drawn`).toBe(true);
      // The frame it is first drawn in settles, and the next (where what it measured there is written); the third is
      // drawn without it.
      expect(seen.drawn, `${name}: settling, frame by frame from the first frame drawn`).toEqual([true, true, false, false]);
      expect(seen.runs, `${name}: no transition started`).toEqual([]);
      expect(seen.color, name).toBe('rgb(255, 0, 0)');
    }
    // Settled, a change moves again.
    const host = page.locator('x-settle');
    await rewrite(host, (el) => el.shadowRoot!.querySelector('.mark')!.setAttribute('data-on', ''));
    await expect.poll(() => runs(host)).toEqual(['mark:background-color']);
  });

  test('MOT-3, MOT-1, MOT-2: a host connected where the page draws nothing is not held again as it is first drawn where a transition already runs in it then, begun by what showed it — the focus or a state a surface that opens gives it — and that transition plays on, not cut; one beside it in which nothing moves is held', async ({ page }) => {
    await open(page, '<div id="stage"><div id="hide" style="display: none"><x-settle-focus id="focused" tabindex="0"></x-settle-focus><x-settle-focus id="given"></x-settle-focus><x-settle-focus id="still"></x-settle-focus></div></div>');
    await painted(page);
    const seen = await page.locator('#stage').evaluate(async (stage) => {
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      type Kept = HTMLElement & { updateComplete: Promise<unknown>; runs: string[] };
      const hosts = Object.fromEntries(['focused', 'given', 'still'].map((id) => [id, stage.querySelector(`#${id}`) as Kept]));
      await Promise.all(Object.values(hosts).map((host) => host.updateComplete));
      // Far longer than settling from the first update lasts.
      for (let i = 0; i < 6; i++) await nextFrame();
      const whileHidden = Object.values(hosts).some((host) => host.hasAttribute('data-tanrei-settling'));
      const cancelled: string[] = [];
      for (const [id, host] of Object.entries(hosts)) {
        host.runs.length = 0;
        host.shadowRoot!.addEventListener('transitioncancel', (event) => cancelled.push(`${id} ${(event.target as Element).classList[0]}:${(event as TransitionEvent).propertyName}`));
      }
      const mark = (id: string) => hosts[id]!.shadowRoot!.querySelector('.mark')!;
      await new Promise<void>((resolve) => setTimeout(resolve));
      // Shown and styled, then given focus and a state in the same task, as a surface that opens places itself, moves
      // focus and gives its controls their states.
      (stage.querySelector('#hide') as HTMLElement).style.removeProperty('display');
      void document.documentElement.offsetWidth;
      hosts.focused!.focus();
      mark('given').removeAttribute('data-on');
      // In the frame after the first one drawn, where they are told they are drawn.
      await nextFrame();
      await nextFrame();
      const settling = Object.fromEntries(Object.entries(hosts).map(([id, host]) => [id, host.hasAttribute('data-tanrei-settling')]));
      for (let i = 0; i < 3; i++) await nextFrame();
      const moving = Object.fromEntries(Object.keys(hosts).map((id) => [id, mark(id).getAnimations().map((animation) => `${(animation as CSSTransition).transitionProperty}:${animation.playState}`)]));
      const runs = Object.fromEntries(Object.entries(hosts).map(([id, host]) => [id, [...host.runs]]));
      return { whileHidden, settling, runs, cancelled, moving };
    });
    expect(seen.whileHidden, 'not settling while not drawn').toBe(false);
    expect(seen.settling, 'a host the showing moves is not held as it is first drawn; one in which nothing moves is').toEqual({ focused: false, given: false, still: true });
    expect(seen.runs, 'the focused colors and the state given move; nothing moves in the other').toEqual({ focused: ['mark:background-color'], given: ['mark:background-color'], still: [] });
    expect(seen.cancelled, 'nothing the showing began is cut').toEqual([]);
    expect(seen.moving, 'still moving five frames on').toEqual({ focused: ['background-color:running'], given: ['background-color:running'], still: [] });
  });

  test('MOT-3: a host hidden itself in a container that is shown first is let go again undrawn, and settles from the first frame it is drawn in itself — however many containers it waits behind', async ({ page }) => {
    await open(page, '<div id="stage"><div id="outer" style="display: none"><div id="inner" style="display: none"><x-settle id="s" style="display: none"></x-settle></div></div></div>');
    await painted(page);
    const seen = await page.locator('#stage').evaluate(async (stage) => {
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const el = stage.querySelector('x-settle') as HTMLElement & { updateComplete: Promise<unknown>; runs: string[] };
      await el.updateComplete;
      const settlingAfter = async () => {
        // Far longer than settling lasts.
        for (let i = 0; i < 6; i++) await nextFrame();
        return el.hasAttribute('data-tanrei-settling');
      };
      const waits = [await settlingAfter()];
      // Each shown in a task of its own, the host last; what the host writes as it is drawn, written in that frame.
      for (const shown of ['#outer', '#inner']) {
        await new Promise<void>((resolve) => setTimeout(resolve));
        (stage.querySelector(shown) as HTMLElement).style.removeProperty('display');
        waits.push(await settlingAfter());
      }
      await new Promise<void>((resolve) => setTimeout(resolve));
      el.style.removeProperty('display');
      let held = false;
      const mark = el.shadowRoot!.querySelector('.mark')!;
      const watch = new ResizeObserver(() => {
        if (held || mark.getBoundingClientRect().height === 0) return;
        held = el.hasAttribute('data-tanrei-settling');
        mark.removeAttribute('data-on');
      });
      watch.observe(mark);
      const settled = await settlingAfter();
      watch.disconnect();
      return { waits, held, settled, runs: [...el.runs], color: getComputedStyle(mark).backgroundColor };
    });
    expect(seen.waits, 'not settling while it is not drawn, a container shown or not').toEqual([false, false, false]);
    expect(seen.held, 'held as it is itself first drawn').toBe(true);
    expect(seen.settled, 'and let go').toBe(false);
    expect(seen.runs, 'what it wrote there started no transition').toEqual([]);
    expect(seen.color).toBe('rgb(255, 0, 0)');
  });

  test('MOT-3: a host taken out of the page while it waits to be drawn waits no more, and settles as always where it is connected again', async ({ page }) => {
    await open(page, '<div id="stage"><div id="hide" style="display: none"><x-settle id="s"></x-settle></div></div><div id="elsewhere"></div>');
    await painted(page);
    const host = page.locator('#s');
    await frames(page);
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
    expect(await rewrite(host, (el) => {
      document.querySelector('#elsewhere')!.append(el);
      return el.hasAttribute('data-tanrei-settling');
    })).toBe(true);
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
    // Shown, the container it left lets nothing go that is no longer its.
    await restyle(page.locator('#hide'), { display: '' });
    await frames(page);
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
  });

  test('connected again, the host settles again', async ({ page }) => {
    await open(page, '<div id="stage"><x-settle id="s"></x-settle></div><div id="elsewhere"></div>');
    await painted(page);
    const host = page.locator('#s');
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
    expect(await page.evaluate(() => {
      const el = document.querySelector('#s')!;
      document.querySelector('#elsewhere')!.append(el);
      return el.hasAttribute('data-tanrei-settling');
    })).toBe(true);
    await expect(host).not.toHaveAttribute('data-tanrei-settling');
  });

  test('settleRule(): the light DOM\'s rule holds everything inside the element while it settles', async ({ page }) => {
    await open(page, '<div id="stage"><x-light id="l"><div class="item"></div></x-light></div>', {
      head: '<style id="rule">.item { block-size: 20px; background: rgb(255, 0, 0); transition: background-color var(--tanrei-sys-motion-role-state-default) linear; } .item[data-on] { background: rgb(0, 128, 0); }</style>',
    });
    await painted(page);
    const changed = (settling: boolean) =>
      page.evaluate(async (on) => {
        const el = document.querySelector('#l')!;
        const item = el.querySelector('.item')!;
        const started: string[] = [];
        el.addEventListener('transitionrun', (event) => started.push((event as TransitionEvent).propertyName));
        el.toggleAttribute('data-tanrei-settling', on);
        item.toggleAttribute('data-on');
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        el.removeAttribute('data-tanrei-settling');
        return started;
      }, settling);
    await page.evaluate(async () => {
      const { settleRule } = (await import('/motion.js' as string)) as { settleRule(host: string): string };
      document.querySelector('#rule')!.textContent += settleRule('x-light');
    });
    expect(await changed(true)).toEqual([]);
    expect(await changed(false)).toEqual(['background-color']);
  });
});

test.describe('startFromNextFrame', () => {
  test('a motion begun in an earlier task with no frame drawn since, or played in a frame and held again before the next, stands at its start in the first frame after the task and moves from there', async ({ page }) => {
    // A state's motion is held at its start and played in the frame callbacks of the next frame. One the engine was
    // already waiting to start when it was held — begun by the key before, with no frame drawn since (focus moved off a
    // menu item, then the next key opened a submenu) — was played there with play(), and Chromium never gave it a start
    // time: it stood at its start, pending, for good, and nothing waiting for it ended. In every engine it stands at
    // its start in that frame and moves in the frames after it, held once or asked to be held again. (Harsh mode's
    // slowed motion has Chromium give the motion its start time in the next task already: the hold is the same.)
    await open(page, '<div id="stage"><div id="m" class="item"></div></div>', {
      head: '<style>.item { block-size: 20px; background: rgb(255, 0, 0); transition: background-color var(--tanrei-sys-motion-role-state-default) linear; } .item[data-on] { background: rgb(0, 128, 0); }</style>',
    });
    await painted(page);
    const seen = await page.evaluate(async () => {
      const { startFromNextFrame, statesFromNextFrame } = (await import('/motion.js' as string)) as {
        startFromNextFrame(motions: readonly Animation[], options?: { leaving?: boolean }): void;
        statesFromNextFrame(roots: readonly Element[]): void;
      };
      const stage = document.querySelector('#stage')!;
      const item = document.querySelector('#m')!;
      const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      /** A task of its own after this one (a message): no frame comes between unless one was due. */
      const task = () =>
        new Promise<void>((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          channel.port2.postMessage(0);
        });
      const state = (motion: Animation) => `${motion.playState}${motion.pending ? ', pending' : ''} at ${Math.round(Number(motion.currentTime))} ms`;
      const holds: Record<string, (motion: Animation) => void> = {
        startFromNextFrame: (motion) => startFromNextFrame([motion]),
        'startFromNextFrame, leaving': (motion) => startFromNextFrame([motion], { leaving: true }),
        statesFromNextFrame: () => statesFromNextFrame([stage]),
      };
      const out: { how: string; first: string; later: string }[] = [];
      let missed = 0;
      for (const how of Object.keys(holds))
        for (const again of [false, true])
          for (let trial = 0; trial < 3; trial++) {
            await frame();
            await frame();
            item.toggleAttribute('data-on');
            const [motion] = item.getAnimations();
            if (!motion) throw new Error('the change began no motion');
            await task();
            // The case is a motion still at its start, no frame drawn since it began: one a frame has moved is not it.
            if (motion.currentTime !== 0) {
              missed++;
              motion.finish();
              continue;
            }
            holds[how]!(motion);
            if (again) {
              // Played in the next frame, then asked to be held again in a task after it, before another frame.
              await frame();
              await task();
              holds[how]!(motion);
            }
            // Read in the frame callbacks of the first frame after the task, after the hold's own.
            const first = await frame().then(() => state(motion));
            for (let frames = 0; frames < 4 && motion.playState !== 'finished'; frames++) await frame();
            const later = motion.playState === 'finished' ? 'finished' : `${motion.pending ? 'pending' : 'started'}${Number(motion.currentTime) > 0 ? ', moved' : ''}`;
            out.push({ how: `${how}${again ? ', held again' : ''}`, first, later });
            motion.finish();
          }
      return { out, missed };
    });
    expect(seen.out.length, `the cases met (${seen.missed} missed: a frame came first)`).toBeGreaterThanOrEqual(12);
    for (const { how, first, later } of seen.out) {
      if (!how.endsWith('held again')) expect(first, `${how}: at its start in the first frame after the task`).toMatch(/^running(, pending)? at 0 ms$/);
      expect(later, `${how}: it moves in the frames after it`).toMatch(/^(finished|started, moved)$/);
    }
  });

  test('under a page clock held at a time ahead of the document’s timeline, a motion held from the next frame plays in the first frame callback the clock runs, not one callback later', async ({ page }) => {
    // A page clock runs the frame callbacks as timers at its own time, and `performance.now()` with them, while the
    // document's timeline keeps the engine's time. A frame is held back as drawn late when it is drawn longer after
    // its date than its date is after the frame before the task; read against the timeline, `performance.now()` of a
    // clock held ahead made every callback it ran late, and the motion stood at its start until a second one — a
    // snackbar measured at rest after one callback was measured at the start of its entrance. Here the clock is held a
    // minute ahead of the timeline, and the motion is held and the one callback run with no frame drawn between.
    await open(page, '<div id="stage"><div id="m" class="item"></div></div>', {
      head: '<style>.item { block-size: 20px; background: rgb(255, 0, 0); transition: background-color var(--tanrei-sys-motion-role-state-default) linear; } .item[data-on] { background: rgb(0, 128, 0); }</style>',
    });
    await painted(page);
    await holdClock(page);
    await page.clock.runFor(60_000);
    const state = () => page.evaluate(() => {
      const motion = (window as unknown as { motion: Animation }).motion;
      return `${motion.playState} at ${Math.round(Number(motion.currentTime))} ms`;
    });
    const ahead = await page.evaluate(async () => {
      const { startFromNextFrame } = (await import('/motion.js' as string)) as { startFromNextFrame(motions: readonly Animation[]): void };
      const item = document.querySelector('#m')!;
      item.toggleAttribute('data-on');
      const [motion] = item.getAnimations();
      if (!motion) throw new Error('the change began no motion');
      (window as unknown as { motion: Animation }).motion = motion;
      startFromNextFrame([motion]);
      return performance.now() - Number(document.timeline.currentTime);
    });
    expect(ahead, 'the page clock stands ahead of the timeline').toBeGreaterThan(30_000);
    expect(await state(), 'held at its start until a frame callback').toBe('paused at 0 ms');
    // The clock's next frame callback is due within 16 ms, and the one after it 16 ms after that: this runs one.
    await page.clock.runFor(16);
    expect(await state(), 'played from the first frame callback the clock runs').toMatch(/^running at \d+ ms$/);
    await expect.poll(async () => (await state()) !== 'running at 0 ms', 'it moves on the timeline from there').toBe(true);
  });
});
