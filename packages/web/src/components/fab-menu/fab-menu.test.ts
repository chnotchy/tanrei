// <tanrei-fab-menu>, driven by specs/fab-menu.spec.json: a test's title cites each behaviour id it checks, every
// fixture has a baseline, and every state, size and choice of kind is read back from the tokens — never from a number
// written here. The FAB menu lives in the m3-like layer: its fixtures are drawn under m3-like (the harness draws a
// component that lives in a layer under that layer's system), and a choice of kind another system makes is read under a
// product on that system that includes the FAB menu from m3-like (`includingSystem`), as acme does.
// FBM-28: the product's ARIA on the host is tested with every other control's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type Fixture, type FixtureItem, acmeSystemCss, iconFaceArrives, includingSystem, loadSpec, mountFixtures, resolveColor, resolveToken, tab, tabTo, withoutIconFont, rootTokens, warnings } from '../../../test/harness.js';
import { pressHoldAsRun } from '../../../test/harsh.js';
import { transitionsRun, watchTransitions } from '../../../test/transitions.js';
import { expectFromNextFrame, motionCount, motionEnded } from '../../../test/motions.js';
import { mirroring, mirroringAfterDirection } from '../../../test/mirror-word.js';
import { entrances, expectDrawnFromFirstFrame, loadOpen, mountOpenAgain } from '../../../test/mounted-open.js';
import { bezierOf, expectAppearStart, expectExitEnd, expectTurnedAlone, turnHeld } from '../../../test/appear.js';
import { type Flicker, type Frame, type Frames, type Probe, expectAnimated, expectNoFlicker, sampleFrames } from '../../../test/frames.js';
import { expectBaseline } from '../../../test/baseline.js';
import { controlledElements, controlledInTree } from '../../../test/controlled-list.js';
import { CONTROL_HEIGHTS, atControlHeight } from '../../../test/control-height.js';

const spec = loadSpec('fab-menu');
type P = Page;
const T = (name: string) => `--tanrei-comp-fab-menu-${name}`;
const host = (page: P, id: string) => page.locator(`[data-fixture="${id}"] tanrei-fab-menu`);
const toggle = (page: P, id: string) => host(page, id).locator('button.toggle');
const list = (page: P, id: string) => host(page, id).locator('.list');
const item = (page: P, id: string, label: string) => host(page, id).locator(`tanrei-fab-menu-item[label="${label}"]`);
const box = (page: P, id: string, label: string) => item(page, id, label).locator('.container');
const bounds = async (locator: Locator) => (await locator.boundingBox())!;
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const cssOf = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? undefined).getPropertyValue(p as string), [property, pseudo ?? null] as const);
const override = (page: P, vars: Record<string, string>) => rootTokens(page, vars);
/** The shadow a `shadow` token resolves to, as the browser serializes a box-shadow. */
const resolveShadow = (page: P, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;box-shadow:var(${n})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).boxShadow;
    probe.remove();
    return value;
  }, name);
/** An easing token as the browser computes it on a real property. */
const easing = (page: P, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.transitionTimingFunction = `var(${n})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).transitionTimingFunction;
    probe.remove();
    return value;
  }, name);
/** Chromium and Firefox serialize a family with spaces in quotes, WebKit without. */
const familyToken = (page: P, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('span');
    probe.style.fontFamily = `var(${n})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).fontFamily.replaceAll('"', '');
    probe.remove();
    return value;
  }, name);

const ITEMS = spec.fixtures[0].items!;
/** A test's own FAB menu: the real overlay (not in place), the spec's three items, the add glyph. */
const fixture = (id: string, props: Fixture['props'] = {}, items = ITEMS): Fixture => ({ id, props: { label: 'Create', inline: false, ...props }, slots: { icon: 'add' }, items });
const labelled = (...labels: string[]) => labels.map((label) => ({ kind: 'item', props: { label, icon: 'star' } }));

/**
 * FBM-19: what each item draws in a frame and where it is laid out and placed — its `.appear` box's opacity, scale on
 * each axis, translation and origin (`o0`, `sx0`, `sy0`, `tx0`, `ty0`, `origin0` for the first item, and so on), its
 * host's box as laid out (`top0`, `left0`, `width0`, `height0`: the host is never scaled), the drawn box's left and right
 * edges (`start0`, `end0`), and the insets the placement wrote on the list. Self-contained: it is sent as its source.
 */
const itemsProbe: Probe = (root) => {
  const seen: Record<string, number | string> = {};
  const list = root.shadowRoot!.querySelector('.list') as HTMLElement;
  Object.assign(seen, { bottom: list.style.bottom, left: list.style.left, right: list.style.right });
  Array.from(root.querySelectorAll('tanrei-fab-menu-item')).forEach((each, i) => {
    const motion = each.shadowRoot!.querySelector('.appear') as HTMLElement;
    const style = getComputedStyle(motion);
    const [sx = '1', sy = sx] = style.scale === 'none' ? [] : style.scale.split(' ');
    const [tx = '0px', ty = '0px'] = style.translate === 'none' ? [] : style.translate.split(' ');
    const laid = each.getBoundingClientRect();
    const drawn = motion.getBoundingClientRect();
    Object.assign(seen, {
      [`o${i}`]: Number(style.opacity),
      [`sx${i}`]: Number(sx),
      [`sy${i}`]: Number(sy),
      [`tx${i}`]: Number.parseFloat(tx),
      [`ty${i}`]: Number.parseFloat(ty),
      [`origin${i}`]: style.transformOrigin,
      [`top${i}`]: laid.top,
      [`left${i}`]: laid.left,
      [`width${i}`]: laid.width,
      [`height${i}`]: laid.height,
      [`start${i}`]: drawn.left,
      [`end${i}`]: drawn.right,
    });
  });
  return seen;
};
/**
 * Two color fades run beside the items' appearance: the toggle's turn (FBM-19) and the first item's focused color,
 * which comes as the menu opens (FBM-13) and goes as it closes (FBM-21). Chromium and WebKit draw their frames as
 * `oklab()` and their ends as `rgb()` or `color(srgb …)`, and `expectNoFlicker` compares the channels of the two forms
 * as if they were one space, which reads the fade as leaving its way or ending in a jump. Those findings — a background
 * color of the toggle or of the first item's container, with an `oklab()` frame among its values — are left out.
 */
const focusFade = (flicker: Flicker) =>
  flicker.property === 'background-color' &&
  /^tanrei-fab-menu:0(>button#toggle:0|\/tanrei-fab-menu-item:0>div:0\/div:0)$/.test(flicker.key) &&
  flicker.values.some((value) => String(value).startsWith('oklab('));
/** One item's frame as test/appear.ts reads a surface's: its opacity and its scale on each axis. */
const itemFrame = (frame: Frame, i: number): Frame => ({ ...frame, probe: { opacity: frame.probe[`o${i}`]!, sx: frame.probe[`sx${i}`]!, sy: frame.probe[`sy${i}`]! } });
const itemFrames = (seen: Frames, i: number): Frames => ({ ...seen, before: itemFrame(seen.before, i), frames: seen.frames.map((frame) => itemFrame(frame, i)), rest: itemFrame(seen.rest, i) });

/**
 * The product's side, as the docs write it: it sets open from toggle and to false from close. Everything the element
 * and its items emit is logged in order, in the page.
 */
async function wire(page: P, { product = true }: { product?: boolean } = {}) {
  await page.evaluate((drive) => {
    const log: string[] = ((window as any).log = []);
    for (const el of document.querySelectorAll('tanrei-fab-menu')) {
      const menu = el as HTMLElement & { open: boolean };
      // The element's toggle is a CustomEvent with { open }, not the platform's ToggleEvent the DOM types give the name.
      menu.addEventListener('toggle', (e) => {
        log.push(`toggle:${(e as Event as CustomEvent).detail.open}`);
        if (drive) menu.open = (e as Event as CustomEvent).detail.open;
      });
      menu.addEventListener('close', (e) => {
        log.push(`close:${(e as CustomEvent).detail.reason}`);
        if (drive) menu.open = false;
      });
      // A click that reaches the element is an item's: the toggle's stops at the shadow root.
      menu.addEventListener('click', (e) => log.push(`host-click:${(e.target as Element).getAttribute('label') ?? (e.target as Element).localName}`));
      for (const it of menu.querySelectorAll('tanrei-fab-menu-item')) it.addEventListener('click', () => log.push(`item:${it.getAttribute('label')}`));
    }
  }, product);
}
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
const shown = (page: P, id: string) => list(page, id).evaluate((el) => el.matches(':popover-open'));
/** The element focus is on, through shadow roots: `button.toggle`, `item[Folder]`, `button#after`. */
const focused = (page: P) =>
  page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (!active) return null;
    if (active.localName === 'tanrei-fab-menu-item') return `item[${active.getAttribute('label')}]`;
    return `${active.localName}${active.id ? `#${active.id}` : active.classList.length ? `.${active.classList[0]}` : ''}`;
  });
/** Buttons before and after the stages, for focus that goes on (FBM-15) and presses outside (FBM-14). */
const surround = (page: P) =>
  page.evaluate(() => {
    const main = document.querySelector('main')!;
    const make = (id: string) => {
      const button = document.createElement('button');
      button.id = id;
      button.textContent = id;
      button.addEventListener('click', () => ((window as any).log ??= []).push(`page:${id}`));
      return button;
    };
    main.prepend(make('before'));
    main.append(make('after'));
  });

test.describe('behavior', () => {
  // Building the acme fixture system, and the products that include the FAB menu, takes longer than a test's budget on a
  // busy machine: once per worker, up front.
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    await acmeSystemCss();
    await includingSystem('tanrei', 'fab-menu', 'm3-like');
    await includingSystem('cupertino', 'fab-menu', 'm3-like');
  });

  test('FBM-1: pointer, Enter and Space on the toggle emit toggle once with the opposite of open; Down and Up Arrow ask to open a closed menu; the product opens it', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await toggle(page, 'menu').click();
    expect(await log(page)).toEqual(['toggle:true']);
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    // A press on the toggle while open is the toggle's, not a press outside (FBM-15): no close.
    await toggle(page, 'menu').click();
    expect(await log(page)).toEqual(['toggle:true', 'toggle:false']);
    await expect.poll(() => shown(page, 'menu')).toBe(false);

    // The keys, on a FAB menu whose product only listens: each asks once.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('asks')] });
    await wire(page, { product: false });
    await toggle(page, 'asks').focus();
    for (const key of ['Enter', 'Space', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key);
    expect(await log(page)).toEqual(['toggle:true', 'toggle:true', 'toggle:true', 'toggle:true']);
    await host(page, 'asks').evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    await toggle(page, 'asks').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown'); // open already: nothing to ask
    await page.keyboard.press('ArrowUp');
    expect(await log(page)).toEqual(['toggle:true', 'toggle:true', 'toggle:true', 'toggle:true', 'toggle:false']);
    // The arrows do not scroll the page.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('FBM-2: a disabled FAB menu emits no toggle or close, takes no focus, exposes disabled, and is drawn closed with no items whatever open says', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('off', { disabled: true, open: true }), fixture('closed')] });
    await wire(page);
    await toggle(page, 'off').click({ force: true });
    await toggle(page, 'off').evaluate((el) => (el as HTMLElement).click());
    await host(page, 'off').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await page.mouse.click(2, 2);
    expect(await log(page)).toEqual([]);
    await expect(toggle(page, 'off')).toBeDisabled();
    await expect(host(page, 'off').getByRole('button', { name: 'Create', disabled: true })).toHaveCount(1);
    expect(await focused(page)).not.toBe('button#toggle');
    expect(await shown(page, 'off')).toBe(false);
    await expect(toggle(page, 'off')).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle(page, 'off')).not.toHaveClass(/open/);
    expect(await cssOf(toggle(page, 'off'), 'border-top-left-radius')).toBe(await cssOf(toggle(page, 'closed'), 'border-top-left-radius'));
    // Enabled again, open as it was: the items are presented.
    await host(page, 'off').evaluate((el) => ((el as HTMLElement & { disabled: boolean }).disabled = false));
    await expect.poll(() => shown(page, 'off')).toBe(true);
  });

  test('FBM-3: under acme, the toggle closed and open and each item render their own state from their own parts — pressed over focused over hovered; pointer focus is not focused', async ({ page }) => {
    test.setTimeout(120_000);
    await mountFixtures(page, spec, { icons: true, system: 'acme', systemCss: await acmeSystemCss() });
    const bg = (locator: Locator) => () => cssOf(locator, 'background-color');
    const colors = async (part: string) => Promise.all(['', 'hovered-', 'focused-', 'pressed-'].map((s) => resolveColor(page, T(`filled-${s}${part}`))));
    const [rest, hovered, focusedColor, pressed] = await colors('container-color');
    expect(new Set([rest, hovered, focusedColor, pressed]).size).toBe(4);

    // The closed toggle.
    const closed = toggle(page, 'filled-closed');
    await closed.hover();
    await expect.poll(bg(closed)).toBe(hovered);
    await page.mouse.down(); // hovered AND pressed: pressed wins
    await expect.poll(bg(closed)).toBe(pressed);
    await page.mouse.up();
    await page.mouse.move(1, 1);
    // Focus the pointer gave is not the focused state.
    await expect.poll(bg(closed)).toBe(rest);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await tabTo(page, closed);
    await expect.poll(bg(closed)).toBe(focusedColor);
    await closed.hover(); // hovered AND focused: focused wins
    await expect.poll(bg(closed)).toBe(focusedColor);
    await expect.poll(() => cssOf(closed, 'color')).toBe(await resolveColor(page, T('filled-focused-icon-color')));

    // The open toggle, from its open parts.
    const [openRest, openHovered] = await colors('open-container-color').then((c) => [c[0], c[1]]);
    const open = toggle(page, 'filled-open');
    expect(await bg(open)()).toBe(openRest);
    await open.hover();
    await expect.poll(bg(open)).toBe(openHovered);

    // An item, from the item parts: hovered; pressed over hovered; then the real overlay opened from the keyboard.
    const [itemRest, itemHovered, itemFocused, itemPressed] = await colors('item-container-color');
    expect(new Set([itemRest, itemHovered, itemFocused, itemPressed]).size).toBe(4);
    const folder = box(page, 'filled-open', 'Folder');
    await folder.hover();
    await expect.poll(bg(folder)).toBe(itemHovered);
    await expect.poll(() => cssOf(folder, 'color')).toBe(await resolveColor(page, T('filled-hovered-item-label-color')));
    expect(await bg(box(page, 'filled-open', 'Upload'))()).toBe(itemRest);
    await page.mouse.down();
    await expect.poll(bg(folder)).toBe(itemPressed);
    // Leaving before the release: no activation, and the pointer's focus is not the focused state.
    await page.mouse.move(1, 1);
    await page.mouse.up();
    await expect.poll(bg(folder)).toBe(itemRest);

    await mountFixtures(page, spec, { icons: true, system: 'acme', systemCss: await acmeSystemCss(), fixtures: [fixture('real')] });
    await wire(page);
    await tabTo(page, toggle(page, 'real'));
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('item[Document]');
    const doc = box(page, 'real', 'Document');
    await expect.poll(bg(doc)).toBe(itemFocused);
    await doc.hover(); // focused over hovered
    await expect.poll(bg(doc)).toBe(itemFocused);
    await page.keyboard.down('Space'); // pressed over both, until the key comes up
    await expect.poll(bg(doc)).toBe(itemPressed);
    await page.keyboard.up('Space');
  });

  test('FBM-4: keyboard focus shows the ring around the toggle or the item that has it, at once; pointer focus does not', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await surround(page);
    // Opened by the pointer: the first item has focus, and no ring.
    await toggle(page, 'menu').click();
    await expect.poll(() => focused(page)).toBe('item[Document]');
    expect(await cssOf(box(page, 'menu', 'Document'), 'outline-style')).toBe('none');
    expect(await cssOf(toggle(page, 'menu'), 'outline-style')).toBe('none');
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('button#toggle');

    await page.locator('#before').focus();
    await tabTo(page, toggle(page, 'menu'));
    const ring = async (locator: Locator) => ({
      style: await cssOf(locator, 'outline-style'),
      width: await cssOf(locator, 'outline-width'),
      offset: await cssOf(locator, 'outline-offset'),
      animated: (await cssOf(locator, 'transition-property')).includes('outline'),
    });
    const expected = { style: 'solid', width: `${await resolveToken(page, '--tanrei-sys-focus-outer-width')}px`, offset: `${await resolveToken(page, '--tanrei-sys-focus-offset')}px`, animated: false };
    expect(await ring(toggle(page, 'menu'))).toEqual(expected);
    // Opened from the keyboard: the item has the ring, around its own shape, and the toggle has none.
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('item[Document]');
    expect(await ring(box(page, 'menu', 'Document'))).toEqual(expected);
    expect(await cssOf(box(page, 'menu', 'Document'), 'border-top-left-radius', '::after')).not.toBe('0px');
    expect(await cssOf(toggle(page, 'menu'), 'outline-style')).toBe('none');
    expect(await cssOf(box(page, 'menu', 'Folder'), 'outline-style')).toBe('none');
  });

  test('FBM-5: the small toggle’s hit area meets the target on both axes without changing its size; each item is at least the target tall and its whole container is its hit area', async ({ page }) => {
    // Two stages, both inside the window, so the pointer reaches them.
    await mountFixtures(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === 'small-closed' || f.id === 'filled-open') });
    const pointer = await resolveToken(page, '--tanrei-sys-target-pointer');
    const small = await resolveToken(page, T('container-size-small'));
    expect(small).toBeLessThan(pointer);
    const square = await bounds(toggle(page, 'small-closed'));
    expect([square.width, square.height]).toEqual([small, small]);
    const hit = await toggle(page, 'small-closed').evaluate((el) => {
      const r = getComputedStyle(el, '::before');
      return [Number.parseFloat(r.width), Number.parseFloat(r.height)];
    });
    expect(Math.min(...hit)).toBeGreaterThanOrEqual(pointer);
    // A press just outside the square, inside the target, on every side, is the toggle's.
    await wire(page, { product: false });
    const [cx, cy, d] = [square.x + square.width / 2, square.y + square.height / 2, (pointer - small) / 4];
    for (const [x, y] of [[cx, square.y - d], [cx, square.y + square.height + d], [square.x - d, cy], [square.x + square.width + d, cy]]) await page.mouse.click(x, y);
    expect(await log(page)).toEqual(['toggle:true', 'toggle:true', 'toggle:true', 'toggle:true']);

    // The items: at least item.height and the target tall; every point of the container is the item's.
    const height = await resolveToken(page, T('item-height'));
    for (const label of ['Document', 'Folder', 'Upload']) {
      const b = await bounds(box(page, 'filled-open', label));
      expect(b.height, label).toBeGreaterThanOrEqual(Math.max(height, pointer));
      const hits = await page.evaluate(
        ([points]) => points.map(([x, y]) => (document.elementFromPoint(x, y) as Element | null)?.getAttribute('label') ?? null),
        [[[b.x + 1, b.y + 1], [b.x + b.width - 1, b.y + b.height - 1], [b.x + b.width / 2, b.y + b.height / 2]]] as const,
      );
      expect(hits, label).toEqual([label, label, label]);
    }
  });

  test('FBM-5: a coarse pointer extends the toggle’s hit area to sys.target.touch and keeps each item at least that tall', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can emulate a coarse pointer (touch emulation over CDP)');
    await mountFixtures(page, spec, { icons: true });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const touch = await resolveToken(page, '--tanrei-sys-target-touch');
    const hit = await toggle(page, 'small-closed').evaluate((el) => {
      const r = getComputedStyle(el, '::before');
      return [Number.parseFloat(r.width), Number.parseFloat(r.height)];
    });
    expect(hit).toEqual([touch, touch]);
    expect((await bounds(box(page, 'filled-open', 'Folder'))).height).toBeGreaterThanOrEqual(Math.max(touch, await resolveToken(page, T('item-height'))));
  });

  test('FBM-29: at control height 32, 36 and 40, the minimum no higher, an open item of a product on the default system that includes the FAB menu is that tall under a fine pointer, as tall as a menu item; under m3-like, whose item height is its own, an item keeps it at each', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, ...(await includingSystem('tanrei', 'fab-menu', 'm3-like')) });
    for (const height of CONTROL_HEIGHTS) {
      await atControlHeight(page, height);
      expect(await resolveToken(page, T('item-height')), `the menu item's height at ${height}`).toBe(await resolveToken(page, '--tanrei-comp-menu-container-height-medium'));
      await expect.poll(async () => (await bounds(box(page, 'filled-open', 'Folder'))).height, `at ${height}`).toBeCloseTo(height, 1);
    }
    await mountFixtures(page, spec, { icons: true });
    const [own, pointer] = [await resolveToken(page, T('item-height')), await resolveToken(page, '--tanrei-sys-target-pointer')];
    for (const height of CONTROL_HEIGHTS) {
      await atControlHeight(page, height);
      expect(await resolveToken(page, T('item-height')), `m3-like at ${height}`).toBe(own);
      await expect.poll(async () => (await bounds(box(page, 'filled-open', 'Folder'))).height, `m3-like at ${height}`).toBeCloseTo(Math.max(own, pointer), 1);
    }
  });

  test('FBM-6: disabled renders the toggle’s container, icon, elevation and opacity from the disabled tokens of its variant’s closed parts', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const drawn = await toggle(page, 'filled-disabled').evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color, shadow: s.boxShadow, opacity: s.opacity };
    });
    expect(drawn).toEqual({
      bg: await resolveColor(page, T('filled-disabled-container-color')),
      color: await resolveColor(page, T('filled-disabled-icon-color')),
      shadow: await resolveShadow(page, T('filled-disabled-container-elevation')),
      opacity: await token(page, T('disabled-opacity')),
    });
  });

  test('FBM-7: a variant or size the active design system does not have renders as the default, and a debug build reports it', async ({ page }) => {
    const seen = warnings(page);
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('plain'), fixture('odd-variant', { variant: 'sparkly' }), fixture('odd-size', { size: 'colossal' })] });
    expect(await cssOf(toggle(page, 'odd-variant'), 'background-color')).toBe(await cssOf(toggle(page, 'plain'), 'background-color'));
    expect(await bounds(toggle(page, 'odd-size'))).toMatchObject({ width: (await bounds(toggle(page, 'plain'))).width, height: (await bounds(toggle(page, 'plain'))).height });
    await expect.poll(() => seen.filter((text) => text.includes('FBM-7')).length).toBe(2);
    expect(seen.join('\n')).toMatch(/variant "sparkly" is not a value of the active design system; it is drawn as "filled" \(FBM-7\)/);
    expect(seen.join('\n')).toMatch(/size "colossal" is not a value of the active design system; it is drawn as "medium" \(FBM-7\)/);
    // The items of an unknown variant are drawn in the default's item look.
    await host(page, 'odd-variant').evaluate((el) => ((el as HTMLElement & { inline: boolean; open: boolean }).inline = true));
    await host(page, 'odd-variant').evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    await expect.poll(() => cssOf(box(page, 'odd-variant', 'Folder'), 'background-color')).toBe(await resolveColor(page, T('filled-item-container-color')));
  });

  test('FBM-11: the toggle is a square of its size’s side with its size’s corners and its icon centred at its size’s icon size; open, container.shape-open and the close glyph', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    for (const [id, size] of [['small-closed', 'small'], ['filled-closed', 'medium'], ['large-closed', 'large']] as const) {
      const square = await bounds(toggle(page, id));
      const side = await resolveToken(page, T(`container-size-${size}`));
      expect([square.width, square.height], id).toEqual([side, side]);
      expect(Number.parseFloat(await cssOf(toggle(page, id), 'border-top-left-radius')), id).toBeCloseTo(await resolveToken(page, T(`container-shape-${size}`)), 1);
      const icon = await bounds(toggle(page, id).locator('.icon'));
      const iconSize = await resolveToken(page, T(`icon-size-${size}`));
      expect([icon.width, icon.height], id).toEqual([iconSize, iconSize]);
      expect(icon.x + icon.width / 2, id).toBeCloseTo(square.x + side / 2, 0);
      expect(icon.y + icon.height / 2, id).toBeCloseTo(square.y + side / 2, 0);
    }
    // The unselected family and fill at the system's weight; the slot's glyph shows, the close glyph does not.
    const icon = toggle(page, 'filled-closed').locator('.icon');
    expect((await cssOf(icon, 'font-family')).replaceAll('"', '')).toBe(await familyToken(page, '--tanrei-sys-icon-family-unselected'));
    expect(await cssOf(icon, 'font-variation-settings')).toMatch(new RegExp(`"FILL" ${await token(page, '--tanrei-sys-icon-fill-unselected')}\\b`));
    expect(await cssOf(icon, 'font-variation-settings')).toMatch(new RegExp(`"wght" ${await token(page, '--tanrei-sys-icon-weight')}\\b`));
    const glyphs = (id: string) => toggle(page, id).evaluate((el) => [...el.querySelectorAll('.glyph')].map((g) => [g.classList[1], getComputedStyle(g).opacity, (g as HTMLElement).innerText.trim()]));
    expect(await glyphs('filled-closed')).toEqual([['shut', '1', ''], ['close', '0', 'close']]);
    // Open: round corners (container.shape-open, the full step) and the close glyph.
    const side = await resolveToken(page, T('container-size-medium'));
    expect(Number.parseFloat(await cssOf(toggle(page, 'filled-open'), 'border-top-left-radius'))).toBeCloseTo(side / 2, 1);
    expect(await token(page, T('container-shape-open-pill'))).toBe('1');
    expect(await glyphs('filled-open')).toEqual([['shut', '0', ''], ['close', '1', 'close']]);
    expect(await host(page, 'filled-open').evaluate((el) => el.querySelector('[slot="icon"]')!.textContent)).toBe('add');
    // The close glyph is the icon set's, drawn by the icon helper: no path, shape or character of its own.
    const close = toggle(page, 'filled-open').locator('.glyph.close');
    await expect(close).toHaveAttribute('data-drawn', '');
    expect(await host(page, 'filled-open').evaluate((el) => el.shadowRoot!.querySelectorAll('svg, path, img, canvas').length)).toBe(0);
    // Not mirrored in a right-to-left layout: laid out left to right, neither flipped nor scaled.
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    for (const part of [close, toggle(page, 'filled-open').locator('.icon')]) {
      expect(await cssOf(part, 'direction')).toBe('ltr');
      expect(await cssOf(part, 'transform')).toBe('none');
      expect(await cssOf(part, 'scale')).toBe('none');
    }
  });

  test('FBM-24: while the icon set cannot draw close, the open toggle draws nothing in its icon box — never the name — and keeps its size, colors, corners, name and expanded state; close appears without the cross-fade once the font arrives', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const look = (id: string) =>
      toggle(page, id).evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { size: [r.width, r.height], color: s.backgroundColor, radius: s.borderTopLeftRadius, icon: getComputedStyle(el.querySelector('.icon')!).color };
      });
    const drawn = await look('filled-open');
    await withoutIconFont(page);
    const close = toggle(page, 'filled-open').locator('.glyph.close');
    const iconSize = await resolveToken(page, T('icon-size-medium'));
    await expect(close).not.toHaveAttribute('data-drawn');
    // What the browser would print is the name, spelled out in a text face: far wider than a glyph.
    expect(await close.locator('.ink').evaluate((el) => (el as HTMLElement).offsetWidth)).toBeGreaterThan(iconSize * 1.5);
    expect(await cssOf(close, 'visibility')).toBe('hidden');
    const box = await bounds(toggle(page, 'filled-open').locator('.icon'));
    expect([box.width, box.height]).toEqual([iconSize, iconSize]);
    expect(await look('filled-open')).toEqual(drawn);
    await expect(host(page, 'filled-open').getByRole('button', { name: 'Create', expanded: true })).toHaveCount(1);
    // A slow turn: a close glyph that cross-faded in would still be fading when read.
    await override(page, { [T('motion-open-duration')]: '60000ms', [T('motion-close-duration')]: '60000ms' });
    await iconFaceArrives(page);
    await expect(close).toHaveAttribute('data-drawn', '');
    expect(await cssOf(close, 'visibility')).toBe('visible');
    expect(await cssOf(close, 'opacity')).toBe('1');
    expect(await close.evaluate((el) => el.getAnimations().length), 'without the cross-fade').toBe(0);
    expect(await look('filled-open')).toEqual(drawn);
  });

  test('FBM-12: the FAB menu does not position itself — it lays out at the toggle’s size where the page puts it — and its open items move no content', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await surround(page);
    const layout = await host(page, 'menu').evaluate((el) => {
      const s = getComputedStyle(el);
      return { position: s.position, display: s.display, inset: [s.top, s.right, s.bottom, s.left] };
    });
    // inline-flex; blockified to flex as an item of the flex stage.
    expect(layout).toEqual({ position: 'static', display: 'flex', inset: ['auto', 'auto', 'auto', 'auto'] });
    expect(await page.evaluate(() => { const probe = document.createElement('tanrei-fab-menu'); document.body.append(probe); const d = getComputedStyle(probe).display; probe.remove(); return d; })).toBe('inline-flex');
    const [hostBox, square] = [await bounds(host(page, 'menu')), await bounds(toggle(page, 'menu'))];
    expect([hostBox.width, hostBox.height]).toEqual([square.width, square.height]);
    const before = [await bounds(page.locator('#before')), await bounds(page.locator('#after')), hostBox];
    await toggle(page, 'menu').click();
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    expect([await bounds(page.locator('#before')), await bounds(page.locator('#after')), await bounds(host(page, 'menu'))]).toEqual(before);
    // The page places it: fixed at the inline-end bottom corner, it goes exactly there, and the items follow it.
    await host(page, 'menu').evaluate((el) => (el as HTMLElement).setAttribute('style', 'position: fixed; inset-inline-end: 16px; inset-block-end: 16px'));
    const viewport = page.viewportSize()!;
    const placed = await bounds(host(page, 'menu'));
    expect(placed.x + placed.width).toBe(viewport.width - 16);
    expect(placed.y + placed.height).toBe(viewport.height - 16);
    await expect.poll(async () => { const b = await bounds(box(page, 'menu', 'Upload')); return Math.round(b.x + b.width); }).toBe(Math.round(placed.x + placed.width));
  });

  test('FBM-13: open presents the items in the top layer as a column above the toggle — offset, gap, first at the top, end edges aligned — and focus moves in; closing removes them and returns focus', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await toggle(page, 'menu').click();
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    await expect.poll(() => focused(page)).toBe('item[Document]');
    const offset = await resolveToken(page, T('list-offset'));
    const gap = await resolveToken(page, T('list-gap'));
    const square = await bounds(toggle(page, 'menu'));
    const [a, b, c] = [await bounds(box(page, 'menu', 'Document')), await bounds(box(page, 'menu', 'Folder')), await bounds(box(page, 'menu', 'Upload'))];
    expect(c.y + c.height).toBeCloseTo(square.y - offset, 0);
    expect(b.y - (a.y + a.height)).toBeCloseTo(gap, 0);
    expect(c.y - (b.y + b.height)).toBeCloseTo(gap, 0);
    for (const each of [a, b, c]) expect(each.x + each.width).toBeCloseTo(square.x + square.width, 0);
    // A list that changes size once placed (its label font arriving after it opened, a label changing) keeps its end
    // edge on the toggle's and its bottom `offset` above it in that same layout — read before any frame could re-place it.
    const resized = await host(page, 'menu').evaluate(async (el, [lower]) => {
      const first = el.querySelector('tanrei-fab-menu-item') as HTMLElement & { label: string; updateComplete: Promise<boolean> };
      const was = first.label;
      const read = () => {
        const t = el.shadowRoot!.querySelector('button.toggle')!.getBoundingClientRect();
        const rects = [...el.querySelectorAll('tanrei-fab-menu-item')].map((it) => it.shadowRoot!.querySelector('.container')!.getBoundingClientRect());
        return { width: rects[0].width, ends: rects.map((r) => r.right - t.right), bottom: t.top - lower - rects.at(-1)!.bottom };
      };
      const before = read();
      first.label = `${was} — ${was} — ${was}`;
      await first.updateComplete;
      const after = read();
      first.label = was;
      await first.updateComplete;
      return { grew: after.width - before.width, ends: after.ends, bottom: after.bottom };
    }, [offset]);
    expect(resized.grew).toBeGreaterThan(0);
    for (const end of resized.ends) expect(end).toBeCloseTo(0, 0);
    expect(resized.bottom).toBeCloseTo(0, 0);
    // In the top layer, as a popover the page cannot clip.
    expect(await list(page, 'menu').evaluate((el) => el.matches(':popover-open') && getComputedStyle(el).position === 'fixed')).toBe(true);
    // Closing (Escape): the items leave and focus returns to the toggle.
    await page.keyboard.press('Escape');
    await expect.poll(() => shown(page, 'menu')).toBe(false);
    expect(await focused(page)).toBe('button#toggle');
    // Up Arrow opens with focus on the last item, the one nearest the toggle.
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => focused(page)).toBe('item[Upload]');
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('item[Document]');
    // Closed from outside while focus is elsewhere: focus stays where it is.
    await surround(page);
    await page.locator('#after').focus();
    expect(await log(page)).toContain('close:focus-out');
    await expect.poll(() => shown(page, 'menu')).toBe(false);
    expect(await focused(page)).toBe('button#after');
  });

  test('FBM-13: a fixture draws its items in place above the toggle, which sits 16 in from the stage’s inline-end bottom corner', async ({ page }) => {
    // The default system's sizes, under a product on it that includes the FAB menu: the offsets below are those.
    await mountFixtures(page, spec, { icons: true, ...(await includingSystem('tanrei', 'fab-menu', 'm3-like')) });
    const stage = await bounds(page.locator('[data-fixture="filled-open"]'));
    const square = await bounds(toggle(page, 'filled-open'));
    expect(stage.x + stage.width - (square.x + square.width)).toBe(16);
    expect(stage.y + stage.height - (square.y + square.height)).toBe(16);
    const first = await bounds(box(page, 'filled-open', 'Document'));
    // Three items of 36 — a menu item's height at the default control height (FBM-29) — above the toggle.
    expect(first.y - stage.y).toBeCloseTo(320 - 196, 0);
    expect(await list(page, 'filled-open').evaluate((el) => el.matches(':popover-open'))).toBe(false);
    // Closed fixtures present nothing.
    expect(await list(page, 'filled-closed').evaluate((el) => getComputedStyle(el).display)).toBe('none');
  });

  test('FBM-14: not modal — no focus trap, nothing made inert, no scrim', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page, { product: false });
    await surround(page);
    await host(page, 'menu').evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    await expect.poll(() => focused(page)).toBe('item[Document]');
    expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
    expect(await cssOf(list(page, 'menu'), 'background-color', '::backdrop')).toMatch(/rgba\(0, 0, 0, 0\)|^$/);
    // Tab leaves the items (the product did not close them: they stay, and nothing keeps focus in).
    await tab(page);
    expect(await focused(page)).not.toMatch(/^item/);
    // The page under and around them is still reachable by the pointer.
    await page.locator('#before').click();
    expect(await log(page)).toContain('page:before');
  });

  test('FBM-15: Escape, a press outside, Tab, Shift+Tab and focus leaving each emit close once with their reason; Tab moves on from the toggle; the press outside reaches what is under it', async ({ page }) => {
    const open = async () => {
      await toggle(page, 'menu').click();
      await expect.poll(() => focused(page)).toBe('item[Document]');
    };
    const setup = async () => {
      await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
      await wire(page);
      await surround(page);
      await open();
    };
    await setup();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    expect(await log(page)).toEqual(['toggle:true', 'close:escape']);
    expect(await focused(page)).toBe('button#toggle');

    await open();
    await page.locator('#after').click();
    expect((await log(page)).slice(-3)).toEqual(['toggle:true', 'close:outside', 'page:after']);
    await expect.poll(() => shown(page, 'menu')).toBe(false);

    await setup();
    await tab(page);
    expect(await log(page)).toEqual(['toggle:true', 'close:tab']);
    await expect.poll(() => focused(page)).toBe('button#after');

    await setup();
    await tab(page, { back: true });
    expect(await log(page)).toEqual(['toggle:true', 'close:tab']);
    await expect.poll(() => focused(page)).toBe('button#before');

    await setup();
    await page.locator('#before').focus();
    expect(await log(page)).toEqual(['toggle:true', 'close:focus-out']);

    // A product that only listens: each request is made once, whatever follows it.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page, { product: false });
    await surround(page);
    await host(page, 'menu').evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    await expect.poll(() => focused(page)).toBe('item[Document]');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.mouse.click(700, 300); // the page's own background
    expect(await log(page)).toEqual(['close:escape']);
  });

  test('FBM-19, MOT-7: while the items leave, neither they nor the list round them take the pointer — a press where an item is still drawn, or between two items, reaches what lies under it, and the pointer on an item is not hover', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    // The exit is held open for the whole test: it cannot end while the presses are made, however slow the machine.
    await override(page, { [T('motion-close-duration')]: '600s' });
    await toggle(page, 'menu').click();
    await expect.poll(() => focused(page)).toBe('item[Document]');
    await motionEnded(host(page, 'menu'));
    // What lies under them: an element of the page over the whole window, which the top layer stands above.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<div id="under" style="position: fixed; inset: 0"></div>');
      const under = document.getElementById('under')!;
      under.addEventListener('click', () => (under.dataset.pressed = String(Number(under.dataset.pressed ?? 0) + 1)));
    });
    const [upper, lower] = (await Promise.all(['Document', 'Folder'].map((label) => bounds(box(page, 'menu', label))))).sort((a, b) => a.y - b.y);
    const end = Math.min(upper!.x + upper!.width, lower!.x + lower!.width) - 4;
    const points = [{ x: upper!.x + upper!.width / 2, y: upper!.y + upper!.height / 2 }];
    // Between the two, where the list is and no item is (the list's gap), where there is one.
    if (lower!.y - (upper!.y + upper!.height) >= 2) points.push({ x: end, y: (upper!.y + upper!.height + lower!.y) / 2 });
    const hits = () => page.evaluate((at) => at.map(({ x, y }) => document.elementFromPoint(x, y)?.id || document.elementFromPoint(x, y)?.localName || null), points);
    expect((await hits()).includes('under'), 'open, the items and the list stand over the page').toBe(false);
    await page.keyboard.press('Escape');
    expect(await log(page)).toEqual(['toggle:true', 'close:escape']);
    expect(await shown(page, 'menu'), 'still in the top layer while they leave').toBe(true);
    expect(Number(await cssOf(item(page, 'menu', 'Document').locator('.appear'), 'opacity')), 'still drawn while it leaves').toBeGreaterThan(0.05);
    expect(await hits(), 'leaving, what lies under them is the page').toEqual(points.map(() => 'under'));
    for (const point of points) await page.mouse.click(point.x, point.y);
    expect(await page.locator('#under').getAttribute('data-pressed'), 'each press reaches the page').toBe(String(points.length));
    expect(await box(page, 'menu', 'Document').evaluate((el) => el.matches(':hover')), 'the pointer on an item is not hover').toBe(false);
  });

  test('FBM-16: activating an item by pointer, Enter or Space emits its click once and then close with the reason item, and focus returns to the toggle', async ({ page }) => {
    for (const [how, activate] of [
      ['pointer', async () => item(page, 'menu', 'Folder').click()],
      ['Enter', async () => { await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); }],
      ['Space', async () => { await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space'); }],
    ] as const) {
      await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
      await wire(page);
      await toggle(page, 'menu').click();
      await expect.poll(() => focused(page)).toBe('item[Document]');
      await activate();
      await expect.poll(() => log(page), how).toEqual(['toggle:true', 'item:Folder', 'host-click:Folder', 'close:item']);
      await expect.poll(() => shown(page, 'menu'), how).toBe(false);
      expect(await focused(page), how).toBe('button#toggle');
    }
  });

  test('FBM-17: Down and Up Arrow move through the items, wrapping; Home and End reach the ends; no typeahead', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await toggle(page, 'menu').focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('item[Document]');
    const seen: (string | null)[] = [];
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'f', 'd']) {
      await page.keyboard.press(key);
      seen.push(await focused(page));
    }
    expect(seen).toEqual(['item[Folder]', 'item[Upload]', 'item[Document]', 'item[Upload]', 'item[Document]', 'item[Upload]', 'item[Upload]', 'item[Upload]']);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('FBM-18: an item is at least item.height tall and as wide as its content — the icon, then the label item.gap apart, padded at each end — in its shape, type, icon size and elevation, unclipped; a long label wraps', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const container = box(page, 'filled-open', 'Document');
    const [c, icon, label] = [await bounds(container), await bounds(container.locator('.icon')), await bounds(container.locator('.label'))];
    const iconSize = await resolveToken(page, T('item-icon-size'));
    expect([icon.width, icon.height]).toEqual([iconSize, iconSize]);
    expect(c.height).toBeGreaterThanOrEqual(await resolveToken(page, T('item-height')));
    expect(icon.x - c.x).toBeCloseTo(await resolveToken(page, T('item-padding-inline-start')), 0);
    expect(label.x - (icon.x + icon.width)).toBeCloseTo(await resolveToken(page, T('item-gap')), 0);
    expect(c.x + c.width - (label.x + label.width)).toBeCloseTo(await resolveToken(page, T('item-padding-inline-end')), 0);
    expect(Number.parseFloat(await cssOf(container, 'border-top-left-radius'))).toBeCloseTo(await resolveToken(page, T('item-shape')), 1);
    expect(await cssOf(container, 'font-size')).toBe(`${await resolveToken(page, T('item-label-typescale-font-size'))}px`);
    expect(await cssOf(container, 'font-weight')).toBe(await token(page, T('item-label-typescale-font-weight')));
    expect((await cssOf(container.locator('.icon'), 'font-family')).replaceAll('"', '')).toBe(await familyToken(page, '--tanrei-sys-icon-family-unselected'));
    for (const variant of ['filled', 'tonal', 'surface']) {
      const each = box(page, `${variant}-open`, 'Folder');
      expect(await cssOf(each, 'box-shadow'), variant).toBe(await resolveShadow(page, T(`${variant}-item-container-elevation`)));
      expect(await cssOf(each, 'background-color'), variant).toBe(await resolveColor(page, T(`${variant}-item-container-color`)));
      expect(await cssOf(each, 'color'), variant).toBe(await resolveColor(page, T(`${variant}-item-label-color`)));
      expect(await cssOf(each.locator('.icon'), 'color'), variant).toBe(await resolveColor(page, T(`${variant}-item-icon-color`)));
    }
    // Nothing on the way to the page clips the items' elevation.
    for (const el of [list(page, 'filled-open'), host(page, 'filled-open'), item(page, 'filled-open', 'Folder')]) expect(await cssOf(el, 'overflow')).toBe('visible');
    // One line while it fits; a label longer than the room wraps, and the item grows with it, never truncating.
    const line = Number.parseFloat(await cssOf(container.locator('.label'), 'line-height'));
    expect(label.height).toBeCloseTo(line, 0);
    await page.setViewportSize({ width: 220, height: 600 });
    const long = 'Upload several documents from this device at once';
    // Reduced motion: measured whole, not while it grows in.
    await mountFixtures(page, spec, { icons: true, reducedMotion: true, fixtures: [fixture('long', {}, [...labelled('Short'), { kind: 'item', props: { label: long, icon: 'upload' } }])] });
    await wire(page);
    await toggle(page, 'long').click();
    await expect.poll(() => shown(page, 'long')).toBe(true);
    const wrapped = item(page, 'long', long);
    const text = await bounds(wrapped.locator('.label'));
    expect(text.height).toBeGreaterThan(line * 1.5);
    expect((await bounds(wrapped.locator('.container'))).height).toBeGreaterThanOrEqual(text.height);
    expect(await wrapped.locator('.label').evaluate((el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== 'ellipsis')).toBe(true);
  });

  test('FBM-19: opening turns the toggle — its colors, elevation and corners, the glyph cross-fading to close — over the open motion; closing turns it back over the close motion; where motion is reduced it changes at once', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    const open = await resolveToken(page, T('motion-open-duration'), 'duration');
    const close = await resolveToken(page, T('motion-close-duration'), 'duration');
    const ms = (value: string) => Number.parseFloat(value) * 1000;
    await rootTokens(page, { '--tanrei-sys-motion-duration-press-hold': '0ms' });
    await toggle(page, 'menu').focus();
    // The turn lasts one motion, which a loaded machine's round trips can outlast: it is read in the page as the update
    // that `toggle` or `close` caused completes (after the product's listener set open).
    const sampleAt = (event: 'toggle' | 'close') =>
      host(page, 'menu').evaluate((el, name) => {
        (window as any).sample = new Promise((resolve) =>
          el.addEventListener(
            name,
            async () => {
              await (el as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete;
              const button = el.shadowRoot!.querySelector('.toggle')!;
              const glyph = button.querySelector('.glyph')!;
              const [b, g] = [getComputedStyle(button), getComputedStyle(glyph)];
              resolve({ classes: button.className, property: b.transitionProperty, duration: b.transitionDuration, easing: b.transitionTimingFunction, glyph: g.transitionDuration });
            },
            { once: true },
          ),
        );
      }, event);
    type Sample = { classes: string; property: string; duration: string; easing: string; glyph: string };
    const sampled = () => page.evaluate(() => (window as any).sample as Promise<Sample>);
    await sampleAt('toggle');
    // The turn ends as the cross-fade finishes, never before it: neither the glyphs' nor the corners' motion is still
    // running then (the colors may be: a press released during the turn moves them from its own later start).
    await toggle(page, 'menu').evaluate((button) => {
      (window as any).ended = new Promise((resolve) => {
        let seen = false;
        new MutationObserver((_, observer) => {
          if (button.classList.contains('turning')) seen = true;
          else if (seen) {
            observer.disconnect();
            const running = (el: Element) => el.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSTransition).transitionProperty);
            resolve([...running(button).filter((p) => p.endsWith('radius')), ...[...button.querySelectorAll('.glyph')].flatMap(running)]);
          }
        }).observe(button, { attributes: true, attributeFilter: ['class'] });
      });
    });
    await page.keyboard.press('Enter');
    const turn = await sampled();
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    // The toggle: colors, elevation and corners over the open motion, the glyph cross-fading with them.
    expect(turn.classes).toContain('turning');
    expect(turn.property).toContain('border-radius');
    expect(ms(turn.duration)).toBe(open);
    expect(ms(turn.glyph)).toBe(open);
    expect(turn.easing).toBe(await easing(page, T('motion-open-easing')));
    await expect.poll(() => toggle(page, 'menu').evaluate((el) => el.classList.contains('turning')), { timeout: open + 2000 }).toBe(false);
    expect(await page.evaluate(() => (window as any).ended)).toEqual([]);

    // Closing: the toggle turns back over the close motion.
    await sampleAt('close');
    await page.keyboard.press('Escape');
    const back = await sampled();
    expect(back.classes).toContain('turning');
    expect(ms(back.duration)).toBe(close);
    expect(ms(back.glyph)).toBe(close);
    expect(back.easing).toBe(await easing(page, T('motion-close-easing')));
    await expect.poll(() => shown(page, 'menu')).toBe(false);

    // Reduced motion: the toggle at once (the items' fade is a test of its own).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Enter');
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    expect(await cssOf(toggle(page, 'menu'), 'transition-duration')).toBe('0s');
    expect(await toggle(page, 'menu').evaluate((el) => el.classList.contains('turning'))).toBe(false);
    await page.keyboard.press('Escape');
    await expect.poll(() => shown(page, 'menu')).toBe(false);
  });

  test('FBM-19: opening, each item appears from where the appearance starts it — under m3-like (unfold), opacity 0 and scale 0 on both axes — grown from the middle of its end edge over the open motion on its curve, the one nearest the toggle first and each next a stagger later; closing, all leave together the same way back over the close motion, the last frame leaving no more than its curve does; nothing flickers, and every item stands where it rests from the first frame', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    // The FAB menu's own system: its appearance unfolds, and an item still grows on both axes (it grows beside the toggle).
    expect(await token(page, '--tanrei-sys-behavior-appearance')).toBe('unfold');
    const menu = host(page, 'menu');
    const open = await resolveToken(page, T('motion-open-duration'), 'duration');
    const close = await resolveToken(page, T('motion-close-duration'), 'duration');
    const stagger = await resolveToken(page, T('motion-stagger'), 'duration');
    expect(stagger).toBeGreaterThan(0);
    const [openEasing, closeEasing] = [await easing(page, T('motion-open-easing')), await easing(page, T('motion-close-easing'))];
    const opening = await sampleFrames(menu, () => menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true)), { probe: itemsProbe });
    const square = await bounds(toggle(page, 'menu'));
    for (let i = 0; i < ITEMS.length; i++) {
      // Its first frame: where the m3-like appearance starts it, on both axes.
      expectAppearStart(itemFrame(opening.frames[0]!, i), { opacity: 0, scale: 0 });
      expect(opening.rest.probe, `item ${i} at rest`).toMatchObject({ [`o${i}`]: 1, [`sx${i}`]: 1, [`sy${i}`]: 1, [`tx${i}`]: 0, [`ty${i}`]: 0 });
      // From the middle of its end edge (the right one, in left-to-right), against its box as laid out.
      const [ox, oy] = String(opening.frames[0]!.probe[`origin${i}`]).split(' ').map(Number.parseFloat);
      expect(ox, `item ${i} origin x`).toBeCloseTo(opening.rest.probe[`width${i}`] as number, 1);
      expect(oy, `item ${i} origin y`).toBeCloseTo((opening.rest.probe[`height${i}`] as number) / 2, 1);
      expectAnimated(opening, `o${i}`);
    }
    // FBM-13's place is the one at rest, from the first frame: the list placed once, each item laid out where it rests,
    // and its drawn end edge on the toggle's however far it has grown.
    for (const frame of opening.frames) {
      for (const inset of ['bottom', 'left', 'right']) expect(frame.probe[inset], `frame ${frame.index} ${inset}`).toBe(opening.rest.probe[inset]);
      for (let i = 0; i < ITEMS.length; i++) {
        expect([frame.probe[`top${i}`], frame.probe[`left${i}`]], `frame ${frame.index} item ${i}`).toEqual([opening.rest.probe[`top${i}`], opening.rest.probe[`left${i}`]]);
        expect(frame.probe[`end${i}`] as number, `frame ${frame.index} item ${i} end edge`).toBeCloseTo(square.x + square.width, 0);
      }
    }
    expectNoFlicker(opening, { ignore: focusFade });
    // The open motion on its curve, opacity and scale.
    const own = (seen: Frames) => seen.motions.filter((motion) => /^div\.appear\b/.test(motion.on) && ['opacity', 'scale'].includes(motion.name));
    expect(own(opening).length).toBe(2 * ITEMS.length);
    for (const motion of own(opening)) expect([motion.name, motion.duration, motion.easing]).toEqual([motion.name, open, openEasing]);
    // The one nearest the toggle (the last) first; each next one begins a stagger later, in the first frame after it.
    const step = 1000 / 60;
    for (let i = 0; i < ITEMS.length; i++) {
      const wait = (ITEMS.length - 1 - i) * stagger;
      const first = opening.frames.find((frame) => (frame.probe[`o${i}`] as number) > 0)!;
      expect(first.time, `item ${i} begins after ${wait} ms`).toBeGreaterThan(wait - 0.5);
      expect(first.time, `item ${i} begins in the first frame after ${wait} ms`).toBeLessThanOrEqual(wait + step + 0.5);
    }

    const closing = await sampleFrames(menu, () => menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = false)), { probe: itemsProbe });
    // Together, from the same frame, over the close motion on its curve: no stagger on the way out.
    const leaving = own(closing);
    expect(leaving.length).toBe(2 * ITEMS.length);
    for (const motion of leaving) expect([motion.name, motion.duration, motion.easing, motion.frame]).toEqual([motion.name, close, closeEasing, leaving[0]!.frame]);
    for (let i = 0; i < ITEMS.length; i++) {
      // The same way back, to where it started.
      expect(closing.rest.probe, `item ${i} at rest`).toMatchObject({ [`o${i}`]: 0, [`sx${i}`]: 0, [`sy${i}`]: 0 });
      expectExitEnd(itemFrames(closing, i), { duration: close, easing: bezierOf(closeEasing) });
      expect(closing.frames.filter((frame) => frame.probe[`o${i}`] !== 0).length, `item ${i} fades over frames`).toBeGreaterThan(3);
    }
    expectNoFlicker(closing, { ignore: focusFade });
    // Out of the top layer once the items have left.
    await expect.poll(() => shown(page, 'menu')).toBe(false);
  });

  test('FBM-19: under another appearance the items start from its values — the default system’s fade-scale: opacity 0 and scale 0.96 on both axes — and in right-to-left they grow from the middle of their left edge, the end edge there', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, dir: 'rtl', ...(await includingSystem('tanrei', 'fab-menu', 'm3-like')), fixtures: [fixture('menu')] });
    await wire(page);
    expect(await token(page, '--tanrei-sys-behavior-appearance')).toBe('fade-scale');
    const menu = host(page, 'menu');
    const opening = await sampleFrames(menu, () => menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true)), { probe: itemsProbe });
    const square = await bounds(toggle(page, 'menu'));
    for (let i = 0; i < ITEMS.length; i++) {
      expectAppearStart(itemFrame(opening.frames[0]!, i), { opacity: 0, scale: 0.96 });
      const [ox, oy] = String(opening.frames[0]!.probe[`origin${i}`]).split(' ').map(Number.parseFloat);
      expect(ox, `item ${i} origin x`).toBe(0);
      expect(oy, `item ${i} origin y`).toBeCloseTo((opening.rest.probe[`height${i}`] as number) / 2, 1);
      for (const frame of opening.frames) expect(frame.probe[`start${i}`] as number, `frame ${frame.index} item ${i} end edge`).toBeCloseTo(square.x, 0);
    }
    expectNoFlicker(opening, { ignore: focusFade });
    const duration = await resolveToken(page, T('motion-open-duration'), 'duration');
    for (const motion of opening.motions.filter((each) => /^div\.appear\b/.test(each.on) && each.name === 'opacity')) expect(motion.duration).toBe(duration);
  });

  test('FBM-19, FBM-21: opened at the end of a task that outlasts its motions, the toggle turns and the first item takes its focused colors from the first frame drawn after that task — each motion at its start there, none of it over before it is drawn — and closed the same way, they turn back from there', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it, which stands still while the task runs: a
    // menu whose opening took longer than its motions last drew the toggle turned and its first item focused at once,
    // with no frame of either (the default system in right-to-left took about 200 ms to open in a four-CPU Linux
    // container, against a state motion of 250 ms; a CI runner took longer). The task here is held for longer than those
    // motions, and the frame drawn after it is read in its frame callbacks (heldTaskFrame, test/motions.ts).
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    for (const open of [true, false]) {
      // What the change begins: the toggle's colors and corners, its glyphs' cross-fade, and the first item's colors.
      await expectFromNextFrame(
        host(page, 'menu'),
        `(el) => { el.open = ${open}; }`,
        ['tanrei-fab-menu button.toggle background-color', 'tanrei-fab-menu button.toggle border-top-left-radius', 'tanrei-fab-menu span.glyph opacity', 'tanrei-fab-menu-item div.container background-color'],
        open ? 'opened' : 'closed',
      );
      await expect.poll(() => toggle(page, 'menu').evaluate((el) => el.classList.contains('turning'))).toBe(false);
      await expect.poll(() => shown(page, 'menu')).toBe(open);
      // Closed from rest, the items' exit is held too: one that turns their entrance round goes on from where it is,
      // unheld (AppearController.exit, src/primitives/motion.ts), and an entrance staggered over its items can still
      // run once the toggle has turned.
      await motionEnded(page);
    }
  });

  test('FBM-15, FBM-19: closed by Escape on an item at the end of a task that outlasts its motions, the toggle turns back and takes focus, and the item focus left loses its focused colors, from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where closing took longer than the
    // colors' state motion lasts, the item focus left and the toggle focus went back to would be drawn at their end at once.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await tabTo(page, toggle(page, 'menu'));
    await host(page, 'menu').evaluate((el: HTMLElement & { open: boolean }) => {
      el.open = true;
    });
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    await motionEnded(page);
    // The person's Escape on the focused item: the product closes the menu in answer to close, in the same task.
    await expectFromNextFrame(
      host(page, 'menu'),
      "(el, active) => { active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true })); }",
      ['tanrei-fab-menu button.toggle background-color', 'tanrei-fab-menu button.toggle border-top-left-radius', 'tanrei-fab-menu span.glyph opacity', 'tanrei-fab-menu-item div.container background-color'],
      'closed by Escape',
    );
    expect(await log(page)).toContain('close:escape');
    expect(await toggle(page, 'menu').evaluate((el) => el.matches(':focus'))).toBe(true);
  });

  test('FBM-19, FBM-21: closed at the end of a task that outlasts its motions, once their entrance has played out, the items go back the same way, all together, the toggle turns back and the item focus left loses its focused colors, from the first frame drawn after that task — none of it over before a frame draws it, nor left to the engine to date', async ({ page }) => {
    // An exit from rest is held at its start and played from the next frame (AppearController.exit,
    // src/primitives/motion.ts). Firefox cancels an entrance's transitions once they have ended, and an exit taken for
    // one turned round from its entrance was left to the engine, which dated it from early in the long task: an item
    // stood at its start in the first frame after it and was over in the next.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await host(page, 'menu').evaluate((el: HTMLElement & { open: boolean }) => {
      el.open = true;
    });
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    // Every item's entrance, staggered, has played out.
    await motionEnded(page);
    await expectFromNextFrame(
      host(page, 'menu'),
      '(el) => { el.open = false; }',
      [
        'tanrei-fab-menu button.toggle background-color',
        'tanrei-fab-menu button.toggle color',
        'tanrei-fab-menu button.toggle border-top-left-radius',
        'tanrei-fab-menu span.glyph opacity',
        'tanrei-fab-menu-item div.appear opacity',
        'tanrei-fab-menu-item div.appear scale',
        'tanrei-fab-menu-item div.container background-color',
      ],
      'closed',
    );
    await expect.poll(() => shown(page, 'menu')).toBe(false);
  });

  test('FBM-19: where motion is reduced the items only fade in and out, all together, over sys.motion.role.reduced — no scale, no distance, no blur, no stagger — and nothing else moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    const menu = host(page, 'menu');
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    const opening = await sampleFrames(menu, () => menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true)), { probe: itemsProbe });
    // Every motion of the change is an item's fade (the toggle changes at once), and they all begin in one frame.
    const moved = (seen: Frames) => seen.motions.map((motion) => `${motion.on.split('.').slice(0, 2).join('.')} ${motion.name} ${motion.duration} ${motion.frame}`);
    expect(moved(opening)).toEqual(ITEMS.map(() => `div.appear opacity ${reduced} ${opening.motions[0]!.frame}`));
    for (let i = 0; i < ITEMS.length; i++) {
      expectAppearStart(itemFrame(opening.frames[0]!, i), { opacity: 0, scale: 1 });
      expect(opening.rest.probe).toMatchObject({ [`o${i}`]: 1 });
    }
    for (const frame of opening.frames) {
      for (let i = 0; i < ITEMS.length; i++) expect([frame.probe[`sx${i}`], frame.probe[`sy${i}`], frame.probe[`tx${i}`], frame.probe[`ty${i}`]], `frame ${frame.index} item ${i}`).toEqual([1, 1, 0, 0]);
      expect(new Set(ITEMS.map((_, i) => frame.probe[`o${i}`])).size, `frame ${frame.index}: one opacity for every item`).toBe(1);
    }
    expectAnimated(opening, 'o0');
    const closing = await sampleFrames(menu, () => menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = false)), { probe: itemsProbe });
    expect(moved(closing)).toEqual(ITEMS.map(() => `div.appear opacity ${reduced} ${closing.motions[0]!.frame}`));
    for (let i = 0; i < ITEMS.length; i++) expect(closing.rest.probe).toMatchObject({ [`o${i}`]: 0, [`sx${i}`]: 1, [`sy${i}`]: 1 });
    await expect.poll(() => shown(page, 'menu')).toBe(false);
  });

  test('FBM-19: turned round, each item goes on from where it is and carries the motions it turns to and none of those it turns from — closed while it appears, and opened again while it leaves, with no stagger then — and the close that follows ends', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    // Long enough that neither motion ends between two answers on a slow machine; each turn is read where it is held.
    await rootTokens(page, { [T('motion-open-duration')]: '6s', [T('motion-close-duration')]: '6s' });
    const menu = host(page, 'menu');
    // turnHeld() holds the first item's motion: the one farthest from the toggle, two stagger steps behind.
    const first = item(page, 'menu', 'Document').locator('.appear');
    await menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    const closedMidway = await turnHeld(menu, false);
    expect(closedMidway.held.opacity).toBeGreaterThan(0.05);
    expect(closedMidway.held.opacity).toBeLessThan(0.999);
    expectTurnedAlone(closedMidway);
    expect(closedMidway.turned.opacity).toBeCloseTo(closedMidway.held.opacity, 2);
    expect(closedMidway.turned.sx).toBeCloseTo(closedMidway.held.sx, 3);
    expect(closedMidway.turned.sy).toBeCloseTo(closedMidway.held.sy, 3);
    await first.evaluate((el) => el.getAnimations().forEach((animation) => animation.play()));
    // Opened again while it leaves: still in the top layer, it goes on from where its exit has got to, at once.
    const openedMidway = await turnHeld(menu, true);
    expect(openedMidway.held.opacity).toBeGreaterThan(0.01);
    expectTurnedAlone(openedMidway);
    expect(openedMidway.turned.opacity).toBeCloseTo(openedMidway.held.opacity, 2);
    expect(openedMidway.turned.sx).toBeCloseTo(openedMidway.held.sx, 3);
    expect(await cssOf(first, 'transition-delay'), 'no stagger when it turns round').toBe('0s');
    expect(await shown(page, 'menu')).toBe(true);
    const finish = () =>
      menu.evaluate(async (el) => {
        await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
        for (const each of el.querySelectorAll('tanrei-fab-menu-item')) {
          await (each as unknown as { updateComplete: Promise<unknown> }).updateComplete;
          // Asking flushes style: the motion under way exists now, and is played to its end at once.
          each.shadowRoot!.querySelector('.appear')!.getAnimations().forEach((animation) => animation.finish());
        }
      });
    await finish();
    expect(await cssOf(first, 'opacity')).toBe('1');
    // Closed now, the items leave the top layer once their exits have played: no motion left behind holds them there.
    await menu.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = false));
    await finish();
    await expect.poll(() => shown(page, 'menu')).toBe(false);
  });

  test('FBM-19: a FAB menu in the page’s markup with open has its items whole in its first frame — none plays its entrance — and one mounted open after the first paint brings them in with it (MOT-4)', async ({ page }) => {
    const atLoad = await loadOpen(page, spec, { icons: true, fixtures: [fixture('files', { open: true })] });
    expect(await shown(page, 'files')).toBe(true);
    for (const label of ['Document', 'Folder', 'Upload']) expect(await cssOf(item(page, 'files', label).locator('.appear'), 'opacity'), label).toBe('1');
    expect(entrances(atLoad), 'no item plays its entrance').toEqual([]);
    expectDrawnFromFirstFrame(page);
    // Mounted open after the document was painted: the items appear with their motion (40 s: read while it runs).
    await override(page, { [T('motion-open-duration')]: '40s' });
    await mountOpenAgain(page);
    for (const label of ['Document', 'Folder', 'Upload']) {
      const motion = item(page, 'files-again', label).locator('.appear');
      await expect.poll(() => motion.evaluate((el) => el.classList.contains('open') && Number(getComputedStyle(el).opacity) < 1), label).toBe(true);
      expect(await motionCount(motion), label).toBeGreaterThan(0);
    }
  });

  test('FBM-19, MOT-4: an item told a new order keeps the hold its appearance wrote on its box’s transitions from the commit of that update — before any controller is told it updated — and its new order reaches the box', async ({ page }) => {
    // Before the first paint the appearance holds the box's transitions in its inline style until a frame has drawn it
    // (src/primitives/motion.ts) while the FAB menu tells each item its order: a render that wrote the whole style
    // attribute then took the hold away, and a style read before the controller put it back started the entrance. Here
    // the hold is written as the controller writes it, on a painted page, so that only the item's update can take it off.
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('files', { open: true, inline: true })] });
    const seen = await item(page, 'files', 'Document').evaluate(async (el: HTMLElement) => {
      const each = el as unknown as { enter(order: number, inPlace?: boolean): void; update(changed: unknown): void; updateComplete: Promise<boolean> };
      const motion = el.shadowRoot!.querySelector<HTMLElement>('.appear')!;
      const read = () => ({
        hold: `${motion.style.getPropertyValue('transition-property')} ${motion.style.getPropertyPriority('transition-property')}`.trim(),
        order: motion.style.getPropertyValue('--_order').trim(),
      });
      motion.style.setProperty('transition-property', 'none', 'important');
      const before = read();
      const order = Number(before.order) + 2;
      // Read as the update's template has been committed (`update()` returns), before the controllers' `hostUpdated()`.
      let committed: ReturnType<typeof read> | null = null;
      const update = each.update;
      each.update = function (this: typeof each, changed: unknown) {
        update.call(this, changed);
        committed = read();
      };
      each.enter(order, true);
      await each.updateComplete;
      Reflect.deleteProperty(each, 'update');
      const after = read();
      motion.style.removeProperty('transition-property');
      return { before, committed, after, order: String(order) };
    });
    expect(seen.before.hold).toBe('none important');
    expect(seen.committed, 'the order changed: the item updated').toEqual({ hold: 'none important', order: seen.order });
    expect(seen.after, 'and once the update is over').toEqual({ hold: 'none important', order: seen.order });
  });

  test('FBM-20:the toggle is a button named by label that opens a menu and says whether it is open, and names the menu by aria-controls only while it is open — closed or disabled, the menu is a popover that is not displayed; open, the items are a menu named by label of menu items with their positions; the icons are hidden', async ({ page, browserName }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu'), fixture('off', { disabled: true, open: true, label: 'Off' })] });
    await wire(page);
    const button = host(page, 'menu').getByRole('button', { name: 'Create' });
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute('aria-haspopup', 'menu');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(await controlledElements(toggle(page, 'menu'))).toBeNull();
    expect(await controlledElements(toggle(page, 'off')), 'disabled, open set').toBeNull();
    await expect(host(page, 'menu').getByRole('menu')).toHaveCount(0);
    await toggle(page, 'menu').click();
    // Open: the same name, now expanded, naming the menu it shows.
    await expect(host(page, 'menu').getByRole('button', { name: 'Create' })).toHaveAttribute('aria-expanded', 'true');
    expect(await controlledElements(toggle(page, 'menu'))).toEqual([{ found: true, role: 'menu', exposed: true }]);
    // What the engine computed: the relation reaches the menu, in the tree, named by label.
    if (browserName === 'chromium') expect(await controlledInTree(page, 'Create', 'button')).toMatchObject([{ inTree: true, role: 'menu', name: 'Create' }]);
    const menu = page.getByRole('menu', { name: 'Create' });
    await expect(menu).toBeVisible();
    // The items are the menu's in the accessibility tree (the flat tree: slotted into the list), in order.
    await expect(page.locator('[data-fixture="menu"]')).toMatchAriaSnapshot(`
      - button "Create" [expanded]
      - menu "Create":
        - menuitem "Document"
        - menuitem "Folder"
        - menuitem "Upload"
    `);
    for (const [index, label] of ['Document', 'Folder', 'Upload'].entries()) {
      const each = host(page, 'menu').getByRole('menuitem', { name: label, exact: true });
      await expect(each).toHaveAttribute('aria-posinset', String(index + 1));
      await expect(each).toHaveAttribute('aria-setsize', '3');
    }
    expect(await host(page, 'menu').evaluate((el) => [el.shadowRoot!.querySelector('.icon')!.getAttribute('aria-hidden'), ...[...el.querySelectorAll('tanrei-fab-menu-item')].map((it) => it.shadowRoot!.querySelector('.icon')!.getAttribute('aria-hidden'))])).toEqual(['true', 'true', 'true', 'true']);
    // Nothing but the items and the toggle is exposed: no name from the glyphs.
    await expect(page.getByRole('menuitem', { name: 'description' })).toHaveCount(0);
    // Closed again: it names nothing.
    await toggle(page, 'menu').click();
    await expect(host(page, 'menu').getByRole('button', { name: 'Create' })).toHaveAttribute('aria-expanded', 'false');
    expect(await controlledElements(toggle(page, 'menu'))).toBeNull();
  });

  test('FBM-21: the toggle casts its variant’s elevation, closed and open, outside itself, unclipped; colors and elevation change over the state motion, at once where reduced', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    for (const variant of ['filled', 'tonal', 'surface']) {
      expect(await cssOf(toggle(page, `${variant}-closed`), 'box-shadow'), variant).toBe(await resolveShadow(page, T(`${variant}-container-elevation`)));
      expect(await cssOf(toggle(page, `${variant}-open`), 'box-shadow'), variant).toBe(await resolveShadow(page, T(`${variant}-open-container-elevation`)));
      expect(await cssOf(toggle(page, `${variant}-open`), 'background-color'), variant).toBe(await resolveColor(page, T(`${variant}-open-container-color`)));
      expect(await cssOf(toggle(page, `${variant}-open`), 'color'), variant).toBe(await resolveColor(page, T(`${variant}-open-icon-color`)));
    }
    for (const el of [host(page, 'filled-closed'), toggle(page, 'filled-closed')]) expect(await cssOf(el, 'overflow')).toBe('visible');
    const duration = await resolveToken(page, T('motion-state-duration'), 'duration');
    expect(Number.parseFloat(await cssOf(toggle(page, 'filled-closed'), 'transition-duration')) * 1000).toBe(duration);
    expect(await cssOf(toggle(page, 'filled-closed'), 'transition-timing-function')).toBe(await easing(page, T('motion-state-easing')));
    // The default system raises the toggle under hover, over the state motion.
    // Kept as the engine announces them, not asked for after the hover: on a slow runner the answer to a later question
    // can arrive when a transition of this length is over.
    await watchTransitions(toggle(page, 'filled-closed'));
    await toggle(page, 'filled-closed').hover();
    const stateEasing = await easing(page, T('motion-state-easing'));
    for (const property of ['box-shadow', 'background-color']) {
      await expect.poll(() => transitionsRun(toggle(page, 'filled-closed')), property).toContainEqual({ property, pseudo: '', own: true, on: expect.any(String), duration, easing: stateEasing });
    }
    // An item's colors too.
    expect(Number.parseFloat(await cssOf(box(page, 'filled-open', 'Folder'), 'transition-duration')) * 1000).toBe(duration);
    await page.mouse.move(0, 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await cssOf(toggle(page, 'filled-closed'), 'transition-duration')).toBe('0s');
    expect(await cssOf(box(page, 'filled-open', 'Folder'), 'transition-duration')).toBe('0s');
    await toggle(page, 'filled-closed').hover();
    expect(await cssOf(toggle(page, 'filled-closed'), 'box-shadow')).toBe(await resolveShadow(page, T('filled-hovered-container-elevation')));
  });

  for (const dir of ['ltr', 'rtl'] as const) {
    for (const edge of ['left', 'right'] as const) {
      test(`FBM-13: with the toggle at the window’s ${edge} edge in ${dir} the open items stay inside the window — held by the edge they would cross, every label whole — and at the other edge their end edges are the toggle’s`, async ({ page }) => {
        await mountFixtures(page, spec, { icons: true, dir, fixtures: [fixture('menu')] });
        await wire(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await host(page, 'menu').evaluate((el, side) => ((el as HTMLElement).style.cssText = `position: fixed; bottom: 16px; ${side}: 4px;`), edge);
        await toggle(page, 'menu').click();
        await expect.poll(() => shown(page, 'menu')).toBe(true);
        const [width, square] = [await page.evaluate(() => document.documentElement.clientWidth), await bounds(toggle(page, 'menu'))];
        // The items grow toward the start from the toggle's end edge: at the start edge of the window they would cross it.
        const crosses = (dir === 'ltr') === (edge === 'left');
        for (const label of ['Document', 'Folder', 'Upload']) {
          const item = await bounds(box(page, 'menu', label));
          expect(item.x, `${label}: inside at the left`).toBeGreaterThanOrEqual(-0.5);
          expect(item.x + item.width, `${label}: inside at the right`).toBeLessThanOrEqual(width + 0.5);
          expect(item.width, `${label}: wider than the toggle, so it would cross`).toBeGreaterThan(square.width + 4);
          if (!crosses) expect(dir === 'ltr' ? item.x + item.width : item.x, `${label}: its end edge on the toggle’s`).toBeCloseTo(dir === 'ltr' ? square.x + square.width : square.x, 0);
          const text = await bounds(box(page, 'menu', label).locator('.label'));
          expect(text.x).toBeGreaterThanOrEqual(0);
          expect(text.x + text.width).toBeLessThanOrEqual(width);
        }
        if (crosses) {
          const widest = Math.max(...(await Promise.all(['Document', 'Folder', 'Upload'].map(async (label) => (await bounds(box(page, 'menu', label))).width))));
          const edges = await Promise.all(['Document', 'Folder', 'Upload'].map(async (label) => bounds(box(page, 'menu', label))));
          // Held by the window's edge: the widest item begins (or ends) on it.
          expect(dir === 'ltr' ? Math.min(...edges.map((each) => each.x)) : width - Math.max(...edges.map((each) => each.x + each.width))).toBeCloseTo(0, 0);
          expect(widest).toBeLessThanOrEqual(width);
        }
      });
    }
  }

  test('FBM-22: right-to-left aligns the items’ end edges with the toggle’s left edge, mirrors each item’s icon, label and paddings, and grows a ripple from the point of contact', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, system: 'm3-like', fixtures: [fixture('menu')] });
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    await wire(page);
    await toggle(page, 'menu').click();
    await expect.poll(() => shown(page, 'menu')).toBe(true);
    // Read where they rest: while they appear they are drawn scaled toward their end edge (FBM-19).
    await motionEnded(host(page, 'menu'));
    const square = await bounds(toggle(page, 'menu'));
    for (const label of ['Document', 'Folder', 'Upload']) expect((await bounds(box(page, 'menu', label))).x, label).toBeCloseTo(square.x, 0);
    const container = box(page, 'menu', 'Folder');
    const [c, icon, text] = [await bounds(container), await bounds(container.locator('.icon')), await bounds(container.locator('.label'))];
    expect(icon.x).toBeGreaterThan(text.x);
    expect(c.x + c.width - (icon.x + icon.width)).toBeCloseTo(await resolveToken(page, T('item-padding-inline-start')), 0);
    expect(text.x - c.x).toBeCloseTo(await resolveToken(page, T('item-padding-inline-end')), 0);
    // The ripple grows from where the item was pressed (m3-like answers with a ripple).
    await page.mouse.move(c.x + 12, c.y + 10);
    await page.mouse.down();
    const ripple = container.locator('.ripple');
    await expect(ripple).toHaveCount(1);
    const at = await ripple.evaluate((el) => {
      const own = el.getBoundingClientRect();
      const parent = el.parentElement!.getBoundingClientRect();
      return [Number.parseFloat(el.style.getPropertyValue('--_x')) + own.left - parent.left, Number.parseFloat(el.style.getPropertyValue('--_y')) + own.top - parent.top];
    });
    expect(at[0]).toBeCloseTo(12, 0);
    expect(at[1]).toBeCloseTo(10, 0);
    await page.mouse.move(0, 0);
    await page.mouse.up();
  });

  test('FBM-26: in right-to-left an item’s glyph is mirrored exactly when the icon set marks its name, unless data-mirror on the item decides: always mirrors an unmarked name, never keeps a marked one; nothing is mirrored in left-to-right; a change of the word or of an ancestor’s direction is drawn at once, without a motion, and the item mirrors nothing itself', async ({ page }) => {
    const ITEMS_WORDS: FixtureItem[] = [
      { kind: 'item', props: { label: 'Next', icon: 'arrow_forward' } },
      { kind: 'item', props: { label: 'Done', icon: 'check', 'data-mirror': 'always' } },
      { kind: 'item', props: { label: 'Sent', icon: 'send', 'data-mirror': 'never' } },
    ];
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { ...fixture('words', { inline: true, open: true }, ITEMS_WORDS), direction: 'rtl' },
        fixture('words-ltr', { inline: true, open: true }, ITEMS_WORDS),
      ],
    });
    const glyphs = (id: string) => ['Next', 'Done', 'Sent'].map((label) => item(page, id, label).locator('.icon'));
    const RTL = ['mirrored', 'mirrored', 'plain'];
    const LTR = RTL.map(() => 'plain');
    for (const id of ['words', 'words-ltr']) await motionEnded(host(page, id));
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(RTL);
    await expect.poll(() => mirroring(glyphs('words-ltr'))).toEqual(LTR);
    // The item mirrors nothing itself, whatever its word.
    for (const label of ['Done', 'Sent']) for (const part of [item(page, 'words', label), box(page, 'words', label)]) expect(await part.evaluate((el) => getComputedStyle(el).transform), label).toBe('none');
    // The word changed on an item already drawn.
    await item(page, 'words', 'Next').evaluate((el) => el.setAttribute('data-mirror', 'never'));
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(['plain', 'mirrored', 'plain']);
    await item(page, 'words', 'Next').evaluate((el) => el.removeAttribute('data-mirror'));
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(RTL);
    // The direction changed on an ancestor while drawn: read in the same task, before any frame, with no motion started.
    expect(await mirroringAfterDirection(page.locator('[data-fixture="words-ltr"]'), 'rtl', glyphs('words-ltr'))).toEqual(RTL);
    expect(await mirroringAfterDirection(page.locator('[data-fixture="words"]'), 'ltr', glyphs('words'))).toEqual(LTR);
    for (const id of ['words-ltr', 'words']) expect(await motionCount(host(page, id)), id).toBe(0);
  });

  test('FBM-23: an empty label, an item without a label or an icon, and fewer than two or more than six items still render, and a debug build reports each', async ({ page }) => {
    const seen = warnings(page);
    const seven = labelled('1', '2', '3', '4', '5', '6', '7');
    await mountFixtures(page, spec, {
      icons: true,
      fixtures: [
        { id: 'nameless', props: { inline: true, open: true }, slots: { icon: 'add' }, items: ITEMS },
        fixture('one', { inline: true, open: true }, labelled('Only')),
        fixture('seven', { inline: true, open: true }, seven),
        fixture('bare', { inline: true, open: true }, [{ kind: 'item', props: {} }, ...labelled('Named')]),
      ],
    });
    const side = await resolveToken(page, T('container-size-medium'));
    expect(await bounds(toggle(page, 'nameless'))).toMatchObject({ width: side, height: side });
    await expect(toggle(page, 'nameless')).not.toHaveAttribute('aria-label');
    await expect(host(page, 'one').locator('tanrei-fab-menu-item')).toHaveCount(1);
    await expect(host(page, 'seven').locator('tanrei-fab-menu-item')).toHaveCount(7);
    expect((await bounds(host(page, 'bare').locator('tanrei-fab-menu-item').first())).height).toBeGreaterThan(0);
    await expect.poll(() => seen.filter((w) => w.includes('FBM-23')).length).toBe(5);
    const text = seen.join('\n');
    expect(text).toMatch(/<tanrei-fab-menu>: label is empty, so the toggle and the list have no accessible name/);
    expect(text).toMatch(/<tanrei-fab-menu>: it holds 1 item; a FAB menu holds two to six \(FBM-23\)/);
    expect(text).toMatch(/<tanrei-fab-menu>: it holds 7 items; a FAB menu holds two to six \(FBM-23\)/);
    expect(text).toMatch(/<tanrei-fab-menu-item>: label is empty, so the item has no accessible name/);
    expect(text).toMatch(/<tanrei-fab-menu-item>: icon is empty/);
  });
});

test.describe('press, feedback, corners and focus style', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    await acmeSystemCss();
    await includingSystem('tanrei', 'fab-menu', 'm3-like');
    await includingSystem('cupertino', 'fab-menu', 'm3-like');
  });

  test('FBM-8: a press on the toggle that ends within a frame — Enter, Space, a click — is shown at once and for at least press-hold', async ({ page }) => {
    // The default system's choice of feedback (overlay), under a product on it that includes the FAB menu.
    const onTanrei = await includingSystem('tanrei', 'fab-menu', 'm3-like');
    expect(await (async () => {
      await mountFixtures(page, spec, { icons: true, ...onTanrei });
      return resolveToken(page, '--tanrei-sys-motion-duration-press-hold', 'duration');
    })()).toBe(pressHoldAsRun(100));
    const hold = 1000;
    for (const [name, activate] of [
      ['Enter', () => page.keyboard.press('Enter')],
      ['Space', () => page.keyboard.press('Space')],
      ['click', () => toggle(page, 'menu').click()],
    ] as const) {
      await mountFixtures(page, spec, { icons: true, ...onTanrei, fixtures: [fixture('menu')] });
      await override(page, { '--tanrei-sys-motion-duration-press-hold': `${hold}ms` });
      await toggle(page, 'menu').focus();
      await toggle(page, 'menu').evaluate((el) => {
        const record: { down?: number; on?: number; off?: number; seen?: string[] } = ((window as any).press = {});
        new MutationObserver(() => {
          if (el.hasAttribute('data-pressed')) {
            record.on ??= performance.now();
            record.seen ??= [el.getAttribute('data-pressed')!, getComputedStyle(el).transitionDuration.split(',')[0]];
          } else if (record.on !== undefined) record.off ??= performance.now();
        }).observe(el, { attributes: true, attributeFilter: ['data-pressed'] });
        for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (record.down ??= performance.now()), true);
      });
      await activate();
      await expect.poll(() => page.evaluate(() => (window as any).press.off), name).toBeDefined();
      const record = await page.evaluate(() => (window as any).press);
      expect(record.seen, name).toEqual(['overlay', '0s']);
      expect(record.off - record.down, name).toBeGreaterThanOrEqual(hold - 1);
    }
  });

  test('FBM-9: overlay (the default system’s), ripple (m3-like), dim (cupertino’s) and none each answer a press on the toggle and on an item; an unknown name is the first', async ({ page }) => {
    const pressedAttr = (locator: Locator) => locator.getAttribute('data-pressed');
    // overlay: the pressed tokens on the whole toggle and item at once, no layer — the default system's choice, read
    // under a product on it that includes the FAB menu.
    await mountFixtures(page, spec, { icons: true, ...(await includingSystem('tanrei', 'fab-menu', 'm3-like')) });
    expect(await token(page, '--tanrei-sys-behavior-pressed-feedback')).toBe('overlay');
    await toggle(page, 'filled-closed').hover();
    await page.mouse.down();
    expect(await pressedAttr(toggle(page, 'filled-closed'))).toBe('overlay');
    expect(await cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(await resolveColor(page, T('filled-pressed-container-color')));
    expect(await toggle(page, 'filled-closed').locator('.ripple').count()).toBe(0);
    await page.mouse.up();
    await page.mouse.move(1, 1);
    await box(page, 'filled-open', 'Folder').hover();
    await page.mouse.down();
    expect(await pressedAttr(box(page, 'filled-open', 'Folder'))).toBe('overlay');
    expect(await cssOf(box(page, 'filled-open', 'Folder'), 'background-color')).toBe(await resolveColor(page, T('filled-pressed-item-container-color')));
    await page.mouse.up();
    await page.mouse.move(1, 1);

    // ripple: from the point of contact, in the pressed color of the look, clipped to the toggle; the container stays hovered.
    await mountFixtures(page, spec, { icons: true, system: 'm3-like' });
    await toggle(page, 'filled-closed').scrollIntoViewIfNeeded(); // a new page keeps the last one's scroll
    const b = await bounds(toggle(page, 'filled-closed'));
    await page.mouse.move(b.x + 10, b.y + 8);
    const hovered = await resolveColor(page, T('filled-hovered-container-color'));
    await expect.poll(() => cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(hovered);
    // Pressed once the hovered color has ended its motion: the poll passes on its last frames, where the color reads
    // as its end value and, a frame later, one channel a step of 1e-6 off it (Firefox).
    await motionEnded(toggle(page, 'filled-closed'));
    await page.mouse.down();
    expect(await pressedAttr(toggle(page, 'filled-closed'))).toBe('ripple');
    const ripple = toggle(page, 'filled-closed').locator('.ripple');
    await expect(ripple).toHaveCount(1);
    const layer = await ripple.evaluate((el) => {
      const own = el.getBoundingClientRect();
      const parent = el.parentElement!.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        x: Number.parseFloat(el.style.getPropertyValue('--_x')) + own.left - parent.left,
        y: Number.parseFloat(el.style.getPropertyValue('--_y')) + own.top - parent.top,
        color: s.backgroundColor,
        grow: Number.parseFloat(s.animationDuration) * 1000,
        fade: Number.parseFloat(s.transitionDuration) * 1000,
      };
    });
    expect(layer.x).toBeCloseTo(10, 0);
    expect(layer.y).toBeCloseTo(8, 0);
    expect(layer.color).toBe(await resolveColor(page, T('filled-pressed-container-color')));
    expect(layer.grow).toBe(await resolveToken(page, T('motion-feedback-duration'), 'duration'));
    expect(layer.fade).toBe(await resolveToken(page, T('motion-state-duration'), 'duration'));
    expect(await cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(hovered);
    await page.mouse.up();
    await page.mouse.move(1, 1);
    await expect(ripple).toHaveCount(0);
    // The open toggle's ripple is its open look's pressed color; an item's, the item look's, within the item.
    await toggle(page, 'filled-open').scrollIntoViewIfNeeded();
    const openToggle = await bounds(toggle(page, 'filled-open'));
    await page.mouse.move(openToggle.x + openToggle.width / 2, openToggle.y + openToggle.height / 2);
    await page.mouse.down();
    expect(await toggle(page, 'filled-open').locator('.ripple').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await resolveColor(page, T('filled-pressed-open-container-color')));
    await page.mouse.up();
    await page.mouse.move(1, 1);
    await box(page, 'filled-open', 'Folder').hover();
    await page.mouse.down();
    expect(await pressedAttr(box(page, 'filled-open', 'Folder'))).toBe('ripple');
    expect(await box(page, 'filled-open', 'Folder').locator('.ripple').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await resolveColor(page, T('filled-pressed-item-container-color')));
    await page.mouse.up();
    await page.mouse.move(1, 1);
    // From the center for the keyboard; whole at once where motion is reduced.
    await toggle(page, 'filled-closed').focus();
    await page.keyboard.down('Enter');
    const center = await ripple.evaluate((el) => {
      const own = el.getBoundingClientRect();
      return [Number.parseFloat(el.style.getPropertyValue('--_x')) / own.width, Number.parseFloat(el.style.getPropertyValue('--_y')) / own.height];
    });
    expect(center[0]).toBeCloseTo(0.5, 5);
    expect(center[1]).toBeCloseTo(0.5, 5);
    await page.keyboard.up('Enter');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.down('Enter');
    expect(await ripple.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await page.keyboard.up('Enter');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // dim: the pressed opacity on the whole control, no layer; only the container color stays with the state under it.
    await mountFixtures(page, spec, { icons: true, ...(await includingSystem('cupertino', 'fab-menu', 'm3-like')) });
    await override(page, { [T('filled-pressed-icon-color')]: 'rgb(0, 0, 255)', [T('filled-pressed-item-label-color')]: 'rgb(0, 128, 0)' });
    const resting = await cssOf(toggle(page, 'filled-closed'), 'background-color');
    await toggle(page, 'filled-closed').hover();
    await page.mouse.down();
    expect(await pressedAttr(toggle(page, 'filled-closed'))).toBe('dim');
    expect(await cssOf(toggle(page, 'filled-closed'), 'opacity')).toBe(await token(page, T('pressed-opacity')));
    expect(Number(await cssOf(toggle(page, 'filled-closed'), 'opacity'))).toBeLessThan(1);
    expect(await cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(resting);
    expect(await cssOf(toggle(page, 'filled-closed'), 'color')).toBe('rgb(0, 0, 255)');
    await page.mouse.up();
    await page.mouse.move(1, 1);
    const itemResting = await cssOf(box(page, 'filled-open', 'Folder'), 'background-color');
    await box(page, 'filled-open', 'Folder').hover();
    await page.mouse.down();
    expect(await pressedAttr(box(page, 'filled-open', 'Folder'))).toBe('dim');
    expect(await cssOf(box(page, 'filled-open', 'Folder'), 'opacity')).toBe(await token(page, T('pressed-opacity')));
    expect(await cssOf(box(page, 'filled-open', 'Folder'), 'background-color')).toBe(itemResting);
    expect(await cssOf(box(page, 'filled-open', 'Folder'), 'color')).toBe('rgb(0, 128, 0)');
    await page.mouse.up();
    await page.mouse.move(1, 1);

    // none: nothing changes; an unknown name is overlay.
    await mountFixtures(page, spec, { icons: true });
    await override(page, { '--tanrei-sys-behavior-pressed-feedback': 'none' });
    await toggle(page, 'filled-closed').hover();
    await expect.poll(() => cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(await resolveColor(page, T('filled-hovered-container-color')));
    // Pressed once the hovered color has ended its motion: the poll passes on its last frames, where the color reads
    // as its end value and, a frame later, one channel a step of 1e-6 off it (Firefox).
    await motionEnded(toggle(page, 'filled-closed'));
    const before = await cssOf(toggle(page, 'filled-closed'), 'background-color');
    await page.mouse.down();
    expect(await pressedAttr(toggle(page, 'filled-closed'))).toBe('none');
    expect(await cssOf(toggle(page, 'filled-closed'), 'background-color')).toBe(before);
    await page.mouse.up();
    await override(page, { '--tanrei-sys-behavior-pressed-feedback': 'sparkle' });
    await page.mouse.down();
    expect(await pressedAttr(toggle(page, 'filled-closed'))).toBe('overlay');
    await page.mouse.up();
  });

  test('FBM-10 corner smoothing and focus-style: cupertino eases the toggle’s and an item’s corners, the ring concentric, a pill staying round; acme shows keyboard focus as a glow on both', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    expect(await cssOf(toggle(page, 'filled-closed'), 'corner-top-left-shape')).toMatch(/^(round|superellipse\(1\)|)$/);
    // cupertino's smoothing, under a product on cupertino that includes the FAB menu from m3-like.
    await mountFixtures(page, spec, { icons: true, ...(await includingSystem('cupertino', 'fab-menu', 'm3-like')), fixtures: [fixture('menu', { inline: true, open: true }), fixture('closed', { inline: true })] });
    const supported = await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'));
    test.info().annotations.push({ type: 'corner-shape', description: supported ? 'eased with corner-shape' : 'not supported by this browser: circular fallback' });
    // A capsule (corner.full) stays round whatever the smoothing.
    await override(page, { [T('item-shape')]: 'var(--tanrei-sys-shape-corner-full)', [T('item-shape-pill')]: '1' });
    if (supported) expect(await cssOf(box(page, 'menu', 'Folder'), 'corner-top-left-shape')).toMatch(/^(round|superellipse\(1\))$/);
    // Square-ish corners: eased.
    await override(page, { [T('item-shape')]: '12px', [T('item-shape-pill')]: '0', [T('container-shape-medium')]: '12px', [T('container-shape-medium-pill')]: '0' });
    for (const locator of [toggle(page, 'closed'), box(page, 'menu', 'Folder')]) {
      if (supported) {
        expect(Number.parseFloat((await cssOf(locator, 'corner-top-left-shape')).replace(/^superellipse\(|\)$/g, ''))).toBeCloseTo(Math.log2(2.6), 3);
        expect(Number.parseFloat(await cssOf(locator, 'border-top-left-radius'))).toBeCloseTo(12 * 1.24, 2);
      } else expect(Number.parseFloat(await cssOf(locator, 'border-top-left-radius'))).toBe(12);
    }
    await tabTo(page, toggle(page, 'closed'));
    expect(await cssOf(toggle(page, 'closed'), 'corner-top-left-shape', '::after')).toBe(await cssOf(toggle(page, 'closed'), 'corner-top-left-shape'));

    // acme: a glow in the same two focus colors on the toggle and on an item.
    await mountFixtures(page, spec, { icons: true, system: 'acme', systemCss: await acmeSystemCss(), fixtures: [fixture('menu')] });
    await wire(page);
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('glow');
    await tabTo(page, toggle(page, 'menu'));
    expect(await toggle(page, 'menu').getAttribute('data-focus-style')).toBe('glow');
    expect(await cssOf(toggle(page, 'menu'), 'box-shadow', '::after')).not.toBe('none');
    expect(await cssOf(toggle(page, 'menu'), 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('item[Document]');
    expect(await item(page, 'menu', 'Document').getAttribute('data-focus-style')).toBe('glow');
    expect(await cssOf(box(page, 'menu', 'Document'), 'box-shadow', '::after')).not.toBe('none');
    expect(await cssOf(box(page, 'menu', 'Document'), 'outline-color')).toBe('rgba(0, 0, 0, 0)');
  });
});

test.describe('accessibility', () => {
  test('no axe violations in light and dark, closed and open in place, and open in the top layer', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      await mountFixtures(page, spec, { icons: true, theme });
      await motionEnded(page);
      const results = await new AxeBuilder({ page }).include('.stage').analyze();
      expect(results.violations, `${theme}: ${results.violations.map((v) => v.id).join(', ')}`).toEqual([]);
    }
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await wire(page);
    await toggle(page, 'menu').click();
    await motionEnded(page);
    const results = await new AxeBuilder({ page }).include('.stage').analyze();
    expect(results.violations, results.violations.map((v) => v.id).join(', ')).toEqual([]);
  });

  test('keyboard: the toggle is the only Tab stop; items take focus only from the menu', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true, fixtures: [fixture('menu')] });
    await surround(page);
    await page.locator('#before').focus();
    await tab(page);
    expect(await focused(page)).toBe('button#toggle');
    await tab(page);
    expect(await focused(page)).toBe('button#after');
    expect(await host(page, 'menu').evaluate((el) => [...el.querySelectorAll('tanrei-fab-menu-item')].map((it) => it.getAttribute('tabindex')))).toEqual(['-1', '-1', '-1']);
  });

  test('the items grow with 200% text size and wrap instead of clipping', async ({ page }) => {
    await mountFixtures(page, spec, { icons: true });
    const before = await bounds(box(page, 'filled-open', 'Document'));
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    const after = await bounds(box(page, 'filled-open', 'Document'));
    expect(after.width).toBeGreaterThan(before.width * 1.5);
    expect(after.height).toBeGreaterThanOrEqual(before.height * 2);
    expect(await item(page, 'filled-open', 'Document').locator('.label').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test.describe('fixtures', () => {
  for (const f of spec.fixtures) {
    test(`snapshot: ${f.id}`, async ({ page }) => {
      await mountFixtures(page, spec, { icons: true });
      await page.mouse.move(0, 0);
      await expectBaseline(page.locator(`[data-fixture="${f.id}"]`), [spec.name, `${f.id}.png`]);
    });
  }
});
