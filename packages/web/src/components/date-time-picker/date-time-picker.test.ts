// <tanrei-date-time-picker>, driven by specs/date-time-picker.spec.json: a test's title cites each behaviour
// id it checks, every fixture has a baseline (a modal one is the window — 480 × 720, or 800 × 640 for a horizontal layout —
// since the picker and its scrim are in the top layer; a docked one is drawn in place with the `inline` test attribute),
// and every value is read back from the tokens — never from a number written here.
// DTM-52: the product's ARIA on the host is tested with every other control's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type Fixture, acmeSystemCss, loadSpec, missingWords, mountFixtures, pickerWindow, resolveColor, resolveToken, setWords, tab, tabTo, rootTokens, typeRole, warnings } from '../../../test/harness.js';
import { appearProbe, bezierOf, expectAppearStart, expectExitEnd, resolveEasing } from '../../../test/appear.js';
import { type Frames, expectNoFlicker, sampleFrames } from '../../../test/frames.js';
import { expectWheelKeptFromPage } from '../../../test/contained-wheel.js';
import { withoutFocusVisibleOption } from '../../../test/focus-visible-option.js';
import { expectFromNextFrame, motionEnded } from '../../../test/motions.js';
import { entrances, expectDrawnFromFirstFrame, loadOpen, mountOpenAgain, runsAtRest } from '../../../test/mounted-open.js';
import { holdClock, releaseClock } from '../../../test/page-clock.js';
import { STOPPED_AFTER, flingThenHold, strokes } from '../../../test/stopped-release.js';
import { expectOneThumb, readThumb } from '../../../test/thumb.js';
import { expectBaseline } from '../../../test/baseline.js';
import { contrastChecked } from '../../../test/contrast-checked.js';
import { expectGoneWhileSkipped } from '../../../test/skipped-exit.js';
import { expectScrimTakenAwayAtClose } from '../../../test/scrim-at-close.js';
import { controlledElements, controlledInTree } from '../../../test/controlled-list.js';
import { STACKED_DIALOG, STACKED_LAYER, addStackedSurfaces, expectStackedInOrder } from '../../../test/stacked-surfaces.js';
import { askForFrame, rewrite } from '../../../test/frame-asked.js';
import { restyle } from '../../../test/restyle.js';
import { countDrawnFrames, drawnErrors, drawnSince, lateLabelFace } from '../../../test/label-faces.js';

const spec = loadSpec('date-time-picker');
type P = Page;
const host = (page: P, id: string) => page.locator(`[data-fixture="${id}"] tanrei-date-time-picker`);
const surface = (page: P, id: string) => host(page, id).locator('dialog.surface, div.surface.docked');
const day = (page: P, id: string, iso: string) => host(page, id).locator(`tanrei-calendar .page.current .day[data-date="${iso}"]`);
/** A wheel's spin button: the input on its middle row (DTM-20, DTM-43). */
const wheel = (page: P, id: string, unit: 'hour' | 'minute') => host(page, id).locator(`.wheel[data-unit="${unit}"] .entry`);
/** The wheel itself: its rows, its selection container and its ring. */
const wheelBox = (page: P, id: string, unit: 'hour' | 'minute') => host(page, id).locator(`.wheel[data-unit="${unit}"]`);
/** A range field: the start's or the end's (DTM-15). */
const field = (page: P, id: string, end: 'start' | 'end') => host(page, id).locator(`.range-field[data-end="${end}"]`);
/** The header's value line (DTM-10). */
const headerValue = (page: P, id: string) => host(page, id).locator('.header > .value');
const selector = (page: P, id: string, unit: 'hour' | 'minute') => host(page, id).locator(`.selector[data-unit="${unit}"]`);
/** The entry-mode tabs: the picker's only row of tabs (DTM-12, DTM-13). */
const tabsRow = (page: P, id: string, row: 'entry' = 'entry') => host(page, id).locator(`.${row}-tabs`);
/** The period (DTM-14, DTM-46, DTM-47), where it is drawn: the period wheel or the period selector … */
const periodBox = (page: P, id: string) => host(page, id).locator('[part="period"]');
/** … and its spin button: the period wheel's middle row, or the period selector itself. */
const period = (page: P, id: string) => host(page, id).locator('.wheel.period[part="period"] .entry, .selector.period[part="period"]');
/** The name the period selector draws (it holds both, in one place, and shows the pending one: DTM-14). */
const periodName = (page: P, id: string) => host(page, id).locator('.selector.period[part="period"] .name:not([data-off])');
/** The time display's and the wheels' own rows — not the copies the section measures the other entry mode with (DTM-12). */
const shownRow = (page: P, id: string, row: 'display' | 'wheels') => host(page, id).locator(`.time > .${row}`);
const tabOf = (page: P, id: string, tabId: string) => host(page, id).locator(`tanrei-tab#${tabId}`);
const action = (page: P, id: string, name: 'cancel' | 'confirm') => host(page, id).locator(`tanrei-button.${name}`);
const css = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? undefined).getPropertyValue(p as string), [property, pseudo ?? null] as const);
const px = async (locator: Locator, property: string) => Number.parseFloat(await css(locator, property));
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const T = (name: string) => `--tanrei-comp-date-time-picker-${name}`;
const bounds = async (locator: Locator) => (await locator.boundingBox())!;
const override = (page: P, vars: Record<string, string>) => rootTokens(page, vars);
const resolveShadow = (page: P, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;box-shadow:var(${n})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).boxShadow;
    probe.remove();
    return value;
  }, name);
/** The deepest focused element: a day's date, `year:<y>`, a wheel or selector (`wheel:hour`), a Button's or tab's id or class, or an id. */
const focused = (page: P) =>
  page.evaluate(() => {
    let active: Element | null = document.activeElement;
    const hosts: Element[] = [];
    while (active?.shadowRoot?.activeElement) {
      hosts.push(active);
      active = active.shadowRoot.activeElement;
    }
    const el = active as HTMLElement | null;
    if (!el) return null;
    if (el.dataset?.date) return el.dataset.date;
    if (el.dataset?.year) return `year:${el.dataset.year}`;
    if (el.classList?.contains('entry')) return `wheel:${el.dataset.unit}`;
    if (el.classList?.contains('range-field')) return `field:${el.dataset.end}`;
    if (el.classList?.contains('selector')) return `selector:${el.dataset.unit}`;
    if (el.localName === 'tanrei-tab') return `tab:${el.id}`;
    const owner = hosts.reverse().find((h) => h.localName === 'tanrei-button');
    if (owner) return owner.classList[0] ?? owner.localName;
    return el.id || el.localName;
  });
/** A spin button's value now. */
const now = (locator: Locator) => locator.getAttribute('aria-valuenow').then(Number);

/** The words of this file's own fixtures: a test is the product there and gives them itself (DTM-48). */
const WORDS = {
  dateLabel: 'Date',
  startLabel: 'Start',
  endLabel: 'End',
  confirmLabel: 'OK',
  cancelLabel: 'Cancel',
  previousMonthLabel: 'Previous month',
  nextMonthLabel: 'Next month',
  yearViewLabel: 'Choose a year',
  todayLabel: 'Today',
  hourLabel: 'Hour',
  minuteLabel: 'Minute',
  wheelsLabel: 'Wheels',
  dialLabel: 'Dial',
  entryModeLabel: 'Time input',
  periodLabel: 'Period',
  rangeLabel: 'Range',
  nextDayLabel: 'next day',
  rangeErrorText: 'End must be after start',
};
/** What each kind of picker is titled in this file: `label` is the instance's alone (DTM-10, DTM-48). */
const TITLES: Record<string, [string, string]> = { date: ['Select date', 'Select dates'], time: ['Select time', 'Select times'], 'date-time': ['Select date and time', 'Select dates and times'] };
/** A fixture as the spec writes one: today and the locale pinned, and its title and its words given. */
const f = (id: string, props: Fixture['props'] = {}): Fixture => ({
  id,
  props: { today: '2026-09-24', locale: 'en-US', label: TITLES[String(props.mode ?? 'date')]?.[props.range ? 1 : 0] ?? 'Select', ...WORDS, ...props },
});
/** The same with no title and no words but the ones it names (DTM-48). */
const wordless = (id: string, props: Fixture['props'] = {}): Fixture => ({ id, props: { today: '2026-09-24', locale: 'en-US', ...props } });
/** A modal picker, closed: `wire` puts a button before it that opens it. */
const modal = (id: string, props: Fixture['props'] = {}) => f(id, { presentation: 'modal', ...props });
/** A modal picker, open from the start (the fixtures' way). */
const opened = (id: string, props: Fixture['props'] = {}) => f(id, { open: true, ...props });
/** A docked picker drawn in place (the fixtures' way). */
const inline = (id: string, props: Fixture['props'] = {}) => f(id, { presentation: 'docked', open: true, ...props });
/** A real docked overlay, closed, below a button with the id `a-<id>` that opens it. */
const docked = (id: string, props: Fixture['props'] = {}) => f(id, { presentation: 'docked', anchor: `a-${id}`, inline: false, ...props });

/**
 * The product's side, as the docs page writes it: a button opens the picker (a docked picker's anchor, or a button put
 * before a modal one), and `close` closes it. Every change and close is logged in order, with the element's value then.
 */
const wire = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const p of document.querySelectorAll<any>('tanrei-date-time-picker:not([inline])')) {
      const id = (p.closest('[data-fixture]') as HTMLElement).dataset.fixture!;
      let opener = p.anchor ? document.getElementById(p.anchor) : null;
      if (!opener) {
        p.insertAdjacentHTML('beforebegin', `<button id="open-${id}" type="button">Open ${id}</button>`);
        opener = document.getElementById(`open-${id}`);
      }
      opener!.addEventListener('click', () => (p.open = !p.open));
      p.addEventListener('change', (e: CustomEvent) => log.push(`change:${JSON.stringify(e.detail)}:${p.value}|${p.start}|${p.end}`));
      p.addEventListener('close', (e: CustomEvent) => {
        log.push(`close:${e.detail.reason}`);
        p.open = false;
      });
    }
  });
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
const opener = (page: P, id: string) => page.locator(`#open-${id}, #a-${id}`).first();
const isOpen = (page: P, id: string) => surface(page, id).evaluate((el) => (el instanceof HTMLDialogElement ? el.open : el.matches(':popover-open')));

async function mount(page: P, fixtures: Fixture[], options: Parameters<typeof mountFixtures>[2] & { window?: { width: number; height: number } } = {}) {
  const { window, ...rest } = options;
  await page.setViewportSize(window ?? { width: 480, height: 720 });
  await mountFixtures(page, spec, { icons: true, fixtures, ...rest });
  await wire(page);
  // An open fixture grows in over the open motion: what is measured is the picker at rest.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  // The surface's own motion runs in the picker's shadow tree, which a document's list of animations leaves out in
  // Chromium, Firefox and WebKit alike: every shadow root is asked for its own.
  await motionEnded(page);
}
/** Opens a picker from its button by the keyboard (focus on the button, Enter), and waits for the open motion. */
async function open(page: P, id: string) {
  await opener(page, id).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => isOpen(page, id)).toBe(true);
  await settle(page, id);
}
const settle = (page: P, id: string) => surface(page, id).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
/** Moves a wheel by keys and waits until its value is taken. */
const press = async (page: P, keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};

test.describe('presentation, focus and closing', () => {
  test('DTM-35: a docked picker opened at the end of a task that outlasts its motion grows in from the first frame drawn after that task, and closed the same way fades out from there', async ({ page }) => {
    // WebKit dates an animation begun in a task from the frame drawn before it: where opening took longer than the
    // docked picker's entrance lasts, the picker was drawn whole at once, with no frame of it growing in. Closing also
    // begins the colors of the day that focus leaves, which WebKit drew over at once about one time in six (Linux).
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await tabTo(page, opener(page, 'd'));
    await expectFromNextFrame(host(page, 'd'), '(el) => { el.open = true; }', ['tanrei-date-time-picker div.surface docked-open'], 'opened', { firstShowing: true });
    await motionEnded(page);
    await expectFromNextFrame(host(page, 'd'), '(el) => { el.open = false; }', ['tanrei-date-time-picker div.surface docked-close', 'tanrei-calendar span.box background-color'], 'closed');
  });

  test('DTM-35: a modal picker closed at the end of a task that outlasts its motion fades out from the first frame drawn after that task, and the colors of the day that focus leaves change from there', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    await tabTo(page, opener(page, 'm'));
    await host(page, 'm').evaluate((el: HTMLElement & { open: boolean }) => {
      el.open = true;
    });
    await motionEnded(page);
    await expectFromNextFrame(host(page, 'm'), '(el) => { el.open = false; }', ['tanrei-calendar span.box background-color'], 'closed');
  });

  test('DTM-35, MOT-8: closing a modal picker, its scrim is drawn at no opacity and takes no press from the first frame while the container still leaves by its own motion, and opening fades it in from no opacity, in every engine; where motion is reduced it is gone from the first frame too', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    const set = (value: boolean) => () => host(page, 'm').evaluate((el, v) => ((el as unknown as { open: boolean }).open = v), value);
    await set(true)();
    await motionEnded(page);
    await expectScrimTakenAwayAtClose(page, page.locator('[data-fixture="m"]'), { open: set(true), close: set(false), what: 'the modal date-time picker' });
  });

  test('DTM-1: a modal picker opens as a modal dialog over the scrim, centred at least the margin from the edges, in its color, elevation and corners; everything else inert, the page held, focus kept inside', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="block-size: 3000px"></div><button id="elsewhere">Elsewhere</button>'));
    await open(page, 'm');
    const s = surface(page, 'm');
    expect(await s.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await css(s, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('modal-scrim-color')));
    expect(await page.evaluate(() => document.elementFromPoint(2, 2)?.localName)).toBe('tanrei-date-time-picker');
    expect(await css(s, 'background-color')).toBe(await resolveColor(page, T('modal-container-color')));
    expect(await css(s, 'box-shadow')).toBe(await resolveShadow(page, T('modal-container-elevation')));
    expect(await px(s, 'border-top-left-radius')).toBeGreaterThan(0);
    const b = await bounds(s);
    const margin = await resolveToken(page, T('modal-container-margin'));
    expect(b.x).toBeGreaterThanOrEqual(margin - 0.5);
    expect(b.y).toBeGreaterThanOrEqual(margin - 0.5);
    expect(b.x + b.width / 2).toBeCloseTo(240, 0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    // Tab from the last element goes to the first.
    await action(page, 'm', 'confirm').focus();
    await tab(page);
    expect(await focused(page)).not.toBe('elsewhere');
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('tanrei-date-time-picker');
  });

  test('DTM-2: a docked picker is a popover the offset below its anchor, start edges aligned, flipped above when there is more room there, in its color, elevation and corners; no scrim, not modal', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await open(page, 'd');
    const s = surface(page, 'd');
    expect(await s.evaluate((el) => el.matches(':popover-open'))).toBe(true);
    expect(await s.evaluate((el) => el.matches(':modal'))).toBe(false);
    const [a, b] = [await bounds(opener(page, 'd')), await bounds(s)];
    expect(b.y - (a.y + a.height)).toBeCloseTo(await resolveToken(page, T('docked-offset')), 0);
    // Start edges aligned, shifted to stay the viewport margin inside the window.
    const vm = await resolveToken(page, T('docked-viewport-margin'));
    expect(b.x).toBeCloseTo(Math.min(Math.max(a.x, vm), 480 - vm - b.width), 0);
    expect(await css(s, 'background-color')).toBe(await resolveColor(page, T('docked-container-color')));
    expect(await css(s, 'box-shadow')).toBe(await resolveShadow(page, T('docked-container-elevation')));
    // Moved to the bottom of the window: it flips above the anchor.
    await page.keyboard.press('Escape');
    await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; bottom: 8px; left: 8px;'));
    await open(page, 'd');
    const [a2, b2] = [await bounds(opener(page, 'd')), await bounds(s)];
    expect(b2.y + b2.height).toBeLessThanOrEqual(a2.y + 0.5);
  });

  test('DTM-2: a docked picker whose height is not a whole number of pixels, flipped above its anchor, still stands the offset above it — it is placed by its size as laid out, not by one snapped to whole pixels', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; bottom: 8px; left: 8px;'));
    const s = surface(page, 'd');
    await s.evaluate((el) => ((el as HTMLElement).style.paddingBlockEnd = '0.4px'));
    await open(page, 'd');
    await expect(s).toHaveClass(/side-top/);
    const offset = await resolveToken(page, T('docked-offset'));
    const rect = (locator: Locator) => locator.evaluate((el) => ((r) => ({ top: r.top, bottom: r.bottom, height: r.height }))(el.getBoundingClientRect()));
    await expect.poll(async () => Math.abs((await rect(s)).bottom - ((await rect(opener(page, 'd'))).top - offset))).toBeLessThan(0.1);
    expect((await rect(s)).height % 1, 'the picker is not a whole number of pixels tall').not.toBeCloseTo(0, 1);
  });

  test('DTM-2: a docked picker flipped above its anchor that changes its own size while it is open — its body’s scroll height as it was, its anchor still — is placed again: it still stands the offset above its anchor', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; bottom: 8px; left: 8px;'));
    const s = surface(page, 'd');
    await open(page, 'd');
    await expect(s).toHaveClass(/side-top/);
    const offset = await resolveToken(page, T('docked-offset'));
    const rect = (locator: Locator) => locator.evaluate((el) => ((r) => ({ top: r.top, bottom: r.bottom, height: r.height }))(el.getBoundingClientRect()));
    const gap = async () => (await rect(opener(page, 'd'))).top - offset - (await rect(s)).bottom;
    await expect.poll(async () => Math.abs(await gap())).toBeLessThan(0.1);
    const anchor = await rect(opener(page, 'd'));
    const scrollHeight = () => host(page, 'd').evaluate((el) => el.shadowRoot!.querySelector<HTMLElement>('.body')!.scrollHeight);
    const before = { height: (await rect(s)).height, scroll: await scrollHeight() };
    // The surface grows by a padding of its own (a footer that grows would too): the body holds what it held.
    for (const grown of ['12px', '12.4px', '0px']) {
      await s.evaluate((el, value) => ((el as HTMLElement).style.paddingBlockEnd = value), grown);
      await expect.poll(async () => (await rect(s)).height, grown).toBeCloseTo(before.height + Number.parseFloat(grown), 1);
      expect(await scrollHeight(), `${grown}: the body's scroll height is as it was`).toBe(before.scroll);
      await expect.poll(async () => Math.abs(await gap()), `${grown}: the offset above the anchor`).toBeLessThan(0.1);
      expect(await rect(opener(page, 'd')), 'the anchor did not move').toEqual(anchor);
      await expect(s).toHaveClass(/side-top/);
    }
  });

  test('DTM-2: a docked picker stays inside the visible part of the window — above the on-screen keyboard, which shrinks the visual viewport and not the layout one — and takes its place again when the keyboard hides', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; top: 260px; left: 8px;'));
    await open(page, 'd');
    const s = surface(page, 'd');
    const before = await bounds(s);
    const vm = await resolveToken(page, T('docked-viewport-margin'));
    // The keyboard: the visual viewport loses its lower 360 pixels (the layout viewport keeps its size).
    const keyboard = (covers: number) =>
      page.evaluate((cover) => {
        const real = (window as any).__realViewport ?? ((window as any).__realViewport = window.visualViewport);
        const fake = { height: window.innerHeight - cover, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} };
        Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => (cover ? fake : real) });
        window.dispatchEvent(new Event('resize'));
      }, covers);
    expect(before.y + before.height, 'below the keyboard’s top edge before it shows').toBeGreaterThan(360);
    await keyboard(360);
    await expect.poll(async () => ((b) => b.y + b.height)(await bounds(s))).toBeLessThanOrEqual(360 - vm + 0.5);
    expect((await bounds(s)).y).toBeGreaterThanOrEqual(vm - 0.5);
    await keyboard(0);
    await expect.poll(() => bounds(s)).toEqual(before);
  });

  for (const dir of ['ltr', 'rtl'] as const) {
    test(`DTM-2, DTM-9, DTM-35, DTM-41: a docked picker that takes the horizontal layout in the room below its anchor, and so is wider than the room beyond the anchor's start edge, is drawn from the first frame of its opening as wide as it rests and where it rests, shifted inside the window margins (${dir})`, async ({ page }) => {
      // As wide as the room beyond the edge each placement wrote, the docked time picker in a window 480 px wide was
      // first drawn 388 px wide against the window's far edge, and crept a viewport margin wider each frame as the
      // next placement shifted it back by that margin, to 464 px a dozen frames later.
      await mount(page, [docked('d', { mode: 'time', value: '07:30', hourCycle: 'h12' })], { dir });
      // The anchor mid-window: below it the vertical layout overflows the room, so the picker takes the horizontal one
      // (DTM-9), wider than the room from the anchor's start edge to the window's far edge.
      await restyle(opener(page, 'd'), { position: 'fixed', top: '320px', 'inset-inline-start': '240px' });
      const s = surface(page, 'd');
      const probe = (el: Element) => {
        const style = getComputedStyle(el);
        return { width: Number.parseFloat(style.width), left: Number.parseFloat(style.left) };
      };
      const seen = await sampleFrames(s, () => host(page, 'd').evaluate((el: HTMLElement & { open: boolean }) => (el.open = true)), { probe, elements: false });
      const vm = await resolveToken(page, T('docked-viewport-margin'));
      const { width, left } = seen.rest.probe as { width: number; left: number };
      expect(await s.evaluate((el: HTMLElement) => el.dataset.layout), 'the horizontal layout, in the room below the anchor').toBe('horizontal');
      expect(width, 'at rest, as wide as the window less its margins').toBeCloseTo(480 - 2 * vm, 1);
      expect(left, 'at rest, the margin inside the window').toBeCloseTo(vm, 1);
      const off = seen.frames.filter((frame) => Math.abs(Number(frame.probe.width) - width) > 0.5 || Math.abs(Number(frame.probe.left) - left) > 0.5);
      expect(
        off.map((frame) => `frame ${frame.index}: ${frame.probe.width} wide at ${frame.probe.left}`),
        `every frame from the opening draws it ${width} px wide at ${left} px`,
      ).toEqual([]);
    });
  }

  test('DTM-51: an open docked picker whose anchor is no longer drawn — display none, taken out of the page, skipped by content-visibility — emits close once with the reason anchor-hidden and no change, and focus does not stay in it; a modal picker whose opener is hidden stays open', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' }), modal('m', { value: '2026-09-17' })]);
    // The anchor in a box of its own, which content-visibility can skip without skipping the picker.
    await page.evaluate(() => {
      const anchor = document.getElementById('a-d')!;
      const box = Object.assign(document.createElement('div'), { id: 'box-d' });
      anchor.before(box);
      box.append(anchor);
    });
    const ways = ['display', 'removed', 'content-visibility'] as const;
    const hide = (way: (typeof ways)[number], hidden: boolean) =>
      page.evaluate(
        ([w, h]) => {
          const box = document.getElementById('box-d')!;
          const anchor = (document.getElementById('a-d') ?? (window as any).__anchor) as HTMLElement;
          (window as any).__anchor = anchor;
          if (w === 'display') anchor.style.display = h ? 'none' : '';
          else if (w === 'content-visibility') box.style.contentVisibility = h ? 'hidden' : '';
          else if (h) anchor.remove();
          else box.append(anchor);
        },
        [way, hidden] as const,
      );
    for (const way of ways) {
      await page.evaluate(() => ((window as any).log.length = 0));
      await open(page, 'd');
      await hide(way, true);
      await expect.poll(() => log(page), { message: way }).toEqual(['close:anchor-hidden']);
      await expect.poll(() => isOpen(page, 'd'), { message: way }).toBe(false);
      await expect.poll(() => page.evaluate(() => !document.activeElement?.closest('tanrei-date-time-picker')), { message: `${way}: focus is not left in the closed picker` }).toBe(true);
      expect(await log(page), `${way}: once, and nothing chosen`).toEqual(['close:anchor-hidden']);
      await hide(way, false);
    }
    // A modal picker is placed against no anchor: its opener hidden, it stays open.
    await page.evaluate(() => ((window as any).log.length = 0));
    await open(page, 'm');
    await opener(page, 'm').evaluate((el) => ((el as HTMLElement).style.display = 'none'));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await isOpen(page, 'm')).toBe(true);
    expect(await log(page)).toEqual([]);
  });

  test('DTM-51: a docked picker held in the box of its anchor, which content-visibility hides while it is open, emits close once with the reason anchor-hidden, and is out of the top layer within its exit: nothing of it is drawn there', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    expect(await page.locator('[data-fixture="d"]').evaluate((stage) => !!stage.querySelector('#a-d') && !!stage.querySelector('tanrei-date-time-picker')), 'the anchor and the picker in one box').toBe(true);
    await open(page, 'd');
    await expectGoneWhileSkipped(surface(page, 'd'), page.locator('[data-fixture="d"]'), 'the picker');
    expect(await log(page)).toEqual(['close:anchor-hidden']);
  });

  test('DTM-51: an anchor taken out of the page in the task the docked picker was shown in — before any frame has looked at it — closes the picker once with the reason anchor-hidden', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    // Shown in its update and followed from then on; the anchor goes in the same task, so the picker's first look at it
    // is after it has gone (no longer found by its id).
    const shownFirst = await host(page, 'd').evaluate(async (p: any) => {
      p.open = true;
      await p.updateComplete;
      const shown = (p.renderRoot.querySelector('div.surface.docked') as HTMLElement).matches(':popover-open');
      document.getElementById(p.anchor)!.remove();
      return shown;
    });
    expect(shownFirst, 'shown before the anchor went').toBe(true);
    await expect.poll(() => log(page)).toEqual(['close:anchor-hidden']);
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await log(page), 'once, and nothing chosen').toEqual(['close:anchor-hidden']);
  });

  test('DTM-2: placed again as the page moves or the window resizes, a scrolled body keeps its offset and the focused day stays in view', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    // The anchor at the top of the page, so that the picker opens below it, taller than the room there.
    await page.addStyleTag({ content: `.stage:has(> tanrei-date-time-picker[presentation='docked']) { block-size: auto; }` });
    await page.setViewportSize({ width: 480, height: 280 });
    const inside = async (item: Locator, room: Locator) => {
      const [r, b] = [await bounds(item), await bounds(room)];
      return r.y >= b.y - 0.5 && r.y + r.height <= b.y + b.height + 0.5;
    };
    const offsetOf = (scroller: Locator) => scroller.evaluate((el) => el.scrollTop);
    const movePage = (by: number) =>
      page.evaluate((px) => {
        document.querySelector('main')!.style.paddingTop = `${px}px`;
      }, by);
    // The calendar, taller than the room below its anchor, scrolls in the body (DTM-36): down a week, the focused day is
    // scrolled into view; back up a week, the body stays scrolled with the focused day a row clear of its bottom edge.
    await open(page, 'd');
    await page.keyboard.press('ArrowDown');
    const body = host(page, 'd').locator('.body');
    await expect.poll(() => offsetOf(body)).toBeGreaterThan(0);
    await page.keyboard.press('ArrowUp');
    expect(await focused(page)).toBe('2026-09-17');
    await expect.poll(() => inside(day(page, 'd', '2026-09-17'), body)).toBe(true);
    const scrolled = await offsetOf(body);
    expect(scrolled).toBeGreaterThan(0);
    // The page moves under the anchor: the picker follows it, placed again. Measured uncapped, where the body does not
    // scroll, it would have the browser put the calendar back at its top.
    const s = surface(page, 'd');
    const top = (await bounds(s)).y;
    await movePage(3);
    await expect.poll(async () => (await bounds(s)).y).toBeCloseTo(top + 3, 1);
    expect(await offsetOf(body)).toBe(scrolled);
    expect(await inside(day(page, 'd', '2026-09-17'), body)).toBe(true);
    // The window shrinks: placed again with less room, the picker is capped to it, and the calendar stays where it was.
    const height = (await bounds(s)).height;
    await page.setViewportSize({ width: 480, height: 260 });
    await expect.poll(async () => (await bounds(s)).height).toBeCloseTo(height - 20, 1);
    expect(await offsetOf(body)).toBe(scrolled);
    expect(await inside(day(page, 'd', '2026-09-17'), body)).toBe(true);
    expect(await focused(page)).toBe('2026-09-17');
  });

  test('DTM-3: a picker drawn in place takes no focus when the page draws it open — modal or docked, a date, a time or both — and the page stays at its top', async ({ page }) => {
    // Drawn in place, the modal form's `<dialog>` is not shown with `show()`: its focusing steps would take focus for a
    // picker nobody has opened, and the browser would scroll to it.
    const drawn = (id: string, props: Fixture['props']) => f(id, { open: true, inline: true, ...props });
    const fixtures = [
      drawn('m-date', { mode: 'date', value: '2026-09-17' }),
      drawn('m-time', { mode: 'time', value: '07:30' }),
      drawn('m-dial', { mode: 'time', value: '07:30', entryMode: 'dial' }),
      drawn('m-both', { mode: 'date-time', range: true, start: '2026-09-10T09:00', end: '2026-09-16T17:00' }),
      drawn('d-date', { presentation: 'docked', mode: 'date', value: '2026-09-17' }),
      drawn('d-time', { presentation: 'docked', mode: 'time', value: '07:30' }),
    ];
    await mount(page, fixtures, { lead: '<p style="block-size: 3000px; margin: 0">A page</p>' });
    await page.waitForTimeout(400);
    for (const fixture of fixtures) await expect(surface(page, fixture.id)).toBeVisible();
    expect(await page.evaluate(() => [document.activeElement === document.body, Math.round(window.scrollY), document.documentElement.scrollHeight > window.innerHeight])).toEqual([true, 0, true]);
    // It is still a view a person works: Tab reaches it, and the first stop is in the first picker.
    await tab(page);
    expect(await page.evaluate(() => (document.activeElement?.closest('[data-fixture]') as HTMLElement | null)?.dataset.fixture)).toBe('m-date');
  });

  test('DTM-3: focus moves in as it opens: to the calendar’s active day (or its displayed year), the hour wheel, or the selector of unit', async ({ page }) => {
    await mount(page, [
      modal('d', { value: '2026-09-17' }),
      modal('y', { value: '2026-09-17', startView: 'year' }),
      modal('w', { mode: 'time', value: '07:30' }),
      modal('m', { mode: 'time', value: '07:30', entryMode: 'dial', unit: 'minute' }),
      docked('k', { value: '2026-09-17' }),
      // DTM-47: still the hour where the period stands before it (ja-JP), in either mode.
      modal('jw', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP' }),
      modal('jd', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP', entryMode: 'dial' }),
    ]);
    for (const [id, expected] of [['d', '2026-09-17'], ['y', 'year:2026'], ['w', 'wheel:hour'], ['m', 'selector:minute'], ['k', '2026-09-17'], ['jw', 'wheel:hour'], ['jd', 'selector:hour']] as const) {
      await open(page, id);
      await expect.poll(() => focused(page), id).toBe(expected);
      await page.keyboard.press('Escape');
      await expect.poll(() => isOpen(page, id)).toBe(false);
    }
  });

  /**
   * DTM-3, DTM-20, DTM-28, CAL-19: opens each picker of `kinds` twice — from the keyboard (Tab to its button, Enter) and
   * by a press on its button — and says, for each, whether the focus it moved in shows its ring as drawn: a wheel's
   * around its selection container, a day's or a year's around its container, a selector's around itself.
   */
  const openedRings = async (page: P, simulate: boolean) => {
    const kinds: [string, Fixture['props']][] = [
      ['date', { value: '2026-09-17' }],
      ['year', { value: '2026-09-17', startView: 'year' }],
      ['wheels', { mode: 'time', value: '07:30' }],
      ['dial', { mode: 'time', value: '07:30', entryMode: 'dial' }],
    ];
    const fixtures = kinds.flatMap(([kind, props]) => ['key', 'press'].flatMap((how) => [modal(`m-${kind}-${how}`, props), docked(`d-${kind}-${how}`, props)]));
    await mount(page, fixtures);
    if (simulate) await withoutFocusVisibleOption(page);
    const rings: Record<string, boolean> = {};
    for (const { id } of fixtures) {
      if (id.endsWith('-key')) {
        await tabTo(page, opener(page, id));
        await page.keyboard.press('Enter');
      } else await opener(page, id).click();
      await expect.poll(() => isOpen(page, id), id).toBe(true);
      await settle(page, id);
      rings[id] = await page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        const wheel = active?.closest('.wheel');
        if (wheel) return getComputedStyle(wheel.querySelector('.ring')!).outlineStyle !== 'none';
        const box = active?.querySelector(':scope > .lane > .box, :scope > .box');
        return getComputedStyle(box ?? active!).outlineStyle !== 'none';
      });
      await page.keyboard.press('Escape');
      await expect.poll(() => isOpen(page, id), id).toBe(false);
    }
    return rings;
  };
  const expectedRings = (except: (id: string) => boolean = () => false) =>
    Object.fromEntries(
      ['date', 'year', 'wheels', 'dial'].flatMap((kind) => ['key', 'press'].flatMap((how) => ['m', 'd'].map((form) => [`${form}-${kind}-${how}`, how === 'key' || except(`${form}-${kind}-${how}`)]))),
    );

  test('DTM-3, DTM-20, DTM-28: the focus that moves in as the picker opens shows its ring when it was opened from the keyboard and none when it was opened by a press — modal and docked, on the calendar’s day, its year, the hour wheel and the selector', async ({ page }) => {
    // The ring is read from the element that had focus as it opened, before a modal picker's dialog takes focus from it.
    expect(await openedRings(page, false)).toEqual(expectedRings());
  });

  test('DTM-3, DTM-20, DTM-28, CAL-19: in an engine without the focusVisible focus option (Chromium before 145, Safari before 18.4), the focus that moves in shows its ring when the picker was opened from the keyboard and none when it was opened by a press — a modal picker’s too, whose dialog WebKit gives its first focus with the ring after a press', async ({ page }) => {
    // The ring of the day, the year, the wheel and the selector is the picker's and the calendar's to show, from how the
    // picker was opened, whatever the engine draws for the dialog's own focus.
    expect(await openedRings(page, true)).toEqual(expectedRings());
  });

  test('DTM-4: closing returns focus to where it was when the picker opened', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' }), docked('d', { value: '2026-09-17' })]);
    for (const id of ['m', 'd']) {
      await open(page, id);
      await page.keyboard.press('Escape');
      await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe(id === 'm' ? 'open-m' : 'a-d');
    }
  });

  test('DTM-4, DTM-5: focus lost with a docked picker goes back to where it was when the picker opened — after a press outside that lands on nothing that takes focus, once the press is over, and after a press on the anchor that takes no focus (WebKit on macOS) or a close by the product with focus on the page; a press outside that lands on a field leaves focus there', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    await page.evaluate(() => {
      const blank = Object.assign(document.createElement('div'), { id: 'blank' });
      // Both in the window's top end corner, clear of the surface, which stands below its anchor.
      blank.style.cssText = 'position: fixed; inset-inline-end: 8px; inset-block-start: 8px; inline-size: 40px; block-size: 40px;';
      const field = Object.assign(document.createElement('input'), { id: 'else' });
      field.style.cssText = 'position: fixed; inset-inline-end: 56px; inset-block-start: 8px; inline-size: 60px;';
      field.setAttribute('aria-label', 'Elsewhere');
      document.body.append(blank, field);
    });
    const at = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.localName);
    // A press outside on nothing that takes focus: the picker closes as it goes down, and focus is back on the anchor
    // after it.
    await open(page, 'd');
    const blank = (await page.locator('#blank').boundingBox())!;
    const point = { x: blank.x + blank.width / 2, y: blank.y + blank.height / 2 };
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, point)).toBe('blank');
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect.poll(at).toBe('a-d');
    // A press on the anchor closes it (the product's toggle): focus is on the anchor whether the press gave it focus
    // (Chromium, Firefox) or took it to the page first (WebKit on macOS).
    await open(page, 'd');
    await opener(page, 'd').click();
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect.poll(at).toBe('a-d');
    // Closed by the product while focus has been lost to the page: back to the anchor.
    await open(page, 'd');
    await page.evaluate(() => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      (active as HTMLElement).blur();
    });
    expect(await at()).toBe('body');
    await page.locator('tanrei-date-time-picker').evaluate((el: any) => (el.open = false));
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await at()).toBe('a-d');
    // A press outside on a field: focus stays where the press put it.
    await open(page, 'd');
    await page.locator('#else').click();
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect.poll(at).toBe('else');
    expect(await log(page)).toEqual(['close:outside', 'close:outside']);
  });

  test('DTM-4, DTM-5: a press on the anchor of an open docked picker, where the anchor stands in a non-modal dialog, closes it once, by the product’s toggle, and focus goes back to the anchor — the focus WebKit gives the dialog for that press (it gives a pressed button none) is not focus leaving the picker', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    // The anchor in a non-modal dialog, which takes focus, drawn where the anchor was.
    await rewrite(opener(page, 'd'), (el) => {
      const dialog = document.createElement('dialog');
      dialog.id = 'holder';
      dialog.setAttribute('open', '');
      dialog.style.cssText = 'position: static; margin: 0; padding: 0; border: 0;';
      el.replaceWith(dialog);
      dialog.append(el);
    });
    const at = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.localName);
    // Opened from the anchor by a key, then by a press: each time a press on the anchor closes it, and only that.
    await open(page, 'd');
    for (let round = 0; round < 2; round++) {
      if (round > 0) {
        await opener(page, 'd').click();
        await expect.poll(() => isOpen(page, 'd')).toBe(true);
        await settle(page, 'd');
      }
      await opener(page, 'd').click();
      await expect.poll(() => isOpen(page, 'd')).toBe(false);
      await expect.poll(at).toBe('a-d');
      await settle(page, 'd');
      expect([await isOpen(page, 'd'), await log(page)]).toEqual([false, []]);
    }
  });

  test('DTM-5, DTM-6, DTM-7: a declined close is over with the act that asked for it — Escape, focus moved out, a completed choice and a press outside a docked picker, and Escape, the scrim, Cancel and OK of a modal one each ask again after the product declined the one before, by mouse and by touch; one act still asks once — a press outside that also moves focus, and Escape that the product answers by moving focus out', async ({ page, browser }) => {
    // A touch device, as Playwright emulates one in every engine: a tap is a press whose pointerType is touch.
    const touch = await browser.newContext({ hasTouch: true });
    const tapped = await touch.newPage();
    for (const [at, how] of [
      [page, 'click'],
      [tapped, 'tap'],
    ] as const) {
      await mount(at, [docked('d', { value: '2026-09-17' }), modal('m', { value: '2026-09-17' })]);
      await at.evaluate(() => {
        const blank = Object.assign(document.createElement('div'), { id: 'blank' });
        // In the window's top end corner, clear of the surface, which stands below its anchor.
        blank.style.cssText = 'position: fixed; inset-inline-end: 8px; inset-block-start: 8px; inline-size: 40px; block-size: 40px;';
        const field = Object.assign(document.createElement('input'), { id: 'field' });
        field.style.cssText = 'position: fixed; inset-inline-end: 56px; inset-block-start: 8px; inline-size: 60px;';
        field.setAttribute('aria-label', 'Field');
        const other = Object.assign(document.createElement('button'), { id: 'other', type: 'button', textContent: 'Other' });
        other.style.cssText = 'position: fixed; inset-inline-end: 8px; inset-block-start: 56px;';
        document.body.append(blank, field, other);
        // The product logs every request and declines it, before `wire`'s own listener, which would close the picker; it
        // runs `answer` once where the test gives one.
        for (const p of document.querySelectorAll('tanrei-date-time-picker'))
          p.addEventListener(
            'close',
            (e) => {
              (window as any).log.push(`close:${(e as CustomEvent).detail.reason}`);
              e.stopImmediatePropagation();
              const answer = (window as any).answer as (() => void) | undefined;
              (window as any).answer = undefined;
              answer?.();
            },
            { capture: true },
          );
      });
      await askForFrame(at);
      const clear = () => at.evaluate(() => ((window as any).log.length = 0));
      const focus = (target: Locator) => target.evaluate((el) => (el as HTMLElement).focus());
      await open(at, 'd');
      expect(await focused(at)).toBe('2026-09-17');
      if (how === 'click') {
        // Escape, twice: each asks.
        await at.keyboard.press('Escape');
        expect(await log(at)).toEqual(['close:escape']);
        await at.keyboard.press('Escape');
        expect(await log(at)).toEqual(['close:escape', 'close:escape']);
        // Focus the product moves out of the picker, twice, in tasks of its own: each asks.
        await clear();
        await focus(at.locator('#other'));
        expect(await log(at)).toEqual(['close:focus-out']);
        await focus(day(at, 'd', '2026-09-17'));
        await focus(at.locator('#other'));
        expect(await log(at)).toEqual(['close:focus-out', 'close:focus-out']);
        // A completed choice, twice: each commits and asks.
        await clear();
        await day(at, 'd', '2026-09-19').click();
        await day(at, 'd', '2026-09-20').click();
        expect(await log(at)).toEqual([
          'change:{"value":"2026-09-19","start":"","end":""}:2026-09-19||',
          'close:select',
          'change:{"value":"2026-09-20","start":"","end":""}:2026-09-20||',
          'close:select',
        ]);
        // One act asks once: a product that answers Escape by moving focus out is not asked again by that move.
        await clear();
        await focus(day(at, 'd', '2026-09-20'));
        await at.evaluate(() => ((window as any).answer = () => document.getElementById('other')!.focus()));
        await at.keyboard.press('Escape');
        expect(await focused(at)).toBe('other');
        expect(await log(at)).toEqual(['close:escape']);
        expect(await isOpen(at, 'd')).toBe(true);
      }
      // A press outside on nothing that takes focus, twice: each asks.
      await clear();
      await focus(day(at, 'd', how === 'click' ? '2026-09-20' : '2026-09-17'));
      const blank = (await at.locator('#blank').boundingBox())!;
      const point = { x: blank.x + blank.width / 2, y: blank.y + blank.height / 2 };
      expect(await at.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, point)).toBe('blank');
      const press = () => (how === 'tap' ? at.touchscreen.tap(point.x, point.y) : at.mouse.click(point.x, point.y));
      await press();
      await expect.poll(() => log(at), how).toEqual(['close:outside']);
      await settle(at, 'd');
      await press();
      await expect.poll(() => log(at), how).toEqual(['close:outside', 'close:outside']);
      await settle(at, 'd');
      expect(await isOpen(at, 'd'), how).toBe(true);
      // A press on a field outside, which that press focuses (a touch after it is lifted, in the task of its click): one
      // act, one request; then focus the product moves out of the picker right after, once the press is over, asks
      // again. The page's timers are held, so that none has run in between: the press is over without one.
      await clear();
      await focus(day(at, 'd', how === 'click' ? '2026-09-20' : '2026-09-17'));
      await holdClock(at);
      await at.locator('#field')[how]();
      await expect.poll(() => focused(at), how).toBe('field');
      expect(await log(at), how).toEqual(['close:outside']);
      await focus(day(at, 'd', how === 'click' ? '2026-09-20' : '2026-09-17'));
      await focus(at.locator('#other'));
      expect(await log(at), how).toEqual(['close:outside', 'close:focus-out']);
      await releaseClock(at);
      expect(await isOpen(at, 'd'), how).toBe(true);
      if (how === 'tap') continue;
      // A modal picker: Escape, the scrim, Cancel and OK, each twice — each asks.
      await at.evaluate(() => {
        const d = document.querySelector<HTMLElement & { open: boolean }>('[data-fixture="d"] tanrei-date-time-picker')!;
        d.open = false;
      });
      await expect.poll(() => isOpen(at, 'd')).toBe(false);
      await open(at, 'm');
      await clear();
      await at.keyboard.press('Escape');
      await at.keyboard.press('Escape');
      expect(await log(at)).toEqual(['close:escape', 'close:escape']);
      await clear();
      await at.mouse.click(2, 2);
      await at.mouse.click(2, 2);
      await expect.poll(() => log(at)).toEqual(['close:outside', 'close:outside']);
      await clear();
      await action(at, 'm', 'cancel').click();
      await action(at, 'm', 'cancel').click();
      expect(await log(at)).toEqual(['close:cancel', 'close:cancel']);
      await clear();
      await action(at, 'm', 'confirm').click();
      await action(at, 'm', 'confirm').click();
      expect(await log(at)).toEqual(['close:confirm', 'close:confirm']);
      expect(await isOpen(at, 'm')).toBe(true);
    }
    await touch.close();
  });

  test('DTM-4, DTM-3: two modal pickers opened in the same update stack in the order they open; focus goes into the upper one, returns on its closing to the day the picker under it moves focus to as it opens, and on that picker’s closing to the element that had it before either opened', async ({ page }) => {
    /** Where focus is: the day's date, else the element's id or tag, and the id of the overlay it is inside. */
    const where = () =>
      page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        let inside: string | null = null;
        for (let at: Node | null = active; at && !inside; at = at instanceof ShadowRoot ? at.host : at.parentNode) {
          if (at instanceof Element && at.matches('tanrei-date-time-picker')) inside = at.id;
        }
        return `${active?.getAttribute('data-date') || active?.id || active?.localName} in ${inside}`;
      });
    const setOpenOf = (id: string, open: boolean) =>
      page.locator(`#${id}`).evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<boolean> }, o) => {
        el.open = o;
        await el.updateComplete;
      }, open);
    // A modal picker opens in the write that follows the reads of the turn, in the order of the updates, and moves focus
    // in once its calendar has drawn (DTM-3): a second picker opens after the first, above it. (A picker opened with a
    // dialog or a modal layer, in either order: the test of stacked modal surfaces, below.)
    await mount(page, [modal('m', { value: '2026-09-17' }), modal('n', { value: '2026-09-20' })]);
    await host(page, 'm').evaluate((el) => (el.id = 'lower'));
    await host(page, 'n').evaluate((el) => (el.id = 'upper'));
    await opener(page, 'm').focus();
    await page.evaluate(async () => {
      const [first, second] = ['lower', 'upper'].map((id) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> });
      first!.open = true;
      second!.open = true;
      await Promise.all([first!.updateComplete, second!.updateComplete]);
    });
    await expect.poll(where).toBe('2026-09-20 in upper');
    // Above the picker: a point that only the scrims cover hits the upper one's.
    expect(await page.evaluate(() => document.elementFromPoint(4, 4)?.id)).toBe('upper');
    await setOpenOf('upper', false);
    expect(await where()).toBe('2026-09-17 in lower');
    await setOpenOf('lower', false);
    expect(await where()).toBe('open-m in null');
  });

  test('DTM-35, DTM-3, DTM-4, DLG-15, MDL-8: a modal picker and a dialog, or a modal layer, opened in one task stack in the order their open was set, either way — the later above, focus in it, given back on its closing to where the earlier gives it as it opens, and on the earlier’s closing to the element that had it before either opened', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    await host(page, 'm').evaluate((el) => (el.id = 'picker'));
    await addStackedSurfaces(page);
    const ids = ['picker', STACKED_DIALOG, STACKED_LAYER];
    const where = (id: string) => (id === 'picker' ? / in picker$/ : `${id}-marked in ${id}`);
    for (const other of [STACKED_DIALOG, STACKED_LAYER]) {
      for (const order of [['picker', other], [other, 'picker']] as [string, string][]) {
        await expectStackedInOrder(page, ids, { name: order.join(', then '), order, backInFirst: where(order[0]) });
      }
    }
  });

  test('DTM-5: Escape, the scrim, Cancel and OK close a modal picker with their reason; Tab, a press outside, focus leaving and a completed choice close a docked one; nothing is committed but by confirm and select', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' }), docked('d', { value: '2026-09-17' })]);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="elsewhere">Elsewhere</button>'));
    await open(page, 'm');
    await page.keyboard.press('Escape');
    await open(page, 'm');
    await page.mouse.click(2, 2);
    await open(page, 'm');
    await action(page, 'm', 'cancel').click();
    await open(page, 'm');
    await day(page, 'm', '2026-09-18').click();
    await action(page, 'm', 'confirm').click();
    expect(await log(page)).toEqual(['close:escape', 'close:outside', 'close:cancel', 'change:{"value":"2026-09-18","start":"","end":""}:2026-09-18||', 'close:confirm']);
    await page.evaluate(() => ((window as any).log.length = 0));
    await open(page, 'd');
    await tab(page);
    await expect.poll(() => log(page)).toEqual(['close:tab']);
    await open(page, 'd');
    await page.locator('#elsewhere').click();
    await expect.poll(() => log(page)).toEqual(['close:tab', 'close:outside']);
    await open(page, 'd');
    await page.locator('#elsewhere').focus();
    await expect.poll(() => log(page)).toEqual(['close:tab', 'close:outside', 'close:focus-out']);
    await open(page, 'd');
    await day(page, 'd', '2026-09-19').click();
    await expect.poll(() => log(page)).toEqual(['close:tab', 'close:outside', 'close:focus-out', 'change:{"value":"2026-09-19","start":"","end":""}:2026-09-19||', 'close:select']);
  });

  test('DTM-6: a modal picker holds a pending choice from its value — one the product sets while open does not change it — and commits it only by OK, change before close; OK is disabled while incomplete', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' }), modal('e'), modal('r', { range: true, start: '2026-09-10' })]);
    await open(page, 'm');
    await day(page, 'm', '2026-09-20').click();
    await host(page, 'm').evaluate((el: any) => (el.value = '2026-09-01'));
    await expect(host(page, 'm').locator('.value')).toHaveText('Sun, Sep 20');
    await expect(day(page, 'm', '2026-09-20')).toHaveClass(/selected/);
    expect(await log(page)).toEqual([]);
    await action(page, 'm', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"2026-09-20","start":"","end":""}:2026-09-20||', 'close:confirm']);
    // Unchanged: OK closes without change.
    await open(page, 'm');
    await action(page, 'm', 'confirm').click();
    expect((await log(page)).slice(2)).toEqual(['close:confirm']);
    // Incomplete: no date, or no end.
    await open(page, 'e');
    expect(await action(page, 'e', 'confirm').evaluate((el: any) => el.disabled)).toBe(true);
    await page.keyboard.press('Escape');
    await open(page, 'r');
    expect(await action(page, 'r', 'confirm').evaluate((el: any) => el.disabled)).toBe(true);
    await day(page, 'r', '2026-09-12').click();
    await expect.poll(() => action(page, 'r', 'confirm').evaluate((el: any) => el.disabled)).toBe(false);
  });

  test('DTM-7: a docked picker for a date only commits a completed choice by choosing — change, then close with select — a range’s start emits nothing, and it draws no actions', async ({ page }) => {
    await mount(page, [docked('r', { range: true }), inline('i', { value: '2026-09-17' })]);
    expect(await host(page, 'i').locator('.actions').count()).toBe(0);
    await open(page, 'r');
    await day(page, 'r', '2026-09-10').click();
    expect(await log(page)).toEqual([]);
    expect(await isOpen(page, 'r')).toBe(true);
    await day(page, 'r', '2026-09-14').click();
    expect(await log(page)).toEqual(['change:{"value":"","start":"2026-09-10","end":"2026-09-14"}:|2026-09-10|2026-09-14', 'close:select']);
  });

  test('DTM-8: values in the mode’s form; an empty time starts at the device’s time; a minute off the step is rounded down and committed so', async ({ page }) => {
    await mount(page, [modal('t', { mode: 'time', value: '07:32', minuteStep: 15 }), modal('e', { mode: 'time' }), modal('dt', { mode: 'date-time', value: '2026-09-17T19:30' })]);
    await open(page, 't');
    expect(await now(wheel(page, 't', 'minute'))).toBe(30);
    await action(page, 't', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"07:30","start":"","end":""}:07:30||', 'close:confirm']);
    const before = await page.evaluate(() => new Date().getHours() * 60 + new Date().getMinutes());
    await open(page, 'e');
    // en-US counts 1 to 12, and the hour after midnight and after noon is its 12: the hour is compared within its half of
    // the day (a minute may pass between the two readings), and the period wheel says which half.
    const minutes = ((await now(wheel(page, 'e', 'hour'))) % 12) * 60 + (await now(wheel(page, 'e', 'minute')));
    expect([before % 720, (before + 1) % 720]).toContain(minutes);
    expect([Math.floor(before / 720), Math.floor(((before + 1) % 1440) / 720)]).toContain(await now(period(page, 'e')));
    await page.keyboard.press('Escape');
    await open(page, 'dt');
    await day(page, 'dt', '2026-09-18').click();
    await action(page, 'dt', 'confirm').click();
    expect((await log(page)).slice(-2)).toEqual(['change:{"value":"2026-09-18T19:30","start":"","end":""}:2026-09-18T19:30||', 'close:confirm']);
  });
});

test.describe('layout and header', () => {
  test('DTM-9: the body is inset by the padding; vertical stacks the calendar above the time, horizontal sets them side by side container.gap apart; auto picks horizontal only in a window too short for vertical and wide enough; mode time’s horizontal layout keeps the range display across both columns, the time display beside the dial, each centred on the other — and draws the wheels mode as the vertical layout does', async ({ page }) => {
    await mount(page, [opened('v', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'vertical' }), opened('h', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'horizontal' })], { window: { width: 800, height: 900 } });
    const body = host(page, 'v').locator('.body');
    expect(await px(body, 'padding-left')).toBe(await resolveToken(page, T('container-padding-inline')));
    expect(await px(body, 'padding-top')).toBe(await resolveToken(page, T('container-padding-block')));
    const [cv, tv] = [await bounds(host(page, 'v').locator('tanrei-calendar')), await bounds(host(page, 'v').locator('.time'))];
    expect(tv.y).toBeGreaterThanOrEqual(cv.y + cv.height - 0.5);
    await mount(page, [opened('h', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'horizontal' })], { window: { width: 800, height: 640 } });
    const [ch, th] = [await bounds(host(page, 'h').locator('tanrei-calendar')), await bounds(host(page, 'h').locator('.time'))];
    expect(th.x - (ch.x + ch.width)).toBeCloseTo(await resolveToken(page, T('container-gap')), 0);
    // auto: a short, wide window is horizontal; a tall one vertical.
    await mount(page, [opened('a', { mode: 'date-time', value: '2026-09-17T19:30' })], { window: { width: 800, height: 520 } });
    await expect.poll(() => surface(page, 'a').getAttribute('data-layout')).toBe('horizontal');
    await page.setViewportSize({ width: 800, height: 1200 });
    await expect.poll(() => surface(page, 'a').getAttribute('data-layout')).toBe('vertical');
    // Mode time, horizontal: the time display in a start column, the dial in an end column, each centred on the other.
    await mount(page, [opened('t', { mode: 'time', value: '07:30', entryMode: 'dial', layout: 'horizontal' })], { window: { width: 800, height: 640 } });
    const [d, dial] = [await bounds(shownRow(page, 't', 'display')), await bounds(host(page, 't').locator('.dial'))];
    expect(dial.x - (d.x + d.width)).toBeCloseTo(await resolveToken(page, T('container-gap')), 0);
    expect(d.y + d.height / 2).toBeCloseTo(dial.y + dial.height / 2, 0);
    // With a range: the range display above both, across the whole section.
    await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12', entryMode: 'dial', layout: 'horizontal' })], { window: { width: 800, height: 640 } });
    await settle(page, 'r');
    const [range, section, shown, face] = [await bounds(host(page, 'r').locator('.range-display')), await bounds(host(page, 'r').locator('.time')), await bounds(shownRow(page, 'r', 'display')), await bounds(host(page, 'r').locator('.dial'))];
    expect(range.x).toBeCloseTo(section.x, 0);
    expect(range.width).toBeCloseTo(section.width, 0);
    expect(range.x).toBeCloseTo(shown.x, 0);
    expect(range.x + range.width).toBeCloseTo(face.x + face.width, 0);
    expect(range.y + range.height).toBeLessThanOrEqual(Math.min(shown.y, face.y) + 0.5);
    // The wheels mode has one row below the range display: it is drawn as the vertical layout is, in one column.
    await tabOf(page, 'r', 'entry-wheels').click();
    await settle(page, 'r');
    const [wheelsRange, wheels, wheelsSection] = [await bounds(host(page, 'r').locator('.range-display')), await bounds(shownRow(page, 'r', 'wheels')), await bounds(host(page, 'r').locator('.time'))];
    expect(wheels.y).toBeGreaterThanOrEqual(wheelsRange.y + wheelsRange.height - 0.5);
    expect(wheels.x + wheels.width / 2).toBeCloseTo(wheelsSection.x + wheelsSection.width / 2, 0);
    expect(wheelsRange.width).toBeCloseTo(wheelsSection.width, 0);
  });

  test('DTM-10: the title row — label or the words for the mode at the start, the entry-mode tabs at the end — the pending value below it in a modal picker with a date, a date not chosen yet as dateLabel for either end of a range (never a word for start or end), the divider below; in the header’s tokens', async ({ page }) => {
    await mount(page, [
      opened('d', { value: '2026-09-17' }),
      opened('r', { range: true, start: '2026-09-10' }),
      opened('n', { range: true }),
      opened('dt', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'horizontal' }),
      opened('y', { value: '2027-01-15' }),
      opened('yt', { mode: 'date-time', value: '2027-01-15T07:05', layout: 'horizontal' }),
    ], { window: { width: 800, height: 900 } });
    await expect(host(page, 'd').locator('.title')).toHaveText('Select date');
    await expect(host(page, 'r').locator('.title')).toHaveText('Select dates');
    await expect(host(page, 'dt').locator('.title')).toHaveText('Select date and time');
    await expect(headerValue(page, 'd')).toHaveText('Thu, Sep 17');
    await expect(headerValue(page, 'r')).toHaveText('Sep 10 – Date');
    await expect(host(page, 'r').locator('.placeholder')).toHaveText('Date');
    expect(await css(host(page, 'r').locator('.placeholder'), 'color')).toBe(await resolveColor(page, T('header-placeholder-color')));
    // Either end: no word for start or end is drawn, whatever startLabel and endLabel are.
    await expect(headerValue(page, 'n')).toHaveText('Date – Date');
    await host(page, 'n').evaluate((el: any) => ((el.dateLabel = 'Pick'), (el.startLabel = 'From'), (el.endLabel = 'Until')));
    await expect(headerValue(page, 'n')).toHaveText('Pick – Pick');
    await expect(headerValue(page, 'dt')).toHaveText('Thu, Sep 17, 7:30 PM');
    await expect(headerValue(page, 'y')).toHaveText('Fri, Jan 15, 2027');
    // The date and the time are joined as the locale joins the two — never by a word one engine adds and another does
    // not ("Sep 17 at 7:30 PM", "17 sept. à 19:30"): a space in Japanese and in French, the comma again with the year.
    await host(page, 'dt').evaluate((el: any) => ((el.locale = 'ja-JP'), (el.hourCycle = 'h23')));
    await expect(headerValue(page, 'dt')).toHaveText('9月17日(木) 19:30');
    await host(page, 'dt').evaluate((el: any) => (el.locale = 'fr-FR'));
    await expect(headerValue(page, 'dt')).toHaveText(/^jeu\.? 17 sept\.? 19:30$/);
    await host(page, 'dt').evaluate((el: any) => ((el.locale = 'en-US'), (el.hourCycle = 'h12')));
    await expect(headerValue(page, 'dt')).toHaveText('Thu, Sep 17, 7:30 PM');
    await expect(headerValue(page, 'yt')).toHaveText('Fri, Jan 15, 2027, 7:05 AM');
    const title = host(page, 'dt').locator('.title');
    expect(await css(title, 'color')).toBe(await resolveColor(page, T('header-label-color')));
    expect(await px(headerValue(page, 'd'), 'font-size')).toBe(await resolveToken(page, T('header-value-typescale-font-size')));
    const [t, tabs] = [await bounds(title), await bounds(tabsRow(page, 'dt', 'entry'))];
    expect(Math.abs(t.y + t.height / 2 - (tabs.y + tabs.height / 2))).toBeLessThan(tabs.height / 2);
    const header = await bounds(host(page, 'dt').locator('.header'));
    expect(tabs.x + tabs.width).toBeCloseTo(header.x + header.width - (await resolveToken(page, T('header-padding-inline-end'))), 0);
    expect(await px(host(page, 'd').locator('.divider'), 'height')).toBe(await resolveToken(page, T('divider-width')));
    expect(await css(host(page, 'd').locator('.divider'), 'background-color')).toBe(await resolveColor(page, T('divider-color')));
    // A label names it.
    await host(page, 'd').evaluate((el: any) => (el.label = 'Due date'));
    await expect(host(page, 'd').locator('.title')).toHaveText('Due date');
  });

  test('DTM-11: the calendar gets the pending dates and the words, no label; a choice changes the pending dates; in a date-time range a chosen start selects the start’s range field and a chosen end the end’s', async ({ page }) => {
    await mount(page, [opened('r', { mode: 'date-time', range: true, layout: 'horizontal', start: '2026-09-10T09:00', end: '2026-09-16T17:00', startLabel: 'From', min: '2026-09-02', showAdjacentDays: true, firstDayOfWeek: 'monday' })], { window: { width: 800, height: 640 } });
    const cal = host(page, 'r').locator('tanrei-calendar');
    expect(await cal.evaluate((el: any) => [el.mode, el.start, el.end, el.min, el.startLabel, el.showAdjacentDays, el.firstDayOfWeek, el.label])).toEqual(['range', '2026-09-10', '2026-09-16', '2026-09-02', 'From', true, 'monday', '']);
    await field(page, 'r', 'end').click();
    await expect(field(page, 'r', 'end')).toHaveAttribute('aria-pressed', 'true');
    await day(page, 'r', '2026-09-20').click();
    await expect(field(page, 'r', 'start')).toHaveAttribute('aria-pressed', 'true');
    await expect(field(page, 'r', 'end')).toHaveAttribute('aria-pressed', 'false');
    await day(page, 'r', '2026-09-22').click();
    await expect(field(page, 'r', 'end')).toHaveAttribute('aria-pressed', 'true');
    await expect(wheel(page, 'r', 'hour')).toHaveAttribute('aria-valuetext', '5 PM');
    await expect(headerValue(page, 'r')).toHaveText('Sep 20, 9:00 AM – Sep 22, 5:00 PM');
  });

  test('DTM-12: the time section’s rows top to bottom, container.gap apart — the range display across its whole width, then the time display and the dial (or the wheels), centred; the time display is the row next to the dial; no row of tabs in the section — the entry-mode tabs are the picker’s only tabs, secondary — and the period is a part of the time, not a row; the section is never narrower than the dial and as wide in one entry mode as in the other', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12', entryMode: 'dial' })]);
    await settle(page, 't');
    const order = ['.range-display', '.time > .display', '.dial'];
    const boxes = [];
    for (const s of order) boxes.push(await bounds(host(page, 't').locator(s)));
    const gap = await resolveToken(page, T('container-gap'));
    // Each row the gap below the one before: nothing stands between the range display, the time display and the dial.
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].y - (boxes[i - 1].y + boxes[i - 1].height), `${order[i - 1]} to ${order[i]}`).toBeCloseTo(gap, 0);
    const time = await bounds(host(page, 't').locator('.time'));
    for (const [i, b] of boxes.entries()) expect(b.x + b.width / 2, `${order[i]} is centred`).toBeCloseTo(time.x + time.width / 2, 0);
    // The range display spans the section; the section's rows are these three and nothing else that is drawn.
    expect(boxes[0].x).toBeCloseTo(time.x, 0);
    expect(boxes[0].width).toBeCloseTo(time.width, 0);
    expect(time.height).toBeCloseTo(boxes[2].y + boxes[2].height - boxes[0].y, 0);
    // No row of tabs in the section, and no tab panel but the entry mode's: the entry-mode tabs are the only tabs.
    await expect(host(page, 't').locator('.time tanrei-tabs, .time tanrei-tab, .period-tabs, #period-panel')).toHaveCount(0);
    await expect(host(page, 't').locator('tanrei-tabs')).toHaveCount(1);
    await expect(tabsRow(page, 't')).toHaveAttribute('variant', 'secondary');
    await expect(host(page, 't').locator('[role="tabpanel"]')).toHaveCount(1);
    // The period is in the time display's row, not a row of its own.
    const [period12, display] = [await bounds(periodBox(page, 't')), boxes[1]];
    expect(period12.y).toBeGreaterThanOrEqual(display.y - 0.5);
    expect(period12.y + period12.height).toBeLessThanOrEqual(display.y + display.height + 0.5);
    // Never narrower than the dial, and as wide in the wheels mode as in the dial mode — the wider of what the two
    // need (the time display, here) — so the picker's width does not change with the entry mode.
    expect(time.width).toBeGreaterThanOrEqual((await resolveToken(page, T('dial-container-size'))) - 0.5);
    expect(time.width).toBeCloseTo(display.width, 0);
    const picker = (await bounds(surface(page, 't'))).width;
    await tabOf(page, 't', 'entry-wheels').click();
    await settle(page, 't');
    const [range, wheels, section] = [await bounds(host(page, 't').locator('.range-display')), await bounds(shownRow(page, 't', 'wheels')), await bounds(host(page, 't').locator('.time'))];
    expect(section.width).toBeCloseTo(time.width, 0);
    expect((await bounds(surface(page, 't'))).width).toBeCloseTo(picker, 0);
    expect(wheels.y - (range.y + range.height)).toBeCloseTo(gap, 0);
    expect(wheels.x + wheels.width / 2).toBeCloseTo(section.x + section.width / 2, 0);
    expect(range.x).toBeCloseTo(section.x, 0);
    expect(range.width).toBeCloseTo(section.width, 0);
    expect(section.height).toBeCloseTo(wheels.y + wheels.height - range.y, 0);
    // The 24-hour clock, where the dial is the widest row: the section is the dial's width, in both modes.
    await mount(page, [opened('h', { mode: 'time', value: '19:30', hourCycle: 'h23' })]);
    await settle(page, 'h');
    const dialSize = await resolveToken(page, T('dial-container-size'));
    expect((await bounds(host(page, 'h').locator('.time'))).width).toBeCloseTo(dialSize, 0);
    await tabOf(page, 'h', 'entry-dial').click();
    await settle(page, 'h');
    expect((await bounds(host(page, 'h').locator('.time'))).width).toBeCloseTo(dialSize, 0);
    // Mode time, horizontal: the dial mode's two columns, and the wheels mode as wide.
    await mount(page, [opened('w', { mode: 'time', value: '07:30', hourCycle: 'h12', layout: 'horizontal' })], { window: { width: 800, height: 640 } });
    await settle(page, 'w');
    const one = await bounds(host(page, 'w').locator('.time'));
    await tabOf(page, 'w', 'entry-dial').click();
    await settle(page, 'w');
    const two = await bounds(host(page, 'w').locator('.time'));
    expect(one.width).toBeCloseTo(two.width, 0);
    // A system that offers one mode measures no other: the section is what its own rows need (cupertino: the wheels, in the dial's width).
    await mount(page, [inline('c', { mode: 'time', value: '07:30', hourCycle: 'h12' })], { system: 'cupertino' });
    await expect(host(page, 'c').locator('.other-mode')).toHaveCount(0);
    expect((await bounds(host(page, 'c').locator('.time'))).width).toBeCloseTo(await resolveToken(page, T('dial-container-size')), 0);
  });
});

test.describe('the time', () => {
  test('DTM-13: while both entry modes are offered the entry-mode tabs are two icon-only tabs that hug — the keyboard glyph named wheelsLabel first, the schedule glyph named dialLabel second, no word drawn — and choose wheels or dial, keeping the pending time and ending a typed entry first; a system that offers one draws no tabs and shows it whatever entryMode says', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30' })]);
    await expect(tabsRow(page, 't', 'entry').locator('tanrei-tab')).toHaveCount(2);
    // Each tab's glyph and its accessible name (DTM-13's verify).
    for (const [id, glyph, name] of [['entry-wheels', 'keyboard', 'Wheels'], ['entry-dial', 'schedule', 'Dial']] as const) {
      const t = tabOf(page, 't', id);
      await expect(t).toHaveAttribute('icon', glyph);
      await expect(t).toHaveAttribute('label-hidden', '');
      await expect(t).toHaveAttribute('role', 'tab');
      await expect(t).toHaveAttribute('aria-label', name);
      // The glyph is drawn, and no word.
      await expect(t.locator('.icon').first()).toHaveText(glyph);
      await expect(t.locator('.label')).toHaveCount(0);
      expect(await t.evaluate((el) => (el.shadowRoot!.querySelector('.tab') as HTMLElement).innerText.trim())).not.toContain(name);
    }
    await host(page, 't').evaluate((el: any) => ((el.wheelsLabel = 'Type'), (el.dialLabel = 'Clock')));
    await expect(tabOf(page, 't', 'entry-wheels')).toHaveAttribute('aria-label', 'Type');
    await expect(tabOf(page, 't', 'entry-dial')).toHaveAttribute('aria-label', 'Clock');
    expect((await bounds(tabOf(page, 't', 'entry-wheels'))).x).toBeLessThan((await bounds(tabOf(page, 't', 'entry-dial'))).x);
    await expect(tabsRow(page, 't', 'entry')).not.toHaveAttribute('full-width', '');
    await expect(tabsRow(page, 't', 'entry')).toHaveAttribute('label', 'Time input');
    await expect(tabOf(page, 't', 'entry-wheels')).toHaveAttribute('aria-selected', 'true');
    await wheel(page, 't', 'hour').focus();
    await page.keyboard.press('ArrowUp');
    // A typed entry in progress ends first, keeping what it read: 1 on the hour, and the dial opens on 1.
    await page.keyboard.press('1');
    await tabOf(page, 't', 'entry-dial').click();
    await expect(host(page, 't').locator('.dial')).toHaveCount(1);
    await expect(selector(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '1');
    // A fixture system that offers the wheels alone (1), and the dial alone (2).
    await override(page, { [T('time-entry-modes')]: 'wheels' });
    await expect(tabsRow(page, 't', 'entry')).toHaveCount(0);
    await expect(wheel(page, 't', 'hour')).toHaveCount(1);
    await override(page, { [T('time-entry-modes')]: 'dial' });
    await expect(host(page, 't').locator('.dial')).toHaveCount(1);
    await expect(tabsRow(page, 't', 'entry')).toHaveCount(0);
  });

  test('DTM-14: with the 12-hour clock the period is a part of the time, never tabs — the period selector in the row of the hour and the minute, period.gap after the minute (before the hour where the locale writes it first), at least period.container.width wide and as tall as the selectors, on the selector’s shape, its name in period.label.typescale; drawn from the unselected selector’s tokens in every state, never selected; a press, Enter or Space changes the period and keeps the hour’s number, the unit the dial shows, the selected selector and focus; no period with the 24-hour clock', async ({ page }) => {
    await mount(page, [modal('t', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })], { system: 'acme', systemCss: await acmeSystemCss() });
    await open(page, 't');
    await page.mouse.move(0, 0);
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const p = period(page, 't');
    // Not tabs, not a switch: one cell in the time display's row, after the minute, period.gap from it.
    await expect(host(page, 't').locator('.period-tabs, tanrei-tab#period-am, [role="switch"]')).toHaveCount(0);
    await expect(p).toHaveCount(1);
    await expect(periodName(page, 't')).toHaveText('AM');
    const [m, box, h] = [await bounds(selector(page, 't', 'minute')), await bounds(p), await bounds(selector(page, 't', 'hour'))];
    expect(box.x - (m.x + m.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    expect(box.width).toBeCloseTo(Math.max(await resolveToken(page, T('period-container-width')), await resolveToken(page, '--tanrei-sys-target-pointer')), 0);
    expect(box.y).toBeCloseTo(h.y, 0);
    expect(box.height).toBeCloseTo(h.height, 0);
    expect(await px(p, 'border-top-left-radius')).toBe(await resolveToken(page, T('selector-container-shape')));
    expect(await px(p, 'font-size')).toBe(await resolveToken(page, T('period-label-typescale-font-size')));
    expect(await css(p, 'font-weight')).toBe(String(await token(page, T('period-label-typescale-font-weight'))));
    const name = await bounds(p.locator('.name:not([data-off])'));
    expect(name.x + name.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
    expect(name.y + name.height / 2).toBeCloseTo(box.y + box.height / 2, 0);
    // The unselected selector's tokens at rest — never the selected ones, though it has the focus or is pressed.
    const look = async (locator: Locator) => [await css(locator, 'background-color'), await css(locator, 'color'), await css(locator, 'box-shadow')];
    const tokens = async (condition: string, state = '') => [
      await resolveColor(page, T(`${condition}${state}-selector-container-color`)),
      await resolveColor(page, T(`${condition}${state}-selector-label-color`)),
      `${await resolveColor(page, T(`${condition}${state}-selector-outline-color`))} 0px 0px 0px ${await resolveToken(page, T(`${condition}${state}-selector-outline-width`))}px inset`,
    ];
    expect(await look(p)).toEqual(await tokens('unselected'));
    expect(await tokens('unselected')).not.toEqual(await tokens('selected'));
    await expect(p).not.toHaveClass(/selected/);
    // Hovered, focused by the keyboard and pressed: each that state's tokens of the unselected condition (DTM-27).
    await p.hover();
    await expect.poll(() => css(p, 'background-color')).toBe(await resolveColor(page, T('unselected-hovered-selector-container-color')));
    await page.mouse.move(0, 0);
    await selector(page, 't', 'minute').focus();
    await tab(page);
    expect(await focused(page)).toBe('selector:period');
    await expect.poll(() => css(p, 'background-color')).toBe(await resolveColor(page, T('unselected-focused-selector-container-color')));
    // Taking focus changed neither the unit the dial shows nor which selector is selected (the minute's, focused before).
    await expect(selector(page, 't', 'minute')).toHaveClass(/selected/);
    await expect(host(page, 't').locator('.face .numbers.minutes')).not.toHaveClass(/faded/);
    await selector(page, 't', 'hour').focus();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(() => look(p)).toEqual(await tokens('unselected', '-pressed'));
    await expect(p).toHaveAttribute('data-pressed', /./);
    await expect(p).not.toHaveClass(/selected/);
    await page.mouse.up();
    // That press changed it: 07:30 is 19:30, the name PM shown at once, the hour selector still selected, the dial still on the hours.
    await expect(periodName(page, 't')).toHaveText('PM');
    await expect(selector(page, 't', 'hour')).toHaveAttribute('aria-valuetext', '7 PM');
    await expect(selector(page, 't', 'hour')).toHaveText('7');
    await expect(selector(page, 't', 'hour')).toHaveClass(/selected/);
    await expect(selector(page, 't', 'minute')).not.toHaveClass(/selected/);
    await expect(host(page, 't').locator('.face .numbers.hours')).not.toHaveClass(/faded/);
    // Its width is the wider name's, whichever it shows: nothing moved.
    expect((await bounds(p)).width).toBeCloseTo(box.width, 1);
    // Enter and Space change it too, and focus stays on it.
    await p.focus();
    await page.keyboard.press('Enter');
    await expect(periodName(page, 't')).toHaveText('AM');
    await page.keyboard.press('Space');
    await expect(periodName(page, 't')).toHaveText('PM');
    expect(await focused(page)).toBe('selector:period');
    await expect(selector(page, 't', 'hour')).toHaveClass(/selected/);
    // Nothing is committed by itself (DTM-6): OK commits 19:30.
    expect(await log(page)).toEqual([]);
    await action(page, 't', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"19:30","start":"","end":""}:19:30||', 'close:confirm']);
    // Where the locale writes the period first (ja-JP): before the hour, the same gap away, in the locale's names.
    await mount(page, [opened('ja', { mode: 'time', value: '19:30', hourCycle: 'h12', locale: 'ja-JP', entryMode: 'dial' })]);
    await settle(page, 'ja');
    await expect(periodName(page, 'ja')).toHaveText('午後');
    const [jp, jh] = [await bounds(period(page, 'ja')), await bounds(selector(page, 'ja', 'hour'))];
    expect(jh.x - (jp.x + jp.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    await period(page, 'ja').click();
    await expect(periodName(page, 'ja')).toHaveText('午前');
    await expect(selector(page, 'ja', 'hour')).toHaveAttribute('aria-valuetext', '午前 7');
    // A longer name is not cut: the selector grows.
    await mount(page, [opened('es', { mode: 'time', value: '19:30', hourCycle: 'h12', locale: 'es-ES', entryMode: 'dial' })]);
    await override(page, { [T('period-container-width')]: '10px', ...typeRole(T('period-label-typescale'), '500 28px/1.2 sans-serif') });
    const [cell, word] = [await bounds(period(page, 'es')), await bounds(period(page, 'es').locator('.name:not([data-off])'))];
    expect(cell.width).toBeGreaterThanOrEqual(word.width - 0.5);
    expect(word.x).toBeGreaterThanOrEqual(cell.x - 0.5);
    // The 24-hour clock draws no period, in either mode.
    await mount(page, [opened('b', { mode: 'time', value: '19:30', hourCycle: 'h23', entryMode: 'dial' })]);
    await expect(periodBox(page, 'b')).toHaveCount(0);
    await tabOf(page, 'b', 'entry-wheels').click();
    await expect(periodBox(page, 'b')).toHaveCount(0);
  });

  test('DTM-15: a range with a time draws the range display — the start’s range field, an en dash, the end’s, range-field.gap apart, equally wide, in a group named rangeLabel — each field at least its height, padded, its time in its role, on the selector’s shape and its condition’s selector tokens (acme values them apart); no word for start or end; the start’s selected when it opens, and the time section sets the selected end; the display is the first row and as wide as the time section in every mode and layout', async ({ page }) => {
    await mount(page, [modal('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })], { system: 'acme', systemCss: await acmeSystemCss() });
    await open(page, 'r');
    await page.mouse.move(0, 0);
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const display = host(page, 'r').locator('.range-display');
    await expect(display).toHaveAttribute('role', 'group');
    await expect(display).toHaveAttribute('aria-label', 'Range');
    await expect(host(page, 'r').locator('.range-tabs, tanrei-tab#range-start')).toHaveCount(0);
    const [start, end, dash] = [field(page, 'r', 'start'), field(page, 'r', 'end'), host(page, 'r').locator('.range-separator')];
    // The times as the locale writes them, and nothing else: no word says start or end.
    await expect(start).toHaveText('9:00 AM');
    await expect(end).toHaveText('5:30 PM');
    await expect(dash).toHaveText('–');
    await expect(dash).toHaveAttribute('aria-hidden', 'true');
    expect(await display.evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim())).toBe('9:00 AM – 5:30 PM');
    // In reading order, the gap apart, equally wide: the dash at the middle of the row.
    const [s, d, e, row] = [await bounds(start), await bounds(dash), await bounds(end), await bounds(display)];
    const gap = await resolveToken(page, T('range-field-gap'));
    expect(d.x - (s.x + s.width)).toBeCloseTo(gap, 0);
    expect(e.x - (d.x + d.width)).toBeCloseTo(gap, 0);
    expect(s.width).toBeCloseTo(e.width, 0);
    expect(d.x + d.width / 2).toBeCloseTo(row.x + row.width / 2, 0);
    // Each field: at least its height, padded at each end, its time centred in its role, on the selector's shape.
    expect(s.height).toBeCloseTo(Math.max(await resolveToken(page, T('range-field-container-height')), await resolveToken(page, '--tanrei-sys-target-pointer')), 0);
    expect(await px(start, 'padding-left')).toBe(await resolveToken(page, T('range-field-container-padding-inline')));
    expect(await px(start, 'padding-right')).toBe(await resolveToken(page, T('range-field-container-padding-inline')));
    expect(await px(start.locator('.value'), 'font-size')).toBe(await resolveToken(page, T('range-field-label-typescale-font-size')));
    expect(await px(dash, 'font-size')).toBe(await resolveToken(page, T('range-field-label-typescale-font-size')));
    expect(await css(dash, 'color')).toBe(await resolveColor(page, T('separator-color')));
    expect(await px(start, 'border-top-left-radius')).toBe(await resolveToken(page, T('selector-container-shape')));
    const text = await bounds(start.locator('.value'));
    expect(text.x + text.width / 2).toBeCloseTo(s.x + s.width / 2, 0);
    // The start's is selected when the picker opens: each field in its condition's selector tokens.
    const look = async (locator: Locator) => [await css(locator, 'background-color'), await css(locator, 'color'), await css(locator, 'box-shadow')];
    const tokens = async (condition: string) => [
      await resolveColor(page, T(`${condition}-selector-container-color`)),
      await resolveColor(page, T(`${condition}-selector-label-color`)),
      `${await resolveColor(page, T(`${condition}-selector-outline-color`))} 0px 0px 0px ${await resolveToken(page, T(`${condition}-selector-outline-width`))}px inset`,
    ];
    await expect(start).toHaveClass(/selected/);
    await expect(end).not.toHaveClass(/selected/);
    expect(await look(start)).toEqual(await tokens('selected'));
    expect(await look(end)).toEqual(await tokens('unselected'));
    expect(await tokens('selected')).not.toEqual(await tokens('unselected'));
    await expect(wheel(page, 'r', 'hour')).toHaveAttribute('aria-valuetext', '9 AM');
    // The end's selected (which is not a prop): the two conditions change places, and the time section sets the end.
    await end.click();
    await page.mouse.move(0, 0);
    await expect.poll(() => look(end)).toEqual(await tokens('selected'));
    expect(await look(start)).toEqual(await tokens('unselected'));
    await expect(wheel(page, 'r', 'hour')).toHaveAttribute('aria-valuetext', '5 PM');
    await expect(period(page, 'r')).toHaveAttribute('aria-valuetext', 'PM');
    await wheel(page, 'r', 'minute').focus();
    await page.keyboard.press('ArrowUp');
    await expect(end).toHaveText('5:31 PM');
    await expect(start).toHaveText('9:00 AM');
    await action(page, 'r', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"","start":"09:00","end":"17:31"}:|09:00|17:31', 'close:confirm']);
    // The first row of the time section and as wide as it — the two fields equally wide — in mode time (vertical and
    // horizontal, wheels and dial) and in mode date-time.
    const range = (props: Fixture['props']) => ({ range: true, hourCycle: 'h12', ...props });
    const times = { mode: 'time', start: '09:00', end: '17:30' };
    const dates = { mode: 'date-time', start: '2026-09-10T09:00', end: '2026-09-16T17:00' };
    const cases: [string, Fixture['props'], { width: number; height: number }][] = [
      ['time, wheels', range(times), { width: 480, height: 720 }],
      ['time, dial', range({ ...times, entryMode: 'dial' }), { width: 480, height: 720 }],
      ['time, horizontal, wheels', range({ ...times, layout: 'horizontal' }), { width: 800, height: 640 }],
      ['time, horizontal, dial', range({ ...times, layout: 'horizontal', entryMode: 'dial' }), { width: 800, height: 640 }],
      ['date-time, vertical, wheels', range({ ...dates, layout: 'vertical' }), { width: 480, height: 1100 }],
      ['date-time, vertical, dial', range({ ...dates, layout: 'vertical', entryMode: 'dial' }), { width: 480, height: 1100 }],
      ['date-time, horizontal, wheels', range({ ...dates, layout: 'horizontal' }), { width: 800, height: 640 }],
      ['date-time, horizontal, dial', range({ ...dates, layout: 'horizontal', entryMode: 'dial' }), { width: 800, height: 640 }],
    ];
    for (const [name, props, window] of cases) {
      await mount(page, [opened('w', props)], { window });
      await settle(page, 'w');
      const [whole, section, first, second, line] = [await bounds(host(page, 'w').locator('.range-display')), await bounds(host(page, 'w').locator('.time')), await bounds(field(page, 'w', 'start')), await bounds(field(page, 'w', 'end')), await bounds(host(page, 'w').locator('.range-separator'))];
      expect(whole.x, `${name}: as wide as the section`).toBeCloseTo(section.x, 0);
      expect(whole.width, `${name}: as wide as the section`).toBeCloseTo(section.width, 0);
      expect(whole.y, `${name}: the first row`).toBeCloseTo(section.y, 0);
      expect(first.width, `${name}: equally wide`).toBeCloseTo(second.width, 0);
      expect(first.width + second.width + line.width + 2 * gap, `${name}: the fields fill it`).toBeCloseTo(whole.width, 0);
      expect(line.x + line.width / 2, `${name}: the dash at the middle`).toBeCloseTo(section.x + section.width / 2, 0);
    }
    // A range of dates alone has no time section, so no range display; nor has a single time.
    await mount(page, [opened('d', { range: true, start: '2026-09-10', end: '2026-09-16' }), opened('t', { mode: 'time', value: '07:30' })]);
    await expect(host(page, 'd').locator('.range-display')).toHaveCount(0);
    await expect(host(page, 't').locator('.range-display')).toHaveCount(0);
  });

  test('DTM-16: h12 runs 1–12 with a period, h23 00–23 without one, locale takes the locale’s clock; values are 24-hour', async ({ page }) => {
    await mount(page, [
      opened('a', { mode: 'time', value: '19:30', hourCycle: 'h12' }),
      opened('b', { mode: 'time', value: '19:30', hourCycle: 'h23' }),
      opened('us', { mode: 'time', value: '19:30' }),
      opened('gb', { mode: 'time', value: '19:30', locale: 'en-GB' }),
    ]);
    expect([await wheel(page, 'a', 'hour').getAttribute('aria-valuemin'), await wheel(page, 'a', 'hour').getAttribute('aria-valuemax'), await now(wheel(page, 'a', 'hour'))]).toEqual(['1', '12', 7]);
    expect([await wheel(page, 'b', 'hour').getAttribute('aria-valuemin'), await wheel(page, 'b', 'hour').getAttribute('aria-valuemax'), await now(wheel(page, 'b', 'hour'))]).toEqual(['0', '23', 19]);
    await expect(periodBox(page, 'a')).toHaveCount(1);
    await expect(periodBox(page, 'b')).toHaveCount(0);
    await expect(periodBox(page, 'us')).toHaveCount(1);
    await expect(periodBox(page, 'gb')).toHaveCount(0);
    await expect(wheel(page, 'b', 'hour')).toHaveAttribute('aria-valuetext', '19');
  });

  test('DTM-17: only the multiples of minuteStep are offered; another step behaves as 1 and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [inline('s', { mode: 'time', value: '07:45', minuteStep: 15 }), inline('x', { mode: 'time', value: '07:45', minuteStep: 7 })]);
    await expect(wheel(page, 's', 'minute')).toHaveAttribute('aria-valuemax', '45');
    await wheel(page, 's', 'minute').focus();
    await page.keyboard.press('ArrowUp');
    await expect(wheel(page, 's', 'minute')).toHaveAttribute('aria-valuenow', '0');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(wheel(page, 's', 'minute')).toHaveAttribute('aria-valuenow', '30');
    await expect(wheel(page, 'x', 'minute')).toHaveAttribute('aria-valuemax', '59');
    expect(seen.some((w) => w.includes('DTM-17') && w.includes('minuteStep "7"'))).toBe(true);
  });

  test('DTM-18: the wheels — hour, separator, minute, left to right, wheel.gap apart, each wheel.width × wheel.height of rows row.height tall — each on its own selection container behind its middle row, in its color and shape, the separator between the two; one band behind both where the span is joined (cupertino); values on a container in selected-label.color', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    const [h, s, m] = [await bounds(wheelBox(page, 't', 'hour')), await bounds(host(page, 't').locator('.time > .wheels .separator')), await bounds(wheelBox(page, 't', 'minute'))];
    expect(h.x).toBeLessThan(s.x);
    expect(s.x).toBeLessThan(m.x);
    expect(s.x - (h.x + h.width)).toBeCloseTo(await resolveToken(page, T('wheel-gap')), 0);
    expect(h.width).toBeCloseTo(await resolveToken(page, T('wheel-width')), 0);
    expect(h.height).toBeCloseTo(await resolveToken(page, T('wheel-height')), 0);
    const row = host(page, 't').locator('.wheel[data-unit="hour"] .row.on');
    await expect(row).toHaveText('7');
    const rowHeight = Math.max(await resolveToken(page, T('wheel-row-height')), await resolveToken(page, '--tanrei-sys-target-pointer'));
    expect((await bounds(row)).height).toBeCloseTo(rowHeight, 0);
    expect(await css(row, 'color')).toBe(await resolveColor(page, T('wheel-selected-label-color')));
    const other = host(page, 't').locator('.wheel[data-unit="hour"] .row:not(.on)').first();
    expect(await css(other, 'color')).toBe(await resolveColor(page, T('wheel-label-color')));
    // The default system is each: a selection container for each wheel, as wide as the wheel and one row tall, behind
    // its middle row — and nothing behind the separator between the two.
    await expect(shownRow(page, 't', 'wheels')).toHaveAttribute('data-span', 'each');
    const transparent = 'rgba(0, 0, 0, 0)';
    for (const unit of ['hour', 'minute'] as const) {
      const ground = wheelBox(page, 't', unit).locator('.ground');
      const [g, w] = [await bounds(ground), await bounds(wheelBox(page, 't', unit))];
      expect(await css(ground, 'background-color'), unit).toBe(await resolveColor(page, T('wheel-selection-container-color')));
      expect(await px(ground, 'border-top-left-radius'), unit).toBe(await resolveToken(page, T('wheel-selection-container-shape')));
      expect([g.x, g.width, g.height].map(Math.round), unit).toEqual([w.x, w.width, rowHeight].map(Math.round));
      expect(g.y + g.height / 2, unit).toBeCloseTo(w.y + w.height / 2, 0);
      await expect(ground).toHaveAttribute('aria-hidden', 'true');
    }
    const band = host(page, 't').locator('.time > .wheels > .band');
    expect(await css(band, 'background-color')).toBe(transparent);
    await expect(host(page, 't').locator('.wheel[data-unit="minute"] .row.on')).toHaveText('30');
    expect(await css(host(page, 't').locator('.time > .wheels .separator'), 'color')).toBe(await resolveColor(page, T('separator-color')));
    expect(await px(host(page, 't').locator('.time > .wheels .separator'), 'font-size')).toBe(await resolveToken(page, T('wheel-label-typescale-font-size')));
    // The rows run on past the ends: below 12 comes 1 again.
    await expect(host(page, 't').locator('.wheel[data-unit="hour"] .row')).toContainText(['3', '4', '5', '6', '7', '8', '9', '10', '11']);
    // A fixture system that joins them (1): one container behind the middle row of both wheels and the separator.
    // With the 12-hour clock the period wheel stands beside them (DTM-46), on its own selection container.
    const p = await bounds(periodBox(page, 't'));
    expect(p.x).toBeGreaterThan(m.x + m.width - 0.5);
    expect(await css(periodBox(page, 't').locator('.ground'), 'background-color')).toBe(await resolveColor(page, T('wheel-selection-container-color')));
    await override(page, { [T('wheel-selection-span')]: 'joined' });
    await expect(shownRow(page, 't', 'wheels')).toHaveAttribute('data-span', 'joined');
    expect(await css(band, 'background-color')).toBe(await resolveColor(page, T('wheel-selection-container-color')));
    // The band runs behind all three: from the hour wheel to the period wheel.
    const b = await bounds(band);
    expect(b.x).toBeCloseTo(h.x, 0);
    expect(b.x + b.width).toBeCloseTo(p.x + p.width, 0);
    await expect.poll(() => css(periodBox(page, 't').locator('.ground'), 'background-color')).toBe(transparent);
    expect(b.height).toBeCloseTo(rowHeight, 0);
    expect(b.y + b.height / 2).toBeCloseTo(h.y + h.height / 2, 0);
    for (const unit of ['hour', 'minute'] as const) await expect.poll(() => css(wheelBox(page, 't', unit).locator('.ground'), 'background-color')).toBe(transparent);
    // cupertino sets it.
    await mount(page, [inline('c', { mode: 'time', value: '07:30', hourCycle: 'h12' })], { system: 'cupertino' });
    await expect(shownRow(page, 'c', 'wheels')).toHaveAttribute('data-span', 'joined');
    expect(await css(host(page, 'c').locator('.wheels > .band'), 'background-color')).toBe(await resolveColor(page, T('wheel-selection-container-color')));
    // cupertino's band behind all three wheels (DTM-46), the period's names set as the other columns' are.
    const [cb, ch, cp] = [await bounds(host(page, 'c').locator('.wheels > .band')), await bounds(wheelBox(page, 'c', 'hour')), await bounds(periodBox(page, 'c'))];
    expect(cb.x).toBeCloseTo(ch.x, 0);
    expect(cb.x + cb.width).toBeCloseTo(cp.x + cp.width, 0);
    expect(await px(periodBox(page, 'c'), 'font-size')).toBe(await px(wheelBox(page, 'c', 'hour'), 'font-size'));
    // A 24-hour time has no period: the band is behind the two wheels.
    await mount(page, [inline('d', { mode: 'time', value: '19:30', hourCycle: 'h23' })], { system: 'cupertino' });
    const [db, dm] = [await bounds(host(page, 'd').locator('.wheels > .band')), await bounds(wheelBox(page, 'd', 'minute'))];
    expect(db.x + db.width).toBeCloseTo(dm.x + dm.width, 0);
  });

  test('DTM-19: a drag moves the rows with the pointer and settles the nearest row, taking its value once settled; a press on a row above or below the selection container settles it (one on the middle row begins a typed entry); a scroll moves them; the other wheel and the period stay; at once where reduced', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    const w = wheel(page, 't', 'hour');
    const b = await bounds(wheelBox(page, 't', 'hour'));
    const row = (await bounds(host(page, 't').locator('.wheel[data-unit="hour"] .row.on'))).height;
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - row, { steps: 5 });
    await page.waitForTimeout(150);
    await page.mouse.move(cx, cy - 2 * row, { steps: 5 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect.poll(() => now(w)).toBe(9);
    expect(await now(wheel(page, 't', 'minute'))).toBe(30);
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'AM');
    // A press on the row below the band.
    await page.mouse.click(cx, cy + row);
    await expect.poll(() => now(w)).toBe(10);
    // Wrapping: 12 to 1 keeps the period.
    await page.mouse.click(cx, cy + 2 * row);
    await page.mouse.click(cx, cy + row);
    await expect.poll(() => now(w)).toBe(1);
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'AM');
    // A scroll.
    await wheelBox(page, 't', 'hour').evaluate((el, r) => el.dispatchEvent(new WheelEvent('wheel', { deltaY: r * 2, bubbles: true, cancelable: true })), row);
    await expect.poll(() => now(w)).toBe(3);
    // The settle runs over the wheel motion; at once where reduced.
    expect(await css(host(page, 't').locator('.wheel[data-unit="hour"] .row').first(), 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-wheel-duration'), 'duration')) / 1000}s`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.mouse.click(cx, cy + row);
    expect(await now(w)).toBe(4);
    // A press on the middle row that ends without a drag moves nothing: it begins a typed entry (DTM-43).
    await page.mouse.click(cx, cy);
    expect(await now(w)).toBe(4);
    await expect(wheelBox(page, 't', 'hour')).toHaveClass(/typing/);
  });

  test('DTM-19: a fast drag released within 40 ms of its last move is a fling — the wheel carries on past the nearest row and takes the value it settles on once settled, over the wheel motion — and the same drag held still for more than 40 ms before its release settles the nearest row; the period wheel likewise', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    const w = wheel(page, 't', 'hour');
    const box = wheelBox(page, 't', 'hour');
    const row = (await bounds(box.locator('.row.on'))).height;
    const duration = await resolveToken(page, T('motion-wheel-duration'), 'duration');
    expect(duration).toBeGreaterThan(0);
    const b = await bounds(box);
    const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    // 30 px up in three moves 4 ms apart (2.5 px per ms), past the touch slop. The pointer's events are made in the page
    // on a held clock, so the stillness before the release is exact.
    const moves = strokes(from, { x: 0, y: -10 });
    const nearest = Math.round(30 / row);
    // Held still for longer than 40 ms: no velocity, so the nearest row settles.
    await flingThenHold(page, box, { from, moves, hold: STOPPED_AFTER + 1 });
    await expect.poll(() => now(w)).toBe(7 + nearest);
    // Released 40 ms after the last move: a fling. Its velocity over the drag carries the wheel on, slowing to rest
    // over the wheel motion (v · duration / 2), past the nearest row; the value is taken once the rows have settled.
    const velocity = 30 / (moves.length * 4 + STOPPED_AFTER);
    const carried = Math.round((30 + (velocity * duration) / 2) / row);
    expect(carried).toBeGreaterThan(nearest);
    await flingThenHold(page, box, { from, moves, hold: STOPPED_AFTER, keepClock: true });
    await page.clock.runFor(duration - 1);
    expect(await now(w)).toBe(7 + nearest);
    await page.clock.runFor(1);
    await expect.poll(() => now(w)).toBe(7 + nearest + carried);
    await releaseClock(page);
    expect(await now(wheel(page, 't', 'minute'))).toBe(30);
    // The period wheel: 12 px up is nearer the pending name (AM) than the next; only a fling carries it to PM.
    const p = periodBox(page, 't');
    const pb = await bounds(p);
    const at = { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 };
    const short = strokes(at, { x: 0, y: -4 });
    expect(Math.round(12 / row)).toBe(0);
    expect((12 + ((12 / (short.length * 4 + STOPPED_AFTER)) * duration) / 2) / row).toBeGreaterThan(0.5);
    await flingThenHold(page, p, { from: at, moves: short, hold: STOPPED_AFTER + 1 });
    await expect.poll(() => p.locator('.row.on').textContent()).toBe('AM');
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'AM');
    await flingThenHold(page, p, { from: at, moves: short, hold: STOPPED_AFTER });
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'PM');
  });

  test('DTM-20: each wheel is a spin button named hourLabel or minuteLabel, its value as drawn with the period; the keys move it, wrapping; the rows off the selection container are hidden; keyboard focus rings its selection container (its part of a joined one), pointer focus does not; a digit begins a typed entry; no hover or press state', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    const h = wheel(page, 't', 'hour');
    await expect(h).toHaveAttribute('role', 'spinbutton');
    await expect(h).toHaveAttribute('aria-label', 'Hour');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-label', 'Minute');
    await expect(h).toHaveAttribute('aria-valuetext', '7 AM');
    await expect(wheelBox(page, 't', 'hour').locator('.rows')).toHaveAttribute('aria-hidden', 'true');
    // One focusable control a wheel: the wheel itself and its rows take no focus.
    expect(await wheelBox(page, 't', 'hour').evaluate((el) => [...el.querySelectorAll('*')].filter((n) => (n as HTMLElement).tabIndex >= 0).length)).toBe(1);
    await h.focus();
    await press(page, ['ArrowUp']);
    await expect(h).toHaveAttribute('aria-valuenow', '8');
    await press(page, ['End']);
    await expect(h).toHaveAttribute('aria-valuenow', '12');
    await press(page, ['ArrowUp']);
    await expect(h).toHaveAttribute('aria-valuenow', '1');
    await press(page, ['Home', 'ArrowDown']);
    await expect(h).toHaveAttribute('aria-valuenow', '12');
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'AM');
    const m = wheel(page, 't', 'minute');
    const ring = wheelBox(page, 't', 'minute').locator('.ring');
    // Focus by the keyboard: the ring, around the wheel's selection container, never animated.
    await tab(page);
    expect(await focused(page)).toBe('wheel:minute');
    await press(page, ['PageUp']);
    await expect(m).toHaveAttribute('aria-valuenow', '35');
    await press(page, ['End', 'ArrowUp']);
    await expect(m).toHaveAttribute('aria-valuenow', '0');
    await expect.poll(() => css(ring, 'outline-style')).toBe('solid');
    expect(await css(ring, 'transition-property')).not.toContain('outline');
    const [r, g] = [await bounds(ring), await bounds(wheelBox(page, 't', 'minute').locator('.ground'))];
    expect([r.x, r.y, r.width, r.height].map(Math.round)).toEqual([g.x, g.y, g.width, g.height].map(Math.round));
    // Around its own part of a joined container too.
    await override(page, { [T('wheel-selection-span')]: 'joined' });
    expect(await css(ring, 'outline-style')).toBe('solid');
    expect((await bounds(ring)).width).toBeCloseTo((await bounds(wheelBox(page, 't', 'minute'))).width, 0);
    await override(page, { [T('wheel-selection-span')]: '' });
    // Focus by a press on the wheel: no ring — and no hover or press state.
    await m.evaluate((el) => (el as HTMLElement).blur());
    const box = await bounds(wheelBox(page, 't', 'minute'));
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + (await bounds(ring)).height);
    expect(await focused(page)).toBe('wheel:minute');
    expect(await css(ring, 'outline-style')).toBe('none');
    expect(await wheelBox(page, 't', 'minute').getAttribute('data-pressed')).toBeNull();
    const ground = wheelBox(page, 't', 'minute').locator('.ground');
    const resting = await resolveColor(page, T('wheel-selection-container-color'));
    await expect.poll(() => css(ground, 'background-color')).toBe(resting);
    await wheelBox(page, 't', 'minute').hover();
    await page.mouse.down();
    expect(await css(ground, 'background-color')).toBe(resting);
    await page.mouse.up();
    // A digit typed while the wheel has focus begins a typed entry (DTM-43).
    await h.focus();
    await page.keyboard.press('1');
    await expect(wheelBox(page, 't', 'hour')).toHaveClass(/typing/);
    await expect(h).toHaveValue('1');
  });

  test('DTM-46: the period wheel — beside the minute wheel period.gap away (before the hour where the locale writes the period first), at least period.container.width wide and as tall as the others, two rows of row.height, AM above PM, in period.label.typescale, not running on — draws the pending name on its selection container and the other off it; a drag, a scroll, a press on the other name’s row and a press on the middle row settle it, stopping at its ends, and keep the hour’s number; it takes no text and begins no entry; no hover or press state', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '19:30', hourCycle: 'h12' })]);
    const box = periodBox(page, 't');
    const p = period(page, 't');
    await settle(page, 't');
    const [m, b, h] = [await bounds(wheelBox(page, 't', 'minute')), await bounds(box), await bounds(wheelBox(page, 't', 'hour'))];
    const rowHeight = Math.max(await resolveToken(page, T('wheel-row-height')), await resolveToken(page, '--tanrei-sys-target-pointer'));
    expect(b.x - (m.x + m.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    expect(b.width).toBeCloseTo(Math.max(await resolveToken(page, T('period-container-width')), await resolveToken(page, '--tanrei-sys-target-pointer')), 0);
    expect(b.y).toBeCloseTo(h.y, 0);
    expect(b.height).toBeCloseTo(h.height, 0);
    expect(await px(box, 'font-size')).toBe(await resolveToken(page, T('period-label-typescale-font-size')));
    // Two rows and no more: the name before noon above the one after; the pending one (PM) on the middle row, on the
    // selection container, the other in the row above — and nothing below, since the wheel does not run on.
    const rows = box.locator('.row');
    await expect(rows).toHaveText(['AM', 'PM']);
    const [am, pm, ground] = [await bounds(rows.nth(0)), await bounds(rows.nth(1)), await bounds(box.locator('.ground'))];
    expect(am.height).toBeCloseTo(rowHeight, 0);
    expect(Math.round(pm.y)).toBe(Math.round(ground.y));
    expect(pm.y - am.y).toBeCloseTo(rowHeight, 0);
    expect([ground.x, ground.width, ground.height].map(Math.round)).toEqual([b.x, b.width, rowHeight].map(Math.round));
    expect(ground.y + ground.height / 2).toBeCloseTo(b.y + b.height / 2, 0);
    expect(await css(box.locator('.ground'), 'background-color')).toBe(await resolveColor(page, T('wheel-selection-container-color')));
    expect(await px(box.locator('.ground'), 'border-top-left-radius')).toBe(await resolveToken(page, T('wheel-selection-container-shape')));
    await expect(rows.nth(1)).toHaveClass(/on/);
    expect(await css(rows.nth(1), 'color')).toBe(await resolveColor(page, T('wheel-selected-label-color')));
    expect(await css(rows.nth(0), 'color')).toBe(await resolveColor(page, T('wheel-label-color')));
    const name = await bounds(rows.nth(1));
    expect(name.x + name.width / 2).toBeCloseTo(b.x + b.width / 2, 0);
    const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
    const hour = wheel(page, 't', 'hour');
    // A press on the row above the middle row (the other name's): it settles, 19:30 is 07:30 and the hour's number stays.
    await page.mouse.click(cx, cy - rowHeight);
    await expect(p).toHaveAttribute('aria-valuetext', 'AM');
    await expect(hour).toHaveAttribute('aria-valuetext', '7 AM');
    expect(await now(hour)).toBe(7);
    expect(await now(wheel(page, 't', 'minute'))).toBe(30);
    await expect(rows.nth(0)).toHaveClass(/on/);
    await expect.poll(async () => Math.round((await bounds(rows.nth(0))).y)).toBe(Math.round(ground.y));
    // A press on the empty row above its first name moves nothing.
    await page.mouse.click(cx, cy - rowHeight);
    await page.waitForTimeout(350);
    await expect(p).toHaveAttribute('aria-valuetext', 'AM');
    // A drag past its last name: the rows follow the pointer and stop there — PM on the middle row, however far it goes.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 0.5 * rowHeight, { steps: 3 });
    expect((await bounds(rows.nth(1))).y - ground.y).toBeCloseTo(0.5 * rowHeight, 0);
    await page.mouse.move(cx, cy - 4 * rowHeight, { steps: 4 });
    expect((await bounds(rows.nth(1))).y).toBeCloseTo(ground.y, 0);
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect(p).toHaveAttribute('aria-valuetext', 'PM');
    await expect(hour).toHaveAttribute('aria-valuetext', '7 PM');
    // A drag the other way, released a little way: it settles back on the nearer name.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 0.3 * rowHeight, { steps: 3 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(350);
    await expect(p).toHaveAttribute('aria-valuetext', 'PM');
    // A press on the middle row that ends without a drag settles the other name: the period begins no typed entry, and the
    // press begins none — no input, no input mode, nothing typing.
    await page.mouse.click(cx, cy);
    await expect(p).toHaveAttribute('aria-valuetext', 'AM');
    expect(await focused(page)).toBe('wheel:period');
    expect(await p.evaluate((el) => [el.localName, el.getAttribute('inputmode'), (el as HTMLElement).isContentEditable])).toEqual(['div', null, false]);
    await expect(host(page, 't').locator('.wheel.typing')).toHaveCount(0);
    await expect(box.locator('input')).toHaveCount(0);
    // A scroll moves the rows, to the last name at most; when it stops, the nearer name settles.
    await box.evaluate((el, r) => el.dispatchEvent(new WheelEvent('wheel', { deltaY: r * 3, bubbles: true, cancelable: true })), rowHeight);
    expect((await bounds(rows.nth(1))).y).toBeCloseTo(ground.y, 0);
    await expect(p).toHaveAttribute('aria-valuetext', 'PM');
    // No hover and no press state: the selection container keeps its color, and nothing is marked pressed.
    const resting = await resolveColor(page, T('wheel-selection-container-color'));
    await page.waitForTimeout(350);
    await box.hover();
    await page.mouse.down();
    expect(await css(box.locator('.ground'), 'background-color')).toBe(resting);
    expect(await box.getAttribute('data-pressed')).toBeNull();
    await page.mouse.move(cx, cy - 20);
    await page.mouse.up();
    await page.waitForTimeout(350);
    // Where the locale writes the period first (ja-JP): before the hour wheel, the same gap away, in its names.
    await mount(page, [opened('ja', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP' }), opened('b', { mode: 'time', value: '19:30', hourCycle: 'h23' })]);
    const [jp, jh] = [await bounds(periodBox(page, 'ja')), await bounds(wheelBox(page, 'ja', 'hour'))];
    expect(jh.x - (jp.x + jp.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    await expect(periodBox(page, 'ja').locator('.row')).toHaveText(['午前', '午後']);
    await expect(periodBox(page, 'b')).toHaveCount(0);
    // Reduced motion: it settles at once.
    await mount(page, [opened('ja', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP' })]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const j = await bounds(periodBox(page, 'ja'));
    await page.mouse.click(j.x + j.width / 2, j.y + j.height / 2 + rowHeight);
    expect(await period(page, 'ja').getAttribute('aria-valuetext')).toBe('午後');
  });

  test('DTM-47: the period is one spin button named periodLabel with two values, the one before noon first — Up and Down change it (Right and Left too on the period selector, not on the period wheel), Home is before noon and End after, Enter and Space change it, the first letter of a period’s name sets that period (A, P; under ja-JP, where both begin with 午, it changes it), any other letter and a digit are ignored; one Tab stop where it is drawn — after the minute’s, before the hour’s under ja-JP; keyboard focus rings the selector or the wheel’s selection container; a change keeps the hour’s number and the minute, leaves the handle, changes the hour’s exposed value, sets the selected end of a range and commits nothing', async ({ page }) => {
    await mount(page, [modal('w', { mode: 'time', value: '07:30', hourCycle: 'h12', periodLabel: 'Half of the day' }), modal('d', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    const spin = (locator: Locator) => locator.evaluate((el) => ['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => el.getAttribute(name)));
    // The period wheel.
    await open(page, 'w');
    expect(await focused(page)).toBe('wheel:hour');
    const p = period(page, 'w');
    expect(await spin(p)).toEqual(['spinbutton', 'Half of the day', '0', '1', '0', 'AM']);
    // One Tab stop, after the minute's; one focusable control in the wheel.
    await tab(page);
    expect(await focused(page)).toBe('wheel:minute');
    await tab(page);
    expect(await focused(page)).toBe('wheel:period');
    expect(await periodBox(page, 'w').evaluate((el) => [...el.querySelectorAll('*')].filter((n) => (n as HTMLElement).tabIndex >= 0).length)).toBe(1);
    // Keyboard focus rings the wheel's selection container; taking focus changed nothing.
    const ring = periodBox(page, 'w').locator('.ring');
    await expect.poll(() => css(ring, 'outline-style')).toBe('solid');
    expect(await css(ring, 'transition-property')).not.toContain('outline');
    const [r, g] = [await bounds(ring), await bounds(periodBox(page, 'w').locator('.ground'))];
    expect([r.x, r.y, r.width, r.height].map(Math.round)).toEqual([g.x, g.y, g.width, g.height].map(Math.round));
    await expect(p).toHaveAttribute('aria-valuetext', 'AM');
    const hour = wheel(page, 'w', 'hour');
    const reads = async () => [await p.getAttribute('aria-valuenow'), await p.getAttribute('aria-valuetext'), await hour.getAttribute('aria-valuetext'), await wheel(page, 'w', 'minute').getAttribute('aria-valuenow')];
    for (const [key, expected] of [
      ['ArrowDown', ['1', 'PM', '7 PM', '30']],
      ['ArrowDown', ['0', 'AM', '7 AM', '30']],
      ['ArrowUp', ['1', 'PM', '7 PM', '30']],
      ['Home', ['0', 'AM', '7 AM', '30']],
      ['Home', ['0', 'AM', '7 AM', '30']],
      ['End', ['1', 'PM', '7 PM', '30']],
      ['End', ['1', 'PM', '7 PM', '30']],
      ['Enter', ['0', 'AM', '7 AM', '30']],
      ['Space', ['1', 'PM', '7 PM', '30']],
      // Right and Left are not the period wheel's; a digit and a letter that begins neither name are ignored.
      ['ArrowRight', ['1', 'PM', '7 PM', '30']],
      ['ArrowLeft', ['1', 'PM', '7 PM', '30']],
      ['x', ['1', 'PM', '7 PM', '30']],
      ['1', ['1', 'PM', '7 PM', '30']],
      // The first letter of a period's name, in either case, sets that period.
      ['a', ['0', 'AM', '7 AM', '30']],
      ['a', ['0', 'AM', '7 AM', '30']],
      ['Shift+P', ['1', 'PM', '7 PM', '30']],
      ['p', ['1', 'PM', '7 PM', '30']],
    ] as const) {
      await page.keyboard.press(key);
      await expect.poll(reads, key).toEqual(expected);
    }
    await expect(host(page, 'w').locator('.wheel.typing')).toHaveCount(0);
    // The rows follow: PM is on the middle row.
    await expect(periodBox(page, 'w').locator('.row.on')).toHaveText('PM');
    // Nothing is committed by itself; OK commits 19:30.
    expect(await log(page)).toEqual([]);
    await action(page, 'w', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"19:30","start":"","end":""}:19:30||', 'close:confirm']);
    await expect.poll(() => isOpen(page, 'w')).toBe(false);
    // The period selector.
    await open(page, 'd');
    expect(await focused(page)).toBe('selector:hour');
    const s = period(page, 'd');
    expect(await spin(s)).toEqual(['spinbutton', 'Period', '0', '1', '0', 'AM']);
    await tab(page);
    expect(await focused(page)).toBe('selector:minute');
    await tab(page);
    expect(await focused(page)).toBe('selector:period');
    await expect.poll(() => css(s, 'outline-style')).toBe('solid');
    expect(await css(s, 'transition-property')).not.toContain('outline');
    // The handle stays where it is while the period changes (the dial shows the minutes: the selector focused before).
    const angle = () => host(page, 'd').locator('.dial').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--_angle'));
    const before = await angle();
    const dialHour = selector(page, 'd', 'hour');
    const dialReads = async () => [await s.getAttribute('aria-valuenow'), await s.getAttribute('aria-valuetext'), await dialHour.getAttribute('aria-valuetext'), await selector(page, 'd', 'minute').getAttribute('aria-valuenow')];
    for (const [key, expected] of [
      ['ArrowDown', ['1', 'PM', '7 PM', '30']],
      ['ArrowUp', ['0', 'AM', '7 AM', '30']],
      ['ArrowRight', ['1', 'PM', '7 PM', '30']],
      ['ArrowLeft', ['0', 'AM', '7 AM', '30']],
      ['End', ['1', 'PM', '7 PM', '30']],
      ['Home', ['0', 'AM', '7 AM', '30']],
      ['Enter', ['1', 'PM', '7 PM', '30']],
      ['Space', ['0', 'AM', '7 AM', '30']],
      ['q', ['0', 'AM', '7 AM', '30']],
      ['2', ['0', 'AM', '7 AM', '30']],
      ['p', ['1', 'PM', '7 PM', '30']],
      ['A', ['0', 'AM', '7 AM', '30']],
    ] as const) {
      await page.keyboard.press(key);
      await expect.poll(dialReads, key).toEqual(expected);
    }
    expect(await angle()).toBe(before);
    await expect(selector(page, 'd', 'minute')).toHaveClass(/selected/);
    expect(await focused(page)).toBe('selector:period');
    await page.keyboard.press('Escape');
    // Under ja-JP the period stands before the hour: its Tab stop is before the hour's, in both modes — and focus still opens on the hour.
    await mount(page, [modal('jw', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP' }), modal('jd', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ja-JP', entryMode: 'dial' })]);
    await open(page, 'jw');
    expect(await focused(page)).toBe('wheel:hour');
    await tab(page, { back: true });
    expect(await focused(page)).toBe('wheel:period');
    await tab(page);
    expect(await focused(page)).toBe('wheel:hour');
    // Both names begin with 午: typed, it changes the period.
    await tab(page, { back: true });
    const jp = period(page, 'jw');
    await expect(jp).toHaveAttribute('aria-valuetext', '午前');
    // (No key of the test browser's keyboard layout types 午: a keydown whose key is that character stands for it.)
    const typeKey = (key: string) => jp.evaluate((el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true })), key);
    await typeKey('午');
    await expect(jp).toHaveAttribute('aria-valuetext', '午後');
    await typeKey('午');
    await expect(jp).toHaveAttribute('aria-valuetext', '午前');
    await typeKey('後');
    await expect(jp, 'a character that begins neither name').toHaveAttribute('aria-valuetext', '午前');
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'jw')).toBe(false);
    await open(page, 'jd');
    expect(await focused(page)).toBe('selector:hour');
    await tab(page, { back: true });
    expect(await focused(page)).toBe('selector:period');
    await tab(page);
    expect(await focused(page)).toBe('selector:hour');
    // In a range the period sets the end whose range field is selected.
    await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    await field(page, 'r', 'end').click();
    await expect(period(page, 'r')).toHaveAttribute('aria-valuetext', 'PM');
    await period(page, 'r').focus();
    await page.keyboard.press('Home');
    await expect(field(page, 'r', 'end')).toHaveText(/5:30 AM/);
    await expect(field(page, 'r', 'start')).toHaveText('9:00 AM');
  });

  test('DTM-28, DTM-15: a range field focused by a press shows no ring, and a key that works it then — Space, Enter — makes its focus keyboard focus: the ring is around the field, in every engine, until focus leaves it; the other field, reached by Tab, shows it too', async ({ page }) => {
    await mount(page, [modal('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    await open(page, 'r');
    const [start, end] = [field(page, 'r', 'start'), field(page, 'r', 'end')];
    const ring = (locator: Locator) => css(locator, 'outline-style');
    // A press: focus where the engine gives a pressed button focus, and no ring in any.
    await end.click();
    await expect(end).toHaveClass(/selected/);
    expect(await ring(end), 'no ring after a press').toBe('none');
    // A key that works the field: its focus is keyboard focus from then on. (An engine that gives a pressed button no
    // focus is given it by the picker's own script here, as a product's script may.)
    await end.evaluate((el) => (el as HTMLElement).focus());
    expect(await ring(end), 'no ring after focus by a script that followed a press').toBe('none');
    await page.keyboard.press('Space');
    await expect(end).toHaveClass(/selected/);
    expect(await ring(end), 'the ring after a key').toBe('solid');
    // Focus leaves and comes back by a press: no ring again.
    await start.click();
    expect(await ring(end)).toBe('none');
    expect(await ring(start), 'no ring after a press').toBe('none');
    await start.evaluate((el) => (el as HTMLElement).focus());
    await page.keyboard.press('Enter');
    expect(await ring(start), 'the ring after Enter').toBe('solid');
    // Tab to the other: keyboard focus.
    await tab(page);
    await expect(end).toBeFocused();
    expect(await ring(end)).toBe('solid');
    expect(await ring(start)).toBe('none');
  });
  test('DTM-47, DTM-20: the period focused by a press shows no ring, and a key that works it then makes its focus keyboard focus — the ring around the period wheel’s selection container, or around the period selector — until focus leaves it; a key it ignores shows none', async ({ page }) => {
    await mount(page, [opened('w', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    // The period wheel: a press on the other name's row focuses its control and settles it, with no ring.
    const ring = periodBox(page, 'w').locator('.ring');
    const box = await bounds(periodBox(page, 'w'));
    const row = await resolveToken(page, T('wheel-row-height'));
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + row);
    await expect(period(page, 'w')).toHaveAttribute('aria-valuetext', 'PM');
    expect(await focused(page)).toBe('wheel:period');
    expect(await css(ring, 'outline-style')).toBe('none');
    // A digit is not the period's: it is ignored, and shows no ring.
    await page.keyboard.press('1');
    expect(await css(ring, 'outline-style')).toBe('none');
    await page.keyboard.press('ArrowDown');
    await expect(period(page, 'w')).toHaveAttribute('aria-valuetext', 'AM');
    await expect.poll(() => css(ring, 'outline-style')).toBe('solid');
    expect(await css(ring, 'outline-color')).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
    expect(await focused(page)).toBe('wheel:period');
    // Focus leaves and comes back by a press: no ring again.
    await wheelBox(page, 'w', 'hour').click();
    expect(await css(ring, 'outline-style')).toBe('none');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + row);
    await expect(period(page, 'w')).toHaveAttribute('aria-valuetext', 'PM');
    expect(await css(ring, 'outline-style')).toBe('none');
    // The period selector, the same.
    await mount(page, [opened('d', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    const s = period(page, 'd');
    await s.click();
    await expect(s).toHaveAttribute('aria-valuetext', 'PM');
    expect(await focused(page)).toBe('selector:period');
    expect(await css(s, 'outline-style')).toBe('none');
    await page.keyboard.press('2');
    expect(await css(s, 'outline-style')).toBe('none');
    await page.keyboard.press('ArrowDown');
    await expect(s).toHaveAttribute('aria-valuetext', 'AM');
    await expect.poll(() => css(s, 'outline-style')).toBe('solid');
    expect(await css(s, 'outline-color')).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
    await selector(page, 'd', 'hour').click();
    expect(await css(s, 'outline-style')).toBe('none');
    await s.click();
    expect(await css(s, 'outline-style')).toBe('none');
  });

  test('DTM-19, DTM-25: a press that may become a drag selects no text — the wheels, the separator, the selectors, the dial and the range display are kept from text selection in every engine (Safari reads the prefixed property only), and a wheel’s input still takes a typed entry', async ({ page }) => {
    // One modal picker at a time: a second one would make the first inert.
    await mount(page, [opened('d', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    const kept = (locator: Locator) => locator.first().evaluate((el) => ((style) => (style as any).webkitUserSelect || style.userSelect)(getComputedStyle(el)));
    for (const part of ['.time > .display .selector[data-unit="hour"]', '.time > .display .selector.period', '.time > .display .separator', '.dial']) expect(await kept(host(page, 'd').locator(part)), part).toBe('none');
    await mount(page, [opened('w', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    for (const part of ['.time > .wheels .wheel[data-unit="hour"]', '.time > .wheels .wheel.period', '.time > .wheels .separator', '.range-field', '.range-separator']) expect(await kept(host(page, 'w').locator(part)), part).toBe('none');
    // A drag across the wheels leaves nothing selected.
    const box = await bounds(wheelBox(page, 'w', 'hour'));
    await page.mouse.move(box.x + box.width / 2, box.y + 4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 60, box.y + box.height - 4, { steps: 6 });
    await page.mouse.up();
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
    // The input is not kept from text: a digit typed into the hour wheel is read (DTM-43).
    await wheel(page, 'w', 'hour').focus();
    await page.keyboard.press('1');
    await expect(host(page, 'w').locator('.wheel[data-unit="hour"].typing')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(wheel(page, 'w', 'hour')).toHaveAttribute('aria-valuetext', /^1 /);
  });

  test('DTM-21: in the dial mode the hour selector, the separator and the minute selector, selector.gap apart, left to right, each at least its size in its condition’s tokens; the hour as the clock writes it, the minute in two digits; with the 12-hour clock the period selector stands in the same row', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:05', hourCycle: 'h12', entryMode: 'dial' }), opened('b', { mode: 'time', value: '07:05', hourCycle: 'h23', entryMode: 'dial' })]);
    await expect(selector(page, 'a', 'hour')).toHaveText('7');
    await expect(selector(page, 'b', 'hour')).toHaveText('07');
    await expect(selector(page, 'a', 'minute')).toHaveText('05');
    const [h, m] = [await bounds(selector(page, 'a', 'hour')), await bounds(selector(page, 'a', 'minute'))];
    expect(h.width).toBeGreaterThanOrEqual((await resolveToken(page, T('selector-container-width'))) - 0.5);
    expect(h.height).toBeGreaterThanOrEqual((await resolveToken(page, T('selector-container-height'))) - 0.5);
    expect(h.x).toBeLessThan(m.x);
    const sep = await bounds(host(page, 'a').locator('.time > .display .separator'));
    expect(sep.x - (h.x + h.width)).toBeCloseTo(await resolveToken(page, T('selector-gap')), 0);
    await expect(selector(page, 'a', 'hour')).toHaveClass(/selected/);
    expect(await css(selector(page, 'a', 'hour'), 'background-color')).toBe(await resolveColor(page, T('selected-selector-container-color')));
    expect(await css(selector(page, 'a', 'minute'), 'background-color')).toBe(await resolveColor(page, T('unselected-selector-container-color')));
    expect(await px(selector(page, 'a', 'hour'), 'font-size')).toBe(await resolveToken(page, T('selector-label-typescale-font-size')));
    // The period selector in the same row (DTM-14), after the minute; none with the 24-hour clock.
    const period12 = await bounds(period(page, 'a'));
    expect(period12.x).toBeGreaterThan(m.x + m.width);
    expect(period12.y).toBeCloseTo(m.y, 0);
    expect(period12.height).toBeCloseTo(m.height, 0);
    await expect(period(page, 'b')).toHaveCount(0);
  });

  test('DTM-22: each selector is a spin button — Up and Right the next value, Down and Left the previous, Page Up/Down five minutes, Home and End — and focusing or pressing one shows its unit on the dial', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    const m = selector(page, 'a', 'minute');
    await expect(m).toHaveAttribute('role', 'spinbutton');
    await m.focus();
    await expect(m).toHaveClass(/selected/);
    await expect(host(page, 'a').locator('.face .numbers.minutes')).not.toHaveClass(/faded/);
    await press(page, ['ArrowRight', 'ArrowUp']);
    await expect(m).toHaveAttribute('aria-valuenow', '32');
    await press(page, ['ArrowLeft', 'PageDown']);
    await expect(m).toHaveAttribute('aria-valuenow', '26');
    await press(page, ['End']);
    await expect(m).toHaveAttribute('aria-valuenow', '59');
    const h = selector(page, 'a', 'hour');
    await h.click();
    await expect(h).toHaveClass(/selected/);
    await press(page, ['ArrowDown']);
    await expect(h).toHaveAttribute('aria-valuetext', '6 AM');
  });

  test('DTM-23: the dial — a circle of dial.container.size in its color — holds the numbers clockwise from the top: 12 and 1–11, or two rings for 24 hours, the minutes every five or every step; on the rings the tokens set', async ({ page }) => {
    await mount(page, [
      opened('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' }),
      opened('b', { mode: 'time', value: '19:30', hourCycle: 'h23', entryMode: 'dial' }),
      opened('c', { mode: 'time', value: '07:20', hourCycle: 'h12', entryMode: 'dial', unit: 'minute', minuteStep: 10 }),
    ], { window: { width: 480, height: 2400 } });
    const dial = host(page, 'a').locator('.dial');
    const size = await resolveToken(page, T('dial-container-size'));
    expect((await bounds(dial)).width).toBeCloseTo(size, 0);
    expect(await css(dial, 'background-color')).toBe(await resolveColor(page, T('dial-container-color')));
    await expect(host(page, 'a').locator('.face .hours .number')).toHaveText(['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
    const d = await bounds(dial);
    const twelve = await bounds(host(page, 'a').locator('.face .hours .number').first());
    const radius = size / 2 - (await resolveToken(page, T('dial-padding'))) - (await resolveToken(page, T('dial-handle-size'))) / 2;
    expect(d.y + d.height / 2 - (twelve.y + twelve.height / 2)).toBeCloseTo(radius, 0);
    await expect(host(page, 'b').locator('.face .hours .inner')).toHaveCount(12);
    await expect(host(page, 'b').locator('.face .hours .inner').first()).toHaveText('12');
    await expect(host(page, 'c').locator('.face .minutes .number')).toHaveText(['00', '10', '20', '30', '40', '50']);
    await expect(host(page, 'a').locator('.face .minutes .number')).toHaveCount(12);
  });

  test('DTM-24: the handle — dial.handle.size in its color — sits over the pending value, joined to the centre by the track, a centre dot; a minute between the numbers holds a dot', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:32', hourCycle: 'h12', entryMode: 'dial', unit: 'minute' })]);
    const handle = host(page, 'a').locator('.handle');
    expect(await handle.evaluate((el) => (el as HTMLElement).offsetWidth)).toBeCloseTo(await resolveToken(page, T('dial-handle-size')), 0);
    expect(await css(handle, 'background-color')).toBe(await resolveColor(page, T('dial-handle-color')));
    expect(await css(host(page, 'a').locator('.track'), 'background-color')).toBe(await resolveColor(page, T('dial-track-color')));
    expect(await host(page, 'a').locator('.center').evaluate((el) => (el as HTMLElement).offsetWidth)).toBeCloseTo(await resolveToken(page, T('dial-center-size')), 0);
    await expect(handle.locator('.between')).toHaveCount(1);
    expect(await host(page, 'a').locator('.dial').evaluate((el) => el.style.getPropertyValue('--_angle'))).toBe('192deg');
  });

  test('DTM-23, DTM-24: on the 24-hour dial the inner ring stands where its neighbouring numbers are as far apart as the two rings, so the handle on any of the 24 hours leaves every other number’s centre at least half the handle and half the label’s size away; the one number it covers lies wholly under it and is drawn only by the copy inside it, in en-US, ja-JP and ar', async ({ page }) => {
    for (const locale of ['en-US', 'ja-JP', 'ar-EG']) {
      // Reduced motion: the handle is where the value is as soon as it changes (DTM-26).
      await mount(page, [opened('b', { mode: 'time', value: '00:30', hourCycle: 'h23', entryMode: 'dial', locale })], { reducedMotion: true });
      const [handleSize, fontSize] = [await resolveToken(page, T('dial-handle-size')), await resolveToken(page, T('dial-label-typescale-font-size'))];
      const rings = await host(page, 'b').evaluate((el) => {
        const root = el.shadowRoot!;
        const d = root.querySelector('.dial')!.getBoundingClientRect();
        const radius = (n: Element) => {
          const r = n.getBoundingClientRect();
          return Math.hypot(r.left + r.width / 2 - (d.left + d.width / 2), r.top + r.height / 2 - (d.top + d.height / 2));
        };
        return { outer: radius(root.querySelector('.face .hours .outer')!), inner: radius(root.querySelector('.face .hours .inner')!) };
      });
      expect(rings.inner, `${locale}: the inner ring's radius`).toBeCloseTo(rings.outer / (1 + 2 * Math.sin(Math.PI / 12)), 0);
      await selector(page, 'b', 'hour').focus();
      for (let hour = 0; hour < 24; hour++) {
        if (hour) await page.keyboard.press('ArrowUp');
        await expect(selector(page, 'b', 'hour')).toHaveAttribute('aria-valuenow', String(hour));
        const found = await host(page, 'b').evaluate((el) => {
          const root = el.shadowRoot!;
          const h = root.querySelector('.handle')!.getBoundingClientRect();
          const centre = { x: h.left + h.width / 2, y: h.top + h.height / 2 };
          const covered = [...root.querySelectorAll<HTMLElement>('.face .hours .number[data-covered]')];
          const others = [...root.querySelectorAll<HTMLElement>('.face .hours .number:not([data-covered])')].map((n) => {
            const r = n.getBoundingClientRect();
            return { text: n.textContent!, distance: Math.hypot(r.left + r.width / 2 - centre.x, r.top + r.height / 2 - centre.y), visibility: getComputedStyle(n).visibility };
          });
          const corners = covered.flatMap((n) => {
            const r = n.getBoundingClientRect();
            return [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].map(([x, y]) => Math.hypot(x! - centre.x, y! - centre.y));
          });
          return { covered: covered.map((n) => ({ text: n.textContent!, visibility: getComputedStyle(n).visibility })), others, farthestCorner: Math.max(...corners) };
        });
        const what = `${locale} ${hour}`;
        expect(found.covered.length, `${what}: one number is covered`).toBe(1);
        expect(found.covered[0]!.visibility, `${what}: the face does not draw the covered number`).toBe('hidden');
        expect(found.farthestCorner, `${what}: the covered number lies wholly under the handle`).toBeLessThanOrEqual(handleSize / 2);
        for (const other of found.others) {
          expect(other.distance, `${what}: ${other.text} stands clear of the handle`).toBeGreaterThanOrEqual(handleSize / 2 + fontSize / 2 - 0.5);
          expect(other.visibility, `${what}: ${other.text} is drawn`).toBe('visible');
        }
      }
    }
  });

  test('DTM-23, DTM-24: with the handle on each of the 24 hours, in en-US, ja-JP and ar, the handle and the track lie over no number but the pending one — that one wholly under the handle, drawn by the copy alone; of every other number the glyphs stand on the dial but for a sliver at most a third of their height deep, which the copy draws where it lies in dial.selected-label.color; with the handle on the outer ring, the track ends short of the inner ring’s number', async ({ page }) => {
    test.setTimeout(90_000);
    for (const locale of ['en-US', 'ja-JP', 'ar-EG']) {
      // Reduced motion: the handle is where the value is as soon as it changes (DTM-26).
      await mount(page, [opened('b', { mode: 'time', value: '00:30', hourCycle: 'h23', entryMode: 'dial', locale })], { reducedMotion: true });
      const [handleSize, selectedLabel] = [await resolveToken(page, T('dial-handle-size')), await resolveColor(page, T('dial-selected-label-color'))];
      await selector(page, 'b', 'hour').focus();
      for (let hour = 0; hour < 24; hour++) {
        if (hour) await page.keyboard.press('ArrowUp');
        await expect(selector(page, 'b', 'hour')).toHaveAttribute('aria-valuenow', String(hour));
        const what = `${locale} ${hour}`;
        const found = await dialInk(page, 'b');
        expect(found.covered.length, `${what}: one number is covered`).toBe(1);
        expect(found.covered[0]!.farthest, `${what}: the covered number's glyphs lie wholly under the handle`).toBeLessThanOrEqual(handleSize / 2);
        expect(found.covered[0]!.visibility, `${what}: the face does not draw the covered number`).toBe('hidden');
        expect(found.covered[0]!.copy, `${what}: the copy draws it, in selected-label.color`).toEqual({ at: true, visibility: 'visible', color: selectedLabel });
        for (const other of found.others) {
          const which = `${what}: ${other.text}`;
          expect(other.visibility, `${which} is drawn`).toBe('visible');
          // How far its glyphs' box reaches under the handle's circle (0 or less: clear of it). With the tokens' handle,
          // dial and label no inner ring leaves every neighbour wholly clear (about 35 px between the rings and 34.5
          // between two inner neighbours would need an outer radius of about 102, and it is 96): a corner of the box of
          // 02, 04, 08, 10 or 20 meets the circle by up to 3 px, which the copy draws.
          // A third of the glyphs' height at most: in the rings before, the handle on 19 lay over half of 20.
          expect(other.under, `${which} stands on the dial, but for a sliver`).toBeLessThanOrEqual(other.height / 3);
          if (other.under > 0) expect(other.copy, `${which}: the sliver under the handle is drawn by the copy, in selected-label.color`).toEqual({ at: true, visibility: 'visible', color: selectedLabel });
          expect(other.track, `${which}: the track does not run over it`).toBeGreaterThan(found.trackWidth / 2);
        }
        if (hour < 12) expect(found.trackEnd, `${what}: on the outer ring, the track ends half the handle's size short of the inner ring`).toBeCloseTo(found.inner - handleSize / 2, 0);
        else expect(found.trackEnd, `${what}: on the inner ring, the track runs to the handle's centre`).toBeCloseTo(found.inner, 0);
      }
    }
  });

  test('DTM-24: axe checks the contrast of the numbers of the 24-hour dial with the handle on each of the 24 hours, in light and dark: the number under the handle as the copy draws it in dial.selected-label.color, the face’s covered number not at all, and every other number on the dial but those whose box reaches into the handle’s own square, where axe cannot tell the circle from its box', async ({ page }) => {
    test.setTimeout(240_000);
    // The picker alone in the stage, as the accessibility tests mount it: `mount` would put the product's opener button
    // before it, drawn in the browser's own button colors, which are the engine's and not the picker's (on Linux
    // WebKit's dark scheme, below 4.5:1), and axe would check that button too.
    await page.setViewportSize({ width: 480, height: 720 });
    const number = /^<span class="[^"]*number[^"]*"[^>]*>(\d\d)<\/span>$/;
    for (const theme of ['light', 'dark'] as const) {
      await mountFixtures(page, spec, { theme, icons: true, reducedMotion: true, fixtures: [opened('b', { mode: 'time', value: '00:30', hourCycle: 'h23', entryMode: 'dial' })] });
      await motionEnded(page);
      const label = await resolveColor(page, T('dial-label-color'));
      await selector(page, 'b', 'hour').focus();
      for (let hour = 0; hour < 24; hour++) {
        if (hour) await page.keyboard.press('ArrowUp');
        await expect(selector(page, 'b', 'hour')).toHaveAttribute('aria-valuenow', String(hour));
        const what = `${theme} ${hour}`;
        const pending = String(hour).padStart(2, '0');
        const results = await pickerAxe(page).withRules(['color-contrast']).analyze();
        const nodes = (kind: 'passes' | 'violations' | 'incomplete') => results[kind].flatMap((rule) => rule.nodes).map((node) => ({ target: JSON.stringify(node.target), html: node.html.replace(/<!--[^>]*-->/g, '') }));
        expect(nodes('violations'), what).toEqual([]);
        const copy = nodes('passes').filter((node) => node.target.includes('.copy') && node.html.includes('data-covered'));
        expect(copy.map((node) => number.exec(node.html)?.[1]), `${what}: the copy's ${pending} on the handle is checked, and passes`).toEqual([pending]);
        expect(nodes('passes').filter((node) => node.target.includes('.face') && node.html.includes('data-covered')), `${what}: the face's ${pending}, which the handle covers, is not drawn and not checked`).toEqual([]);
        // axe reads every box as the rectangle it is. A number whose box reaches into the handle's square has its copy
        // inside the handle drawn where the two meet, and axe takes that copy for a box over the whole number: it leaves
        // the number undecided, never failed, though its glyphs stand on the dial (the test above). The handle stands
        // square to the dial, so that its square is the circle's own and no larger.
        const inSquare = await host(page, 'b').evaluate((el) => {
          const root = el.shadowRoot!;
          const h = root.querySelector('.handle')!.getBoundingClientRect();
          return [...root.querySelectorAll<HTMLElement>('.face .hours .number:not([data-covered])')]
            .filter((n) => {
              const r = n.getBoundingClientRect();
              return r.left < h.right && r.right > h.left && r.top < h.bottom && r.bottom > h.top;
            })
            .map((n) => n.textContent!)
            .sort();
        });
        const face = new Set(nodes('passes').filter((node) => node.target.includes('.face')).map((node) => number.exec(node.html)?.[1]));
        const shown = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')).filter((h) => h !== pending);
        const undecided = shown.filter((h) => !face.has(h));
        expect(undecided.filter((h) => !inSquare.includes(h)), `${what}: axe checks every number whose box stays out of the handle's square`).toEqual([]);
        // Those it leaves are drawn in the color of the numbers it passed on the dial.
        for (const text of undecided) expect(await css(host(page, 'b').locator('.face .hours .number').filter({ hasText: new RegExp(`^${text}$`) }), 'color'), `${what}: ${text}`).toBe(label);
      }
    }
  });

  test('DTM-25: a press or drag on the dial moves the handle at once to the nearest value (the nearer ring for 24 hours, a minute of the step); a press on the hour dial ends on the minute dial, focus moved there from the hour selector; the dial is hidden', async ({ page }) => {
    await mount(page, [inline('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' }), inline('b', { mode: 'time', value: '07:30', hourCycle: 'h23', entryMode: 'dial' })], { window: { width: 480, height: 1600 } });
    const dial = host(page, 'a').locator('.dial');
    await expect(dial).toHaveAttribute('aria-hidden', 'true');
    await selector(page, 'a', 'hour').focus();
    const d = await bounds(dial);
    await page.mouse.click(d.x + d.width - 20, d.y + d.height / 2);
    await expect(selector(page, 'a', 'hour')).toHaveAttribute('aria-valuenow', '3');
    await expect(selector(page, 'a', 'minute')).toHaveClass(/selected/);
    await expect.poll(() => focused(page)).toBe('selector:minute');
    await page.mouse.click(d.x + d.width / 2, d.y + d.height - 20);
    await expect(selector(page, 'a', 'minute')).toHaveAttribute('aria-valuenow', '30');
    // The inner ring of the 24-hour dial.
    const e = await bounds(host(page, 'b').locator('.dial'));
    const inner = await bounds(host(page, 'b').locator('.face .hours .inner').nth(3));
    await page.mouse.click(inner.x + inner.width / 2, inner.y + inner.height / 2);
    await expect(selector(page, 'b', 'hour')).toHaveAttribute('aria-valuenow', '15');
    expect(e.width).toBeGreaterThan(0);
  });

  test('DTM-26: the numbers cross-fade and the handle moves along the shorter arc over the dial motion; a press moves it at once; at once where reduced', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '11:30', hourCycle: 'h12', entryMode: 'dial' })]);
    await page.waitForTimeout(100);
    const arm = host(page, 'a').locator('.arm');
    expect(await css(arm, 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-dial-duration'), 'duration')) / 1000}s`);
    expect(await css(host(page, 'a').locator('.numbers').first(), 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-dial-duration'), 'duration')) / 1000}s`);
    await selector(page, 'a', 'hour').focus();
    await page.keyboard.press('ArrowUp');
    // 11 to 12: 330° to 360°, not back to 0°.
    expect(await host(page, 'a').locator('.dial').evaluate((el) => el.style.getPropertyValue('--_angle'))).toBe('360deg');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await css(arm, 'transition-duration')).toBe('0s');
  });
});

test.describe('states, press, corners and focus style', () => {
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    await acmeSystemCss();
  });

  test('DTM-27: a selector paints its condition’s tokens of the hovered, focused and pressed states (acme values them apart), pressed over focused over hovered; pointer focus is not the focused state', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })], { system: 'acme', systemCss: await acmeSystemCss() });
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const look = (condition: string, state: string) => resolveColor(page, T(`${condition}-${state}-selector-container-color`));
    const [hovered, focusedC, pressed] = await Promise.all([look('unselected', 'hovered'), look('unselected', 'focused'), look('unselected', 'pressed')]);
    expect(new Set([hovered, focusedC, pressed]).size).toBe(3);
    const m = selector(page, 'a', 'minute');
    await m.hover();
    await expect.poll(() => css(m, 'background-color')).toBe(hovered);
    await selector(page, 'a', 'hour').focus();
    await tab(page);
    await page.mouse.move(0, 0);
    // Focus by key shows the unit: the minute selector is now selected and focused.
    await expect.poll(() => css(m, 'background-color')).toBe(await look('selected', 'focused'));
    await selector(page, 'a', 'hour').hover();
    await page.mouse.down();
    await expect.poll(() => css(selector(page, 'a', 'hour'), 'background-color')).toBe(await look('selected', 'pressed'));
    await page.mouse.up();
  });

  test('DTM-28: keyboard focus shows the ring around a selector without animation; pointer focus shows none', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    await selector(page, 'a', 'minute').click();
    expect(await css(selector(page, 'a', 'minute'), 'outline-style')).toBe('none');
    await tab(page, { back: true });
    await expect.poll(() => css(selector(page, 'a', 'hour'), 'outline-style')).toBe('solid');
    expect(await css(selector(page, 'a', 'hour'), 'transition-property')).not.toContain('outline');
  });

  test('DTM-22, DTM-25, DTM-28: a selector focused by a press shows no ring, and a key that works it then — an arrow, Enter, a digit that does not move on — makes its focus keyboard focus: the ring around it, in every engine and in one without the focusVisible focus option (Chromium before 145, Safari before 18.4), until focus leaves it; a press on the hour dial hands the minute selector the ring exactly when the hour selector showed one', async ({ page }) => {
    for (const simulate of [false, true]) {
      await mount(page, [inline('k', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })], { window: { width: 480, height: 1200 } });
      if (simulate) await withoutFocusVisibleOption(page);
      const [h, m] = [selector(page, 'k', 'hour'), selector(page, 'k', 'minute')];
      const ring = (locator: Locator) => css(locator, 'outline-style');
      // Up and Right move the hour; Enter shows its unit; a digit that a second one could join (1, for 10 to 12) stays
      // on the hour and begins its entry.
      for (const key of ['ArrowUp', 'ArrowRight', 'Enter', '1']) {
        const how = `${key}${simulate ? ', without the option' : ''}`;
        await h.click();
        expect(await focused(page), how).toBe('selector:hour');
        expect(await ring(h), `${how}: a press shows no ring`).toBe('none');
        await page.keyboard.press(key);
        expect(await focused(page), how).toBe('selector:hour');
        await expect.poll(() => ring(h), `${how}: the ring after a key that works it`).toBe('solid');
        expect(await css(h, 'outline-color'), how).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
        expect(await css(h, 'transition-property'), how).not.toContain('outline');
        // A press on the other selector: focus leaves, and the press gives no ring.
        await m.click();
        expect(await ring(h), `${how}: focus has left`).toBe('none');
        expect(await ring(m), `${how}: a press shows no ring`).toBe('none');
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => ring(m), `${how}: the minute's ring after a key`).toBe('solid');
      }
      // DTM-25: the hour selector worked by a key after a press hands its ring on; pressed alone, none.
      const pressDial = async (how: string) => {
        const d = await bounds(host(page, 'k').locator('.dial'));
        await page.mouse.click(d.x + d.width - 20, d.y + d.height / 2);
        await expect.poll(() => focused(page), how).toBe('selector:minute');
      };
      await h.click();
      await page.keyboard.press('ArrowUp');
      await expect.poll(() => ring(h)).toBe('solid');
      await pressDial('keyed');
      await expect.poll(() => ring(m), `after a key${simulate ? ', without the option' : ''}`).toBe('solid');
      await h.click();
      await pressDial('pressed');
      expect(await ring(m), `after a press${simulate ? ', without the option' : ''}`).toBe('none');
    }
  });

  test('DTM-28: forced colors still draw a selector’s keyboard focus ring, which the picker shows itself', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
    await page.emulateMedia({ forcedColors: 'active' });
    test.skip(!(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)), 'this browser does not emulate forced colors');
    const h = selector(page, 'a', 'hour');
    await h.click();
    expect(await css(h, 'outline-style')).toBe('none');
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => css(h, 'outline-style')).toBe('solid');
    expect(await px(h, 'outline-width')).toBeGreaterThan(0);
  });

  test('DTM-25, DTM-28, DTM-47: in an engine without the focusVisible focus option (Chromium before 145, Safari before 18.4), a press on the hour dial hands the minute selector the hour selector’s ring — the ring after Tab, none after a press — and a press on the period wheel shows no ring', async ({ page }) => {
    await mount(page, [inline('k', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' }), inline('p', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' }), inline('w', { mode: 'time', value: '07:30', hourCycle: 'h12' })], { window: { width: 480, height: 2400 } });
    await withoutFocusVisibleOption(page);
    // The ring as drawn: the picker shows it itself, whatever the engine's own :focus-visible says of the selector.
    const ring = (locator: Locator) => css(locator, 'outline-style').then((style) => style !== 'none');
    const pressDial = async (id: string) => {
      const d = await bounds(host(page, id).locator('.dial'));
      await page.mouse.click(d.x + d.width - 20, d.y + d.height / 2);
      await expect.poll(() => focused(page), id).toBe('selector:minute');
    };
    await tabTo(page, selector(page, 'k', 'hour'));
    await pressDial('k');
    expect(await ring(selector(page, 'k', 'minute')), 'after Tab').toBe(true);
    await selector(page, 'p', 'hour').click();
    await pressDial('p');
    expect(await ring(selector(page, 'p', 'minute')), 'after a press').toBe(false);
    // The period wheel's ring is the picker's own (DTM-20, DTM-47), whatever the engine says of its control.
    await tabTo(page, wheel(page, 'w', 'minute'));
    const box = await bounds(periodBox(page, 'w'));
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => focused(page)).toBe('wheel:period');
    expect(await css(periodBox(page, 'w').locator('.ring'), 'outline-style')).toBe('none');
  });

  test('DTM-29: a selector’s press — a click, Enter, Space — shows at once and for at least press-hold', async ({ page }) => {
    const hold = 1000;
    for (const [name, activate] of [
      ['click', (p: P) => selector(p, 'a', 'minute').click()],
      ['Enter', (p: P) => p.keyboard.press('Enter')],
    ] as const) {
      await mount(page, [opened('a', { mode: 'time', value: '07:30', entryMode: 'dial', unit: 'minute' })]);
      await override(page, { '--tanrei-sys-motion-duration-press-hold': `${hold}ms` });
      await selector(page, 'a', 'minute').focus();
      await selector(page, 'a', 'minute').evaluate((el) => {
        const l: { down?: number; on?: number; off?: number; up?: number } = ((window as any).press = {});
        new MutationObserver(() => {
          if (el.hasAttribute('data-pressed')) l.on ??= performance.now();
          else if (l.on !== undefined) l.off ??= performance.now();
        }).observe(el, { attributes: true, attributeFilter: ['data-pressed'] });
        for (const type of ['pointerup', 'keyup']) window.addEventListener(type, () => (l.up ??= performance.now()), true);
        for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (l.down ??= performance.now()), true);
      });
      await activate(page);
      await expect.poll(() => page.evaluate(() => (window as any).press.off), name).toBeDefined();
      const l = await page.evaluate(() => (window as any).press);
      expect(l.up - l.on, name).toBeLessThan(hold);
      expect(l.off - l.down, name).toBeGreaterThanOrEqual(hold - 1);
    }
  });

  test('DTM-30: overlay (default), ripple (m3-like), dim (cupertino) and none each answer a selector’s press', async ({ page }) => {
    const pressed = async (system?: string, feedback?: string) => {
      await mount(page, [opened('a', { mode: 'time', value: '07:30', entryMode: 'dial' })], system ? { system } : {});
      // Cupertino offers the wheels alone: the selectors are observed with both modes offered.
      await override(page, { [T('time-entry-modes')]: 'both' });
      if (feedback) await override(page, { '--tanrei-sys-behavior-pressed-feedback': feedback });
      await override(page, { [T('motion-state-duration')]: '0ms' });
      const m = selector(page, 'a', 'minute');
      await m.hover();
      await page.mouse.down();
      const result = { pressed: await m.getAttribute('data-pressed'), ripple: await m.locator('.ripple').count(), opacity: await css(m, 'opacity') };
      await page.mouse.up();
      return result;
    };
    expect(await pressed()).toMatchObject({ pressed: 'overlay', ripple: 0 });
    expect(await pressed('m3-like')).toMatchObject({ pressed: 'ripple', ripple: 1 });
    const dim = await pressed('cupertino');
    expect(dim).toMatchObject({ pressed: 'dim', ripple: 0 });
    expect(dim.opacity).toBe(await token(page, T('pressed-opacity')));
    expect(await pressed(undefined, 'none')).toMatchObject({ pressed: 'none', ripple: 0 });
  });

  test('DTM-31: cupertino eases the selectors’, the range fields’ and the wheels’ selection containers’ corners; acme shows a selector’s, a range field’s and a wheel’s focus as a glow', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', value: '07:30', entryMode: 'dial' })], { system: 'cupertino' });
    expect(await token(page, '--tanrei-sys-shape-corner-smoothing')).toBe('0.6');
    if (await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'))) {
      expect(await css(host(page, 'a').locator('.surface'), 'corner-top-left-shape')).toContain('superellipse');
    }
    // Every rounded box carries the shared shape rule's mark: the selectors, the range fields, the wheels' containers.
    await mount(page, [inline('d', { mode: 'time', range: true, start: '09:00', end: '17:30', entryMode: 'dial' })], { system: 'cupertino' });
    await override(page, { [T('time-entry-modes')]: 'both' });
    for (const part of ['.selector', '.range-field']) await expect(host(page, 'd').locator(part).first()).toHaveAttribute('data-tanrei-shape', '');
    await mount(page, [inline('c', { mode: 'time', value: '07:30' })], { system: 'cupertino' });
    for (const part of ['.wheels > .band', '.wheel > .ground']) await expect(host(page, 'c').locator(part).first()).toHaveAttribute('data-tanrei-shape', '');
    await mount(page, [inline('a', { mode: 'time', range: true, start: '09:00', end: '17:30', entryMode: 'dial' }), inline('w', { mode: 'time', value: '07:30' })], { system: 'acme', systemCss: await acmeSystemCss() });
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('glow');
    await selector(page, 'a', 'hour').focus();
    await tab(page);
    await expect.poll(() => css(selector(page, 'a', 'minute'), 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    await expect(selector(page, 'a', 'minute')).toHaveAttribute('data-focus-style', 'glow');
    await field(page, 'a', 'start').focus();
    await tab(page);
    expect(await focused(page)).toBe('field:end');
    await expect.poll(() => css(field(page, 'a', 'end'), 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    await expect(field(page, 'a', 'end')).toHaveAttribute('data-focus-style', 'glow');
    await wheel(page, 'w', 'hour').focus();
    await page.keyboard.press('ArrowUp');
    await expect(wheel(page, 'w', 'hour')).toHaveAttribute('data-focus-style', 'glow');
  });

  test('DTM-32: selectors and range fields are at least the target in each dimension, a wheel’s rows at least the target tall', async ({ page }) => {
    await mount(page, [opened('a', { mode: 'time', range: true, start: '09:00', end: '17:30', entryMode: 'dial' }), opened('w', { mode: 'time', value: '07:30' })]);
    await override(page, { [T('selector-container-width')]: '10px', [T('selector-container-height')]: '10px', [T('wheel-row-height')]: '10px', [T('range-field-container-height')]: '10px', [T('range-field-container-padding-inline')]: '0px', ...typeRole(T('range-field-label-typescale'), '400 2px/1 sans-serif') });
    const target = await resolveToken(page, '--tanrei-sys-target-pointer');
    const s = await bounds(selector(page, 'a', 'hour'));
    expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(target - 0.5);
    for (const end of ['start', 'end'] as const) {
      const f = await bounds(field(page, 'a', end));
      expect(Math.min(f.width, f.height), end).toBeGreaterThanOrEqual(target - 0.5);
    }
    expect((await bounds(host(page, 'w').locator('.wheel[data-unit="hour"] .row.on'))).height).toBeGreaterThanOrEqual(target - 0.5);
  });
});

test.describe('ranges, actions, motion, overflow and semantics', () => {
  test('DTM-33: an overnight time range says “next day” after the end’s time in its range field and its name, and commits as it is; a date-time range whose end is before its start — set by the wheels, and again by typed entries — shows the error line, announced once, as the end’s range field’s description, OK disabled', async ({ page }) => {
    await mount(page, [modal('n', { mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h23' }), modal('dt', { mode: 'date-time', range: true, layout: 'horizontal', hourCycle: 'h23' })], { window: { width: 800, height: 640 } });
    await open(page, 'n');
    await expect(field(page, 'n', 'end')).toHaveText('06:00 next day');
    await expect(field(page, 'n', 'end')).toHaveAttribute('aria-label', 'End, 06:00 next day');
    await expect(field(page, 'n', 'start')).toHaveText('22:00');
    await action(page, 'n', 'confirm').click();
    expect(await log(page)).toEqual(['close:confirm']);
    await open(page, 'dt');
    await day(page, 'dt', '2026-09-10').click();
    await day(page, 'dt', '2026-09-10').click();
    // The start to 17:00 and the end to 09:00, by the wheels.
    await field(page, 'dt', 'start').click();
    await wheel(page, 'dt', 'hour').focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < 17; i++) await page.keyboard.press('ArrowUp');
    await wheel(page, 'dt', 'minute').focus();
    await page.keyboard.press('Home');
    await field(page, 'dt', 'end').click();
    await wheel(page, 'dt', 'hour').focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowUp');
    await wheel(page, 'dt', 'minute').focus();
    await page.keyboard.press('Home');
    await expect(field(page, 'dt', 'start')).toHaveText('17:00');
    await expect(field(page, 'dt', 'end')).toHaveText('09:00');
    const error = host(page, 'dt').locator('.error');
    const said = host(page, 'dt').locator('.surface > .announce');
    const shown = async () => {
      await expect(error).toHaveText('End must be after start');
      expect(await css(error, 'color')).toBe(await resolveColor(page, T('error-color')));
      expect(await px(error, 'font-size')).toBe(await resolveToken(page, T('error-typescale-font-size')));
      await expect(said).toHaveText('End must be after start');
      await expect(field(page, 'dt', 'end')).toHaveAttribute('aria-describedby', 'range-error');
      await expect(field(page, 'dt', 'start')).not.toHaveAttribute('aria-describedby', /./);
      await expect(error).toHaveAttribute('id', 'range-error');
      expect(await action(page, 'dt', 'confirm').evaluate((el: any) => el.disabled)).toBe(true);
    };
    await shown();
    // The end no longer before the start: the line goes.
    await wheel(page, 'dt', 'hour').focus();
    await page.keyboard.press('End');
    await expect(error).toHaveCount(0);
    await expect(field(page, 'dt', 'end')).not.toHaveAttribute('aria-describedby', /./);
    expect(await action(page, 'dt', 'confirm').evaluate((el: any) => el.disabled)).toBe(false);
    // Again by typed entries: 09:00 typed into the end's wheels.
    await page.keyboard.type('0900');
    await page.keyboard.press('Enter');
    await expect(field(page, 'dt', 'end')).toHaveText('09:00');
    await shown();
  });

  test('DTM-34: Cancel and OK are medium Buttons of actions.variant, Cancel first in a row they share (fill), OK on top when they stack; end and text under a fixture system; Cancel closes with cancel', async ({ page }) => {
    await mount(page, [opened('d', { value: '2026-09-17' })]);
    const [c, o] = [action(page, 'd', 'cancel'), action(page, 'd', 'confirm')];
    await expect(c).toHaveAttribute('variant', 'tonal');
    await expect(c).toHaveAttribute('size', 'medium');
    const [cb, ob] = [await bounds(c), await bounds(o)];
    expect(cb.x).toBeLessThan(ob.x);
    expect(cb.width).toBeCloseTo(ob.width, 0);
    expect(ob.x - (cb.x + cb.width)).toBeCloseTo(await resolveToken(page, T('actions-gap')), 0);
    const box = host(page, 'd').locator('.actions');
    expect(await px(box, 'padding-top')).toBe(await resolveToken(page, T('actions-padding-block')));
    // A label too long for its share: a column, OK on top.
    await host(page, 'd').evaluate((el: any) => (el.cancelLabel = 'Cancel and go back to where you were before'));
    await expect(box).toHaveClass(/stacked/);
    expect((await bounds(o)).y).toBeLessThan((await bounds(c)).y);
    // A fixture system: end (1) and text (4).
    await host(page, 'd').evaluate((el: any) => (el.cancelLabel = 'Cancel'));
    expect(await c.getAttribute('size')).toBe('medium');
    await override(page, { [T('actions-arrangement')]: 'end', [T('actions-variant')]: 'text', [T('actions-size')]: 'small' });
    await expect(c).toHaveAttribute('variant', 'text');
    await expect(c).toHaveAttribute('size', 'small');
    await expect(o).toHaveAttribute('size', 'small');
    await expect.poll(() => surface(page, 'd').getAttribute('data-arrangement')).toBe('end');
    const [c2, o2, s] = [await bounds(c), await bounds(o), await bounds(box)];
    expect(o2.x + o2.width).toBeCloseTo(s.x + s.width - (await px(box, 'padding-right')), 0);
    expect(c2.width).toBeLessThan(s.width / 2 - 20);
  });

  test('DTM-35, TAB-16, TAB-24: the tabs of a picker opened from closed — every mode with a time, modal and docked — draw one thumb while the surface still grows in and at rest, untouched: the entry-mode tabs — the picker’s only tabs — a circle', async ({ page }) => {
    const cases: [string, Fixture][] = [
      ['time', modal('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })],
      ['time, the dial', modal('t', { mode: 'time', entryMode: 'dial', value: '19:30', hourCycle: 'h12' })],
      ['time range', modal('t', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })],
      ['date-time', modal('t', { mode: 'date-time', layout: 'horizontal', value: '2026-09-17T19:30', hourCycle: 'h12' })],
      ['date-time range', modal('t', { mode: 'date-time', range: true, layout: 'horizontal', start: '2026-09-10T09:00', end: '2026-09-16T17:00', hourCycle: 'h12' })],
      ['docked time', docked('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })],
    ];
    for (const [name, fixture] of cases) {
      await mount(page, [fixture], { window: pickerWindow(fixture) });
      await override(page, { [T('modal-motion-open-duration')]: '600ms', [T('docked-motion-open-duration')]: '600ms' });
      const isModal = fixture.props.presentation === 'modal';
      // The picker is read in the middle of its open motion, whatever the machine: the surface's own motion — a modal
      // one's transitions, a docked one's growth from its anchor (an animation) — is held a quarter of the way in as
      // soon as the press has started it, and let go once the tabs have been read. A surface left moving is read at two
      // moments: the thumb, written from the boxes of one frame, and the box it is compared with, read at a later one
      // (a docked picker under load, WebKit: the thumb 0.808 px off its container, where the rounding through the scale
      // allows 0.697). Held in the page, in the turn the surface is shown in: WebKit on Linux spends 0.8 s in the
      // picker's next update (the first style of what the dialog shows — 20 ms on a Mac), still in that turn, and so is
      // past the 600 ms at the first moment after it — a later turn or a frame finds a surface that has grown in.
      const held = await surface(page, 't').evaluate(
        async (el, { button, isModal }) => {
          document.querySelector<HTMLElement>(button)!.click();
          const grows = (a: Animation) => (isModal ? a instanceof CSSTransition && a.transitionProperty === 'scale' : a instanceof CSSAnimation && a.animationName === 'docked-open');
          for (let turns = 0; turns < 300; turns++) {
            // (Asking for the animations resolves the style, which starts the motion of a surface just shown.)
            const own = el.getAnimations();
            if (own.some(grows)) {
              for (const a of own) {
                a.pause();
                a.currentTime = Number(a.effect!.getComputedTiming().duration) / 4;
              }
              return true;
            }
            // First within this turn, between the element's updates; then turn by turn.
            await (turns < 100 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, 0)));
          }
          return false;
        },
        { button: isModal ? '#open-t' : '#a-t', isModal },
      );
      expect(held, `${name}: the surface grows in`).toBe(true);
      await expect.poll(() => isOpen(page, 't')).toBe(true);
      await expect.poll(() => tabsRow(page, 't', 'entry').count()).toBe(1);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const check = async (when: string) => {
        await expectOneThumb(tabsRow(page, 't', 'entry'), 'circle', `${name}, entry, ${when}`);
      };
      // The picker is still growing in: its tabs are drawn smaller than they are laid out — a modal one's both ways
      // about its centre, a docked one's only along the axis that leaves its anchor.
      const [growing] = await readThumb(tabsRow(page, 't', 'entry'));
      expect(isModal ? growing.scale : growing.scaleY, name).toBeLessThan(0.9995);
      await check('opening');
      await surface(page, 't').evaluate((el) => el.getAnimations().forEach((a) => a.play()));
      await settle(page, 't');
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect((await readThumb(tabsRow(page, 't', 'entry')))[0].scale, name).toBeCloseTo(1, 3);
      await check('open');
    }
  });

  test('DTM-35: a picker in the page’s markup with open — modal or docked — is there in its first frame, playing no entrance (nor its scrim), and one mounted open after the first paint opens with its motion (MOT-4)', async ({ page }) => {
    // A docked picker grows in by an animation of its own (`docked-open`); a modal one is a modal `<dialog>`, which
    // appears with its scrim (WebKit naming no pseudo-element for the scrim's fade). Each is a surface that appears
    // (test/mounted-open.ts), read from its first frame.
    const fixtureOf = (id: string) => spec.fixtures.find((f) => f.id === id)!;
    const dockedDate = fixtureOf('docked-date');
    for (const fixture of [fixtureOf('modal-date'), { ...dockedDate, props: { ...dockedDate.props, inline: false, anchor: 'anchor-docked-date' } }]) {
      await page.setViewportSize(pickerWindow(fixture));
      const atLoad = await loadOpen(page, spec, { icons: true, fixtures: [fixture] });
      expect(entrances(atLoad), `${fixture.id} in the page’s markup`).toEqual([]);
      expectDrawnFromFirstFrame(page, `${fixture.id} in the page’s markup`);
      expect(await host(page, fixture.id).evaluate((el) => (el as HTMLElement & { open: boolean }).open)).toBe(true);
      await mountOpenAgain(page);
      expect(entrances(await runsAtRest(page)), `${fixture.id} mounted after the first paint`).not.toEqual([]);
    }
  });

  test('DTM-35: a modal picker fades and grows in over the open motion and fades out over the close motion; a docked one grows from its anchor’s edge; only a fade (modal) or nothing (docked) where reduced', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' }), docked('d', { value: '2026-09-17' })]);
    await open(page, 'm');
    const s = surface(page, 'm');
    expect(await css(s, 'transition-duration')).toContain(`${(await resolveToken(page, T('modal-motion-open-duration'), 'duration')) / 1000}s`);
    expect(await css(s, 'transition-property')).toContain('scale');
    await page.keyboard.press('Escape');
    await open(page, 'd');
    const animation = await surface(page, 'd').evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe('docked-open');
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'm');
    expect(await css(s, 'transition-property')).not.toContain('scale');
    await page.keyboard.press('Escape');
    await open(page, 'd');
    expect(await surface(page, 'd').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });

  test('DTM-35, MOT-7: while a docked picker leaves it takes no pointer — a press where it is still drawn reaches what lies under it, and the pointer on it is not hover', async ({ page }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    // The exit is held open for the whole test: it cannot end while the press is made, however slow the machine.
    await override(page, { [T('docked-motion-close-duration')]: '600s' });
    await open(page, 'd');
    // What lies under it: an element of the page over the whole window, which the top layer stands above.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<div id="under" style="position: fixed; inset: 0"></div>');
      const under = document.getElementById('under')!;
      under.addEventListener('click', () => (under.dataset.pressed = String(Number(under.dataset.pressed ?? 0) + 1)));
    });
    const b = await bounds(surface(page, 'd'));
    const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const hit = () =>
      page.evaluate(({ x, y }) => {
        const at = document.elementFromPoint(x, y);
        return at?.localName === 'tanrei-date-time-picker' ? 'picker' : (at?.id ?? null);
      }, at);
    expect(await hit(), 'open, the picker takes the press').toBe('picker');
    await page.keyboard.press('Escape');
    await expect(surface(page, 'd')).toHaveClass(/\bleaving\b/);
    expect(await surface(page, 'd').evaluate((el) => el.matches(':popover-open')), 'still in the top layer while it leaves').toBe(true);
    expect(await hit(), 'leaving, what lies under it is at its centre').toBe('under');
    await page.mouse.click(at.x, at.y);
    expect(await page.locator('#under').getAttribute('data-pressed'), 'the press reaches what lies under it').toBe('1');
    expect(await surface(page, 'd').evaluate((el) => el.matches(':hover')), 'the pointer on it is not hover').toBe(false);
  });

  test('DTM-35: a modal picker appears from where the appearance starts it — opacity 0 and scale 0.96 under the default system — about its centre over the open motion, and leaves the same way back over the close motion, its last frame leaving no more than the accelerating curve does; where reduced it only fades over sys.motion.role.reduced', async ({ page }) => {
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    const s = surface(page, 'm');
    const drawn = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && !motion.on.includes('::') && ['opacity', 'scale'].includes(motion.name));
    const opening = await sampleFrames(s, () => host(page, 'm').evaluate((el: any) => (el.open = true)), { probe: appearProbe });
    expectAppearStart(opening.frames[0]!, { opacity: 0, scale: 0.96 });
    expect(opening.rest.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1, tx: 0, ty: 0, blur: 0 });
    expectNoFlicker(opening);
    for (const motion of drawn(opening)) {
      expect(motion.duration, motion.name).toBe(await resolveToken(page, T('modal-motion-open-duration'), 'duration'));
      expect(motion.easing, motion.name).toBe(await resolveEasing(page, T('modal-motion-open-easing')));
    }
    // (WebKit reports the scrim's fade as the surface's own — its pseudo-element unnamed — so the properties are counted once each.)
    expect([...new Set(drawn(opening).map((motion) => motion.name))].sort()).toEqual(['opacity', 'scale']);
    // Closed, it is drawn in the top layer until its exit has played, in every engine (MDL-7).
    const closing = await sampleFrames(s, () => host(page, 'm').evaluate((el: any) => (el.open = false)), { probe: appearProbe, elements: false });
    expect(closing.rest.probe).toMatchObject({ opacity: 0, sx: 0.96, sy: 0.96 });
    // (The exit is read from the probe alone: every element of a picker read in every frame is more than a slow machine
    // draws in time.)
    expect([...new Set(drawn(closing).map((motion) => motion.name))].sort()).toEqual(['opacity', 'scale']);
    const exit = await resolveEasing(page, T('modal-motion-close-easing'));
    for (const motion of drawn(closing)) {
      expect(motion.duration, motion.name).toBe(await resolveToken(page, T('modal-motion-close-duration'), 'duration'));
      expect(motion.easing, motion.name).toBe(exit);
    }
    expectExitEnd(closing, { duration: await resolveToken(page, T('modal-motion-close-duration'), 'duration'), easing: bezierOf(exit) });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    const own = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && !motion.on.includes('::') && !['display', 'overlay'].includes(motion.name)).map((motion) => [motion.name, motion.duration]);
    const fading = await sampleFrames(surface(page, 'm'), () => host(page, 'm').evaluate((el: any) => (el.open = true)), { probe: appearProbe, elements: false });
    expectAppearStart(fading.frames[0]!, { opacity: 0, scale: 1 });
    expect(own(fading)).toContainEqual(['opacity', reduced]);
    expect(own(fading).filter(([name]) => name !== 'opacity')).toEqual([]);
  });

  test('DTM-35 (MDL-7, MOT-6, MOT-8): where motion is reduced a modal picker’s scrim fades in with its container, over sys.motion.role.reduced — not over the modal open motion — and closing, only the container fades, the scrim gone at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    expect(await resolveToken(page, T('modal-motion-open-duration'), 'duration')).not.toBe(reduced);
    expect(await resolveToken(page, T('modal-motion-close-duration'), 'duration')).not.toBe(reduced);
    // Every fade on the picker's dialog: the container's and the scrim's (`::backdrop`; WebKit leaves its pseudo-element unnamed).
    const fades = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && motion.name === 'opacity').map((motion) => `${motion.on} ${motion.duration}`);
    const opening = fades(await sampleFrames(surface(page, 'm'), () => host(page, 'm').evaluate((el: any) => (el.open = true)), { probe: appearProbe, elements: false }));
    const closing = fades(await sampleFrames(surface(page, 'm'), () => host(page, 'm').evaluate((el: any) => (el.open = false)), { probe: appearProbe, elements: false }));
    for (const [name, seen, count] of [['opening', opening, 2], ['closing', closing, 1]] as const) {
      expect(seen.length, `${name}: ${seen.join(', ')}`).toBe(count);
      expect(seen.every((fade) => fade.endsWith(` ${reduced}`)), `${name}: ${seen.join(', ')}`).toBe(true);
    }
  });

  test('DTM-35: a modal picker opened at the end of a task that outlasts its open motion appears from the first frame drawn after that task — its surface and its scrim at their start, none of it over before it is drawn', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it, which stands still while the task runs:
    // a picker whose calendar took longer to render than its open motion lasts had its scrim drawn whole in its first
    // frame. The task here is held for longer than the open motion, and that frame is read in its frame callback.
    await mount(page, [modal('m', { value: '2026-09-17' })]);
    const first = await host(page, 'm').evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<unknown> }) => {
      el.open = true;
      await el.updateComplete;
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      const motions = () => dialog.getAnimations({ subtree: true }).filter((animation) => (animation.effect as KeyframeEffect).target === dialog);
      const end = performance.now() + Math.max(0, ...motions().map((animation) => Number(animation.effect!.getComputedTiming().endTime))) + 200;
      while (performance.now() < end);
      return new Promise<{ opacity: number; scale: string; scrim: number; at: string[] }>((resolve) =>
        requestAnimationFrame(() => {
          const style = getComputedStyle(dialog);
          const at = motions().map((animation) => `${(animation as CSSTransition).transitionProperty}${(animation.effect as KeyframeEffect).pseudoElement !== null ? ' (scrim)' : ''} at ${Math.round(Number(animation.currentTime))} ms`);
          resolve({ opacity: Number(style.opacity), scale: style.scale, scrim: Number(getComputedStyle(dialog, '::backdrop').opacity), at });
        }),
      );
    });
    expect(first.at.filter((motion) => !motion.endsWith(' at 0 ms')), 'every motion of the surface and its scrim stands at its start').toEqual([]);
    expect(first.at.some((motion) => motion.includes('(scrim)')), `the scrim fades in: ${first.at.join(', ')}`).toBe(true);
    expect({ opacity: first.opacity, scale: first.scale, scrim: first.scrim }, 'the first frame draws the picker and its scrim where the appearance starts them').toEqual({ opacity: 0, scale: '0.96', scrim: 0 });
    await motionEnded(surface(page, 'm'));
    expect(await surface(page, 'm').evaluate((el) => [Number(getComputedStyle(el).opacity), Number(getComputedStyle(el, '::backdrop').opacity)]), 'and both have come in at rest').toEqual([1, 1]);
  });

  test('DTM-36: in a short window the header and the actions stay and the body scrolls between them; in a narrow one the picker is the window less the margins', async ({ page }) => {
    await mount(page, [opened('v', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'vertical' })], { window: { width: 480, height: 560 } });
    const body = host(page, 'v').locator('.body');
    expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    const [s, a] = [await bounds(surface(page, 'v')), await bounds(host(page, 'v').locator('.actions'))];
    expect(a.y + a.height).toBeLessThanOrEqual(s.y + s.height + 0.5);
    await page.setViewportSize({ width: 320, height: 720 });
    const margin = await resolveToken(page, T('modal-container-margin'));
    await expect.poll(async () => (await bounds(surface(page, 'v'))).width).toBeLessThanOrEqual(320 - 2 * margin + 0.5);
  });

  test('DTM-36: in a window so short that the header and the actions leave the body less than a line, all the parts scroll together — the header scrolls away and the actions come into view — and in a taller one the header and the actions stay again while the body scrolls between them', async ({ page }) => {
    await mount(page, [opened('v', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'vertical' })], { window: { width: 480, height: 560 } });
    const margin = await resolveToken(page, T('modal-container-margin'));
    const read = () =>
      host(page, 'v').evaluate((el) => {
        const root = el.shadowRoot!;
        const surface = root.querySelector<HTMLElement>('.surface')!;
        const body = root.querySelector<HTMLElement>('.body')!;
        return {
          surfaceScrolls: surface.scrollHeight > surface.clientHeight + 0.5,
          bodyScrolls: body.scrollHeight > body.clientHeight + 0.5,
          height: surface.getBoundingClientRect().height,
        };
      });
    // The body scrolls between the header and the actions, which stay.
    expect(await read(), 'a window 560 tall: the body scrolls, the surface does not').toEqual(expect.objectContaining({ surfaceScrolls: false, bodyScrolls: true }));

    await page.setViewportSize({ width: 480, height: 240 });
    await expect.poll(read, 'a window 240 tall: the surface scrolls as one, the body within it does not').toEqual(expect.objectContaining({ surfaceScrolls: true, bodyScrolls: false }));
    expect((await read()).height, 'never taller than the window less the margins').toBeLessThanOrEqual(240 - 2 * margin + 0.5);
    // Scrolled to its end, the header has gone up out of view and the actions stand whole inside the surface.
    await surface(page, 'v').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const [s, h, a] = [await bounds(surface(page, 'v')), await bounds(host(page, 'v').locator('.header')), await bounds(host(page, 'v').locator('.actions'))];
    expect(h.y + h.height, 'the header scrolled away with the rest').toBeLessThanOrEqual(s.y + 0.5);
    expect(a.y, 'the actions inside the surface').toBeGreaterThanOrEqual(s.y - 0.5);
    expect(a.y + a.height, 'the actions inside the surface').toBeLessThanOrEqual(s.y + s.height + 0.5);

    await page.setViewportSize({ width: 480, height: 560 });
    await expect.poll(read, 'a window 560 tall again: the body scrolls, the surface does not').toEqual(expect.objectContaining({ surfaceScrolls: false, bodyScrolls: true }));
    const [s2, h2] = [await bounds(surface(page, 'v')), await bounds(host(page, 'v').locator('.header'))];
    expect(h2.y, 'the header stands at the top again').toBeGreaterThanOrEqual(s2.y - 0.5);
  });

  test('DTM-1, DTM-36: a picker drawn in place (the inline test attribute) takes the room of the box it stands in, not that box less the modal margins: in a box just as wide as its parts, nothing of the dial’s time display is cut', async ({ page }) => {
    await mount(page, [f('m', { open: true, inline: true, mode: 'time', value: '19:30', hourCycle: 'h12', entryMode: 'dial' }), inline('d', { mode: 'time', value: '19:30', hourCycle: 'h12', entryMode: 'dial' })]);
    for (const id of ['m', 'd']) {
      const natural = (await bounds(surface(page, id))).width;
      // The picker in a box exactly as wide as it is drawn (the host draws no box of its own: the surface stands in the box).
      await host(page, id).evaluate((el, width) => {
        const box = document.createElement('div');
        box.style.inlineSize = `${width}px`;
        el.before(box);
        box.append(el);
      }, natural);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const [s, p] = [await bounds(surface(page, id)), await bounds(periodBox(page, id))];
      expect(s.width, `${id}: as wide as its parts`).toBeCloseTo(natural, 0);
      expect(p.x + p.width, `${id}: the period selector ends inside the surface`).toBeLessThanOrEqual(s.x + s.width + 0.5);
      expect(await host(page, id).locator('.body').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${id}: the body does not scroll sideways`).toBe(true);
    }
  });

  /**
   * DTM-36: nothing of a picker is drawn outside its surface — the surface clips what overflows it — and its body does
   * not scroll sideways; the time display, its period included, stays inside the time section, and each selector's
   * value inside its selector.
   */
  async function expectNothingCut(page: P, id: string) {
    const found = await host(page, id).evaluate((el) => {
      const root = el.shadowRoot!;
      const box = (part: Element) => part.getBoundingClientRect();
      const s = box(root.querySelector('.surface')!);
      const inside = (r: DOMRect, o: DOMRect) => r.left >= o.left - 0.5 && r.right <= o.right + 0.5 && r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5;
      const out: string[] = [];
      const parts = '.header, .time > .display .selector, .time > .wheels .wheel, .time > .dial, .range-field, tanrei-calendar, .actions';
      for (const part of root.querySelectorAll(parts)) {
        // Inside the surface sideways; the body scrolls up and down (DTM-36), so only its inline edges are read.
        const r = box(part);
        if (r.left < s.left - 0.5 || r.right > s.right + 0.5) out.push(`${part.className || part.localName} ${r.left.toFixed(1)}–${r.right.toFixed(1)} outside the surface ${s.left.toFixed(1)}–${s.right.toFixed(1)}`);
      }
      // The time display's own box is never wider than the section: what it holds is read, part by part.
      const time = root.querySelector('.time');
      for (const part of time ? root.querySelectorAll('.time > .display .selector, .time > .display .separator') : []) {
        const [r, t] = [box(part), box(time!)];
        if (!inside(r, t)) out.push(`${part.className} ${(part as HTMLElement).dataset.unit ?? ''} ${r.left.toFixed(1)}–${r.right.toFixed(1)} outside the time section ${t.left.toFixed(1)}–${t.right.toFixed(1)}`);
      }
      for (const selector of root.querySelectorAll('.time > .display .selector')) {
        const value = selector.querySelector('.value');
        if (value && !inside(box(value), box(selector))) out.push(`the value of ${(selector as HTMLElement).dataset.unit} cut`);
      }
      const body = root.querySelector('.body') as HTMLElement;
      if (body.scrollWidth > body.clientWidth + 1) out.push(`the body scrolls sideways by ${body.scrollWidth - body.clientWidth}`);
      return out;
    });
    expect(found, `${id}: nothing cut`).toEqual([]);
  }

  test('DTM-36, DTM-21, DTM-32: in a window 320 × 640 — the width WCAG 1.4.10 asks content to work at, which leaves a modal picker less than its 12-hour time display needs — the hour and minute selectors narrow equally, never below the target, while the separator and the period keep their widths: nothing of the time display is cut or outside the time section, in en-US, ja-JP (the period first) and ar (right to left)', async ({ page }) => {
    const window = { width: 320, height: 640 };
    for (const [locale, direction] of [['en-US'], ['ja-JP'], ['ar-EG', 'rtl']] as const) {
      const fixture = opened('t', { mode: 'time', value: '19:30', hourCycle: 'h12', entryMode: 'dial', locale });
      await mount(page, [direction ? { ...fixture, direction } : fixture], { window });
      const [selectorWidth, periodMinimum, target] = [await resolveToken(page, T('selector-container-width')), await resolveToken(page, T('period-container-width')), await resolveToken(page, '--tanrei-sys-target-touch')];
      await expectNothingCut(page, 't');
      const [h, m, p, time] = [await bounds(selector(page, 't', 'hour')), await bounds(selector(page, 't', 'minute')), await bounds(periodBox(page, 't')), await bounds(host(page, 't').locator('.time'))];
      expect(h.width, `${locale}: the hour selector narrowed`).toBeLessThan(selectorWidth - 0.5);
      expect(h.width, `${locale}: the two selectors narrow equally`).toBeCloseTo(m.width, 0);
      expect(p.width, `${locale}: the period keeps its width`).toBeGreaterThanOrEqual(periodMinimum - 0.5);
      for (const [name, b] of [['hour', h], ['minute', m], ['period', p]] as const) expect(Math.min(b.width, b.height), `${locale}: the ${name} at least the touch target`).toBeGreaterThanOrEqual(target - 0.5);
      expect(Math.max(h.x + h.width, m.x + m.width, p.x + p.width), `${locale}: the time display ends inside the time section`).toBeLessThanOrEqual(time.x + time.width + 0.5);
      expect(Math.min(h.x, m.x, p.x), `${locale}: and starts inside it`).toBeGreaterThanOrEqual(time.x - 0.5);
    }
    // Every other time picker of a phone's width: the 24-hour display, the wheels, a range — nothing cut either.
    await mount(page, [
      opened('a', { mode: 'time', value: '19:30', hourCycle: 'h23', entryMode: 'dial' }),
      opened('b', { mode: 'time', value: '07:30', hourCycle: 'h12' }),
      opened('c', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12', entryMode: 'dial' }),
    ], { window });
    for (const id of ['a', 'b', 'c']) await expectNothingCut(page, id);
    // Where there is the room (360), the selectors are their width again.
    await mount(page, [opened('t', { mode: 'time', value: '19:30', hourCycle: 'h12', entryMode: 'dial' })], { window: { width: 360, height: 640 } });
    expect((await bounds(selector(page, 't', 'hour'))).width).toBeCloseTo(await resolveToken(page, T('selector-container-width')), 0);
  });

  test('DTM-9, DTM-36: layout auto in a window 320 or 360 wide and 640 tall — too short for the vertical date-time picker, too narrow for the horizontal one — stays vertical, its body scrolling between the header and the actions: nothing of the calendar or the time section is cut, and the body does not scroll sideways', async ({ page }) => {
    for (const width of [320, 360]) {
      await mount(page, [opened('w', { mode: 'date-time', value: '2026-09-17T19:30', hourCycle: 'h12' }), opened('d', { mode: 'date-time', value: '2026-09-17T19:30', hourCycle: 'h12', entryMode: 'dial' })], { window: { width, height: 640 } });
      for (const id of ['w', 'd']) {
        await expect.poll(() => surface(page, id).getAttribute('data-layout'), `${width}: ${id}`).toBe('vertical');
        expect(await host(page, id).locator('.body').evaluate((el) => el.scrollHeight > el.clientHeight), `${width}: ${id} is too tall for the window`).toBe(true);
        await expectNothingCut(page, id);
      }
    }
  });

  /** DTM-9, DTM-36: the picker stands inside the window on both axes, and nothing of it is cut or scrolls sideways. */
  async function expectReflowed(page: P, id: string, what: string) {
    const [s, window] = [await bounds(surface(page, id)), await page.evaluate(() => ({ width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }))];
    expect(s.x, `${what}: inside the window's start`).toBeGreaterThanOrEqual(-0.5);
    expect(s.x + s.width, `${what}: inside the window's end`).toBeLessThanOrEqual(window.width + 0.5);
    expect(s.y, `${what}: inside the window's top`).toBeGreaterThanOrEqual(-0.5);
    expect(s.y + s.height, `${what}: inside the window's bottom`).toBeLessThanOrEqual(window.height + 0.5);
    await expectNothingCut(page, id);
  }

  test('DTM-9, DTM-36: layout horizontal in a window 320 or 390 wide, where its columns do not fit the surface, draws the vertical layout — nothing overflows the window on either axis, nothing is cut and nothing scrolls sideways (WCAG 1.4.10) — for a date and time and for a time on the dial, in en-US, ja-JP and ar (right to left)', async ({ page }) => {
    for (const width of [320, 390]) {
      for (const [locale, direction] of [['en-US'], ['ja-JP'], ['ar-EG', 'rtl']] as const) {
        const fixtures = [
          opened('h', { mode: 'date-time', layout: 'horizontal', value: '2026-09-17T19:30', hourCycle: 'h12', locale }),
          opened('t', { mode: 'time', layout: 'horizontal', entryMode: 'dial', value: '19:30', hourCycle: 'h12', locale }),
        ];
        await mount(page, fixtures.map((fixture) => (direction ? { ...fixture, direction } : fixture)), { window: { width, height: 640 } });
        for (const id of ['h', 't']) {
          await expect.poll(() => surface(page, id).getAttribute('data-layout'), `${width} ${locale} ${id}`).toBe('vertical');
          await expectReflowed(page, id, `${width} ${locale} ${id}`);
        }
      }
    }
  });

  test('DTM-9: layout horizontal is kept where its columns fit the surface, and decided again as the surface’s room changes: horizontal at 800 wide, vertical at 320, horizontal again at 800', async ({ page }) => {
    await mount(page, [opened('h', { mode: 'date-time', layout: 'horizontal', value: '2026-09-17T19:30', hourCycle: 'h12' })], { window: { width: 800, height: 640 } });
    await expect.poll(() => surface(page, 'h').getAttribute('data-layout')).toBe('horizontal');
    await expectReflowed(page, 'h', '800');
    await page.setViewportSize({ width: 320, height: 640 });
    await expect.poll(() => surface(page, 'h').getAttribute('data-layout')).toBe('vertical');
    await expectReflowed(page, 'h', '320');
    await page.setViewportSize({ width: 800, height: 640 });
    await expect.poll(() => surface(page, 'h').getAttribute('data-layout')).toBe('horizontal');
    await expectReflowed(page, 'h', '800 again');
  });

  test('DTM-9, DTM-41, DTM-2: a docked picker right to left, below an anchor at the window’s right edge, takes the horizontal layout when its layout turns from vertical to horizontal while it is shown — it may take the window’s room, not only the room beside the start edge it stood at — and its start edge stays aligned with the anchor’s', async ({ page }) => {
    await mount(page, [{ ...docked('d', { mode: 'date-time', layout: 'vertical', value: '2026-09-17T19:30', hourCycle: 'h12' }), direction: 'rtl' }], { window: { width: 1280, height: 720 } });
    await rewrite(opener(page, 'd'), (el) => {
      el.style.cssText = 'position: fixed; top: 8px; inset-inline-start: 8px;';
    });
    await open(page, 'd');
    const s = surface(page, 'd');
    // Right to left, the start edge is the right one: the surface's right edge stands at the anchor's.
    const apart = async () => {
      const [a, b] = [await bounds(opener(page, 'd')), await bounds(s)];
      return Math.abs(a.x + a.width - (b.x + b.width));
    };
    await expect.poll(() => s.getAttribute('data-layout')).toBe('vertical');
    expect(await apart(), 'vertical: the start edges aligned').toBeLessThan(0.5);
    const vertical = (await bounds(s)).width;
    for (const [layout, drawn] of [['horizontal', 'horizontal'], ['vertical', 'vertical'], ['auto', 'horizontal']] as const) {
      await rewrite(host(page, 'd'), (el, value) => {
        (el as HTMLElement & { layout: string }).layout = value;
      }, layout);
      await expect.poll(() => s.getAttribute('data-layout'), layout).toBe(drawn);
      await expect.poll(apart, `${layout}: the start edges aligned`).toBeLessThan(0.5);
      if (drawn === 'horizontal') expect((await bounds(s)).width, `${layout}: wider than the vertical layout`).toBeGreaterThan(vertical);
      await expectReflowed(page, 'd', layout);
    }
  });

  test('DTM-9, DTM-36: in a window 320 wide, the horizontal layout’s columns, wider than the body for as long as they are drawn before the vertical layout is taken, are centred no further than the body’s start: every part of them is within the body’s scroll range, in en-US and ar (right to left)', async ({ page }) => {
    for (const [locale, direction] of [['en-US'], ['ar-EG', 'rtl']] as const) {
      const fixture = opened('h', { mode: 'date-time', layout: 'horizontal', value: '2026-09-17T19:30', hourCycle: 'h12', locale });
      await mount(page, [direction ? { ...fixture, direction } : fixture], { window: { width: 320, height: 640 } });
      await expect.poll(() => surface(page, 'h').getAttribute('data-layout'), locale).toBe('vertical');
      // The columns as they stand in the frames before the layout is decided again (a window that has just narrowed).
      const found = await host(page, 'h').evaluate((el) => {
        const root = el.shadowRoot!;
        const s = root.querySelector<HTMLElement>('.surface')!;
        s.dataset.layout = 'horizontal';
        const body = root.querySelector<HTMLElement>('.body')!;
        const b = body.getBoundingClientRect();
        const padding = Number.parseFloat(getComputedStyle(body).paddingInlineStart);
        const parts = [root.querySelector('tanrei-calendar')!, root.querySelector('.time')!].map((p) => p.getBoundingClientRect());
        const rtl = getComputedStyle(body).direction === 'rtl';
        // The scroll range runs from the body's start edge (its padding box) to its end, scrollWidth beyond it.
        const range = rtl ? { left: b.right - body.clientLeft - body.scrollWidth, right: b.right - body.clientLeft } : { left: b.left + body.clientLeft, right: b.left + body.clientLeft + body.scrollWidth };
        const startOfColumns = rtl ? Math.max(...parts.map((p) => p.right)) : Math.min(...parts.map((p) => p.left));
        const out = { overflows: body.scrollWidth > body.clientWidth + 0.5, start: rtl ? b.right - body.clientLeft - padding - startOfColumns : startOfColumns - (b.left + body.clientLeft + padding), within: parts.every((p) => p.left >= range.left - 0.5 && p.right <= range.right + 0.5) };
        s.dataset.layout = 'vertical';
        return out;
      });
      expect(found.overflows, `${locale}: the columns are wider than the body at 320`).toBe(true);
      expect(found.start, `${locale}: the columns begin at the body's start, inside its padding`).toBeCloseTo(0, 0);
      expect(found.within, `${locale}: every part of the columns can be scrolled to`).toBe(true);
    }
  });

  test('DTM-9, DTM-2: a docked picker with layout horizontal in a window 320 wide draws the vertical layout, inside the window on both axes, nothing cut and nothing scrolling sideways, in en-US and ar (right to left)', async ({ page }) => {
    for (const [locale, direction] of [['en-US'], ['ar-EG', 'rtl']] as const) {
      const fixture = docked('d', { mode: 'date-time', layout: 'horizontal', value: '2026-09-17T19:30', hourCycle: 'h12', locale });
      await mount(page, [direction ? { ...fixture, direction } : fixture], { window: { width: 320, height: 640 } });
      await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; top: 8px; inset-inline-start: 16px;'));
      await open(page, 'd');
      await expect.poll(() => surface(page, 'd').getAttribute('data-layout'), locale).toBe('vertical');
      await expectReflowed(page, 'd', `docked ${locale}`);
    }
  });

  // DTM-36's verify: a docked picker below an anchor at the window's start edge, in a window 320 × 640.
  const DOCKED_AT_320: [string, Fixture['props']][] = [
    ['date', { mode: 'date', value: '2026-09-17' }],
    ['date range', { mode: 'date', range: true, start: '2026-09-10', end: '2026-09-16' }],
    ['time, the wheels', { mode: 'time', value: '07:30', hourCycle: 'h12' }],
    ['time, the 12-hour dial', { mode: 'time', value: '19:30', hourCycle: 'h12', entryMode: 'dial' }],
    ['time, the 24-hour dial', { mode: 'time', value: '19:30', hourCycle: 'h23', entryMode: 'dial' }],
    ['date and time', { mode: 'date-time', value: '2026-09-17T19:30', hourCycle: 'h12', layout: 'vertical' }],
  ];
  for (const [what, props] of DOCKED_AT_320) {
    test(`DTM-2, DTM-36: a docked picker (${what}) in a window 320 × 640 stands at least the viewport margin inside each side of the window, and nothing of it is cut, in en-US, ja-JP and ar (right to left)`, async ({ page }) => {
      for (const [locale, direction] of [['en-US'], ['ja-JP'], ['ar-EG', 'rtl']] as const) {
        const fixture = docked('d', { ...props, locale });
        await mount(page, [direction ? { ...fixture, direction } : fixture], { window: { width: 320, height: 640 } });
        await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; top: 8px; inset-inline-start: 8px;'));
        await open(page, 'd');
        const margin = await resolveToken(page, T('docked-viewport-margin'));
        const s = await bounds(surface(page, 'd'));
        const width = await page.evaluate(() => document.documentElement.clientWidth);
        expect(s.x, `${locale}: the start of the window`).toBeGreaterThanOrEqual(margin - 0.5);
        expect(s.x + s.width, `${locale}: the end of the window`).toBeLessThanOrEqual(width - margin + 0.5);
        await expectNothingCut(page, 'd');
      }
    });
  }

  test('DTM-36: a wheel turned on past the end of a docked picker’s body that scrolls, and turned again after a pause, leaves the page behind where it was and the picker open', async ({ page }) => {
    await mount(page, [docked('d', { mode: 'date-time', value: '2026-09-17T19:30', layout: 'vertical' })], { window: { width: 480, height: 420 } });
    await opener(page, 'd').evaluate((el) => ((el as HTMLElement).style.cssText = 'position: fixed; top: 8px; left: 8px;'));
    await open(page, 'd');
    const body = host(page, 'd').locator('.body');
    await expect.poll(() => body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    // In the body's own padding: over the day grid a wheel moves the month (CAL-33), over a time wheel it turns it.
    const b = await bounds(body);
    await expectWheelKeptFromPage(page, body, 'block', { x: b.x + 3, y: b.y + b.height / 2 });
    expect(await surface(page, 'd').evaluate((el) => el.matches(':popover-open'))).toBe(true);
  });

  test('DTM-37: the surface is a (modal) dialog named by label; the entry-mode tabs a tab list with its panel; the period a spin button of two values, not a tab list; the range display a group of two buttons; wheels and selectors are spin buttons, a wheel staying one while a number is typed into it; the dial is hidden; a docked picker’s opener says it opens a dialog and whether it is open', async ({ page }) => {
    await mount(page, [opened('m', { mode: 'time', value: '07:30', label: 'Alarm' })]);
    const s = surface(page, 'm');
    expect(await s.evaluate((el) => el.localName)).toBe('dialog');
    await expect(s).toHaveAttribute('aria-label', 'Alarm');
    await expect(host(page, 'm').locator('#time-panel')).toHaveAttribute('role', 'tabpanel');
    await expect(host(page, 'm').locator('#time-panel')).toHaveAttribute('aria-labelledby', 'entry-wheels');
    await expect.poll(() => tabOf(page, 'm', 'entry-wheels').getAttribute('aria-controls')).toBe('time-panel');
    await expect(tabOf(page, 'm', 'entry-dial')).toHaveAttribute('aria-controls', 'time-panel');
    // The time section is linked to the row as its panel, so the row is a tab list and not the radio group a row
    // without panels is (TAB-42).
    await expect(host(page, 'm').locator('tanrei-tabs [part="tablist"]')).toHaveAttribute('role', 'tablist');
    await expect(host(page, 'm').getByRole('radiogroup')).toHaveCount(0);
    await expect(host(page, 'm').locator('.dial, .rows').first()).toHaveAttribute('aria-hidden', 'true');
    // One tab list and one panel: the entry mode's. The period is a spin button of two values named periodLabel.
    await expect(host(page, 'm').locator('tanrei-tabs')).toHaveCount(1);
    await expect(host(page, 'm').locator('[role="tabpanel"]')).toHaveCount(1);
    await expect(host(page, 'm').locator('#time-panel > .wheels')).toHaveCount(1);
    const spin = (locator: Locator) => locator.evaluate((el) => ['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => el.getAttribute(name)));
    expect(await spin(period(page, 'm'))).toEqual(['spinbutton', 'Period', '0', '1', '0', 'AM']);
    // What the section measures the other mode with is hidden from assistive technology and takes no focus.
    await expect(host(page, 'm').locator('.other-mode')).toHaveAttribute('aria-hidden', 'true');
    expect(await host(page, 'm').locator('.other-mode').evaluate((el) => [...el.querySelectorAll('*')].filter((n) => (n as HTMLElement).tabIndex >= 0 || n.hasAttribute('role')).length)).toBe(0);
    // A wheel stays a spin button while a number is typed into it.
    await wheel(page, 'm', 'hour').focus();
    await page.keyboard.press('1');
    await expect(wheel(page, 'm', 'hour')).toHaveAttribute('role', 'spinbutton');
    await expect(wheel(page, 'm', 'hour')).toHaveAttribute('aria-valuetext', '7 AM');
    // The range display: a group named rangeLabel that holds its two range fields as buttons; the dial and its handle hidden.
    await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12', entryMode: 'dial', rangeLabel: 'Hours' })]);
    const group = host(page, 'r').locator('[role="group"]');
    await expect(group).toHaveAttribute('aria-label', 'Hours');
    expect(await group.locator('button').evaluateAll((els) => els.map((el) => [el.getAttribute('aria-label'), el.getAttribute('aria-pressed')]))).toEqual([['Start, 9:00 AM', 'true'], ['End, 5:30 PM', 'false']]);
    await expect(host(page, 'r').locator('.dial')).toHaveAttribute('aria-hidden', 'true');
    await expect(selector(page, 'r', 'hour')).toHaveAttribute('role', 'spinbutton');
    await expect(period(page, 'r')).toHaveAttribute('role', 'spinbutton');
    await expect(period(page, 'r')).toHaveAttribute('aria-label', 'Period');
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    const a = opener(page, 'd');
    await expect(a).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(a).toHaveAttribute('aria-expanded', 'false');
    await open(page, 'd');
    await expect(a).toHaveAttribute('aria-expanded', 'true');
    await expect(a).toHaveAttribute('aria-controls', (await host(page, 'd').getAttribute('id'))!);
    await expect(surface(page, 'd')).toHaveAttribute('role', 'dialog');
  });

  test('DTM-37: a docked picker’s opener names it by aria-controls while it is open and nothing while it is closed — closed, the picker is a box whose surface is not displayed — and what it names is exposed, the shown dialog in it', async ({ page, browserName }) => {
    await mount(page, [docked('d', { value: '2026-09-17' })]);
    const a = opener(page, 'd');
    await expect(a).toHaveAttribute('aria-expanded', 'false');
    expect(await controlledElements(a)).toBeNull();
    const name = (await a.textContent())!.trim();
    if (browserName === 'chromium') expect(await controlledInTree(page, name, 'button')).toEqual([]);
    await open(page, 'd');
    await expect(a).toHaveAttribute('aria-expanded', 'true');
    expect(await controlledElements(a)).toEqual([{ found: true, role: 'tanrei-date-time-picker', exposed: true }]);
    // What the engine computed: the relation reaches the picker, in the tree.
    if (browserName === 'chromium') expect(await controlledInTree(page, name, 'button')).toMatchObject([{ inTree: true }]);
    await host(page, 'd').evaluate((el) => {
      (el as HTMLElement & { open: boolean }).open = false;
    });
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect(a).toHaveAttribute('aria-expanded', 'false');
    expect(await controlledElements(a)).toBeNull();
  });

  test('DTM-38: names, digits, forms, the separator and the clock come from locale (else the nearest lang)', async ({ page }) => {
    await mount(page, [opened('ja', { mode: 'time', value: '07:30', locale: 'ja-JP', hourCycle: 'h12' }), opened('ar', { mode: 'time', value: '07:30', locale: 'ar-EG', hourCycle: 'h23' }), opened('l', { mode: 'date', value: '2026-09-17', locale: '' })]);
    await expect(wheel(page, 'ja', 'hour')).toHaveAttribute('aria-valuetext', '午前 7');
    await expect(host(page, 'ar').locator('.wheel[data-unit="minute"] .row.on')).toHaveText('٣٠');
    await page.evaluate(() => document.documentElement.setAttribute('lang', 'ja-JP'));
    await host(page, 'l').evaluate((el: any) => el.requestUpdate());
    await expect(headerValue(page, 'l')).toHaveText('9月17日(木)');
  });

  test('DTM-39: right to left mirrors the title row, the columns of the horizontal layout, the side of the time the period stands on (after the minute is at the left), the range display (the start at the right of the dash, each time an isolated run) and the actions — not the order of the hour and the minute, nor the dial, nor a selector’s or the period’s arrow keys, nor the period wheel, nor the order typed digits are read in', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', entryMode: 'dial' })]);
    // Left to right, the period selector is after the minute: at its right.
    expect((await bounds(period(page, 't'))).x).toBeGreaterThan((await bounds(selector(page, 't', 'minute'))).x);
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    await host(page, 't').evaluate((el: any) => el.requestUpdate());
    const [title, tabs] = [await bounds(host(page, 't').locator('.title')), await bounds(tabsRow(page, 't', 'entry'))];
    expect(title.x).toBeGreaterThan(tabs.x);
    // The wheels' tab is still first: at the right.
    expect((await bounds(tabOf(page, 't', 'entry-wheels'))).x).toBeGreaterThan((await bounds(tabOf(page, 't', 'entry-dial'))).x);
    expect((await bounds(selector(page, 't', 'hour'))).x).toBeLessThan((await bounds(selector(page, 't', 'minute'))).x);
    // The period's side follows the layout: after the minute is at the left of the time, period.gap from the hour.
    const [rtlPeriod, rtlHour] = [await bounds(period(page, 't')), await bounds(selector(page, 't', 'hour'))];
    expect(rtlHour.x - (rtlPeriod.x + rtlPeriod.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    // It is still the Tab stop after the minute's, and its arrow keys are not mirrored: each changes it.
    await selector(page, 't', 'minute').focus();
    await tab(page);
    expect(await focused(page)).toBe('selector:period');
    for (const [key, name] of [['ArrowRight', 'PM'], ['ArrowRight', 'AM'], ['ArrowLeft', 'PM'], ['ArrowUp', 'AM'], ['End', 'PM'], ['Home', 'AM']] as const) {
      await page.keyboard.press(key);
      await expect(period(page, 't'), key).toHaveAttribute('aria-valuetext', name);
    }
    expect((await bounds(action(page, 't', 'cancel'))).x).toBeGreaterThan((await bounds(action(page, 't', 'confirm'))).x);
    const three = await bounds(host(page, 't').locator('.face .hours .number').nth(3));
    const dial = await bounds(host(page, 't').locator('.dial'));
    expect(three.x).toBeGreaterThan(dial.x + dial.width / 2);
    // Right Arrow is the next value in every layout direction.
    await selector(page, 't', 'hour').focus();
    await page.keyboard.press('ArrowRight');
    await expect(selector(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '8');
    // Typed digits are read in the order they are typed: 1 2 3 0 is half past twelve.
    await page.keyboard.type('1230');
    await expect(selector(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '12');
    await expect(selector(page, 't', 'minute')).toHaveAttribute('aria-valuenow', '30');
    // The range display, drawn in a right-to-left layout set on an ancestor (the fixture's own way): the start's range
    // field at the right of the dash and the end's at its left; each time an isolated run, written as the locale writes it.
    await page.evaluate(() => document.documentElement.removeAttribute('dir'));
    await mount(page, [{ ...opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' }), direction: 'rtl' }]);
    const [start, dash, end] = [await bounds(field(page, 'r', 'start')), await bounds(host(page, 'r').locator('.range-separator')), await bounds(field(page, 'r', 'end'))];
    expect(start.x).toBeGreaterThan(dash.x + dash.width - 0.5);
    expect(end.x + end.width).toBeLessThan(dash.x + 0.5);
    await expect(field(page, 'r', 'start').locator('bdi')).toHaveText('9:00 AM');
    await expect(field(page, 'r', 'end').locator('bdi')).toHaveText('5:30 PM');
    // The start's is still the first Tab stop, and the wheels are still written left to right.
    expect(await host(page, 'r').locator('.range-field').first().getAttribute('data-end')).toBe('start');
    expect((await bounds(wheelBox(page, 'r', 'hour'))).x).toBeLessThan((await bounds(wheelBox(page, 'r', 'minute'))).x);
    // The period wheel at the left of the hour, period.gap away; its two names one above the other, before noon on top.
    const [wheelPeriod, wheelHour] = [await bounds(periodBox(page, 'r')), await bounds(wheelBox(page, 'r', 'hour'))];
    expect(wheelHour.x - (wheelPeriod.x + wheelPeriod.width)).toBeCloseTo(await resolveToken(page, T('period-gap')), 0);
    const rows = periodBox(page, 'r').locator('.row');
    await expect(rows).toHaveText(['AM', 'PM']);
    expect((await bounds(rows.nth(0))).y).toBeLessThan((await bounds(rows.nth(1))).y);
    // The columns of the horizontal layout: the dial at the left of the time display.
    await mount(page, [{ ...opened('h', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial', layout: 'horizontal' }), direction: 'rtl' }], { window: { width: 800, height: 640 } });
    expect((await bounds(host(page, 'h').locator('.dial'))).x).toBeLessThan((await bounds(shownRow(page, 'h', 'display'))).x);
  });

  test('DTM-39, BTN-5: right to left, the hour and the minute, still left to right, each keep their hit area centred on them — a press in the gap nearer the minute never goes to the hour', async ({ page }) => {
    await mount(page, [{ ...opened('t', { mode: 'time', value: '07:30', entryMode: 'dial' }), direction: 'rtl' }]);
    const [hour, minute] = [selector(page, 't', 'hour'), selector(page, 't', 'minute')];
    const [h, m] = [await bounds(hour), await bounds(minute)];
    expect(h.x + h.width).toBeLessThan(m.x);
    await minute.click();
    await expect(minute).toHaveClass(/selected/);
    // A selector is at least the target in the default system, so its hit area is its box: the hour's stops at its own
    // inline end, and nothing of it lies in the gap to the minute (it lay a half selector toward the minute when its
    // centring followed the picker's direction rather than its own).
    await page.mouse.click(m.x - 2, m.y + m.height / 2);
    await expect(minute).toHaveClass(/selected/);
    await expect(hour).not.toHaveClass(/selected/);
    await page.mouse.click(h.x + h.width - 2, h.y + h.height / 2);
    await expect(hour).toHaveClass(/selected/);
  });

  test('DTM-40:unknown values of the closed props behave as the default and are reported; malformed values, value with a range, a date-time end before its start and min after max are ignored and reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [
      opened('a', { presentation: 'sheet', mode: 'week', hourCycle: 'h24', entryMode: 'text', unit: 'second', layout: 'grid', startView: 'decade', firstDayOfWeek: 'someday', value: '17/09/2026' }),
      opened('b', { mode: 'date-time', range: true, value: '2026-09-17T10:00', start: '2026-09-10T09:00', end: '2026-09-01T09:00', min: '2026-10-01', max: '2026-09-01' }),
    ]);
    expect(await surface(page, 'a').evaluate((el) => el.localName)).toBe('dialog');
    for (const text of ['presentation "sheet"', 'mode "week"', 'hourCycle "h24"', 'entryMode "text"', 'unit "second"', 'layout "grid"', 'startView "decade"', 'firstDayOfWeek "someday"', 'value "17/09/2026"', 'value "2026-09-17T10:00" is set while range', 'end "2026-09-01T09:00" is before start', 'min "2026-10-01" is after max'])
      expect(seen.some((w) => w.includes(text) && w.includes('DTM-40')), text).toBe(true);
  });

  test('DTM-48, DTM-10, DTM-37: the picker has no words of its own — without them Cancel and OK are icon-only Buttons with close and check, of the same variant and size in the same place, that still cancel and confirm; the title row draws no words and keeps its height, and the surface has no name; a date not chosen draws nothing in a header as tall; the hour’s, the minute’s and the period’s names are the locale’s own; each missing word is reported once, naming the prop', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [opened('worded-date', {}), wordless('bare-date', { open: true })], { window: { width: 800, height: 900 } });
    // A date not chosen yet, with no dateLabel: nothing is drawn there, and the header is as tall as with the word.
    await expect(host(page, 'worded-date').locator('.placeholder')).toHaveText('Date');
    expect(((await host(page, 'bare-date').locator('.placeholder').textContent()) ?? '').replace(/\u200b/g, '')).toBe('');
    expect((await bounds(host(page, 'bare-date').locator('.header'))).height).toBeCloseTo((await bounds(host(page, 'worded-date').locator('.header'))).height, 0);
    // The title: no words, the same height, and a surface without a name (DTM-10, DTM-37).
    expect(((await host(page, 'bare-date').locator('.title').textContent()) ?? '').replace(/\u200b/g, '')).toBe('');
    expect((await bounds(host(page, 'bare-date').locator('.title-row'))).height).toBeCloseTo((await bounds(host(page, 'worded-date').locator('.title-row'))).height, 0);
    expect(await surface(page, 'bare-date').getAttribute('aria-label')).toBeNull();
    await expect(surface(page, 'worded-date')).toHaveAttribute('aria-label', 'Select date');
    // The time picker, opened as a person opens it.
    await mount(page, [modal('worded', { mode: 'time', value: '19:30' }), wordless('bare', { mode: 'time', value: '19:30', presentation: 'modal' })], { window: { width: 800, height: 900 } });
    await open(page, 'worded');
    const places = async (id: string) => ({ cancel: await bounds(action(page, id, 'cancel')), confirm: await bounds(action(page, id, 'confirm')), look: await action(page, id, 'confirm').evaluate((el) => [el.getAttribute('variant'), el.getAttribute('size')]) });
    const worded = await places('worded');
    await action(page, 'worded', 'cancel').click();
    await open(page, 'bare');
    // Two icon-only Buttons: the glyphs close and check, no words, no name.
    for (const [name, glyph] of [['cancel', 'close'], ['confirm', 'check']] as const) {
      const button = action(page, 'bare', name);
      await expect(button).toBeVisible();
      expect(await button.evaluate((el) => [el.querySelector('[slot="icon"]')?.textContent, [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent!.trim()).join(''), el.getAttribute('label'), el.shadowRoot!.querySelector('button')!.getAttribute('aria-label')]), name).toEqual([glyph, '', null, null]);
    }
    // The same variant and size, in the same place: the same order, row and height.
    const bare = await places('bare');
    expect(bare.look).toEqual(worded.look);
    expect(bare.cancel.x).toBeLessThan(bare.confirm.x);
    expect(bare.cancel.height).toBeCloseTo(worded.cancel.height, 0);
    expect(bare.cancel.y).toBeCloseTo(worded.cancel.y, 0);
    expect(bare.confirm.x + bare.confirm.width).toBeCloseTo(worded.confirm.x + worded.confirm.width, 0);
    // The hour's, the minute's and the period's names are the platform's, in the picker's locale.
    const names = await page.evaluate(() => ['hour', 'minute', 'dayPeriod'].map((field) => new (Intl as any).DisplayNames('en-US', { type: 'dateTimeField' }).of(field)));
    await expect(wheel(page, 'bare', 'hour')).toHaveAttribute('aria-label', names[0]);
    await expect(wheel(page, 'bare', 'minute')).toHaveAttribute('aria-label', names[1]);
    await expect(period(page, 'bare')).toHaveAttribute('aria-label', names[2]);
    // The entry-mode tabs are drawn and work, without names.
    await expect(tabsRow(page, 'bare')).toHaveAttribute('label', '');
    await expect(tabOf(page, 'bare', 'entry-dial')).toHaveAttribute('label', '');
    // They still cancel and confirm.
    await action(page, 'bare', 'confirm').click();
    expect((await log(page)).at(-1)).toBe('close:confirm');
    await open(page, 'bare');
    await action(page, 'bare', 'cancel').click();
    expect((await log(page)).at(-1)).toBe('close:cancel');
    // Reported: each word once for the page, naming the prop; `label`, the instance's alone, for each picker.
    for (const [key, attribute] of [['cancelLabel', 'cancel-label'], ['confirmLabel', 'confirm-label'], ['dateLabel', 'date-label'], ['wheelsLabel', 'wheels-label'], ['dialLabel', 'dial-label'], ['entryModeLabel', 'entry-mode-label']]) {
      await expect.poll(() => seen.filter((w) => w.includes('DTM-48') && w.includes(`no ${key}`)).length, key).toBe(1);
      expect(seen.find((w) => w.includes('DTM-48') && w.includes(`no ${key}`)), key).toContain(`${attribute} is empty`);
    }
    expect(seen.filter((w) => w.includes('DTM-48') && w.includes('label is empty, so the title row draws no words'))).toHaveLength(2);
    // The hour, the minute and the period had the platform's names: they are not missing.
    expect(await missingWords(page)).toEqual(['cancelLabel', 'confirmLabel', 'dateLabel', 'dialLabel', 'entryModeLabel', 'nextMonthLabel', 'previousMonthLabel', 'wheelsLabel']);
    // The product's words, set once: every word is drawn and exposed, at once.
    await setWords(page, WORDS);
    await open(page, 'bare');
    await expect(action(page, 'bare', 'cancel')).toHaveText('Cancel');
    await expect(action(page, 'bare', 'confirm')).toHaveText('OK');
    await expect(action(page, 'bare', 'cancel').locator('[slot="icon"]')).toHaveCount(0);
    await expect(wheel(page, 'bare', 'hour')).toHaveAttribute('aria-label', 'Hour');
    await expect(period(page, 'bare')).toHaveAttribute('aria-label', 'Period');
    await expect(tabsRow(page, 'bare')).toHaveAttribute('label', 'Time input');
    await expect(tabOf(page, 'bare', 'entry-wheels')).toHaveAttribute('label', 'Wheels');
    // `label` is the instance's alone: the product's words hold no title.
    expect(await surface(page, 'bare').getAttribute('aria-label')).toBeNull();
    expect(await missingWords(page)).toEqual([]);
    // An instance's own prop wins.
    await host(page, 'bare').evaluate((el: any) => Object.assign(el, { confirmLabel: 'Done', hourLabel: 'Hours', label: 'Meeting time' }));
    await expect(action(page, 'bare', 'confirm')).toHaveText('Done');
    await expect(wheel(page, 'bare', 'hour')).toHaveAttribute('aria-label', 'Hours');
    await expect(surface(page, 'bare')).toHaveAttribute('aria-label', 'Meeting time');
    await expect(host(page, 'bare').locator('.title')).toHaveText('Meeting time');
  });

  test('DTM-48: without nextDayLabel an overnight range draws “+1” in the locale’s digits after the end’s time, and without rangeErrorText the error line draws no words and keeps its height while OK stays disabled; the range’s fields and its group are still drawn and work without their names', async ({ page }) => {
    const seen = warnings(page);
    await mount(
      page,
      [
        wordless('night', { open: true, mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h23' }),
        wordless('night-ar', { open: true, mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h23', locale: 'ar-EG' }),
        wordless('night-own', { open: true, mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h23', nextDayLabel: 'tomorrow', startLabel: 'From', endLabel: 'To' }),
      ],
      { window: { width: 800, height: 900 } },
    );
    // "+1": a mark, in the locale's digits — drawn after the time and part of the field's name.
    await expect(field(page, 'night', 'end')).toHaveText('06:00 +1');
    await expect(field(page, 'night', 'end')).toHaveAttribute('aria-label', '06:00 +1');
    await expect(field(page, 'night', 'start')).toHaveAttribute('aria-label', '22:00');
    const one = await page.evaluate(() => new Intl.NumberFormat('ar-EG').format(1));
    expect((await field(page, 'night-ar', 'end').textContent())!.trim().endsWith(`+${one}`)).toBe(true);
    // The range display is a group without a name; its fields still choose the end the time section sets.
    expect(await host(page, 'night').locator('.range-display').evaluate((el) => [el.getAttribute('role'), el.getAttribute('aria-label')])).toEqual(['group', null]);
    // (Five modal pickers are open at once, the fixtures' way: the press is given to the field itself.)
    await field(page, 'night', 'end').evaluate((el: HTMLElement) => el.click());
    await expect(field(page, 'night', 'end')).toHaveAttribute('aria-pressed', 'true');
    // An instance's own words.
    await expect(field(page, 'night-own', 'end')).toHaveText('06:00 tomorrow');
    await expect(field(page, 'night-own', 'end')).toHaveAttribute('aria-label', 'To, 06:00 tomorrow');
    // Reported once each, naming the prop.
    const reportedOnce = async (pairs: string[][]) => {
      for (const [key, attribute] of pairs) {
        await expect.poll(() => seen.filter((w) => w.includes(`no ${key}`)).length, key).toBe(1);
        expect(seen.find((w) => w.includes(`no ${key}`)), key).toContain(`${attribute} is empty`);
      }
    };
    await reportedOnce([['nextDayLabel', 'next-day-label'], ['rangeLabel', 'range-label'], ['startLabel', 'start-label'], ['endLabel', 'end-label']]);
    // The product's words, set once; an instance's own prop wins.
    await setWords(page, WORDS);
    await expect(field(page, 'night', 'end')).toHaveText('06:00 next day');
    await expect(field(page, 'night', 'end')).toHaveAttribute('aria-label', 'End, 06:00 next day');
    await expect(host(page, 'night').locator('.range-display')).toHaveAttribute('aria-label', 'Range');
    await expect(field(page, 'night-own', 'end')).toHaveAttribute('aria-label', 'To, 06:00 tomorrow');
    await setWords(page, Object.fromEntries(Object.keys(WORDS).map((key) => [key, ''])));

    // The error line (DTM-33): a date-time range whose end is set before its start, by the wheels, in a picker without words.
    await mount(page, [wordless('dt', { presentation: 'modal', mode: 'date-time', range: true, layout: 'horizontal', hourCycle: 'h23', label: 'Stay' })], { window: { width: 800, height: 640 } });
    await open(page, 'dt');
    await day(page, 'dt', '2026-09-10').click();
    await day(page, 'dt', '2026-09-10').click();
    for (const [end, hours] of [['start', 17], ['end', 9]] as const) {
      await field(page, 'dt', end).click();
      await wheel(page, 'dt', 'hour').focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < hours; i++) await page.keyboard.press('ArrowUp');
      await wheel(page, 'dt', 'minute').focus();
      await page.keyboard.press('Home');
    }
    await expect(field(page, 'dt', 'start')).toHaveText('17:00');
    await expect(field(page, 'dt', 'end')).toHaveText('09:00');
    // Its other answers stand: the line is there and keeps a line's height, it describes the end's field, and OK is disabled.
    const error = host(page, 'dt').locator('.error');
    await expect(error).toHaveCount(1);
    expect(((await error.textContent()) ?? '').replace(/\u200b/g, '')).toBe('');
    const wordlessHeight = (await bounds(error)).height;
    expect(wordlessHeight).toBeGreaterThan(0);
    await expect(field(page, 'dt', 'end')).toHaveAttribute('aria-describedby', 'range-error');
    expect(await action(page, 'dt', 'confirm').evaluate((el: any) => el.disabled)).toBe(true);
    await reportedOnce([['rangeErrorText', 'range-error-text']]);
    // With the product's words the line says them, at the same height.
    await setWords(page, WORDS);
    await expect(error).toHaveText('End must be after start');
    expect((await bounds(error)).height).toBeCloseTo(wordlessHeight, 0);
  });
});

test.describe('the range fields and typed entries', () => {
  const time = (page: P, id: string) => Promise.all([now(wheel(page, id, 'hour')), now(wheel(page, id, 'minute'))]);
  const pending = async (page: P, id: string) => `${await wheel(page, id, 'hour').getAttribute('aria-valuetext')}:${await wheel(page, id, 'minute').getAttribute('aria-valuetext')}`;
  /** Types on the hour wheel of a fresh picker at `value`, and returns the pending time as the wheels expose it. */
  const typed = async (page: P, keys: string, props: Fixture['props']) => {
    await mount(page, [opened('t', { mode: 'time', ...props })]);
    await wheel(page, 't', 'hour').focus();
    await page.keyboard.type(keys);
    // What is left of an entry in progress is kept by Enter.
    await page.keyboard.press('Enter');
    return pending(page, 't');
  };

  test('DTM-42: a press, Enter or Space on a range field that is not selected selects it — the wheels, the time display, the period and the dial show its end’s time — keeping focus, changing no time and emitting nothing; the selected one does nothing; each is its own Tab stop, the start’s first, and focus alone selects none; each is a button named startLabel or endLabel and its time, with its pressed state', async ({ page }) => {
    await mount(page, [modal('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    await open(page, 'r');
    const [start, end] = [field(page, 'r', 'start'), field(page, 'r', 'end')];
    const names = () => host(page, 'r').locator('.range-field').evaluateAll((els) => els.map((el) => `${el.localName}:${el.getAttribute('aria-label')}:${el.getAttribute('aria-pressed')}`));
    expect(await names()).toEqual(['button:Start, 9:00 AM:true', 'button:End, 5:30 PM:false']);
    // By pointer.
    await end.click();
    expect(await names()).toEqual(['button:Start, 9:00 AM:false', 'button:End, 5:30 PM:true']);
    expect(await time(page, 'r')).toEqual([5, 30]);
    await expect(period(page, 'r')).toHaveAttribute('aria-valuetext', 'PM');
    // The selected one activated: nothing changes.
    await end.click();
    expect(await names()).toEqual(['button:Start, 9:00 AM:false', 'button:End, 5:30 PM:true']);
    // By Enter, and by Space; focus stays on the field.
    await start.focus();
    expect(await names()).toEqual(['button:Start, 9:00 AM:false', 'button:End, 5:30 PM:true']);
    await page.keyboard.press('Enter');
    expect(await names()).toEqual(['button:Start, 9:00 AM:true', 'button:End, 5:30 PM:false']);
    expect(await time(page, 'r')).toEqual([9, 0]);
    expect(await focused(page)).toBe('field:start');
    await end.focus();
    await page.keyboard.press('Space');
    expect(await names()).toEqual(['button:Start, 9:00 AM:false', 'button:End, 5:30 PM:true']);
    expect(await focused(page)).toBe('field:end');
    await start.focus();
    await page.keyboard.press('Space');
    // Each its own Tab stop, the start's before the end's; focus alone selects none: Tab passes the end's field on its
    // way to the wheels without changing which end they set.
    await tab(page);
    expect(await focused(page)).toBe('field:end');
    await tab(page);
    expect(await focused(page)).toBe('wheel:hour');
    expect(await names()).toEqual(['button:Start, 9:00 AM:true', 'button:End, 5:30 PM:false']);
    expect(await time(page, 'r')).toEqual([9, 0]);
    // Selecting ends a typed entry first, keeping what it read — on the end it was typed for.
    await page.keyboard.press('1');
    await end.click();
    await expect(start).toHaveText('1:00 AM');
    await expect(end).toHaveText('5:30 PM');
    expect(await time(page, 'r')).toEqual([5, 30]);
    // The dial mode: the time display and the dial show the selected end, the dial keeping the unit it shows.
    await tabOf(page, 'r', 'entry-dial').click();
    await selector(page, 'r', 'minute').focus();
    await start.click();
    await expect(selector(page, 'r', 'hour')).toHaveAttribute('aria-valuetext', '1 AM');
    await expect(periodName(page, 'r')).toHaveText('AM');
    await expect(selector(page, 'r', 'minute')).toHaveClass(/selected/);
    await expect(host(page, 'r').locator('.face .numbers.minutes')).not.toHaveClass(/faded/);
    // Nothing was emitted, and no pending time changed but the one typed.
    expect(await log(page)).toEqual([]);
    // The names follow the props; an overnight end says so.
    await host(page, 'r').evaluate((el: any) => ((el.startLabel = 'From'), (el.endLabel = 'Until')));
    expect(await names()).toEqual(['button:From, 1:00 AM:true', 'button:Until, 5:30 PM:false']);
    await mount(page, [opened('n', { mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h12' })]);
    await expect(field(page, 'n', 'end')).toHaveAttribute('aria-label', 'End, 6:00 AM next day');
  });

  test('DTM-43: a press on a wheel’s middle row that ends without a drag, or a digit typed while it has focus, begins a typed entry — the wheel focused, its input taking text with the number keyboard, still a spin button, its selection container, value and outline the selected selector’s — the value left shown; Tab and opening begin none; a drag from the middle row begins none', async ({ page }) => {
    await mount(page, [modal('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })], { system: 'acme', systemCss: await acmeSystemCss() });
    await open(page, 't');
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const [h, m] = [wheel(page, 't', 'hour'), wheel(page, 't', 'minute')];
    const ground = wheelBox(page, 't', 'hour').locator('.ground');
    const resting = [await css(ground, 'background-color'), await css(ground, 'box-shadow')];
    // Opened (DTM-3): the hour wheel has focus, and no entry has begun — read-only, so no on-screen keyboard.
    expect(await focused(page)).toBe('wheel:hour');
    expect(await h.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(true);
    await expect(wheelBox(page, 't', 'hour')).not.toHaveClass(/typing/);
    // Tab to the minute wheel: none either.
    await tab(page);
    expect(await focused(page)).toBe('wheel:minute');
    expect(await m.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(true);
    await expect(wheelBox(page, 't', 'minute')).not.toHaveClass(/typing/);
    // A press on the hour wheel's middle row, released where it began.
    const box = await bounds(wheelBox(page, 't', 'hour'));
    const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.click(cx, cy);
    await page.mouse.move(0, 0);
    // The focused element, its input mode and its role (DTM-43's verify).
    expect(await focused(page)).toBe('wheel:hour');
    expect(await h.evaluate((el: HTMLInputElement) => [el.localName, el.inputMode, el.getAttribute('role'), el.readOnly])).toEqual(['input', 'numeric', 'spinbutton', false]);
    await expect(h).toHaveAttribute('aria-valuetext', '7 AM');
    // The wheel's container, the value on it and its outline: the selected selector's tokens.
    await expect(wheelBox(page, 't', 'hour')).toHaveClass(/typing/);
    expect(await css(ground, 'background-color')).toBe(await resolveColor(page, T('selected-selector-container-color')));
    expect(await css(ground, 'box-shadow')).toBe(`${await resolveColor(page, T('selected-selector-outline-color'))} 0px 0px 0px ${await resolveToken(page, T('selected-selector-outline-width'))}px inset`);
    const on = host(page, 't').locator('.wheel[data-unit="hour"] .row.on');
    expect(await css(on, 'color')).toBe(await resolveColor(page, T('selected-selector-label-color')));
    expect([await css(ground, 'background-color'), await css(ground, 'box-shadow')]).not.toEqual(resting);
    // The value stays shown, as the text the first digit replaces; the rows above and below stay.
    await expect(on).toHaveText('7');
    await expect(on).toBeVisible();
    await expect(h).toHaveValue('');
    await expect(host(page, 't').locator('.wheel[data-unit="hour"] .row:not(.on)').first()).toBeVisible();
    // The other wheel keeps its look. The change between the two looks runs over the state motion (DTM-27).
    await expect(wheelBox(page, 't', 'minute')).not.toHaveClass(/typing/);
    await override(page, { [T('motion-state-duration')]: '' });
    expect(await css(ground, 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-state-duration'), 'duration')) / 1000}s`);
    // A press on a row above or below still settles it — and ends the entry.
    const row = (await bounds(on)).height;
    await page.mouse.click(cx, cy + row);
    await expect.poll(() => now(h)).toBe(8);
    await expect(wheelBox(page, 't', 'hour')).not.toHaveClass(/typing/);
    expect(await h.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(true);
    // A drag from the middle row begins none: past the slop it moves the rows.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - row, { steps: 4 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect.poll(() => now(h)).toBe(9);
    await expect(wheelBox(page, 't', 'hour')).not.toHaveClass(/typing/);
    expect(await h.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(true);
    // Within the slop it is still a press: an entry.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 5);
    await page.mouse.up();
    await expect(wheelBox(page, 't', 'hour')).toHaveClass(/typing/);
    expect(await now(h)).toBe(9);
    await page.keyboard.press('Escape');
    // A digit typed while the wheel has focus begins one too.
    await m.focus();
    await page.keyboard.press('4');
    await expect(wheelBox(page, 't', 'minute')).toHaveClass(/typing/);
    expect(await m.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(false);
    // Under a joined span it is the wheel's own part of the container that is drawn so.
    await override(page, { [T('wheel-selection-span')]: 'joined', [T('motion-state-duration')]: '0ms' });
    expect(await css(wheelBox(page, 't', 'minute').locator('.ground'), 'background-color')).toBe(await resolveColor(page, T('selected-selector-container-color')));
    expect((await bounds(wheelBox(page, 't', 'minute').locator('.ground'))).width).toBeCloseTo((await bounds(wheelBox(page, 't', 'minute'))).width, 0);
    expect(await isOpen(page, 't')).toBe(true);
  });

  test('DTM-20, DTM-44: focus that typing moves on to the minute wheel is keyboard focus — the ring around its selection container, in the focus color, though a press had put focus on the hour without one; the hour, left, shows none', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const [h, m] = [wheelBox(page, 't', 'hour'), wheelBox(page, 't', 'minute')];
    const ringOf = (box: Locator) => css(box.locator('.ring'), 'outline-style');
    // A press on the hour wheel's middle row: focus by pointer — an entry (DTM-43), and no ring.
    const box = await bounds(h);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(0, 0);
    expect(await focused(page)).toBe('wheel:hour');
    await expect(h).toHaveClass(/typing/);
    expect(await ringOf(h)).toBe('none');
    // Two digits end the hour's entry and move focus to the minute wheel, which waits for the next digit (no entry yet).
    await page.keyboard.press('0');
    await page.keyboard.press('9');
    expect(await focused(page)).toBe('wheel:minute');
    await expect(m).not.toHaveClass(/typing/);
    // The wheel that now has focus says so: the ring, around its selection container, in the focus color, not animated.
    await expect.poll(() => ringOf(m)).toBe('solid');
    expect(await css(m.locator('.ring'), 'outline-color')).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
    expect(await px(m.locator('.ring'), 'outline-width')).toBe(await resolveToken(page, '--tanrei-sys-focus-outer-width'));
    expect(await css(m.locator('.ring'), 'transition-property')).not.toContain('outline');
    const [r, g] = [await bounds(m.locator('.ring')), await bounds(m.locator('.ground'))];
    expect([r.x, r.y, r.width, r.height].map(Math.round)).toEqual([g.x, g.y, g.width, g.height].map(Math.round));
    // The hour wheel, left, shows neither its entry nor a ring.
    await expect(h).not.toHaveClass(/typing/);
    expect(await ringOf(h)).toBe('none');
    // It is drawn: the ring's edge is the focus color on the page, where the hour's is not.
    const edge = async (wheelLocator: Locator) => {
      const b = await bounds(wheelLocator.locator('.ring'));
      const width = await resolveToken(page, '--tanrei-sys-focus-outer-width');
      const shot = await page.screenshot({ clip: { x: b.x + width / 2 - 0.5, y: b.y + b.height / 2 - 0.5, width: 1, height: 1 }, scale: 'css' });
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
        canvas.drawImage(image, 0, 0);
        return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      }, shot.toString('base64'));
    };
    const focusColor = (await resolveColor(page, '--tanrei-sys-color-focus-ring')).match(/\d+/g)!.slice(0, 3).map(Number);
    const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 12);
    expect(near(await edge(m), focusColor)).toBe(true);
    expect(near(await edge(h), focusColor)).toBe(false);
    // The next digits are the minute's entry; when it ends the minute wheel still has focus, and still shows it.
    await page.keyboard.press('4');
    await expect(m).toHaveClass(/typing/);
    expect(await ringOf(m)).toBe('solid');
    await page.keyboard.press('5');
    await expect(m).not.toHaveClass(/typing/);
    expect(await focused(page)).toBe('wheel:minute');
    expect(await ringOf(m)).toBe('solid');
    expect([await now(wheel(page, 't', 'hour')), await now(wheel(page, 't', 'minute'))]).toEqual([9, 45]);
    // Focus leaving takes the ring with it.
    await wheel(page, 't', 'minute').evaluate((el) => (el as HTMLElement).blur());
    expect(await ringOf(m)).toBe('none');
  });

  test('DTM-20, DTM-43, DTM-45: a wheel reached by a press and then worked by the keyboard holds keyboard focus — the ring once a key has moved it or ended its entry; a press alone shows none', async ({ page }) => {
    await mount(page, [opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const m = wheelBox(page, 't', 'minute');
    const ringOf = () => css(m.locator('.ring'), 'outline-style');
    const box = await bounds(m);
    const pressMiddle = async () => {
      await wheel(page, 't', 'minute').evaluate((el) => (el as HTMLElement).blur());
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.move(0, 0);
      expect(await focused(page)).toBe('wheel:minute');
      await expect(m).toHaveClass(/typing/);
      expect(await ringOf()).toBe('none');
    };
    // Arrival by a press, then two digits: the entry ends (DTM-45), focus stays, and the wheel shows it.
    await pressMiddle();
    await page.keyboard.press('1');
    await page.keyboard.press('5');
    await expect(m).not.toHaveClass(/typing/);
    expect(await focused(page)).toBe('wheel:minute');
    await expect.poll(ringOf).toBe('solid');
    expect(await now(wheel(page, 't', 'minute'))).toBe(15);
    // … then Enter, Escape and an arrow key, each of which ends the entry the press began.
    for (const key of ['Enter', 'Escape', 'ArrowUp']) {
      await pressMiddle();
      await page.keyboard.press(key);
      await expect(m).not.toHaveClass(/typing/);
      expect(await focused(page)).toBe('wheel:minute');
      await expect.poll(ringOf).toBe('solid');
    }
    expect(await now(wheel(page, 't', 'minute'))).toBe(16);
    expect(await isOpen(page, 't')).toBe(true);
  });

  test('DTM-20, DTM-39, DTM-44: the minute wheel shows the ring after the hour’s entry moves on to it in every form with wheels — time and date-time, a range, docked and modal, a joined selection container, right to left', async ({ page }) => {
    const forms: { fixture: Fixture; window?: { width: number; height: number }; joined?: boolean }[] = [
      { fixture: opened('t', { mode: 'time', value: '07:30', hourCycle: 'h23' }) },
      { fixture: opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' }), joined: true },
      { fixture: opened('t', { mode: 'date-time', value: '2026-09-17T19:30', hourCycle: 'h12' }), window: { width: 800, height: 900 } },
      { fixture: opened('t', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' }) },
      { fixture: opened('t', { mode: 'date-time', range: true, start: '2026-09-17T09:00', end: '2026-09-18T17:30', hourCycle: 'h12' }), window: { width: 800, height: 900 } },
      { fixture: inline('t', { mode: 'time', value: '07:30', hourCycle: 'h12' }) },
      { fixture: inline('t', { mode: 'date-time', value: '2026-09-17T19:30', hourCycle: 'h12' }), window: { width: 800, height: 900 } },
      { fixture: { ...opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12' }), direction: 'rtl' } },
      { fixture: { ...opened('t', { mode: 'time', value: '07:30', hourCycle: 'h12', locale: 'ar-EG' }), direction: 'rtl' } },
    ];
    for (const { fixture, window, joined } of forms) {
      await mount(page, [fixture], window ? { window } : {});
      if (joined) await override(page, { [T('wheel-selection-span')]: 'joined' });
      const [h, m] = [wheelBox(page, 't', 'hour'), wheelBox(page, 't', 'minute')];
      await h.scrollIntoViewIfNeeded();
      const box = await bounds(h);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.move(0, 0);
      expect(await focused(page), JSON.stringify(fixture)).toBe('wheel:hour');
      expect(await css(h.locator('.ring'), 'outline-style')).toBe('none');
      await page.keyboard.press('0');
      await page.keyboard.press('9');
      expect(await focused(page), JSON.stringify(fixture)).toBe('wheel:minute');
      await expect.poll(() => css(m.locator('.ring'), 'outline-style'), JSON.stringify(fixture)).toBe('solid');
      expect(await css(m.locator('.ring'), 'outline-color')).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
      expect(await css(h.locator('.ring'), 'outline-style')).toBe('none');
      // Around the minute wheel's own part, wherever the layout direction puts the period: the digits stay left to right.
      const [r, w] = [await bounds(m.locator('.ring')), await bounds(m)];
      expect(Math.round(r.x)).toBe(Math.round(w.x));
      expect(Math.round(r.width)).toBe(Math.round(w.width));
      expect((await bounds(h)).x).toBeLessThan(w.x);
      if (joined) await override(page, { [T('wheel-selection-span')]: '' });
    }
  });

  test('DTM-44: digits, ASCII or the locale’s, are shown on the middle row in place of the value; a second digit joins the first where the two make a value, else the hour ends with the first and the second begins the minute; an entry ends by two digits or one that none could join, an hour’s moving focus to the minute wheel, as the separator does; Backspace removes the last digit; other characters are ignored, pasted text is read in order, and the period never changes', async ({ page }) => {
    test.setTimeout(120_000);
    const h12 = { value: '09:15', hourCycle: 'h12' };
    const h23 = { value: '09:15', hourCycle: 'h23' };
    // DTM-44's verify, with the 12-hour clock…
    expect(await typed(page, '730', h12)).toBe('7 AM:30');
    expect(await typed(page, '0730', h12)).toBe('7 AM:30');
    expect(await typed(page, '130', h12)).toBe('1 AM:30');
    expect(await typed(page, '12:05', h12)).toBe('12 AM:05');
    // (the minute is full, so 9 begins it again)
    expect(await typed(page, '2359', h12)).toBe('2 AM:09');
    // …and with the 24-hour clock.
    expect(await typed(page, '130', h23)).toBe('13:00');
    expect(await typed(page, '2359', h23)).toBe('23:59');
    expect(await typed(page, '945', h23)).toBe('09:45');
    expect(await typed(page, '0730', h23)).toBe('07:30');
    // The period is the pending one, whatever is typed.
    expect(await typed(page, '730', { value: '21:15', hourCycle: 'h12' })).toBe('7 PM:30');
    expect(await typed(page, '1200', { value: '21:15', hourCycle: 'h12' })).toBe('12 PM:00');
    // The locale's digits (Arabic-Indic under ar-EG), and its own digits on the middle row.
    await mount(page, [opened('ar', { mode: 'time', value: '09:15', hourCycle: 'h23', locale: 'ar-EG' })]);
    await wheel(page, 'ar', 'hour').focus();
    // (A key of a keyboard in that layout; the test's own keyboard has none.)
    await wheel(page, 'ar', 'hour').evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: '١', bubbles: true, composed: true, cancelable: true })));
    await expect(wheel(page, 'ar', 'hour')).toHaveValue('١');
    // (The rest as an on-screen keyboard sends it: text into the input, with no key the picker could read.)
    await page.keyboard.insertText('٣');
    expect(await focused(page)).toBe('wheel:minute');
    await page.keyboard.insertText('٤٥');
    expect(await time(page, 'ar')).toEqual([13, 45]);
    // What has been typed stands on the middle row in place of the value; the value returns when the entry ends.
    await mount(page, [opened('t', { mode: 'time', ...h12 })]);
    const [h, m] = [wheel(page, 't', 'hour'), wheel(page, 't', 'minute')];
    const on = host(page, 't').locator('.wheel[data-unit="hour"] .row.on');
    await h.focus();
    await page.keyboard.press('1');
    await expect(h).toHaveValue('1');
    await expect(on).toBeHidden();
    expect(await css(h, 'color')).toBe(await resolveColor(page, T('selected-selector-label-color')));
    expect(await px(h, 'font-size')).toBe(await resolveToken(page, T('wheel-label-typescale-font-size')));
    // Nothing is taken before the entry ends.
    expect(await time(page, 't')).toEqual([9, 15]);
    // Backspace removes the last digit: the value is shown again, and the entry goes on.
    await page.keyboard.press('Backspace');
    await expect(h).toHaveValue('');
    await expect(on).toBeVisible();
    await expect(wheelBox(page, 't', 'hour')).toHaveClass(/typing/);
    // Every other character is ignored.
    await page.keyboard.type('x-1');
    await expect(h).toHaveValue('1');
    // 1 could be joined (10, 11, 12): the entry waits. 2 joins it; the hour is full, so it ends and focus moves on.
    expect(await focused(page)).toBe('wheel:hour');
    await page.keyboard.press('2');
    expect(await focused(page)).toBe('wheel:minute');
    expect(await time(page, 't')).toEqual([12, 15]);
    await expect(wheelBox(page, 't', 'hour')).not.toHaveClass(/typing/);
    // The minute wheel waits for a digit: no entry yet, though its input takes text (an on-screen keyboard stays up).
    await expect(wheelBox(page, 't', 'minute')).not.toHaveClass(/typing/);
    expect(await m.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(false);
    await page.keyboard.press('7');
    // 7 no second digit could join: the minute's entry ends with it, and the wheel keeps the focus.
    expect(await time(page, 't')).toEqual([12, 7]);
    expect(await focused(page)).toBe('wheel:minute');
    // One digit that none could join ends the hour too: 2 to 9 on the 12-hour clock.
    await h.focus();
    await page.keyboard.press('4');
    expect(await focused(page)).toBe('wheel:minute');
    expect(await time(page, 't')).toEqual([4, 7]);
    // The separator on the hour wheel — the locale's, a colon, a full stop, a space — ends the hour and moves on.
    for (const [separator, hour] of [[':', 1], ['.', 1], [' ', 1]] as const) {
      await h.focus();
      await page.keyboard.press('1');
      await page.keyboard.press(separator === ' ' ? 'Space' : separator);
      expect(await focused(page), `after "${separator}"`).toBe('wheel:minute');
      expect((await time(page, 't'))[0], `after "${separator}"`).toBe(hour);
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowDown');
    }
    // On the minute wheel a separator is one more ignored character.
    await page.keyboard.press('3');
    await page.keyboard.press(':');
    await expect(m).toHaveValue('3');
    expect(await focused(page)).toBe('wheel:minute');
    await page.keyboard.press('Escape');
    // Pasted text is read as its characters typed in order.
    await h.focus();
    await page.keyboard.press('1');
    await page.keyboard.press('Backspace');
    await h.evaluate((el: HTMLInputElement) => {
      el.value = '11:45 pm';
      el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: '11:45 pm' }));
    });
    expect(await time(page, 't')).toEqual([11, 45]);
    // A typed entry never changes the period: it was AM, and is.
    await expect(period(page, 't')).toHaveAttribute('aria-valuetext', 'AM');
  });

  test('DTM-45: an entry that ends — by its digits, Enter, Tab, focus leaving, a press elsewhere, a drag or a scroll of the wheel — makes what it read the pending value, a minute rounded down to minuteStep, and keeps the old one for nothing typed or no value; the rows move to it and the container returns; Escape ends it with the value before and closes nothing, a second Escape closes; Enter does not press OK; the keys that move the wheel end it first; nothing is emitted', async ({ page }) => {
    test.setTimeout(120_000);
    // DTM-45's verify: 5 0 on the minute wheel with minuteStep 15 reads 45.
    await mount(page, [modal('s', { mode: 'time', value: '07:30', hourCycle: 'h12', minuteStep: 15 })]);
    await open(page, 's');
    await wheel(page, 's', 'minute').focus();
    await page.keyboard.type('50');
    expect(await now(wheel(page, 's', 'minute'))).toBe(45);
    await expect(host(page, 's').locator('.wheel[data-unit="minute"] .row.on')).toHaveText('45');
    // A step of one keeps the minute as typed.
    await mount(page, [modal('t', { mode: 'time', value: '07:30', hourCycle: 'h12' })]);
    await open(page, 't');
    const [h, m] = [wheel(page, 't', 'hour'), wheel(page, 't', 'minute')];
    const typing = (unit: 'hour' | 'minute') => wheelBox(page, 't', unit).evaluate((el) => el.classList.contains('typing'));
    // 0 and Enter on the 12-hour hour: no value — the hour is unchanged, and the picker is open (Enter pressed no OK).
    await page.keyboard.press('0');
    expect(await typing('hour')).toBe(true);
    await page.keyboard.press('Enter');
    expect(await typing('hour')).toBe(false);
    expect(await now(h)).toBe(7);
    expect(await isOpen(page, 't')).toBe(true);
    expect(await log(page)).toEqual([]);
    expect(await focused(page)).toBe('wheel:hour');
    // Enter keeps what was read; the rows move to it over the wheel motion, and the container is as it was.
    await page.keyboard.press('1');
    await page.keyboard.press('Enter');
    expect(await now(h)).toBe(1);
    expect(await isOpen(page, 't')).toBe(true);
    await expect(host(page, 't').locator('.wheel[data-unit="hour"] .row.on')).toHaveText('1');
    expect(await css(host(page, 't').locator('.wheel[data-unit="hour"] .row').first(), 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-wheel-duration'), 'duration')) / 1000}s`);
    await expect.poll(() => css(wheelBox(page, 't', 'hour').locator('.ground'), 'background-color')).toBe(await resolveColor(page, T('wheel-selection-container-color')));
    expect(await h.evaluate((el: HTMLInputElement) => el.readOnly)).toBe(true);
    // Nothing typed: the value it had.
    const box = await bounds(wheelBox(page, 't', 'hour'));
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    expect(await typing('hour')).toBe(true);
    await page.keyboard.press('Enter');
    expect(await now(h)).toBe(1);
    // Escape during an entry: the value before it, and no close.
    await page.keyboard.press('1');
    await page.keyboard.press('1');
    expect(await focused(page)).toBe('wheel:minute');
    expect(await now(h)).toBe(11);
    await page.keyboard.press('5');
    expect(await typing('minute')).toBe(true);
    await page.keyboard.press('Escape');
    expect(await typing('minute')).toBe(false);
    expect(await now(m)).toBe(30);
    expect(await isOpen(page, 't')).toBe(true);
    expect(await log(page)).toEqual([]);
    // Tab keeps it.
    await page.keyboard.press('4');
    await tab(page);
    expect(await now(m)).toBe(4);
    expect(await focused(page)).not.toBe('wheel:minute');
    // Focus leaving keeps it.
    await m.focus();
    await page.keyboard.press('2');
    await m.evaluate((el: HTMLElement) => el.blur());
    expect(await now(m)).toBe(2);
    // A press elsewhere in the picker keeps it.
    await m.focus();
    await page.keyboard.press('3');
    await host(page, 't').locator('.title').click();
    expect(await now(m)).toBe(3);
    expect(await typing('minute')).toBe(false);
    // The wheel scrolled, and the wheel dragged: the entry ends first, keeping what it read, and the wheel moves from there.
    const row = (await bounds(host(page, 't').locator('.wheel[data-unit="minute"] .row.on'))).height;
    await m.focus();
    await page.keyboard.press('2');
    await wheelBox(page, 't', 'minute').evaluate((el, r) => el.dispatchEvent(new WheelEvent('wheel', { deltaY: r, bubbles: true, cancelable: true })), row);
    await expect.poll(() => now(m)).toBe(3);
    await page.keyboard.press('1');
    const mb = await bounds(wheelBox(page, 't', 'minute'));
    await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
    await page.mouse.down();
    await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2 - row, { steps: 4 });
    expect(await typing('minute')).toBe(false);
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect.poll(() => now(m)).toBe(2);
    // Up Arrow first ends it, keeping what it read, and then acts.
    await page.keyboard.press('4');
    await page.keyboard.press('ArrowUp');
    expect(await now(m)).toBe(5);
    expect(await typing('minute')).toBe(false);
    await page.keyboard.press('2');
    await page.keyboard.press('Home');
    expect(await now(m)).toBe(0);
    // Nothing was emitted, and nothing else is checked: OK commits the time.
    expect(await log(page)).toEqual([]);
    await action(page, 't', 'confirm').click();
    expect(await log(page)).toEqual(['change:{"value":"11:00","start":"","end":""}:11:00||', 'close:confirm']);
    // Escape during an entry stays open; a second Escape closes with escape (DTM-45's verify).
    await open(page, 't');
    await page.keyboard.press('1');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('1');
    await page.keyboard.press('Escape');
    expect(await isOpen(page, 't')).toBe(true);
    expect(await now(wheel(page, 't', 'hour'))).toBe(11);
    expect((await log(page)).slice(2)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 't')).toBe(false);
    expect((await log(page)).slice(2)).toEqual(['close:escape']);
    // Reduced motion: the rows are at the typed value at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 't');
    await page.keyboard.type('3');
    expect(await css(host(page, 't').locator('.wheel[data-unit="hour"] .row').first(), 'transition-duration')).toBe('0s');
    expect(await now(wheel(page, 't', 'hour'))).toBe(3);
  });

  test('DTM-22: digits typed on a selector are read as a wheel’s typed entry is — the same values, the same rounding to minuteStep, the hour’s entry moving focus to the minute selector — shown as the selector’s text, with no on-screen keyboard', async ({ page }) => {
    await mount(page, [modal('a', { mode: 'time', value: '09:15', hourCycle: 'h12', entryMode: 'dial', minuteStep: 15 })]);
    await open(page, 'a');
    const [h, m] = [selector(page, 'a', 'hour'), selector(page, 'a', 'minute')];
    expect(await focused(page)).toBe('selector:hour');
    // No on-screen keyboard: the dial mode has no text input at all.
    await expect(host(page, 'a').locator('input')).toHaveCount(0);
    await page.keyboard.press('1');
    // What has been typed is the selector's text; nothing is taken yet.
    await expect(h).toHaveText('1');
    await expect(h).toHaveAttribute('aria-valuenow', '9');
    // 3 makes no hour with it: the hour ends with 1, and 3 begins the minute's entry, on the minute selector.
    await page.keyboard.press('3');
    expect(await focused(page)).toBe('selector:minute');
    await expect(h).toHaveAttribute('aria-valuetext', '1 AM');
    await expect(m).toHaveText('3');
    await expect(m).toHaveClass(/selected/);
    // 3 8 is rounded down to the step: 30.
    await page.keyboard.press('8');
    await expect(m).toHaveAttribute('aria-valuenow', '30');
    await expect(m).toHaveText('30');
    // Backspace, Enter (no OK) and Escape (no close), as on a wheel.
    await page.keyboard.type('45');
    await expect(m).toHaveAttribute('aria-valuenow', '45');
    await page.keyboard.press('1');
    await page.keyboard.press('Backspace');
    await expect(m).toHaveText('45');
    await page.keyboard.press('0');
    await page.keyboard.press('Enter');
    await expect(m).toHaveAttribute('aria-valuenow', '0');
    expect(await isOpen(page, 'a')).toBe(true);
    await page.keyboard.press('3');
    await page.keyboard.press('Escape');
    await expect(m).toHaveAttribute('aria-valuenow', '0');
    await expect(m).toHaveText('00');
    expect(await isOpen(page, 'a')).toBe(true);
    // The separator moves an hour's entry on; focus leaving keeps what was read.
    await h.focus();
    await page.keyboard.type('12:');
    expect(await focused(page)).toBe('selector:minute');
    await expect(h).toHaveAttribute('aria-valuetext', '12 AM');
    await h.focus();
    await page.keyboard.press('1');
    await tab(page);
    await expect(h).toHaveAttribute('aria-valuetext', '1 AM');
    expect(await log(page)).toEqual([]);
  });

  test('DTM-22, DTM-28: focus that typing moves on to the minute selector is keyboard focus — its ring, though a press had put focus on the hour selector without one, by each way an hour’s entry moves on, in every engine and in one without the focusVisible focus option (Chromium before 145, Safari before 18.4)', async ({ page }) => {
    for (const simulate of [false, true]) {
      await mount(page, [inline('k', { mode: 'time', value: '07:30', hourCycle: 'h12', entryMode: 'dial' })]);
      if (simulate) await withoutFocusVisibleOption(page);
      const [h, m] = [selector(page, 'k', 'hour'), selector(page, 'k', 'minute')];
      // Two digits, a digit no second one could join, a second digit that makes no hour, and the separator.
      for (const keys of [['1', '0'], ['9'], ['1', '3'], ['1', ':']]) {
        const how = `${keys.join(' ')}${simulate ? ', without the option' : ''}`;
        await h.click();
        expect(await focused(page), how).toBe('selector:hour');
        expect(await css(h, 'outline-style'), `${how}: a press shows no ring`).toBe('none');
        for (const key of keys) await page.keyboard.press(key);
        expect(await focused(page), how).toBe('selector:minute');
        expect(await m.evaluate((el) => el.matches(':focus-visible')), how).toBe(true);
        await expect.poll(() => css(m, 'outline-style'), how).toBe('solid');
        expect(await css(m, 'outline-color'), how).toBe(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
      }
    }
  });

  test('DTM-26: the handle moves along the shorter arc over the dial motion when a typed entry or a range field changes the pending time', async ({ page }) => {
    await mount(page, [opened('r', { mode: 'time', range: true, start: '11:00', end: '14:30', hourCycle: 'h12', entryMode: 'dial' })]);
    await page.waitForTimeout(100);
    const dial = host(page, 'r').locator('.dial');
    const angle = () => dial.evaluate((el: HTMLElement) => el.style.getPropertyValue('--_angle'));
    expect(await angle()).toBe('330deg');
    // The end's range field: 11 to 2 is 330° on to 420°, not back to 60°; moved, not placed.
    await field(page, 'r', 'end').click();
    expect(await angle()).toBe('420deg');
    await expect(dial).not.toHaveAttribute('data-instant', '');
    expect(await css(host(page, 'r').locator('.arm'), 'transition-duration')).toContain(`${(await resolveToken(page, T('motion-dial-duration'), 'duration')) / 1000}s`);
    // A typed entry: 2 to 1, 420° back to 390°.
    await selector(page, 'r', 'hour').focus();
    await page.keyboard.press('1');
    await page.keyboard.press('Enter');
    expect(await angle()).toBe('390deg');
    await expect(dial).not.toHaveAttribute('data-instant', '');
  });

  test('DTM-27: a range field paints its condition’s selector tokens of the hovered, focused and pressed states (acme values them apart), pressed over focused over hovered; pointer focus is not the focused state; the colors change over the state motion, at once where reduced', async ({ page }) => {
    await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })], { system: 'acme', systemCss: await acmeSystemCss() });
    const duration = (await resolveToken(page, T('motion-state-duration'), 'duration')) / 1000;
    expect(await css(field(page, 'r', 'end'), 'transition-property')).toBe('background-color, color, box-shadow, opacity');
    expect(await css(field(page, 'r', 'end'), 'transition-duration')).toBe(`${duration}s`);
    await override(page, { [T('motion-state-duration')]: '0ms' });
    const look = (condition: string, state: string) => resolveColor(page, T(`${condition}-${state}-selector-container-color`));
    const [start, end] = [field(page, 'r', 'start'), field(page, 'r', 'end')];
    await end.hover();
    await expect.poll(() => css(end, 'background-color')).toBe(await look('unselected', 'hovered'));
    expect(await css(end, 'color')).toBe(await resolveColor(page, T('unselected-hovered-selector-label-color')));
    await start.focus();
    await tab(page);
    await page.mouse.move(0, 0);
    // Focus by key does not select: the end's field is focused, and still unselected.
    await expect.poll(() => css(end, 'background-color')).toBe(await look('unselected', 'focused'));
    await end.hover();
    await page.mouse.down();
    await expect.poll(() => css(end, 'background-color')).toBe(await look('unselected', 'pressed'));
    await page.mouse.up();
    // Selected now. Focus gained by a press is not the focused state: the start's field, pressed afresh, is selected and hovered.
    await end.evaluate((el: HTMLElement) => el.blur());
    await expect.poll(() => css(end, 'background-color')).toBe(await look('selected', 'hovered'));
    await start.click();
    await expect.poll(() => css(start, 'background-color')).toBe(await look('selected', 'hovered'));
    expect(await look('selected', 'hovered')).not.toBe(await look('selected', 'focused'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await override(page, { [T('motion-state-duration')]: '' });
    expect(await css(end, 'transition-duration')).toBe('0s');
  });

  test('DTM-28: keyboard focus shows the ring around a range field without animation; pointer focus shows none', async ({ page }) => {
    await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    await field(page, 'r', 'end').click();
    expect(await css(field(page, 'r', 'end'), 'outline-style')).toBe('none');
    await tabTo(page, field(page, 'r', 'start'));
    expect(await focused(page)).toBe('field:start');
    await expect.poll(() => css(field(page, 'r', 'start'), 'outline-style')).toBe('solid');
    expect(await css(field(page, 'r', 'start'), 'transition-property')).not.toContain('outline');
  });

  test('DTM-29: a range field’s press — a click, Enter, Space — shows at once and for at least press-hold', async ({ page }) => {
    const hold = 1000;
    for (const [name, activate] of [
      ['click', (p: P) => field(p, 'r', 'end').click()],
      ['Enter', (p: P) => p.keyboard.press('Enter')],
      ['Space', (p: P) => p.keyboard.press('Space')],
    ] as const) {
      await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
      await override(page, { '--tanrei-sys-motion-duration-press-hold': `${hold}ms` });
      await field(page, 'r', 'end').focus();
      await field(page, 'r', 'end').evaluate((el) => {
        const l: { down?: number; on?: number; off?: number; up?: number } = ((window as any).press = {});
        new MutationObserver(() => {
          if (el.hasAttribute('data-pressed')) l.on ??= performance.now();
          else if (l.on !== undefined) l.off ??= performance.now();
        }).observe(el, { attributes: true, attributeFilter: ['data-pressed'] });
        for (const type of ['pointerup', 'keyup']) window.addEventListener(type, () => (l.up ??= performance.now()), true);
        for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (l.down ??= performance.now()), true);
      });
      await activate(page);
      await expect.poll(() => page.evaluate(() => (window as any).press.off), name).toBeDefined();
      const l = await page.evaluate(() => (window as any).press);
      expect(l.up - l.on, name).toBeLessThan(hold);
      expect(l.off - l.down, name).toBeGreaterThanOrEqual(hold - 1);
      await expect(field(page, 'r', 'end')).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('DTM-30: overlay (default), ripple (m3-like), dim (cupertino) and none each answer a range field’s press', async ({ page }) => {
    const pressed = async (system?: string, feedback?: string) => {
      await mount(page, [opened('r', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })], system ? { system } : {});
      if (feedback) await override(page, { '--tanrei-sys-behavior-pressed-feedback': feedback });
      await override(page, { [T('motion-state-duration')]: '0ms' });
      const f = field(page, 'r', 'end');
      await f.hover();
      await page.mouse.down();
      const result = { pressed: await f.getAttribute('data-pressed'), ripple: await f.locator('.ripple').count(), opacity: await css(f, 'opacity') };
      await page.mouse.up();
      return result;
    };
    expect(await pressed()).toMatchObject({ pressed: 'overlay', ripple: 0 });
    expect(await pressed('m3-like')).toMatchObject({ pressed: 'ripple', ripple: 1 });
    const dim = await pressed('cupertino');
    expect(dim).toMatchObject({ pressed: 'dim', ripple: 0 });
    expect(dim.opacity).toBe(await token(page, T('pressed-opacity')));
    expect(await pressed(undefined, 'none')).toMatchObject({ pressed: 'none', ripple: 0 });
  });

  test('DTM-36: where the picker is narrower than its parts the range fields narrow equally and wrap their text rather than cut it; enlarged text grows them', async ({ page }) => {
    await mount(page, [opened('r', { mode: 'time', range: true, start: '22:00', end: '06:00', hourCycle: 'h12', nextDayLabel: 'on the following day' })], { window: { width: 300, height: 720 } });
    const [start, end, display] = [field(page, 'r', 'start'), field(page, 'r', 'end'), host(page, 'r').locator('.range-display')];
    const [s, e, d, time] = [await bounds(start), await bounds(end), await bounds(display), await bounds(host(page, 'r').locator('.time'))];
    expect(d.width).toBeLessThanOrEqual(time.width + 0.5);
    expect(s.width).toBeCloseTo(e.width, 0);
    // The end's text wraps inside its field: taller than one line, and nothing cut.
    expect(e.height).toBeGreaterThan(await resolveToken(page, T('range-field-container-height')));
    expect(await end.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await expect(end).toHaveText('6:00 AM on the following day');
    // Enlarged text: the field grows to hold it.
    await mount(page, [opened('g', { mode: 'time', range: true, start: '09:00', end: '17:30', hourCycle: 'h12' })]);
    const before = await bounds(field(page, 'g', 'start'));
    await override(page, typeRole(T('range-field-label-typescale'), '500 40px/1.5 Inter'));
    const after = await bounds(field(page, 'g', 'start'));
    expect(after.height).toBeGreaterThan(before.height);
    expect(after.width).toBeGreaterThan(before.width);
  });
});

test.describe('bounds of the time', () => {
  test('DTM-49: min and max bound the time — a pending time outside them starts at the nearer bound and OK commits it; an hour or a period that leaves them moves the time into them; a date-time bound limits the times on its own day only; min is rounded up and max down to minuteStep; a bound in another form, a min after max and bounds with no time of the step between them are ignored and reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [
      modal('a', { mode: 'time', value: '07:30', hourCycle: 'h12', min: '09:00', max: '17:30' }),
      inline('b', { mode: 'time', value: '09:00', hourCycle: 'h12', min: '09:00', max: '17:30' }),
      inline('c', { mode: 'date-time', value: '2026-09-18T07:30', hourCycle: 'h23', min: '2026-09-17T09:00', max: '2026-09-30T17:00' }),
      inline('d', { mode: 'time', value: '12:00', hourCycle: 'h23', min: '09:07', max: '17:50', minuteStep: 15 }),
      inline('e', { mode: 'time', value: '07:30', hourCycle: 'h23', min: '2026-09-17' }),
      inline('f', { mode: 'time', value: '07:30', hourCycle: 'h23', min: '18:00', max: '09:00' }),
      inline('g', { mode: 'time', value: '07:30', hourCycle: 'h23', min: '09:50', max: '09:55', minuteStep: 15 }),
      inline('h', { mode: 'date-time', value: '2026-09-18T07:30', hourCycle: 'h23', min: '2026-09-17' }),
    ]);
    // Opened at 07:30 under a min of 09:00: the pending time is 9:00, and OK commits it.
    await open(page, 'a');
    await expect(wheel(page, 'a', 'hour')).toHaveAttribute('aria-valuenow', '9');
    await expect(wheel(page, 'a', 'minute')).toHaveAttribute('aria-valuenow', '0');
    await action(page, 'a', 'confirm').click();
    await expect.poll(() => log(page)).toEqual(['change:{"value":"09:00","start":"","end":""}:09:00||', 'close:confirm']);
    // 9:00 AM set to PM is 21:00, after a max of 17:30: the time is 5:30 PM.
    await period(page, 'b').focus();
    await page.keyboard.press('ArrowDown');
    await expect(wheel(page, 'b', 'hour')).toHaveAttribute('aria-valuetext', '5 PM');
    await expect(wheel(page, 'b', 'minute')).toHaveAttribute('aria-valuenow', '30');
    // The day after min's: 07:30 is offered. min's own day: the time moves to 09:00. The calendar ends before min's date.
    await expect(wheel(page, 'c', 'hour')).toHaveAttribute('aria-valuenow', '7');
    await expect(host(page, 'c').locator('tanrei-calendar')).toHaveJSProperty('min', '2026-09-17');
    await day(page, 'c', '2026-09-17').click();
    await expect(wheel(page, 'c', 'hour')).toHaveAttribute('aria-valuenow', '9');
    await expect(wheel(page, 'c', 'minute')).toHaveAttribute('aria-valuenow', '0');
    // 09:07 with a step of 15 offers 09:15 first; 17:50 offers 17:45 last.
    await wheel(page, 'd', 'hour').focus();
    await page.keyboard.press('Home');
    await expect(wheel(page, 'd', 'hour')).toHaveAttribute('aria-valuenow', '9');
    await expect(wheel(page, 'd', 'minute')).toHaveAttribute('aria-valuenow', '15');
    await page.keyboard.press('End');
    await expect(wheel(page, 'd', 'hour')).toHaveAttribute('aria-valuenow', '17');
    await expect(wheel(page, 'd', 'minute')).toHaveAttribute('aria-valuemax', '45');
    await wheel(page, 'd', 'minute').focus();
    await page.keyboard.press('End');
    await expect(wheel(page, 'd', 'minute')).toHaveAttribute('aria-valuenow', '45');
    // Ignored and reported: the time keeps 07:30.
    for (const id of ['e', 'f', 'g']) await expect(wheel(page, id, 'hour')).toHaveAttribute('aria-valuenow', '7');
    expect(seen.some((w) => w.includes('DTM-40') && w.includes('min "2026-09-17" is not a time of day'))).toBe(true);
    expect(seen.some((w) => w.includes('DTM-40') && w.includes('min "18:00" is after max "09:00"'))).toBe(true);
    expect(seen.some((w) => w.includes('DTM-40') && w.includes('no time of minuteStep 15 lies between'))).toBe(true);
    // A date alone in mode date-time bounds the dates, and not the times.
    await expect(host(page, 'h').locator('tanrei-calendar')).toHaveJSProperty('min', '2026-09-17');
    await day(page, 'h', '2026-09-17').click();
    await expect(wheel(page, 'h', 'hour')).toHaveAttribute('aria-valuenow', '7');
  });

  test('DTM-49: the picker never offers a time the Text field it opens from refuses — opened with the min and max of the field’s pickerRequest, every value it offers is accepted by the field, and the times just outside them are refused', async ({ page }) => {
    await mount(page, [modal('p', { mode: 'time', hourCycle: 'h23', minuteStep: 15, value: '12:00' })], {
      lead: '<tanrei-text-input id="field" type="time" locale="en-GB" label="Start" picker picker-label="Choose time" min="09:07" max="17:50"></tanrei-text-input>',
    });
    const field = page.locator('#field');
    // The product's side: the field's request configures the picker and opens it.
    await page.evaluate(() => {
      const picker = document.querySelector<any>('[data-fixture="p"] tanrei-date-time-picker');
      document.getElementById('field')!.addEventListener('pickerrequest', (event) => Object.assign(picker, { min: (event as CustomEvent).detail.min, max: (event as CustomEvent).detail.max, open: true }));
    });
    await field.locator('.picker-button button').click();
    await expect.poll(() => isOpen(page, 'p')).toBe(true);
    // Every value the picker offers: each available hour (Home, then Up Arrow until it wraps), and in each its available minutes.
    const offered: string[] = [];
    const two = (n: number) => String(n).padStart(2, '0');
    await wheel(page, 'p', 'hour').focus();
    await page.keyboard.press('Home');
    const firstHour = await now(wheel(page, 'p', 'hour'));
    for (let hour = firstHour, guard = 0; guard < 24; guard++) {
      await wheel(page, 'p', 'minute').focus();
      await page.keyboard.press('Home');
      const firstMinute = await now(wheel(page, 'p', 'minute'));
      for (let minute = firstMinute, steps = 0; steps < 4; steps++) {
        offered.push(`${two(hour)}:${two(minute)}`);
        await page.keyboard.press('ArrowUp');
        minute = await now(wheel(page, 'p', 'minute'));
        if (minute === firstMinute) break;
      }
      await wheel(page, 'p', 'hour').focus();
      await page.keyboard.press('ArrowUp');
      hour = await now(wheel(page, 'p', 'hour'));
      if (hour === firstHour) break;
    }
    expect(offered[0]).toBe('09:15');
    expect(offered.at(-1)).toBe('17:45');
    expect(offered).toHaveLength(35);
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'p')).toBe(false);
    // The field, given each time as a person types it: every time the picker offers is accepted, and the times next to
    // them on the step, outside them, are refused.
    const accepts = async (time: string) => {
      await field.locator('[part="segment"]').first().click();
      await page.keyboard.type(time.replace(':', ''));
      return field.evaluate((el) => (el as any).value);
    };
    for (const time of offered) expect(await accepts(time), time).toBe(time);
    for (const time of ['09:00', '18:00']) expect(await accepts(time), time).toBe('');
  });

  test('DTM-50: hours, minutes and periods outside min and max keep their places, faded by the token, and are passed over — by the keys, a press on a row, a press on the dial and a typed entry; each spin button’s minimum and maximum are its first and last available values', async ({ page }) => {
    await mount(
      page,
      [
        inline('t', { mode: 'time', value: '17:30', hourCycle: 'h23', min: '09:15', max: '17:45', minuteStep: 15 }),
        inline('p', { mode: 'time', value: '10:00', hourCycle: 'h12', min: '09:00', max: '11:30' }),
        inline('d', { mode: 'time', value: '09:30', hourCycle: 'h12', entryMode: 'dial', min: '09:15', max: '17:45', minuteStep: 15 }),
      ],
      { window: { width: 480, height: 2000 } },
    );
    const faded = Number(await token(page, T('time-unavailable-opacity')));
    expect(faded).toBeGreaterThan(0);
    expect(faded).toBeLessThan(1);
    // The hour wheel keeps 18 in its place below 17, faded; 16 is not.
    const row = (id: string, unit: 'hour' | 'minute', text: string) => wheelBox(page, id, unit).locator('.row').filter({ hasText: new RegExp(`^${text}$`) }).first();
    await expect(row('t', 'hour', '18')).toHaveAttribute('data-unavailable', '');
    expect(Number(await css(row('t', 'hour', '18'), 'opacity'))).toBeCloseTo(faded, 2);
    await expect(row('t', 'hour', '16')).not.toHaveAttribute('data-unavailable');
    // The spin buttons' reach.
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuemin', '9');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuemax', '17');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuemin', '0');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuemax', '45');
    // Up Arrow from 17 passes over 18 … 08 to 9; Down Arrow back to 17.
    await wheel(page, 't', 'hour').focus();
    await page.keyboard.press('ArrowUp');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '9');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuenow', '30');
    await page.keyboard.press('ArrowDown');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '17');
    await page.keyboard.press('Home');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '9');
    // In hour 9 the minute 00 is unavailable: Home is 15, Down Arrow from 15 wraps to 45.
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuemin', '15');
    await wheel(page, 't', 'minute').focus();
    await page.keyboard.press('Home');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuenow', '15');
    await page.keyboard.press('ArrowDown');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuenow', '45');
    // A typed hour or minute outside them keeps the value before.
    await wheel(page, 't', 'hour').focus();
    await page.keyboard.type('20');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '9');
    await wheel(page, 't', 'minute').focus();
    await page.keyboard.type('00');
    await expect(wheel(page, 't', 'minute')).toHaveAttribute('aria-valuenow', '45');
    // A press on the row above the hour's — 8, unavailable — settles back on 9.
    const box = await bounds(wheelBox(page, 't', 'hour'));
    const rowHeight = (await bounds(wheelBox(page, 't', 'hour').locator('.row.on'))).height;
    await expect(wheelBox(page, 't', 'hour').locator('.row.on')).toHaveText('09');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 - rowHeight);
    // The rows go where they settle at once (the value is taken once they have): to 9, not to 8.
    await expect(wheelBox(page, 't', 'hour').locator('.row.on')).toHaveText('09');
    await expect(wheel(page, 't', 'hour')).toHaveAttribute('aria-valuenow', '9');
    // A press on the row below — 10, available — settles there.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + rowHeight);
    await expect.poll(() => now(wheel(page, 't', 'hour'))).toBe(10);
    // The period: PM has no time before 11:30 — faded, and the keys, the letter and a press on it change nothing.
    const pm = periodBox(page, 'p').locator('.row').nth(1);
    await expect(pm).toHaveAttribute('data-unavailable', '');
    await expect(period(page, 'p')).toHaveAttribute('aria-valuemax', '0');
    await period(page, 'p').focus();
    for (const key of ['ArrowDown', 'End', 'p']) await page.keyboard.press(key);
    await expect(period(page, 'p')).toHaveAttribute('aria-valuetext', 'AM');
    // The dial: 3 (AM) is faded; a press on it takes the nearest available hour, 11.
    const three = host(page, 'd').locator('.face .numbers.hours .number').filter({ hasText: /^3$/ });
    await expect(three).toHaveAttribute('data-unavailable', '');
    expect(Number(await css(three, 'opacity'))).toBeCloseTo(faded, 2);
    const at = await bounds(three);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(selector(page, 'd', 'hour')).toHaveAttribute('aria-valuenow', '11');
  });
});

/**
 * DTM-23, DTM-24: what the dial's hour numbers, its handle and its track draw, read in the page: for each number the box
 * of its glyphs (its text's box narrowed to the ink the font measures), how far that box reaches under the handle's
 * circle, its distance from the part of the track the handle leaves visible, and whether the copy inside the handle
 * draws the same number at the same place, and in which color.
 */
function dialInk(page: P, id: string) {
  return host(page, id).evaluate((el) => {
    const root = el.shadowRoot!;
    const dial = root.querySelector('.dial')!.getBoundingClientRect();
    const handle = root.querySelector<HTMLElement>('.handle')!;
    const track = root.querySelector<HTMLElement>('.track')!;
    const h = handle.getBoundingClientRect();
    const radius = handle.offsetWidth / 2;
    const o = { x: dial.left + dial.width / 2, y: dial.top + dial.height / 2 };
    const c = { x: h.left + h.width / 2, y: h.top + h.height / 2 };
    const toHandle = Math.hypot(c.x - o.x, c.y - o.y);
    const along = { x: (c.x - o.x) / toHandle, y: (c.y - o.y) / toHandle };
    // The track's visible part: from the centre along the arm to its end, or to the handle's edge where that is nearer.
    const visible = Math.min(track.offsetHeight, toHandle - radius);
    const canvas = document.createElement('canvas').getContext('2d')!;
    type Box = { left: number; right: number; top: number; bottom: number };
    const ink = (n: HTMLElement): Box => {
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      const style = getComputedStyle(n);
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const m = canvas.measureText(n.textContent!);
      const baseline = r.top + m.fontBoundingBoxAscent;
      return { left: r.left - m.actualBoundingBoxLeft, right: r.left + m.actualBoundingBoxRight, top: baseline - m.actualBoundingBoxAscent, bottom: baseline + m.actualBoundingBoxDescent };
    };
    const distance = (b: Box, p: { x: number; y: number }) => Math.hypot(Math.max(b.left - p.x, 0, p.x - b.right), Math.max(b.top - p.y, 0, p.y - b.bottom));
    const copies = [...root.querySelectorAll<HTMLElement>('.copy .hours .number')];
    const copyOf = (n: HTMLElement, index: number) => {
      const copy = copies[index]!;
      const [a, b] = [n.getBoundingClientRect(), copy.getBoundingClientRect()];
      const style = getComputedStyle(copy);
      return { at: copy.textContent === n.textContent && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5, visibility: style.visibility, color: style.color };
    };
    const numbers = [...root.querySelectorAll<HTMLElement>('.face .hours .number')].map((n, index) => {
      const b = ink(n);
      let fromTrack = Infinity;
      for (let t = 0; t <= visible; t += 0.25) fromTrack = Math.min(fromTrack, distance(b, { x: o.x + along.x * t, y: o.y + along.y * t }));
      const corners = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].map(([x, y]) => Math.hypot(x! - c.x, y! - c.y));
      return {
        text: n.textContent!,
        covered: n.hasAttribute('data-covered'),
        visibility: getComputedStyle(n).visibility,
        height: b.bottom - b.top,
        under: radius - distance(b, c),
        farthest: Math.max(...corners),
        track: fromTrack,
        copy: copyOf(n, index),
      };
    });
    const inner = root.querySelector('.face .hours .inner')!.getBoundingClientRect();
    return {
      covered: numbers.filter((n) => n.covered),
      others: numbers.filter((n) => !n.covered),
      trackWidth: track.offsetWidth,
      trackEnd: track.offsetHeight,
      inner: Math.hypot(inner.left + inner.width / 2 - o.x, inner.top + inner.height / 2 - o.y),
    };
  });
}

/**
 * axe over the stage, as the picker stands in a product's page. The page's root is as tall as the window (the harness
 * sets it, so axe reads the top-layer surface of an open modal picker), and a value outside min and max (DTM-50) is
 * marked inactive by the picker itself (`aria-disabled`), so axe holds only the values the picker offers to 4.5:1.
 * - The copy inside the dial's handle (DTM-24) holds every number, clipped to the handle: of a number other than the
 *   pending one only a sliver of its edge ever lies under the handle, drawn in the copy's color on the handle, the pair of
 *   the pending number, which is checked. axe reads a number's whole box, and would pair the copy's color with the dial
 *   beside the handle, where the copy draws nothing, so those clipped copies are left out.
 */
function pickerAxe(page: P): AxeBuilder {
  return new AxeBuilder({ page }).include('.stage').exclude({ fromShadowDom: ['tanrei-date-time-picker', '.copy .number:not([data-covered])'] });
}

test.describe('accessibility', () => {
  // A test per fixture — each alone in its window, a docked one open from its anchor — and so a page per fixture, of
  // two mounts (light, dark). One page that mounted all 31 fixtures in both themes (62 mounts, each document carrying
  // the bundle, the tokens and the 7 MB icon face inline) grew WebKit's web process on Linux from 0.5 GB to 2.2 GB, and
  // under that pressure a later mount had no loaded icon face (its glyphs drawn as their names, on CI) or the page
  // crashed (in a 4 GB container). A page closed after its test frees what its mounts held.
  for (const fixture of spec.fixtures) {
    test(`no axe violations in light and dark, the fixture alone: ${fixture.id}`, async ({ page }) => {
      await page.setViewportSize(pickerWindow(fixture));
      for (const theme of ['light', 'dark'] as const) {
        await mountFixtures(page, spec, { theme, icons: true, fixtures: [fixture] });
        // The second mount writes its document into a window that was painted already, so an open modal fixture plays
        // its entrance (MOT-4): axe reads it at rest — its contrast is that of the surface at full opacity — once every
        // motion in the page has ended, not after a fixed wait, which a loaded machine's entrance outlasts.
        await motionEnded(page);
        const results = await pickerAxe(page).analyze();
        if (fixture.props.presentation !== 'docked') {
          const contrast = [...results.passes, ...results.violations, ...results.incomplete].filter((rule) => rule.id === 'color-contrast').flatMap((rule) => rule.nodes);
          expect(contrast.length, `${fixture.id} ${theme}: axe checks the contrast of the modal surface's text`).toBeGreaterThan(0);
        }
        expect(results.violations, `${fixture.id} ${theme}: ${results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')}`).toEqual([]);
      }
    });
  }
});

test.describe('fixtures', () => {
  for (const fixture of spec.fixtures) {
    test(`snapshot: ${fixture.id}`, async ({ page }) => {
      await page.setViewportSize(pickerWindow(fixture));
      await mountFixtures(page, spec, { icons: true, fixtures: [fixture] });
      if (fixture.props.presentation === 'docked') {
        await expectBaseline(page.locator(`[data-fixture="${fixture.id}"]`), [spec.name, `${fixture.id}.png`]);
        return;
      }
      await expect.poll(() => isOpen(page, fixture.id)).toBe(true);
      await settle(page, fixture.id);
      await expectBaseline(page, [spec.name, `${fixture.id}.png`]);
    });
  }
});

test.describe('accessibility: what is drawn over a value', () => {
  test('DTM-20, DTM-23, DTM-24: the wheels\' controls over their middle rows and the dial\'s arm and copy over its numbers hide no value from a contrast check — a faint value is reported, nothing else is left unchecked', async ({ page }) => {
    // An element drawn over a text is, to axe's color-contrast, an element covering it, whatever its pointer-events: it
    // left the text incomplete ("overlapped by another element") instead of checking it, so faint text passed unseen.
    // A modal picker locks the page's scroll (overflow: hidden on the root), and axe takes a text below the root's box
    // for one the root hides: the page is as tall as the window here, as a page under a picker is.
    const tall = '<style>html { min-block-size: 100vh; }</style>';
    // Every value has two characters: axe leaves a faint text of one character unchecked on its own ("too short").
    // The wheels: the selected values faint, each under its wheel's control (a spin button on the middle row).
    await mountFixtures(page, spec, { lead: `${tall}<style>tanrei-date-time-picker { ${T('wheel-selected-label-color')}: #bbb; }</style>`, fixtures: [inline('w', { mode: 'time', value: '10:30', hourCycle: 'h12' })] });
    const wheels = await contrastChecked(page);
    expect(wheels.violations, 'the faint selected values are reported').toEqual(['10', '30', 'AM']);
    expect(wheels.incomplete, 'nothing is left unchecked').toEqual([]);
    // The dial of minutes: its numbers faint, around the arm and the copy inside the handle.
    await mountFixtures(page, spec, { lead: `${tall}<style>tanrei-date-time-picker { ${T('dial-label-color')}: #bbb; }</style>`, fixtures: [opened('d', { mode: 'time', entryMode: 'dial', unit: 'minute', value: '10:30', hourCycle: 'h12' })] });
    const dial = await contrastChecked(page);
    expect(dial.violations, 'the faint numbers are reported').toEqual(['00', '05', '10', '15', '20', '25', '35', '40', '45', '50', '55']);
    // DTM-24: the face does not draw the number the handle covers, so nothing lies under the handle; the copy inside it
    // draws that number in the handle's colors, and that is what is checked (DTM-24's own test reads which element).
    expect(dial.passes.filter((text) => text === '30'), "the display's minute and the copy of the number under the handle pass").toEqual(['30', '30']);
    expect(dial.incomplete, 'nothing is left unchecked').toEqual([]);
  });
});

/**
 * DTM-34: a change that only the actions see — a face of their labels arriving — is laid out in the frame that draws the
 * labels so: whether Cancel and OK are a row or a column is drawn with those labels, never a frame after them
 * (test/label-faces.ts). The picker is drawn in place at its own width, so that nothing but the actions changes size.
 */
test.describe('a change of the actions alone, laid out in the frame that draws it', () => {
  test('DTM-34: a face that arrives for the actions’ labels is drawn with the actions turned to a column in the frame it changes the labels — the picker as wide as before', async ({ page }) => {
    const face = await lateLabelFace(page, 'date-time-picker');
    await page.setViewportSize({ width: 720, height: 720 });
    await mountFixtures(page, spec, { fixtures: [], reducedMotion: true, lead: face.lead });
    await page.evaluate(countDrawnFrames, '#late-face');
    await page.evaluate(() => {
      const element = document.createElement('tanrei-date-time-picker');
      element.id = 'late-face';
      Object.assign(element, {
        open: true,
        inline: true,
        presentation: 'docked',
        mode: 'date-time',
        layout: 'vertical',
        value: '2026-09-17T07:30',
        today: '2026-09-24',
        locale: 'en-US',
        label: 'Select date and time',
        dateLabel: 'Date',
        hourLabel: 'Hour',
        minuteLabel: 'Minute',
        periodLabel: 'Period',
        confirmLabel: 'Use this time now',
        cancelLabel: 'Cancel',
        previousMonthLabel: 'Previous month',
        nextMonthLabel: 'Next month',
        yearViewLabel: 'Choose a year',
        todayLabel: 'Today',
        wheelsLabel: 'Wheels',
        dialLabel: 'Dial',
        entryModeLabel: 'Time input',
      });
      document.body.append(element);
    });
    const family = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tanrei-sys-typescale-label-font-family').trim());
    await rootTokens(page, { '--tanrei-comp-button-label-typescale-medium-font-family': `"${face.family}", ${family}` });
    // Its file asked for (WebKit says the face is in error while it is drawn in the face after it, past the face's
    // block period: its status says nothing of the load).
    await face.askedFor;
    const parts = { actions: '.actions', container: '.surface' };
    const before = await page.evaluate(drawnSince, parts);
    expect(before, 'a row in the face after it').toMatchObject({ stacked: false });
    face.release();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(drawnSince, parts), 'the labels in the face that arrived, the actions a column, drawn whole in one frame').toEqual({ stacked: true, width: before.width, frames: 1 });
    expect(await drawnErrors(page)).toEqual([]);
  });
});
