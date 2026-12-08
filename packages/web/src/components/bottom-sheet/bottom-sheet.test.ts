// <tanrei-bottom-sheet>, driven by specs/bottom-sheet.spec.json: a test's title cites each behaviour id it checks,
// every fixture has a baseline, and every value is read back from the tokens.
// BSH-31: the product's ARIA on the host is tested with every other control's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { atRest } from '../../../test/at-rest.js';
import { type Page, expect, test } from '@playwright/test';
import { bounds, css, override } from '../../../test/destinations.js';
import { clickCentre, heldPress } from '../../../test/watched-press.js';
import { type Fixture, acmeSystemCss, innerStrokeAtEdges, loadSpec, missingWords, mountFixtures, resolveColor, resolveToken, setWords, tab, tabTo, warnings } from '../../../test/harness.js';
import { pressHoldAsRun } from '../../../test/harsh.js';
import { expectKeyPressOutlastsPointer } from '../../../test/key-press-pointer-leaves.js';
import { expectWheelKeptFromPage } from '../../../test/contained-wheel.js';
import { EVERY_ANIMATION, expectFromNextFrame, motionEnded } from '../../../test/motions.js';
import { transitionsRun, watchTransitions } from '../../../test/transitions.js';
import { entrances, expectDrawnFromFirstFrame, loadOpen, mountOpenAgain, runsAtRest } from '../../../test/mounted-open.js';
import { expectScrimTakenAwayAtClose } from '../../../test/scrim-at-close.js';
import { bezierOf, expectSlideExitEnd, expectSlidOnly, resolveEasing, sheetProbe, slidOut, turnHeld } from '../../../test/appear.js';
import { type Frames, expectNoFlicker, freezeFirstFrame, sampleFrames } from '../../../test/frames.js';
import { STOPPED_AFTER, flingThenHold, strokes } from '../../../test/stopped-release.js';
import { expectBaseline } from '../../../test/baseline.js';
import { STACKED_DIALOG, STACKED_LAYER, addStackedSurfaces, expectStackedInOrder, focusAmong, setOpenInOneTask } from '../../../test/stacked-surfaces.js';
import { contrastChecked } from '../../../test/contrast-checked.js';
import { restyle } from '../../../test/restyle.js';

const spec = loadSpec('bottom-sheet');
type P = Page;
/** The spec's stage: a 400 × 720 window on a surface page. */
const WINDOW = { width: 400, height: 720 };
const T = (name: string) => `--tanrei-comp-bottom-sheet-${name}`;
const fixtureOf = (id: string) => spec.fixtures.find((f) => f.id === id)!;
const SHORT = fixtureOf('modal').content!;
const LONG = fixtureOf('modal-partial').content!;
const fx = (id: string, props: Fixture['props'] = {}, content: string = SHORT): Fixture => ({ id, props: { open: true, label: 'Sheet', handleLabel: 'Resize sheet', ...props }, content });

const host = (page: P, id = 's') => page.locator(`[data-fixture="${id}"] tanrei-bottom-sheet`);
const sheet = (page: P, id = 's') => host(page, id).locator('.sheet');
/** The drag handle: a `<tanrei-handle>` (BSH-12). `handle` is its box — the Handle's container, a button while it is one — and `grip` its line. */
const handleHost = (page: P, id = 's') => host(page, id).locator('tanrei-handle.handle');
const handle = (page: P, id = 's') => handleHost(page, id).locator('.container');
const grip = (page: P, id = 's') => handleHost(page, id).locator('.capsule');
const content = (page: P, id = 's') => host(page, id).locator('.content');
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const px = (page: P, name: string) => resolveToken(page, name);
const ms = (page: P, name: string) => resolveToken(page, name, 'duration');
const top = async (page: P, id = 's') => (await bounds(sheet(page, id))).y;
const scrollTop = (page: P, id = 's') => content(page, id).evaluate((el) => el.scrollTop);
const shadowOf = (page: P, n: string) =>
  page.evaluate((name) => {
    const p = document.createElement('div');
    p.style.boxShadow = `var(${name})`;
    document.body.appendChild(p);
    const v = getComputedStyle(p).boxShadow;
    p.remove();
    return v;
  }, n);

/** Every sheet has rendered and measured itself, and two frames have passed. */
const settled = (page: P) =>
  page.evaluate(async () => {
    for (const el of document.querySelectorAll<any>('tanrei-bottom-sheet')) await el.updateComplete;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (const el of document.querySelectorAll<any>('tanrei-bottom-sheet')) await el.updateComplete;
  });
async function mount(page: P, fixtures: Fixture[], options: Parameters<typeof mountFixtures>[2] = {}) {
  await page.setViewportSize(WINDOW);
  await mountFixtures(page, spec, { fixtures, ...options });
  await settled(page);
  // A modal sheet written open in a window whose earlier document was painted (a second mount in a test) slides in, as
  // one mounted open after the first paint does (MOT-4): the test begins once it rests.
  await motionEnded(page);
}
/**
 * Waits for the sheet's own motion (a settle, a slide) to end. A frame passes first: a motion that starts in the next
 * frame (a declined drag holds for one, BSH-20) is then already running, not missed by a check made before it began.
 */
const still = async (page: P, id = 's') => {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(() => sheet(page, id).evaluate((el) => el.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
};

const wire = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const el of document.querySelectorAll<any>('tanrei-bottom-sheet')) {
      el.addEventListener('close', (e: any) => log.push(`close:${e.detail.reason}`));
      el.addEventListener('detentchange', (e: any) => log.push(`detent:${e.detail.detent}:${el.detent}`));
    }
  });
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
/** Closes the sheet whenever it asks, as a product does. */
const closeOnRequest = (page: P) => page.evaluate(() => document.querySelectorAll<any>('tanrei-bottom-sheet').forEach((el) => el.addEventListener('close', () => (el.open = false))));

/** What has focus, through shadow roots: its id, else its tag. */
const focused = (page: P) =>
  page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active?.id || active?.localName || null;
  });

/** The handle's centre. */
const handleCentre = async (page: P, id = 's') => {
  const box = await bounds(handle(page, id));
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** A slow drag (released after a pause: no fling), or not released. */
async function drag(page: P, from: { x: number; y: number }, dy: number, { steps = 10, release = true } = {}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x, from.y + (dy * i) / steps);
  await page.waitForTimeout(120);
  if (release) await page.mouse.up();
}
/**
 * A fast drag, released while still moving: dispatched in the page, each event stamped 8 ms after the one before — the
 * time the finger was there, as a touchscreen stamps it. The sheet measures a release's velocity on those stamps, so a
 * fling is a fling however late the page's timers run on a loaded machine (an unstamped event carries the time it was
 * created: one 8 ms wait stretched past 40 ms made this fling slower than a fling). The real waits are at least as long
 * as the stamps, so no stamp is in the future.
 */
async function fling(page: P, from: { x: number; y: number }, dy: number) {
  await page.evaluate(
    async ([x, y, d]) => {
      const sheet = document.querySelector('tanrei-bottom-sheet')!;
      const target = sheet.shadowRoot!.elementFromPoint(x, y)!;
      let stamp = performance.now();
      const at = (type: string, yy: number) => {
        const event = new PointerEvent(type, { bubbles: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: yy });
        Object.defineProperty(event, 'timeStamp', { value: stamp });
        return event;
      };
      target.dispatchEvent(at('pointerdown', y));
      for (let i = 1; i <= 3; i++) {
        await new Promise((resolve) => setTimeout(resolve, 8));
        stamp += 8;
        target.dispatchEvent(at('pointermove', y + (d * i) / 3));
      }
      target.dispatchEvent(at('pointerup', y + d));
    },
    [from.x, from.y, dy] as const,
  );
}

/**
 * The sheet as seen at one moment: its top edge (null where it is not drawn), and each animation running on it — the
 * duration, and the property of a CSS transition (empty for the sheet's own settle).
 */
type Seen = { top: number | null; durations: number[]; transitions: [string, number][] };
/**
 * Watches the next release from inside the page: at the pointerup, after the sheet's own handler (which listens on the
 * window in the capture phase), and in the next frame, after the sheet's own frame callback. What is seen then does not
 * depend on how long the test's next command takes to reach the browser — on a loaded runner that can be most of a
 * motion. Read it with `released()` once the pointer is up.
 */
const watchRelease = (page: P, id = 's') =>
  host(page, id).evaluate((el) => {
    const sheet = el.shadowRoot!.querySelector<HTMLElement>('.sheet')!;
    const seen = () => {
      const animations = sheet.getAnimations();
      return {
        top: sheet.getClientRects().length ? sheet.getBoundingClientRect().top : null,
        // Whole milliseconds, as the token is: Firefox reports a token of 200 ms as 200.000015 (a float of seconds).
        durations: animations.map((a) => Math.round(Number(a.effect!.getTiming().duration))),
        transitions: animations.map((a) => [(a as CSSTransition).transitionProperty ?? '', Math.round(Number(a.effect!.getTiming().duration))]),
      };
    };
    (window as any).released = new Promise((resolve) => {
      window.addEventListener(
        'pointerup',
        () => {
          const asked = [...((window as any).log ?? [])];
          const atRelease = seen();
          requestAnimationFrame(() => resolve({ asked, atRelease, nextFrame: seen() }));
        },
        { once: true },
      );
    });
  });
/** What `watchRelease()` saw: the requests made by the release, the sheet at it, and the sheet a frame later. */
const released = (page: P) => page.evaluate(() => (window as any).released as Promise<{ asked: string[]; atRelease: Seen; nextFrame: Seen }>);

test.describe('drawing', () => {
  test('BSH-7: at the bottom edge of the window, as wide as it but no wider than container.max-width and centred, on container.color with its elevation, the top corners rounded and the bottom ones square', async ({ page }) => {
    await mount(page, [fx('s')]);
    const box = await bounds(sheet(page));
    expect(box.y + box.height).toBeCloseTo(WINDOW.height, 1);
    expect(box.x).toBe(0);
    expect(box.width).toBe(WINDOW.width);
    await expect(sheet(page)).toHaveCSS('background-color', await resolveColor(page, T('container-color')));
    expect(await css(sheet(page), 'box-shadow')).toBe(await shadowOf(page, T('container-elevation')));
    const radius = await px(page, T('container-shape'));
    expect(Number.parseFloat(await css(sheet(page), 'border-top-left-radius'))).toBeCloseTo(radius, 1);
    expect(Number.parseFloat(await css(sheet(page), 'border-top-right-radius'))).toBeCloseTo(radius, 1);
    expect(await css(sheet(page), 'border-bottom-left-radius')).toBe('0px');
    expect(await css(sheet(page), 'border-bottom-right-radius')).toBe('0px');
    // A wider window: container.max-width, centred.
    const max = await px(page, T('container-max-width'));
    await page.setViewportSize({ width: 1000, height: 720 });
    await expect.poll(async () => (await bounds(sheet(page))).width).toBe(max);
    expect((await bounds(sheet(page))).x).toBe((1000 - max) / 2);
  });

  test('BSH-6, BSH-7: as tall as its handle row and content up to its detent — partial-fraction of the area, or the area less margin-block-start; above the on-screen keyboard, from the smaller area', async ({ page }) => {
    await mount(page, [fx('short'), fx('partial', {}, LONG), fx('full', { detent: 'full' }, LONG)]);
    const [boxH, margin, pad, fraction, gap] = [await px(page, T('handle-container-height')), await px(page, T('handle-margin-block')), await px(page, T('container-padding')), Number(await token(page, T('container-partial-fraction'))), await px(page, T('container-margin-block-start'))];
    // One height: the handle's row, the content and its padding.
    const text = (await bounds(host(page, 'short').locator('.inner'))).height;
    expect((await bounds(sheet(page, 'short'))).height).toBeCloseTo(boxH + 2 * margin + text + pad, 0);
    await expect(host(page, 'short').getByRole('button')).toHaveCount(0);
    expect(await top(page, 'partial')).toBeCloseTo(WINDOW.height * (1 - fraction), 1);
    expect(await top(page, 'full')).toBeCloseTo(gap, 1);
    // The keyboard covers the bottom 300 of the window: the sheet sits on it, and its heights come from the 420 left.
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Object.defineProperty(viewport, 'height', { configurable: true, get: () => 420 });
      viewport.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => {
      const b = await bounds(sheet(page, 'partial'));
      return Math.round(b.y + b.height);
    }).toBe(420);
    expect(await top(page, 'partial')).toBeCloseTo(420 * (1 - fraction), 1);
    expect(await top(page, 'full')).toBeCloseTo(gap, 1);
    await expect(sheet(page, 'partial')).toHaveClass(/keyboard/);
    await expect(sheet(page, 'partial')).toHaveCSS('padding-bottom', '0px');
  });

  test('BSH-6: a standard sheet takes its heights from the parent the product placed it in', async ({ page }) => {
    await mount(page, [fx('s', { variant: 'standard' }, LONG)]);
    await restyle(page.locator('[data-fixture="s"]'), { 'block-size': '500px' });
    await expect.poll(async () => Math.round((await bounds(sheet(page))).height)).toBe(250);
    const stage = await bounds(page.locator('[data-fixture="s"]'));
    const box = await bounds(sheet(page));
    expect(box.y + box.height).toBeCloseTo(stage.y + stage.height, 1);
  });

  test('BSH-8: the content is inset by container.padding at the start, end and bottom (the top too without a handle or a header, content.padding-block-start below a header), reaches the edges when flush, is clipped, and gets content.color and the body role', async ({ page }) => {
    const probe = `<span id="t">${SHORT}</span>`;
    await mount(page, [
      fx('s', {}, probe),
      fx('bare', { handle: false }, probe),
      fx('flush', { inset: false }, probe),
      fx('titled', { headline: 'Save photo', closable: true, closeLabel: 'Close' }, probe),
      fx('titled-flush', { headline: 'Save photo', inset: false }, probe),
    ]);
    const pad = await px(page, T('container-padding'));
    const row = (await px(page, T('handle-container-height'))) + 2 * (await px(page, T('handle-margin-block')));
    const inner = (id: string) => bounds(host(page, id).locator('.inner'));
    const s = await bounds(sheet(page));
    expect((await inner('s')).x).toBeCloseTo(s.x + pad, 1);
    expect((await inner('s')).y).toBeCloseTo(s.y + row, 1);
    expect((await inner('s')).width).toBeCloseTo(s.width - 2 * pad, 1);
    const i = await inner('s');
    expect(s.y + s.height - (i.y + i.height)).toBeCloseTo(pad, 1);
    const bare = await bounds(sheet(page, 'bare'));
    expect((await inner('bare')).y).toBeCloseTo(bare.y + pad, 1);
    const flush = await bounds(sheet(page, 'flush'));
    expect((await inner('flush')).x).toBeCloseTo(flush.x, 1);
    expect((await inner('flush')).y).toBeCloseTo(flush.y + row, 1);
    // Below a header: the inset content's first line content.padding-block-start under the header (8 in the default
    // system, clear of the header and its divider); flush content reaches the header.
    const below = await px(page, T('content-padding-block-start'));
    expect(below).toBe(8);
    const titledHeader = await bounds(host(page, 'titled').locator('.header'));
    expect((await inner('titled')).y).toBeCloseTo(titledHeader.y + titledHeader.height + below, 1);
    const rule = await bounds(host(page, 'titled').locator('.header .divider'));
    expect((await inner('titled')).y - (rule.y + rule.height)).toBeGreaterThanOrEqual(below - (await px(page, T('divider-width'))) - 0.5);
    const flushHeader = await bounds(host(page, 'titled-flush').locator('.header'));
    expect((await inner('titled-flush')).y).toBeCloseTo(flushHeader.y + flushHeader.height, 1);
    await expect(content(page)).toHaveCSS('overflow-y', 'auto');
    await expect(content(page)).toHaveCSS('overflow-x', 'hidden');
    // Without a handle the content's top corners are the container's.
    expect(Number.parseFloat(await css(content(page, 'bare'), 'border-top-left-radius'))).toBeCloseTo(await px(page, T('container-shape')), 1);
    const t = page.locator('[data-fixture="s"] #t');
    await expect(t).toHaveCSS('color', await resolveColor(page, T('content-color')));
    await expect(t).toHaveCSS('font-size', `${await px(page, '--tanrei-sys-typescale-body-font-size')}px`);
  });

  test('BSH-12: the handle row — a Handle (vertical, no value, revealed) whose box is handle.container-width × container-height with its corners, centred, margin-block above and below, on its container color, and the grip centred in it — stays in place while the content scrolls', async ({ page }) => {
    await mount(page, [fx('s', { detent: 'full' }, LONG)]);
    expect(await handleHost(page).evaluate((el: any) => [el.axis, el.size, el.value, el.revealed])).toEqual(['vertical', 'medium', null, true]);
    const [bw, bh, margin, gw, gh] = await Promise.all(['handle-container-width', 'handle-container-height', 'handle-margin-block', 'handle-grip-width', 'handle-grip-height'].map((n) => px(page, T(n))));
    const s = await bounds(sheet(page));
    const box = await bounds(handle(page));
    expect([box.width, box.height]).toEqual([bw, bh]);
    expect(box.x + box.width / 2).toBeCloseTo(s.x + s.width / 2, 1);
    expect(box.y - s.y).toBeCloseTo(margin, 1);
    expect((await bounds(content(page))).y - (box.y + box.height)).toBeCloseTo(margin, 1);
    const g = await bounds(grip(page));
    expect([g.width, g.height]).toEqual([gw, gh]);
    expect(g.x + g.width / 2).toBeCloseTo(box.x + box.width / 2, 1);
    expect(g.y + g.height / 2).toBeCloseTo(box.y + box.height / 2, 1);
    await page.mouse.move(5, 5);
    await expect(handle(page)).toHaveCSS('background-color', await resolveColor(page, T('drag-handle-container-color')));
    await expect(grip(page)).toHaveCSS('background-color', await resolveColor(page, T('drag-handle-grip-color')));
    expect(Number.parseFloat(await css(handle(page), 'border-top-left-radius'))).toBeGreaterThanOrEqual(bh / 2);
    await content(page).evaluate((el) => (el.scrollTop = 300));
    expect(await scrollTop(page)).toBeGreaterThan(0);
    expect((await bounds(handle(page))).y).toBe(box.y);
    // The sheet's tokens, not the Handle's, draw it: a layer that re-values the sheet's grip changes this handle alone.
    await override(page, { [T('handle-grip-width')]: '36px', [T('handle-grip-height')]: '5px', [T('drag-handle-grip-color')]: 'rgb(1, 2, 3)' });
    await expect.poll(async () => { const b = await bounds(grip(page)); return [b.width, b.height]; }).toEqual([36, 5]);
    await expect(grip(page)).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  });

  test('BSH-15: the handle’s hit area is the Handle’s — at least sys.target.pointer for a fine pointer, centred on its box, without changing its drawn size — with its vertical resize cursor; the rest of the row drags the sheet', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    const [bw, bh, pointer] = await Promise.all([T('handle-container-width'), T('handle-container-height'), '--tanrei-sys-target-pointer'].map((n) => px(page, n)));
    const before = (property: string) => handle(page).evaluate((el, p) => Number.parseFloat(getComputedStyle(el, '::before').getPropertyValue(p)), property);
    expect(await before('height')).toBe(Math.max(bh, pointer));
    expect(await before('width')).toBe(Math.max(bw, pointer));
    await expect(handle(page)).toHaveCSS('cursor', 'ns-resize');
    const box = await bounds(handle(page));
    const at = (x: number, y: number) => handleHost(page).evaluate((el, [xx, yy]) => !!el.shadowRoot!.elementFromPoint(xx, yy)?.closest('.container'), [x, y]);
    expect(await at(box.x + box.width / 2, box.y + box.height / 2 - pointer / 2 + 1)).toBe(true);
    expect(await at(box.x + box.width / 2, box.y + box.height / 2 + pointer / 2 - 1)).toBe(true);
    // Below the box it stops at half of handle.margin-block, the space to the content under the row (HDL-5's cap,
    // BTN-5): under targets of 48 it would reach the whole margin, and a press nearer the content goes to the content.
    const margin = await px(page, T('handle-margin-block'));
    await override(page, { '--tanrei-sys-target-pointer': '48px', '--tanrei-sys-target-touch': '48px' });
    const capped = await bounds(handle(page));
    expect(await before('height')).toBe(Math.max(bh, 48) - (Math.max(bh, 48) - bh) / 2 + Math.min((Math.max(bh, 48) - bh) / 2, margin / 2));
    expect(await at(capped.x + capped.width / 2, capped.y + capped.height + margin / 2 - 1)).toBe(true);
    expect(await at(capped.x + capped.width / 2, capped.y + capped.height + margin / 2 + 1)).toBe(false);
    await override(page, { '--tanrei-sys-target-pointer': '', '--tanrei-sys-target-touch': '' });
    // A system whose row is shorter than the target (a margin of 0) still reaches it above the box, the box drawn at its
    // size, and not over the content that begins at the box's lower edge.
    await override(page, { [T('handle-margin-block')]: '0px' });
    expect(await before('height')).toBe(bh + (Math.max(bh, pointer) - bh) / 2);
    expect((await bounds(handle(page))).height).toBe(bh);
  });

  test('BSH-24: enlarged text grows the sheet with its content up to its detent’s height and scrolls beyond it; the handle does not scale', async ({ page }) => {
    await mount(page, [fx('short'), fx('long', {}, LONG)]);
    const before = (await bounds(sheet(page, 'short'))).height;
    const box = await bounds(handle(page, 'short'));
    await override(page, { '--tanrei-dial-type-base': '32px' });
    await expect.poll(async () => (await bounds(sheet(page, 'short'))).height).toBeGreaterThan(before + 40);
    const after = await bounds(handle(page, 'short'));
    expect([after.width, after.height]).toEqual([box.width, box.height]);
    expect(await top(page, 'long')).toBeCloseTo(WINDOW.height / 2, 1);
    expect(await content(page, 'long').evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  });

  test('BSH-26: right-to-left keeps the container and the handle centred, and the content follows the direction', async ({ page }) => {
    await mount(page, [fx('s', {}, `<span id="t">Nearby</span>`)]);
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await page.setViewportSize({ width: 1000, height: 720 });
    const max = await px(page, T('container-max-width'));
    await expect.poll(async () => (await bounds(sheet(page))).x).toBe((1000 - max) / 2);
    const s = await bounds(sheet(page));
    const box = await bounds(handle(page));
    expect(box.x + box.width / 2).toBeCloseTo(s.x + s.width / 2, 1);
    await expect(content(page)).toHaveCSS('direction', 'rtl');
    const t = await bounds(page.locator('#t'));
    expect(t.x + t.width).toBeCloseTo(s.x + s.width - (await px(page, T('container-padding'))), 0);
  });

  test('BSH-22: a modal dialog named by the label, or a region named by it (a landmark); the grip is hidden, the handle exposed only as BSH-11 says; an empty label renders and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixtureOf('modal')]);
    await expect(page.getByRole('dialog', { name: 'Save photo' })).toHaveCount(1);
    expect(await host(page, 'modal').locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    await expect(grip(page, 'modal')).toHaveAttribute('aria-hidden', 'true');
    await expect(handleHost(page, 'modal')).toHaveAttribute('aria-hidden', 'true');
    await mount(page, [fixtureOf('standard')]);
    await expect(page.getByRole('region', { name: 'Nearby places' })).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await mount(page, [fx('s', { label: '' })]);
    await expect(sheet(page)).toBeVisible();
    await expect.poll(() => seen.filter((w) => w.includes('BSH-22')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/label and headline are empty, so the modal dialog has no accessible name/);
    // A headline names it where label is empty, and then nothing is reported.
    seen.length = 0;
    await mount(page, [fx('s', { label: '', headline: 'Share photo' })]);
    await expect(page.getByRole('dialog', { name: 'Share photo' })).toHaveCount(1);
    await settled(page);
    expect(seen.filter((w) => w.includes('BSH-22'))).toEqual([]);
  });

  test('BSH-25: a variant or detent the sheet does not define renders with the default and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('s', { variant: 'drawer', detent: 'half' }, LONG)]);
    expect(await host(page).locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    await expect.poll(() => seen.filter((w) => w.includes('BSH-25')).length).toBe(2);
    expect(seen.join('\n')).toMatch(/variant "drawer" is not defined/);
    expect(seen.join('\n')).toMatch(/detent "half" is not defined/);
  });
});

test.describe('the drag handle', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    await acmeSystemCss();
  });

  test('BSH-11: with two heights the handle is one button named by handle-label, expanded at full; a pointer, Enter or Space moves the sheet to its other height and fires detentchange once; at one height it is not focusable or exposed; an empty handle-label is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    const button = host(page).getByRole('button', { name: 'Resize sheet' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => top(page)).toBeCloseTo(await px(page, T('container-margin-block-start')), 0);
    await still(page);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(await log(page)).toEqual(['detent:full:full', 'detent:partial:partial', 'detent:full:full']);
    // One height: drawn, and nothing to focus or assistive technology.
    await mount(page, [fx('s'), fx('empty', { handleLabel: '' }, LONG)]);
    await expect(host(page).getByRole('button')).toHaveCount(0);
    await expect(handle(page)).toBeVisible();
    await expect(handleHost(page)).toHaveAttribute('aria-hidden', 'true');
    expect(await handleHost(page).evaluate((el: HTMLElement) => el.inert)).toBe(true);
    await expect(handle(page, 'empty')).toBeVisible();
    await expect.poll(() => seen.filter((w) => w.includes('BSH-11')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/handle-label is empty and the product's words have no handleLabel: the drag handle has no accessible name/);
  });

  test('BSH-11: a drag handle named by no one is the missing word handleLabel — reported once for the page however many sheets lack it, naming handle-label and the product’s words, and named once the product gives the word', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('s', { variant: 'standard', handleLabel: '' }, LONG), fx('t', { variant: 'standard', handleLabel: '' }, LONG)]);
    await expect(handle(page, 's')).toBeVisible();
    await expect(handle(page, 't')).toBeVisible();
    expect(seen.filter((w) => w.includes('BSH-11'))).toEqual([expect.stringMatching(/<tanrei-bottom-sheet>: handle-label is empty and the product's words have no handleLabel: the drag handle has no accessible name; .*setWords\(\) \(BSH-11\)/)]);
    expect(await missingWords(page)).toContain('handleLabel');
    await setWords(page, { handleLabel: 'Resize sheet' });
    await expect(page.getByRole('button', { name: 'Resize sheet', exact: true })).toHaveCount(2);
    expect(await missingWords(page)).not.toContain('handleLabel');
  });

  test('BSH-13: each state draws the handle’s box, grip and opacity from that state’s tokens, pressed over focused over hovered, and the grip at the Handle’s length and thickness in use; a pointer gives it no focus; a drag from the handle keeps it pressed while the sheet follows', async ({ page }) => {
    const drawn = () => handle(page).evaluate((el) => ({ box: getComputedStyle(el).backgroundColor, grip: getComputedStyle(el.querySelector('.capsule')!).backgroundColor, opacity: getComputedStyle(el).opacity }));
    const expected = async (state = '') => ({
      box: await resolveColor(page, T(`drag-handle-${state ? `${state}-` : ''}container-color`)),
      grip: await resolveColor(page, T(`drag-handle-${state ? `${state}-` : ''}grip-color`)),
      opacity: state ? await token(page, T(`${state}-opacity`)) : '1',
    });
    await mount(page, [fx('s', {}, LONG)]);
    await page.mouse.move(5, 5);
    await expect.poll(drawn).toEqual(await expected());
    await handle(page).hover();
    await expect.poll(drawn).toEqual(await expected('hovered'));
    await page.mouse.down();
    await expect.poll(drawn).toEqual(await expected('pressed'));
    // HDL-4: in use, the grip is the Handle's active length and thickness.
    const [length, thickness] = await Promise.all(['--tanrei-comp-handle-line-active-length-medium', '--tanrei-comp-handle-line-active-thickness-medium'].map((n) => px(page, n)));
    await expect.poll(async () => { const b = await bounds(grip(page)); return [b.width, b.height]; }).toEqual([length, thickness]);
    await page.mouse.up();
    await page.mouse.move(5, 5);
    // HDL-6: a press takes no focus.
    await expect(handle(page)).not.toBeFocused();
    await expect.poll(drawn).toEqual(await expected());
    await mount(page, [fx('s', {}, LONG)]);
    await tabTo(page, handle(page));
    await expect.poll(drawn).toEqual(await expected('focused'));
    // Under acme the three states differ: pressed beats focused beats hovered.
    await mount(page, [fx('s', {}, LONG)], { system: 'acme', systemCss: await acmeSystemCss() });
    const bg = () => css(handle(page), 'background-color');
    const [rest, hovered, focus, down] = await Promise.all(['', 'hovered-', 'focused-', 'pressed-'].map((s) => resolveColor(page, T(`drag-handle-${s}container-color`))));
    expect(new Set([rest, hovered, focus, down]).size).toBe(4);
    await page.mouse.move(5, 5);
    await expect.poll(bg).toBe(rest);
    await handle(page).hover();
    await expect.poll(bg).toBe(hovered);
    await tabTo(page, handle(page));
    await expect.poll(bg).toBe(focus);
    await page.keyboard.down('Space');
    await expect.poll(bg).toBe(down);
    await page.keyboard.up('Space');
    // A drag that starts on the handle: the sheet follows it, and the handle stays pressed while it lasts (HDL-11).
    await mount(page, [fx('s', {}, LONG)]);
    const resting = await top(page);
    await drag(page, await handleCentre(page), -60, { release: false });
    await expect.poll(() => top(page)).toBeLessThan(resting - 30);
    await expect(handle(page)).toHaveAttribute('data-pressed', /.*/);
    await page.mouse.up();
  });

  test('BSH-14: keyboard focus shows the ring around the handle’s box, without animation; pointer focus does not', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    const [outer, offset, inner] = await Promise.all(['--tanrei-sys-focus-outer-width', '--tanrei-sys-focus-offset', '--tanrei-sys-focus-inner-width'].map((n) => px(page, n)));
    await handle(page).click();
    await expect(handle(page)).toHaveCSS('outline-style', 'none');
    await mount(page, [fx('s', {}, LONG)]);
    await tabTo(page, handle(page));
    await expect(handle(page)).toHaveCSS('outline-style', 'solid');
    await expect(handle(page)).toHaveCSS('outline-width', `${outer}px`);
    await expect(handle(page)).toHaveCSS('outline-offset', `${offset + inner}px`);
    expect(await css(handle(page), 'transition-property')).not.toContain('outline');
  });

  test('BSH-16: a press that ends within a frame — Enter, Space, a click — is shown at once and for at least press-hold', async ({ page }) => {
    for (const [name, activate] of [
      ['Enter', () => page.keyboard.press('Enter')],
      ['Space', () => page.keyboard.press('Space')],
      ['click', () => clickCentre(page, handle(page))],
    ] as const) {
      await mount(page, [fx('s', {}, LONG)]);
      const hold = await resolveToken(page, '--tanrei-sys-motion-duration-press-hold', 'duration');
      expect(hold, name).toBe(pressHoldAsRun(100));
      await handle(page).evaluate((el: HTMLElement) => el.focus());
      await handle(page).evaluate((el) => {
        const l: { down?: number; on?: number; off?: number; up?: number } = ((window as any).press = {});
        new MutationObserver(() => {
          if (el.hasAttribute('data-pressed')) l.on ??= performance.now();
          else if (l.on !== undefined) l.off ??= performance.now();
        }).observe(el, { attributes: true, attributeFilter: ['data-pressed'] });
        for (const type of ['pointerup', 'keyup']) window.addEventListener(type, () => (l.up ??= performance.now()), true);
        for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (l.down ??= performance.now()), true);
      });
      // The press and the hold on the page's clock, held still: the press is over in no page time at all, so it is the
      // short one at the system's own hold, however long the driver takes to send the release.
      await heldPress(page, hold, activate, async () => (await page.evaluate(() => (window as any).press.off)) !== undefined, name);
      const logged = await page.evaluate(() => (window as any).press);
      expect(logged.up - logged.on, name).toBeLessThan(hold);
      expect(logged.off - logged.down, name).toBeGreaterThanOrEqual(hold - 1);
    }
  });

  test('BSH-17: overlay (default), ripple (m3-like), dim (cupertino) and none each answer the press; an unknown name is the first', async ({ page }) => {
    const press = async (system?: string, feedback?: string) => {
      await mount(page, [fx('s', {}, LONG)], system ? { system } : {});
      if (feedback) await override(page, { '--tanrei-sys-behavior-pressed-feedback': feedback });
      await override(page, { [T('drag-handle-pressed-grip-color')]: 'rgb(0, 0, 255)' });
      const h = handle(page);
      await h.hover();
      await expect.poll(() => css(h, 'background-color')).toBe(await resolveColor(page, T('drag-handle-hovered-container-color')));
      // Pressed once the hovered color has ended its motion: the poll passes on its last frames, where the color reads
      // as its end value and, a frame later, one channel a step of 1e-6 off it (Firefox).
      await motionEnded(h);
      const hovered = await css(h, 'background-color');
      await page.mouse.down();
      const result = { pressed: await h.getAttribute('data-pressed'), bg: await css(h, 'background-color'), hovered, grip: await css(grip(page), 'background-color'), ripple: await h.locator('.ripple').count(), opacity: await css(h, 'opacity') };
      await page.mouse.up();
      return result;
    };
    const overlay = await press();
    expect(overlay).toMatchObject({ pressed: 'overlay', ripple: 0, grip: 'rgb(0, 0, 255)' });
    expect(overlay.bg).toBe(await resolveColor(page, T('drag-handle-pressed-container-color')));
    const ripple = await press('m3-like');
    expect(ripple).toMatchObject({ pressed: 'ripple', ripple: 1, grip: 'rgb(0, 0, 255)' });
    expect(ripple.bg).toBe(ripple.hovered);
    const dim = await press('cupertino');
    expect(dim).toMatchObject({ pressed: 'dim', ripple: 0, grip: 'rgb(0, 0, 255)' });
    expect(dim.opacity).toBe(await token(page, T('pressed-opacity')));
    const none = await press(undefined, 'none');
    expect(none).toMatchObject({ pressed: 'none', ripple: 0 });
    expect(none.bg).toBe(none.hovered);
    expect((await press(undefined, 'sparkle')).pressed).toBe('overlay');
    // A keyboard press grows the ripple from the centre over feedback-duration; it fades over state-duration. The pointer
    // the presses above left on the handle goes to the window's corner first, so that only the key presses the handle
    // here (a pointer that Enter's rise leaves behind ends no press of the key's: the test after this one).
    await mount(page, [fx('s', {}, LONG)], { system: 'm3-like' });
    await page.mouse.move(0, 0);
    await tabTo(page, handle(page));
    await page.keyboard.down('Enter');
    const layer = await handle(page)
      .locator('.ripple')
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { x: Number.parseFloat(el.style.getPropertyValue('--_x')) / el.getBoundingClientRect().width, grow: Number.parseFloat(s.animationDuration) * 1000, fade: Number.parseFloat(s.transitionDuration) * 1000 };
      });
    await page.keyboard.up('Enter');
    expect(layer.x).toBeCloseTo(0.5, 5);
    expect(layer.grow).toBe(await ms(page, T('motion-feedback-duration')));
    expect(layer.fade).toBe(await ms(page, T('motion-state-duration')));
  });

  test('BSH-17: Enter raises the sheet and moves the handle out from under the pointer resting on it; the handle stays pressed while the key is down, and the keyup ends it', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    const before = await top(page);
    await expectKeyPressOutlastsPointer(page, {
      control: handle(page),
      key: 'Enter',
      // The sheet rose to its full height: the handle is far above the pointer, which has not moved.
      whileDown: async () => {
        await expect.poll(() => top(page)).toBeCloseTo(await px(page, T('container-margin-block-start')), 0);
        await still(page);
        expect(before - (await top(page))).toBeGreaterThan((await bounds(handle(page))).height);
      },
      away: null,
    });
  });

  test('BSH-18 corner smoothing and focus-style: cupertino eases the container’s top corners; acme shows the handle’s focus as a glow', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)], { system: 'cupertino' });
    expect(await token(page, '--tanrei-sys-shape-corner-smoothing')).toBe('0.6');
    const radius = await px(page, T('container-shape'));
    if (await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'))) {
      expect(Number.parseFloat((await css(sheet(page), 'corner-top-left-shape')).replace(/^superellipse\(|\)$/g, ''))).toBeCloseTo(Math.log2(2.6), 3);
      expect(Number.parseFloat(await css(sheet(page), 'border-top-left-radius'))).toBeCloseTo(radius * 1.24, 1);
      // The handle's box is a pill (corner.full): round caps whatever the smoothing.
      expect(await css(handle(page), 'corner-top-left-shape')).toMatch(/^(round|superellipse\(1\))$/);
    } else expect(Number.parseFloat(await css(sheet(page), 'border-top-left-radius'))).toBe(radius);

    await mount(page, [fx('s', {}, LONG)], { system: 'acme', systemCss: await acmeSystemCss() });
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('glow');
    await override(page, { '--tanrei-sys-focus-inner-width': '1px', '--tanrei-sys-color-focus-ring-inner': 'rgb(255, 255, 255)' });
    const outer = await px(page, '--tanrei-sys-focus-outer-width');
    await tabTo(page, handle(page));
    expect(await css(handle(page), 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(handle(page), 'box-shadow', '::after')).toBe(`rgb(255, 255, 255) 0px 0px 1px 1px, ${await resolveColor(page, '--tanrei-sys-color-focus-ring')} 0px 0px ${outer}px ${outer + 1}px`);
    await expect(handle(page)).toHaveAttribute('data-focus-style', 'glow');
  });

  test('BSH-19: the handle’s colors move over motion.state-duration with motion.state-easing, at once where motion is reduced', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    const duration = await ms(page, T('motion-state-duration'));
    expect(Number.parseFloat(await css(handle(page), 'transition-duration')) * 1000).toBe(duration);
    expect(await css(handle(page), 'transition-property')).toContain('background-color');
    expect(await css(handle(page), 'transition-timing-function')).toBe(await page.evaluate((n) => {
      const p = document.createElement('div');
      p.style.transitionTimingFunction = `var(${n})`;
      document.body.appendChild(p);
      const v = getComputedStyle(p).transitionTimingFunction;
      p.remove();
      return v;
    }, T('motion-state-easing')));
    expect(Number.parseFloat(await css(grip(page), 'transition-duration')) * 1000).toBe(duration);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await css(handle(page), 'transition-duration')).toBe('0s');
    expect(await css(grip(page), 'transition-duration')).toBe('0s');
  });
});

test.describe('forms, focus and dismissal', () => {
  const opener = (page: P) =>
    page.evaluate(() => {
      document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<button id="opener">Open</button>');
      document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button id="after">After</button>');
    });

  test('BSH-1, BSH-3: opened at the end of a task that outlasts its motions, a modal sheet slides up and the element marked for focus takes its focused colors from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where opening took longer than the
    // marked control's state motion lasts, the control was drawn focused at once, with no frame of its colors changing.
    await mount(page, [fx('s', { open: false, variant: 'modal' }, '<tanrei-button id="marked" autofocus>Apply</tanrei-button>')]);
    await opener(page);
    await tabTo(page, page.locator('#opener'));
    await expectFromNextFrame(host(page), '(el) => { el.open = true; }', ['tanrei-bottom-sheet dialog.sheet translate', 'tanrei-button button background-color'], 'opened', { firstShowing: true });
  });

  test('BSH-1, BSH-3: closed at the end of a task that outlasts its motions, a modal sheet slides down and the opener takes its focused colors back from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where closing took longer than the
    // colors' state motion lasts, the control focus left and the opener focus went back to were drawn at their end at once.
    await mount(page, [fx('s', { open: false, variant: 'modal' }, '<tanrei-button id="marked" autofocus>Apply</tanrei-button>')]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<tanrei-button id="opener">Open</tanrei-button>'));
    await tabTo(page, page.locator('#opener'));
    await host(page).evaluate((el: HTMLElement & { open: boolean }) => {
      el.open = true;
    });
    await motionEnded(page);
    await expectFromNextFrame(host(page), '(el) => { el.open = false; }', ['tanrei-bottom-sheet dialog.sheet translate', 'tanrei-button button background-color'], 'closed');
  });

  const setOpen = (page: P, open: boolean, id = 's') => host(page, id).evaluate(async (el: any, o) => {
    el.open = o;
    await el.updateComplete;
  }, open);
  /**
   * Opens the sheet and lists the transitions it starts, in the same task: no frame can pass between the two, so the list
   * does not depend on how long the test's next command takes to reach the browser (a loaded runner can take longer than
   * the whole enter motion).
   */
  const openMoving = (page: P, id = 's') =>
    host(page, id).evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
      return (el.shadowRoot.querySelector('.sheet') as HTMLElement).getAnimations().map((a) => (a as CSSTransition).transitionProperty);
    });

  test('BSH-1, MOT-8: closing a modal sheet, its scrim is drawn at no opacity and takes no press from the first frame while the sheet still slides down, and opening fades it in from no opacity, in every engine; where motion is reduced it is gone from the first frame too', async ({ page }) => {
    await mount(page, [fx('s')]);
    const set = (value: boolean) => () => host(page, 's').evaluate((el, v) => ((el as unknown as { open: boolean }).open = v), value);
    await expectScrimTakenAwayAtClose(page, page.locator('[data-fixture="s"]'), { open: set(true), close: set(false), what: 'the modal bottom sheet' });
  });

  test('BSH-1: opening slides the sheet up over the enter motion, a modal one over a scrim fading in; closing slides it down over the exit motion; reduced motion fades in place', async ({ page }) => {
    await mount(page, [fx('s', { open: false }, LONG)]);
    const [enter, exit] = [await ms(page, T('motion-enter-duration')), await ms(page, T('motion-exit-duration'))];
    const dialog = host(page).locator('dialog');
    expect(await openMoving(page)).toContain('translate');
    expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(Number.parseFloat(await css(dialog, 'transition-duration')) * 1000).toBeCloseTo(enter, 0);
    expect(await css(dialog, 'transition-property')).toContain('translate');
    expect(await css(dialog, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    await still(page);
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    await setOpen(page, false);
    expect(Number.parseFloat(await css(dialog, 'transition-duration')) * 1000).toBeCloseTo(exit, 0);
    await expect(dialog).toHaveJSProperty('open', false);
    // A standard sheet slides with no scrim.
    await mount(page, [fx('s', { open: false, variant: 'standard' }, LONG)]);
    expect(await openMoving(page)).toContain('translate');
    await expect(host(page).locator('dialog')).toHaveCount(0);
    await still(page);
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    // Reduced motion: a fade in place, no slide.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [fx('s', { open: false }, LONG)]);
    const moving = await openMoving(page);
    expect(moving).toContain('opacity');
    expect(moving).not.toContain('translate');
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('BSH-1: a modal sheet in the page’s markup with open is there in its first frame — neither it nor its scrim plays its entrance — and one mounted open after the first paint slides in over its fading scrim (MOT-4); a standard sheet mounted open appears in place, before the first paint and after it (BSH-4)', async ({ page }) => {
    await page.setViewportSize(WINDOW);
    expect(entrances(await loadOpen(page, spec, { fixtures: [fx('s', {}, LONG)] })), 'in the page’s markup').toEqual([]);
    expectDrawnFromFirstFrame(page);
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    await mountOpenAgain(page);
    expect(entrances(await runsAtRest(page)).map((run) => run.name).sort(), 'mounted after the first paint').toEqual(['opacity', 'translate']);
    expect(await top(page, 's-again')).toBeCloseTo(WINDOW.height / 2, 1);
    // A standard sheet is a layout region, not an overlay: no motion either way (MOT-3).
    const standard = await loadOpen(page, spec, { fixtures: [fx('s', { variant: 'standard' }, LONG)] });
    expect(standard.filter((run) => run.host === 'tanrei-bottom-sheet'), 'in the page’s markup').toEqual([]);
    await mountOpenAgain(page);
    expect((await runsAtRest(page)).filter((run) => run.host === 'tanrei-bottom-sheet'), 'mounted after the first paint').toEqual([]);
    expect(await top(page, 's-again')).toBeCloseTo(WINDOW.height / 2, 1);
  });

  /**
   * The motions a change held on the modal sheet's `<dialog>` and its scrim, by property, with their durations and
   * curves. The sheet's own opacity never moves (it slides whole), so an `opacity` is the scrim's fade — which WebKit
   * reports as the dialog's own, its pseudo-element unnamed — and both are counted once each.
   */
  const dialogMotions = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog'));
  const motionNames = (seen: Frames) => [...new Set(dialogMotions(seen).map((motion) => motion.name))].sort();

  test('BSH-1: a modal sheet slides up from its own height below the bottom edge — its first frame held there, whole and unscaled — over the enter motion, its scrim fading in in step over the same duration, and down the same way over the exit motion on the accelerating curve, its scrim gone from the first frame (MOT-8); nothing flickers, the last frame of the exit leaves no more than its curve does, and the exit is drawn in every engine, not dropped at once', async ({ page }) => {
    await mount(page, [fx('s', { open: false }, LONG)]);
    const dialog = host(page).locator('dialog');
    const [enter, exit] = [await ms(page, T('motion-enter-duration')), await ms(page, T('motion-exit-duration'))];
    const [enterEasing, exitEasing] = [await resolveEasing(page, T('motion-enter-easing')), await resolveEasing(page, T('motion-exit-easing'))];
    // The sheet role's tempo, and the exit role's (accelerating) curve.
    expect(enter).toBe(await ms(page, '--tanrei-sys-motion-role-appear-sheet-enter'));
    expect(exit).toBe(await ms(page, '--tanrei-sys-motion-role-appear-sheet-exit'));
    expect(exitEasing).toBe(await resolveEasing(page, '--tanrei-sys-motion-easing-exit'));
    // Its first frame, held still: out of view by its own height, whole, the scrim not yet faded in.
    const frozen = await freezeFirstFrame(dialog, () => setOpen(page, true), { probe: sheetProbe });
    expect(slidOut(frozen.frame, 'bottom')).toBeCloseTo(1, 2);
    expect(frozen.frame.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1, scrim: 0 });
    await frozen.release();
    await mount(page, [fx('s', { open: false }, LONG)]);
    const opening = await sampleFrames(dialog, () => setOpen(page, true), { probe: sheetProbe });
    expect(slidOut(opening.frames[0]!, 'bottom')).toBeCloseTo(1, 2);
    expect(slidOut(opening.rest, 'bottom')).toBeCloseTo(0, 2);
    expect(opening.rest.probe.scrim).toBe(1);
    expectSlidOnly(opening, 'bottom');
    expectNoFlicker(opening);
    expect(motionNames(opening)).toEqual(['opacity', 'translate']);
    for (const motion of dialogMotions(opening)) expect([motion.name, motion.duration, motion.easing]).toEqual([motion.name, enter, enterEasing]);

    const closing = await sampleFrames(dialog, () => setOpen(page, false), { probe: sheetProbe });
    // No longer modal at once; drawn in the top layer until its exit has played, in every engine (MDL-7).
    expect(await dialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(false);
    expectSlidOnly(closing, 'bottom');
    expectNoFlicker(closing);
    // MOT-8: the scrim is taken away at once; only the slide moves.
    expect(motionNames(closing)).toEqual(['translate']);
    for (const motion of dialogMotions(closing)) expect([motion.name, motion.duration, motion.easing]).toEqual([motion.name, exit, exitEasing]);
    expectSlideExitEnd(closing, 'bottom', { duration: exit, easing: bezierOf(exitEasing) });
    expect(await css(dialog, 'display')).toBe('none');
  });

  test('BSH-1: under the unfold appearance (m3-like) the modal sheet still slides from its edge, whole and unscaled, its scrim in step', async ({ page }) => {
    await mount(page, [fx('s', { open: false }, LONG)], { system: 'm3-like' });
    expect(await token(page, '--tanrei-sys-behavior-appearance')).toBe('unfold');
    const dialog = host(page).locator('dialog');
    const opening = await sampleFrames(dialog, () => setOpen(page, true), { probe: sheetProbe });
    expect(slidOut(opening.frames[0]!, 'bottom')).toBeCloseTo(1, 2);
    expectSlidOnly(opening, 'bottom');
    expectNoFlicker(opening);
    const closing = await sampleFrames(dialog, () => setOpen(page, false), { probe: sheetProbe });
    expectSlidOnly(closing, 'bottom');
    expectNoFlicker(closing);
  });

  test('BSH-1, MOT-8: where motion is reduced the modal sheet and its scrim only fade in, and the sheet out, in place, over sys.motion.role.reduced — no slide', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [fx('s', { open: false }, LONG)]);
    const dialog = host(page).locator('dialog');
    const reduced = await ms(page, '--tanrei-sys-motion-role-reduced');
    for (const open of [true, false]) {
      const seen = await sampleFrames(dialog, () => setOpen(page, open), { probe: sheetProbe });
      expect(motionNames(seen), `open ${open}`).toEqual(['opacity']);
      for (const motion of dialogMotions(seen)) expect(motion.duration, `open ${open}`).toBe(reduced);
      for (const frame of [...seen.frames, seen.rest]) {
        const out = slidOut(frame, 'bottom');
        if (out !== undefined) expect(out, `open ${open}, frame ${frame.index}: in place`).toBeCloseTo(0, 2);
        // The sheet and its scrim fade in together; closing, the scrim is gone at once (MOT-8).
        if (out !== undefined && open) expect(Math.abs((frame.probe.opacity as number) - (frame.probe.scrim as number)), `open ${open}, frame ${frame.index}`).toBeLessThanOrEqual(0.02);
        if (out !== undefined && !open) expect(frame.probe.scrim, `open ${open}, frame ${frame.index}`).toBe(0);
      }
      expectNoFlicker(seen);
      expect(seen.rest.probe.opacity).toBe(open ? 1 : 0);
    }
  });

  test('BSH-1: a slide turned round goes on from where it has got to — closed while it enters, and opened again while it leaves', async ({ page }) => {
    await mount(page, [fx('s', { open: false }, LONG)]);
    await override(page, { [T('motion-enter-duration')]: '20s', [T('motion-exit-duration')]: '20s' });
    await setOpen(page, true);
    const closedMidway = await turnHeld(host(page), false);
    // Held on its way: below where it rests (half the window), above the bottom edge.
    expect(closedMidway.held.y!).toBeGreaterThan(WINDOW.height / 2 + 1);
    expect(closedMidway.held.y!).toBeLessThan(WINDOW.height - 1);
    expect(closedMidway.kept, closedMidway.listed).toEqual([]);
    expect(closedMidway.moving, closedMidway.listed).toContain('translate');
    expect(closedMidway.moving, closedMidway.listed).not.toContain('scale');
    expect(closedMidway.turned.y!).toBeCloseTo(closedMidway.held.y!, 0);
    await host(page).evaluate((el) => (el.shadowRoot!.querySelector('dialog') as HTMLElement).getAnimations().forEach((a) => a.play()));
    const openedMidway = await turnHeld(host(page), true);
    expect(openedMidway.kept, openedMidway.listed).toEqual([]);
    expect(openedMidway.moving, openedMidway.listed).toContain('translate');
    expect(openedMidway.turned.y!).toBeCloseTo(openedMidway.held.y!, 0);
    await expect(host(page).locator('dialog')).toHaveJSProperty('open', true);
    await host(page).evaluate((el) => (el.shadowRoot!.querySelector('dialog') as HTMLElement).getAnimations().forEach((a) => a.finish()));
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
  });

  test('BSH-2: an open modal sheet makes everything outside it inert, holds the page’s scroll and keeps focus inside (Tab wraps both ways)', async ({ page }) => {
    await mount(page, [fx('s', {}, '<button id="a">A</button> <button id="b">B</button>')]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<button id="behind" style="position:fixed;inset:0 auto auto 0">Behind</button>'));
    await page.locator('#behind').evaluate((el: HTMLElement) => el.focus());
    expect(await focused(page)).not.toBe('behind');
    expect(await page.evaluate(() => document.elementFromPoint(5, 5)?.id ?? null)).not.toBe('behind');
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
    await tab(page);
    expect(await focused(page)).toBe('a');
    await tab(page);
    expect(await focused(page)).toBe('b');
    await tab(page);
    expect(await focused(page)).toBe('a');
    await tab(page, { back: true });
    expect(await focused(page)).toBe('b');
    await setOpen(page, false);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  });

  test('BSH-3: opening moves focus to the element marked autofocus, else the sheet; closing with focus inside returns it (or drops it when that element is gone) — when it opens and closes, not when the motion ends; mounted open, only a modal sheet moves focus', async ({ page }) => {
    for (const variant of ['modal', 'standard']) {
      await mount(page, [fx('s', { open: false, variant }, '<button id="a">A</button> <button id="marked" autofocus>B</button>'), fx('plain', { open: false, variant, label: 'Plain' })]);
      await opener(page);
      await page.locator('#opener').focus();
      expect((await openMoving(page)).length, variant).toBeGreaterThan(0);
      expect(await focused(page), variant).toBe('marked');
      await setOpen(page, false);
      expect(await focused(page), variant).toBe('opener');
      await setOpen(page, true, 'plain');
      expect(await host(page, 'plain').evaluate((el) => el.shadowRoot!.activeElement?.classList.contains('sheet')), variant).toBe(true);
      await page.locator('#opener').evaluate((el) => el.remove());
      await setOpen(page, false, 'plain');
      expect(await page.evaluate(() => document.activeElement?.localName), variant).toBe('body');
    }
    await mount(page, [fixtureOf('modal')]);
    expect(await host(page, 'modal').evaluate((el) => el.shadowRoot!.activeElement?.localName)).toBe('dialog');
    await mount(page, [fixtureOf('standard')]);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('body');
  });

  test('BSH-4: a standard sheet draws no scrim, makes nothing inert, lets Tab leave it and presses above it reach the content, ignores Escape and docks to its parent’s bottom edge without resizing the content', async ({ page }) => {
    await mount(page, [fx('s', { variant: 'standard', open: false }, '<button id="inside">Inside</button>')]);
    await page.locator('[data-fixture="s"]').evaluate((el) => el.insertAdjacentHTML('afterbegin', '<button id="above" style="position:absolute;inset:0 0 auto 0;block-size:200px">Above</button>'));
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button id="after">After</button>'));
    const above = await bounds(page.locator('#above'));
    await setOpen(page, true);
    await wire(page);
    await still(page);
    await expect(host(page).locator('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id ?? null, [above.x + 50, above.y + 50])).toBe('above');
    expect(await bounds(page.locator('#above'))).toEqual(above);
    const stage = await bounds(page.locator('[data-fixture="s"]'));
    const s = await bounds(sheet(page));
    expect(s.y + s.height).toBeCloseTo(stage.y + stage.height, 1);
    await page.locator('#inside').focus();
    await page.keyboard.press('Escape');
    await tabTo(page, page.locator('#after'));
    await expect(host(page)).toHaveAttribute('open', '');
    await page.locator('#above').click();
    expect(await log(page)).toEqual([]);
  });

  test('BSH-5: while dismissible, the scrim, Escape, back and a drag below the lowest height ask to close — once, with the reason — and the product closes it; with closedby none nothing is asked and the scrim still blocks', async ({ page }) => {
    const cases: [string, () => Promise<unknown>][] = [
      ['scrim', () => page.mouse.click(200, 100)],
      ['escape', () => page.keyboard.press('Escape')],
      ['back', () => host(page).locator('dialog').evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })))],
      ['drag', async () => drag(page, await handleCentre(page), 70)],
    ];
    for (const [reason, act] of cases) {
      await mount(page, [fx('s')]);
      await wire(page);
      await act();
      await expect.poll(() => log(page), reason).toEqual([`close:${reason}`]);
      // Controlled: the sheet stays open until the product closes it.
      await expect(host(page), reason).toHaveAttribute('open', '');
      await expect(host(page).locator('dialog'), reason).toHaveJSProperty('open', true);
    }
    for (const [reason, act] of cases) {
      await mount(page, [fx('s', { dismissible: false })]);
      await page.evaluate(() => {
        document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<button id="behind" style="position:fixed;inset:0;block-size:300px">Behind</button>');
        document.querySelector('#behind')!.addEventListener('click', () => ((window as any).clickedBehind = true));
      });
      await wire(page);
      await act();
      await page.waitForTimeout(100);
      expect(await log(page), reason).toEqual([]);
      expect(await page.evaluate(() => (window as any).clickedBehind ?? false), reason).toBe(false);
      await expect(host(page).locator('dialog'), reason).toHaveJSProperty('open', true);
    }
    // A standard sheet: only a drag asks.
    await mount(page, [fx('s', { variant: 'standard' })]);
    await wire(page);
    await sheet(page).evaluate((el: HTMLElement) => el.focus());
    await page.keyboard.press('Escape');
    await drag(page, await handleCentre(page), 70);
    await expect.poll(() => log(page)).toEqual(['close:drag']);
  });

  test('BSH-9: a drag past the slop follows the pointer, never above the full height; a release settles at the nearest height or the next one a fling points to, over the enter motion (at once where motion is reduced), and sets detent with one detentchange', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    const [full, enter] = [await px(page, T('container-margin-block-start')), await ms(page, T('motion-enter-duration'))];
    const partial = WINDOW.height / 2;
    const at = await handleCentre(page);
    // Within the slop, nothing moves.
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y + 6);
    expect(await top(page)).toBeCloseTo(partial, 1);
    await page.mouse.move(at.x, at.y + 100);
    expect(await top(page)).toBeCloseTo(partial + 100, 1);
    await page.mouse.move(at.x, at.y - 100);
    expect(await top(page)).toBeCloseTo(partial - 100, 1);
    await page.mouse.move(at.x, at.y - 350);
    expect(await top(page)).toBeCloseTo(full, 1);
    // Back down by 100 from the full height: nearer full than partial, so it settles there over the enter motion.
    await page.mouse.move(at.x, at.y - 250);
    expect(await top(page)).toBeCloseTo(full + 100, 1);
    await page.waitForTimeout(120);
    await watchRelease(page);
    await page.mouse.up();
    expect((await released(page)).atRelease.durations).toEqual([enter]);
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    expect(await log(page)).toEqual(['detent:full:full']);
    // A short slow drag down settles back at full, with no event.
    await drag(page, await handleCentre(page), 100);
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    // A fling down goes to the next height below.
    await fling(page, await handleCentre(page), 60);
    await still(page);
    expect(await top(page)).toBeCloseTo(partial, 1);
    expect(await log(page)).toEqual(['detent:full:full', 'detent:partial:partial']);
    // A fling up from partial: full.
    await fling(page, await handleCentre(page), -60);
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    // Reduced motion: at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await drag(page, await handleCentre(page), 400);
    expect(await sheet(page).evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await top(page)).toBeCloseTo(partial, 1);
    expect(await log(page)).toEqual(['detent:full:full', 'detent:partial:partial', 'detent:full:full', 'detent:partial:partial']);
    // Below half of the lowest height (or a fling down from it) asks to close; above it settles back.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    await drag(page, await handleCentre(page), partial / 2 - 20);
    await still(page);
    expect(await top(page)).toBeCloseTo(partial, 1);
    await drag(page, await handleCentre(page), partial / 2 + 20);
    await still(page);
    await fling(page, await handleCentre(page), 60);
    expect(await log(page)).toEqual(['close:drag', 'close:drag']);
    // Not dismissible: it settles at its lowest height instead.
    await mount(page, [fx('s', { dismissible: false }, LONG)]);
    await wire(page);
    await drag(page, await handleCentre(page), partial - 40);
    await still(page);
    expect(await top(page)).toBeCloseTo(partial, 1);
    expect(await log(page)).toEqual([]);
  });

  test('BSH-9: a fast drag that holds still for more than 40 ms before its release is no fling — the nearest height is kept — and the same drag released within 40 ms of its last move flings to the next height', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    const [full, partial] = [await px(page, T('container-margin-block-start')), WINDOW.height / 2];
    expect(await top(page)).toBeCloseTo(partial, 1);
    // 30 px up at 2.5 px per ms, far nearer partial than full: only a fling raises the sheet to full.
    const from = await handleCentre(page);
    const moves = strokes(from, { x: 0, y: -10 });
    await flingThenHold(page, handle(page), { from, moves, hold: STOPPED_AFTER + 1 });
    await still(page);
    expect(await top(page)).toBeCloseTo(partial, 1);
    expect(await log(page)).toEqual([]);
    await flingThenHold(page, handle(page), { from, moves, hold: STOPPED_AFTER });
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    expect(await log(page)).toEqual(['detent:full:full']);
  });

  test('BSH-10: the keyboard focus of a content that scrolls is drawn inside its edges and stays there while it scrolls — its inner stroke does not move away with the content', async ({ page }) => {
    await mount(page, [fx('s', { handle: false }, LONG)]);
    const c = content(page);
    await expect(c).toHaveAttribute('tabindex', '0');
    await tabTo(page, c);
    expect(await c.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    expect(await innerStrokeAtEdges(page, c), 'before it is scrolled').toEqual({ top: true, bottom: true });
    await c.evaluate((el) => (el.scrollTop = 40));
    expect(await c.evaluate((el) => el.scrollTop)).toBe(40);
    expect(await innerStrokeAtEdges(page, c), 'scrolled by 40').toEqual({ top: true, bottom: true });
    await c.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(await innerStrokeAtEdges(page, c), 'scrolled to its end').toEqual({ top: true, bottom: true });
  });

  test('BSH-10: where the focus style is glow, the keyboard focus of a content that scrolls is the same two focus colors as a halo inside its edges, and no line — in a browser without style queries too', async ({ page }) => {
    await mount(page, [fx('s', { handle: false }, LONG)]);
    await override(page, { '--tanrei-sys-behavior-focus-style': 'glow' });
    const c = content(page);
    await tabTo(page, c);
    const ring = host(page).locator('.content ~ .focus');
    expect(await css(ring, 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(ring, 'box-shadow', '::after')).toContain(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
  });

  test('BSH-10: the content scrolls inside the container at either height, by keyboard too; a drag up on it first raises the sheet to full, then scrolls it; a drag down first scrolls it to its top, then lowers the sheet', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    const full = await px(page, T('container-margin-block-start'));
    const partial = WINDOW.height / 2;
    await expect(content(page)).toHaveAttribute('tabindex', '0');
    await expect(content(page)).toHaveAttribute('data-touch', 'sheet');
    await expect(host(page).locator('.row')).toHaveCSS('touch-action', 'none');
    // The keyboard scrolls it at partial height.
    await content(page).focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
    // Let a smooth scroll end before going back to the top: the content stands still, however long the key's scroll
    // takes on this machine.
    await atRest(content(page));
    await content(page).evaluate((el) => (el.scrollTop = 0));
    await expect.poll(() => scrollTop(page)).toBe(0);
    // Up: the sheet rises to full, then the content scrolls by the rest.
    const from = { x: 200, y: partial + 150 };
    await drag(page, from, -(partial - full) - 100, { release: false });
    expect(await top(page)).toBeCloseTo(full, 1);
    expect(await scrollTop(page)).toBeCloseTo(100, -1);
    await page.mouse.up();
    await still(page);
    expect(await log(page)).toEqual(['detent:full:full']);
    await expect(content(page)).toHaveAttribute('data-touch', 'scroll');
    // Down: the content scrolls to its top, then the sheet lowers by the rest.
    const scrolled = await scrollTop(page);
    await drag(page, { x: 200, y: full + 150 }, scrolled + 50, { release: false });
    expect(await scrollTop(page)).toBe(0);
    expect(await top(page)).toBeCloseTo(full + 50, 0);
    await page.mouse.up();
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    await expect(content(page)).toHaveAttribute('data-touch', 'pan-down');
  });

  test('BSH-10: a wheel turned on past the end of a standard sheet’s content that scrolls, and turned again after a pause, leaves the page behind where it was', async ({ page }) => {
    await mount(page, [fx('s', { variant: 'standard' }, LONG)]);
    expect(await content(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await expectWheelKeptFromPage(page, content(page), 'block');
  });

  test('BSH-20: a drag that asks to close holds for a frame, then slides out from where it was when the product closes, or settles back at the lowest height when it declines', async ({ page }) => {
    const partial = WINDOW.height / 2;
    // Declined: back to the lowest height.
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    await watchRelease(page);
    await drag(page, await handleCentre(page), partial / 2 + 40);
    const { asked, atRelease, nextFrame } = await released(page);
    // It asks at the release, and holds there for the frame: nothing moves it yet.
    expect(asked).toEqual(['close:drag']);
    expect(atRelease.durations).toEqual([]);
    expect(atRelease.top).toBeGreaterThan(partial + partial / 4);
    // Then it settles back over the enter motion, starting from where the drag left it.
    expect(nextFrame.durations).toEqual([await ms(page, T('motion-enter-duration'))]);
    expect(nextFrame.top).toBeCloseTo(atRelease.top!, 0);
    await still(page);
    expect(await top(page)).toBeCloseTo(partial, 1);
    expect(await log(page)).toEqual(['close:drag']);
    await expect(host(page).locator('dialog')).toHaveJSProperty('open', true);
    // Closed: the exit motion starts from where the drag left it.
    await mount(page, [fx('s', {}, LONG)]);
    await closeOnRequest(page);
    await watchRelease(page);
    await drag(page, await handleCentre(page), partial / 2 + 40);
    const exit = await ms(page, T('motion-exit-duration'));
    // Seen at the release, once the product has closed it: where the browser keeps the dialog drawn while it leaves
    // (not Firefox, which has no overlay transition), it is still where the drag left it, sliding out over the exit.
    const { atRelease: leaving } = await released(page);
    if (leaving.top !== null) expect(leaving.top).toBeGreaterThan(partial + partial / 4);
    if (leaving.transitions.length) expect(leaving.transitions).toContainEqual(['translate', exit]);
    await expect(host(page)).not.toHaveAttribute('open');
    await expect(host(page).locator('dialog')).toHaveJSProperty('open', false);
  });

  test('BSH-21: the product’s detent moves the sheet over the enter motion without detentchange; a height the person chose stays until the product sets detent again', async ({ page }) => {
    await mount(page, [fx('s', {}, LONG)]);
    await wire(page);
    const [full, enter] = [await px(page, T('container-margin-block-start')), await ms(page, T('motion-enter-duration'))];
    // Read in the task that sets it, so the motion cannot have ended before it is seen.
    const moving = await host(page).evaluate(async (el: any) => {
      el.detent = 'full';
      await el.updateComplete;
      // Whole milliseconds, as the token is: Firefox reports a token of 200 ms as 200.000015 (a float of seconds).
      return (el.shadowRoot.querySelector('.sheet') as HTMLElement).getAnimations().map((a) => Math.round(Number(a.effect!.getTiming().duration)));
    });
    expect(moving).toEqual([enter]);
    await still(page);
    expect(await top(page)).toBeCloseTo(full, 1);
    expect(await log(page)).toEqual([]);
    // The person chooses partial with the handle; another change of the product's keeps it.
    await handle(page).click();
    await still(page);
    await host(page).evaluate(async (el: any) => {
      el.label = 'Renamed';
      await el.updateComplete;
    });
    expect(await host(page).evaluate((el: any) => el.detent)).toBe('partial');
    expect(await top(page)).toBeCloseTo(WINDOW.height / 2, 1);
    // Reduced motion: at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await host(page).evaluate(async (el: any) => {
      el.detent = 'full';
      await el.updateComplete;
    });
    expect(await top(page)).toBeCloseTo(full, 1);
    expect(await log(page)).toEqual(['detent:partial:partial']);
  });

  test('BSH-23: a dialog opened from a modal sheet is above it and makes it inert; Escape closes only the dialog, and the sheet gets back the focus the dialog returns', async ({ page }) => {
    await mount(page, [fx('s', {}, '<button id="ask">Ask</button>')]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('beforeend', '<tanrei-dialog headline="Discard?"><tanrei-button slot="actions" variant="text">OK</tanrei-button></tanrei-dialog>'));
    await wire(page);
    await page.locator('#ask').focus();
    await page.locator('tanrei-dialog').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
    });
    // Below the dialog: a point over the sheet's content hits the dialog, not the content (WebKit still lets script focus
    // an element of a lower modal dialog, so the check is the hit, as the dialog's own DLG-15).
    const ask = await bounds(page.locator('#ask'));
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.localName, [ask.x + 4, ask.y + 4])).toBe('tanrei-dialog');
    await page.locator('tanrei-dialog').locator('dialog').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('tanrei-dialog')).not.toHaveAttribute('open');
    expect(await log(page)).toEqual([]);
    await expect.poll(() => focused(page)).toBe('ask');
    await page.keyboard.press('Escape');
    expect(await log(page)).toEqual(['close:escape']);
  });

  test('BSH-23, BSH-3: two sheets opened in the same task, or a sheet and then a dialog, stack in that order; focus goes into the later one, returns on its closing to where the earlier one moves focus as it opens, and on the earlier one’s closing to the element that had it before either opened', async ({ page }) => {
    /** Where focus is: the id of the element, else its tag, and the id of the overlay it is inside (through shadow roots). */
    const where = () =>
      page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        let inside: string | null = null;
        for (let at: Node | null = active; at && !inside; at = at instanceof ShadowRoot ? at.host : at.parentNode) {
          if (at instanceof Element && at.matches('tanrei-bottom-sheet, tanrei-dialog')) inside = at.id;
        }
        return `${active?.id || active?.localName} in ${inside}`;
      });
    const MARKED = '<button id="first-a">A</button> <button id="first-marked" autofocus>B</button>';
    const SECOND = '<button id="second-marked" autofocus>C</button>';
    const setOpenOf = (id: string, open: boolean) =>
      page.locator(`#${id}`).evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<boolean> }, o) => {
        el.open = o;
        await el.updateComplete;
      }, open);
    // The earlier one marks an element for focus, or marks none and draws its close button, which `showModal()` focuses
    // first where the sheet itself is to have it (BSH-3); the later one is another sheet, or a dialog (BSH-23).
    const cases: [name: string, first: Fixture, later: 'sheet' | 'dialog', target: string][] = [
      ['marked', fx('first', { open: false, label: 'First' }, MARKED), 'sheet', 'first-marked in first'],
      ['unmarked', fx('first', { open: false, label: 'First', closable: true, closeLabel: 'Close' }, '<p>First</p>'), 'sheet', 'dialog in first'],
      ['a dialog above', fx('first', { open: false, label: 'First' }, MARKED), 'dialog', 'first-marked in first'],
    ];
    for (const [name, first, later, target] of cases) {
      await mount(page, [first, ...(later === 'sheet' ? [fx('second', { open: false, label: 'Second' }, SECOND)] : [])]);
      for (const id of later === 'sheet' ? ['first', 'second'] : ['first']) await host(page, id).evaluate((el, i) => (el.id = i), id);
      if (later === 'dialog') {
        const markup = `<tanrei-dialog id="second" headline="Second">${SECOND}<tanrei-button slot="actions" confirming>OK</tanrei-button></tanrei-dialog>`;
        await page.evaluate((m) => document.querySelector('main')!.insertAdjacentHTML('beforeend', m), markup);
      }
      await opener(page);
      await page.locator('#opener').focus();
      await page.evaluate(async () => {
        const [a, b] = ['first', 'second'].map((id) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> });
        a!.open = true;
        b!.open = true;
        await Promise.all([a!.updateComplete, b!.updateComplete]);
      });
      await settled(page);
      expect(await page.locator('#second').locator('dialog').evaluate((el) => el.matches(':modal')), name).toBe(true);
      // Above the first: a point that only the scrims cover hits the later one's.
      expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [200, 20]), name).toBe('second');
      await expect.poll(where, name).toBe('second-marked in second');
      await setOpenOf('second', false);
      expect(await where(), name).toBe(target);
      await setOpenOf('first', false);
      expect(await where(), name).toBe('opener in null');
    }
  });
});

test.describe('stacked in one task with other modal surfaces', () => {
  test('BSH-23, BSH-3, DLG-15, MDL-8: a modal sheet and a dialog, or a modal layer, opened in one task stack in the order their open was set, either way — the later above, focus in it, given back on its closing to where the earlier gives it as it opens, and on the earlier’s closing to the element that had it before either opened', async ({ page }) => {
    await mount(page, [fx('s', { open: false, label: 'Sheet' }, '<button id="sheet-a">A</button> <button id="sheet-marked" autofocus>S</button>')]);
    await host(page).evaluate((el) => (el.id = 'sheet'));
    await addStackedSurfaces(page);
    const ids = ['sheet', STACKED_DIALOG, STACKED_LAYER];
    const target = (id: string) => (id === 'sheet' ? 'sheet-marked in sheet' : `${id}-marked in ${id}`);
    for (const other of [STACKED_DIALOG, STACKED_LAYER]) {
      for (const order of [['sheet', other], [other, 'sheet']] as [string, string][]) {
        await expectStackedInOrder(page, ids, { name: order.join(', then '), order, backInFirst: target(order[0]) });
      }
    }
  });

  test('BSH-3, BSH-23: a standard sheet opened under a modal surface — in the task that opens it, or after — gives focus back on its closing to the element that had it before that surface opened, never to one inside the closed surface', async ({ page }) => {
    await mount(page, [fx('s', { open: false, label: 'Sheet', variant: 'standard' }, '<button id="inside" autofocus>In the sheet</button>')]);
    await host(page).evaluate((el) => (el.id = 'sheet'));
    await addStackedSurfaces(page);
    const ids = ['sheet', STACKED_DIALOG];
    for (const sameUpdate of [true, false]) {
      await page.locator('#opener').focus();
      // The dialog opens, and the standard sheet opens under it: in the dialog's update, or in a later one of the task.
      await page.evaluate(async ([dialogId, together]) => {
        const [dialog, sheet] = [dialogId as string, 'sheet'].map((id) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> });
        dialog!.open = true;
        if (!together) await dialog!.updateComplete;
        sheet!.open = true;
        await Promise.all([dialog!.updateComplete, sheet!.updateComplete]);
      }, [STACKED_DIALOG, sameUpdate] as const);
      await expect.poll(() => focusAmong(page, ids), String(sameUpdate)).toBe(`${STACKED_DIALOG}-marked in ${STACKED_DIALOG}`);
      // In one update the sheet moved focus in before the dialog opened above it, and focus goes back there (BSH-3).
      await setOpenInOneTask(page, [STACKED_DIALOG], false);
      await expect.poll(() => focusAmong(page, ids), String(sameUpdate)).toBe(sameUpdate ? 'inside in sheet' : 'opener in page');
      // Focus moves into the sheet, which then closes: it goes back to the element that had it before the dialog opened.
      await page.locator('#inside').focus();
      await setOpenInOneTask(page, ['sheet'], false);
      await expect.poll(() => focusAmong(page, ids), String(sameUpdate)).toBe('opener in page');
    }
  });
});

test.describe('the header and the close button', () => {
  const header = (page: P, id = 's') => host(page, id).locator('.header');
  const close = (page: P, id = 's') => host(page, id).locator('tanrei-button.close');
  const paint = (page: P, id = 's') => close(page, id).locator('button').evaluate((el) => getComputedStyle(el).backgroundColor);
  const divider = (page: P, id = 's') => header(page, id).locator('.divider');

  test('BSH-28: with a headline or closable, a header below the handle’s row at least header.height high — the headline from container.padding in its role and color, a heading that names the sheet where label is empty; the close button header.padding-inline-end from the end edge and header.gap after the headline, both centred; a divider below it; it does not scroll with the content and the sheet is as tall as its rows and content; none without either', async ({ page }) => {
    await mount(page, [fixtureOf('modal-header')]);
    const id = 'modal-header';
    const [s, row, h, title, button] = await Promise.all([bounds(sheet(page, id)), bounds(host(page, id).locator('.row')), bounds(header(page, id)), bounds(host(page, id).locator('.headline')), bounds(close(page, id))]);
    expect(await px(page, T('header-height'))).toBe(64);
    expect(h.height).toBeCloseTo(await px(page, T('header-height')), 1);
    expect(h.y).toBeCloseTo(row.y + row.height, 1);
    expect(title.x - s.x).toBeCloseTo(await px(page, T('container-padding')), 1);
    expect(s.x + s.width - (button.x + button.width)).toBeCloseTo(await px(page, T('header-padding-inline-end')), 1);
    expect(button.x - (title.x + title.width)).toBeGreaterThanOrEqual((await px(page, T('header-gap'))) - 0.5);
    for (const box of [title, button]) expect(box.y + box.height / 2).toBeCloseTo(h.y + h.height / 2, 0);
    expect(await css(host(page, id).locator('.headline'), 'font-size')).toBe(`${await px(page, T('headline-typescale-font-size'))}px`);
    expect(await css(host(page, id).locator('.headline'), 'color')).toBe(await resolveColor(page, T('headline-color')));
    await expect(page.getByRole('heading', { name: 'Save photo', level: 2 })).toHaveCount(1);
    // No label: the headline names the dialog.
    await expect(page.getByRole('dialog', { name: 'Save photo' })).toHaveCount(1);
    // The divider below it, under always (the default system's).
    expect(await token(page, T('divider-visibility'))).toBe('always');
    const line = await bounds(divider(page, id));
    expect([line.y, line.width, line.height]).toEqual([h.y + h.height, s.width, await px(page, T('divider-width'))]);
    expect(await css(divider(page, id), 'background-color')).toBe(await resolveColor(page, T('divider-color')));
    await expect(divider(page, id)).toHaveCSS('visibility', 'visible');
    await expect(divider(page, id)).toHaveAttribute('aria-hidden', 'true');
    // As tall as the handle's row, the header and the content: a short content does not scroll.
    expect(await content(page, id).evaluate((el) => el.scrollHeight <= el.clientHeight + 0.5)).toBe(true);
    expect(s.height).toBeCloseTo(row.height + h.height + (await bounds(content(page, id))).height + Number.parseFloat(await css(sheet(page, id), 'padding-bottom')), 0);
    // The header stays while the content scrolls; under scroll the divider shows only once the content is scrolled.
    await mount(page, [fx('s', { headline: 'Terms of service', detent: 'full', dividerVisibility: 'scroll' }, LONG)]);
    const before = await bounds(header(page));
    await expect(divider(page)).toHaveCSS('visibility', 'hidden');
    await content(page).evaluate((el) => el.scrollBy(0, 120));
    await expect(divider(page)).toHaveCSS('visibility', 'visible');
    expect((await bounds(header(page))).y).toBe(before.y);
    // Without a headline and without closable: no header, no divider.
    await mount(page, [fixtureOf('modal')]);
    await expect(header(page, 'modal')).toHaveCount(0);
    await expect(host(page, 'modal').locator('.divider')).toHaveCount(0);
  });

  test('BSH-27: the direction is the nearest ancestor’s — not the root’s and not a setting of the sheet’s own; when it changes while the sheet is shown it is drawn for the new direction at once, without a motion, keeping its open state, its height and its focus', async ({ page }) => {
    // The verify: the direction set on an ancestor inside the page (each fixture's stage), not on the root.
    await mount(page, [
      { ...fx('s', { detent: 'partial', headline: 'Terms of service', closable: true, closeLabel: 'Close' }, LONG), direction: 'rtl' },
      { ...fx('std', { variant: 'standard', headline: 'Nearby places', closable: true, closeLabel: 'Close nearby places' }), direction: 'rtl' },
    ]);
    expect(await page.evaluate(() => document.documentElement.getAttribute('dir'))).toBeNull();
    for (const id of ['s', 'std']) {
      expect(await host(page, id).evaluate((el) => [el.getAttribute('dir'), el.matches(':dir(rtl)'), Object.keys((el.constructor as unknown as { properties: object }).properties).some((p) => /^dir|direction/i.test(p))]), id).toEqual([null, true, false]);
    }
    const [pad, end] = [await px(page, T('container-padding')), await px(page, T('header-padding-inline-end'))];
    /** Each sheet's box, and its headline's and close button's distance from its left and right edges. */
    const placed = async (id: string) => {
      const [s, title, button] = [await bounds(sheet(page, id)), await bounds(host(page, id).locator('.headline')), await bounds(close(page, id))];
      return { box: [s.x, s.y, s.width, s.height], headline: [title.x - s.x, s.x + s.width - (title.x + title.width)], close: [button.x - s.x, s.x + s.width - (button.x + button.width)] };
    };
    const rtl = { s: await placed('s'), std: await placed('std') };
    for (const id of ['s', 'std'] as const) {
      expect(rtl[id].headline[1], `${id}: right-to-left, the headline from the right`).toBeCloseTo(pad, 0);
      expect(rtl[id].close[0], `${id}: right-to-left, the close button at the left`).toBeCloseTo(end, 0);
    }
    // Shown at its partial height, its content scrolled a little, and keyboard focus on its close button.
    await content(page).evaluate((el) => el.scrollBy(0, 40));
    const scrolled = await scrollTop(page);
    expect(scrolled).toBeGreaterThan(0);
    await tabTo(page, close(page));
    const focus = await focused(page);
    await motionEnded(page);
    // Changed on the ancestors after the first render: no transition starts and nothing moves.
    for (const id of ['s', 'std']) await watchTransitions(host(page, id));
    await page.evaluate(async () => {
      for (const id of ['s', 'std']) document.querySelector(`[data-fixture="${id}"]`)!.setAttribute('dir', 'ltr');
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    for (const id of ['s', 'std']) {
      expect(await transitionsRun(host(page, id)), `${id}: no transition`).toEqual([]);
      expect(await host(page, id).evaluate((el, every) => ((0, eval)(every) as (root: Element) => Animation[])(el).map((a) => (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName), EVERY_ANIMATION), `${id}: nothing moves`).toEqual([]);
    }
    const ltr = { s: await placed('s'), std: await placed('std') };
    for (const id of ['s', 'std'] as const) {
      expect(ltr[id].headline[0], `${id}: left-to-right, the headline from the left`).toBeCloseTo(pad, 0);
      expect(ltr[id].close[1], `${id}: left-to-right, the close button at the right`).toBeCloseTo(end, 0);
      // Its height and its place are kept: the container stays centred at the bottom.
      expect(ltr[id].box, `${id}: the same box`).toEqual(rtl[id].box);
    }
    // Its open state, its detent, the content's scroll and its focus are kept.
    expect(await host(page).evaluate((el: HTMLElement & { open: boolean; detent: string }) => [el.open, el.detent])).toEqual([true, 'partial']);
    expect(await host(page, 'std').evaluate((el: HTMLElement & { open: boolean }) => el.open)).toBe(true);
    expect(await scrollTop(page)).toBe(scrolled);
    expect(await focused(page)).toBe(focus);
    expect(await close(page).evaluate((el) => el.matches(':focus-within'))).toBe(true);
    // Where no ancestor sets one, the document's.
    await page.locator('[data-fixture="std"]').evaluate((el) => el.removeAttribute('dir'));
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    expect((await placed('std')).close[0]).toBeCloseTo(end, 0);
  });

  test('BSH-28: the header is drawn at the top of a sheet without a handle, and a drag on it moves the sheet; a divider-visibility the sheet does not define is drawn as auto and reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixtureOf('no-handle-header')]);
    const id = 'no-handle-header';
    expect((await bounds(header(page, id))).y).toBeCloseTo((await bounds(sheet(page, id))).y, 1);
    await mount(page, [fx('s', { headline: 'Terms of service', closable: true, closeLabel: 'Close' }, LONG)]);
    await wire(page);
    const h = await bounds(header(page));
    const start = await top(page);
    await drag(page, { x: h.x + 24, y: h.y + h.height / 2 }, -280);
    await still(page);
    expect(await top(page)).toBeLessThan(start - 60);
    expect(await log(page)).toEqual(['detent:full:full']);
    await mount(page, [fx('s', { headline: 'Filters', dividerVisibility: 'sometimes' })]);
    await expect(divider(page)).toHaveCSS('visibility', 'visible');
    await expect.poll(() => seen.filter((w) => w.includes('BSH-28')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/divider-visibility "sometimes" is not a value of the bottom sheet/);
  });

  test('BSH-29: while closable, an icon-only small Button (28 × 28 in the default system) with the close glyph named by close-label, in close-button.variant (tonal) given through the Button’s channel; a click, Enter or Space asks to close once with the reason close, in either variant and whatever dismissible says; an empty close-label still draws it and is reported', async ({ page }) => {
    const seen = warnings(page);
    for (const props of [{}, { variant: 'standard' }, { dismissible: false }] as Fixture['props'][]) {
      const name = JSON.stringify(props);
      await mount(page, [fx('s', { headline: 'Share photo', closable: true, closeLabel: 'Close sharing', ...props })]);
      await wire(page);
      expect(await token(page, T('close-button-variant'))).toBe('tonal');
      await page.mouse.move(0, 0);
      await expect(close(page), name).not.toHaveAttribute('variant');
      await expect(close(page), name).toHaveAttribute('size', 'small');
      expect(await close(page).evaluate((el) => el.textContent?.trim())).toBe('close');
      await expect.poll(() => paint(page), name).toBe(await resolveColor(page, '--tanrei-comp-button-tonal-container-color'));
      const box = await bounds(close(page).locator('button'));
      expect([box.width, box.height], name).toEqual([28, 28]); // the small Button, at its step
      await expect(host(page).getByRole('button', { name: 'Close sharing' }), name).toHaveCount(1);
      await close(page).locator('button').click();
      expect(await log(page), name).toEqual(['close:close']);
      await close(page).locator('button').focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      expect(await log(page), name).toEqual(['close:close', 'close:close', 'close:close']);
      // Controlled: it stays open until the product closes it.
      await expect(host(page), name).toHaveAttribute('open', '');
    }
    // A system's choice reaches it through the same channel, at the next update.
    await mount(page, [fx('s', { headline: 'Share photo', closable: true, closeLabel: 'Close sharing' })]);
    await override(page, { [T('close-button-variant')]: 'text' });
    await host(page).evaluate((el) => {
      (el as HTMLElement & { headline: string }).headline = 'Share the photo';
    });
    await page.mouse.move(0, 0);
    await expect.poll(() => paint(page)).toBe(await resolveColor(page, '--tanrei-comp-button-text-container-color'));
    // And its choice of size (close-button.size), at the next update.
    await override(page, { [T('close-button-size')]: 'medium' });
    await host(page).evaluate((el) => {
      (el as HTMLElement & { headline: string }).headline = 'Share the photos';
    });
    await expect(close(page)).toHaveAttribute('size', 'medium');
    await expect.poll(async () => (await bounds(close(page).locator('button'))).height).toBeCloseTo(await px(page, '--tanrei-comp-button-container-height-medium'), 1);
    expect(seen.filter((w) => w.includes('BSH-29'))).toEqual([]);
    await mount(page, [fx('s', { headline: 'Share photo', closable: true, closeLabel: '' })]);
    await expect(close(page)).toBeVisible();
    await expect.poll(() => seen.filter((w) => w.includes('BSH-29')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/close-label is empty and the product's words have no closeLabel: the close button has no accessible name/);
  });

  test('BSH-29: a close button named by no one is the missing word closeLabel — reported once for the page however many sheets lack it, naming close-label and the product’s words, and named once the product gives the word', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('s', { variant: 'standard', headline: 'Share photo', closable: true, closeLabel: '' }), fx('t', { variant: 'standard', headline: 'Filters', closable: true, closeLabel: '' })]);
    await expect(close(page, 's')).toBeVisible();
    await expect(close(page, 't')).toBeVisible();
    expect(seen.filter((w) => w.includes('BSH-29'))).toEqual([expect.stringMatching(/<tanrei-bottom-sheet>: close-label is empty and the product's words have no closeLabel: the close button has no accessible name; .*setWords\(\) \(BSH-29\)/)]);
    expect(await missingWords(page)).toContain('closeLabel');
    await setWords(page, { closeLabel: 'Close' });
    await expect(page.getByRole('button', { name: 'Close', exact: true })).toHaveCount(2);
    expect(await missingWords(page)).not.toContain('closeLabel');
  });

  test('BSH-29: under m3-like the close button is a bare glyph (text) at the medium size, Material’s standard icon button; under cupertino the tonal circle at its small size — the size close-button.size names', async ({ page }) => {
    for (const [system, variant, size] of [['m3-like', 'text', 'medium'], ['cupertino', 'tonal', 'small']] as const) {
      await mount(page, [fixtureOf('modal-header')], { system });
      const id = 'modal-header';
      expect(await page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), T('close-button-size')), system).toBe(size);
      await expect(close(page, id), system).toHaveAttribute('size', size);
      await expect.poll(() => paint(page, id), system).toBe(await resolveColor(page, `--tanrei-comp-button-${variant}-container-color`));
      expect((await bounds(close(page, id).locator('button'))).height, system).toBeCloseTo(await px(page, `--tanrei-comp-button-container-height-${size}`), 1);
    }
  });

  test('BSH-22, BSH-28: the header is no landmark — a standard sheet with a headline is one region, named by its label where it has one and by its headline otherwise; every fixture on one page has landmarks of distinct names', async ({ page }) => {
    await mount(page, [fixtureOf('standard-header')]);
    const regions = page.getByRole('region');
    await expect(regions).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Cafés and bakeries nearby', exact: true })).toHaveCount(1);
    await expect(page.getByRole('banner')).toHaveCount(0);
    await mount(page, [fx('s', { variant: 'standard', label: '', headline: 'Nearby places' })]);
    await expect(page.getByRole('region', { name: 'Nearby places', exact: true })).toHaveCount(1);
    // All the fixtures at once, as the presets' accessibility check mounts them: no two landmarks share a role and name.
    await mount(page, spec.fixtures);
    const results = await new AxeBuilder({ page }).include('main').withRules(['landmark-unique']).analyze();
    expect(results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });

  test('BSH-30: a sheet with no handle, no close button and dismissible true still renders and is reported; a close button or closedby none takes the report away', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixtureOf('no-handle')]);
    await expect(sheet(page, 'no-handle')).toBeVisible();
    await expect.poll(() => seen.filter((w) => w.includes('BSH-30')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/no drag handle and no close button, so it shows no way out a person can see/);
    seen.length = 0;
    await mount(page, [fixtureOf('no-handle-header'), fx('s', { handle: false, dismissible: false })]);
    await settled(page);
    expect(seen.filter((w) => w.includes('BSH-30'))).toEqual([]);
  });
});

test.describe('accessibility', () => {
  // One test per theme: eight fixtures in two themes in one test outgrow a test's time on a loaded machine.
  for (const theme of ['light', 'dark'] as const) {
    test(`no axe violations in ${theme}, every fixture`, async ({ page }) => {
      for (const f of spec.fixtures) {
        await mount(page, [f], { theme });
        // Every mount after the first writes its document into a window that was painted already, so an open sheet
        // may play its entrance (MOT-4): axe reads it at rest, once every motion in the page has ended.
        await motionEnded(page);
        const results = await new AxeBuilder({ page }).include('.stage').analyze();
        expect(results.violations, `${theme} ${f.id}: ${results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')}`).toEqual([]);
        // The sheet's text is checked: the box that draws the content's focus ring is drawn as no element
        // (`focusRingBox()`), so it covers no text.
        const contrast = (kind: 'passes' | 'incomplete') => results[kind].filter((rule) => rule.id === 'color-contrast').flatMap((rule) => rule.nodes);
        expect(contrast('passes').length, `${theme} ${f.id}: axe checks the contrast of the sheet's text`).toBeGreaterThan(0);
        expect(contrast('incomplete').map((node) => node.target), `${theme} ${f.id}: no text left unchecked`).toEqual([]);
      }
    });
  }
});

test.describe('fixtures', () => {
  // The spec's snapshot harness: each fixture alone in a 400 × 720 window on a surface page, the sheet opened by `open`;
  // the baseline is the window (a modal sheet and its scrim are in the top layer).
  for (const f of spec.fixtures) {
    test(`snapshot: ${f.id}`, async ({ page }) => {
      await mount(page, [f]);
      await expectBaseline(page, [spec.name, `${f.id}.png`]);
    });
  }
});

test.describe('accessibility: what is drawn over the content', () => {
  test('BSH-10: the box that carries the content\'s focus indicator hides no text from a contrast check — faint text is reported, the sheet\'s own colors pass', async ({ page }) => {
    // An element drawn over a text is, to axe's color-contrast, an element covering it, whatever its pointer-events: it
    // left the text incomplete ("overlapped by another element") instead of checking it, so faint text passed unseen.
    await mountFixtures(page, spec, { fixtures: [{ ...fixtureOf('standard'), content: '<p data-text="faint" style="margin: 0; color: #bbb">Faint text</p><p data-text="normal" style="margin: 0">Readable text</p>' }] });
    const checked = await contrastChecked(page);
    expect(checked.violations, 'the faint text is reported').toEqual(['faint']);
    expect(checked.passes, 'the sheet\'s own colors pass').toEqual(['normal']);
    expect(checked.incomplete, 'nothing is left unchecked').toEqual([]);
  });
});
