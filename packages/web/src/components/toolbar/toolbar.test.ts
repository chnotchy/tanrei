// <tanrei-toolbar>, driven by specs/toolbar.spec.json: a test's title cites each behaviour id it checks, every
// fixture has a baseline, and every size, color and edge is read back from the tokens — never from a number written
// here. Its items are the real <tanrei-button>s, icon-only and labelled, so these tests also show that the toolbar leaves
// them as they are (TBR-9).
// TBR-26: the product's ARIA on the host is tested with every other host's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { coveredText } from '../../../test/covered-text.js';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { expectWheelKeptFromPage } from '../../../test/contained-wheel.js';
import { motionEnded } from '../../../test/motions.js';
import { type Fixture, type FixtureItem, loadSpec, missingWords, mountFixtures, resolveColor, resolveToken, rootTokens, setWords, tab, tabTo, warnings } from '../../../test/harness.js';
import { resolveEasing } from '../../../test/appear.js';
import { type Probe, expectAnimated, expectFirstFrameAtRest, freezeFirstFrame, sampleFrames } from '../../../test/frames.js';
import { expectBaseline } from '../../../test/baseline.js';
import { decodePng } from '../../../test/png.js';
import { INK } from '../../../test/drawn-box.js';
import { restyle } from '../../../test/restyle.js';
import { rewrite } from '../../../test/frame-asked.js';

const spec = loadSpec('toolbar');
type P = Page;
const bar = (page: P, id: string) => page.locator(`[data-fixture="${id}"] tanrei-toolbar`);
const item = (page: P, id: string, n: number) => bar(page, id).locator(':scope > *').nth(n);
const inner = (page: P, id: string, n: number) => item(page, id, n).locator('button');
// The toolbar's own container: its shadow root is searched before its children, whose fields have containers of their own.
const container = (page: P, id: string) => bar(page, id).locator('.container').first();
const css = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? undefined).getPropertyValue(p as string), [property, pseudo ?? null] as const);
const px = async (locator: Locator, property: string, pseudo?: string) => Number.parseFloat(await css(locator, property, pseudo));
const bounds = async (locator: Locator) => (await locator.boundingBox())!;
const T = (name: string) => `--tanrei-comp-toolbar-${name}`;
/** The box-shadow a list of layers resolves to, as the browser serializes it (a probe element). */
const shadowOf = (page: P, value: string) =>
  page.evaluate((v) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;box-shadow:${v}`;
    document.body.appendChild(probe);
    const shadow = getComputedStyle(probe).boxShadow;
    probe.remove();
    return shadow;
  }, value);
/**
 * TBR-16: the space between two neighbours of a floating toolbar, between their visible bounds — the gap, or as much
 * more as the two need to keep a touch target's length each along the axis.
 */
const kept = (gap: number, touch: number, first: number, second: number) => Math.max(gap, Math.max(0, (touch - first) / 2) + Math.max(0, (touch - second) / 2));
const override = (page: P, vars: Record<string, string>) => rootTokens(page, vars);

// Items, as a fixture lists them.
const a = (content: string, props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'action', props: { label: content, ...props }, content });
const fixture = (id: string, items: FixtureItem[], props: Fixture['props'] = {}): Fixture => ({ id, props: { label: id, ...props }, items });
const GLYPHS = ['archive', 'delete', 'mark_email_unread', 'drive_file_move', 'label', 'flag', 'snooze', 'print', 'share', 'star'];

/** Logs every click and change the items fire, by their text. */
const wire = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const el of document.querySelectorAll('tanrei-toolbar > *')) {
      el.addEventListener('click', () => log.push(`click:${el.textContent}`));
      el.addEventListener('change', (e) => log.push(`change:${el.textContent}:${(e as CustomEvent).detail.selected}`));
    }
  });
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
/** The item that has keyboard focus (its text), or null. */
const focused = (page: P) => page.evaluate(() => (document.activeElement?.closest('tanrei-toolbar > *') ? document.activeElement.textContent : null));

test.describe('layout', () => {
  test('TBR-1: docked — the parent’s full width, container.size.docked high, on its color, elevation and corners, with a top edge outline.width thick in outline.color.docked', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const size = await resolveToken(page, T('container-size-docked'));
    const width = await resolveToken(page, T('outline-width'));
    for (const id of ['docked', 'docked-button', 'docked-one-item', 'docked-disabled-item']) {
      const [own, stage] = [await bounds(bar(page, id)), await bounds(page.locator(`[data-fixture="${id}"]`))];
      expect([own.x, own.width], id).toEqual([stage.x, stage.width]);
      expect(own.height, id).toBeCloseTo(size, 1);
      expect(await bounds(container(page, id)), id).toEqual(own);
    }
    expect(await css(container(page, 'docked'), 'background-color')).toBe(await resolveColor(page, T('container-color-docked')));
    expect(await px(container(page, 'docked'), 'border-top-left-radius')).toBe(await resolveToken(page, T('container-shape-docked')));
    expect(await css(container(page, 'docked'), 'box-shadow')).toBe(await shadowOf(page, `var(${T('container-elevation-docked')}), inset 0 var(${T('outline-width')}) 0 0 var(${T('outline-color-docked')})`));
    // The edge is drawn: its color is not transparent in the default system, and it is a hairline at the top only.
    expect(await css(container(page, 'docked'), 'box-shadow')).toMatch(new RegExp(` 0px ${width}px 0px 0px inset$`));
    expect(await resolveColor(page, T('outline-color-docked'))).not.toBe('rgba(0, 0, 0, 0)');
    // In a wider parent it is as wide as the parent.
    await page.addStyleTag({ content: `.stage[data-fixture='docked'] { inline-size: 520px; }` });
    expect((await bounds(bar(page, 'docked'))).width).toBe(520);
  });

  test('TBR-2: docked — one row in reading order, padding-inline from each edge, equal space between neighbours (never less than the gap), each centred across the row; one item is centred; a disabled item keeps its place', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const pad = await resolveToken(page, T('container-padding-inline-docked'));
    const gap = await resolveToken(page, T('container-gap-docked'));
    for (const [id, count] of [['docked', 4], ['docked-button', 4], ['docked-disabled-item', 4]] as const) {
      const own = await bounds(bar(page, id));
      const boxes = await Promise.all(Array.from({ length: count }, (_, n) => bounds(inner(page, id, n))));
      expect(boxes[0].x - own.x, id).toBeCloseTo(pad, 1);
      expect(own.x + own.width - (boxes[count - 1].x + boxes[count - 1].width), id).toBeCloseTo(pad, 1);
      const spaces = boxes.slice(1).map((box, n) => box.x - (boxes[n].x + boxes[n].width));
      for (const space of spaces) {
        expect(space, id).toBeCloseTo(spaces[0], 0);
        expect(space, id).toBeGreaterThanOrEqual(gap);
      }
      for (const box of boxes) expect(box.y + box.height / 2, id).toBeCloseTo(own.y + own.height / 2, 1);
    }
    await expect(item(page, 'docked', 0)).toHaveText('archive');
    await expect(item(page, 'docked-button', 3)).toHaveText('Send');
    // A disabled item keeps its place: the same positions as the fixture without it.
    const plain = await Promise.all([0, 1, 2, 3].map((n) => bounds(inner(page, 'docked', n))));
    const disabled = await Promise.all([0, 1, 2, 3].map((n) => bounds(inner(page, 'docked-disabled-item', n))));
    expect(disabled.map((box) => box.x)).toEqual(plain.map((box) => box.x));
    // One item: centred.
    const [own, one] = [await bounds(bar(page, 'docked-one-item')), await bounds(inner(page, 'docked-one-item', 0))];
    expect(one.x + one.width / 2).toBeCloseTo(own.x + own.width / 2, 1);
    expect(one.y + one.height / 2).toBeCloseTo(own.y + own.height / 2, 1);
  });

  test('TBR-3: docked — the color reaches under the bottom and side insets (env(safe-area-inset-*)), the items stay above and inside them', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const sheet = await bar(page, 'docked').evaluate((el) => [(el.constructor as any).styles].flat(Infinity).map((style: { cssText: string }) => style.cssText).join('\n'));
    for (const side of ['bottom', 'left', 'right']) expect(sheet).toContain(`env(safe-area-inset-${side}, 0px)`);
    const size = await resolveToken(page, T('container-size-docked'));
    const pad = await resolveToken(page, T('container-padding-inline-docked'));
    const before = await bounds(bar(page, 'docked'));
    await bar(page, 'docked').evaluate((el) => el.setAttribute('style', '--_inset-bottom: 34px; --_inset-left: 12px; --_inset-right: 20px'));
    const own = await bounds(bar(page, 'docked'));
    expect(own.height).toBe(before.height + 34);
    expect(await bounds(container(page, 'docked'))).toEqual(own);
    const first = await bounds(inner(page, 'docked', 0));
    const last = await bounds(inner(page, 'docked', 3));
    // Above the bottom inset, centred in the toolbar's own size; inside the side insets by the padding.
    expect(first.y + first.height / 2).toBeCloseTo(own.y + size / 2, 1);
    expect(first.x - own.x).toBeCloseTo(12 + pad, 1);
    expect(own.x + own.width - (last.x + last.width)).toBeCloseTo(20 + pad, 1);
  });

  test('TBR-4: floating — its color, elevation, corners and edge; as long as its items (padding-inline at each end, the gap between them or as much more as TBR-16 keeps for their targets), container.size.floating across, every item centred', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const size = await resolveToken(page, T('container-size-floating'));
    const pad = await resolveToken(page, T('container-padding-inline-floating'));
    const gap = await resolveToken(page, T('container-gap-floating'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    for (const id of ['floating', 'floating-filled-action']) {
      const own = await bounds(bar(page, id));
      const boxes = await Promise.all([0, 1, 2, 3].map((n) => bounds(inner(page, id, n))));
      expect(own.height, id).toBeCloseTo(size, 1);
      expect(boxes[0].x - own.x, id).toBeCloseTo(pad, 1);
      expect(own.x + own.width - (boxes[3].x + boxes[3].width), id).toBeCloseTo(pad, 1);
      for (const n of [1, 2, 3]) expect(boxes[n].x - (boxes[n - 1].x + boxes[n - 1].width), id).toBeCloseTo(kept(gap, touch, boxes[n - 1].width, boxes[n].width), 1);
      // As long as its items need, and no longer.
      expect(own.width, id).toBeCloseTo(2 * pad + boxes.reduce((sum, box) => sum + box.width, 0) + [1, 2, 3].reduce((sum, n) => sum + kept(gap, touch, boxes[n - 1].width, boxes[n].width), 0), 1);
      for (const box of boxes) expect(box.y + box.height / 2, id).toBeCloseTo(own.y + own.height / 2, 1);
    }
    const surface = container(page, 'floating');
    expect(await css(surface, 'background-color')).toBe(await resolveColor(page, T('container-color-floating')));
    expect(await css(surface, 'box-shadow')).toBe(await shadowOf(page, `var(${T('container-elevation-floating')}), inset 0 0 0 var(${T('outline-width')}) var(${T('outline-color-floating')})`));
    // corner.full: a pill, drawn round whatever the smoothing (the emitter's pill mark).
    expect(await px(surface, 'border-top-left-radius')).toBe(await resolveToken(page, T('container-shape-floating')));
    expect(await surface.getAttribute('data-tanrei-shape')).toBe('');
    expect((await css(surface, '--tanrei-corner-pill')).trim()).toBe('1');
    // The docked and floating toolbars differ at rest.
    expect(await css(surface, 'box-shadow')).not.toBe(await css(container(page, 'docked'), 'box-shadow'));
  });

  test('TBR-4: a floating toolbar whose corners are not a pill eases them by sys.shape.corner-smoothing (cupertino)', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, system: 'cupertino' });
    await override(page, { [T('container-shape-floating')]: '12px', [T('container-shape-floating-pill')]: '0' });
    const smoothing = Number.parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tanrei-sys-shape-corner-smoothing')));
    expect(smoothing).toBeGreaterThan(0);
    const surface = container(page, 'floating');
    if (await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'))) {
      expect(await px(surface, 'border-top-left-radius')).toBeCloseTo(12 * (1 + 0.4 * smoothing), 2);
      expect(await css(surface, 'corner-top-left-shape')).toMatch(/^superellipse/);
    } else {
      expect(await px(surface, 'border-top-left-radius')).toBeCloseTo(12, 2);
    }
  });

  test('TBR-5: floating — laid out at its own size where its layout places it, with no scrim, reading no inset', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const own = await bounds(bar(page, 'floating'));
    const stage = await bounds(page.locator('[data-fixture="floating"]'));
    // The stage centres it: it neither positions nor stretches itself.
    expect(await css(bar(page, 'floating'), 'position')).toBe('static');
    expect(own.width).toBeLessThan(stage.width);
    expect(own.x + own.width / 2).toBeCloseTo(stage.x + stage.width / 2, 1);
    expect(own.y + own.height / 2).toBeCloseTo(stage.y + stage.height / 2, 1);
    // Nothing but its surface, a slot for each item, the spaces between them (TBR-16) and the box that holds an
    // anchored menu out of the line (TBR-24): no scrim.
    expect(await bar(page, 'floating').evaluate((el) => [...new Set([...el.shadowRoot!.querySelectorAll('*')].map((n) => `${n.localName}.${n.className}`))])).toEqual(['div.container', 'slot.unit', 'span.space', 'span.menus', 'slot.menus-slot']);
    // No inset reaches it.
    await bar(page, 'floating').evaluate((el) => el.setAttribute('style', '--_inset-bottom: 34px; --_inset-left: 12px; --_inset-right: 20px'));
    expect(await bounds(bar(page, 'floating'))).toEqual(own);
  });

  test('TBR-6: vertical floating — the items stacked top to bottom in order, the paddings and gap along the column, container.size.floating wide; a docked toolbar stays horizontal and a debug build says so', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [...spec.fixtures, fixture('docked-vertical', GLYPHS.slice(0, 3).map((g) => a(g)), { variant: 'docked', orientation: 'vertical' })],
    });
    const size = await resolveToken(page, T('container-size-floating'));
    const pad = await resolveToken(page, T('container-padding-inline-floating'));
    const gap = await resolveToken(page, T('container-gap-floating'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const own = await bounds(bar(page, 'floating-vertical'));
    const boxes = await Promise.all([0, 1, 2].map((n) => bounds(inner(page, 'floating-vertical', n))));
    expect(own.width).toBeCloseTo(size, 1);
    expect(boxes[0].y - own.y).toBeCloseTo(pad, 1);
    expect(own.y + own.height - (boxes[2].y + boxes[2].height)).toBeCloseTo(pad, 1);
    // TBR-16: the gap, or what the items' targets need, along the column.
    for (const n of [1, 2]) expect(boxes[n].y - (boxes[n - 1].y + boxes[n - 1].height)).toBeCloseTo(kept(gap, touch, boxes[n - 1].height, boxes[n].height), 1);
    expect(own.height).toBeCloseTo(2 * pad + boxes.reduce((sum, box) => sum + box.height, 0) + 2 * kept(gap, touch, boxes[0].height, boxes[1].height), 1);
    for (const box of boxes) expect(box.x + box.width / 2).toBeCloseTo(own.x + own.width / 2, 1);
    await expect(item(page, 'floating-vertical', 0)).toHaveText('add');
    // Centred in its 96 × 240 stage.
    const stage = await bounds(page.locator('[data-fixture="floating-vertical"]'));
    expect([stage.width, stage.height]).toEqual([96, 240]);
    expect(own.y + own.height / 2).toBeCloseTo(stage.y + stage.height / 2, 1);
    // Docked and vertical: laid out as a horizontal docked toolbar, and reported.
    const docked = await Promise.all([0, 1, 2].map((n) => bounds(inner(page, 'docked-vertical', n))));
    for (const box of docked) expect(box.y).toBeCloseTo(docked[0].y, 1);
    expect((await bounds(bar(page, 'docked-vertical'))).height).toBeCloseTo(await resolveToken(page, T('container-size-docked')), 1);
    await expect(bar(page, 'docked-vertical')).toHaveAttribute('aria-orientation', 'horizontal');
    await expect.poll(() => seen.filter((w) => w.includes('TBR-6')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/a docked toolbar is horizontal; orientation "vertical" is for an inline or a floating toolbar \(TBR-6\)/);
  });

  test('TBR-7: right-to-left lays a horizontal toolbar’s items out from the right, in reading order; a vertical toolbar keeps its top-to-bottom order', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const pad = await resolveToken(page, T('container-padding-inline-docked'));
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    for (const id of ['docked', 'floating']) {
      const xs = await Promise.all([0, 1, 2, 3].map(async (n) => (await bounds(inner(page, id, n))).x));
      expect([...xs].sort((p, q) => q - p), id).toEqual(xs);
    }
    const own = await bounds(bar(page, 'docked'));
    const first = await bounds(inner(page, 'docked', 0));
    expect(own.x + own.width - (first.x + first.width)).toBeCloseTo(pad, 1);
    const ys = await Promise.all([0, 1, 2].map(async (n) => (await bounds(inner(page, 'floating-vertical', n))).y));
    expect([...ys].sort((p, q) => p - q)).toEqual(ys);
  });

  test('TBR-8: with overflow scroll, items that need more length than the toolbar has keep their size and the minimum gap, never wrap, scroll along its axis, and a focused item is brought fully into view; nothing is hidden and nothing is reported', async ({ page }) => {
    const seen = warnings(page);
    const many = GLYPHS.map((g) => a(g));
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [fixture('crowded', many, { variant: 'docked', overflow: 'scroll' }), fixture('crowded-floating', many, { variant: 'floating', overflow: 'scroll' }), fixture('crowded-vertical', many.slice(0, 7), { variant: 'floating', orientation: 'vertical', overflow: 'scroll' })],
    });
    // A floating toolbar is as long as its items, never longer than its container: here a 200 px block.
    await page.addStyleTag({ content: `.stage[data-fixture='crowded'] { inline-size: 200px; } .stage[data-fixture='crowded-floating'] { display: block !important; inline-size: 200px !important; }` });
    const size = await resolveToken(page, '--tanrei-comp-button-container-height-medium');
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    // The least space between two items: docked, the gap; floating, what TBR-16 lays between them.
    const least = { crowded: await resolveToken(page, T('container-gap-docked')), 'crowded-floating': kept(await resolveToken(page, T('container-gap-floating')), touch, size, size) };
    for (const id of ['crowded', 'crowded-floating'] as const) {
      const gap = least[id];
      await expect.poll(async () => (await bounds(bar(page, id))).width, id).toBeLessThanOrEqual(200);
      const boxes = await Promise.all(GLYPHS.map((_, n) => bounds(inner(page, id, n))));
      for (const box of boxes) {
        expect(box.width, id).toBeCloseTo(size, 1);
        expect(box.y, id).toBeCloseTo(boxes[0].y, 1);
      }
      for (const n of [1, 2, 3]) expect(boxes[n].x - (boxes[n - 1].x + boxes[n - 1].width), id).toBeCloseTo(gap, 1);
      const surface = container(page, id);
      await expect.poll(() => css(surface, 'overflow-x'), id).toBe('auto');
      expect(await surface.evaluate((el) => el.scrollWidth - el.clientWidth), id).toBeGreaterThan(0);
    }
    // Focus moved to the last item scrolls it fully into view, inside the padding; Home brings the first back.
    const pad = await resolveToken(page, T('container-padding-inline-docked'));
    await tabTo(page, item(page, 'crowded', 0));
    await page.keyboard.press('End');
    await expect(item(page, 'crowded', GLYPHS.length - 1)).toBeFocused();
    const port = await bounds(container(page, 'crowded'));
    const last = await bounds(inner(page, 'crowded', GLYPHS.length - 1));
    expect(last.x + last.width).toBeLessThanOrEqual(port.x + port.width - pad + 0.5);
    expect(last.x).toBeGreaterThanOrEqual(port.x);
    await page.keyboard.press('Home');
    await expect(item(page, 'crowded', 0)).toBeFocused();
    const first = await bounds(inner(page, 'crowded', 0));
    expect(first.x).toBeGreaterThanOrEqual(port.x + pad - 0.5);
    // A column scrolls too.
    const column = container(page, 'crowded-vertical');
    await expect.poll(() => css(column, 'overflow-y')).toBe('auto');
    await tabTo(page, item(page, 'crowded-vertical', 0));
    await page.keyboard.press('End');
    const [colPort, colLast] = [await bounds(column), await bounds(inner(page, 'crowded-vertical', 6))];
    expect(colLast.y + colLast.height).toBeLessThanOrEqual(colPort.y + colPort.height + 0.5);
    // Nothing is hidden: no overflow button is drawn. The toolbar has its overflow menu now, so nothing is reported.
    for (const id of ['crowded', 'crowded-floating', 'crowded-vertical']) expect(await bar(page, id).evaluate((el) => el.shadowRoot!.querySelector('.overflow')), id).toBeNull();
    expect(seen.filter((w) => w.includes('TBR-8'))).toEqual([]);
  });

  test('TBR-8: a wheel turned on past the end of a toolbar that scrolls, along its axis, and turned again after a pause, leaves the page behind where it was', async ({ page }) => {
    const many = GLYPHS.map((g) => a(g));
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [fixture('crowded', many, { variant: 'docked', overflow: 'scroll' }), fixture('crowded-vertical', many.slice(0, 7), { variant: 'floating', orientation: 'vertical', overflow: 'scroll' })],
    });
    await page.addStyleTag({ content: `.stage[data-fixture='crowded'] { inline-size: 200px; }` });
    await expect.poll(() => css(container(page, 'crowded'), 'overflow-x')).toBe('auto');
    await expectWheelKeptFromPage(page, container(page, 'crowded'), 'inline');
    await expect.poll(() => css(container(page, 'crowded-vertical'), 'overflow-y')).toBe('auto');
    await expectWheelKeptFromPage(page, container(page, 'crowded-vertical'), 'block');
  });

  test('TBR-8: a toolbar whose items fit does not scroll and clips nothing', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    // inline-scroll-pinned is the one fixture whose items scroll (TBR-30); a box inside its container scrolls them.
    for (const f of spec.fixtures.filter((each) => each.id !== 'inline-scroll-pinned')) {
      expect(await css(container(page, f.id), 'overflow-x'), f.id).toBe('visible');
      expect(await container(page, f.id).evaluate((el) => el.classList.contains('scrolls')), f.id).toBe(false);
    }
  });

  test('TBR-14: enlarged text grows the toolbar across its axis to hold its items (its size is a minimum); it scales none of them itself', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const before = { bar: await bounds(bar(page, 'docked-button')), send: await bounds(inner(page, 'docked-button', 3)), icon: await bounds(inner(page, 'docked-button', 0)) };
    await override(page, { '--tanrei-dial-type-base': '48px' });
    await expect.poll(async () => (await bounds(inner(page, 'docked-button', 3))).height).toBeGreaterThan(before.send.height);
    const after = { bar: await bounds(bar(page, 'docked-button')), send: await bounds(inner(page, 'docked-button', 3)), icon: await bounds(inner(page, 'docked-button', 0)) };
    const pad = await resolveToken(page, T('container-padding-inline-docked'));
    expect(after.bar.height).toBeGreaterThanOrEqual(after.send.height);
    expect(after.bar.height).toBeGreaterThan(before.bar.height);
    expect([after.icon.width, after.icon.height]).toEqual([before.icon.width, before.icon.height]);
    // Still inside: the Button's end at the padding.
    expect(after.bar.x + after.bar.width - (after.send.x + after.send.width)).toBeCloseTo(pad, 1);
  });
});

test.describe('items', () => {
  test('TBR-9: each item renders as the icon button or Button it is, from its own tokens, variant and size, with its own press, toggle, disabled behaviour and events', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const iconSize = await resolveToken(page, '--tanrei-comp-button-container-height-medium');
    expect((await bounds(inner(page, 'floating', 1))).width).toBeCloseTo(iconSize, 1);
    expect(await css(inner(page, 'floating-filled-action', 3), 'background-color')).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
    expect(await css(inner(page, 'floating', 0), 'background-color')).toBe(await resolveColor(page, '--tanrei-comp-button-text-selected-container-color'));
    expect(await css(inner(page, 'docked-button', 3), 'background-color')).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
    expect(await css(inner(page, 'docked-one-item', 0), 'background-color')).toBe(await resolveColor(page, '--tanrei-comp-button-tonal-container-color'));
    expect((await bounds(inner(page, 'docked-button', 3))).height).toBeCloseTo(await resolveToken(page, '--tanrei-comp-button-container-height-medium'), 1);
    expect(await px(inner(page, 'docked-button', 3), 'border-top-left-radius')).toBe(await resolveToken(page, '--tanrei-comp-button-container-shape'));
    // A Button's label stays on one line (the toolbar never narrows or wraps an item).
    expect(await css(inner(page, 'docked-button', 3), 'white-space')).toBe('nowrap');
    await inner(page, 'floating', 2).hover();
    // Underline is a toggle that is off: its hovered fill is its unselected look's (BTN-15).
    await expect.poll(() => css(inner(page, 'floating', 2), 'background-color')).toBe(await resolveColor(page, '--tanrei-comp-button-text-hovered-unselected-container-color'));
    await wire(page);
    await inner(page, 'floating', 1).click();
    await inner(page, 'docked-button', 3).click();
    await inner(page, 'docked-disabled-item', 1).click({ force: true });
    expect(await log(page)).toEqual(['click:format_italic', 'change:format_italic:true', 'click:Send']);
    await expect(inner(page, 'floating', 1)).toHaveAttribute('aria-pressed', 'true');
    await expect(inner(page, 'floating', 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(inner(page, 'docked-disabled-item', 1)).toBeDisabled();
  });

  /**
   * TBR-9: what one toggle item draws and exposes in one frame — its container, label and icon colors as one number
   * that changes whenever any of them does, its selected and its aria-pressed. The item is the `n`th toggle Button in
   * the toolbar's tree (a group's included), counted on the root's `data-toggle`.
   */
  const toggleFrame: Probe = (root) => {
    const toggle = root.querySelectorAll('tanrei-button[toggle]')[Number((root as HTMLElement).dataset.toggle)] as (HTMLElement & { selected?: boolean }) | undefined;
    const native = toggle?.shadowRoot?.querySelector('[part="container"]');
    if (!toggle || !native) return {};
    const parts = [native, native.querySelector('.label'), native.querySelector('.icon')].filter((part): part is Element => !!part).map((part) => getComputedStyle(part));
    const drawn = parts.map((style) => `${style.backgroundColor} ${style.color} ${style.boxShadow}`).join(' ');
    return {
      look: (drawn.match(/[\d.]+/g) ?? []).reduce((sum, n, i) => sum + Number(n) * (i + 1), 0),
      selected: !!toggle.selected,
      pressed: native.getAttribute('aria-pressed') ?? '',
    };
  };
  /** The toggle items each fixture that holds one draws (not hidden into its overflow menu), by their place among its toggle Buttons. */
  const shownToggles = (page: P, id: string) =>
    bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button[toggle]')].map((toggle, n) => ({ n, shown: (toggle as HTMLElement).checkVisibility() })).filter((t) => t.shown).map((t) => t.n));
  const switchToggle = (page: P, id: string, n: number) =>
    bar(page, id).evaluate(async (el, index) => {
      const toggle = el.querySelectorAll('tanrei-button[toggle]')[index] as HTMLElement & { selected: boolean; updateComplete: Promise<unknown> };
      toggle.selected = !toggle.selected;
      await toggle.updateComplete;
    }, n);
  const stage = (page: P, id: string) => page.locator(`[data-fixture="${id}"]`);
  const TOGGLE_FIXTURES = ['floating', 'inline-formatting', 'inline-separation-gap', 'inline-labelled-toggles', 'inline-selection-groups', 'inline-fields', 'inline-formatting-control-height-32'];

  test('TBR-9: the fixtures a toggle item’s change of look is sampled in — every fixture that holds a toggle', () => {
    expect(spec.fixtures.filter((f) => JSON.stringify(f.items).includes('"toggle":true')).map((f) => f.id)).toEqual(TOGGLE_FIXTURES);
  });
  // One test per fixture, so each stays a few samplings long on a slow runner.
  for (const id of TOGGLE_FIXTURES) {
    test(`TBR-9: a toggle item changes between its selected and unselected looks as its Button does — over more than one frame on the state duration of its size and the Button’s state easing — and the toolbar adds no motion of its own — ${id}`, async ({ page }) => {
      await mountFixtures(page, spec, { icons: true, reducedMotion: false, fixtures: spec.fixtures.filter((f) => f.id === id) });
      await page.mouse.move(0, 0);
      // The toolbar's items are medium unless the product says otherwise: the state role's default pace.
      const duration = await resolveToken(page, '--tanrei-comp-button-motion-state-duration-medium', 'duration');
      expect(duration).toBe(await resolveToken(page, '--tanrei-sys-motion-role-state-default', 'duration'));
      const easing = await resolveEasing(page, '--tanrei-comp-button-motion-state-easing');
      const shown = await shownToggles(page, id);
      expect(shown.length, `${id}: toggles drawn`).toBeGreaterThan(0);
      for (const n of shown) {
        await stage(page, id).evaluate((el: HTMLElement, at) => (el.dataset.toggle = String(at)), n);
        const seen = await sampleFrames(stage(page, id), () => switchToggle(page, id, n), { elements: false, probe: toggleFrame });
        const name = `${id}, toggle ${n}`;
        expect(seen.rest.probe.selected, name).toBe(!seen.before.probe.selected);
        // Not one frame: the look changes over several.
        expectAnimated(seen, 'look');
        // Its own motions only, on its size's duration and the Button's curve: the toolbar starts none.
        expect(seen.motions.length, name).toBeGreaterThan(0);
        for (const motion of seen.motions) {
          expect(motion.on, `${name}: ${motion.name} is the item's`).not.toMatch(/^div\.container|^tanrei-toolbar/);
          if (/^(background-color|color|box-shadow)$/.test(motion.name)) expect([name, motion.name, motion.duration, motion.easing]).toEqual([name, motion.name, duration, easing]);
        }
        await motionEnded(bar(page, id));
      }
    });
  }

  test('TBR-9: what a switched toggle item exposes changes at once, not at the end of its motion — in its first frame its selected and aria-pressed are new, its look where it was', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, reducedMotion: false, fixtures: spec.fixtures.filter((f) => f.id === 'inline-labelled-toggles') });
    const id = 'inline-labelled-toggles';
    await stage(page, id).evaluate((el: HTMLElement) => (el.dataset.toggle = '1'));
    for (const to of [true, false]) {
      const before = await stage(page, id).evaluate(toggleFrame);
      const frozen = await freezeFirstFrame(stage(page, id), () => switchToggle(page, id, 1), { probe: toggleFrame });
      try {
        expect(frozen.frame.probe, `Assigned to me ${to ? 'on' : 'off'}`).toMatchObject({ selected: to, pressed: String(to), look: before.look });
        await expect(bar(page, id).getByRole('button', { name: 'Assigned to me', pressed: to })).toHaveCount(1);
      } finally {
        await frozen.release();
      }
      await motionEnded(bar(page, id));
    }
  });

  test('TBR-9: a toggle item’s look changes at once under reduced motion, and in the frames in which the toolbar is first drawn', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, reducedMotion: true, fixtures: spec.fixtures.filter((f) => TOGGLE_FIXTURES.includes(f.id)) });
    for (const id of TOGGLE_FIXTURES) {
      const [n] = await shownToggles(page, id);
      await stage(page, id).evaluate((el: HTMLElement, at) => (el.dataset.toggle = String(at)), n!);
      const seen = await sampleFrames(stage(page, id), () => switchToggle(page, id, n!), { elements: false, probe: toggleFrame });
      expect(seen.rest.probe.selected, id).toBe(!seen.before.probe.selected);
      expectFirstFrameAtRest(seen);
      expect(seen.motions.filter((motion) => /^(background-color|color|box-shadow)$/.test(motion.name)), id).toEqual([]);
    }
    // First drawn, with motion allowed: a toolbar put in the page whose toggle is switched while it settles draws the
    // toggle's new look from its first frame.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const id = 'inline-labelled-toggles';
    const first = await sampleFrames(stage(page, id), () =>
      stage(page, id).evaluate(async (box: HTMLElement) => {
        box.dataset.toggle = '0';
        box.replaceChildren();
        box.insertAdjacentHTML('beforeend', '<tanrei-toolbar label="Late"><tanrei-button variant="outlined" toggle>Late</tanrei-button></tanrei-toolbar>');
        const toggle = box.querySelector('tanrei-button') as HTMLElement & { selected: boolean; updateComplete: Promise<unknown> };
        await toggle.updateComplete;
        toggle.selected = true;
        await toggle.updateComplete;
      }),
      { elements: false, probe: toggleFrame },
    );
    expect(first.rest.probe.selected).toBe(true);
    const drawn = first.frames.filter((frame) => 'look' in frame.probe);
    expect(drawn.length, 'the late toolbar is drawn').toBeGreaterThan(0);
    for (const frame of drawn) expect(frame.probe, `frame ${frame.index}`).toEqual(first.rest.probe);
  });

  test('TBR-9: between two items the hit areas never overlap — in a floating toolbar they meet where the lengths TBR-16 keeps for the two items meet, in a docked one at the middle of the gap; an item reaches its whole target where it has no neighbour, and along a spread docked row', async ({ page }) => {
    const small = ['edit', 'ink_highlighter', 'ink_eraser'].map((g) => a(g, { size: 'small' }));
    await mountFixtures(page, spec, {
      icons: true,
      // The stages a pointer is moved over come first, inside the window.
      fixtures: [fixture('close', small, { variant: 'floating' }), fixture('close-vertical', small, { variant: 'floating', orientation: 'vertical' }), fixture('small', small, { variant: 'floating' }), ...spec.fixtures],
      // The default system draws every item at least its 36 target, so nothing reaches and nothing caps; under a
      // platform guideline's targets (44 for a pointer, 48 for touch) the small items (36) reach and are capped.
      lead: '<style>:root { --tanrei-sys-target-pointer: 44px; --tanrei-sys-target-touch: 48px; }</style>',
    });
    const pointer = await resolveToken(page, '--tanrei-sys-target-pointer');
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const hit = (id: string, n: number) =>
      inner(page, id, n).evaluate((el) => {
        const r = getComputedStyle(el, '::before');
        const box = el.getBoundingClientRect();
        return { left: box.left + Number.parseFloat(r.left), right: box.right - Number.parseFloat(r.right), top: box.top + Number.parseFloat(r.top), bottom: box.bottom - Number.parseFloat(r.bottom) };
      });
    // The default system: the small items stand what they lack of the touch target apart, and their hit areas — as far
    // as a fine pointer's target reaches — never pass the middle of that space.
    const [p, q] = [await bounds(inner(page, 'small', 0)), await bounds(inner(page, 'small', 1))];
    const apart = q.x - (p.x + p.width);
    expect(apart).toBeCloseTo(touch - p.width, 1);
    const reach = Math.max(0, (pointer - p.width) / 2);
    await expect.poll(async () => (await hit('small', 0)).right).toBeCloseTo(p.x + p.width + Math.min(reach, apart / 2), 1);
    expect((await hit('small', 1)).left).toBeCloseTo(q.x - Math.min(reach, apart / 2), 1);
    expect((await hit('small', 0)).right).toBeLessThanOrEqual((await hit('small', 1)).left + 0.01);
    // A layer in which the items keep no length (sys.target.touch 0) while a fine pointer's target is wider than an
    // item: they touch, each would reach over its neighbour alone, and each stops at the seam.
    await page.evaluate(() => {
      for (const id of ['close', 'close-vertical']) (document.querySelector(`[data-fixture="${id}"]`) as HTMLElement).style.setProperty('--tanrei-sys-target-touch', '0px');
    });
    await expect.poll(async () => (await bounds(inner(page, 'close', 1))).x - (await bounds(inner(page, 'close', 0))).x).toBeCloseTo(p.width, 1);
    const [s0, s1] = [await bounds(inner(page, 'close', 0)), await bounds(inner(page, 'close', 1))];
    expect(reach, 'a fine pointer’s target is wider than a small item').toBeGreaterThan(0);
    await expect.poll(async () => (await hit('close', 0)).right).toBeCloseTo(s0.x + s0.width, 1);
    const [h0, h1] = [await hit('close', 0), await hit('close', 1)];
    expect(h1.left).toBeCloseTo(s1.x, 1);
    expect(h0.left).toBeCloseTo(s0.x - reach, 1);
    // Across the row the target is whole.
    expect(h0.bottom - h0.top).toBeCloseTo(pointer, 1);
    await wire(page);
    const y = s0.y + s0.height / 2;
    await page.mouse.click(s0.x + s0.width - 1, y); // beside the seam, in the first
    await page.mouse.click(s1.x + 1, y); // beside the seam, in the second
    await page.mouse.click(s0.x - reach + 1, y); // the first's outer end, as far as it reaches alone
    expect(await log(page)).toEqual(['click:edit', 'click:ink_highlighter', 'click:edit']);
    // A column caps above and below, and is whole across.
    const [v0, v1] = [await bounds(inner(page, 'close-vertical', 0)), await bounds(inner(page, 'close-vertical', 1))];
    expect(v1.y).toBeCloseTo(v0.y + v0.height, 1);
    const [c0, c1] = [await hit('close-vertical', 0), await hit('close-vertical', 1)];
    expect(c0.bottom).toBeCloseTo(v0.y + v0.height, 1);
    expect(c1.top).toBeCloseTo(v1.y, 1);
    expect(c0.top).toBeCloseTo(v0.y - reach, 1);
    expect(c0.right - c0.left).toBeCloseTo(pointer, 1);
    // A spread docked row leaves room: each item reaches its whole target along the row.
    const d = await bounds(inner(page, 'docked', 1));
    const hd = await hit('docked', 1);
    expect(hd.right - hd.left).toBeCloseTo(Math.max(pointer, d.width), 1);
    // RTL mirrors the caps: the first item's capped side is now its left.
    await page.evaluate(() => document.querySelector('[data-fixture="close"]')!.setAttribute('dir', 'rtl'));
    await expect.poll(async () => {
      const [r0, rb] = [await hit('close', 0), await bounds(inner(page, 'close', 0))];
      return Math.round((rb.x - r0.left) * 100) / 100;
    }).toBeCloseTo(0, 1);
    expect((await hit('close', 0)).right).toBeCloseTo((await bounds(inner(page, 'close', 0))).x + s0.width + reach, 1);
  });

  test('TBR-9: the hit areas follow the gaps when the tokens change them — also where the toolbar keeps its length, wider spaces between a group’s items making up for a narrower line between two groups — and the overflow button’s, as an item’s, stops at the middle of the gap to the item before it', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-separation-gap' || f.id === 'inline-overflow-pinned') });
    // Targets that every item lacks (48 over 40), and a layer that narrows the inline gap and the gap of a line to 2:
    // a group’s items move apart to keep their lengths (TBR-16), the line between the groups narrows, and in the
    // default system the two make up for each other.
    await override(page, { '--tanrei-sys-target-pointer': '48px', '--tanrei-sys-target-touch': '48px', [T('container-gap-inline')]: '2px', [T('group-gap')]: '2px' });
    const reaches = (id: string) =>
      bar(page, id).evaluate((toolbar) => {
        const buttons: HTMLElement[] = [];
        const walk = (root: ParentNode) => {
          for (const el of root.querySelectorAll('*')) {
            if (el.localName === 'tanrei-button' && el.shadowRoot) buttons.push(el.shadowRoot.querySelector('button')!);
            if (el.shadowRoot && el.localName !== 'tanrei-button') walk(el.shadowRoot);
          }
        };
        walk(toolbar);
        walk(toolbar.shadowRoot!);
        return buttons
          .map((el) => {
            const box = el.getBoundingClientRect();
            const r = getComputedStyle(el, '::before');
            return { name: el.getAttribute('aria-label') ?? el.textContent!.trim(), start: box.left, end: box.right, reachStart: box.left + Number.parseFloat(r.left), reachEnd: box.right - Number.parseFloat(r.right) };
          })
          .filter((b) => b.end - b.start > 0)
          .sort((a, b) => a.start - b.start);
      });
    for (const id of ['inline-separation-gap', 'inline-overflow-pinned']) {
      // Between every two neighbours: neither hit area passes the middle of the gap between their visible bounds.
      const past = async () => {
        const row = await reaches(id);
        return row.slice(1).flatMap((b, n) => {
          const a = row[n];
          const middle = (a.end + b.start) / 2;
          return [...(a.reachEnd > middle + 0.01 ? [`${a.name} reaches past the middle toward ${b.name}`] : []), ...(b.reachStart < middle - 0.01 ? [`${b.name} reaches past the middle toward ${a.name}`] : [])];
        });
      };
      await expect.poll(past, `${id}: no hit area passes the middle of a gap`).toEqual([]);
    }
    // The overflow button is shown in the pinned fixture, and reaches what it lacks where the room allows: its whole target past its end.
    const row = await reaches('inline-overflow-pinned');
    const overflow = row.find((b) => b.name === 'More actions')!;
    expect(overflow, 'the overflow button is shown').toBeTruthy();
    expect(overflow.reachEnd - overflow.end).toBeCloseTo((48 - (overflow.end - overflow.start)) / 2, 1);
  });

  test('TBR-9: under a coarse pointer every item of a floating toolbar keeps its whole touch target in the default system — the hit areas of two neighbours meet where their kept lengths meet — whatever its size', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'touch emulation through CDP');
    await mountFixtures(page, spec, { icons: true, fixtures: [...spec.fixtures, fixture('small', ['edit', 'ink_highlighter', 'ink_eraser'].map((g) => a(g, { size: 'small' })), { variant: 'floating' })] });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const hit = (id: string, n: number) =>
      inner(page, id, n).evaluate((el) => {
        const r = getComputedStyle(el, '::before');
        const box = el.getBoundingClientRect();
        return { left: box.left + Number.parseFloat(r.left), right: box.right - Number.parseFloat(r.right), top: box.top + Number.parseFloat(r.top), bottom: box.bottom - Number.parseFloat(r.bottom) };
      });
    // TBR-9's verify: every item is at least the touch target along the axis and across it, the middle ones too.
    for (const [id, count] of [['floating', 4], ['floating-filled-action', 4], ['small', 3]] as const) {
      for (let n = 0; n < count; n++) {
        await expect.poll(async () => { const h = await hit(id, n); return h.right - h.left; }, `${id} ${n}`).toBeGreaterThanOrEqual(touch - 0.5);
        const h = await hit(id, n);
        expect(h.bottom - h.top, `${id} ${n}`).toBeGreaterThanOrEqual(touch - 0.5);
        // …and stops where its neighbour's begins: they meet, and never overlap.
        if (n > 0) expect(h.left, `${id} ${n}`).toBeCloseTo((await hit(id, n - 1)).right, 1);
      }
    }
    for (let n = 0; n < 3; n++) {
      const h = await hit('floating-vertical', n);
      expect(h.bottom - h.top, `column ${n}`).toBeGreaterThanOrEqual(touch - 0.5);
      if (n > 0) expect(h.top, `column ${n}`).toBeCloseTo((await hit('floating-vertical', n - 1)).bottom, 1);
    }
    for (const id of ['docked', 'docked-button']) for (const n of [0, 1, 2, 3]) { const h = await hit(id, n); expect(h.right - h.left, `${id} ${n}`).toBeGreaterThanOrEqual(touch - 0.5); }
  });

  test('TBR-16: in the default system, whose touch target (36) no medium or large Button is shorter than, a floating toolbar’s items touch — four medium icon-only Buttons 168 long, large ones touching too, small ones (28) 8 apart, in a row and in a column', async ({ page }) => {
    const row = (size: string, count = 3) => GLYPHS.slice(0, count).map((g) => a(g, { size }));
    await mountFixtures(page, spec, { icons: true, fixtures: [...spec.fixtures, fixture('large', row('large'), { variant: 'floating' }), fixture('small', row('small'), { variant: 'floating' }), fixture('small-vertical', row('small'), { variant: 'floating', orientation: 'vertical' })] as Fixture[] });
    const [gap, touch, pad] = [await resolveToken(page, T('container-gap-floating')), await resolveToken(page, '--tanrei-sys-target-touch'), await resolveToken(page, T('container-padding-inline-floating'))];
    expect([gap, touch, pad]).toEqual([0, 36, 12]);
    const apart = (id: string, count: number, column = false) =>
      expect.poll(async () => {
        const boxes = await Promise.all(Array.from({ length: count }, (_, n) => bounds(inner(page, id, n))));
        return boxes.slice(1).map((box, n) => Math.round((column ? box.y - (boxes[n].y + boxes[n].height) : box.x - (boxes[n].x + boxes[n].width)) * 100) / 100);
      }, id);
    await apart('floating', 4).toEqual([0, 0, 0]);
    expect((await bounds(bar(page, 'floating'))).width).toBe(4 * 36 + 2 * pad);
    await apart('floating-vertical', 3, true).toEqual([0, 0]);
    await apart('large', 3).toEqual([0, 0]);
    // A small Button (28) lacks 8 of the target: two stand 4 + 4 apart.
    await apart('small', 3).toEqual([8, 8]);
    await apart('small-vertical', 3, true).toEqual([8, 8]);
  });

  test('TBR-16: a floating toolbar lays its items container.gap.floating apart and moves two neighbours further only as far as each needs to keep sys.target.touch of length along the axis — under a 48 touch target medium items 12 apart and the toolbar 204 long, large ones touching, small ones 12 apart, every size touching where the target is 0 — along the column when vertical, the same for every pointer, with nothing of an item changed; a docked toolbar is unchanged', async ({ page }) => {
    const row = (size: string, count = 3) => GLYPHS.slice(0, count).map((g) => a(g, { size }));
    const fixtures = [
      ...spec.fixtures,
      fixture('large', row('large'), { variant: 'floating' }),
      fixture('small', row('small'), { variant: 'floating' }),
      fixture('mixed', [a('edit', { size: 'small' }), a('link'), a('add', { size: 'large' }), a('remove', { size: 'small' })], { variant: 'floating' }),
      fixture('small-vertical', row('small'), { variant: 'floating', orientation: 'vertical' }),
      fixture('text', [{ kind: 'button', props: { variant: 'text', size: 'small' }, content: 'OK' }, a('link'), { kind: 'button', props: { variant: 'filled' }, content: 'Publish' }], { variant: 'floating' }),
      ...['medium', 'large', 'small'].map((size) => fixture(`zero-${size}`, row(size), { variant: 'floating' })),
      fixture('wide-gap', row('medium'), { variant: 'floating' }),
      fixture('docked-small', row('small', 4), { variant: 'docked' }),
    ] as Fixture[];
    // A system whose touch target is larger than its Buttons (a platform guideline's 48), set before the toolbars are
    // laid out: the default system's (36) is no Button's shortfall (the test above).
    await mountFixtures(page, spec, { icons: true, fixtures, lead: '<style>:root { --tanrei-sys-target-touch: 48px; }</style>' });
    const gap = await resolveToken(page, T('container-gap-floating'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const pad = await resolveToken(page, T('container-padding-inline-floating'));
    // The gap is 0 and the target 48.
    expect([gap, touch, pad]).toEqual([0, 48, 12]);
    const along = async (id: string, count: number, column = false) => {
      const boxes = await Promise.all(Array.from({ length: count }, (_, n) => bounds(inner(page, id, n))));
      return { lengths: boxes.map((box) => (column ? box.height : box.width)), apart: boxes.slice(1).map((box, n) => (column ? box.y - (boxes[n].y + boxes[n].height) : box.x - (boxes[n].x + boxes[n].width))) };
    };
    const settled = (id: string, count: number, expected: number[], column = false) => expect.poll(async () => (await along(id, count, column)).apart.map((value) => Math.round(value * 100) / 100), id).toEqual(expected);
    // TBR-16's verify: four medium icon-only Buttons (36) stand 12 apart (6 + 6), and the toolbar is 204 long.
    await settled('floating', 4, [12, 12, 12]);
    expect((await along('floating', 4)).lengths).toEqual([36, 36, 36, 36]);
    expect((await bounds(bar(page, 'floating'))).width).toBe(204);
    expect((await bounds(bar(page, 'floating'))).width).toBe(4 * 36 + 3 * 12 + 2 * pad);
    await settled('floating-filled-action', 4, [12, 12, 12]);
    // The same along the column.
    await settled('floating-vertical', 3, [12, 12], true);
    expect((await bounds(bar(page, 'floating-vertical'))).height).toBe(3 * 36 + 2 * 12 + 2 * pad);
    // Large (52) Buttons touch; small (28) ones stand 20 apart, in a row and in a column.
    await settled('large', 3, [0, 0, ]);
    expect((await along('large', 3)).lengths).toEqual([52, 52, 52]);
    await settled('small', 3, [20, 20]);
    await settled('small-vertical', 3, [20, 20], true);
    // Neighbours of two sizes: each stands half of what it lacks away — small · medium 10 + 6, medium · large 6 + 0,
    // large · small 0 + 10.
    await settled('mixed', 4, [16, 6, 10]);
    // A labelled Button is measured as it is: one longer than the target lacks nothing, so the medium icon-only Button
    // between two of them stands its own 6 from each.
    const text = await along('text', 3);
    expect(Math.min(text.lengths[0], text.lengths[2])).toBeGreaterThan(touch);
    await settled('text', 3, [kept(gap, touch, text.lengths[0], text.lengths[1]), kept(gap, touch, text.lengths[1], text.lengths[2])].map((value) => Math.round(value * 100) / 100));
    expect(text.apart).toEqual([6, 6]);
    // Nothing of an item is widened, resized or restyled to do so (TBR-9): its box is its own, and so is its element's.
    for (const [id, n, size] of [['floating', 1, 'medium'], ['small', 1, 'small'], ['large', 1, 'large']] as const) {
      const height = await resolveToken(page, `--tanrei-comp-button-container-height-${size}`);
      const box = await bounds(inner(page, id, n));
      expect([box.width, box.height], id).toEqual([height, height]);
      expect((await bounds(item(page, id, n))).width, `${id}: the element is as wide as what is seen`).toBe(height);
    }
    // With sys.target.touch 0 in a test layer every size touches.
    await page.evaluate(() => {
      for (const stage of document.querySelectorAll<HTMLElement>('[data-fixture^="zero-"]')) stage.style.setProperty('--tanrei-sys-target-touch', '0px');
    });
    for (const size of ['medium', 'large', 'small']) await settled(`zero-${size}`, 3, [0, 0]);
    expect((await bounds(bar(page, 'zero-medium'))).width).toBe(3 * 36 + 2 * pad);
    // A layer with a gap wider than what the targets need: the gap is the space, and nothing is added to it.
    await page.evaluate((name) => (document.querySelector('[data-fixture="wide-gap"]') as HTMLElement).style.setProperty(name, '20px'), T('container-gap-floating'));
    await settled('wide-gap', 3, [20, 20]);
    // The space is the same whatever the pointer: nothing in it reads the input type.
    const before = await along('small', 3);
    const cdp = page.context().browser()?.browserType().name() === 'chromium' ? await page.context().newCDPSession(page) : null;
    if (cdp) {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
      expect(await along('small', 3)).toEqual(before);
      expect((await along('floating', 4)).apart).toEqual([12, 12, 12]);
    }
    // Right-to-left: the same spaces, mirrored.
    await page.evaluate(() => document.querySelector('[data-fixture="mixed"]')!.setAttribute('dir', 'rtl'));
    await expect.poll(async () => {
      const boxes = await Promise.all([0, 1, 2, 3].map((n) => bounds(inner(page, 'mixed', n))));
      return boxes.slice(1).map((box, n) => Math.round((boxes[n].x - (box.x + box.width)) * 100) / 100);
    }).toEqual([16, 6, 10]);
    // An item that comes or goes is followed: the fourth medium item removed, the three stand as they did; one added small, 16 from the last.
    await bar(page, 'floating').evaluate((el) => {
      const next = document.createElement('tanrei-button');
      next.setAttribute('variant', 'text');
      next.setAttribute('size', 'small');
      next.setAttribute('label', 'More');
      next.innerHTML = '<span slot="icon" class="tanrei-icon">more_vert</span>';
      el.append(next);
    });
    await settled('floating', 5, [12, 12, 12, 16]);
    await bar(page, 'floating').evaluate((el) => el.firstElementChild!.remove());
    await settled('floating', 4, [12, 12, 16]);
    // The spaces are the container's own elements, one between two items; nothing is written on the items.
    expect(await container(page, 'floating').evaluate((el) => el.querySelectorAll(':scope > .space:not([data-off])').length), 'one space between two items').toBe(3);
    expect(await bar(page, 'floating').evaluate((el) => [...el.children].map((child) => (child as HTMLElement).style.cssText)), 'nothing on the items').toEqual(['', '', '', '']);
    // Docked: unchanged — the items spread across the width with container.gap.docked as the least space, and no item
    // is given a margin.
    const dockedGap = await resolveToken(page, T('container-gap-docked'));
    // sys.target.touch less a small Button: 48 − 28 under this test's target (8 in the default system).
    expect(dockedGap).toBe(20);
    for (const id of ['docked', 'docked-small']) {
      const own = await bounds(container(page, id));
      const boxes = await Promise.all([0, 1, 2, 3].map((n) => bounds(inner(page, id, n))));
      const spaces = boxes.slice(1).map((box, n) => box.x - (boxes[n].x + boxes[n].width));
      for (const space of spaces) expect(space, id).toBeCloseTo(spaces[0], 1);
      expect(spaces[0], id).toBeGreaterThanOrEqual(dockedGap);
      expect(spaces[0], `${id}: spread across the width`).toBeCloseTo((own.width - 2 * (boxes[0].x - own.x) - boxes.reduce((sum, box) => sum + box.width, 0)) / 3, 1);
      expect(await bar(page, id).evaluate((el) => [...el.children].map((child) => getComputedStyle(child).marginInlineStart)), id).toEqual(['0px', '0px', '0px', '0px']);
    }
  });
});

test.describe('keyboard and semantics', () => {
  test('TBR-10: one Tab stop — the first enabled item, then the one focused last; Tab leaves the toolbar', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    await tabTo(page, item(page, 'docked', 0));
    // Only one item is in the Tab order.
    expect(await bar(page, 'docked').evaluate((el) => [...el.children].map((c) => c.getAttribute('tabindex')))).toEqual(['0', '-1', '-1', '-1']);
    await tab(page);
    // The next Tab stop is the next toolbar's.
    await expect(item(page, 'docked-button', 0)).toBeFocused();
    await tab(page, { back: true });
    await expect(item(page, 'docked', 0)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'docked', 2)).toBeFocused();
    await tab(page);
    await expect(item(page, 'docked-button', 0)).toBeFocused();
    await tab(page, { back: true });
    // Back in at the item focused last.
    await expect(item(page, 'docked', 2)).toBeFocused();
    expect(await bar(page, 'docked').evaluate((el) => [...el.children].map((c) => c.getAttribute('tabindex')))).toEqual(['-1', '-1', '0', '-1']);
  });

  test('TBR-10: Right and Left Arrow move to the next and previous enabled item and wrap, Home and End go to the ends; a disabled item is skipped and never takes focus; moving never activates', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    await wire(page);
    await tabTo(page, item(page, 'docked-disabled-item', 0));
    await page.keyboard.press('ArrowRight');
    // Delete is disabled: skipped.
    await expect(item(page, 'docked-disabled-item', 2)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'docked-disabled-item', 3)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'docked-disabled-item', 0)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(item(page, 'docked-disabled-item', 3)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(item(page, 'docked-disabled-item', 0)).toBeFocused();
    await page.keyboard.press('End');
    await expect(item(page, 'docked-disabled-item', 3)).toBeFocused();
    // Up and Down are not a row's keys.
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'docked-disabled-item', 3)).toBeFocused();
    expect(await log(page)).toEqual([]);
    expect(await item(page, 'docked-disabled-item', 1).getAttribute('tabindex')).toBeNull();
    // An item that becomes disabled while it is the Tab stop gives the stop to the first enabled item.
    await item(page, 'docked-disabled-item', 3).evaluate((el: any) => (el.disabled = true));
    await expect.poll(() => item(page, 'docked-disabled-item', 0).getAttribute('tabindex')).toBe('0');
    await expect(item(page, 'docked-disabled-item', 3)).not.toHaveAttribute('tabindex');
  });

  test('TBR-10: Enter and Space act on the focused item as that item does — a toggle switches, a Button clicks', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    await wire(page);
    await tabTo(page, item(page, 'floating', 0));
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(inner(page, 'floating', 1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Enter');
    await expect(inner(page, 'floating', 1)).toHaveAttribute('aria-pressed', 'false');
    await tabTo(page, item(page, 'docked-button', 0));
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    expect(await log(page)).toEqual(['click:format_italic', 'change:format_italic:true', 'click:format_italic', 'change:format_italic:false', 'click:Send']);
  });

  test('TBR-10: right-to-left mirrors Left and Right; a vertical toolbar moves with Down and Up and ignores Left and Right; a click makes an item the Tab stop', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    await page.evaluate(() => document.querySelector('[data-fixture="floating"]')!.setAttribute('dir', 'rtl'));
    await tabTo(page, item(page, 'floating', 0));
    await page.keyboard.press('ArrowLeft');
    await expect(item(page, 'floating', 1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'floating', 0)).toBeFocused();
    await tabTo(page, item(page, 'floating-vertical', 0));
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'floating-vertical', 1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'floating-vertical', 1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(item(page, 'floating-vertical', 2)).toBeFocused();
    // Focus that arrives another way — a click, or focus() — moves the Tab stop too.
    await item(page, 'docked', 3).evaluate((el) => (el as HTMLElement).focus());
    await expect.poll(() => item(page, 'docked', 3).getAttribute('tabindex')).toBe('0');
    expect(await item(page, 'docked', 0).getAttribute('tabindex')).toBe('-1');
    expect(await focused(page)).toBe('drive_file_move');
  });

  test('TBR-10: an item added becomes part of the roving order; one removed gets its tabindex back', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const tabindexes = () => bar(page, 'floating-vertical').evaluate((el) => [...el.children].map((c) => c.getAttribute('tabindex')));
    await bar(page, 'floating-vertical').evaluate((el) => {
      const extra = document.createElement('tanrei-button');
      extra.setAttribute('variant', 'text');
      extra.setAttribute('label', 'Layers');
      extra.innerHTML = '<span slot="icon">layers</span>';
      el.append(extra);
    });
    await expect.poll(tabindexes).toEqual(['0', '-1', '-1', '-1']);
    const removed = await bar(page, 'floating-vertical').evaluate(async (el) => {
      const first = el.firstElementChild!;
      first.remove();
      await new Promise(requestAnimationFrame);
      document.body.append(first);
      return first.getAttribute('tabindex');
    });
    expect(removed).toBeNull();
    await expect.poll(tabindexes).toEqual(['0', '-1', '-1']);
  });

  test('TBR-11: a toolbar named by its label, with its orientation; each item keeps its own name, role and state, and the toolbar adds nothing to them', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const formatting = page.locator('[data-fixture="floating"]').getByRole('toolbar', { name: 'Formatting' });
    await expect(formatting).toHaveCount(1);
    await expect(formatting).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(formatting.getByRole('button')).toHaveCount(4);
    await expect(formatting.getByRole('button', { name: 'Bold', pressed: true })).toHaveCount(1);
    await expect(formatting.getByRole('button', { name: 'Italic', pressed: false })).toHaveCount(1);
    await expect(page.locator('[data-fixture="floating-vertical"]').getByRole('toolbar', { name: 'Map controls' })).toHaveAttribute('aria-orientation', 'vertical');
    await expect(page.locator('[data-fixture="docked-button"]').getByRole('toolbar', { name: 'Compose' }).getByRole('button', { name: 'Send' })).toHaveCount(1);
    await expect(page.getByRole('toolbar', { name: 'Message actions' }).first().getByRole('button', { name: 'Delete' })).toBeEnabled();
    await expect(page.getByRole('toolbar', { name: 'Message actions' }).nth(1).getByRole('button', { name: 'Delete' })).toBeDisabled();
    // Nothing added to the items but the roving tabindex.
    const added = await bar(page, 'floating').evaluate((el) => [...el.children].flatMap((c) => c.getAttributeNames().filter((n) => n === 'role' || n.startsWith('aria-'))));
    expect(added).toEqual([]);
    expect(await inner(page, 'floating', 0).evaluate((el) => [el.getAttribute('aria-label'), el.getAttribute('aria-pressed')])).toEqual(['Bold', 'true']);
    // The label follows the property.
    await bar(page, 'floating').evaluate((el: any) => (el.label = 'Text'));
    await expect(page.getByRole('toolbar', { name: 'Text', exact: true })).toHaveCount(1);
    // TBR-22: a group with a label is a group named by it; one without is nothing, its items the toolbar's.
    await expect(page.locator('[data-fixture="inline-formatting"]').getByRole('group', { name: 'Text style' }).getByRole('button')).toHaveCount(3);
    await expect(page.locator('[data-fixture="inline-formatting"] tanrei-toolbar-group').nth(1)).not.toHaveAttribute('role');
  });

  test('TBR-12: an empty label still renders and is reported; so is a toolbar with no item, and one holding something that is none of its item kinds, which is still laid out', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        fixture('unnamed', [a('archive')], { label: '' }),
        fixture('empty', [], { variant: 'docked' }),
        { id: 'foreign', props: { variant: 'floating', label: 'Foreign' }, content: '<tanrei-button variant="text" label="Pen"><span slot="icon">edit</span></tanrei-button><input class="other" aria-label="Size" /><tanrei-button variant="text" label="Eraser"><span slot="icon">ink_eraser</span></tanrei-button>' },
      ],
    });
    await expect(inner(page, 'unnamed', 0)).toBeVisible();
    await expect(bar(page, 'unnamed')).not.toHaveAttribute('aria-label');
    await expect(bar(page, 'empty')).toBeVisible();
    const [pen, other, eraser] = [await bounds(inner(page, 'foreign', 0)), await bounds(page.locator('[data-fixture="foreign"] .other')), await bounds(inner(page, 'foreign', 2))];
    // Laid out in order, after each other (touching in the default system: its floating gap is 0, and the medium
    // Buttons are longer than its 36 target).
    expect(other.x).toBeGreaterThanOrEqual(pen.x + pen.width - 0.01);
    expect(eraser.x).toBeGreaterThanOrEqual(other.x + other.width - 0.01);
    // The field keeps its own arrow keys: the toolbar does not take them from it.
    await page.locator('[data-fixture="foreign"] .other').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-fixture="foreign"] .other')).toBeFocused();
    await expect.poll(() => seen.filter((w) => w.includes('TBR-12')).length).toBe(3);
    expect(seen.join('\n')).toMatch(/label is empty, so the toolbar has no accessible name.*\(TBR-12\)/);
    expect(seen.join('\n')).toMatch(/it holds no item; a toolbar holds <tanrei-button> and <tanrei-button-with-menu> elements, alone or in <tanrei-toolbar-group>s \(TBR-12\)/);
    expect(seen.join('\n')).toMatch(/it holds <input>, which is none of its item kinds.*\(TBR-12\)/);
  });

  test('TBR-12: text of its own in a toolbar or a group is not drawn and is reported, each text once, and again when another is added; the white space between items is not reported', async ({ page }) => {
    const seen = warnings(page);
    const tool = (label: string, glyph: string) => `<tanrei-button variant="text" label="${label}"><span slot="icon">${glyph}</span></tanrei-button>`;
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { id: 'text', props: { variant: 'floating', label: 'Text' }, content: `${tool('Pen', 'edit')}Ink<tanrei-toolbar-group>${tool('Square', 'square')} Shape ${tool('Circle', 'circle')}</tanrei-toolbar-group>${tool('Eraser', 'ink_eraser')}` },
        { id: 'spaced', props: { variant: 'floating', label: 'Spaced' }, content: `\n  ${tool('Pen', 'edit')}\n  <tanrei-toolbar-group>\n    ${tool('Square', 'square')}\n    ${tool('Circle', 'circle')}\n  </tanrei-toolbar-group>\n  ${tool('Eraser', 'ink_eraser')}\n` },
      ],
    });
    // The spaced toolbar and its group do hold white space of their own between their items.
    const blank = (el: Element) => [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && !node.textContent!.trim()).length;
    expect(await bar(page, 'spaced').evaluate(blank)).toBeGreaterThan(0);
    expect(await bar(page, 'spaced').locator('tanrei-toolbar-group').evaluate(blank)).toBeGreaterThan(0);
    // The text is drawn nowhere: no box of its own, and the items stand as they would without it.
    const drawn = (el: Element) =>
      [el, ...el.querySelectorAll('tanrei-toolbar-group')].flatMap((parent) => [...parent.childNodes]).filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()).map((node) => {
        const range = new Range();
        range.selectNodeContents(node);
        return range.getClientRects().length;
      });
    expect(await bar(page, 'text').evaluate(drawn)).toEqual([0, 0]);
    expect((await bounds(bar(page, 'text'))).width).toBeCloseTo((await bounds(bar(page, 'spaced'))).width, 1);
    const reports = () => seen.filter((w) => w.includes('TBR-12'));
    await expect.poll(() => reports().length).toBe(2);
    expect(reports()[0]).toMatch(/it holds the text "Ink", which is none of its item kinds; it is not drawn.*\(TBR-12\)/);
    expect(reports().join('\n')).toMatch(/a group holds the text "Shape", which is none of its item kinds; it is not drawn.*\(TBR-12\)/);
    // A text added is reported once more; the texts already reported are not reported again.
    await bar(page, 'text').evaluate((el) => el.append(' Marker '));
    await expect.poll(() => reports().length).toBe(3);
    expect(reports()[2]).toMatch(/it holds the text "Marker"/);
    // White space added is not reported. An element that is none of the kinds, added after it, marks that the content
    // was read again.
    await bar(page, 'spaced').evaluate((el) => el.append('\n    ', Object.assign(document.createElement('input'), { ariaLabel: 'Size' })));
    await bar(page, 'text').evaluate((el) => el.append(Object.assign(document.createElement('input'), { ariaLabel: 'Size' })));
    await expect.poll(() => reports().length).toBe(5);
    expect(reports().slice(3).every((w) => /it holds <input>/.test(w))).toBe(true);
    expect(reports().filter((w) => w.includes('"Ink"'))).toHaveLength(1);
    expect(reports().filter((w) => w.includes('"Shape"'))).toHaveLength(1);
  });

  test('TBR-13: a variant the system does not have renders as inline, an orientation the component does not define as horizontal, an overflow and a separation it does not define as menu and auto, and a debug build reports each', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        fixture('odd', GLYPHS.slice(0, 3).map((g) => a(g)), { variant: 'diagonal' }),
        fixture('sideways', GLYPHS.slice(0, 3).map((g) => a(g)), { variant: 'floating', orientation: 'sideways' }),
        fixture('wrapping', GLYPHS.map((g) => a(g)), { overflow: 'wrap', separation: 'dotted' }),
      ],
    });
    // Inline: as long as its items, inline.size high, on inline's (transparent) color.
    const own = await bounds(bar(page, 'odd'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const medium = await resolveToken(page, '--tanrei-comp-button-container-height-medium');
    expect(own.width).toBeCloseTo(3 * medium + 2 * kept(await resolveToken(page, T('container-gap-inline')), touch, medium, medium), 1);
    expect(own.height).toBeCloseTo(await resolveToken(page, T('container-size-inline')), 1);
    expect(await css(container(page, 'odd'), 'background-color')).toBe(await resolveColor(page, T('container-color-inline')));
    // An unknown overflow is a menu: what does not fit is hidden behind the overflow button.
    await expect(bar(page, 'wrapping').locator('.overflow')).toBeVisible();
    const boxes = await Promise.all([0, 1, 2].map((n) => bounds(inner(page, 'sideways', n))));
    for (const box of boxes) expect(box.y).toBeCloseTo(boxes[0].y, 1);
    await expect(bar(page, 'sideways')).toHaveAttribute('aria-orientation', 'horizontal');
    await expect.poll(() => seen.filter((w) => w.includes('TBR-13')).length).toBe(4);
    expect(seen.join('\n')).toMatch(/variant "diagonal" is not a value of the active design system; it is drawn as "inline" \(TBR-13\)/);
    expect(seen.join('\n')).toMatch(/overflow "wrap" is not a value of the toolbar; it is drawn as "menu" \(TBR-13\)/);
    expect(seen.join('\n')).toMatch(/separation "dotted" is not a value of the toolbar; it is drawn as "auto" \(TBR-13\)/);
    expect(seen.join('\n')).toMatch(/orientation "sideways" is not a value of the toolbar; it is drawn as "horizontal" \(TBR-13\)/);
  });

  test('TBR-13: a variant a layer adds takes the inline structure with its own values, and is not reported', async ({ page }) => {
    const seen = warnings(page);
    const layer = `:root { ${T('container-color-sheet')}: rgb(10, 20, 30); ${T('container-size-sheet')}: 72px; ${T('container-padding-inline-sheet')}: 20px; }`;
    await mountFixtures(page, spec, { icons: true, system: 'layer', systemCss: layer, fixtures: [fixture('sheet', GLYPHS.slice(0, 3).map((g) => a(g)), { variant: 'sheet' })] });
    const own = await bounds(bar(page, 'sheet'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const medium = await resolveToken(page, '--tanrei-comp-button-container-height-medium');
    // As long as its items (the inline structure), not the stage's width; its own height and color.
    expect(own.width).toBeCloseTo(2 * 20 + 3 * medium + 2 * kept(await resolveToken(page, T('container-gap-inline')), touch, medium, medium), 1);
    expect(own.height).toBe(72);
    expect(await css(container(page, 'sheet'), 'background-color')).toBe('rgb(10, 20, 30)');
    const [first, last] = [await bounds(inner(page, 'sheet', 0)), await bounds(inner(page, 'sheet', 2))];
    expect(first.x - own.x).toBeCloseTo(20, 1);
    expect(own.x + own.width - (last.x + last.width)).toBeCloseTo(20, 1);
    // The members it does not set are inline's: no shadow, and a transparent edge around the whole shape.
    expect(await css(container(page, 'sheet'), 'box-shadow')).toBe(await shadowOf(page, `var(${T('container-elevation-inline')}), inset 0 0 0 var(${T('outline-width')}) var(${T('outline-color-inline')})`));
    await page.waitForTimeout(100);
    expect(seen.filter((w) => w.includes('TBR-13'))).toEqual([]);
  });
});

/** An icon-only text Button, as a product writes one in a toolbar. */
const B = (label: string, glyph: string, extra = '') => `<tanrei-button variant="text" label="${label}"${extra ? ` ${extra}` : ''}><span slot="icon">${glyph}</span></tanrei-button>`;
/** Whether an element is drawn (a hidden item is in no slot that is drawn: its box is empty). */
const drawn = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().width > 0);
const lines = (page: P, id: string) => bar(page, id).locator('.sep:not([data-off])');
const overflowButton = (page: P, id: string) => bar(page, id).locator('.overflow');
const overflowMenu = (page: P, id: string) => bar(page, id).locator('.overflow-menu');

test.describe('inline, groups, separators and the overflow menu', () => {
  test('TBR-17: inline — in place, as long as its items need and never longer than the layout allows; padding-inline.inline at each end, gap.inline between neighbours spaced as a floating toolbar’s, inline.size across; its color, elevation, corners and edge are inline’s (none in the default system); no inset is read and nothing is spread', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const size = await resolveToken(page, T('container-size-inline'));
    const pad = await resolveToken(page, T('container-padding-inline-inline'));
    const gap = await resolveToken(page, T('container-gap-inline'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    expect([size, pad, gap]).toEqual([36, 0, 4]);
    const id = 'inline-formatting';
    const own = await bounds(bar(page, id));
    const stage = await bounds(page.locator(`[data-fixture="${id}"]`));
    expect(own.height).toBeCloseTo(size, 1);
    expect(own.x).toBe(stage.x);
    expect(own.width, 'as long as its items, not the stage').toBeLessThan(stage.width);
    // The first group: three medium icon-only Buttons, each pair as far apart as their targets need, or the gap where
    // that is more — in the default system the gap (4): a medium Button (40) is longer than the target (36).
    const group = bar(page, id).locator('tanrei-toolbar-group').first().locator('tanrei-button');
    const boxes = await Promise.all([0, 1, 2].map((n) => bounds(group.nth(n).locator('button'))));
    expect(boxes[0].x - own.x).toBeCloseTo(pad, 1);
    for (const n of [1, 2]) expect(boxes[n].x - (boxes[n - 1].x + boxes[n - 1].width)).toBeCloseTo(kept(gap, touch, boxes[n - 1].width, boxes[n].width), 1);
    expect(boxes[1].x - (boxes[0].x + boxes[0].width)).toBeCloseTo(4, 1);
    for (const box of boxes) expect(box.y + box.height / 2).toBeCloseTo(own.y + own.height / 2, 1);
    // No surface of its own in the default system.
    const surface = container(page, id);
    expect(await css(surface, 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(surface, 'background-color')).toBe(await resolveColor(page, T('container-color-inline')));
    expect(await css(surface, 'box-shadow')).toBe(await shadowOf(page, `var(${T('container-elevation-inline')}), inset 0 0 0 var(${T('outline-width')}) var(${T('outline-color-inline')})`));
    expect(await resolveColor(page, T('outline-color-inline'))).toBe('rgba(0, 0, 0, 0)');
    expect(await px(surface, 'border-top-left-radius')).toBe(await resolveToken(page, T('container-shape-inline')));
    // No inset reaches it, and it does not position itself.
    await bar(page, id).evaluate((el) => el.setAttribute('style', '--_inset-bottom: 34px; --_inset-left: 12px; --_inset-right: 20px'));
    expect(await bounds(bar(page, id))).toEqual(own);
    expect(await css(bar(page, id), 'position')).toBe('static');
    // Never longer than the layout allows: in a 200-wide box it is 200 wide at most.
    await page.addStyleTag({ content: `.stage[data-fixture='${id}'] { inline-size: 200px; }` });
    await expect.poll(async () => (await bounds(bar(page, id))).width).toBeLessThanOrEqual(200);
    // Vertical: the items in a column, inline.size wide.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('inline-vertical', GLYPHS.slice(0, 3).map((g) => a(g)), { orientation: 'vertical' })] });
    await page.addStyleTag({ content: `.stage[data-fixture='inline-vertical'] { block-size: 240px !important; }` });
    await expect.poll(() => drawn(item(page, 'inline-vertical', 2))).toBe(true);
    const column = await Promise.all([0, 1, 2].map((n) => bounds(inner(page, 'inline-vertical', n))));
    for (const box of column) expect(box.x).toBeCloseTo(column[0].x, 1);
    expect(column[1].y - (column[0].y + column[0].height)).toBeCloseTo(kept(gap, touch, column[0].height, column[1].height), 1);
    expect((await bounds(bar(page, 'inline-vertical'))).width).toBeCloseTo(size, 1);
    await expect(bar(page, 'inline-vertical')).toHaveAttribute('aria-orientation', 'vertical');
  });

  test('TBR-31: a size set on the toolbar is the size of its Buttons and Buttons with menu that set none, and of its overflow button (the fixture inline-small) — one that sets its own keeps it; set, changed or removed, they are drawn at the size they now take at once and laid out again; the toolbar draws nothing of its own by it: an inline toolbar stays inline.size high around small items and grows to large ones, and its gaps keep the targets from the lengths its items are drawn at', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        ...spec.fixtures.filter((f) => f.id === 'inline-small' || f.id === 'inline-button-with-menu'),
        fixture('small-own-large', [a('undo'), a('redo', { size: 'large' })], { size: 'small' }),
        fixture('small-overflow', GLYPHS.map((g) => a(g)), { size: 'small', overflowLabel: 'More actions' }),
        fixture('small-group', [{ kind: 'group', props: { label: 'Text style' }, items: [a('format_bold'), a('format_italic')] }], { size: 'small' }),
      ],
    });
    await page.addStyleTag({ content: `.stage[data-fixture='small-overflow'] { inline-size: 240px; }` });
    const height = (name: string) => resolveToken(page, `--tanrei-comp-button-container-height-${name}`);
    const [small, medium, large] = [await height('small'), await height('medium'), await height('large')];
    const halves = await resolveToken(page, '--tanrei-comp-button-with-menu-container-height-small');
    const size = await resolveToken(page, T('container-size-inline'));
    const gap = await resolveToken(page, T('container-gap-inline'));
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    // Under the default system: small 28 (its step), the inline toolbar 36, its gap 4.
    expect([small, medium, large, halves, size, gap]).toEqual([28, 36, 52, 28, 36, 4]);
    /** The heights of the first `count` items' boxes, a Button with menu's by its two halves. */
    const heights = (id: string, count: number) =>
      bar(page, id).evaluate(
        (el, n) =>
          [...el.children]
            .filter((child) => child.localName !== 'tanrei-divider')
            .flatMap((child) => (child.localName === 'tanrei-toolbar-group' ? [...child.children] : [child]))
            .slice(0, n)
            .flatMap((child) => [...child.shadowRoot!.querySelectorAll('button')].map((button) => button.getBoundingClientRect().height)),
        count,
      );
    // The fixture: inline-button-with-menu's items, the size set once on the toolbar.
    expect(await heights('inline-small', 3)).toEqual([small, small, halves, halves]);
    expect(await heights('inline-button-with-menu', 3)).toEqual([medium, medium, medium, medium]);
    // What they take is not theirs: no size attribute is written on them.
    expect(await bar(page, 'inline-small').evaluate((el) => [...el.querySelectorAll('tanrei-button, tanrei-button-with-menu')].map((child) => child.getAttribute('size')))).toEqual([null, null, null]);
    const [undo, redo] = [await bounds(inner(page, 'inline-small', 0)), await bounds(inner(page, 'inline-small', 1))];
    expect([undo.width, redo.width]).toEqual([small, small]);
    expect(redo.x - (undo.x + undo.width)).toBeCloseTo(kept(gap, touch, small, small), 1);
    // Each lacks 8 of the 36 target: 4 + 4.
    expect(redo.x - (undo.x + undo.width)).toBeCloseTo(8, 1);
    // Its own size across the axis, around smaller items; as large as a larger one.
    expect((await bounds(bar(page, 'inline-small'))).height).toBeCloseTo(size, 1);
    expect(await heights('small-own-large', 2)).toEqual([small, large]);
    expect((await bounds(bar(page, 'small-own-large'))).height).toBeCloseTo(large, 1);
    // A group's items take it as the toolbar's own do.
    expect(await heights('small-group', 2)).toEqual([small, small]);
    // The overflow button sets none: it is drawn at the toolbar's size.
    await expect(overflowButton(page, 'small-overflow')).toBeVisible();
    await expect.poll(async () => (await bounds(overflowButton(page, 'small-overflow').locator('button'))).height).toBe(small);
    await expect(overflowButton(page, 'small-overflow')).not.toHaveAttribute('size');
    // Set, changed and removed: drawn in the next frame, and laid out again.
    const next = (id: string, change: string, count: number) =>
      bar(page, id).evaluate(
        async (el, [code, n]) => {
          new Function('el', code as string)(el);
          await new Promise(requestAnimationFrame);
          return [...el.children]
            .filter((child) => child.localName !== 'tanrei-divider')
            .slice(0, n as number)
            .flatMap((child) => [...child.shadowRoot!.querySelectorAll('button')].map((button) => button.getBoundingClientRect().height));
        },
        [change, count] as const,
      );
    expect(await next('inline-small', "el.setAttribute('size', 'large')", 3)).toEqual([large, large, large, large]);
    await expect.poll(async () => (await bounds(bar(page, 'inline-small'))).height).toBeCloseTo(large, 1);
    expect(await next('inline-small', "el.removeAttribute('size')", 3)).toEqual([medium, medium, medium, medium]);
    expect(await next('small-own-large', 'el.size = null', 2)).toEqual([medium, large]);
    expect(await next('inline-button-with-menu', "el.size = 'small'", 3)).toEqual([small, small, halves, halves]);
    await expect(bar(page, 'inline-button-with-menu')).toHaveAttribute('size', 'small');
    await expect.poll(async () => (await bounds(bar(page, 'inline-button-with-menu'))).height).toBeCloseTo(size, 1);
    await bar(page, 'small-overflow').evaluate((el) => el.removeAttribute('size'));
    await expect.poll(async () => (await bounds(overflowButton(page, 'small-overflow').locator('button'))).height).toBe(medium);

    // Under a 48 touch target the gaps follow the lengths the items are drawn at: small ones (28) stand 20 apart, as
    // TBR-16 says of small items that set their own size.
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [fixture('floating-small', GLYPHS.slice(0, 3).map((g) => a(g)), { variant: 'floating', size: 'small' })],
      lead: '<style>:root { --tanrei-sys-target-touch: 48px; }</style>',
    });
    await expect
      .poll(async () => {
        const boxes = await Promise.all([0, 1, 2].map((n) => bounds(inner(page, 'floating-small', n))));
        return boxes.slice(1).map((box, n) => Math.round((box.x - (boxes[n].x + boxes[n].width)) * 100) / 100);
      })
      .toEqual([20, 20]);
    expect((await bounds(inner(page, 'floating-small', 0))).height).toBe(small);
  });

  test('TBR-31: a Select, a Number input and a Text input that set no size are drawn at a size set on the toolbar, as tall as its small Buttons (SEL-73, NMI-49, TXI-73), and one that sets its own keeps it; a Slider, whose size is its track’s weight, takes none', async ({ page }) => {
    const fields = spec.fixtures.find((f) => f.id === 'inline-fields')!;
    const slider = spec.fixtures.find((f) => f.id === 'inline-slider')!;
    const own = (item: FixtureItem): FixtureItem => (item.kind === 'group' ? item : { ...item, props: { ...item.props, size: 'medium' } });
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { ...fields, id: 'fields-small', props: { ...fields.props, size: 'small' } },
        { ...fields, id: 'fields-small-own', props: { ...fields.props, size: 'small' }, items: fields.items!.map(own) },
        { ...slider, id: 'slider-large', props: { ...slider.props, size: 'large' } },
        slider,
      ],
    });
    const box = (name: string) => resolveToken(page, `--tanrei-comp-input-box-stacked-container-height-${name}`);
    const [small, medium] = [await box('small'), await box('medium')];
    expect(small).toBe(await resolveToken(page, '--tanrei-comp-button-container-height-small'));
    /** The heights of the select's, the number input's and the text input's boxes, and of the Buttons beside them: the group's and the overflow button. */
    const heights = (id: string) =>
      bar(page, id).evaluate((el) => ({
        fields: ['tanrei-select', 'tanrei-number-input', 'tanrei-text-input'].map((tag) => el.querySelector(tag)!.shadowRoot!.querySelector('[part="container"]')!.getBoundingClientRect().height),
        buttons: [...el.querySelectorAll(':scope > tanrei-toolbar-group > tanrei-button'), el.shadowRoot!.querySelector('[part="overflow-button"]')!].map((button) => button.shadowRoot!.querySelector('button')!.getBoundingClientRect().height),
      }));
    const taken = await heights('fields-small');
    expect(taken.fields).toEqual([small, small, small]);
    // The Buttons the toolbar has not hidden into its overflow menu (TBR-18) stand beside the fields: the overflow button at least.
    const shown = taken.buttons.filter((height) => height > 0);
    expect(shown.length).toBeGreaterThan(0);
    for (const height of shown) expect(height, 'the small Buttons beside the fields').toBe(small);
    // What they take is not theirs: no size attribute is written on them.
    expect(await bar(page, 'fields-small').evaluate((el) => ['tanrei-select', 'tanrei-number-input', 'tanrei-text-input'].map((tag) => el.querySelector(tag)!.getAttribute('size')))).toEqual([null, null, null]);
    expect((await heights('fields-small-own')).fields).toEqual([medium, medium, medium]);
    // A Slider keeps its own default (small: its size is its track's weight) in a large toolbar.
    const sliderHeight = (id: string) => bar(page, id).locator('tanrei-slider').evaluate((el) => el.getBoundingClientRect().height);
    expect(await sliderHeight('slider-large')).toBe(await sliderHeight('inline-slider'));
    expect(await bar(page, 'slider-large').locator('tanrei-slider').evaluate((el) => (el as HTMLElement & { size: string }).size)).toBe('small');
  });

  test('TBR-18: items that do not fit are hidden from the end, one at a time, skipping those whose overflow is never; the overflow button — an icon-only text Button showing more_horiz (more_vert in a column), named by overflowLabel or the product’s words, a button that opens a menu — stands after the last item that remains; right-to-left from the right', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        ...spec.fixtures.filter((f) => f.id.includes('overflow')),
        fixture('unnamed-overflow', GLYPHS.map((g) => a(g))),
        fixture('column-overflow', GLYPHS.slice(0, 7).map((g) => a(g)), { orientation: 'vertical', overflowLabel: 'More actions' }),
      ],
    });
    await page.addStyleTag({ content: `.stage[data-fixture='unnamed-overflow'] { inline-size: 240px; } .stage[data-fixture='column-overflow'] { block-size: 200px; display: block; }` });
    for (const id of ['inline-overflow', 'rtl-inline-overflow']) {
      const stage = await bounds(page.locator(`[data-fixture="${id}"]`));
      const shown = await Promise.all(GLYPHS.slice(0, 8).map((_, n) => drawn(item(page, id, n))));
      // Hidden from the end: the first ones stay, in order.
      const count = shown.filter(Boolean).length;
      expect(shown, id).toEqual(GLYPHS.slice(0, 8).map((_, n) => n < count));
      expect(count, id).toBeGreaterThan(0);
      expect(count, id).toBeLessThan(8);
      const button = overflowButton(page, id);
      await expect(button, id).toBeVisible();
      const own = await bounds(button);
      const last = await bounds(inner(page, id, count - 1));
      if (id.startsWith('rtl')) {
        expect(own.x + own.width, `${id}: after the last item, to its left`).toBeLessThanOrEqual(last.x + 0.5);
        expect(own.x).toBeGreaterThanOrEqual(stage.x - 0.5);
      } else {
        expect(own.x, `${id}: after the last item`).toBeGreaterThanOrEqual(last.x + last.width - 0.5);
        expect(own.x + own.width).toBeLessThanOrEqual(stage.x + stage.width + 0.5);
      }
      // One more item would not fit beside the button: it hides as few as it must.
      const medium = await resolveToken(page, '--tanrei-comp-button-container-height-medium');
      const touch = await resolveToken(page, '--tanrei-sys-target-touch');
      expect(count * medium + count * kept(4, touch, medium, medium) + medium).toBeLessThanOrEqual(stage.width + 0.5);
      expect((count + 1) * medium + (count + 1) * kept(4, touch, medium, medium) + medium).toBeGreaterThan(stage.width);
      // The Button it is: icon-only, text, medium (it sets no size: the toolbar sets none, TBR-31), the glyph
      // more_horiz; named, and a button that opens a menu.
      await expect(button).toHaveAttribute('variant', 'text');
      await expect(button).not.toHaveAttribute('size');
      expect([own.width, own.height]).toEqual([medium, medium]);
      await expect(button.locator('[slot="icon"]')).toHaveText('more_horiz');
      const native = button.locator('button');
      await expect(native).toHaveAttribute('aria-label', 'More actions');
      await expect(native).toHaveAttribute('aria-haspopup', 'menu');
      await expect(native).toHaveAttribute('aria-expanded', 'false');
      // Neither the toolbar nor its items change size across its axis.
      expect((await bounds(bar(page, id))).height).toBeCloseTo(await resolveToken(page, T('container-size-inline')), 1);
    }
    // Send is never hidden: the items before it are.
    const pinned = 'inline-overflow-pinned';
    const send = page.locator(`[data-fixture="${pinned}"] tanrei-button`, { hasText: 'Send' });
    await expect(send).toBeVisible();
    expect(await drawn(item(page, pinned, 4))).toBe(false);
    expect(await drawn(item(page, pinned, 0))).toBe(true);
    // A column: more_vert, the items hidden from the bottom.
    await expect(overflowButton(page, 'column-overflow').locator('[slot="icon"]')).toHaveText('more_vert');
    expect(await drawn(item(page, 'column-overflow', 6))).toBe(false);
    // No overflow label and no word: drawn and working, unnamed, and the missing word reported once.
    await expect(overflowButton(page, 'unnamed-overflow')).toBeVisible();
    await expect.poll(() => missingWords(page)).toContain('toolbarOverflowLabel');
    expect(seen.filter((w) => w.includes('toolbarOverflowLabel') && w.includes('TBR-18'))).toHaveLength(1);
    await setWords(page, { toolbarOverflowLabel: 'More' });
    await expect(overflowButton(page, 'unnamed-overflow').locator('button')).toHaveAttribute('aria-label', 'More');
    // Room again: every item comes back and the button goes.
    await page.addStyleTag({ content: `.stage[data-fixture='inline-overflow'] { inline-size: 600px !important; }` });
    await expect.poll(() => drawn(item(page, 'inline-overflow', 7))).toBe(true);
    await expect(overflowButton(page, 'inline-overflow')).toBeHidden();
  });

  test('TBR-18, TBR-9: an item hidden into the overflow menu holds no place in the line — neither its first nor its last item — and one shown again is placed where it stands; the overflow button, not an item, ends a line it is in', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-overflow') });
    const id = 'inline-overflow';
    // Where each of the eight items stands as its Button draws it: drawn or not, and its first and last classes.
    const places = () =>
      Promise.all(
        GLYPHS.slice(0, 8).map(async (_, n) => {
          const shown = await drawn(item(page, id, n));
          const classes = await inner(page, id, n).evaluate((el) => [el.classList.contains('first') && 'first', el.classList.contains('last') && 'last'].filter(Boolean).join(' '));
          return `${n}:${shown ? 'shown' : 'hidden'}:${classes}`;
        }),
      );
    const expected = (count: number, overflowing: boolean) =>
      GLYPHS.slice(0, 8).map((_, n) => {
        if (n >= count) return `${n}:hidden:`;
        return `${n}:shown:${[n === 0 && 'first', !overflowing && n === count - 1 && 'last'].filter(Boolean).join(' ')}`;
      });
    const count = async () => (await Promise.all(GLYPHS.slice(0, 8).map((_, n) => drawn(item(page, id, n))))).filter(Boolean).length;
    const narrow = await count();
    expect(narrow).toBeLessThan(8);
    expect(await places()).toEqual(expected(narrow, true));
    // Room for every item: the last one ends the line.
    await restyle(page.locator(`[data-fixture="${id}"]`), { 'inline-size': '600px' });
    await expect.poll(() => count()).toBe(8);
    await expect.poll(() => places()).toEqual(expected(8, false));
    // Less room again: the items hidden keep nothing of the place they had.
    await restyle(page.locator(`[data-fixture="${id}"]`), { 'inline-size': '' });
    await expect.poll(() => count()).toBe(narrow);
    await expect.poll(() => places()).toEqual(expected(narrow, true));
  });

  test('TBR-18, TBR-19: in a parent as long as its content — an inline-block, two of them nested, a flex item, a float, an absolutely placed box, a box in a shadow root — the items hidden come back when the layout offers more room further up, in the frame it does, and go again when it offers less', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-overflow') });
    const result = await page.evaluate(async () => {
      const errors: string[] = [];
      window.addEventListener('error', (event) => errors.push(event.message));
      // A box of the product's whose shadow root lays out what it is given in an inline-block.
      if (!customElements.get('shrink-wrap-probe')) {
        customElements.define(
          'shrink-wrap-probe',
          class extends HTMLElement {
            constructor() {
              super();
              this.attachShadow({ mode: 'open' }).innerHTML = '<div style="display:inline-block;max-inline-size:100%"><slot></slot></div>';
            }
          },
        );
      }
      const glyphs = ['archive', 'delete', 'mark_email_unread', 'drive_file_move', 'label', 'flag', 'snooze', 'print', 'share', 'star'];
      const make = () => {
        const toolbar = document.createElement('tanrei-toolbar');
        toolbar.setAttribute('label', 'Actions');
        toolbar.setAttribute('overflow-label', 'More actions');
        toolbar.innerHTML = glyphs.map((g) => `<tanrei-button variant="text" label="${g}"><span slot="icon">${g}</span></tanrei-button>`).join('');
        return toolbar;
      };
      const box = (tag: string, style: string) => Object.assign(document.createElement(tag), { style });
      const shrinkWrapped = 'display:inline-block;max-inline-size:100%';
      // Each case puts a parent as long as its content in the box whose length the test changes, and returns it.
      const cases: Record<string, (holder: HTMLElement) => HTMLElement> = {
        'inline-block': (holder) => holder.appendChild(box('div', shrinkWrapped)),
        nested: (holder) => holder.appendChild(box('span', shrinkWrapped)).appendChild(box('div', shrinkWrapped)),
        'flex item': (holder) => {
          holder.style.display = 'flex';
          return holder.appendChild(box('div', 'flex:0 1 auto;min-inline-size:0'));
        },
        float: (holder) => {
          holder.style.display = 'flow-root';
          return holder.appendChild(box('div', 'float:inline-start;max-inline-size:100%'));
        },
        absolute: (holder) => {
          holder.style.position = 'relative';
          holder.style.blockSize = '64px';
          return holder.appendChild(box('div', 'position:absolute;inset-block-start:0;inset-inline-start:0;max-inline-size:100%'));
        },
        'shadow root': (holder) => holder.appendChild(document.createElement('shrink-wrap-probe')),
      };
      const count = (toolbar: Element) => [...toolbar.children].filter((child) => child.getBoundingClientRect().width > 0).length;
      const frame = () => new Promise<number>(requestAnimationFrame);
      const out: Record<string, { at240: number; at600: number; settled600: number; length600: number; at320: number; again600: number }> = {};
      for (const [name, place] of Object.entries(cases)) {
        const holder = document.createElement('div');
        holder.style.inlineSize = '240px';
        document.body.append(holder);
        const toolbar = make();
        place(holder).append(toolbar);
        await frame();
        await frame();
        const at240 = count(toolbar);
        // Each count is read in the frame after the change: it is already the final one (TBR-19).
        holder.style.inlineSize = '600px';
        await frame();
        const at600 = count(toolbar);
        await frame();
        await frame();
        const settled600 = count(toolbar);
        const length600 = Math.round(toolbar.getBoundingClientRect().width);
        holder.style.inlineSize = '320px';
        await frame();
        const at320 = count(toolbar);
        holder.style.inlineSize = '600px';
        await frame();
        const again600 = count(toolbar);
        out[name] = { at240, at600, settled600, length600, at320, again600 };
        holder.remove();
      }
      return { out, errors };
    });
    for (const [name, seen] of Object.entries(result.out)) {
      const at = `${name} ${JSON.stringify(seen)}`;
      expect(seen.at240, `${at}: 240 hides some`).toBeLessThan(10);
      expect(seen.at240, at).toBeGreaterThan(0);
      expect(seen.at600, `${at}: 600 shows every item, in the next frame`).toBe(10);
      expect(seen.settled600, at).toBe(10);
      expect(seen.length600, `${at}: no longer than its items`).toBeLessThan(600);
      expect(seen.at320, `${at}: 320 hides some again`).toBeLessThan(10);
      expect(seen.at320, at).toBeGreaterThanOrEqual(seen.at240);
      expect(seen.again600, at).toBe(10);
    }
    expect(result.errors).toEqual([]);
  });

  for (const dir of ['ltr', 'rtl'] as const) {
    test(`TBR-18, TBR-19: a floating or inline toolbar that a product moves to another slot of its own, or whose box it moves there, or that it moves to another parent, fits the room it is given there — in the frame it moves, as wide and with the same items hidden as one placed there from the start (${dir})`, async ({ page }) => {
      await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-overflow') });
      const result = await page.evaluate(async (direction) => {
        const errors: string[] = [];
        window.addEventListener('error', (event) => errors.push(event.message));
        const frame = () => new Promise<number>(requestAnimationFrame);
        // A product's two places for a toolbar, one above the other: a box at the start, half as wide as the other. The
        // boxes are as tall as what they hold, so the one the toolbar leaves changes height alone — no length along the
        // toolbar's axis changes in any box that held it; or (`fixed`) of a fixed height, so that no box changes at all.
        const slots = (fixed: boolean) => {
          const height = fixed ? 'block-size:64px;' : '';
          return `<div style="display:flex;flex-direction:column;align-items:flex-start"><div style="${height}inline-size:50%"><slot name="start"></slot></div><div style="${height}inline-size:100%"><slot name="end"></slot></div></div>`;
        };
        const glyphs = ['archive', 'delete', 'mark_email_unread', 'drive_file_move', 'label', 'print'];
        const make = (variant: string) => {
          const toolbar = document.createElement('tanrei-toolbar');
          toolbar.setAttribute('variant', variant);
          toolbar.setAttribute('label', 'Actions');
          toolbar.setAttribute('overflow-label', 'More actions');
          toolbar.innerHTML = glyphs.map((g) => `<tanrei-button variant="text" label="${g}"><span slot="icon">${g}</span></tanrei-button>`).join('');
          return toolbar;
        };
        const stage = (fixed: boolean) => {
          const holder = document.createElement('div');
          holder.dir = direction;
          holder.style.inlineSize = '320px';
          const product = document.createElement('div');
          product.attachShadow({ mode: 'open' }).innerHTML = slots(fixed);
          holder.append(product);
          document.body.append(holder);
          return { holder, product };
        };
        // What the toolbar draws: its container's length, the items it shows, how many of the slots, spaces and lines
        // between them it leaves out, and whether the overflow button is drawn (one drawn once stays in its shadow root,
        // left out, where one placed there from the start has none).
        const drawn = (toolbar: Element) => {
          const root = toolbar.shadowRoot!;
          return {
            length: Math.round(root.querySelector('.container')!.getBoundingClientRect().width * 100) / 100,
            shown: [...toolbar.children].filter((child) => child.getBoundingClientRect().width > 0).length,
            off: [...root.querySelectorAll('[data-off]:not(.overflow, .before-overflow)')].length,
            overflow: (root.querySelector('.overflow')?.getBoundingClientRect().width ?? 0) > 0,
          };
        };
        // A box of the product's as long as its content, which holds the toolbar: as long in either place as the items the
        // toolbar shows there, so that the toolbar's move changes none of its lengths along the axis.
        const wrap = (toolbar: Element) => {
          const box = document.createElement('div');
          box.style.cssText = 'display:inline-block;max-inline-size:100%';
          box.append(toolbar);
          return box;
        };
        // Where a toolbar is drawn from the start: in a box (`wrapped`) or alone, given to `slot`.
        const placedThere = async (variant: string, slot: string, wrapped: boolean, fixed: boolean) => {
          const { holder, product } = stage(fixed);
          const toolbar = make(variant);
          if (wrapped) {
            const box = wrap(toolbar);
            box.slot = slot;
            product.append(box);
          } else {
            toolbar.slot = slot;
            product.append(toolbar);
          }
          for (let i = 0; i < 3; i++) await frame();
          const seen = drawn(toolbar);
          holder.remove();
          return seen;
        };
        type Drawn = ReturnType<typeof drawn>;
        const out: Record<string, { start: Drawn; end: Drawn; moved: Drawn[]; settled: Drawn[] }> = {};
        // How each case moves it: its own slot, its own slot between boxes of a fixed height, the slot of a box that holds
        // it, or another parent in the other place.
        const moves = ['slot', 'fixed', 'box', 'parent'] as const;
        for (const variant of ['floating', 'inline']) {
          for (const move of moves) {
            const wrapped = move === 'box';
            const fixed = move === 'fixed';
            const start = await placedThere(variant, 'start', wrapped, fixed);
            const end = await placedThere(variant, 'end', wrapped, fixed);
            const { holder, product } = stage(fixed);
            const toolbar = make(variant);
            const target = wrapped ? wrap(toolbar) : toolbar;
            const parents: Record<string, HTMLElement> = {};
            if (move === 'parent') {
              // Two boxes of the product's, each given to one of its slots: the toolbar is moved from one to the other.
              for (const name of ['start', 'end']) {
                const each = document.createElement('div');
                each.slot = name;
                product.append(each);
                parents[name] = each;
              }
              parents.start.append(toolbar);
            } else {
              target.slot = 'start';
              product.append(target);
            }
            for (let i = 0; i < 3; i++) await frame();
            const moved: Drawn[] = [drawn(toolbar)];
            const settled: Drawn[] = [];
            for (const slot of ['end', 'start', 'end']) {
              // Moved in a frame callback, before that frame's layout; read in the next one: what the frame of the move drew.
              if (move === 'parent') parents[slot].append(toolbar);
              else target.slot = slot;
              await frame();
              moved.push(drawn(toolbar));
              for (let i = 0; i < 3; i++) await frame();
              settled.push(drawn(toolbar));
            }
            holder.remove();
            out[`${variant} ${move}`] = { start, end, moved, settled };
          }
        }
        return { out, errors };
      }, dir);
      for (const [name, { start, end, moved, settled }] of Object.entries(result.out)) {
        const at = `${name} ${JSON.stringify({ start, end, moved, settled })}`;
        // The narrow box hides items that the wide one shows: a move between them changes what is shown.
        expect.soft(start.shown, `${at}: the start box hides some`).toBeLessThan(6);
        expect.soft(end.shown, `${at}: the end box shows more`).toBeGreaterThan(start.shown);
        expect.soft(moved[0], `${at}: drawn first at the start`).toEqual(start);
        // Moved to the end, back to the start and to the end again: drawn in the frame of each move as it settles, and
        // as a toolbar placed there from the start is. Soft, so that every case is reported in the same run.
        expect.soft(moved.slice(1), at).toEqual([end, start, end]);
        expect.soft(settled, at).toEqual([end, start, end]);
      }
      expect(result.errors).toEqual([]);
    });
  }

  for (const dir of ['ltr', 'rtl'] as const) {
    test(`TBR-18, TBR-19: a docked, floating or inline toolbar that has hidden every item, then is zoomed and given more room, shows the items that fit there — measured in its own pixels, as the room is — under the zoom and after it, the same items as one placed there from the start (${dir})`, async ({ page }) => {
      await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-overflow') });
      const result = await page.evaluate(async (direction) => {
        const errors: string[] = [];
        window.addEventListener('error', (event) => errors.push(event.message));
        const frame = () => new Promise<number>(requestAnimationFrame);
        const glyphs = ['archive', 'delete', 'mark_email_unread', 'drive_file_move', 'label', 'print'];
        // The box that holds the toolbar: the room it has, at a CSS zoom.
        const stage = (variant: string, width: number, zoom: number) => {
          const holder = document.createElement('div');
          holder.dir = direction;
          holder.style.inlineSize = `${width}px`;
          holder.style.zoom = String(zoom);
          const toolbar = document.createElement('tanrei-toolbar');
          toolbar.setAttribute('variant', variant);
          toolbar.setAttribute('label', 'Actions');
          toolbar.setAttribute('overflow-label', 'More actions');
          toolbar.innerHTML = glyphs.map((g) => `<tanrei-button variant="text" label="${g}"><span slot="icon">${g}</span></tanrei-button>`).join('');
          holder.append(toolbar);
          document.body.append(holder);
          return { holder, toolbar };
        };
        // What the toolbar draws: the items it shows, which of their slots it leaves out (`data-off`, in order), and
        // whether the overflow button is drawn.
        const drawn = (toolbar: Element) => ({
          shown: [...toolbar.children].filter((child) => child.getBoundingClientRect().width > 0).length,
          off: [...toolbar.children].map((child) => (child.assignedSlot?.hasAttribute('data-off') ? 1 : 0)).join(''),
          overflow: (toolbar.shadowRoot!.querySelector('.overflow')?.getBoundingClientRect().width ?? 0) > 0,
        });
        type Drawn = ReturnType<typeof drawn>;
        const placedThere = async (variant: string, width: number, zoom: number) => {
          const { holder, toolbar } = stage(variant, width, zoom);
          for (let i = 0; i < 3; i++) await frame();
          const seen = drawn(toolbar);
          holder.remove();
          return seen;
        };
        const out: Record<string, { hidden: Drawn; there: Record<string, Drawn>; moved: Record<string, Drawn>; settled: Record<string, Drawn> }> = {};
        for (const variant of ['docked', 'floating', 'inline']) {
          const there = {
            wideZoomed: await placedThere(variant, 300, 1.5),
            wide: await placedThere(variant, 300, 1),
            mid: await placedThere(variant, 240, 1),
          };
          const { holder, toolbar } = stage(variant, 60, 1);
          for (let i = 0; i < 3; i++) await frame();
          const hidden = drawn(toolbar);
          const moved: Record<string, Drawn> = {};
          const settled: Record<string, Drawn> = {};
          // Each made in a frame callback, before that frame's layout; read in the next one (what the frame of the
          // change drew) and once it has settled.
          const steps: [string, () => void][] = [
            ['zoomed', () => (holder.style.zoom = '1.5')],
            ['wideZoomed', () => (holder.style.inlineSize = '300px')],
            ['wide', () => (holder.style.zoom = '1')],
            ['mid', () => (holder.style.inlineSize = '240px')],
          ];
          for (const [name, change] of steps) {
            change();
            await frame();
            moved[name] = drawn(toolbar);
            for (let i = 0; i < 3; i++) await frame();
            settled[name] = drawn(toolbar);
          }
          holder.remove();
          out[variant] = { hidden, there, moved, settled };
        }
        return { out, errors };
      }, dir);
      for (const [variant, { hidden, there, moved, settled }] of Object.entries(result.out)) {
        const at = `${variant} ${JSON.stringify({ hidden, there, moved, settled })}`;
        // The narrow box hides every item into the overflow menu, and the wide one shows some.
        expect.soft(hidden, `${at}: every item hidden`).toEqual({ shown: 0, off: '111111', overflow: true });
        expect.soft(there.wide.shown, `${at}: the wide box shows some`).toBeGreaterThan(0);
        // A zoom changes no length in the toolbar's own pixels: placed there from the start, it shows the same items.
        expect.soft(there.wideZoomed, at).toEqual(there.wide);
        // Zoomed, it still hides every item; widened, zoomed back and narrowed, it shows what a toolbar placed there
        // from the start shows, in the frame of each change.
        const expected = { zoomed: hidden, wideZoomed: there.wideZoomed, wide: there.wide, mid: there.mid };
        expect.soft(moved, at).toEqual(expected);
        expect.soft(settled, at).toEqual(expected);
      }
      expect(result.errors).toEqual([]);
    });
  }

  test('TBR-19: what is hidden is decided before the first frame and in the frame the length changes — no item is drawn and then hidden, nothing moves for it, and nothing is animated', async ({ page, browserName }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-overflow') });
    const result = await page.evaluate(async () => {
      // Hiding an item in the observer's callback is no change the observer reports again: no loop error.
      const errors: string[] = [];
      window.addEventListener('error', (event) => errors.push(event.message));
      const holder = document.createElement('div');
      holder.style.inlineSize = '600px';
      document.body.append(holder);
      const glyphs = ['archive', 'delete', 'mark_email_unread', 'drive_file_move', 'label', 'flag', 'snooze', 'print', 'share', 'star'];
      const make = () => {
        const toolbar = document.createElement('tanrei-toolbar');
        toolbar.setAttribute('label', 'Actions');
        toolbar.setAttribute('overflow-label', 'More actions');
        toolbar.innerHTML = glyphs.map((g) => `<tanrei-button variant="text" label="${g}"><span slot="icon">${g}</span></tanrei-button>`).join('');
        return toolbar;
      };
      const count = (toolbar: Element) => [...toolbar.children].filter((child) => child.getBoundingClientRect().width > 0).length;
      const frame = () => new Promise<number>(requestAnimationFrame);
      // First frame: inserted in a narrow box.
      holder.style.inlineSize = '240px';
      const toolbar = make();
      holder.append(toolbar);
      await frame();
      const first = count(toolbar);
      await frame();
      await frame();
      const settled = count(toolbar);
      // Width changes: 600 → 320 → 600, each in a frame; the count read in the next frame is already the final one.
      const shifts: number[] = [];
      const observer = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('layout-shift') ? new PerformanceObserver((list) => list.getEntries().forEach((entry) => shifts.push((entry as PerformanceEntry & { value: number }).value))) : null;
      observer?.observe({ type: 'layout-shift' });
      const heights = new Set<number>();
      const steps: [number, number, number][] = [];
      for (const width of [600, 320, 600]) {
        holder.style.inlineSize = `${width}px`;
        await frame();
        const now = count(toolbar);
        heights.add(Math.round(toolbar.getBoundingClientRect().height));
        await frame();
        await frame();
        steps.push([width, now, count(toolbar)]);
      }
      observer?.disconnect();
      const animations = toolbar.shadowRoot!.getAnimations?.().length ?? 0;
      holder.remove();
      return { first, settled, steps, shifts: shifts.reduce((sum, value) => sum + value, 0), heights: [...heights], animations, layoutShift: !!observer, errors };
    });
    expect(result.first, 'the first frame shows what the last one does').toBe(result.settled);
    expect(result.settled).toBeLessThan(10);
    for (const [width, now, later] of result.steps) expect(now, `${width}`).toBe(later);
    expect(result.steps[0][1]).toBe(10);
    expect(result.steps[1][1]).toBeLessThan(10);
    expect(result.heights).toHaveLength(1);
    expect(result.animations).toBe(0);
    expect(result.errors).toEqual([]);
    if (browserName === 'chromium') {
      expect(result.layoutShift).toBe(true);
      expect(result.shifts).toBe(0);
    }
  });

  test('TBR-20: the overflow button opens a Tanrei Menu anchored to it, bottom-end, with the hidden items in reading order — an action as an item with its label and icon, disabled while it is; a toggle as a checkbox item with its state; a menu button as a submenu of its menu’s items; a Button with menu as its main action and a submenu named by its menuLabel; groups and separators as the menu’s separation — and a row does what the item does, once, from that item, and closes the menu', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        {
          id: 'everything',
          props: { label: 'Editor', overflowLabel: 'More actions' },
          content: [
            B('Undo', 'undo'),
            `<tanrei-toolbar-group label="Text style">${B('Bold', 'format_bold', 'toggle selected')}${B('Italic', 'format_italic', 'toggle')}</tanrei-toolbar-group>`,
            `<tanrei-toolbar-group>${B('Insert link', 'link')}${B('Insert image', 'image', 'disabled')}</tanrei-toolbar-group>`,
            '<tanrei-divider></tanrei-divider>',
            `${B('Sort', 'sort', 'id="everything-sort"')}<tanrei-menu anchor="everything-sort"><tanrei-menu-item label="Name"></tanrei-menu-item><tanrei-menu-item label="Size"></tanrei-menu-item></tanrei-menu>`,
            '<tanrei-button-with-menu label="Save" menu-label="More save options" variant="tonal"><tanrei-menu-item slot="menu" label="Save as"></tanrei-menu-item></tanrei-button-with-menu>',
          ].join(''),
        },
      ],
    });
    await page.addStyleTag({ content: `.stage[data-fixture='everything'] { inline-size: 120px; margin-inline-start: 400px; }` });
    const id = 'everything';
    await expect(overflowButton(page, id)).toBeVisible();
    await page.evaluate(() => {
      const log: string[] = ((window as any).log = []);
      const toolbar = document.querySelector('[data-fixture="everything"] tanrei-toolbar')!;
      for (const el of toolbar.querySelectorAll('tanrei-button, tanrei-button-with-menu, tanrei-menu-item')) {
        el.addEventListener('click', (event) => log.push(`click:${el.getAttribute('label')}:${event.target === el}`));
        el.addEventListener('change', (e) => log.push(`change:${el.getAttribute('label')}:${(e as CustomEvent).detail.selected}`));
      }
      // What the overflow menu's own rows fire must not reach the page: only the hidden item's own events do.
      for (const type of ['click', 'change', 'toggle']) toolbar.addEventListener(type, (event) => {
        if (event.composedPath().some((node) => (node as Element).classList?.contains('overflow-menu'))) log.push(`leak:${type}`);
      });
    });
    await overflowButton(page, id).click();
    const menu = overflowMenu(page, id);
    await expect(menu).toHaveAttribute('open', '');
    await expect(overflowButton(page, id).locator('button')).toHaveAttribute('aria-expanded', 'true');
    // Bottom-end: below the button, the end edges aligned — read where it rests: while it appears it is drawn scaled
    // toward its origin (MNU-4).
    await motionEnded(menu.locator('.surface').first());
    const [button, surface] = [await bounds(overflowButton(page, id)), await bounds(menu.locator('.surface').first())];
    expect(surface.y).toBeGreaterThanOrEqual(button.y + button.height - 0.5);
    expect(surface.x + surface.width).toBeCloseTo(button.x + button.width, 0);
    // The rows, in reading order, a group of the menu for each run between two lines.
    const rows = await menu.evaluate((el) =>
      [...el.children].map((group) => [...group.children].map((row) => `${row.localName}:${row.getAttribute('label')}:${row.getAttribute('leading-icon') ?? ''}:${row.hasAttribute('checked') ? 'checked' : ''}:${row.hasAttribute('disabled') ? 'disabled' : ''}:${row.children.length}`)),
    );
    const hidden = await bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button, tanrei-button-with-menu')].filter((item) => item.getBoundingClientRect().width === 0).map((item) => item.getAttribute('label')));
    expect(hidden.length).toBeGreaterThanOrEqual(5);
    expect(rows.flat().map((row) => row.split(':')[1])).toEqual(hidden.flatMap((label) => (label === 'Save' ? ['Save', 'More save options'] : [label])));
    const all = rows.flat();
    expect(all).toContain('tanrei-menu-checkbox-item:Italic:format_italic:::0');
    if (hidden.includes('Bold')) expect(all).toContain('tanrei-menu-checkbox-item:Bold:format_bold:checked::0');
    expect(all).toContain('tanrei-menu-item:Insert link:link:::0');
    expect(all).toContain('tanrei-menu-item:Insert image:image::disabled:0');
    expect(all).toContain('tanrei-submenu:Sort:sort:::2');
    expect(all).toContain('tanrei-menu-item:Save::::0');
    expect(all).toContain('tanrei-submenu:More save options::::1');
    // The separator and the groups part the rows: Sort and Save stand in a run of their own after the separator.
    expect(rows.at(-1)!.map((row) => row.split(':')[1])).toEqual(['Sort', 'Save', 'More save options']);
    // A row does what its item does: Insert link's own click, once, from that item; the menu closes.
    await menu.locator('tanrei-menu-item[label="Insert link"]').click();
    await expect(menu).not.toHaveAttribute('open');
    expect(await page.evaluate(() => (window as any).log)).toEqual(['click:Insert link:true']);
    // A toggle's row switches the toggle, which fires its own click and change.
    await overflowButton(page, id).click();
    await menu.locator('tanrei-menu-checkbox-item[label="Italic"]').click();
    expect(await page.evaluate(() => (window as any).log)).toEqual(['click:Insert link:true', 'click:Italic:true', 'change:Italic:true']);
    await expect(bar(page, id).locator('tanrei-button[label="Italic"]')).toHaveAttribute('selected', '');
    // The Button with menu's main action is its leading half's click.
    await overflowButton(page, id).click();
    await menu.locator('tanrei-menu-item[label="Save"]').click();
    expect((await page.evaluate(() => (window as any).log)).at(-1)).toBe('click:Save:true');
    // A row of the menu button's menu activates the row it repeats.
    await overflowButton(page, id).click();
    await menu.locator('tanrei-submenu[label="Sort"]').click();
    await menu.locator('tanrei-submenu[label="Sort"] tanrei-menu-item[label="Size"]').click();
    expect((await page.evaluate(() => (window as any).log)).at(-1)).toBe('click:Size:true');
    // The rows' own events never reach the toolbar's listeners.
    expect((await page.evaluate(() => (window as any).log as string[])).filter((entry) => entry.startsWith('leak:'))).toEqual([]);
  });

  test('TBR-20, MNU-1: the overflow menu, every row of it in a group and its groups made as it opens, opened by a press, Enter or Space on the overflow button, takes focus on its first enabled row, past the disabled one before it', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        {
          id: 'grouped',
          props: { label: 'Clipboard', overflowLabel: 'More actions' },
          content: [`<tanrei-toolbar-group>${B('Cut', 'content_cut', 'disabled')}${B('Copy', 'content_copy')}</tanrei-toolbar-group>`, `<tanrei-toolbar-group>${B('Paste', 'content_paste')}${B('Delete', 'delete')}</tanrei-toolbar-group>`].join(''),
        },
      ],
    });
    // Narrower than its first item: every item is in the overflow menu, the disabled Cut its first row.
    await page.addStyleTag({ content: `.stage[data-fixture='grouped'] { inline-size: 56px; margin-inline-start: 400px; }` });
    const id = 'grouped';
    const button = overflowButton(page, id);
    const menu = overflowMenu(page, id);
    await expect(button).toBeVisible();
    await expect.poll(() => bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button')].filter((item) => item.getBoundingClientRect().width === 0).map((item) => item.getAttribute('label')))).toEqual(['Cut', 'Copy', 'Paste', 'Delete']);
    /** The label of the element that has focus, through the shadow roots it is in. */
    const focusedRow = () =>
      page.evaluate(() => {
        let active = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return active?.closest('[label]')?.getAttribute('label') ?? active?.localName ?? null;
      });
    const open = async (how: string) => {
      if (how === 'a press') await button.click();
      else {
        await button.locator('button').focus();
        await page.keyboard.press(how);
      }
      await expect(menu, how).toHaveAttribute('open', '');
    };
    for (const how of ['a press', 'Enter', 'Space']) {
      await open(how);
      // Each run of the toolbar is a group of the menu, and no row stands outside one.
      expect(await menu.evaluate((el) => [...el.children].map((child) => child.localName)), how).toEqual(['tanrei-menu-group', 'tanrei-menu-group']);
      await expect.poll(focusedRow, how).toBe('Copy');
      // The arrow keys move on from there, through the groups.
      await page.keyboard.press('ArrowDown');
      expect(await focusedRow(), how).toBe('Paste');
      await page.keyboard.press('Escape');
      await expect(menu, how).not.toHaveAttribute('open');
      await expect(button, how).toBeFocused();
    }
  });

  test('TBR-24, TBR-10, MNU-1: the overflow menu opened while focus is elsewhere — a press where the engine gives a button no focus — gives focus back to the overflow button as it closes, by Escape or by a row chosen, and that button is then the one Tab stop', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [{ id: 'kept', props: { label: 'Clipboard', overflowLabel: 'More actions' }, content: [B('Cut', 'content_cut', 'toolbar-overflow="never"'), B('Copy', 'content_copy'), B('Paste', 'content_paste'), B('Delete', 'delete')].join('') }],
    });
    // Cut is never hidden; some of the others are, behind the overflow button.
    await page.addStyleTag({ content: `.stage[data-fixture='kept'] { inline-size: 120px; }` });
    await page.evaluate(() => document.body.prepend(Object.assign(document.createElement('button'), { id: 'before', textContent: 'Before' })));
    const id = 'kept';
    const button = overflowButton(page, id);
    const menu = overflowMenu(page, id);
    const cut = bar(page, id).locator('tanrei-button[label="Cut"]');
    await expect(button).toBeVisible();
    await expect.poll(() => bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button')].filter((item) => item.getBoundingClientRect().width === 0).length)).toBeGreaterThan(0);
    await expect(cut).toBeVisible();
    /** The toolbar's elements at tabindex 0: its Tab stops. */
    const stops = () =>
      bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button'), el.shadowRoot!.querySelector('.overflow')!].filter((item) => item.getAttribute('tabindex') === '0').map((item) => item.getAttribute('label')));
    for (const close of ['Escape', 'a row chosen'] as const) {
      // Cut is the stop, and focus is outside the toolbar, as a press on the overflow button leaves it in WebKit.
      await page.locator('#before').focus();
      await tab(page);
      await page.keyboard.press('Home');
      await expect(cut, close).toBeFocused();
      await page.locator('#before').focus();
      expect(await stops(), close).toEqual(['Cut']);
      // A click that moves no focus, as WebKit's press does not.
      await button.evaluate((el) => (el as HTMLElement).click());
      await expect(menu, close).toHaveAttribute('open', '');
      await expect(menu.locator('tanrei-menu-item').first(), close).toBeFocused();
      await page.keyboard.press(close === 'Escape' ? 'Escape' : 'Enter');
      await expect(menu, close).not.toHaveAttribute('open');
      await expect(button, close).toBeFocused();
      // The button focus came back to is the one stop: Shift+Tab leaves the toolbar, Tab comes back to it.
      await expect.poll(stops, close).toEqual(['More actions']);
      await tab(page, { back: true });
      await expect(page.locator('#before'), close).toBeFocused();
      await tab(page);
      await expect(button, close).toBeFocused();
    }
  });

  test('TBR-20, TBR-9, BTN-40: a destructive action draws its own destructive in the bar, and hidden is a destructive row of the overflow menu; a toggle (BTN-41) and a link (BTN-43) given destructive are not', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        spec.fixtures.find((f) => f.id === 'docked-destructive-item')!,
        {
          id: 'folding',
          props: { label: 'Files', overflowLabel: 'More actions' },
          content: [B('Undo', 'undo'), B('Archive', 'archive'), B('Pin', 'push_pin', 'toggle destructive'), B('Open trash', 'delete_forever', 'destructive href="#trash"'), B('Delete', 'delete', 'destructive')].join(''),
        },
      ],
    });
    // In the bar: the Delete action is the text Button's destructive look, the others its plain look.
    const glyph = (id: string, n: number) => item(page, id, n).evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('.icon')!).color);
    const docked = 'docked-destructive-item';
    expect(await glyph(docked, 1)).toBe(await resolveColor(page, '--tanrei-comp-button-text-destructive-icon-color'));
    for (const n of [0, 2, 3]) expect(await glyph(docked, n), `item ${n}`).toBe(await resolveColor(page, '--tanrei-comp-button-text-icon-color'));
    // Hidden: the overflow menu's rows.
    await page.addStyleTag({ content: `.stage[data-fixture='folding'] { inline-size: 120px; margin-inline-start: 400px; }` });
    const id = 'folding';
    await expect(overflowButton(page, id)).toBeVisible();
    const hidden = await bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button')].filter((b) => b.getBoundingClientRect().width === 0).map((b) => b.getAttribute('label')));
    expect(hidden).toEqual(expect.arrayContaining(['Pin', 'Open trash', 'Delete']));
    await overflowButton(page, id).click();
    const menu = overflowMenu(page, id);
    await expect(menu).toHaveAttribute('open', '');
    const rows = await menu.evaluate((el) => Object.fromEntries([...el.querySelectorAll('[label]')].map((row) => [row.getAttribute('label'), `${row.localName}:${row.hasAttribute('destructive') ? 'destructive' : ''}`])));
    expect(rows['Delete']).toBe('tanrei-menu-item:destructive');
    expect(rows['Pin']).toBe('tanrei-menu-checkbox-item:');
    expect(rows['Open trash']).toBe('tanrei-menu-item:');
    if (hidden.includes('Archive')) expect(rows['Archive']).toBe('tanrei-menu-item:');
  });

  test('TBR-20: while the overflow menu is open its rows follow the hidden items — disabled and enabled, a group’s values set by the product, a new label and glyph, a row of a repeated menu disabled — in place, the menu open and focus on its row', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        {
          id: 'live',
          props: { label: 'Editor', overflowLabel: 'More actions' },
          content: [
            B('Undo', 'undo'),
            `<tanrei-toolbar-group label="Text style" selection="multiple" values="bold">${B('Bold', 'format_bold', 'toggle value="bold"')}${B('Italic', 'format_italic', 'toggle value="italic"')}</tanrei-toolbar-group>`,
            B('Print', 'print'),
            `${B('Sort', 'sort', 'id="live-sort"')}<tanrei-menu anchor="live-sort"><tanrei-menu-item label="Name"></tanrei-menu-item><tanrei-menu-item label="Size"></tanrei-menu-item></tanrei-menu>`,
          ].join(''),
        },
      ],
    });
    // Narrower than its first item: every item is in the overflow menu.
    await page.addStyleTag({ content: `.stage[data-fixture='live'] { inline-size: 56px; margin-inline-start: 400px; }` });
    const id = 'live';
    const menu = overflowMenu(page, id);
    await expect.poll(() => bar(page, id).evaluate((el) => [...el.querySelectorAll('tanrei-button')].filter((b) => b.getBoundingClientRect().width === 0).map((b) => b.getAttribute('label')))).toEqual(['Undo', 'Bold', 'Italic', 'Print', 'Sort']);
    await overflowButton(page, id).click();
    await expect(menu).toHaveAttribute('open', '');
    await page.keyboard.press('ArrowDown');
    /** Each row as `label:glyph:checked:disabled`, the submenu's own rows after it; and whether they and focus are those of the opening. */
    const rows = () =>
      menu.evaluate((el) => {
        let active = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        const all = [...el.querySelectorAll('[label]')];
        const w = window as unknown as { opened?: Element[]; focusedRow?: Element | null };
        w.opened ??= all;
        w.focusedRow ??= active?.closest('[label]') ?? null;
        return {
          rows: all.map((row) => `${row.getAttribute('label')}:${row.getAttribute('leading-icon') ?? ''}:${row.hasAttribute('checked') ? 'checked' : ''}:${row.hasAttribute('disabled') ? 'disabled' : ''}`),
          same: all.length === w.opened.length && all.every((row, i) => row === w.opened![i]),
          focus: active?.closest('[label]')?.getAttribute('label') ?? null,
          focusKept: !!w.focusedRow && active?.closest('[label]') === w.focusedRow,
        };
      });
    const opened = await rows();
    expect(opened.rows).toEqual(['Undo:undo::', 'Bold:format_bold:checked:', 'Italic:format_italic::', 'Print:print::', 'Sort:sort::', 'Name:::', 'Size:::']);
    expect(opened.focus).toBe('Bold');
    const follows = async (what: string, want: string[]) => {
      await expect.poll(async () => (await rows()).rows, what).toEqual(want);
      const now = await rows();
      expect(now.same, `${what}: the rows are the same elements`).toBe(true);
      expect(now.focusKept, `${what}: focus stays on the row it was on`).toBe(true);
      await expect(menu, what).toHaveAttribute('open', '');
    };
    const button = (label: string) => bar(page, id).locator(`tanrei-button[label="${label}"]`);
    await rewrite(button('Print'), (el) => el.toggleAttribute('disabled', true));
    await follows('Print disabled', ['Undo:undo::', 'Bold:format_bold:checked:', 'Italic:format_italic::', 'Print:print::disabled', 'Sort:sort::', 'Name:::', 'Size:::']);
    await rewrite(bar(page, id).locator('tanrei-toolbar-group'), (el) => ((el as HTMLElement & { values: string[] }).values = ['italic']));
    await follows('the group’s values set', ['Undo:undo::', 'Bold:format_bold::', 'Italic:format_italic:checked:', 'Print:print::disabled', 'Sort:sort::', 'Name:::', 'Size:::']);
    await rewrite(button('Undo'), (el) => {
      el.querySelector('[slot="icon"]')!.textContent = 'redo';
      el.setAttribute('label', 'Redo');
    });
    await follows('Undo renamed', ['Redo:redo::', 'Bold:format_bold::', 'Italic:format_italic:checked:', 'Print:print::disabled', 'Sort:sort::', 'Name:::', 'Size:::']);
    await rewrite(bar(page, id).locator(':scope > tanrei-menu > tanrei-menu-item[label="Size"]'), (el) => el.toggleAttribute('disabled', true));
    await follows('a row of Sort’s menu disabled', ['Redo:redo::', 'Bold:format_bold::', 'Italic:format_italic:checked:', 'Print:print::disabled', 'Sort:sort::', 'Name:::', 'Size:::disabled']);
    await rewrite(button('Print'), (el) => el.toggleAttribute('disabled', false));
    await follows('Print enabled', ['Redo:redo::', 'Bold:format_bold::', 'Italic:format_italic:checked:', 'Print:print::', 'Sort:sort::', 'Name:::', 'Size:::disabled']);
    // The row that follows still does what its item does: Print's row prints, once, and closes the menu.
    await bar(page, id).evaluate((el) => {
      const w = window as unknown as { printed: number };
      w.printed = 0;
      el.querySelector('tanrei-button[label="Print"]')!.addEventListener('click', () => w.printed++);
    });
    await menu.locator('tanrei-menu-item[label="Print"]').click();
    await expect(menu).not.toHaveAttribute('open');
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  });

  test('TBR-21: the item that was the Tab stop, or had focus, hands both to the overflow button when it is hidden; the overflow button is the last stop of the arrow keys', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('narrowing', GLYPHS.map((g) => a(g)), { overflowLabel: 'More actions' })] });
    await page.addStyleTag({ content: `.stage[data-fixture='narrowing'] { inline-size: 600px; }` });
    await expect.poll(() => drawn(item(page, 'narrowing', 9))).toBe(true);
    await tabTo(page, item(page, 'narrowing', 0));
    await page.keyboard.press('End');
    await expect(item(page, 'narrowing', 9)).toBeFocused();
    await page.addStyleTag({ content: `.stage[data-fixture='narrowing'] { inline-size: 200px !important; }` });
    const button = overflowButton(page, 'narrowing');
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('tabindex', '0');
    await expect(item(page, 'narrowing', 9)).not.toHaveAttribute('tabindex');
    // The last stop: Home goes to the first item, End back to the overflow button, Right wraps to the first.
    await page.keyboard.press('Home');
    await expect(item(page, 'narrowing', 0)).toBeFocused();
    await page.keyboard.press('End');
    await expect(button).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'narrowing', 0)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(button).toBeFocused();
    // Enter opens the menu; Escape closes it and focus comes back to the button.
    await page.keyboard.press('Enter');
    await expect(overflowMenu(page, 'narrowing')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(overflowMenu(page, 'narrowing')).not.toHaveAttribute('open');
    await expect(button).toBeFocused();
  });

  test('TBR-10, TBR-21: the overflow button that is the Tab stop goes away and comes back, and an item that is the Tab stop is disabled and enabled again: the Tab stop stays where it moved', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('returning', GLYPHS.map((g) => a(g)), { overflowLabel: 'More actions' })] });
    const stage = page.locator('[data-fixture="returning"]');
    const button = overflowButton(page, 'returning');
    const stops = () =>
      bar(page, 'returning').evaluate((el) => [...[...el.children].map((c) => c.getAttribute('tabindex')), el.shadowRoot!.querySelector('.overflow')!.getAttribute('tabindex')]);
    const only = (n: number | 'overflow', shown: number) => [...Array.from({ length: 10 }, (_, i) => (i === n ? '0' : i < shown ? '-1' : null)), n === 'overflow' ? '0' : shown < 10 ? '-1' : null];
    // A control outside the toolbar, for focus to go to.
    await rewrite(page.locator('main'), (main) => main.insertAdjacentHTML('beforeend', '<button id="elsewhere" type="button">Elsewhere</button>'));
    const elsewhere = page.locator('#elsewhere');
    await restyle(stage, { 'inline-size': '200px' });
    await expect(button).toBeVisible();
    const shown = await bar(page, 'returning').evaluate((el) => [...el.children].filter((c) => c.getBoundingClientRect().width > 0).length);
    expect(shown).toBeLessThan(10);
    // The overflow button the Tab stop, focus then elsewhere.
    await tabTo(page, item(page, 'returning', 0));
    await page.keyboard.press('End');
    await expect(button).toBeFocused();
    await elsewhere.focus();
    await expect(button).not.toBeFocused();
    await expect.poll(stops).toEqual(only('overflow', shown));
    // Long enough to hide nothing: the overflow button goes, and the first item is the Tab stop.
    await restyle(stage, { 'inline-size': '600px' });
    await expect(button).toBeHidden();
    await expect.poll(stops).toEqual(only(0, 10));
    // Short again: the overflow button comes back, and the Tab stop stays on the first item; Tab lands on it.
    await restyle(stage, { 'inline-size': '200px' });
    await expect(button).toBeVisible();
    await expect.poll(stops).toEqual(only(0, shown));
    await tabTo(page, item(page, 'returning', 0));
    // An item that is the Tab stop disabled and enabled again: the stop moves to the first enabled item and stays.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'returning', 2)).toBeFocused();
    await elsewhere.focus();
    await rewrite(item(page, 'returning', 2), (el) => el.setAttribute('disabled', ''));
    await expect.poll(stops).toEqual(only(0, shown).map((v, i) => (i === 2 ? null : v)));
    await rewrite(item(page, 'returning', 2), (el) => el.removeAttribute('disabled'));
    await expect.poll(stops).toEqual(only(0, shown));
  });

  test('TBR-22, TBR-23: a group’s items are laid out in the toolbar’s line; two groups — or a group and an item — are set apart by a line divider.thickness thick, divider.length long, in divider.color, group.gap from each side, exposed as a separator and never a stop; a separator item is drawn the same; never at either end, never two side by side; under gap, twice group.gap of empty space', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        ...spec.fixtures.filter((f) => f.id === 'inline-formatting' || f.id === 'inline-separation-gap'),
        { id: 'edges', props: { label: 'Edges' }, content: `<tanrei-divider></tanrei-divider><tanrei-toolbar-group>${B('Bold', 'format_bold')}</tanrei-toolbar-group><tanrei-divider></tanrei-divider><tanrei-toolbar-group>${B('Italic', 'format_italic')}</tanrei-toolbar-group><tanrei-divider></tanrei-divider>` },
      ],
    });
    const thickness = await resolveToken(page, T('divider-thickness'));
    const length = await resolveToken(page, T('divider-length'));
    const space = await resolveToken(page, T('group-gap'));
    expect([thickness, length, space]).toEqual([1, 24, 8]);
    const id = 'inline-formatting';
    await expect(lines(page, id)).toHaveCount(2);
    const own = await bounds(bar(page, id));
    const items = bar(page, id).locator('tanrei-button');
    await expect(items).toHaveCount(6);
    const boxes = await Promise.all([0, 1, 2, 3, 4, 5].map((n) => bounds(items.nth(n).locator('button'))));
    // One line, in order; every item centred across it.
    for (const n of [1, 2, 3, 4, 5]) expect(boxes[n].x).toBeGreaterThan(boxes[n - 1].x + boxes[n - 1].width - 0.5);
    for (const box of boxes) expect(box.y + box.height / 2).toBeCloseTo(own.y + own.height / 2, 1);
    // The line between the groups: after Underline (2) and before Insert link (3).
    const line = lines(page, id).first();
    const drawnLine = await line.evaluate((el) => {
      const style = getComputedStyle(el, '::before');
      return { width: Number.parseFloat(style.borderInlineStartWidth), height: Number.parseFloat(style.blockSize), color: style.borderInlineStartColor };
    });
    expect(drawnLine.width).toBe(thickness);
    expect(drawnLine.height).toBe(length);
    expect(drawnLine.color).toBe(await resolveColor(page, T('divider-color')));
    // The line's box is the space on each side and the line between: group.gap, thickness, group.gap.
    const lineBox = await bounds(line);
    expect(lineBox.x).toBeCloseTo(boxes[2].x + boxes[2].width, 1);
    expect(lineBox.width).toBeCloseTo(2 * space + thickness, 1);
    expect(boxes[3].x).toBeCloseTo(lineBox.x + lineBox.width, 1);
    expect(await line.evaluate((el) => getComputedStyle(el).paddingInlineStart)).toBe(`${space}px`);
    // The separator item: drawn the same, between Insert image (4) and Clear formatting (5).
    const second = await bounds(lines(page, id).nth(1));
    expect(second.x).toBeCloseTo(boxes[4].x + boxes[4].width, 1);
    expect(boxes[5].x).toBeCloseTo(second.x + second.width, 1);
    // Exposed as separators, across the axis; never a stop of the arrow keys.
    await expect(page.locator(`[data-fixture="${id}"]`).getByRole('separator')).toHaveCount(2);
    await expect(lines(page, id).first()).toHaveAttribute('aria-orientation', 'vertical');
    await tabTo(page, items.nth(0));
    for (let n = 1; n < 6; n += 1) {
      await page.keyboard.press('ArrowRight');
      await expect(items.nth(n)).toBeFocused();
    }
    // Never at either end, never two side by side.
    await expect(lines(page, 'edges')).toHaveCount(1);
    // Gap: no line, and twice group.gap between the groups.
    const gapItems = bar(page, 'inline-separation-gap').locator('tanrei-button');
    const [underline, link] = [await bounds(gapItems.nth(2).locator('button')), await bounds(gapItems.nth(3).locator('button'))];
    expect(link.x - (underline.x + underline.width)).toBeCloseTo(2 * space, 1);
    expect(await lines(page, 'inline-separation-gap').first().evaluate((el) => getComputedStyle(el, '::before').display)).toBe('none');
    // The system's choice by default; the attribute over it.
    await bar(page, id).evaluate((el) => el.setAttribute('separation', 'gap'));
    await expect.poll(() => lines(page, id).first().evaluate((el) => getComputedStyle(el, '::before').display)).toBe('none');
    await override(page, { '--tanrei-sys-behavior-separation': 'gap' });
    await bar(page, id).evaluate((el) => el.setAttribute('separation', 'divider'));
    await expect.poll(() => lines(page, id).first().evaluate((el) => getComputedStyle(el, '::before').display)).not.toBe('none');
    // A divider, a group and a Menu anchored to an item are kinds of the toolbar: nothing is reported.
    expect(seen.filter((w) => w.includes('TBR-12'))).toEqual([]);
  });

  test('TBR-24: a menu button stays an item of the arrow keys; its Menu is neither laid out nor counted; while it is open its keys are the Menu’s, and when it closes focus returns to the anchor, which stays the Tab stop', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-menu-button') });
    const id = 'inline-menu-button';
    const sort = bar(page, id).locator('tanrei-button').nth(1);
    const menu = bar(page, id).locator('tanrei-menu');
    await page.evaluate(() => {
      const toolbar = document.querySelector('[data-fixture="inline-menu-button"] tanrei-toolbar')!;
      const menu = toolbar.querySelector('tanrei-menu') as HTMLElement & { open: boolean };
      toolbar.querySelectorAll('tanrei-button')[1].addEventListener('click', () => (menu.open = !menu.open));
      menu.addEventListener('close', () => (menu.open = false));
    });
    // Not laid out: the three items stand as three items do — the inline gap (4) apart in the default system.
    const boxes = await Promise.all([0, 1, 2].map((n) => bounds(bar(page, id).locator('tanrei-button').nth(n).locator('button'))));
    expect(boxes[1].x - (boxes[0].x + boxes[0].width)).toBeCloseTo(4, 1);
    expect(boxes[2].x - (boxes[1].x + boxes[1].width)).toBeCloseTo(4, 1);
    await tabTo(page, bar(page, id).locator('tanrei-button').first());
    await page.keyboard.press('ArrowRight');
    await expect(sort).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('open', '');
    await expect(menu.locator('tanrei-menu-item').first()).toBeFocused();
    // The Menu's keys: Down moves within it, not the toolbar.
    await page.keyboard.press('ArrowDown');
    await expect(menu.locator('tanrei-menu-item').nth(1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(menu.locator('tanrei-menu-item').nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open');
    await expect(sort).toBeFocused();
    await expect(sort).toHaveAttribute('tabindex', '0');
  });

  test('TBR-25, SPB-33: each half of a Button with menu is a stop of its own, the leading half first, each with its own name, role and state; the toolbar keeps one Tab stop', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-button-with-menu') });
    const id = 'inline-button-with-menu';
    await page.evaluate(() => document.body.append(Object.assign(document.createElement('button'), { textContent: 'After' })));
    const save = bar(page, id).locator('tanrei-button-with-menu');
    const leading = save.locator('button.leading');
    const trailing = save.locator('button.trailing');
    await expect(page.locator(`[data-fixture="${id}"]`).getByRole('button', { name: 'Save', exact: true })).toHaveCount(1);
    await expect(page.locator(`[data-fixture="${id}"]`).getByRole('button', { name: 'More save options' })).toHaveAttribute('aria-haspopup', 'menu');
    await tabTo(page, item(page, id, 0));
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(leading).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(trailing).toBeFocused();
    expect(await Promise.all([leading.getAttribute('tabindex'), trailing.getAttribute('tabindex')])).toEqual(['-1', '0']);
    await page.keyboard.press('ArrowRight');
    await expect(item(page, id, 0)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(trailing).toBeFocused();
    // One Tab stop: out and back in at the trailing half.
    await tab(page);
    await expect(trailing).not.toBeFocused();
    await tab(page, { back: true });
    await expect(trailing).toBeFocused();
    // Out of the toolbar, both halves are Tab stops again (SPB-17).
    await page.evaluate(() => document.body.append(document.querySelector('[data-fixture="inline-button-with-menu"] tanrei-button-with-menu')!));
    const moved = page.locator('body > tanrei-button-with-menu');
    await expect.poll(() => moved.locator('button.leading').getAttribute('tabindex')).toBeNull();
    expect(await moved.locator('button.trailing').getAttribute('tabindex')).toBeNull();
  });
});

test.describe('selection groups, fields and the items kept at the end', () => {
  /** The `n`th Button of a toolbar, a group's included, in reading order. */
  const member = (page: P, id: string, n: number) => bar(page, id).locator('tanrei-button').nth(n);
  const only = (id: string) => ({ icons: true, fixtures: spec.fixtures.filter((f) => f.id === id) });
  /** Logs every change heard on the toolbar: what fired it, and what it carries. */
  const listen = (page: P, id: string) =>
    bar(page, id).evaluate((el) => {
      const heard: string[] = [];
      (window as unknown as { heard: string[] }).heard = heard;
      el.addEventListener('change', (event) => heard.push(`${(event.target as Element).localName} ${JSON.stringify((event as CustomEvent).detail)}`));
    });
  const heard = (page: P) => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  /** Two frames: what a press would still fire after its click (a toggle's change follows the click) has fired by then. */
  const settled = (page: P) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const group = (page: P, id: string, n: number) => bar(page, id).locator('tanrei-toolbar-group').nth(n);
  /** Puts a text box's caret at `at` with nothing selected: Home and End do not move it on macOS. */
  const caret = (input: Locator, at: number | 'end') =>
    input.evaluate((el: HTMLInputElement, to) => {
      const n = to === 'end' ? el.value.length : to;
      el.setSelectionRange(n, n);
    }, at);

  test('TBR-28, BTN-47: a group whose selection is single is a radio group named by its label, its toggles radio buttons checked from its value, with no pressed state; one whose selection is multiple a group of toggles pressed from its values', async ({ page }) => {
    const id = 'inline-selection-groups';
    await mountFixtures(page, spec, only(id));
    const alignment = bar(page, id).getByRole('radiogroup', { name: 'Alignment' });
    await expect(alignment).toHaveCount(1);
    await expect(alignment.getByRole('radio')).toHaveCount(3);
    await expect(alignment.getByRole('radio', { name: 'Align left', checked: true })).toHaveCount(1);
    await expect(alignment.getByRole('radio', { checked: true })).toHaveCount(1);
    for (const n of [3, 4, 5]) await expect(member(page, id, n).locator('button')).not.toHaveAttribute('aria-pressed');
    const style = bar(page, id).getByRole('group', { name: 'Text style' });
    await expect(style.getByRole('button', { name: 'Bold', pressed: true })).toHaveCount(1);
    await expect(style.getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(style.getByRole('radio')).toHaveCount(0);
    // The toolbar is still one Tab stop, and the members its items.
    expect(await bar(page, id).locator('tanrei-button').evaluateAll((els) => els.map((el) => el.getAttribute('tabindex')))).toEqual(['0', '-1', '-1', '-1', '-1', '-1']);
    // A selection none: the same toggles are independent toggles again, and a radio no more.
    await group(page, id, 1).evaluate((el) => el.setAttribute('selection', 'none'));
    await expect(bar(page, id).getByRole('radio')).toHaveCount(0);
    await expect(bar(page, id).getByRole('button', { name: 'Align left', pressed: true })).toHaveCount(1);
    await expect(group(page, id, 1)).toHaveAttribute('role', 'group');
  });

  test('TBR-28: the arrow keys move through the members and choose nothing; Space and Enter choose — single: the one checked, one change from the group with its value, nothing on the checked one again; multiple: the values in reading order, one change — and a member’s own change does not travel past its group', async ({ page }) => {
    const id = 'inline-selection-groups';
    await mountFixtures(page, spec, only(id));
    await listen(page, id);
    await tabTo(page, member(page, id, 0));
    for (let n = 0; n < 4; n++) await page.keyboard.press('ArrowRight');
    await expect(member(page, id, 4)).toBeFocused();
    await settled(page);
    expect(await heard(page)).toEqual([]);
    await expect(bar(page, id).getByRole('radio', { name: 'Align left', checked: true })).toHaveCount(1);
    await page.keyboard.press('Space');
    await expect(bar(page, id).getByRole('radio', { name: 'Align center', checked: true })).toHaveCount(1);
    await expect(bar(page, id).getByRole('radio', { checked: true })).toHaveCount(1);
    await expect.poll(() => heard(page)).toEqual(['tanrei-toolbar-group {"value":"center","values":[]}']);
    expect(await group(page, id, 1).evaluate((el) => (el as unknown as { value: string }).value)).toBe('center');
    // The checked one again: it stays checked, and nothing changes.
    await page.keyboard.press('Enter');
    await settled(page);
    expect(await heard(page)).toHaveLength(1);
    await expect(bar(page, id).getByRole('radio', { name: 'Align center', checked: true })).toHaveCount(1);
    // Multiple: Italic, then Underline, then Bold off — values in reading order, one change each.
    for (let n = 0; n < 3; n++) await page.keyboard.press('ArrowLeft');
    await expect(member(page, id, 1)).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Home');
    await page.keyboard.press('Space');
    await expect.poll(() => heard(page)).toEqual([
      'tanrei-toolbar-group {"value":"center","values":[]}',
      'tanrei-toolbar-group {"value":"","values":["bold","italic"]}',
      'tanrei-toolbar-group {"value":"","values":["bold","italic","underline"]}',
      'tanrei-toolbar-group {"value":"","values":["italic","underline"]}',
    ]);
    await expect(bar(page, id).getByRole('group', { name: 'Text style' }).getByRole('button', { pressed: true })).toHaveCount(2);
    // A pointer chooses as Space does.
    await bar(page, id).getByRole('radio', { name: 'Align right' }).click();
    await expect.poll(() => (heard(page) as Promise<string[]>).then((all) => all.at(-1))).toBe('tanrei-toolbar-group {"value":"right","values":[]}');
    await expect(bar(page, id).getByRole('radio', { checked: true })).toHaveCount(1);
  });

  test('TBR-28: the product sets value and values and the members follow, with no change; right-to-left, Left Arrow moves to the next member and chooses nothing', async ({ page }) => {
    const id = 'inline-selection-groups';
    await mountFixtures(page, spec, only(id));
    await listen(page, id);
    await group(page, id, 1).evaluate((el) => ((el as unknown as { value: string }).value = 'right'));
    await expect(bar(page, id).getByRole('radio', { name: 'Align right', checked: true })).toHaveCount(1);
    await expect(bar(page, id).getByRole('radio', { checked: true })).toHaveCount(1);
    await group(page, id, 0).evaluate((el) => ((el as unknown as { values: string[] }).values = ['underline', 'italic']));
    await expect(bar(page, id).getByRole('button', { pressed: true })).toHaveCount(2);
    await expect(bar(page, id).getByRole('button', { name: 'Bold', pressed: false })).toHaveCount(1);
    // An empty value checks none.
    await group(page, id, 1).evaluate((el) => ((el as unknown as { value: string }).value = ''));
    await expect(bar(page, id).getByRole('radio', { checked: true })).toHaveCount(0);
    await settled(page);
    expect(await heard(page)).toEqual([]);
    await page.locator(`[data-fixture="${id}"]`).evaluate((el) => el.setAttribute('dir', 'rtl'));
    await tabTo(page, member(page, id, 0));
    for (let n = 0; n < 3; n++) await page.keyboard.press('ArrowLeft');
    await expect(member(page, id, 3)).toBeFocused();
    await settled(page);
    expect(await heard(page)).toEqual([]);
    await page.keyboard.press('Space');
    await expect.poll(() => heard(page)).toEqual(['tanrei-toolbar-group {"value":"left","values":[]}']);
  });

  test('TBR-28: a selection group with an item that is not a toggle, a member with no value or another’s value, an unnamed single selection or an unknown selection still lays them out, and a debug build reports each', async ({ page }) => {
    const seen = warnings(page);
    const t = (glyph: string, value: string) => a(glyph, { toggle: true, value });
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { id: 'faults', props: { label: 'Faults' }, items: [
          { kind: 'group', props: { label: 'Mixed', selection: 'single', value: 'a' }, items: [t('format_align_left', 'a'), a('link'), t('format_align_right', '')] },
          { kind: 'group', props: { selection: 'multiple' }, items: [t('format_bold', 'same'), t('format_italic', 'same')] },
        ] },
        { id: 'unnamed-single', props: { label: 'Unnamed' }, items: [{ kind: 'group', props: { selection: 'single' }, items: [t('format_align_left', 'l'), t('format_align_right', 'r')] }] },
      ],
    });
    await group(page, 'faults', 1).evaluate((el) => el.setAttribute('selection', 'several'));
    await expect.poll(() => seen.filter((w) => w.includes('TBR-28')).length).toBeGreaterThanOrEqual(5);
    const all = seen.join('\n');
    expect(all).toMatch(/a group whose selection is single holds <tanrei-button> without toggle.*\(TBR-28\)/);
    expect(all).toMatch(/a member of a group whose selection is single has no value.*\(TBR-28\)/);
    expect(all).toMatch(/two members of a group whose selection is multiple have the value "same".*\(TBR-28\)/);
    expect(all).toMatch(/a group whose selection is single is a radio group, and has no accessible name.*\(TBR-28\)/);
    expect(all).toMatch(/selection "several" is not a value of the toolbar group; it is drawn as "none".*\(TBR-28\)/);
    // Laid out all the same: the action in the single group is a button, the others radios.
    await expect(bar(page, 'faults').getByRole('radio')).toHaveCount(2);
    await expect(bar(page, 'faults').getByRole('button', { name: 'link' })).toBeVisible();
  });

  test('TBR-29: a Select and a Number input are stops of the arrow keys that keep their own keys — the Select opens with Down Arrow and keeps every key while open, the Number input steps with Up Arrow and moves its caret with Left and Right Arrow, leaving for its neighbour only from the end of its text', async ({ page }) => {
    const id = 'inline-fields';
    await mountFixtures(page, spec, only(id));
    const select = bar(page, id).locator('tanrei-select');
    const number = bar(page, id).locator('tanrei-number-input');
    const input = number.locator('input');
    // The Select is the first item: the Tab stop, its own control taking focus (its host has no tabindex).
    await tabTo(page, select);
    expect(await select.getAttribute('tabindex')).toBeNull();
    expect(await number.getAttribute('tabindex')).toBe('-1');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => select.evaluate((el) => (el as unknown as { open: boolean }).open)).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect(select).toBeFocused();
    await page.keyboard.press('Escape');
    await expect.poll(() => select.evaluate((el) => (el as unknown as { open: boolean }).open)).toBe(false);
    await page.keyboard.press('ArrowRight');
    await expect(number).toBeFocused();
    // The Number input is the Tab stop now.
    expect(await number.getAttribute('tabindex')).toBeNull();
    expect(await select.getAttribute('tabindex')).toBe('-1');
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => number.evaluate((el) => (el as unknown as { value: number }).value)).toBe(15);
    await expect(number).toBeFocused();
    // Home and End are its own (where its caret goes on them is the platform's: not on macOS); Left and Right move the
    // caret until it stands at that end of the text.
    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    await expect(number).toBeFocused();
    await caret(input, 0);
    await page.keyboard.press('ArrowRight');
    await expect(number).toBeFocused();
    expect(await input.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(1);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(member(page, id, 0)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(number).toBeFocused();
    await caret(input, 0);
    await page.keyboard.press('ArrowLeft');
    await expect(select).toBeFocused();
    // Text selected: the arrow collapses it and focus stays.
    await page.keyboard.press('ArrowRight');
    await input.evaluate((el: HTMLInputElement) => el.select());
    await page.keyboard.press('ArrowRight');
    await expect(number).toBeFocused();
  });

  test('TBR-29: the last Text input or Slider is a Tab stop of its own after the toolbar’s, the arrow keys neither reach nor leave it, and Shift+Tab returns to the toolbar’s stop', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'inline-fields' || f.id === 'inline-slider') });
    const text = bar(page, 'inline-fields').locator('tanrei-text-input');
    await tabTo(page, bar(page, 'inline-fields').locator('tanrei-select'));
    await page.keyboard.press('End');
    // End reaches the last stop of the arrow keys — Italic — and not the Text input.
    await expect(member(page, 'inline-fields', 1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(bar(page, 'inline-fields').locator('tanrei-select')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await tab(page);
    await expect(text).toBeFocused();
    expect(await text.getAttribute('tabindex')).toBeNull();
    await page.keyboard.type('ab');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(text).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    await expect(text).toBeFocused();
    await tab(page, { back: true });
    await expect(member(page, 'inline-fields', 1)).toBeFocused();
    // The Slider: every arrow key is its own.
    const slider = bar(page, 'inline-slider').locator('tanrei-slider');
    await tabTo(page, slider);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => slider.evaluate((el) => (el as unknown as { value: number }).value)).toBe(41);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => slider.evaluate((el) => (el as unknown as { value: number }).value)).toBe(39);
    await expect(slider).toBeFocused();
    await tab(page, { back: true });
    await expect(member(page, 'inline-slider', 0)).toBeFocused();
  });

  test('TBR-29: a field is never hidden into the overflow menu, and the overflow button stands before the last Text input; right-to-left, the Number input leaves for the next item at the end of its text', async ({ page }) => {
    const id = 'inline-fields';
    await mountFixtures(page, spec, only(id));
    await restyle(page.locator(`[data-fixture="${id}"]`), { 'inline-size': '460px' });
    const overflow = bar(page, id).locator('.overflow');
    await expect(overflow).toBeVisible();
    // The toggles went; the fields stayed.
    for (const n of [0, 1]) await expect(member(page, id, n)).toBeHidden();
    for (const tag of ['tanrei-select', 'tanrei-number-input', 'tanrei-text-input']) await expect(bar(page, id).locator(tag)).toBeVisible();
    const [button, text] = [await bounds(overflow), await bounds(bar(page, id).locator('tanrei-text-input'))];
    expect(button.x + button.width).toBeLessThanOrEqual(text.x);
    // The overflow button is the last stop of the arrow keys, before the Text input.
    await tabTo(page, bar(page, id).locator('tanrei-select'));
    await page.keyboard.press('End');
    await expect(overflow).toBeFocused();
    // Right-to-left: the key toward the end of the number's own run, at its end, moves to the next item.
    await page.locator(`[data-fixture="${id}"]`).evaluate((el: HTMLElement) => el.setAttribute('dir', 'rtl'));
    await restyle(page.locator(`[data-fixture="${id}"]`), { 'inline-size': '' });
    await expect(overflow).toBeHidden();
    const number = bar(page, id).locator('tanrei-number-input');
    await tabTo(page, bar(page, id).locator('tanrei-select'));
    await page.keyboard.press('ArrowLeft');
    await expect(number).toBeFocused();
    const rtl = await number.locator('input').evaluate((el: HTMLInputElement) => getComputedStyle(el).direction === 'rtl');
    await caret(number.locator('input'), 'end');
    await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight');
    // Toward its end in an RTL run is Left, which is the toolbar's next; in an LTR run it is Right, the toolbar's previous.
    await expect(rtl ? member(page, id, 0) : bar(page, id).locator('tanrei-select')).toBeFocused();
  });

  test('TBR-29, TBR-12: a field in a vertical toolbar, a Text input or a Slider that is not the last item, and one in a group, are laid out and reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { id: 'vertical-select', props: { label: 'Vertical', orientation: 'vertical' }, content: '<tanrei-button variant="text" label="Pen"><span slot="icon">edit</span></tanrei-button><tanrei-select label="Size"><tanrei-option label="S" value="s"></tanrei-option></tanrei-select>' },
        { id: 'text-first', props: { label: 'Text first' }, content: '<tanrei-text-input label="Find"></tanrei-text-input><tanrei-button variant="text" label="Pen"><span slot="icon">edit</span></tanrei-button>' },
        { id: 'slider-in-group', props: { label: 'Slider in a group' }, content: '<tanrei-toolbar-group><tanrei-button variant="text" label="Pen"><span slot="icon">edit</span></tanrei-button><tanrei-slider label="Size"></tanrei-slider></tanrei-toolbar-group>' },
      ],
    });
    await expect.poll(() => seen.filter((w) => w.includes('TBR-12')).length).toBe(3);
    const all = seen.join('\n');
    expect(all).toMatch(/it holds <tanrei-select>, which is none of its item kinds here; it is laid out, but a vertical toolbar takes no field.*\(TBR-12\)/);
    expect(all).toMatch(/it holds <tanrei-text-input>, which is none of its item kinds here; it is laid out, but a Text input or a Slider is its last item only.*\(TBR-12\)/);
    expect(all).toMatch(/a group holds <tanrei-slider>, which is none of its item kinds here; it is laid out, but a Text input or a Slider is its last item only.*\(TBR-12\)/);
    await expect(bar(page, 'vertical-select').locator('tanrei-select')).toBeVisible();
    // None of them is a stop of the arrow keys, nor given a tabindex.
    for (const [id, tag] of [['vertical-select', 'tanrei-select'], ['text-first', 'tanrei-text-input'], ['slider-in-group', 'tanrei-slider']] as const) {
      expect(await bar(page, id).locator(tag).getAttribute('tabindex'), id).toBeNull();
    }
  });

  test('TBR-30: while the items scroll, the items that end the line and whose overflow is never stay at the end edge, outside what scrolls; the items before them scroll and are clipped where the kept ones begin; a focused item is brought into view in what scrolls', async ({ page }) => {
    const id = 'inline-scroll-pinned';
    await mountFixtures(page, spec, only(id));
    const send = member(page, id, 5);
    const track = bar(page, id).locator('.track');
    const surface = container(page, id);
    const pad = await resolveToken(page, T('container-padding-inline-inline'));
    await expect.poll(() => track.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
    expect(await css(surface, 'overflow-x')).toBe('visible');
    expect(await css(track, 'overflow-x')).toBe('auto');
    const port = await bounds(surface);
    const at = await bounds(send);
    expect(at.x + at.width).toBeCloseTo(port.x + port.width - pad, 0);
    // The track ends before Send: what it scrolls is clipped there and never drawn under or over Send.
    const lane = await bounds(track);
    expect(lane.x + lane.width).toBeLessThanOrEqual(at.x + 0.5);
    for (const end of [100000, 0]) {
      await track.evaluate((el, left) => el.scrollTo({ left, behavior: 'instant' }), end);
      expect(await bounds(send), `scrolled to ${end}`).toEqual(at);
    }
    // Focus: Send is never scrolled; an item in the track is brought fully into it.
    await tabTo(page, member(page, id, 0));
    await page.keyboard.press('End');
    await expect(send).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(member(page, id, 4)).toBeFocused();
    const shown = await bounds(member(page, id, 4).locator('button'));
    expect(shown.x + shown.width).toBeLessThanOrEqual(lane.x + lane.width + 0.5);
    expect(shown.x).toBeGreaterThanOrEqual(lane.x - 0.5);
    await page.keyboard.press('Home');
    const first = await bounds(member(page, id, 0).locator('button'));
    expect(first.x).toBeGreaterThanOrEqual(lane.x - 0.5);
    // Right-to-left: Send at the left edge.
    await page.locator(`[data-fixture="${id}"]`).evaluate((el) => el.setAttribute('dir', 'rtl'));
    await expect.poll(async () => (await bounds(send)).x).toBeCloseTo((await bounds(surface)).x + pad, 0);
  });

  test('TBR-30: what scrolls fades out toward an edge the items lie beyond, so that no cut piece of an item stands against Send; the first and the last item are whole once scrolled to; a focused item is scrolled clear of the fade; mirrored right-to-left', async ({ page }) => {
    const id = 'inline-scroll-pinned';
    await mountFixtures(page, spec, only(id));
    const track = bar(page, id).locator('.track');
    const send = member(page, id, 5);
    await expect.poll(() => track.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
    const depth = await resolveToken(page, '--tanrei-sys-scroll-edge-extent');
    expect(depth).toBeGreaterThan(2);
    const frame = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const scrollTo = async (left: number) => {
      await track.evaluate((el, l) => el.scrollTo({ left: l, behavior: 'instant' }), left);
      await frame();
    };
    // The most a pixel of a band 2 CSS px wide differs from the surface behind the toolbar, in any channel.
    const inkIn = async (x: number, surface: number[]) => {
      const lane = await bounds(track);
      const pixels = decodePng(await page.screenshot({ clip: { x, y: lane.y, width: 2, height: lane.height } }));
      let most = 0;
      for (let i = 0; i < pixels.data.length; i += 4) most = Math.max(most, ...[0, 1, 2].map((c) => Math.abs(pixels.data[i + c] - surface[c])));
      return most;
    };
    // At most what the fade lets through 2 px from its edge — it is as deep as the token, or as the items still lie
    // beyond that edge where that is less — and the faintest difference an engine composites apart.
    const allowed = (beyond: number) => (255 * 2) / Math.min(depth, beyond) + INK;
    // Whether item n is drawn as it is without the fade.
    const whole = async (n: number) => {
      const box = await bounds(member(page, id, n));
      const shown = await page.screenshot({ clip: box });
      await track.evaluate((el) => el.style.setProperty('mask-image', 'none'));
      await frame();
      const bare = await page.screenshot({ clip: box });
      await track.evaluate((el) => el.style.removeProperty('mask-image'));
      await frame();
      return shown.equals(bare);
    };
    for (const dir of ['ltr', 'rtl'] as const) {
      // Right-to-left is set while the items are scrolled to the end left-to-right (the loop below ends there).
      await page.locator(`[data-fixture="${id}"]`).evaluate((el, d) => el.setAttribute('dir', d), dir);
      await frame();
      const rtl = dir === 'rtl';
      // The change of direction moves the scroll position, to an end in every engine, and nothing scrolls it after: the
      // fade is measured again for where the items now stand, so the item at that end is whole (Firefox fires no scroll
      // event for that move).
      const since = await track.evaluate((el) => ({ at: Math.abs(el.scrollLeft), max: el.scrollWidth - el.clientWidth }));
      expect([0, since.max], `${dir}: where the change of direction leaves the items`).toContain(since.at);
      expect(await whole(since.at === 0 ? 0 : 4), `${dir}: the item at the end the items stand at, once the direction changed`).toBe(true);
      const lane = await bounds(track);
      const at = await bounds(send);
      // The space between the track and Send is the surface behind the toolbar.
      const gapX = rtl ? at.x + at.width : lane.x + lane.width;
      const surfacePixels = decodePng(await page.screenshot({ clip: { x: gapX, y: lane.y, width: 1, height: lane.height } }));
      const surface = [...surfacePixels.data.slice(0, 3)];
      const max = await track.evaluate((el) => el.scrollWidth - el.clientWidth);
      const endBand = rtl ? lane.x : lane.x + lane.width - 2;
      const startBand = rtl ? lane.x + lane.width - 2 : lane.x;
      for (let s = 0; s <= max; s++) {
        await scrollTo(rtl ? -s : s);
        expect(await inkIn(endBand, surface), `${dir}, scrolled ${s}: the band before Send`).toBeLessThanOrEqual(allowed(max - s));
        expect(await inkIn(startBand, surface), `${dir}, scrolled ${s}: the band at the start`).toBeLessThanOrEqual(allowed(s));
      }
      // Scrolled to either end, the item there is whole: drawn as it is without the fade.
      for (const [left, n] of [[0, 0], [rtl ? -max : max, 4]] as const) {
        await scrollTo(left);
        expect(await whole(n), `${dir}: item ${n} scrolled to`).toBe(true);
      }
    }
    // Focus: an item that stands in the fade is scrolled clear of it, or to the end, where there is none.
    await page.locator(`[data-fixture="${id}"]`).evaluate((el) => el.setAttribute('dir', 'ltr'));
    await scrollTo(0);
    await tabTo(page, member(page, id, 0));
    for (let n = 1; n <= 3; n++) await page.keyboard.press('ArrowRight');
    await expect(member(page, id, 3)).toBeFocused();
    await frame();
    const lane = await bounds(track);
    const shown = await bounds(member(page, id, 3).locator('button'));
    const trail = await track.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft);
    expect(shown.x + shown.width).toBeLessThanOrEqual(lane.x + lane.width - Math.min(depth, trail) + 0.5);
  });

  test('TBR-30: an item whose overflow is never that stands before one that may scroll scrolls with the others;taking never off the last item, or a menu overflow, keeps nothing at the end', async ({ page }) => {
    const id = 'inline-scroll-pinned';
    await mountFixtures(page, spec, only(id));
    const track = bar(page, id).locator('.track');
    await member(page, id, 0).evaluate((el) => el.setAttribute('toolbar-overflow', 'never'));
    await expect.poll(() => member(page, id, 0).evaluate((el) => !!el.assignedSlot?.closest('.track'))).toBe(true);
    await member(page, id, 5).evaluate((el) => el.removeAttribute('toolbar-overflow'));
    await expect(track).toHaveCount(0);
    // The container scrolls them all again (TBR-8).
    await expect.poll(() => css(container(page, id), 'overflow-x')).toBe('auto');
    await member(page, id, 5).evaluate((el) => el.setAttribute('toolbar-overflow', 'never'));
    await expect(track).toHaveCount(1);
    await bar(page, id).evaluate((el) => el.setAttribute('overflow', 'menu'));
    await expect(track).toHaveCount(0);
    await expect(bar(page, id).locator('.overflow')).toBeVisible();
    await expect(member(page, id, 5)).toBeVisible();
  });
});

test.describe('accessibility', () => {
  test('no axe violations in light and dark', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      await mountFixtures(page, spec, { theme, icons: true });
      const results = await new AxeBuilder({ page }).include('.stage').analyze();
      expect(await coveredText(page, results), `${theme}: no text left unchecked as covered`).toEqual([]);
      expect(results.violations, `${theme}: ${results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')}`).toEqual([]);
    }
  });

  test('forced colors: the docked edge and the floating surface are drawn in CanvasText', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'forced-colors emulation');
    await page.emulateMedia({ forcedColors: 'active' });
    await mountFixtures(page, spec, { icons: true });
    expect(await px(container(page, 'docked'), 'border-top-width')).toBe(await resolveToken(page, T('outline-width')));
    expect(await px(container(page, 'floating'), 'border-left-width')).toBe(await resolveToken(page, T('outline-width')));
  });
});

test.describe('fixtures', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
  });

  for (const f of spec.fixtures) {
    test(`snapshot: ${f.id}`, async ({ page }) => {
      await expectBaseline(page.locator(`[data-fixture="${f.id}"]`), [spec.name, `${f.id}.png`]);
    });
  }
});
