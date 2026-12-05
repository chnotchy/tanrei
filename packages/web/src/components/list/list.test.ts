// <tanrei-list> and <tanrei-list-item>, driven by specs/list.spec.json: every behaviour id is cited by a test title,
// every fixture has a baseline, and every state, condition and choice of kind is read back from the tokens — never from
// a number written here.
// LST-52: the product's ARIA on the host is tested with every other host's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type Fixture, acmeSystemCss, iconFaceArrives, loadSpec, mountFixtures, resolveColor, resolveToken, rootTokens, setWords, tabTo, withoutIconFont, warnings } from '../../../test/harness.js';
import { heldTaskFrame, motionCount, motionEnded } from '../../../test/motions.js';
import { type Frame, type Frames, type Probe, expectAnchored, expectAnimated, expectFirstFrameAtRest, expectNoFlicker, sampleFrames } from '../../../test/frames.js';
import { bezierOf, resolveEasing } from '../../../test/appear.js';
import { holdClock, releaseClock } from '../../../test/page-clock.js';
import { LANGUAGES, LANGUAGE_FOUND, LANGUAGE_LABELS, TYPEAHEAD_FOUND, TYPEAHEAD_LABELS, typeaheadAsFiltered, typeaheadByLanguage } from '../../../test/typeahead.js';
import { MIRRORED, anchorOf, expectDisabledLink, expectLinkActivation, expectNewContext, expectRefusals, expectTargetLabel, markOf } from '../../../test/links.js';
import { expectBaseline } from '../../../test/baseline.js';
import { countListeners, listenersCounted } from '../../../test/window-listeners.js';
import { CONTROL_HEIGHTS, atControlHeight } from '../../../test/control-height.js';

const spec = loadSpec('list');
type P = Page;
type Props = Record<string, unknown>;
const list = (page: P, id: string) => page.locator(`[data-fixture="${id}"] tanrei-list`);
/** The items of the list — not one the product took away that is still drawn leaving (LST-41). */
const ITEMS = 'tanrei-list-item:not([data-leaving])';
const item = (page: P, id: string, n: number) => list(page, id).locator(ITEMS).nth(n);
const row = (page: P, id: string, n: number) => item(page, id, n).locator('.row').first();
const handle = (page: P, id: string, n: number) => item(page, id, n).locator('.handle');
const css = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? undefined).getPropertyValue(p as string), [property, pseudo ?? null] as const);
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const T = (name: string) => `--tanrei-comp-list-${name}`;
const bounds = async (locator: Locator) => (await locator.boundingBox())!;
const override = (page: P, vars: Record<string, string>) => rootTokens(page, vars);
/** A fixture of this test's own: the list's props and one list item per entry — its content and its props. */
const fixture = (id: string, props: Fixture['props'], items: [string, Props?][], direction?: 'rtl'): Fixture => ({
  id,
  props,
  items: items.map(([content, p]) => ({ kind: 'list-item', props: (p ?? {}) as Fixture['props'], content })),
  ...(direction ? { direction } : {}),
});
const byId = (id: string) => spec.fixtures.find((f) => f.id === id)!;
/** Counts click events on each item and change events on each list. */
const listen = (page: P) =>
  page.evaluate(() => {
    const log = ((window as any).events = { clicks: [] as string[], changes: [] as unknown[] });
    for (const element of document.querySelectorAll('tanrei-list-item')) {
      element.addEventListener('click', () => log.clicks.push(`${element.closest('[data-fixture]')!.getAttribute('data-fixture')}:${(element as any).name}`));
    }
    for (const element of document.querySelectorAll('tanrei-list')) element.addEventListener('change', (e) => log.changes.push((e as CustomEvent).detail));
  });
const events = (page: P) => page.evaluate(() => (window as any).events as { clicks: string[]; changes: unknown[] });
/** Everything a state paints on an item, as drawn. */
const drawn = (page: P, id: string, n: number) =>
  item(page, id, n).evaluate((el) => {
    const root = el.shadowRoot!;
    const r = getComputedStyle(root.querySelector('.row')!);
    return { bg: r.backgroundColor, content: getComputedStyle(root.querySelector('.content')!).color, opacity: r.opacity };
  });
const expected = async (page: P, condition: 'unselected' | 'selected', state = '') => {
  const name = (part: string) => T(`${condition}-${state ? `${state}-` : ''}${part}`);
  return { bg: await resolveColor(page, name('container-color')), content: await resolveColor(page, name('content-color')), opacity: state ? await token(page, T(`${state}-opacity`)) : '1' };
};
/** The name of the item that has focus, through shadow roots, and whether focus is on its handle. */
const focused = (page: P) =>
  page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    let node: Node | null = active;
    let onHandle = false;
    while (node && !(node instanceof Element && node.localName === 'tanrei-list-item')) {
      if (node instanceof Element && node.classList.contains('handle')) onHandle = true;
      node = node.parentNode ?? (node as ShadowRoot).host ?? null;
    }
    return node ? `${(node as any).name}${onHandle ? ':handle' : ''}` : null;
  });

test.describe('layout', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
  });

  test('LST-1: a column from the top, each item as wide as the list, touching; a line from the start edge, each as wide as its content and as tall as the tallest; no fill, edge or padding of its own', async ({ page }) => {
    const column = await bounds(list(page, 'column'));
    for (let n = 0; n < 3; n++) {
      const b = await bounds(item(page, 'column', n));
      expect(b.x).toBe(column.x);
      expect(b.width).toBe(column.width);
      if (n) expect(b.y).toBeCloseTo((await bounds(item(page, 'column', n - 1))).y + (await bounds(item(page, 'column', n - 1))).height, 1);
    }
    expect((await bounds(item(page, 'column', 0))).y).toBe(column.y);
    expect(await css(list(page, 'column'), 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(list(page, 'column'), 'padding-top')).toBe('0px');
    // A line: from the start edge, each as wide as its content, all as tall as the tallest, gap.small apart.
    await item(page, 'line', 1).evaluate((el) => (el.querySelector('.fixture-tile') as HTMLElement).style.setProperty('padding-block', '24px'));
    const line = await bounds(list(page, 'line'));
    const small = await resolveToken(page, T('gap-small'));
    const tallest = (await bounds(item(page, 'line', 1))).height;
    let x = line.x;
    for (let n = 0; n < 4; n++) {
      const b = await bounds(item(page, 'line', n));
      expect(b.x).toBeCloseTo(x, 1);
      expect(b.height).toBe(tallest);
      expect(b.width).toBeLessThan(line.width / 2);
      x = b.x + b.width + small;
    }
    // A line wider than the list goes past its end: no item is narrowed.
    await list(page, 'line').evaluate((el) => (el.style.inlineSize = '120px'));
    const narrow = await bounds(item(page, 'line', 3));
    expect(narrow.x + narrow.width).toBeGreaterThan((await bounds(list(page, 'line'))).x + 120);
  });

  test('LST-2: wrap — lines from the start edge that wrap below, the gap between items and between lines, the items of a line aligned at their tops, each never wider than the list; a vertical list wraps into columns where its height ends', async ({ page }) => {
    const box = await bounds(list(page, 'wrap'));
    const medium = await resolveToken(page, T('gap-medium'));
    const b = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((n) => bounds(item(page, 'wrap', n))));
    const lines = [...new Set(b.map((each) => Math.round(each.y)))];
    expect(lines.length).toBeGreaterThan(1);
    expect(b[0].x).toBe(box.x);
    expect(b[1].x).toBeCloseTo(b[0].x + b[0].width + medium, 1);
    const second = b.findIndex((each) => Math.round(each.y) === lines[1]);
    expect(b[second].x, 'a new line begins at the start edge').toBe(box.x);
    expect(b[second].y).toBeCloseTo(b[0].y + b[0].height + medium, 1);
    for (const each of b) expect(each.x + each.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    // Aligned at their tops: a taller item does not move its neighbours down.
    await item(page, 'wrap', 1).evaluate((el) => (el.querySelector('.fixture-tile') as HTMLElement).style.setProperty('padding-block', '30px'));
    expect((await bounds(item(page, 'wrap', 0))).y).toBe(b[0].y);
    expect((await bounds(item(page, 'wrap', 0))).height).toBe(b[0].height);
    // LST-5 right-to-left: every line begins at the right.
    const rtl = await bounds(list(page, 'wrap-rtl'));
    const first = await bounds(item(page, 'wrap-rtl', 0));
    expect(first.x + first.width).toBeCloseTo(rtl.x + rtl.width, 1);
    expect((await bounds(item(page, 'wrap-rtl', 1))).x).toBeLessThan(first.x);
    // A vertical list wraps into a further column where the height the product gives it ends.
    await mountFixtures(page, spec, { fixtures: [fixture('columns', { wrap: true, gap: 'small' }, [['A'], ['B'], ['C'], ['D']])] });
    await list(page, 'columns').evaluate((el) => (el.style.blockSize = '100px'));
    const a = await bounds(item(page, 'columns', 0));
    const d = await bounds(item(page, 'columns', 3));
    expect(d.x).toBeGreaterThan(a.x);
  });

  test('LST-3: dividers — a hairline between neighbours, in the middle of the gap, across the list, none before the first; hidden; full opacity beside a disabled item; none while wrapping, reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [byId('dividers'), byId('line-dividers'), fixture('disabled-dividers', { dividers: true, gap: 'medium' }, [['One', { interactive: true }], ['Two', { interactive: true, disabled: true }]]), fixture('wrap-dividers', { orientation: 'horizontal', wrap: true, dividers: true }, [['A'], ['B']])],
    });
    const thickness = await resolveToken(page, T('divider-thickness'));
    const color = await resolveColor(page, T('divider-color'));
    expect(await item(page, 'dividers', 0).locator('.divider').count()).toBe(0);
    for (const n of [1, 2]) {
      const d = item(page, 'dividers', n).locator('.divider');
      await expect(d).toHaveAttribute('aria-hidden', 'true');
      const box = await bounds(d);
      const own = await bounds(item(page, 'dividers', n));
      expect(box.height).toBeCloseTo(thickness, 1);
      expect(box.width).toBe(own.width);
      expect(box.y + box.height / 2).toBeCloseTo(own.y, 1);
      expect(await css(d, 'background-color')).toBe(color);
    }
    // A line: vertical lines in the middle of the gap.
    const medium = await resolveToken(page, T('gap-medium'));
    const v = await bounds(item(page, 'line-dividers', 1).locator('.divider'));
    const one = await bounds(item(page, 'line-dividers', 0));
    expect(v.width).toBeCloseTo(thickness, 1);
    expect(v.x + v.width / 2).toBeCloseTo(one.x + one.width + medium / 2, 1);
    // Beside (and on) a disabled item, the divider keeps its full opacity.
    const disabled = item(page, 'disabled-dividers', 1);
    expect(await disabled.locator('.divider').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    expect(await css(disabled.locator('.divider'), 'background-color')).toBe(color);
    // Wrapping: no dividers, and a debug build says so.
    expect(await item(page, 'wrap-dividers', 1).locator('.divider').count()).toBe(0);
    await expect.poll(() => seen.filter((w) => w.includes('(LST-3)')).length).toBeGreaterThan(0);
  });

  test('LST-4: the direction comes from where the list is used; a change is drawn at once, keeping the selection and focus', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [byId('line-single-selected')] });
    const first = async () => (await bounds(item(page, 'line-single-selected', 0))).x;
    const ltr = await first();
    await tabTo(page, item(page, 'line-single-selected', 1));
    await page.locator('[data-fixture="line-single-selected"]').evaluate((el) => el.setAttribute('dir', 'rtl'));
    expect(await first()).toBeGreaterThan(ltr);
    await expect(list(page, 'line-single-selected')).toHaveJSProperty('value', 'm');
    expect(await focused(page)).toBe('Medium');
    expect(await item(page, 'line-single-selected', 0).evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  test('LST-5: right-to-left — the handle and the mark stand at the right and left ends; the arrows that point to the end and the start follow', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [byId('reorderable-rtl'), fixture('options-rtl', { selection: 'single', label: 'Theme', value: 'a', orientation: 'horizontal' }, [['A', { value: 'a' }], ['B', { value: 'b' }]], 'rtl')] });
    const h = await bounds(handle(page, 'reorderable-rtl', 0));
    const content = await bounds(item(page, 'reorderable-rtl', 0).locator('.content').first());
    expect(h.x).toBeGreaterThan(content.x + content.width - 1);
    const mark = await bounds(item(page, 'options-rtl', 0).locator('.mark'));
    const text = await bounds(item(page, 'options-rtl', 0).locator('.content').first());
    expect(mark.x + mark.width).toBeLessThanOrEqual(text.x + 0.5);
    // In a right-to-left line the arrow that points to the end is Left.
    await tabTo(page, item(page, 'options-rtl', 0));
    await page.keyboard.press('ArrowLeft');
    expect(await focused(page)).toBe('B');
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('A');
  });

  test('LST-6: an orientation, a gap, a selection or a target the list does not define is drawn as the default, and reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { fixtures: [fixture('odd', { orientation: 'diagonal', gap: 'huge', selection: 'some' } as Fixture['props'], [['A'], ['B']])] });
    expect((await bounds(item(page, 'odd', 1))).y).toBeGreaterThan((await bounds(item(page, 'odd', 0))).y);
    expect((await bounds(item(page, 'odd', 1))).y).toBeCloseTo((await bounds(item(page, 'odd', 0))).y + (await bounds(item(page, 'odd', 0))).height, 1);
    await expect(list(page, 'odd')).toHaveAttribute('role', 'list');
    await expect.poll(() => seen.filter((w) => w.includes('(LST-6)')).length).toBe(3);
  });
});

test.describe('items', () => {
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    await acmeSystemCss();
  });
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
  });

  test('LST-7: a static item draws nothing and adds no space — it is as large as its content — takes no focus, emits no click, answers no state, ignores disabled, and leaves a control in its content alone', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [fixture('static', {}, [['<span class="box" style="display:block;block-size:30px">Box</span>', { disabled: true }], ['Text <button>Edit</button>']])] });
    const own = await bounds(item(page, 'static', 0));
    expect(own.height).toBe(30);
    expect(await css(row(page, 'static', 0), 'padding-left')).toBe('0px');
    expect(await css(row(page, 'static', 0), 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await row(page, 'static', 0).getAttribute('tabindex')).toBeNull();
    await expect(item(page, 'static', 0)).not.toHaveAttribute('aria-disabled');
    await listen(page);
    await row(page, 'static', 0).hover();
    await page.mouse.down();
    expect(await row(page, 'static', 0).getAttribute('data-pressed')).toBeNull();
    await page.mouse.up();
    expect(await css(row(page, 'static', 0), 'background-color')).toBe('rgba(0, 0, 0, 0)');
    // The product's control keeps its role and its own focus stop.
    await expect(list(page, 'static').getByRole('button', { name: 'Edit' })).toHaveCount(1);
    await list(page, 'static').getByRole('button', { name: 'Edit' }).focus();
    await expect(list(page, 'static').getByRole('button', { name: 'Edit' })).toBeFocused();
  });

  test('LST-8: an action, a link or an option is one padded box at least container.height tall, the mark container.gap after its content, handing it the content color and text style; the whole box is the hit area', async ({ page }) => {
    const box = await bounds(row(page, 'single-selected', 0));
    expect(box.height).toBeGreaterThanOrEqual(await resolveToken(page, T('container-height-medium')));
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'padding-left'))).toBe(await resolveToken(page, T('container-padding-inline-start')));
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'padding-right'))).toBe(await resolveToken(page, T('container-padding-inline-end')));
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'padding-top'))).toBe(await resolveToken(page, T('container-padding-block-medium')));
    const content = await bounds(item(page, 'single-selected', 0).locator('.content').first());
    const mark = await bounds(item(page, 'single-selected', 0).locator('.mark'));
    expect(mark.x - (content.x + content.width)).toBeCloseTo(await resolveToken(page, T('container-gap')), 1);
    expect(await css(item(page, 'interactive', 0).locator('.content').first(), 'color')).toBe(await resolveColor(page, T('unselected-content-color')));
    const font = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.font = 'var(--tanrei-comp-list-content-typescale-font-weight) var(--tanrei-comp-list-content-typescale-font-size)/var(--tanrei-comp-list-content-typescale-line-height) var(--tanrei-comp-list-content-typescale-font-family)';
      document.body.append(probe);
      const size = getComputedStyle(probe).fontSize;
      probe.remove();
      return size;
    });
    expect(await css(item(page, 'interactive', 0).locator('.content').first(), 'font-size')).toBe(font);
    // It grows with its content.
    await item(page, 'interactive', 0).evaluate((el) => (el.innerHTML = '<span style="display:block;block-size:90px">Tall</span>'));
    expect((await bounds(row(page, 'interactive', 0))).height).toBeGreaterThanOrEqual(90);
    // Anywhere on the box presses it.
    await listen(page);
    await row(page, 'interactive', 1).scrollIntoViewIfNeeded();
    const b = await bounds(row(page, 'interactive', 1));
    await page.mouse.click(b.x + b.width - 2, b.y + 2);
    expect((await events(page)).clicks).toEqual(['interactive:Bluetooth']);
  });

  test('LST-9: each state renders the box from that state’s tokens of its condition; pointer focus is not the focused state', async ({ page }) => {
    await expect.poll(() => drawn(page, 'interactive', 0)).toEqual(await expected(page, 'unselected'));
    await row(page, 'interactive', 0).hover();
    await expect.poll(() => drawn(page, 'interactive', 0)).toEqual(await expected(page, 'unselected', 'hovered'));
    await page.mouse.move(0, 0);
    await tabTo(page, item(page, 'single-selected', 0));
    await expect.poll(() => drawn(page, 'single-selected', 0)).toEqual(await expected(page, 'selected', 'focused'));
    await row(page, 'interactive', 1).click();
    await page.mouse.move(0, 0);
    await expect.poll(() => drawn(page, 'interactive', 1)).toEqual(await expected(page, 'unselected'));
  });

  test('LST-9: under acme, where the three states differ, pressed beats focused beats hovered', async ({ page }) => {
    await mountFixtures(page, spec, { system: 'acme', systemCss: await acmeSystemCss(), fixtures: [byId('interactive')] });
    await tabTo(page, row(page, 'interactive', 0));
    await row(page, 'interactive', 0).hover();
    await expect.poll(() => drawn(page, 'interactive', 0)).toEqual(await expected(page, 'unselected', 'focused'));
    await page.mouse.down();
    await expect.poll(() => drawn(page, 'interactive', 0)).toMatchObject({ content: (await expected(page, 'unselected', 'pressed')).content });
    await page.mouse.up();
  });

  test('LST-10: keyboard focus shows the ring inside the box, on an action and an option; pointer focus does not', async ({ page }) => {
    await tabTo(page, row(page, 'interactive', 0));
    await expect(row(page, 'interactive', 0)).toHaveCSS('outline-style', 'solid');
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'outline-offset'))).toBeLessThan(0);
    await tabTo(page, item(page, 'single-selected', 0));
    await expect(row(page, 'single-selected', 0)).toHaveCSS('outline-style', 'solid');
    await row(page, 'interactive', 1).click();
    await expect(row(page, 'interactive', 1)).not.toHaveCSS('outline-style', 'solid');
  });

  test('LST-11: an action, a link or an option is at least sys.target.pointer tall and wide; a coarse pointer makes it sys.target.touch', async ({ page, browserName }) => {
    await override(page, { [T('container-height-medium')]: '10px', [T('container-padding-block-medium')]: '0px', [T('container-padding-inline-start')]: '0px', [T('container-padding-inline-end')]: '0px' });
    const pointer = await resolveToken(page, '--tanrei-sys-target-pointer');
    const b = await bounds(row(page, 'line-single-selected', 0));
    expect(b.height).toBeGreaterThanOrEqual(pointer);
    expect(b.width).toBeGreaterThanOrEqual(pointer);
    test.skip(browserName !== 'chromium', 'a coarse pointer is emulated in Chromium');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await page.reload();
    await mountFixtures(page, spec, { fixtures: [byId('interactive')] });
    await override(page, { [T('container-height-medium')]: '10px', [T('container-padding-block-medium')]: '0px' });
    if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) expect((await bounds(row(page, 'interactive', 0))).height).toBeGreaterThanOrEqual(await resolveToken(page, '--tanrei-sys-target-touch'));
  });

  test('LST-15: a disabled action or option emits no click or change, exposes disabled, renders from the disabled tokens with the opacity on the whole item, and is reached by the arrow keys only', async ({ page }) => {
    await listen(page);
    await row(page, 'interactive', 2).click({ force: true });
    await row(page, 'selected-disabled', 1).click({ force: true });
    expect(await events(page)).toEqual({ clicks: [], changes: [] });
    await expect(row(page, 'interactive', 2)).toHaveAttribute('aria-disabled', 'true');
    await expect(item(page, 'selected-disabled', 1)).toHaveAttribute('aria-disabled', 'true');
    await expect.poll(() => drawn(page, 'interactive', 2)).toEqual(await expected(page, 'unselected', 'disabled'));
    await expect.poll(() => drawn(page, 'selected-disabled', 0)).toEqual(await expected(page, 'selected', 'disabled'));
    await tabTo(page, row(page, 'interactive', 0));
    await page.keyboard.press('End');
    expect(await focused(page)).toBe('Airplane mode');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect((await events(page)).clicks).toEqual([]);
  });

  test('LST-16: an action’s or an option’s colors change over the state motion, and at once where motion is reduced', async ({ page }) => {
    const duration = await resolveToken(page, T('motion-state-duration'), 'duration');
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'transition-duration')) * 1000).toBe(duration);
    expect(await css(row(page, 'interactive', 0), 'transition-property')).toContain('background-color');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await css(row(page, 'interactive', 0), 'transition-duration')).toBe('0s');
  });
});

test.describe('the control height', () => {
  test('LST-53: at control height 32, 36 and 40, the minimum no higher, an interactive item and an option of plain text in a medium list are that tall under a fine pointer, their content whole inside them', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [byId('interactive'), byId('single-selected')] });
    for (const height of CONTROL_HEIGHTS) {
      await atControlHeight(page, height);
      for (const id of ['interactive', 'single-selected']) {
        await expect.poll(async () => (await bounds(row(page, id, 0))).height, `${id} at ${height}`).toBeCloseTo(height, 1);
        const [box, content] = [await bounds(row(page, id, 0)), await bounds(item(page, id, 0).locator('.content').first())];
        expect(content.y, `${id} at ${height}: its content inside the item`).toBeGreaterThanOrEqual(box.y - 0.5);
        expect(content.y + content.height, `${id} at ${height}`).toBeLessThanOrEqual(box.y + box.height + 0.5);
      }
    }
  });

  test('LST-53, LST-51: the fixtures drawn at a control height of 32 — every option of a medium list 32 tall, every option of a small list at least 32 (the small step, 24, held at the minimum target) and a two-line row 52, each item’s content whole inside it', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [byId('single-selected-control-height-32'), byId('size-small-control-height-32')] });
    // The spec's verify: at a control height of 32 a one-line option is 32 tall at either size, and the small list's
    // option that holds a two-line row is that row's height: the one-line row and its second line.
    const heights = { 'single-selected-control-height-32': [32, 32, 32], 'size-small-control-height-32': [32, 52, 32] } as const;
    for (const [id, expected] of Object.entries(heights)) {
      for (const [n, height] of expected.entries()) {
        const box = await bounds(row(page, id, n));
        expect(box.height, `${id} item ${n}`).toBeCloseTo(height, 1);
        const content = await bounds(item(page, id, n).locator('.content').first());
        expect(content.y, `${id} item ${n}: its content inside the item`).toBeGreaterThanOrEqual(box.y - 0.5);
        expect(content.y + content.height, `${id} item ${n}`).toBeLessThanOrEqual(box.y + box.height + 0.5);
      }
    }
  });
});

test.describe('press, feedback, corners and focus style', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [byId('interactive'), byId('single-selected')] });
  });
  const pressed = (page: P, id: string, n: number) => row(page, id, n).getAttribute('data-pressed');
  const ripples = (page: P, id: string, n: number) => row(page, id, n).locator('.ripple');

  test('LST-12: a press is shown at once and for at least press-hold, even when it ends sooner; a pointer press lasts while the pointer is down', async ({ page }) => {
    const hold = 600;
    await override(page, { '--tanrei-sys-motion-duration-press-hold': `${hold}ms` });
    const target = row(page, 'interactive', 0);
    await target.focus();
    await target.evaluate((el) => {
      const log: { on?: number; off?: number; down?: number } = ((window as any).press = {});
      new MutationObserver(() => {
        if (el.hasAttribute('data-pressed')) log.on ??= performance.now();
        else if (log.on !== undefined) log.off ??= performance.now();
      }).observe(el, { attributes: true, attributeFilter: ['data-pressed'] });
      window.addEventListener('keydown', () => (log.down ??= performance.now()), true);
    });
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as any).press.off), { timeout: 3000 }).toBeDefined();
    const log = await page.evaluate(() => (window as any).press as { on: number; off: number; down: number });
    expect(log.off - log.down).toBeGreaterThanOrEqual(hold - 1);
    await row(page, 'interactive', 1).hover();
    await page.mouse.down();
    await page.waitForTimeout(hold * 2);
    expect(await pressed(page, 'interactive', 1)).toBe('overlay');
    await page.mouse.up();
  });

  test('LST-13 overlay, ripple, dim and none: the answer the system names', async ({ page }) => {
    expect(await token(page, '--tanrei-sys-behavior-pressed-feedback')).toBe('overlay');
    await row(page, 'interactive', 0).hover();
    await page.mouse.down();
    expect(await css(row(page, 'interactive', 0), 'background-color')).toBe(await resolveColor(page, T('unselected-pressed-container-color')));
    expect(await ripples(page, 'interactive', 0).count()).toBe(0);
    await page.mouse.up();
    await mountFixtures(page, spec, { system: 'm3-like', fixtures: [byId('interactive')] });
    await row(page, 'interactive', 0).hover();
    await page.mouse.down();
    expect(await pressed(page, 'interactive', 0)).toBe('ripple');
    await expect(ripples(page, 'interactive', 0)).toHaveCount(1);
    expect(await ripples(page, 'interactive', 0).evaluate((el) => Number.parseFloat(getComputedStyle(el).animationDuration) * 1000)).toBe(await resolveToken(page, T('motion-feedback-duration'), 'duration'));
    await page.mouse.up();
    await mountFixtures(page, spec, { system: 'cupertino', fixtures: [byId('interactive')] });
    await row(page, 'interactive', 0).hover();
    await page.mouse.down();
    expect(await pressed(page, 'interactive', 0)).toBe('dim');
    expect(await css(row(page, 'interactive', 0), 'opacity')).toBe(await token(page, T('pressed-opacity')));
    await page.mouse.up();
    await override(page, { '--tanrei-sys-behavior-pressed-feedback': 'none' });
    await row(page, 'interactive', 1).hover();
    await page.mouse.down();
    expect(await pressed(page, 'interactive', 1)).toBe('none');
    await page.mouse.up();
  });

  test('LST-14: corners are container.shape eased by corner smoothing; focus style glow under acme, ring by default', async ({ page }) => {
    expect(Number.parseFloat(await css(row(page, 'interactive', 0), 'border-top-left-radius'))).toBe(await resolveToken(page, T('container-shape')));
    await override(page, { [T('container-shape')]: '12px' });
    await expect.poll(async () => Number.parseFloat(await css(row(page, 'interactive', 0), 'border-top-left-radius'))).toBeGreaterThan(0);
    await tabTo(page, row(page, 'interactive', 0));
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('ring');
    await mountFixtures(page, spec, { system: 'acme', systemCss: await acmeSystemCss(), fixtures: [byId('interactive'), byId('single-selected')] });
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('glow');
    await tabTo(page, row(page, 'interactive', 0));
    expect(await css(row(page, 'interactive', 0), 'box-shadow', '::after')).not.toBe('none');
  });
});

test.describe('semantics and keyboard', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
  });

  test('LST-17: one tab stop — the first selected option, the first enabled item, then the one focused last; the arrows of the arrangement without wrapping, Home, End, typeahead; a wrapping list moves across lines to the nearest item', async ({ page }) => {
    await tabTo(page, item(page, 'single-selected', 0));
    await expect(item(page, 'single-selected', 0)).toHaveAttribute('tabindex', '0');
    await expect(item(page, 'single-selected', 1)).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Dark');
    await page.keyboard.press('End');
    expect(await focused(page)).toBe('Match the system');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Match the system');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowUp');
    expect(await focused(page)).toBe('Light');
    await page.keyboard.press('m');
    expect(await focused(page)).toBe('Match the system');
    await expect(list(page, 'single-selected')).toHaveJSProperty('value', 'light');
    // A horizontal list: Right and Left; Up and Down are not its keys.
    await tabTo(page, item(page, 'line-single-selected', 1));
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('Large');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Large');
    await page.keyboard.press('ArrowLeft');
    expect(await focused(page)).toBe('Medium');
    // A wrapping list of options: across the lines, to the nearest item of the next line.
    const tiles = Array.from({ length: 6 }, (_, n) => [`Tile ${n + 1}`, { value: `t${n + 1}` }] as [string, Props]);
    await mountFixtures(page, spec, { fixtures: [fixture('grid', { selection: 'single', label: 'Tiles', orientation: 'horizontal', wrap: true, gap: 'small' }, tiles)] });
    await list(page, 'grid').evaluate((el) => (el.style.inlineSize = '300px'));
    await tabTo(page, item(page, 'grid', 0));
    const perLine = await list(page, 'grid').evaluate((el) => {
      const items = [...el.querySelectorAll('tanrei-list-item')];
      return items.filter((each) => Math.round(each.getBoundingClientRect().top) === Math.round(items[0].getBoundingClientRect().top)).length;
    });
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe(`Tile ${perLine + 1}`);
    await page.keyboard.press('ArrowUp');
    expect(await focused(page)).toBe('Tile 1');
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('Tile 2');
  });

  test('LST-17: typeahead compares the typed characters with the names as the filters compare — without regard to case, to the width of a character or to the marks on a letter, the kana sound marks kept (か does not find が)', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [fixture('typed', { selection: 'single', label: 'Cities' }, TYPEAHEAD_LABELS.map((label, n) => [label, { value: `c${n}` }] as [string, Props]))] });
    await tabTo(page, item(page, 'typed', 0));
    const value = () => list(page, 'typed').evaluate((el) => (el as unknown as { value: unknown }).value);
    const chosen = await value();
    const seen = await typeaheadAsFiltered(page, () => focused(page));
    expect(seen).toEqual(TYPEAHEAD_FOUND);
    expect(await value(), 'moving focus never selects').toEqual(chosen);
  });

  test('LST-17: typeahead compares the typed characters with the names as the name’s language compares — in Turkish “i” is not the small letter of “I”, “ß” is “ss”, a marked letter is found by its base letter, a full-width one by its half-width form, and a kana sound mark is kept', async ({ page }) => {
    const items = LANGUAGE_LABELS.map((label, n) => [label, { value: `l${n}` }] as [string, Props]);
    await mountFixtures(page, spec, { fixtures: LANGUAGES.map((lang) => fixture(lang, { selection: 'single', label: 'Places', lang }, items)) });
    for (const lang of LANGUAGES) {
      await tabTo(page, item(page, lang, 0));
      expect(await typeaheadByLanguage(page, () => focused(page)), lang).toEqual(LANGUAGE_FOUND[lang]);
    }
  });

  test('LST-18: a list of list items with positions; an action is one button inside its item; a listbox named by label, multi-selectable, with its orientation; options with selected state; a reorderable list named by label', async ({ page }) => {
    await expect(list(page, 'column')).toHaveAttribute('role', 'list');
    await expect(item(page, 'column', 1)).toHaveAttribute('role', 'listitem');
    await expect(item(page, 'column', 1)).toHaveAttribute('aria-posinset', '2');
    await expect(item(page, 'column', 1)).toHaveAttribute('aria-setsize', '3');
    await expect(list(page, 'interactive').getByRole('listitem').nth(0).getByRole('button', { name: 'Wi-Fi' })).toHaveCount(1);
    await expect(list(page, 'single-selected')).toHaveAttribute('role', 'listbox');
    await expect(list(page, 'single-selected')).toHaveAttribute('aria-label', 'Theme');
    await expect(list(page, 'multiple-selected')).toHaveAttribute('aria-multiselectable', 'true');
    await expect(list(page, 'line-single-selected')).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(list(page, 'single-selected')).not.toHaveAttribute('aria-orientation');
    await expect(list(page, 'single-selected').getByRole('option', { name: 'Light', selected: true })).toHaveCount(1);
    await expect(list(page, 'single-selected').getByRole('option', { name: 'Dark', selected: false })).toHaveCount(1);
    await expect(page.locator('[data-fixture="reorderable"]').getByRole('list', { name: 'Typefaces' })).toHaveCount(1);
    await expect(page.locator('[data-fixture="reorderable"]').getByRole('listitem')).toHaveCount(3);
  });

  test('LST-19: named by label, else by the content’s text, which is read as part of the item; the mark and dividers are hidden; a nameless item is reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { fixtures: [fixture('names', { selection: 'single', label: 'Plans', value: 'a' }, [['Basic <small>free</small>', { value: 'a' }], ['Pro', { value: 'b', label: 'Professional' }], ['<span aria-hidden="true">●</span>', { value: 'c' }]])] });
    await expect(list(page, 'names').getByRole('option', { name: 'Basic free' })).toHaveCount(1);
    await expect(list(page, 'names').getByRole('option', { name: 'Professional' })).toHaveCount(1);
    await expect(item(page, 'names', 0).locator('.mark')).toHaveAttribute('aria-hidden', 'true');
    expect(await item(page, 'names', 1).evaluate((el) => (el as any).name)).toBe('Professional');
    await item(page, 'names', 2).evaluate((el) => (el.innerHTML = ''));
    await expect.poll(() => seen.filter((w) => w.includes('(LST-19)')).length).toBeGreaterThan(0);
  });

  test('LST-19, LST-32: an item named by the text of its content is drawn in one update when it is built, and drawn again when that text changes — its handle named by the new text', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [] });
    const counted = await page.evaluate(async () => {
      const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const proto = customElements.get('tanrei-list-item')!.prototype as { updated: (...args: unknown[]) => unknown };
      const updated = proto.updated;
      let updates = 0;
      proto.updated = function (...args: unknown[]) {
        updates++;
        return updated.apply(this, args);
      };
      const list = Object.assign(document.createElement('tanrei-list'), { label: 'Plans', reorderable: true, dragHandleLabel: 'Reorder {label}' });
      list.innerHTML = '<tanrei-list-item>Basic</tanrei-list-item><tanrei-list-item>Pro</tanrei-list-item><tanrei-list-item>Team</tanrei-list-item>';
      document.body.append(list);
      await frames();
      const built = updates;
      updates = 0;
      const first = list.querySelector('tanrei-list-item')!;
      first.textContent = 'Starter';
      await frames();
      const renamed = updates;
      const handle = first.shadowRoot!.querySelector('tanrei-button')!.getAttribute('label');
      proto.updated = updated;
      list.remove();
      return { built, renamed, handle };
    });
    expect(counted).toEqual({ built: 3, renamed: 1, handle: 'Reorder Starter' });
  });

  test('LST-20: an action’s, a link’s or an option’s content holds nothing interactive — a debug build reports one, on every change of it', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { fixtures: [fixture('nested', {}, [['Row <button>Edit</button>', { interactive: true }]])] });
    await expect.poll(() => seen.filter((w) => w.includes('(LST-20)')).length).toBe(1);
  });

  test('LST-23: pointer, Enter and Space activate an interactive item exactly once — Enter on key-down, Space on key-up', async ({ page }) => {
    await listen(page);
    await row(page, 'interactive', 0).click();
    expect((await events(page)).clicks).toEqual(['interactive:Wi-Fi']);
    await row(page, 'interactive', 0).focus();
    await page.keyboard.down('Enter');
    expect((await events(page)).clicks).toHaveLength(2);
    await page.keyboard.up('Enter');
    await page.keyboard.down('Space');
    expect((await events(page)).clicks).toHaveLength(2);
    await page.keyboard.up('Space');
    expect((await events(page)).clicks).toHaveLength(3);
    await item(page, 'interactive', 0).evaluate((el) => (el as HTMLElement).click());
    expect((await events(page)).clicks).toHaveLength(4);
  });

  test('LST-24: single — choosing another option sets value and emits change once, choosing the selected one changes nothing; multiple — adds or removes', async ({ page }) => {
    await listen(page);
    await row(page, 'single-selected', 1).click();
    await row(page, 'single-selected', 1).click();
    await expect(list(page, 'single-selected')).toHaveJSProperty('value', 'dark');
    await row(page, 'multiple-selected', 1).click();
    await row(page, 'multiple-selected', 0).click();
    expect((await events(page)).changes).toEqual([{ value: 'dark' }, { values: ['bug', 'docs', 'feature'] }, { values: ['docs', 'feature'] }]);
  });

  test('LST-25: options are selected by value or values and drawn from the selected condition; names that select nothing, empty and repeated values are still drawn and reported', async ({ page }) => {
    const seen = warnings(page);
    await expect.poll(() => drawn(page, 'single-selected', 0)).toEqual(await expected(page, 'selected'));
    await expect.poll(() => drawn(page, 'single-selected', 1)).toEqual(await expected(page, 'unselected'));
    await mountFixtures(page, spec, { fixtures: [fixture('odd', { selection: 'single', label: 'Odd', value: 'nothing' }, [['A', { value: '' }], ['B', { value: 'b' }], ['C', { value: 'b' }]])] });
    await expect(list(page, 'odd').getByRole('option')).toHaveCount(3);
    await expect.poll(() => seen.filter((w) => w.includes('(LST-25)')).length).toBe(3);
  });

  test('LST-21: a mark box of mark.size is reserved in every option; a selected option draws the icon set’s check, in the mark color, never mirrored; it fades over the state motion', async ({ page }) => {
    const size = await resolveToken(page, T('mark-size'));
    for (const n of [0, 1]) {
      const mark = item(page, 'single-selected', n).locator('.mark');
      const b = await bounds(mark);
      expect([b.width, b.height]).toEqual([size, size]);
      expect((await mark.textContent())?.trim()).toBe('check');
    }
    expect(await css(item(page, 'single-selected', 0).locator('.mark'), 'opacity')).toBe('1');
    expect(await css(item(page, 'single-selected', 1).locator('.mark'), 'opacity')).toBe('0');
    expect(await css(item(page, 'single-selected', 0).locator('.mark'), 'color')).toBe(await resolveColor(page, T('selected-mark-color')));
    expect(await css(item(page, 'single-selected', 0).locator('.mark'), 'transition-property')).toContain('opacity');
    expect(Number.parseFloat(await css(item(page, 'single-selected', 0).locator('.mark'), 'transition-duration')) * 1000).toBe(await resolveToken(page, T('motion-state-duration'), 'duration'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await css(item(page, 'single-selected', 0).locator('.mark'), 'transition-duration')).toBe('0s');
  });

  test('LST-22: while the icon set cannot draw the check, nothing stands in its place, the box keeps its size and the selected state is exposed; then it is shown', async ({ page }) => {
    await withoutIconFont(page);
    const mark = item(page, 'single-selected', 0).locator('.mark');
    await expect(mark).not.toHaveAttribute('data-drawn');
    expect(await css(mark, 'visibility')).toBe('hidden');
    expect((await bounds(mark)).width).toBe(await resolveToken(page, T('mark-size')));
    await expect(item(page, 'single-selected', 0)).toHaveAttribute('aria-selected', 'true');
    await iconFaceArrives(page);
    await expect(mark).toHaveAttribute('data-drawn', '');
  });
});

test.describe('link form', () => {
  const links = byId('links');

  test('LST-26: an item with href is one anchor — the link role and not the button role — inside its list item, named by its content, in the one tab stop, drawn as an interactive item', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [links, byId('interactive')] });
    await expect(list(page, 'links').getByRole('link')).toHaveCount(3);
    await expect(list(page, 'links').getByRole('button')).toHaveCount(0);
    expect(await anchorOf(item(page, 'links', 0))).toMatchObject({ tag: 'a', href: '/components/button/', target: null, role: null });
    await expect(list(page, 'links').getByRole('link', { name: 'Button', exact: true })).toHaveCount(1);
    expect(await css(row(page, 'links', 0), 'text-decoration-line')).toBe('none');
    expect((await bounds(row(page, 'links', 0))).height).toBe((await bounds(row(page, 'interactive', 0))).height);
    await expect.poll(() => drawn(page, 'links', 0)).toEqual(await expected(page, 'unselected'));
    await tabTo(page, row(page, 'links', 0));
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Source');
    await page.keyboard.press('End');
    expect(await focused(page)).toBe('Archive');
  });

  test('LST-27: a link item emits its click once for a pointer and for Enter and follows href; a cancelled click opens nothing; Space emits no click', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [links] });
    await expectLinkActivation(page, item(page, 'links', 0));
  });

  test('LST-28: a link item that opens a new context draws open_in_new at its end, hidden, mirrored in right-to-left, and is described by targetLabel; an empty one is reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { icons: true, fixtures: [links, byId('links-rtl')] });
    const source = item(page, 'links', 1);
    expect(await anchorOf(source)).toMatchObject({ tag: 'a', target: '_blank', rel: 'noopener', description: 'opens in a new tab' });
    const mark = (await markOf(source, '.new-context'))!;
    expect(mark.glyph).toBe('open_in_new');
    expect(mark.hidden).toBe(true);
    expect(mark.width).toBe(await resolveToken(page, '--tanrei-sys-icon-small'));
    expect(mark.color).toBe(await resolveColor(page, T('unselected-content-color')));
    expect(await markOf(item(page, 'links', 0), '.new-context')).toBeNull();
    const rtl = (await markOf(item(page, 'links-rtl', 1), '.new-context'))!;
    expect(rtl.transform).toBe(MIRRORED);
    await expectTargetLabel(page, source, seen, 'LST-28', {});
    await expectNewContext(page, source);
  });

  test('LST-29: a disabled link item is an anchor without href — the link role, disabled — reached by the arrow keys, opening nothing, drawn as a disabled interactive item', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [links] });
    await expectDisabledLink(page, item(page, 'links', 2));
    await expect.poll(() => drawn(page, 'links', 2)).toEqual(await expected(page, 'unselected', 'disabled'));
  });

  test('LST-30: a selectable list ignores href, target and targetLabel and reports an option that has one; a javascript: address and one that cannot be read are refused and reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      fixtures: [fixture('options', { selection: 'single', label: 'Theme', value: 'a' }, [['A', { value: 'a', href: '/a/' }], ['B', { value: 'b' }]]), fixture('plain', {}, [['Somewhere', { href: '/somewhere/' }]])],
    });
    await expect(list(page, 'options').getByRole('link')).toHaveCount(0);
    await expect(item(page, 'options', 0)).toHaveAttribute('role', 'option');
    await expect.poll(() => seen.filter((w) => w.includes('(LST-30)')).length).toBeGreaterThan(0);
    await expectRefusals(page, item(page, 'plain', 0), seen, 'LST-30', { tag: 'div' });
  });
});

// ── Reordering ───────────────────────────────────────────────────────────────────────────────────────────────────────
// The test is the product: it gives the words, answers `move` by reordering its own items, and removes one.
const WORDS = byId('reorderable').props;
const NAMES = ['Inter', 'Noto Sans JP', 'Helvetica Neue'];
const order = (page: P, id: string) => list(page, id).evaluate((el) => [...el.querySelectorAll(':scope > tanrei-list-item:not([data-leaving])')].map((each) => (each as any).name as string));
const announced = (page: P, id: string) => list(page, id).evaluate((el) => el.shadowRoot!.querySelector('.announcer')?.textContent ?? null);
const moves = (page: P) => page.evaluate(() => ((window as any).moves ?? []) as { from: number; to: number }[]);
/** The product's answer to `move`: it moves the element it has — at once, after `delay` ms, or never. */
const product = (page: P, id: string, delay: number | 'ignore' | 'replace' = 0) =>
  list(page, id).evaluate(
    (el, delay) => {
      const log = ((window as any).moves ??= [] as unknown[]);
      el.addEventListener('move', (event) => {
        const { from, to } = (event as CustomEvent).detail;
        log.push({ from, to });
        if (delay === 'ignore') return;
        const apply = () => {
          const items = [...el.querySelectorAll(':scope > tanrei-list-item:not([data-leaving])')];
          if (delay === 'replace') {
            const html = items.map((each) => each.outerHTML);
            html.splice(to, 0, html.splice(from, 1)[0]);
            el.innerHTML = html.join('');
          } else el.insertBefore(items[from], items[to > from ? to + 1 : to] ?? null);
        };
        if (delay) setTimeout(apply, delay as number);
        else apply();
      });
    },
    delay as number | string,
  );
/** Whether the item's move menu is open (it is drawn the first time it opens). */
const menuOpen = (target: Locator) => target.evaluate((el) => !!el.shadowRoot!.querySelector('tanrei-menu[open]'));
const reorderWindow = (page: P) => resolveToken(page, T('motion-reorder-duration'), 'duration');
/** Presses the pointer on the item's content and drags by (dx, dy) in steps, without releasing. */
async function dragBy(page: P, target: Locator, dx: number, dy: number) {
  await target.scrollIntoViewIfNeeded();
  const b = await bounds(target);
  const x = b.x + b.width - 12;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + Math.sign(dx) * 2, y + Math.sign(dy) * 12, { steps: 2 });
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
}

test.describe('reordering', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id.startsWith('reorderable')) });
  });

  test('LST-31: a reorderable list draws a handle in every item and makes every item static, reporting one that asks to be a button or a link; a selectable list is never reorderable, reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, {
      fixtures: [fixture('mixed', { reorderable: true, ...WORDS }, [['A', { interactive: true }], ['B', { href: '/b/' }]]), fixture('chosen', { reorderable: true, selection: 'single', label: 'X', value: 'a' }, [['A', { value: 'a' }], ['B', { value: 'b' }]])],
    });
    await expect(item(page, 'mixed', 0).locator('.handle')).toHaveCount(1);
    await expect(list(page, 'mixed').getByRole('link')).toHaveCount(0);
    expect(await row(page, 'mixed', 0).getAttribute('role')).toBeNull();
    await expect.poll(() => seen.filter((w) => w.includes('(LST-31)')).length).toBe(3);
    await expect(item(page, 'chosen', 0).locator('.handle')).toHaveCount(0);
    await expect(item(page, 'chosen', 0)).toHaveAttribute('role', 'option');
  });

  test('LST-32: the handle — an icon-only text Button at small size showing drag_indicator, at the start, container.gap before the content, centred — named by dragHandleLabel with the item’s name, described by dragHandleHint, a menu button; disabled for one item; its own Tab stop', async ({ page, browserName }) => {
    const h = handle(page, 'reorderable', 1);
    await expect(h).toHaveAttribute('variant', 'text');
    await expect(h).toHaveAttribute('size', 'small');
    expect((await h.locator('.handle-glyph').textContent())?.trim()).toBe('drag_indicator');
    const hb = await bounds(h);
    const content = await bounds(item(page, 'reorderable', 1).locator('.content').first());
    const own = await bounds(item(page, 'reorderable', 1));
    expect(hb.x).toBe(own.x);
    expect(content.x - (hb.x + hb.width)).toBeCloseTo(await resolveToken(page, T('container-gap')), 1);
    expect(hb.y + hb.height / 2).toBeCloseTo(own.y + own.height / 2, 0);
    const button = list(page, 'reorderable').getByRole('button', { name: 'Reorder Noto Sans JP' });
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute('aria-haspopup', 'menu');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toHaveAccessibleDescription(String(WORDS.dragHandleHint));
    await expect(handle(page, 'reorderable-single-item', 0)).toHaveJSProperty('disabled', true);
    // Each handle is a Tab stop of its own. (WebKit's Tab passes buttons unless the system says otherwise.)
    test.skip(browserName === 'webkit', 'Tab passes buttons in WebKit');
    await tabTo(page, handle(page, 'reorderable', 0));
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('Noto Sans JP:handle');
  });

  test('LST-32: where the handle is smaller than the minimum target its hit area reaches toward the content no further than the middle of container.gap and, in a line or a grid, toward the item before it no further than the middle of the list’s gap, so a press between them goes to the nearer one; in a single column it reaches its whole target toward the list’s start edge', async ({ page }) => {
    // Under a 48 target the small handle lacks some of it on each side; narrowed gaps leave it less than that.
    await override(page, { '--tanrei-sys-target-pointer': '48px', '--tanrei-sys-target-touch': '48px', [T('container-gap')]: '4px', [T('gap-medium')]: '4px' });
    const reach = (id: string, n: number) =>
      handle(page, id, n)
        .locator('button')
        .evaluate((el) => {
          const r = getComputedStyle(el, '::before');
          return { start: -Number.parseFloat(r.left), end: -Number.parseFloat(r.right), width: el.getBoundingClientRect().width };
        });
    const vertical = await reach('reorderable', 0);
    const lacks = (48 - vertical.width) / 2;
    expect(lacks, 'the handle lacks more than half the narrowed gap').toBeGreaterThan(2);
    // A single column: the whole target toward the list’s start edge, half of container.gap toward the content.
    await expect.poll(() => reach('reorderable', 0)).toEqual({ start: lacks, end: 2, width: vertical.width });
    // A grid: half of the list’s gap toward the item before it on the line as well.
    const [before, after] = [await bounds(item(page, 'reorderable-wrap', 0)), await bounds(item(page, 'reorderable-wrap', 1))];
    expect(after.y, 'the two items stand on one line').toBeCloseTo(before.y, 0);
    expect(after.x - (before.x + before.width), 'the list’s gap lies between them').toBeCloseTo(4, 1);
    expect(await reach('reorderable-wrap', 1)).toEqual({ start: 2, end: 2, width: vertical.width });
    // A press in the gap, nearer the item before, is not the handle’s; nearer the handle, it is.
    const h = await bounds(handle(page, 'reorderable-wrap', 1).locator('button'));
    const pressed = (x: number, y: number) =>
      page.evaluate(
        ([px, py]) => {
          let at: Element | null = document.elementFromPoint(px, py);
          while (at?.shadowRoot) {
            const inner = at.shadowRoot.elementFromPoint(px, py);
            if (!inner || inner === at) break;
            at = inner;
          }
          return (at?.getRootNode() as ShadowRoot | undefined)?.host?.classList.contains('handle') ?? false;
        },
        [x, y] as const,
      );
    const y = h.y + h.height / 2;
    expect(await pressed(before.x + before.width + 1, y), 'nearer the item before').toBe(false);
    expect(await pressed(h.x - 1, y), 'nearer the handle').toBe(true);
  });

  test('LST-33: the handle opens the move menu — four moves with their glyphs, those that move nothing disabled; choosing emits move once; Escape moves nothing; focus returns to the handle', async ({ page }) => {
    await product(page, 'reorderable', 'ignore');
    await handle(page, 'reorderable', 0).click();
    const menu = item(page, 'reorderable', 0).locator('tanrei-menu');
    await expect(menu).toHaveAttribute('open', '');
    const entries = menu.locator('tanrei-menu-item');
    expect(await entries.evaluateAll((els) => els.map((el) => [(el as any).label, (el as any).leadingIcon, (el as any).disabled]))).toEqual([
      ['Move to top', 'vertical_align_top', true],
      ['Move up', 'arrow_upward', true],
      ['Move down', 'arrow_downward', false],
      ['Move to bottom', 'vertical_align_bottom', false],
    ]);
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open', '');
    expect(await focused(page)).toBe('Inter:handle');
    expect(await moves(page)).toEqual([]);
    // Enter and Down Arrow open it too; choosing a move emits it once.
    await page.keyboard.press('ArrowDown');
    await expect(menu).toHaveAttribute('open', '');
    await entries.nth(3).click();
    expect(await moves(page)).toEqual([{ from: 0, to: 2 }]);
    await expect(menu).not.toHaveAttribute('open', '');
    // A line: its own glyphs.
    await handle(page, 'reorderable-wrap', 2).click();
    // Read once its menu is open: the press is answered in the page, and the items are drawn with the menu.
    const lineMenu = item(page, 'reorderable-wrap', 2).locator('tanrei-menu');
    await expect(lineMenu).toHaveAttribute('open', '');
    const line = lineMenu.locator('tanrei-menu-item');
    expect(await line.evaluateAll((els) => els.map((el) => (el as any).leadingIcon))).toEqual(['first_page', 'arrow_back', 'arrow_forward', 'last_page']);
  });

  test('LST-34, LST-35: Space lifts — dragged look, liftedText — the arrows carry it a place at a time with movedText, Space drops and emits move once; Escape puts it back with cancelledText; Tab away cancels', async ({ page }) => {
    await product(page, 'reorderable');
    await tabTo(page, handle(page, 'reorderable', 0));
    await page.keyboard.press('Space');
    await expect(item(page, 'reorderable', 0)).toHaveAttribute('data-dragged', '');
    expect(await menuOpen(item(page, 'reorderable', 0))).toBe(false);
    expect(await announced(page, 'reorderable')).toBe('Inter lifted: 1 of 3');
    await page.keyboard.press('ArrowDown');
    expect(await announced(page, 'reorderable')).toBe('Inter: 2 of 3');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await announced(page, 'reorderable')).toBe('Inter: 3 of 3');
    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    expect(await moves(page)).toEqual([]);
    await page.keyboard.press('Space');
    expect(await moves(page)).toEqual([{ from: 0, to: 2 }]);
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Helvetica Neue', 'Inter']);
    await expect(item(page, 'reorderable', 2)).not.toHaveAttribute('data-dragged');
    await expect.poll(() => focused(page)).toBe('Inter:handle');
    // Escape: back, cancelledText, nothing emitted.
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    expect(await announced(page, 'reorderable')).toBe('Inter returned to 3 of 3');
    expect(await moves(page)).toHaveLength(1);
    await expect.poll(() => item(page, 'reorderable', 1).evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
    // Tab away while lifted: back.
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Tab');
    await expect.poll(() => announced(page, 'reorderable')).toBe('Inter returned to 3 of 3');
    expect(await moves(page)).toHaveLength(1);
    // Escape reaches nothing else while lifted.
    await tabTo(page, handle(page, 'reorderable', 2));
    let escaped = false;
    await page.exposeFunction('escaped', () => (escaped = true));
    await page.evaluate(() => document.addEventListener('keydown', (e) => e.key === 'Escape' && (window as any).escaped()));
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    expect(escaped).toBe(false);
  });

  test('LST-34: in a wrapping list the arrows along the lines move in reading order and the arrows across them to the nearest place of the next line', async ({ page }) => {
    await product(page, 'reorderable-wrap');
    await list(page, 'reorderable-wrap').evaluate((el) => (el.style.inlineSize = '300px'));
    const perLine = await list(page, 'reorderable-wrap').evaluate((el) => {
      const items = [...el.querySelectorAll('tanrei-list-item')];
      return items.filter((each) => Math.round(each.getBoundingClientRect().top) === Math.round(items[0].getBoundingClientRect().top)).length;
    });
    await tabTo(page, handle(page, 'reorderable-wrap', 0));
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    expect(await announced(page, 'reorderable-wrap')).toBe(`Photo 1: ${perLine + 1} of 5`);
    await page.keyboard.press('ArrowLeft');
    expect(await announced(page, 'reorderable-wrap')).toBe(`Photo 1: ${perLine} of 5`);
    await page.keyboard.press('Enter');
    expect(await moves(page)).toEqual([{ from: 0, to: perLine - 1 }]);
  });

  test('LST-36, LST-37, LST-38, LST-39: a mouse drags the whole item past the slop; it is drawn dragged and follows the pointer along the axis; neighbours slide aside; release emits move once and the product’s order is drawn without a jump', async ({ page }) => {
    await product(page, 'reorderable');
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    const [first, third] = [await bounds(item(page, 'reorderable', 0)), await bounds(item(page, 'reorderable', 2))];
    const distance = third.y - first.y + 4;
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 40, distance);
    await expect(item(page, 'reorderable', 0)).toHaveAttribute('data-dragged', '');
    await expect(list(page, 'reorderable')).toHaveAttribute('data-pointer-carrying', '');
    // Along the axis only: no move across it.
    const lifted = await bounds(item(page, 'reorderable', 0));
    expect(lifted.x).toBeCloseTo(first.x, 0);
    expect(lifted.y).toBeGreaterThan(first.y + 10);
    const dragged = await resolveColor(page, T('dragged-container-color'));
    await expect.poll(() => css(row(page, 'reorderable', 0), 'background-color')).toBe(dragged);
    expect(await css(row(page, 'reorderable', 0), 'box-shadow')).not.toBe('none');
    // The neighbours slid toward the start, over the reorder motion.
    const duration = await reorderWindow(page);
    expect(await item(page, 'reorderable', 1).evaluate((el) => (el as HTMLElement).style.transition)).toContain(`${duration}ms`);
    await expect.poll(async () => (await bounds(item(page, 'reorderable', 2))).y).toBeLessThan(third.y - 10);
    expect(await moves(page), 'nothing during a drag').toEqual([]);
    await page.mouse.up();
    expect(await moves(page)).toEqual([{ from: 0, to: 2 }]);
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Helvetica Neue', 'Inter']);
    await expect(item(page, 'reorderable', 2)).not.toHaveAttribute('data-dragged');
    await expect.poll(() => announced(page, 'reorderable')).toBe('Inter: 3 of 3');
    await page.waitForTimeout(duration + 100);
    expect((await bounds(item(page, 'reorderable', 2))).y).toBeCloseTo(third.y, 0);
    // A drop where it began emits nothing.
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 6);
    await page.mouse.up();
    expect(await moves(page)).toHaveLength(1);
    // A press on the handle that does not move opens the menu; one that drags does not.
    await dragBy(page, handle(page, 'reorderable', 0), 0, distance);
    await page.mouse.up();
    expect(await menuOpen(item(page, 'reorderable', 2))).toBe(false);
    expect(await moves(page)).toHaveLength(2);
  });

  // A press and a carry follow the document's pointer moves and the window's release through listeners kept from the
  // list's connection, never ones added as the press begins and taken off as it ends: Playwright's WebKit on Linux
  // restyles and lays out the whole document after a `pointermove` listener that may cancel is added to the window or
  // the document or taken off, and spends 6–12 ms on a `pointerup` or `pointercancel` one (test/window-listeners.ts).
  test('LST-36, LST-39: from one drag to the next — a mouse pressed on an item, carried past the slop to the last place and released — no pointermove, pointerover, pointerup or pointercancel listener is added to the window or the document or taken off, every move of the carrying pointer is still cancelled, and each drop still emits move', async ({ page }) => {
    await product(page, 'reorderable');
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    // Whether each move heard while an item is carried was cancelled, as the window hears it last.
    await list(page, 'reorderable').evaluate((el) => {
      const carried: boolean[] = ((window as unknown as { carried: boolean[] }).carried = []);
      window.addEventListener('pointermove', (event) => el.hasAttribute('data-pointer-carrying') && carried.push(event.defaultPrevented));
    });
    const carry = async () => {
      // The items rest where the last order put them (they slide there over the reorder motion, LST-39).
      await motionEnded(list(page, 'reorderable'));
      const [first, third] = [await bounds(item(page, 'reorderable', 0)), await bounds(item(page, 'reorderable', 2))];
      await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 40, third.y - first.y + 4);
      await expect(list(page, 'reorderable')).toHaveAttribute('data-pointer-carrying', '');
      await page.mouse.up();
      await expect(list(page, 'reorderable')).not.toHaveAttribute('data-pointer-carrying');
    };
    await carry();
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Helvetica Neue', 'Inter']);
    await countListeners(page, 'pointer(move|over|up|cancel)');
    await carry();
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Helvetica Neue', 'Inter', 'Noto Sans JP']);
    expect([await moves(page), await listenersCounted(page)]).toEqual([[{ from: 0, to: 2 }, { from: 0, to: 2 }], []]);
    const carried = await page.evaluate(() => (window as unknown as { carried: boolean[] }).carried);
    expect(carried.length, 'moves heard while an item was carried').toBeGreaterThan(8);
    expect(carried.every(Boolean), `cancelled: ${carried.join(',')}`).toBe(true);
  });

  // A touch's moves go to the element it began on: a touch that lifts an item is refused its scrolling by the list's own
  // `touchmove` listener, never one added to the document as the press begins and taken off as it ends, which has
  // Playwright's WebKit on Linux restyle and lay out the whole document (about 70 ms each, test/window-listeners.ts).
  // The touch is the page's own events, so every engine runs it: the pointer events of a touch (its pointer is captured
  // by the list, so its moves and its release go to the list) and a `touchmove` at the element it began on.
  test('LST-36: from one touch to the next — pressed on the handle and moved past the slop, or held on the item past the long press, carried to the last place and lifted — no touchmove, pointermove, pointerover, pointerup or pointercancel listener is added to the window or the document or taken off, the touch’s moves are cancelled while it carries and only then, and each drop still emits move', async ({ page }) => {
    await product(page, 'reorderable');
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    /** One event of a touch: sent to the list, or to the element of the first item the touch began on. */
    type Step = [to: 'list' | 'start', type: 'pointerdown' | 'pointermove' | 'pointerup' | 'touchmove', x: number, y: number];
    /** Sends the steps in one task, as a touch would; says for each `touchmove` whether it was cancelled. */
    const send = (start: 'handle' | 'content', steps: Step[]) =>
      list(page, 'reorderable').evaluate(
        (el, [start, steps]) => {
          const begun = el.querySelector(':scope > tanrei-list-item:not([data-leaving])')!.shadowRoot!.querySelector(`.${start}`)!;
          const cancelled: boolean[] = [];
          for (const [to, type, x, y] of steps) {
            const event = type === 'touchmove' ? new Event(type, { bubbles: true, composed: true, cancelable: true }) : new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, button: type === 'pointermove' ? -1 : 0, clientX: x, clientY: y });
            (to === 'list' ? el : begun).dispatchEvent(event);
            if (type === 'touchmove') cancelled.push(event.defaultPrevented);
          }
          return cancelled;
        },
        [start, steps] as const,
      );
    const carrying = () => list(page, 'reorderable').evaluate((el) => el.hasAttribute('data-pointer-carrying'));
    const carry = async (from: 'handle' | 'held') => {
      // The items rest where the last order put them (they slide there over the reorder motion, LST-39).
      await motionEnded(list(page, 'reorderable'));
      const [first, third] = [await bounds(item(page, 'reorderable', 0)), await bounds(item(page, 'reorderable', 2))];
      const start = from === 'handle' ? 'handle' : 'content';
      const box = await bounds(from === 'handle' ? handle(page, 'reorderable', 0) : item(page, 'reorderable', 0).locator('.content').first());
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      if (from === 'handle') await send(start, [['start', 'pointerdown', x, y], ['list', 'pointermove', x, y + 12]]);
      else {
        // The long press is the list's timer: the page clock holds it.
        await holdClock(page);
        expect(await send(start, [['start', 'pointerdown', x, y], ['start', 'touchmove', x, y]]), 'a touch held, before the long press: its scrolling is not refused').toEqual([false]);
        await page.clock.runFor(600);
        await releaseClock(page);
      }
      expect(await carrying()).toBe(true);
      const along: Step[] = [['start', 'touchmove', x, y]];
      for (let step = 1; step <= 6; step++) {
        const at = y + ((third.y - first.y + 8) * step) / 6;
        along.push(['list', 'pointermove', x, at], ['start', 'touchmove', x, at]);
      }
      expect(await send(start, along), 'the touch’s moves while it carries').toEqual(Array(7).fill(true));
      expect(await send(start, [['list', 'pointerup', x, third.y + 8], ['start', 'touchmove', x, third.y + 8]]), 'after the drop: not refused').toEqual([false]);
      expect(await carrying()).toBe(false);
    };
    await carry('handle');
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Helvetica Neue', 'Inter']);
    await countListeners(page, 'touchmove|pointer(move|over|up|cancel)');
    await carry('held');
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Helvetica Neue', 'Inter', 'Noto Sans JP']);
    await carry('handle');
    await expect.poll(() => order(page, 'reorderable')).toEqual(NAMES);
    expect([await moves(page), await listenersCounted(page)]).toEqual([[{ from: 0, to: 2 }, { from: 0, to: 2 }, { from: 0, to: 2 }], []]);
  });

  test('LST-36: a press on an interactive element of the content is that element’s; another mouse button lifts nothing; a disabled handle lifts nothing', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [fixture('controls', { reorderable: true, ...WORDS }, [['A <button class="remove">Remove</button>'], ['B'], ['C']]), byId('reorderable-single-item')] });
    await product(page, 'controls');
    await dragBy(page, item(page, 'controls', 0).locator('.remove'), 0, 80);
    await expect(item(page, 'controls', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up();
    const b = await bounds(item(page, 'controls', 0).locator('.content').first());
    await page.mouse.move(b.x + 4, b.y + 4);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(b.x + 4, b.y + 80, { steps: 6 });
    await expect(item(page, 'controls', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up({ button: 'right' });
    await dragBy(page, item(page, 'reorderable-single-item', 0).locator('.content').first(), 0, 40);
    await expect(item(page, 'reorderable-single-item', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up();
    expect(await moves(page)).toEqual([]);
  });

  test('LST-36: a touch lifts after a long press held within the slop, or at once from the handle; a touch that moves sooner lifts nothing', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'touch is dispatched over the DevTools protocol');
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 420, height: 800 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await mountFixtures(page, spec, { fixtures: [byId('reorderable')] });
    await product(page, 'reorderable');
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const first = await bounds(item(page, 'reorderable', 0).locator('.content').first());
    const third = await bounds(item(page, 'reorderable', 2));
    const [x, y] = [first.x + first.width - 20, first.y + first.height / 2];
    // A swipe: no lift.
    await touch('touchStart', x, y);
    await touch('touchMove', x, y + 30);
    await expect(item(page, 'reorderable', 0)).not.toHaveAttribute('data-dragged');
    await touch('touchEnd', x, y + 30);
    // A long press: lifted after the platform's duration, then carried.
    await touch('touchStart', x, y);
    await page.waitForTimeout(650);
    await expect(item(page, 'reorderable', 0)).toHaveAttribute('data-dragged', '');
    for (let step = 1; step <= 6; step++) await touch('touchMove', x, y + ((third.y - first.y + 8) * step) / 6);
    await touch('touchEnd', x, third.y + 8);
    await expect.poll(() => moves(page)).toEqual([{ from: 0, to: 2 }]);
    // From the handle: at once, past the slop.
    const h = await bounds(handle(page, 'reorderable', 0));
    await touch('touchStart', h.x + h.width / 2, h.y + h.height / 2);
    await touch('touchMove', h.x + h.width / 2, h.y + h.height / 2 + 12);
    await expect(item(page, 'reorderable', 0)).toHaveAttribute('data-dragged', '');
    await touch('touchEnd', h.x + h.width / 2, h.y + h.height / 2 + 12);
    await context.close();
  });

  test('LST-37: never past the list’s own box; in a wrapping list the item follows the pointer in both directions', async ({ page }) => {
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    const box = await bounds(list(page, 'reorderable'));
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, -200);
    expect((await bounds(item(page, 'reorderable', 0))).y).toBeGreaterThanOrEqual(box.y - 0.5);
    await page.mouse.move(400, 2000, { steps: 4 });
    const lifted = await bounds(item(page, 'reorderable', 0));
    expect(lifted.y + lifted.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await list(page, 'reorderable-wrap').scrollIntoViewIfNeeded();
    const p1 = await bounds(item(page, 'reorderable-wrap', 0));
    await dragBy(page, item(page, 'reorderable-wrap', 0).locator('.content').first(), 30, 40);
    const moved = await bounds(item(page, 'reorderable-wrap', 0));
    expect(moved.x).toBeGreaterThan(p1.x + 10);
    expect(moved.y).toBeGreaterThan(p1.y + 10);
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });

  test('LST-38: in a wrapping list the place is the nearest of those the items had, and the items between move into their neighbours’ places', async ({ page }) => {
    await product(page, 'reorderable-wrap');
    await list(page, 'reorderable-wrap').scrollIntoViewIfNeeded();
    const places = await Promise.all([0, 1, 2, 3, 4].map((n) => bounds(item(page, 'reorderable-wrap', n))));
    await dragBy(page, item(page, 'reorderable-wrap', 0).locator('.content').first(), places[3].x - places[0].x, places[3].y - places[0].y);
    // The neighbours slide over the reorder motion: read once it has ended, as long as the machine plays it.
    await motionEnded(list(page, 'reorderable-wrap'));
    const second = await bounds(item(page, 'reorderable-wrap', 1));
    expect(second.x).toBeCloseTo(places[0].x, 0);
    expect(second.y).toBeCloseTo(places[0].y, 0);
    await page.mouse.up();
    expect(await moves(page)).toEqual([{ from: 0, to: 3 }]);
  });

  test('LST-38: near the edge of the scrolling ancestor the list scrolls it, the faster the nearer', async ({ page }) => {
    await page.locator('[data-fixture="reorderable"]').evaluate((stage) => {
      const scroller = document.createElement('div');
      scroller.className = 'scroller';
      scroller.style.cssText = 'block-size: 80px; overflow: auto;';
      stage.before(scroller);
      scroller.append(stage);
    });
    const scroller = page.locator('.scroller');
    const b = await bounds(scroller);
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 20);
    await page.mouse.move(b.x + 200, b.y + b.height - 4, { steps: 3 });
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });

  test('LST-40: Escape, a cancelled pointer or a loss of focus puts a dragged item back with its neighbours, emitting and announcing nothing; Escape reaches nothing else', async ({ page }) => {
    await product(page, 'reorderable');
    let escaped = false;
    await page.exposeFunction('escaped', () => (escaped = true));
    await page.evaluate(() => document.body.addEventListener('keydown', (e) => e.key === 'Escape' && (window as any).escaped()));
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    const third = await bounds(item(page, 'reorderable', 2));
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 120);
    await page.keyboard.press('Escape');
    expect(escaped).toBe(false);
    await expect(item(page, 'reorderable', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up();
    await page.waitForTimeout((await reorderWindow(page)) + 100);
    expect((await bounds(item(page, 'reorderable', 2))).y).toBeCloseTo(third.y, 0);
    expect(await moves(page)).toEqual([]);
    expect(await announced(page, 'reorderable')).toBe('');
    // The window loses focus: back.
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 120);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(item(page, 'reorderable', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up();
    // The product changes the items: back.
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 120);
    await list(page, 'reorderable').evaluate((el) => el.append(document.createElement('tanrei-list-item')));
    await expect(item(page, 'reorderable', 0)).not.toHaveAttribute('data-dragged');
    await page.mouse.up();
    expect(await moves(page)).toEqual([]);
  });

  test('LST-41: an order the product changes is drawn from the old places to the new over the reorder motion, in both directions in a wrapping list', async ({ page }) => {
    const duration = await reorderWindow(page);
    await page.waitForTimeout(100);
    const before = await bounds(item(page, 'reorderable-wrap', 0));
    // The motion is read in the task that starts it, once the list's updates (microtasks) have run: read in a later
    // task, a loaded machine can have played it to its end in between.
    const { motion, startFrame } = await list(page, 'reorderable-wrap').evaluate(async (el) => {
      const moved = el.firstElementChild!;
      el.append(moved);
      for (let turn = 0; turn < 200; turn++) await null;
      const effects = moved.getAnimations().map((a) => a.effect as KeyframeEffect);
      return { motion: effects.map((effect) => effect.getTiming().duration), startFrame: effects[0]?.getKeyframes()[0]?.transform as string | undefined };
    });
    expect(motion).toEqual([duration]);
    expect(startFrame).toMatch(/translate\(-?\d+(\.\d+)?px, -?\d+(\.\d+)?px\)/);
    expect(startFrame).not.toBe('translate(0px, 0px)');
    await motionEnded(list(page, 'reorderable-wrap'));
    expect((await bounds(item(page, 'reorderable-wrap', 4))).y).toBeGreaterThan(before.y);
  });

  // WebKit dates a motion begun in a task from the frame drawn before it: an order changed in a task that outlasts the
  // reorder motion (the product renders its rows on a loaded machine) would be drawn at its end in the first frame.
  test('LST-41: an order the product changes in a long task is drawn from the old places in the first frame after that task, every move at its start', async ({ page }) => {
    const seen = await heldTaskFrame(list(page, 'reorderable-wrap'), '(el) => el.append(el.firstElementChild)');
    expect(seen.begun.filter((motion) => motion.endsWith('tanrei-list-item script')).length, 'every item moves').toBe(5);
    expect(seen.at, 'every move stands at its start in the first frame drawn after the task').toEqual(seen.begun.map((motion) => `${motion} at 0 ms`));
  });

  test('LST-42: where motion is reduced, the dragged look, the neighbours, the drop and a new order are drawn at once — the item still follows the pointer', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await product(page, 'reorderable');
    await list(page, 'reorderable').scrollIntoViewIfNeeded();
    const first = await bounds(item(page, 'reorderable', 0));
    const third = await bounds(item(page, 'reorderable', 2));
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, third.y - first.y + 4);
    expect(await item(page, 'reorderable', 1).evaluate((el) => (el as HTMLElement).style.transition)).toBe('none');
    expect((await bounds(item(page, 'reorderable', 0))).y).toBeGreaterThan(first.y + 10);
    expect(await css(row(page, 'reorderable', 0), 'transition-duration')).toBe('0s');
    await page.mouse.up();
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Helvetica Neue', 'Inter']);
    expect(await item(page, 'reorderable', 2).evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  test('LST-43: after a move focus stays on the moved item’s handle, also when the product gives a new element; a move the product ignores is taken as refused — nothing announced', async ({ page }) => {
    await product(page, 'reorderable', 'replace');
    await tabTo(page, handle(page, 'reorderable', 0));
    await page.keyboard.press('ArrowDown');
    await item(page, 'reorderable', 0).locator('tanrei-menu-item').nth(2).click();
    await expect.poll(() => order(page, 'reorderable')).toEqual(['Noto Sans JP', 'Inter', 'Helvetica Neue']);
    await expect.poll(() => focused(page)).toBe('Inter:handle');
    expect(await announced(page, 'reorderable')).toBe('Inter: 2 of 3');
    // Refused.
    await mountFixtures(page, spec, { fixtures: [byId('reorderable')] });
    await product(page, 'reorderable', 'ignore');
    const [first, place] = [await bounds(item(page, 'reorderable', 0)), await bounds(item(page, 'reorderable', 1))];
    const span = await reorderWindow(page);
    await tabTo(page, handle(page, 'reorderable', 0));
    // The window is the list's timer, and the page clock holds it: "not yet" and "refused" are asked at exact page
    // times, and the motions — on the document's timeline, which no page clock holds — are read once they have ended.
    await holdClock(page);
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    const transform = () => item(page, 'reorderable', 1).evaluate((el) => (el as HTMLElement).style.transform);
    // Until the window has passed, the items are drawn as they were dropped (LST-39): the item below in the place above.
    await page.clock.runFor(span - 1);
    await motionEnded(list(page, 'reorderable'));
    expect((await bounds(item(page, 'reorderable', 1))).y).toBeCloseTo(first.y, 1);
    const before = await announced(page, 'reorderable');
    // Refused: the items go back to where the product has them, over the reorder motion, announcing nothing, with focus
    // on the handle of the item that stands where the moved one stood.
    await page.clock.runFor(1);
    await expect.poll(transform).toBe('');
    await motionEnded(list(page, 'reorderable'));
    expect(await order(page, 'reorderable')).toEqual(NAMES);
    expect(await bounds(item(page, 'reorderable', 1))).toEqual(place);
    expect(await announced(page, 'reorderable')).toBe(before);
    expect(await focused(page)).toBe('Inter:handle');
    await releaseClock(page);
    // A product that answers late, within the window, is still answered.
    await mountFixtures(page, spec, { fixtures: [byId('reorderable')] });
    await product(page, 'reorderable', 60);
    await tabTo(page, handle(page, 'reorderable', 2));
    await page.keyboard.press('Space');
    await page.keyboard.press('Home');
    await page.keyboard.press('Space');
    await expect.poll(() => announced(page, 'reorderable')).toBe('Helvetica Neue: 1 of 3');
  });

  test('LST-43: a refused move takes back focus that was lost, never focus the person moved elsewhere before the window passed', async ({ page }) => {
    await mountFixtures(page, spec, { fixtures: [byId('reorderable'), byId('reorderable-wrap')] });
    await product(page, 'reorderable', 'ignore');
    const span = await reorderWindow(page);
    /** A keyboard move of the first item one place down, which the product ignores; the window starts at its drop. */
    const move = async () => {
      await tabTo(page, handle(page, 'reorderable', 0));
      // The window is the list's timer: the page clock holds it, so what happens before it passes is not the machine's.
      await holdClock(page);
      await page.keyboard.press('Space');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      expect((await moves(page)).at(-1), 'the move is emitted').toEqual({ from: 0, to: 1 });
    };
    const elsewhere = handle(page, 'reorderable-wrap', 2).locator('button');
    // Moved elsewhere — another list's handle — before the window passed: the refusal leaves it there.
    await move();
    await page.clock.runFor(span - 1);
    await elsewhere.evaluate((el: HTMLElement) => el.focus());
    expect(await focused(page), 'focus is on the other list’s handle').toBe('Photo 3:handle');
    await page.clock.runFor(1);
    await releaseClock(page);
    await expect.poll(() => order(page, 'reorderable')).toEqual(NAMES);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await focused(page), 'still where it was moved').toBe('Photo 3:handle');
    // Lost — the element that held it taken off the page — before the window passed: the refusal gives it to the handle
    // of the item that stands where the moved one stood.
    await mountFixtures(page, spec, { fixtures: [byId('reorderable'), byId('reorderable-wrap')] });
    await product(page, 'reorderable', 'ignore');
    await move();
    await page.clock.runFor(span - 1);
    await page.evaluate(() => {
      const away = document.createElement('button');
      document.body.append(away);
      away.focus();
      away.remove();
    });
    await page.clock.runFor(1);
    await releaseClock(page);
    await expect.poll(() => focused(page)).toBe('Inter:handle');
  });

  test('LST-44: one polite live region, empty at rest and drawn nowhere; the places are filled wherever and however often written, the name isolated; another text in braces stays and is reported', async ({ page }) => {
    const seen = warnings(page);
    const region = list(page, 'reorderable').locator('.announcer');
    await expect(region).toHaveAttribute('role', 'status');
    await expect(region).toHaveAttribute('aria-live', 'polite');
    expect(await announced(page, 'reorderable')).toBe('');
    expect((await bounds(region)).width).toBeLessThanOrEqual(1);
    await list(page, 'reorderable').evaluate((el) => ((el as any).liftedText = '{label} ({position}/{count}) {label} {odd} {{x}}'));
    await tabTo(page, handle(page, 'reorderable', 1));
    await page.keyboard.press('Space');
    expect(await announced(page, 'reorderable')).toBe('Noto Sans JP (2/3) Noto Sans JP {odd} {x}');
    expect(await region.locator('bdi').count()).toBe(2);
    await page.keyboard.press('Escape');
    await expect.poll(() => seen.filter((w) => w.includes('(LST-44)')).length).toBeGreaterThan(0);
    // A pointer lift says nothing.
    await dragBy(page, item(page, 'reorderable', 0).locator('.content').first(), 0, 20);
    expect(await announced(page, 'reorderable')).toBe('Noto Sans JP returned to 2 of 3');
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });

  test('LST-45: forced colors — a dragged item on the background with a hairline in the highlight color; dividers in the text color', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    const forced = await page.evaluate(() => matchMedia('(forced-colors: active)').matches);
    test.skip(!forced, 'forced colors are not emulated by this browser');
    await tabTo(page, handle(page, 'reorderable', 0));
    await page.keyboard.press('Space');
    expect(await css(row(page, 'reorderable', 0), 'outline-style')).toBe('solid');
    expect(await css(row(page, 'reorderable', 0), 'box-shadow')).toBe('none');
    await page.keyboard.press('Escape');
  });

  test('LST-46: when the product removes the item whose handle has focus, focus goes to the handle of the item in its place, else of the one before; nothing is announced; the product’s control comes after the handle', async ({ page, browserName }) => {
    await mountFixtures(page, spec, { fixtures: [fixture('removable', { reorderable: true, ...WORDS }, NAMES.map((name) => [`${name} <button class="remove">Remove ${name}</button>`, { label: name }] as [string, Props]))] });
    // (WebKit's Tab passes buttons unless the system says otherwise.)
    if (browserName !== 'webkit') {
      await tabTo(page, handle(page, 'removable', 0));
      await page.keyboard.press('Tab');
      await expect(list(page, 'removable').getByRole('button', { name: 'Remove Inter', exact: true })).toBeFocused();
    }
    // Focus on the product's control of an item that is removed goes to the handle in its place too.
    await list(page, 'removable').getByRole('button', { name: 'Remove Inter', exact: true }).focus();
    await item(page, 'removable', 0).evaluate((el) => el.remove());
    await expect.poll(() => focused(page)).toBe('Noto Sans JP:handle');
    await list(page, 'removable').evaluate((el) => el.prepend(Object.assign(document.createElement('tanrei-list-item'), { label: 'Inter', innerHTML: 'Inter' })));
    await handle(page, 'removable', 1).focus();
    await item(page, 'removable', 1).evaluate((el) => el.remove());
    await expect.poll(() => focused(page)).toBe('Helvetica Neue:handle');
    await item(page, 'removable', 1).evaluate((el) => el.remove());
    await expect.poll(() => focused(page)).toBe('Inter:handle');
    expect(await announced(page, 'removable')).toBe('');
  });

  test('LST-47: the words are the props, else the product’s words; a missing word is reported once; a handle label without {label} is reported', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { fixtures: [fixture('bare', { reorderable: true, label: 'Bare' }, [['A'], ['B']])] });
    await expect.poll(() => seen.filter((w) => w.includes('(LST-47)')).length).toBeGreaterThanOrEqual(7);
    await setWords(page, { dragHandleLabel: 'Sort {label}', moveToStartLabel: 'First', moveBeforeLabel: 'Earlier', moveAfterLabel: 'Later', moveToEndLabel: 'Last', liftedText: 'up', movedText: 'moved', cancelledText: 'back' });
    await expect(list(page, 'bare').getByRole('button', { name: 'Sort A' })).toHaveCount(1);
    await handle(page, 'bare', 0).click();
    expect(await item(page, 'bare', 0).locator('tanrei-menu-item').evaluateAll((els) => els.map((el) => (el as any).label))).toEqual(['First', 'Earlier', 'Later', 'Last']);
    await list(page, 'bare').evaluate((el) => ((el as any).dragHandleLabel = 'Sort'));
    await expect.poll(() => seen.filter((w) => w.includes('(LST-47)') && w.includes('{label}')).length).toBe(1);
  });

  test('accessibility of the reorderable fixtures: no axe violations in light and dark, the menu open included', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      await mountFixtures(page, spec, { theme, icons: true, fixtures: spec.fixtures.filter((f) => f.id.startsWith('reorderable')) });
      await handle(page, 'reorderable', 0).click();
      // The move menu plays its entrance: axe reads it at rest (its text at full opacity), once it is open and every
      // motion in the page has ended.
      await expect(item(page, 'reorderable', 0).locator('tanrei-menu')).toHaveAttribute('open', '');
      await motionEnded(page);
      const results = await new AxeBuilder({ page }).include('.stage').analyze();
      expect(results.violations, `${theme}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
  });
});

test.describe('a List row as an item’s content', () => {
  const ROW = (headline: string, more = '') => `<tanrei-list-row leading-icon="wifi" headline="${headline}" supporting-text="Connected" ${more}></tanrei-list-row>`;
  /** What the item told its row (LST-48), as the row's container draws it. */
  const frame = (page: P, id: string, n: number) =>
    item(page, id, n).evaluate((el) => {
      const row = el.querySelector('tanrei-list-row') as HTMLElement & { listItemFrame: unknown };
      return row.listItemFrame;
    });

  test('LST-48: the item tells a row that is its direct child what it is — boxed, after a handle, selected, disabled — and again on every change; a row nested deeper stands alone', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        fixture('static', {}, [[ROW('Wi-Fi')], [`<div>${ROW('Nested')}</div>`]]),
        fixture('options', { selection: 'single', label: 'Networks', value: 'a' }, [[ROW('Home'), { value: 'a' }], [ROW('Office'), { value: 'b', disabled: true, leadingRoom: true }]]),
        fixture('reorder', { reorderable: true, label: 'Networks', dragHandleLabel: 'Reorder {label}' }, [[ROW('Home')], [ROW('Office')]]),
      ],
    });
    expect(await frame(page, 'static', 0)).toEqual({ boxed: false, handled: false, selected: false, disabled: false, leadingRoom: true });
    expect(await item(page, 'static', 1).evaluate((el) => (el.querySelector('tanrei-list-row') as any).listItemFrame)).toBeNull();
    expect(await frame(page, 'options', 0)).toEqual({ boxed: true, handled: false, selected: true, disabled: false, leadingRoom: true });
    expect(await frame(page, 'options', 1)).toEqual({ boxed: true, handled: false, selected: false, disabled: true, leadingRoom: true });
    expect(await frame(page, 'reorder', 0)).toEqual({ boxed: false, handled: true, selected: false, disabled: false, leadingRoom: true });
    // Every change is told at once: the item becomes interactive, the selection moves, the list stops being reorderable.
    await page.evaluate(() => {
      document.querySelector('[data-fixture="static"] tanrei-list-item')!.setAttribute('interactive', '');
      (document.querySelector('[data-fixture="options"] tanrei-list') as HTMLElement & { value: string }).value = 'b';
      document.querySelector('[data-fixture="reorder"] tanrei-list')!.removeAttribute('reorderable');
    });
    await expect.poll(() => frame(page, 'static', 0)).toEqual({ boxed: true, handled: false, selected: false, disabled: false, leadingRoom: true });
    await expect.poll(() => frame(page, 'options', 0)).toEqual({ boxed: true, handled: false, selected: false, disabled: false, leadingRoom: true });
    await expect.poll(() => frame(page, 'reorder', 0)).toEqual({ boxed: false, handled: false, selected: false, disabled: false, leadingRoom: true });
    // A row moved out of the item is told that it stands alone.
    await page.evaluate(() => {
      const row = document.querySelector('[data-fixture="static"] tanrei-list-row')!;
      document.querySelector('[data-fixture="static"]')!.append(row);
    });
    await expect.poll(() => page.evaluate(() => (document.querySelector('[data-fixture="static"] > tanrei-list-row') as any).listItemFrame)).toBeNull();
  });

  test('LST-49: an item without a label is named by its row’s headline — its accessible name, its handle, typeahead and announcements — and an action, link or option is described by the row’s other texts', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        fixture('actions', {}, [[ROW('Wi-Fi', 'overline="Network"'), { interactive: true }], [ROW('Bluetooth'), { href: '#bt', target: 'new', targetLabel: 'opens in a new tab' }], [ROW('Display'), { interactive: true, label: 'Screen' }]]),
        fixture('options', { selection: 'single', label: 'Networks' }, [[ROW('Home', 'trailing-text="5 GHz"'), { value: 'a' }], [ROW('Office'), { value: 'b' }]]),
        fixture('reorder', { reorderable: true, label: 'Networks', dragHandleLabel: 'Reorder {label}' }, [[ROW('Home')], [ROW('Office')]]),
      ],
    });
    const box = (n: number) => item(page, 'actions', n).locator('.row.p');
    expect(await box(0).getAttribute('aria-label')).toBe('Wi-Fi');
    expect(await box(0).getAttribute('aria-description')).toBe('Network Connected');
    expect(await box(1).getAttribute('aria-label')).toBe('Bluetooth');
    expect(await box(1).getAttribute('aria-description')).toBe('Connected opens in a new tab');
    // A label wins; the row still describes the item.
    expect(await box(2).getAttribute('aria-label')).toBe('Screen');
    expect(await box(2).getAttribute('aria-description')).toBe('Connected');
    const option = item(page, 'options', 0);
    expect(await option.getAttribute('aria-label')).toBe('Home');
    expect(await option.getAttribute('aria-description')).toBe('Connected 5 GHz');
    expect(await handle(page, 'reorder', 1).getAttribute('label')).toBe('Reorder Office');
    // Typeahead finds the item by the headline.
    await tabTo(page, option);
    await page.keyboard.press('o');
    await expect.poll(() => focused(page)).toBe('Office');
    // A new headline is the item's new name at once.
    await page.evaluate(() => document.querySelector('[data-fixture="actions"] tanrei-list-row')!.setAttribute('headline', 'Wireless'));
    await expect.poll(() => box(0).getAttribute('aria-label')).toBe('Wireless');
  });
});

test.describe('iconSpace', () => {
  const PLAIN = (headline: string, more = '') => `<tanrei-list-row headline="${headline}" ${more}></tanrei-list-row>`;
  const GLYPH = (headline: string) => `<tanrei-list-row leading-icon="wifi" headline="${headline}"></tanrei-list-row>`;
  const AVATAR = (headline: string) => `<tanrei-list-row headline="${headline}"><span slot="leading">MO</span></tanrei-list-row>`;
  const R = (name: string) => `--tanrei-comp-list-row-${name}`;
  /** Where the headline of the row of item n starts, from the item's start edge. */
  const start = async (page: P, id: string, n: number) => (await bounds(item(page, id, n).locator('tanrei-list-row .headline'))).x - (await bounds(item(page, id, n))).x;
  const room = (page: P, id: string, n: number) => item(page, id, n).locator('tanrei-list-row .leading-room');

  test('LST-50: auto keeps a glyph’s room, empty, in a row without a leading part while another item’s row draws a glyph, and none in a list without glyphs; always in every row; never only where a row draws one; a leading slot’s content does not count; decided again on every change; an unknown value is auto, reported', async ({ page }) => {
    const seen = warnings(page);
    const spaced = spec.fixtures.filter((f) => f.id.startsWith('icon-space-'));
    expect(spaced.map((f) => f.id)).toEqual(['icon-space-auto', 'icon-space-always', 'icon-space-never']);
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        ...spaced,
        fixture('plain', {}, [[PLAIN('Apples')], [PLAIN('Bananas')]]),
        fixture('plain-always', { iconSpace: 'always' }, [[PLAIN('Apples')], [PLAIN('Bananas')]]),
        fixture('avatar', {}, [[AVATAR('Mira')], [PLAIN('About')]]),
        fixture('odd', { iconSpace: 'sometimes' } as Fixture['props'], [[GLYPH('Wi-Fi')], [PLAIN('About')]]),
      ],
    });
    const pad = await resolveToken(page, R('container-padding-inline-start'));
    const size = await resolveToken(page, R('leading-icon-size'));
    const gap = await resolveToken(page, R('container-gap'));
    const none = pad;
    const kept = pad + size + gap;
    expect(await list(page, 'icon-space-auto').evaluate((el: any) => el.iconSpace)).toBe('auto');
    // auto and always: About, which draws no glyph, starts its headline where Wi-Fi and Bluetooth start theirs.
    for (const id of ['icon-space-auto', 'icon-space-always']) {
      for (const n of [0, 1, 2]) expect(await start(page, id, n), `${id} ${n}`).toBeCloseTo(kept, 1);
      await expect(room(page, id, 2)).toHaveAttribute('aria-hidden', 'true');
      expect((await bounds(room(page, id, 2))).width).toBeCloseTo(size, 1);
      await expect(room(page, id, 0)).toHaveCount(0);
    }
    // never: About starts at the row's start padding.
    expect(await start(page, 'icon-space-never', 2)).toBeCloseTo(none, 1);
    expect(await start(page, 'icon-space-never', 1)).toBeCloseTo(kept, 1);
    await expect(room(page, 'icon-space-never', 2)).toHaveCount(0);
    // The range is the list: a list whose rows draw no glyph keeps no room (auto), and every row keeps it (always).
    for (const n of [0, 1]) {
      expect(await start(page, 'plain', n)).toBeCloseTo(none, 1);
      expect(await start(page, 'plain-always', n)).toBeCloseTo(kept, 1);
    }
    // An avatar in the leading slot does not count, and its row keeps no room beside it.
    expect(await start(page, 'avatar', 1)).toBeCloseTo(none, 1);
    await expect(room(page, 'avatar', 0)).toHaveCount(0);
    // A value the list does not define is auto, reported.
    expect(await start(page, 'odd', 1)).toBeCloseTo(kept, 1);
    await expect.poll(() => seen.filter((w) => w.includes('iconSpace "sometimes" is not a value the list defines') && w.includes('(LST-50)')).length).toBe(1);
    // Decided again: a glyph given to a row, then taken away; an item with a glyph added; iconSpace changed while shown.
    await item(page, 'plain', 0).locator('tanrei-list-row').evaluate((el) => el.setAttribute('leading-icon', 'wifi'));
    await expect.poll(() => start(page, 'plain', 1)).toBeCloseTo(kept, 1);
    await item(page, 'plain', 0).locator('tanrei-list-row').evaluate((el) => el.removeAttribute('leading-icon'));
    await expect.poll(() => start(page, 'plain', 1)).toBeCloseTo(none, 1);
    await list(page, 'avatar').evaluate((el) => el.insertAdjacentHTML('beforeend', '<tanrei-list-item><tanrei-list-row leading-icon="wifi" headline="Wi-Fi"></tanrei-list-row></tanrei-list-item>'));
    await expect.poll(() => start(page, 'avatar', 1)).toBeCloseTo(kept, 1);
    await expect(room(page, 'avatar', 0)).toHaveCount(0);
    await list(page, 'icon-space-auto').evaluate((el: any) => (el.iconSpace = 'never'));
    await expect.poll(() => start(page, 'icon-space-auto', 2)).toBeCloseTo(none, 1);
    await list(page, 'icon-space-never').evaluate((el) => el.setAttribute('icon-space', 'always'));
    await expect.poll(() => start(page, 'icon-space-never', 2)).toBeCloseTo(kept, 1);
  });

  test('LST-50: the room is kept in every mode of the list — in actions, options and a reorderable list, after the handle', async ({ page }) => {
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        fixture('actions', {}, [[GLYPH('Wi-Fi'), { interactive: true }], [PLAIN('About'), { interactive: true }]]),
        fixture('options', { selection: 'single', label: 'Networks' }, [[GLYPH('Home'), { value: 'a' }], [PLAIN('Office'), { value: 'b' }]]),
        fixture('reorder', { reorderable: true, label: 'Networks', dragHandleLabel: 'Reorder {label}' }, [[GLYPH('Home')], [PLAIN('Office')]]),
      ],
    });
    for (const id of ['actions', 'options', 'reorder']) {
      const glyph = (await bounds(item(page, id, 0).locator('tanrei-list-row .headline'))).x;
      expect((await bounds(item(page, id, 1).locator('tanrei-list-row .headline'))).x, id).toBeCloseTo(glyph, 1);
    }
  });
});

test.describe('accessibility', () => {
  test('LST-51: a small list draws its actions, links and options from the small tokens, never below the target, and gives its size to every List row it holds that sets none, while a row that sets one keeps it; a list that sets none gives none; an unknown size is medium and reported, an added one is drawn from its tokens, a change is drawn at once, and the heights follow the control height', async ({ page, browserName }) => {
    const seen = warnings(page);
    const small = byId('size-small');
    const { size: _, ...unset } = small.props;
    const at = (id: string, size: string | undefined) => ({ ...small, id, props: size === undefined ? unset : { ...unset, size } }) as Fixture;
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [small, at('size-medium', 'medium'), at('size-unset', undefined), at('size-odd', 'huge'), at('size-added', 'roomy')],
    });
    const [height, padBlock, rowOneLine, rowOneLineMedium, pointer] = await Promise.all([
      resolveToken(page, T('container-height-small')),
      resolveToken(page, T('container-padding-block-small')),
      resolveToken(page, '--tanrei-comp-list-row-container-height-one-line-small'),
      resolveToken(page, '--tanrei-comp-list-row-container-height-one-line-medium'),
      resolveToken(page, '--tanrei-sys-target-pointer'),
    ]);
    // The default system's small item: the small step of the control heights, held at the minimum target (36).
    expect(height).toBe(36);
    const heightOf = async (id: string, n: number) => (await bounds(item(page, id, n))).height;
    // An option of plain text is the size's height — in the default system the pointer target, which aliases the
    // minimum; one holding a row is the row's, which takes the list's size.
    expect(await heightOf('size-small', 2)).toBeCloseTo(height, 0);
    expect(await heightOf('size-small', 2)).toBeCloseTo(pointer, 0);
    expect(await css(row(page, 'size-small', 2), 'padding-top')).toBe(`${padBlock}px`);
    expect(await heightOf('size-small', 0)).toBeCloseTo(rowOneLine, 0);
    const listRow = (id: string, n: number) => item(page, id, n).locator('tanrei-list-row');
    expect(await listRow('size-small', 0).evaluate((el: any) => el.drawnSize)).toBe('small');
    // A medium list, set or not: the medium item and row.
    for (const id of ['size-medium', 'size-unset']) {
      expect(await heightOf(id, 2), id).toBeCloseTo(Math.max(await resolveToken(page, T('container-height-medium')), pointer), 0);
      expect(await heightOf(id, 0), id).toBeCloseTo(rowOneLineMedium, 0);
    }
    // No size attribute is written on a list or a row that sets none.
    expect(await list(page, 'size-unset').getAttribute('size')).toBeNull();
    expect(await listRow('size-small', 0).getAttribute('size')).toBeNull();
    // LRW-17: a row's own size wins; given back, it takes the list's again.
    await listRow('size-small', 0).evaluate((el: any) => (el.size = 'medium'));
    await expect.poll(() => heightOf('size-small', 0)).toBeCloseTo(rowOneLineMedium, 0);
    await listRow('size-small', 0).evaluate((el: any) => (el.size = null));
    await expect.poll(() => heightOf('size-small', 0)).toBeCloseTo(rowOneLine, 0);
    // An unknown size is drawn as medium, and a debug build says so.
    expect(await heightOf('size-odd', 2)).toBeCloseTo(await heightOf('size-medium', 2), 0);
    await expect.poll(() => seen.filter((w) => w.includes('LST-51') && w.includes('"huge"')).length).toBe(1);
    // A size a design system adds is drawn from its tokens, the default's where it has none; the rows take it.
    await override(page, { [T('container-height-roomy')]: '64px', '--tanrei-comp-list-row-container-height-one-line-roomy': '80px', '--tanrei-comp-list-row-container-padding-block-roomy': '12px' });
    await expect.poll(() => heightOf('size-added', 2)).toBeCloseTo(64, 0);
    await expect.poll(() => heightOf('size-added', 0)).toBeCloseTo(80, 0);
    // A change is drawn at once, the rows with it; a size removed passes none.
    await list(page, 'size-unset').evaluate((el: any) => (el.size = 'small'));
    await expect.poll(() => heightOf('size-unset', 2)).toBeCloseTo(height, 0);
    await expect.poll(() => heightOf('size-unset', 0)).toBeCloseTo(rowOneLine, 0);
    await list(page, 'size-unset').evaluate((el) => el.removeAttribute('size'));
    await expect.poll(() => heightOf('size-unset', 0)).toBeCloseTo(rowOneLineMedium, 0);
    // The heights follow the system's control height: a small option of plain text is the small token at each.
    for (const height of ['48px', '56px', '']) {
      await override(page, { '--tanrei-dial-control-height': height });
      const step = await resolveToken(page, T('container-height-small'));
      await expect.poll(() => heightOf('size-small', 2), `control height ${height || "40px"}`).toBeCloseTo(step, 0);
    }
    // LST-11: no size is lower than the pointer target for a fine pointer — seen under a layer whose pointer target
    // (48) is taller than the small item, as the default system's (36) is not.
    await override(page, { '--tanrei-sys-target-pointer': '48px' });
    if (await page.evaluate(() => matchMedia('(pointer: fine)').matches)) await expect.poll(() => heightOf('size-small', 2)).toBeGreaterThanOrEqual(48 - 0.5);
    await override(page, { '--tanrei-sys-target-pointer': '' });
    // …and for touch the touch target, under a layer whose touch target is 48.
    if (browserName !== 'chromium') return;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await page.reload();
    await mountFixtures(page, spec, { icons: true, fixtures: [small] });
    await override(page, { '--tanrei-sys-target-touch': '48px' });
    if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) expect(await heightOf('size-small', 2)).toBeGreaterThanOrEqual(48 - 0.5);
  });

  test('no axe violations in light and dark', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      await mountFixtures(page, spec, { theme, icons: true });
      await page.waitForTimeout(300);
      const results = await new AxeBuilder({ page }).include('.stage').analyze();
      expect(results.violations, `${theme}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
  });
});

// ── Items that arrive and leave: LST-41 ──────────────────────────────────────────────────────────────────────────────
// The test is the product: it adds an item of its own and takes one away. Every motion is read with its clock held
// (test/frames.ts), so that each frame is the same moment on any machine and in any engine.

/**
 * What an arrival or a leave is read by in every frame: the edges of each item the test named (`data-name`), the
 * height, width and opacity of the item marked `.marked` — the one that arrives or leaves — and whether it is drawn,
 * the list's edges, and how many items the list holds.
 */
const presence: Probe = (root) => {
  const list = root.querySelector('tanrei-list')!;
  const box = (el: Element) => el.getBoundingClientRect();
  const l = box(list);
  const out: Record<string, number | boolean> = { listTop: l.top, listBottom: l.bottom, listLeft: l.left, listRight: l.right };
  for (const each of list.querySelectorAll<HTMLElement>(':scope > tanrei-list-item[data-name]')) {
    const r = box(each);
    const name = each.dataset.name!;
    Object.assign(out, { [`${name}Top`]: r.top, [`${name}Bottom`]: r.bottom, [`${name}Left`]: r.left, [`${name}Right`]: r.right });
  }
  const marked = list.querySelector<HTMLElement>(':scope > .marked');
  const m = marked ? box(marked) : null;
  Object.assign(out, {
    drawn: !!marked,
    height: m ? m.height : 0,
    width: m ? m.width : 0,
    markedTop: m ? m.top : 0,
    markedBottom: m ? m.bottom : 0,
    markedLeft: m ? m.left : 0,
    markedRight: m ? m.right : 0,
    opacity: marked ? Number(getComputedStyle(marked).opacity) : 0,
    count: list.querySelectorAll(':scope > tanrei-list-item:not([data-leaving])').length,
  });
  // LST-3: the divider before the second item drawn — its top and its opacity.
  const second = list.querySelectorAll(':scope > tanrei-list-item')[1];
  const divider = second?.shadowRoot?.querySelector('.divider');
  if (divider) Object.assign(out, { dividerTop: box(divider).top, dividerOpacity: Number(getComputedStyle(divider).opacity) });
  return out;
};
/** Names the list's items a, b, c… for the probe. */
const nameItems = (page: P, id: string) =>
  list(page, id).evaluate((el) => [...el.querySelectorAll<HTMLElement>(':scope > tanrei-list-item')].forEach((each, n) => (each.dataset.name = 'abcdefgh'[n])));
/** The product adds an item of its own before the item at `at` (at the end past the last), marked for the probe. */
const addAt = (page: P, id: string, at: number) =>
  list(page, id).evaluate((el, at) => {
    const added = Object.assign(document.createElement('tanrei-list-item'), { textContent: 'Source Serif' });
    added.className = 'marked';
    el.insertBefore(added, el.querySelectorAll(':scope > tanrei-list-item:not([data-leaving])')[at] ?? null);
  }, at);
/** The product takes away the item at `at`, marked for the probe (and keeps the element: `window.taken`). */
const takeAway = (page: P, id: string, at: number) =>
  list(page, id).evaluate((el, at) => {
    const gone = el.querySelectorAll<HTMLElement>(':scope > tanrei-list-item:not([data-leaving])')[at]!;
    for (const marked of el.querySelectorAll('.marked')) marked.classList.remove('marked');
    gone.classList.add('marked');
    gone.removeAttribute('data-name');
    (window as unknown as { taken: Element }).taken = gone;
    gone.remove();
  }, at);
const num = (frame: Frame, name: string) => Number(frame.probe[name]);
/** LST-41: the motions of an item's presence, as the sampler held them: [id, the element, duration, curve]. */
const presenceMotions = (seen: Frames) =>
  seen.motions
    .filter((motion) => motion.name.startsWith('list-'))
    .map((motion) => [motion.name, motion.on.split('.')[0], motion.duration, bezierOf(motion.easing).join(' ')] as const)
    .sort((a, b) => a[0].localeCompare(b[0]));

test.describe('items that arrive and leave', () => {
  test.beforeEach(async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id.startsWith('reorderable')) });
  });
  const stage = (page: P, id: string) => page.locator(`[data-fixture="${id}"]`);

  test('LST-41: WHEN the product adds an item to a reorderable column THE list grows it from nothing to its own height over comp.list.motion.resize-duration with resize-easing, the gap below it opening with it, and fades it in over the state motion; the item before it stays, the items after it follow its edge in every frame, the list’s bottom with them', async ({ page }) => {
    const id = 'reorderable-gap';
    await nameItems(page, id);
    const gap = await resolveToken(page, T('gap-small'));
    expect(gap, 'the fixture has a gap').toBeGreaterThan(0);
    const seen = await sampleFrames(stage(page, id), () => addAt(page, id, 1), { probe: presence });
    const [before, rest] = [seen.before, seen.rest];
    const height = num(rest, 'height');
    expect(height, 'an item as tall as its handle').toBeGreaterThanOrEqual((await bounds(handle(page, id, 0))).height - 0.5);
    // It is drawn from the first frame, and grows: its height never falls, and never leaves the way from 0 to its own.
    expect(seen.frames[0]!.probe.drawn).toBe(true);
    expect(num(seen.frames[0]!, 'height')).toBeLessThan(height / 2);
    expectAnimated(seen, 'height', { minSteps: 4 });
    const heights = seen.frames.map((frame) => num(frame, 'height'));
    for (let i = 1; i < heights.length; i++) expect(heights[i]!, `frame ${i}: it does not shrink`).toBeGreaterThanOrEqual(heights[i - 1]! - 0.01);
    // It fades in from transparent.
    expect(num(seen.frames[0]!, 'opacity')).toBeLessThan(0.5);
    expect(rest.probe.opacity).toBe(1);
    expectAnimated(seen, 'opacity', { minSteps: 4 });
    // The item before it stays. The one after it stands below its edge in every frame — never over it, never more than
    // the gap below it — and moves down with it; the item after that and the list's bottom go with it.
    for (const frame of seen.frames) {
      expect(num(frame, 'aTop'), `frame ${frame.index}: the item before it`).toBeCloseTo(num(before, 'aTop'), 1);
      const below = num(frame, 'bTop') - num(frame, 'markedBottom');
      expect(below, `frame ${frame.index}: the next item below its edge`).toBeGreaterThanOrEqual(-0.5);
      expect(below, `frame ${frame.index}: the next item at most the gap below it`).toBeLessThanOrEqual(gap + 0.5);
    }
    expectAnimated(seen, 'bTop', { minSteps: 4 });
    expectAnchored(seen, 'cTop', 'bTop');
    expectAnchored(seen, 'listBottom', 'cBottom');
    expect(num(rest, 'bTop') - num(rest, 'markedBottom'), 'at rest the gap below it').toBeCloseTo(gap, 1);
    expect(num(rest, 'bTop') - num(before, 'bTop'), 'the next item has moved by its height and the gap').toBeCloseTo(height + gap, 1);
    expectNoFlicker(seen);
    // On the tokens: the length on the resize role and the spatial curve, the fade on the state role and curve.
    const [resize, resizeEasing] = [await resolveToken(page, T('motion-resize-duration'), 'duration'), await resolveEasing(page, T('motion-resize-easing'))];
    expect(resize).toBe(await resolveToken(page, '--tanrei-sys-motion-role-resize-large', 'duration'));
    expect(resizeEasing).toBe(await resolveEasing(page, '--tanrei-sys-motion-easing-spatial'));
    const [state, stateEasing] = [await resolveToken(page, T('motion-state-duration'), 'duration'), await resolveEasing(page, T('motion-state-easing'))];
    expect(state).toBe(await resolveToken(page, '--tanrei-sys-motion-role-state-large', 'duration'));
    const curve = (easing: string) => bezierOf(easing).join(' ');
    expect(presenceMotions(seen)).toEqual([
      ['list-item-content', 'div', resize, curve(resizeEasing)],
      ['list-item-fade', 'tanrei-list-item', state, curve(stateEasing)],
      ['list-item-length', 'tanrei-list-item', resize, curve(resizeEasing)],
    ]);
    // At rest nothing of the motion is left on it.
    expect(await motionCount(list(page, id).locator(':scope > .marked'))).toBe(0);
    const leftOver = await list(page, id).evaluate((el) => {
      const added = el.querySelector<HTMLElement>(':scope > .marked')!;
      return [getComputedStyle(added.shadowRoot!.querySelector('.row')!).clipPath, added.hasAttribute('data-leaving'), added.getAttribute('style')];
    });
    expect(leftOver).toEqual(['none', false, null]);
  });

  test('LST-41: WHEN the product takes an item away from a reorderable column THE list fades it out where it was drawn and closes it to nothing over the same motions, the items after it following its edge in every frame, and takes it away at rest, giving back what it set on it', async ({ page }) => {
    const id = 'reorderable-gap';
    await nameItems(page, id);
    const gap = await resolveToken(page, T('gap-small'));
    const height = (await bounds(item(page, id, 1))).height;
    const seen = await sampleFrames(stage(page, id), () => takeAway(page, id, 1), { probe: presence });
    const [before, rest] = [seen.before, seen.rest];
    // Drawn whole in the first frame, where it stood, then closing: its height never rises.
    const drawnFrames = seen.frames.filter((frame) => frame.probe.drawn);
    expect(drawnFrames.length, 'it is drawn while it leaves').toBeGreaterThanOrEqual(4);
    expect(num(seen.frames[0]!, 'height')).toBeGreaterThan(height / 2);
    expect(num(seen.frames[0]!, 'markedTop')).toBeCloseTo(num(before, 'aBottom') + gap, 1);
    expectAnimated(seen, 'height', { minSteps: 4 });
    expectAnimated(seen, 'opacity', { minSteps: 4 });
    const heights = drawnFrames.map((frame) => num(frame, 'height'));
    for (let i = 1; i < heights.length; i++) expect(heights[i]!, `frame ${i}: it does not grow`).toBeLessThanOrEqual(heights[i - 1]! + 0.01);
    expect(num(seen.frames[0]!, 'opacity')).toBeGreaterThan(0.5);
    // The item before it stays; the one after it follows its edge up, never over it and never more than the gap below it.
    for (const frame of drawnFrames) {
      expect(num(frame, 'aTop'), `frame ${frame.index}: the item before it`).toBeCloseTo(num(before, 'aTop'), 1);
      const below = num(frame, 'cTop') - num(frame, 'markedBottom');
      expect(below, `frame ${frame.index}: the next item below its edge`).toBeGreaterThanOrEqual(-0.5);
      expect(below, `frame ${frame.index}: the next item at most the gap below it`).toBeLessThanOrEqual(gap + 0.5);
    }
    expectAnimated(seen, 'cTop', { minSteps: 4 });
    expectAnchored(seen, 'listBottom', 'cBottom');
    // At rest it has gone, the next item stands where it stood, and the element is the product's as it was.
    expect(rest.probe.drawn).toBe(false);
    expect(num(rest, 'cTop')).toBeCloseTo(num(before, 'aBottom') + gap, 1);
    const returned = await page.evaluate(() => {
      const taken = (window as unknown as { taken: HTMLElement }).taken;
      const motions = taken.getAnimations().map((motion) => motion.playState);
      return [taken.isConnected, taken.inert, taken.getAttribute('aria-hidden'), taken.hasAttribute('data-leaving'), taken.getAttribute('style'), motions];
    });
    expect(returned).toEqual([false, false, null, false, null, []]);
  });

  test('LST-41: THE list changes what it exposes at once — an item that arrives is in the list, counted, from the change; one that leaves is hidden, inert and out of the count while it is drawn; focus on a handle taken away goes to the handle in its place (LST-46) — and the list has no axe violations mid-motion', async ({ page }) => {
    const id = 'reorderable';
    /** Holds every motion of the list's items halfway, so that what is read is read mid-motion. */
    const hold = () =>
      list(page, id).evaluate((el) => {
        for (const each of el.querySelectorAll('tanrei-list-item'))
          for (const animation of [...each.getAnimations(), ...(each.shadowRoot?.querySelector('.row')?.getAnimations() ?? [])]) {
            animation.pause();
            animation.currentTime = Number(animation.effect!.getComputedTiming().activeDuration) / 2;
          }
      });
    /** The height of the item at `n` among those drawn, and that of the first. */
    const heights = (n: number) => list(page, id).evaluate((el, n) => [...el.querySelectorAll(':scope > tanrei-list-item')].map((each) => each.getBoundingClientRect().height).filter((_, at) => at === 0 || at === n), n);
    const release = () =>
      list(page, id).evaluate((el) => {
        for (const each of el.querySelectorAll('tanrei-list-item')) for (const animation of [...each.getAnimations(), ...(each.shadowRoot?.querySelector('.row')?.getAnimations() ?? [])]) animation.play();
      });
    // Arrives: in the tree, counted and placed in the task of the change.
    const now = await list(page, id).evaluate(async (el) => {
      const added = Object.assign(document.createElement('tanrei-list-item'), { textContent: 'Source Serif' });
      el.insertBefore(added, el.children[1]!);
      // The first frame drawn after the change: its motion has begun, and what the list exposes is already the new.
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const items = [...el.querySelectorAll(':scope > tanrei-list-item')];
      return { places: items.map((each) => `${each.getAttribute('aria-posinset')}/${each.getAttribute('aria-setsize')}`), role: added.getAttribute('role') };
    });
    expect(now).toEqual({ places: ['1/4', '2/4', '3/4', '4/4'], role: 'listitem' });
    await hold();
    const [whole, growing] = await heights(1);
    expect(growing, 'it is partway in').toBeGreaterThan(0.5);
    expect(growing, 'it is partway in').toBeLessThan(whole! - 0.5);
    await expect(list(page, id).getByRole('listitem')).toHaveCount(4);
    await expect(list(page, id).getByRole('button', { name: 'Reorder Source Serif' })).toHaveCount(1);
    await release();
    await motionEnded(list(page, id));
    // Leaves: with focus on its handle. Focus goes to the handle in its place, and the item that leaves is drawn,
    // hidden from assistive technology, inert and out of the count.
    await tabTo(page, handle(page, id, 1));
    const gone = await list(page, id).evaluate(async (el) => {
      const leaving = el.querySelectorAll(':scope > tanrei-list-item')[1] as HTMLElement & { updateComplete: Promise<unknown> };
      leaving.remove();
      await new Promise((resolve) => queueMicrotask(() => resolve(null)));
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const items = [...el.querySelectorAll(':scope > tanrei-list-item:not([data-leaving])')];
      return {
        drawn: leaving.isConnected && leaving.getBoundingClientRect().height > 0,
        marks: [leaving.getAttribute('data-leaving'), leaving.inert, leaving.getAttribute('aria-hidden')],
        places: items.map((each) => `${each.getAttribute('aria-posinset')}/${each.getAttribute('aria-setsize')}`),
      };
    });
    expect(gone).toEqual({ drawn: true, marks: ['', true, 'true'], places: ['1/3', '2/3', '3/3'] });
    await expect.poll(() => focused(page)).toBe('Noto Sans JP:handle');
    await hold();
    const [full, closing] = await heights(1);
    expect(closing, 'it is partway out').toBeGreaterThan(0.5);
    expect(closing, 'it is partway out').toBeLessThan(full! - 0.5);
    await expect(list(page, id).getByRole('listitem')).toHaveCount(3);
    await expect(list(page, id).getByRole('button', { name: 'Reorder Source Serif' })).toHaveCount(0);
    expect(await list(page, id).evaluate((el) => el.querySelectorAll(':scope > tanrei-list-item').length), 'the item that leaves is still drawn').toBe(4);
    const results = await new AxeBuilder({ page }).include(`[data-fixture="${id}"]`).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
    await release();
    await motionEnded(list(page, id));
    expect(await list(page, id).evaluate((el) => el.querySelectorAll(':scope > tanrei-list-item').length), 'and gone at rest').toBe(3);
    expect(await focused(page)).toBe('Noto Sans JP:handle');
    expect(await announced(page, id)).toBe('');
  });

  test('LST-41: a change that comes while an item arrives or leaves takes it on from what is drawn — taken away halfway in, it leaves from the height then drawn; given back halfway out, it grows back from it and is an item again at once', async ({ page }) => {
    const id = 'reorderable';
    const [whole, midway, from, leaving] = await list(page, id).evaluate(async (el) => {
      const added = Object.assign(document.createElement('tanrei-list-item'), { textContent: 'Source Serif' }) as HTMLElement & { updateComplete: Promise<unknown> };
      const full = (el.querySelector(':scope > tanrei-list-item') as HTMLElement).getBoundingClientRect().height;
      el.insertBefore(added, el.children[1]!);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const motions = [...added.getAnimations(), ...added.shadowRoot!.querySelector('.row')!.getAnimations()];
      for (const motion of motions) {
        motion.pause();
        motion.currentTime = Number(motion.effect!.getComputedTiming().activeDuration) / 2;
      }
      const half = added.getBoundingClientRect().height;
      added.remove();
      await new Promise((resolve) => queueMicrotask(() => resolve(null)));
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      return [full, half, added.getBoundingClientRect().height, added.getAttribute('data-leaving')] as const;
    });
    expect(midway, 'the item is partway in').toBeGreaterThan(0.5);
    expect(midway).toBeLessThan(whole - 0.5);
    expect(from, 'it leaves from the height drawn').toBeCloseTo(midway, 1);
    expect(leaving).toBe('');
    await motionEnded(list(page, id));
    expect(await order(page, id)).toEqual(NAMES);
    // Given back while it leaves.
    const back = await list(page, id).evaluate(async (el) => {
      const taken = el.querySelectorAll<HTMLElement>(':scope > tanrei-list-item')[1]!;
      const next = taken.nextElementSibling;
      taken.remove();
      await new Promise((resolve) => queueMicrotask(() => resolve(null)));
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const motions = [...taken.getAnimations(), ...taken.shadowRoot!.querySelector('.row')!.getAnimations()];
      for (const motion of motions) {
        motion.pause();
        motion.currentTime = Number(motion.effect!.getComputedTiming().activeDuration) / 2;
      }
      const half = taken.getBoundingClientRect().height;
      el.insertBefore(taken, next);
      await new Promise((resolve) => queueMicrotask(() => resolve(null)));
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      return {
        half,
        again: taken.getBoundingClientRect().height,
        marks: [taken.getAttribute('data-leaving'), taken.inert, taken.getAttribute('aria-hidden')],
        count: el.querySelectorAll(':scope > tanrei-list-item').length,
        size: el.querySelector(':scope > tanrei-list-item')!.getAttribute('aria-setsize'),
      };
    });
    expect(back.half).toBeGreaterThan(0.5);
    expect(back.again, 'it grows back from the height drawn').toBeCloseTo(back.half, 1);
    expect(back).toMatchObject({ marks: [null, false, null], count: 3, size: '3' });
    await motionEnded(list(page, id));
    expect(await order(page, id)).toEqual(NAMES);
    expect((await bounds(item(page, id, 1))).height).toBeCloseTo((await bounds(item(page, id, 0))).height, 1);
  });

  test('LST-41: in a line the item grows along the line — its width — and the items after it follow; in a wrapping list an item fades in and out at its place while the items after it move to their new places', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('line', { ...WORDS, orientation: 'horizontal', gap: 'small' }, [['One'], ['Two'], ['Three']]), byId('reorderable-wrap')] });
    await nameItems(page, 'line');
    const line = await sampleFrames(stage(page, 'line'), () => addAt(page, 'line', 1), { probe: presence });
    expectAnimated(line, 'width', { minSteps: 4 });
    expect(num(line.frames[0]!, 'width')).toBeLessThan(num(line.rest, 'width') / 2);
    for (const frame of line.frames) {
      expect(num(frame, 'aLeft'), `frame ${frame.index}: the item before it`).toBeCloseTo(num(line.before, 'aLeft'), 1);
      expect(num(frame, 'height'), `frame ${frame.index}: as tall as the line`).toBeCloseTo(num(line.rest, 'height'), 1);
      expect(num(frame, 'bLeft') - num(frame, 'markedRight'), `frame ${frame.index}: the next item beyond its edge`).toBeGreaterThanOrEqual(-0.5);
    }
    expectAnimated(line, 'bLeft', { minSteps: 4 });
    expectAnchored(line, 'cLeft', 'bLeft');
    expectNoFlicker(line);
    // A wrapping list: the new item is whole at its place from the first frame and fades in; the items after it move.
    const id = 'reorderable-wrap';
    await list(page, id).evaluate((el) => (el.style.inlineSize = '300px'));
    await nameItems(page, id);
    const wrap = await sampleFrames(stage(page, id), () => addAt(page, id, 1), { probe: presence });
    for (const frame of wrap.frames) {
      expect(num(frame, 'width'), `frame ${frame.index}: whole`).toBeCloseTo(num(wrap.rest, 'width'), 1);
      expect(num(frame, 'markedLeft'), `frame ${frame.index}: at its place`).toBeCloseTo(num(wrap.rest, 'markedLeft'), 1);
    }
    expect(num(wrap.frames[0]!, 'opacity')).toBeLessThan(0.5);
    expectAnimated(wrap, 'opacity', { minSteps: 4 });
    expectAnimated(wrap, 'bLeft', { minSteps: 4 });
    expect(presenceMotions(wrap).map(([name]) => name)).toEqual(['list-item-fade']);
    // Taken away: it fades out at the box it was drawn in, outside the flow, while the items after it move into place.
    const placed = await bounds(item(page, id, 2));
    const out = await sampleFrames(stage(page, id), () => takeAway(page, id, 2), { probe: presence });
    const drawnFrames = out.frames.filter((frame) => frame.probe.drawn);
    expect(drawnFrames.length).toBeGreaterThanOrEqual(4);
    for (const frame of drawnFrames) {
      expect(num(frame, 'markedLeft'), `frame ${frame.index}: where it was drawn`).toBeCloseTo(placed.x, 0);
      expect(num(frame, 'markedTop'), `frame ${frame.index}: where it was drawn`).toBeCloseTo(placed.y, 0);
    }
    expectAnimated(out, 'opacity', { minSteps: 4 });
    expectAnimated(out, 'cLeft', { minSteps: 4 });
    expect(out.rest.probe.drawn).toBe(false);
    expect(num(out.rest, 'cLeft'), 'the next item takes its place').toBeCloseTo(placed.x, 0);
    expect(num(out.rest, 'cTop')).toBeCloseTo(placed.y, 0);
  });

  test('LST-41, LST-3: a divider that comes or goes with the first item fades with it, and is never drawn outside the list', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('lined', { ...WORDS, dividers: true }, [['One'], ['Two'], ['Three']])] });
    const outside = (seen: Frames) => seen.frames.filter((frame) => frame.probe.dividerTop !== undefined && num(frame, 'dividerOpacity') > 0.05 && num(frame, 'dividerTop') < num(frame, 'listTop') - 0.5).map((frame) => frame.index);
    const arriving = await sampleFrames(stage(page, 'lined'), () => addAt(page, 'lined', 0), { probe: presence });
    expect(num(arriving.frames[0]!, 'dividerOpacity')).toBeLessThan(0.5);
    expectAnimated(arriving, 'dividerOpacity', { minSteps: 4 });
    expect(outside(arriving), 'frames with a divider drawn above the list').toEqual([]);
    const leaving = await sampleFrames(stage(page, 'lined'), () => takeAway(page, 'lined', 0), { probe: presence });
    expect(num(leaving.frames[0]!, 'dividerOpacity')).toBeGreaterThan(0.5);
    expectAnimated(leaving, 'dividerOpacity', { minSteps: 4 });
    expect(outside(leaving), 'frames with a divider drawn above the list').toEqual([]);
    await motionEnded(list(page, 'lined'));
    await expect(item(page, 'lined', 0).locator('.divider')).toHaveCount(0);
    await expect(item(page, 'lined', 1).locator('.divider')).toHaveCount(1);
  });

  test('LST-41, LST-42: WHERE motion is reduced, while the list draws its first frames, when it becomes reorderable and when an item is lifted THE list adds or takes away an item at once', async ({ page }) => {
    const id = 'reorderable';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const added = await sampleFrames(stage(page, id), () => addAt(page, id, 1), { probe: presence });
    expectFirstFrameAtRest(added);
    expect(presenceMotions(added)).toEqual([]);
    const taken = await sampleFrames(stage(page, id), () => takeAway(page, id, 1), { probe: presence });
    expectFirstFrameAtRest(taken);
    expect(taken.frames[0]!.probe.drawn).toBe(false);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // A list that becomes reorderable, and is given an item before it has drawn itself so; and a list drawn for the
    // first time, given an item in its first frames.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('plain', { label: 'Typefaces' }, [['Inter'], ['Noto Sans JP']])] });
    const atOnce = await list(page, 'plain').evaluate(async (el) => {
      const give = async (to: Element) => {
        const added = Object.assign(document.createElement('tanrei-list-item'), { textContent: 'Source Serif' });
        to.append(added);
        await new Promise((resolve) => queueMicrotask(() => resolve(null)));
        await (added as unknown as { updateComplete: Promise<unknown> }).updateComplete;
        // The motions of its arrival, by name: none.
        return added.getAnimations().map((motion) => motion.id);
      };
      Object.assign(el, { reorderable: true });
      await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const becoming = await give(el);
      const fresh = document.createElement('tanrei-list');
      Object.assign(fresh, { reorderable: true, label: 'More' });
      fresh.append(Object.assign(document.createElement('tanrei-list-item'), { textContent: 'Inter' }));
      el.after(fresh);
      await (fresh as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const first = await give(fresh);
      return [becoming, first];
    });
    expect(atOnce, 'no motion of its arrival').toEqual([[], []]);
    // An item lifted while another arrives: every place is read at rest.
    await mountFixtures(page, spec, { icons: true, fixtures: [byId(id)] });
    await addAt(page, id, 3);
    await tabTo(page, handle(page, id, 0));
    await page.keyboard.press('Space');
    // Its arrival is over at once: no motion of it is left, and it is drawn whole.
    const arrival = await list(page, id).evaluate((el) => {
      const marked = el.querySelector<HTMLElement>(':scope > .marked')!;
      return { motions: marked.getAnimations().map((motion) => motion.id), opacity: getComputedStyle(marked).opacity };
    });
    expect(arrival, 'drawn whole at once').toEqual({ motions: [], opacity: '1' });
    await page.keyboard.press('Escape');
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
