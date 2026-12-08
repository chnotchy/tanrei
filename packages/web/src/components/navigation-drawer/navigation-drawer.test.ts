// <tanrei-navigation-drawer>, its items, groups and sections, driven by specs/navigation-drawer.spec.json: a test's title
// cites each behaviour id it checks, every fixture has a baseline, and every value is read back from the tokens.
// NVD-78: the product's ARIA on the host is tested with every other control's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { atRest } from '../../../test/at-rest.js';
import { axTree } from '../../../test/ax-tree.js';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { bounds, css, override } from '../../../test/destinations.js';
import { type Fixture, type FixtureItem, acmeSystemCss, drawerWindow, fixturesDocument, loadSpec, mountFixtures, resolveColor, resolveToken, tab, tabTo, rootTokens, warnings, isRobotoMonoGlyphWarning } from '../../../test/harness.js';
import { coveredText } from '../../../test/covered-text.js';
import { pressHoldAsRun } from '../../../test/harsh.js';
import { appearingFixture, mountForAppearing } from '../../../test/first-frame.js';
import { type Frames, expectAnimated, expectFirstFrameAtRest, sampleFrames } from '../../../test/frames.js';
import { expectKeyPressOutlastsPointer } from '../../../test/key-press-pointer-leaves.js';
import { EVERY_ANIMATION, expectFromNextFrame, motionCount, motionEnded } from '../../../test/motions.js';
import { mirroring, mirroringAfterDirection } from '../../../test/mirror-word.js';
import { allSettled } from '../../../test/settled.js';
import { entrances, expectDrawnFromFirstFrame, loadOpen, mountOpenAgain, runsAtRest } from '../../../test/mounted-open.js';
import { withoutFocusVisibleOption } from '../../../test/focus-visible-option.js';
import { holdClock, releaseClock } from '../../../test/page-clock.js';
import { shownAgain } from '../../../test/shown-again.js';
import { STOPPED_AFTER, flingThenHold, strokes } from '../../../test/stopped-release.js';
import { clickCentre, heldPress } from '../../../test/watched-press.js';
import { middlePressAimed } from '../../../test/middle-press.js';
import { expectBaseline } from '../../../test/baseline.js';
import { controlledElements, controlledInTree } from '../../../test/controlled-list.js';
import { transitionsRun, watchTransitions } from '../../../test/transitions.js';
import { expectScrimTakenAwayAtClose } from '../../../test/scrim-at-close.js';
import { expectGlyphsKeptWhileClosing } from '../../../test/closing-glyphs.js';
import { STACKED_DIALOG, STACKED_LAYER, addStackedSurfaces, expectStackedInOrder, focusAmong, hitAmong, modalAmong, setOpenInOneTask } from '../../../test/stacked-surfaces.js';
import { CONTROL_HEIGHTS, atControlHeight } from '../../../test/control-height.js';
import { contrastChecked } from '../../../test/contrast-checked.js';
import { restyle } from '../../../test/restyle.js';
import { askForFrame } from '../../../test/frame-asked.js';

const spec = loadSpec('navigation-drawer');
type P = Page;
const drawer = (page: P, id: string) => page.locator(`[data-fixture="${id}"] tanrei-navigation-drawer`);
const item = (page: P, id: string, n: number) => drawer(page, id).locator('tanrei-navigation-drawer-item').nth(n);
const group = (page: P, id: string, n: number) => drawer(page, id).locator('tanrei-navigation-drawer-group').nth(n);
/** A destination's cell: its native button or link. */
const cell = (page: P, id: string, n: number) => item(page, id, n).locator('.cell');
/** A group's own row (its shadow root comes before its items' in the order a locator reads). */
const groupRow = (page: P, id: string, n: number) => group(page, id, n).locator('.cell').first();
const panel = (page: P, id: string) => drawer(page, id).locator('.drawer');
const menu = (page: P, id: string) => drawer(page, id).locator('tanrei-button[slot="header-button"]').first();
const T = (name: string) => `--tanrei-comp-navigation-drawer-${name}`;
const d = (value: string, label: string, icon = '', props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'destination', props: { value, label, ...(icon ? { icon } : {}), ...props } });
const section = (heading: string, items: FixtureItem[], props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'section', props: { title: heading, ...props }, items });
const grp = (label: string, items: FixtureItem[], props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'group', props: { label, ...props }, items });
/** A link destination without a value of its own: its href stands for it (NVD-59). */
const link = (label: string, href: string, props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'destination', props: { label, href, ...props } });
const MENU: FixtureItem = { kind: 'header-button', props: { label: 'Menu' }, content: 'menu' };
const MAIN: FixtureItem = { kind: 'main-action', props: { label: 'Compose' }, content: 'edit' };
const MAIL = [d('inbox', 'Inbox', 'inbox', { trailingText: '24' }), d('sent', 'Sent', 'send'), d('drafts', 'Drafts', 'draft'), d('trash', 'Trash', 'delete')];
const fixture = (id: string, items: FixtureItem[], props: Fixture['props'] = {}): Fixture => ({ id, props: { open: true, value: 'inbox', label: 'Mail', ...props }, items });
/** The item container of a destination (a badge has a container of its own inside it). */
const box = (page: P, id: string, n: number) => item(page, id, n).locator('.row > .container');
/** A collapsible drawer with a menu button, collapsed unless `props` says otherwise. */
const rail = (id: string, items: FixtureItem[], props: Fixture['props'] = {}): Fixture => fixture(id, [MENU, ...items], { collapsible: true, expanded: false, ...props });
const only = (...ids: string[]) => spec.fixtures.filter((f) => ids.includes(f.id));
const mount = (page: P, fixtures: Fixture[], options: Parameters<typeof mountFixtures>[2] = {}) => mountFixtures(page, spec, { icons: true, fixtures, ...options });
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const px = (page: P, name: string) => resolveToken(page, name);
const shadowOf = (page: P, n: string) =>
  page.evaluate((name) => {
    const p = document.createElement('div');
    p.style.boxShadow = `var(${name})`;
    document.body.appendChild(p);
    const v = getComputedStyle(p).boxShadow;
    p.remove();
    return v;
  }, n);
const centre = (box: { x: number; y: number; width: number; height: number }) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/**
 * A one-line text against the box that cuts it: where its first and its last character are laid out, whether it
 * overflows the box (so an ellipsis is drawn), and the box's own direction and `text-overflow`.
 */
const cutEnds = (locator: Locator) =>
  locator.evaluate((el) => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode() as Text;
    const at = (index: number) => {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      const { left, right } = range.getBoundingClientRect();
      return { left, right };
    };
    const { left, right } = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return { box: { left, right }, first: at(0), last: at(text.length - 1), overflows: el.scrollWidth > el.clientWidth, direction: style.direction, textOverflow: style.textOverflow, dir: el.getAttribute('dir') };
  });
/** A long right-to-left label. */
const ARABIC_LONG = 'في انتظار مراجعة ثانية من فريق إمكانية الوصول';
/** Sets the drawer's props and waits for the update that draws them. */
const setProps = (page: P, id: string, props: Record<string, unknown>) =>
  drawer(page, id).evaluate(async (el: any, p) => {
    Object.assign(el, p);
    await el.updateComplete;
    for (const child of el.querySelectorAll('*')) await (child as any).updateComplete;
  }, props);

type Condition = 'unselected' | 'selected' | 'collapsed-unselected' | 'collapsed-selected';
/** What a cell draws: its item container (the active indicator), icon indicator, icon, label (the short label while collapsed), trailing text and opacity. */
const drawn = (locator: Locator) =>
  locator.evaluate((el) => {
    const root = el.shadowRoot!;
    const style = (s: string) => {
      const e = root.querySelector(s);
      return e ? getComputedStyle(e) : null;
    };
    const collapsed = root.querySelector('.cell')!.classList.contains('collapsed');
    return {
      container: style('.indicator')!.backgroundColor,
      indicator: style('.icon-indicator')!.backgroundColor,
      icon: style('.icon')?.color ?? null,
      label: style(collapsed ? '.short' : '.label')!.color,
      trailing: style('.trailing-text')?.color ?? null,
      opacity: style('.cell')!.opacity,
    };
  });
const expected = async (page: P, condition: Condition, state = '', { icon = true, trailing = false } = {}) => {
  const name = (part: string) => T(`${condition}-${state ? `${state}-` : ''}item-${part}-color`);
  return {
    container: await resolveColor(page, name('container')),
    indicator: await resolveColor(page, name('icon-indicator')),
    icon: icon ? await resolveColor(page, name('icon')) : null,
    label: await resolveColor(page, name('label')),
    trailing: trailing ? await resolveColor(page, name('trailing-text')) : null,
    opacity: state ? await token(page, T(`${state}-opacity`)) : '1',
  };
};
const wire = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const r of document.querySelectorAll<any>('tanrei-navigation-drawer')) {
      for (const type of ['change', 'reselect', 'close', 'expandedchange', 'toggle']) {
        r.addEventListener(type, (e: any) => {
          if (type === 'toggle') log.push(`toggle:${e.target.label}:${e.detail.open}:${e.target.open}`);
          else if (type === 'expandedchange') log.push(`expandedchange:${e.detail.expanded}:${r.expanded}:${r.open}`);
          else log.push(`${type}${e.detail ? `:${e.detail.value}:${r.value}` : `:${r.open}`}`);
        });
      }
    }
  });
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
/**
 * A fast drag toward the start edge, released while still moving (NVD-20's fling): dispatched in the page, each event
 * stamped 8 ms after the one before — the time the finger was there, as a touchscreen stamps it. The drawer measures a
 * release's velocity on those stamps, so a fling is a fling however late the test's commands reach a loaded browser.
 */
const fling = (page: P, id: string, from: { x: number; y: number }, moves: number[]) =>
  page.evaluate(
    async ([id, x, y, moves]) => {
      const drawer = document.querySelector(`[data-fixture="${id}"] tanrei-navigation-drawer`)!;
      const target = drawer.shadowRoot!.elementFromPoint(x, y)!;
      let stamp = performance.now();
      const at = (type: string, xx: number) => {
        const event = new PointerEvent(type, { bubbles: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: xx, clientY: y });
        Object.defineProperty(event, 'timeStamp', { value: stamp });
        return event;
      };
      target.dispatchEvent(at('pointerdown', x));
      for (const xx of moves) {
        await new Promise((resolve) => setTimeout(resolve, 8));
        stamp += 8;
        target.dispatchEvent(at('pointermove', xx));
      }
      target.dispatchEvent(at('pointerup', moves.at(-1)!));
    },
    [id, from.x, from.y, moves] as const,
  );
/** What has focus: a destination by its value, a group by its label, a header button by its label, anything else by its id or tag. */
const activeValue = (page: P) =>
  page.evaluate(() => {
    const active = document.activeElement;
    if (active?.localName === 'tanrei-navigation-drawer-item') return active.getAttribute('value');
    if (active?.localName === 'tanrei-navigation-drawer-group') return `group:${(active as any).label}`;
    if (active?.getAttribute('slot') === 'header-button') return `header-button:${active.getAttribute('label')}`;
    let deep: Element | null | undefined = active;
    while (deep?.shadowRoot?.activeElement) deep = deep.shadowRoot.activeElement;
    return deep?.id || deep?.localName || null;
  });

test.describe('activation and selection', () => {
  test('NVD-1: a pointer, Enter, Space or click() emits change once with the value (the drawer already holds a button’s), and reselect on the selected destination; a link takes Enter and not Space, and is not selected by it', async ({ page }) => {
    await mount(page, [fixture('r', MAIL)]);
    await wire(page);
    await cell(page, 'r', 1).click();
    await cell(page, 'r', 1).click();
    await tabTo(page, cell(page, 'r', 2));
    await page.keyboard.press('Enter');
    await tabTo(page, cell(page, 'r', 3));
    await page.keyboard.press('Space');
    await item(page, 'r', 0).evaluate((el: HTMLElement) => el.click());
    expect(await log(page)).toEqual(['change:sent:sent', 'reselect:sent:sent', 'change:drafts:drafts', 'change:trash:trash', 'change:inbox:inbox']);
    // Collapsed, the same.
    await mount(page, [rail('c', MAIL)]);
    await wire(page);
    await cell(page, 'c', 2).click();
    expect(await log(page)).toEqual(['change:drafts:drafts']);
    // A link: Enter activates it, Space does not. The drawer says so and follows the link; it does not select it
    // (NVD-60): its value is still the page's, until the page says otherwise.
    await mount(page, [fixture('l', MAIL.map((x) => ({ ...x, props: { ...x.props, href: `#${x.props.value}` } })))]);
    await wire(page);
    // A press on the page first: Safari on macOS starts Tab nowhere in a document nothing was pressed in.
    await page.mouse.click(700, 5);
    await tabTo(page, cell(page, 'l', 1));
    await page.keyboard.press('Space');
    expect(await log(page)).toEqual([]);
    await page.keyboard.press('Enter');
    expect(await log(page)).toEqual(['change:sent:inbox']);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#sent');
    await expect(cell(page, 'l', 0)).toHaveAttribute('aria-current', 'page');
    // The page shown next says where the product is; the same link is then the selected one.
    await setProps(page, 'l', { value: 'sent' });
    await page.keyboard.press('Enter');
    expect(await log(page)).toEqual(['change:sent:inbox', 'reselect:sent:sent']);
  });

  test('NVD-2: a disabled destination emits nothing, is not focusable and is exposed as disabled', async ({ page }) => {
    await mount(page, only('standard-disabled', 'collapsed-disabled'));
    await wire(page);
    await cell(page, 'standard-disabled', 2).dispatchEvent('click');
    await item(page, 'standard-disabled', 2).evaluate((el: HTMLElement) => el.click());
    await item(page, 'collapsed-disabled', 2).evaluate((el: HTMLElement) => el.click());
    expect(await log(page)).toEqual([]);
    await expect(drawer(page, 'standard-disabled').getByRole('button', { name: 'Drafts' })).toBeDisabled();
    await expect(drawer(page, 'collapsed-disabled').getByRole('button', { name: 'Starred' })).toBeDisabled();
    await tabTo(page, cell(page, 'standard-disabled', 1));
    await tab(page);
    expect(await activeValue(page)).toBe('trash');
  });

  test('NVD-3: the selected destination — in a section, a group or neither — is drawn from the selected parts, every other from the unselected; collapsed, from collapsed-selected and collapsed-unselected; a value naming none draws none selected and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [...only('standard', 'standard-no-icons', 'groups', 'collapsed'), fixture('unknown', MAIL, { value: 'nowhere' })], { reducedMotion: true });
    await page.mouse.move(700, 10);
    await expect.poll(() => drawn(item(page, 'standard', 0))).toEqual(await expected(page, 'selected', '', { trailing: true }));
    expect(await drawn(item(page, 'standard', 1))).toEqual(await expected(page, 'unselected'));
    expect(await drawn(item(page, 'standard', 5))).toEqual(await expected(page, 'unselected', '', { trailing: true }));
    expect(await drawn(item(page, 'standard-no-icons', 1))).toEqual(await expected(page, 'selected', '', { icon: false, trailing: true }));
    // In an open group: the destination itself.
    expect(await drawn(item(page, 'groups', 2))).toEqual(await expected(page, 'selected', '', { icon: false }));
    // Collapsed: the collapsed conditions (the trailing text is there, and not drawn: NVD-32).
    const collapsed = { ...(await expected(page, 'collapsed-selected')), trailing: await resolveColor(page, T('collapsed-selected-item-trailing-text-color')) };
    expect(await drawn(item(page, 'collapsed', 0))).toEqual(collapsed);
    expect(await drawn(item(page, 'collapsed', 1))).toEqual(await expected(page, 'collapsed-unselected'));
    for (const n of [0, 1, 2, 3]) expect((await drawn(item(page, 'unknown', n))).container).toBe(await resolveColor(page, T('unselected-item-container-color')));
    await expect.poll(() => seen.filter((w) => w.includes('NVD-3)')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/value "nowhere" names no destination; none is drawn selected \(NVD-3\)/);
  });

  test('NVD-29: two destinations with one value — the first in reading order is selected, and it is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixture('r', [section('A', [d('x', 'First', 'inbox')]), section('B', [d('x', 'Second', 'send')])], { value: 'x' })]);
    await expect(cell(page, 'r', 0)).toHaveAttribute('aria-current', 'page');
    await expect(cell(page, 'r', 1)).not.toHaveAttribute('aria-current');
    await expect.poll(() => seen.filter((w) => w.includes('NVD-29')).length).toBe(1);
  });

  test('NVD-24: an empty destination label still renders and is reported; so is a modal drawer without a label', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixture('r', [d('a', 'A', 'inbox'), d('blank', '', 'send')], { value: 'a' })]);
    await expect(cell(page, 'r', 1)).toBeVisible();
    await mount(page, [fixture('m', [d('a', 'A', 'inbox')], { variant: 'modal', label: '', value: 'a' })]);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-24')).length).toBe(2);
    expect(seen.join('\n')).toMatch(/a destination \(value "blank"\) has an empty label/);
    expect(seen.join('\n')).toMatch(/label is empty, so the modal drawer is a dialog without a name/);
  });
});

/**
 * NVD-4's walk: for each condition, in both forms, its cell at rest, hovered, pressed and focused by the pointer, and
 * focused from the keyboard; then a group's row hovered, and acme's order of the three states. Each entry is a test of
 * its own on a page it mounts; the coverage test below holds that every (condition, state) pair the one test walked is
 * walked exactly once, in its order.
 */
const NVD_4_CONDITIONS: [Fixture, number, Condition][] = [
  [fixture('r', MAIL.slice(1)), 1, 'unselected'],
  [fixture('r', MAIL.slice(1), { value: 'drafts' }), 1, 'selected'],
  [rail('r', MAIL.slice(1)), 0, 'collapsed-unselected'],
  [rail('r', MAIL.slice(1), { value: 'sent' }), 0, 'collapsed-selected'],
];
const NVD_4_WALK: ({ part: 'pointer' | 'keyboard'; f: Fixture; n: number; condition: Condition; states: string[] } | { part: 'a group’s row, hovered' | 'under acme, pressed beats focused beats hovered' })[] = [
  ...NVD_4_CONDITIONS.flatMap(([f, n, condition]) => [
    { part: 'pointer' as const, f, n, condition, states: ['rest', 'hovered', 'pressed', 'pointer focus'] },
    { part: 'keyboard' as const, f, n, condition, states: ['focused'] },
  ]),
  { part: 'a group’s row, hovered' },
  { part: 'under acme, pressed beats focused beats hovered' },
];

test('NVD-4: the parts of the state walk check each condition in each state, the group’s row and acme exactly once, in order', () => {
  expect(NVD_4_WALK.flatMap((unit) => ('f' in unit ? unit.states.map((state) => `${unit.condition}/${state}`) : [unit.part]))).toEqual([
    ...(['unselected', 'selected', 'collapsed-unselected', 'collapsed-selected'] as const).flatMap((condition) => ['rest', 'hovered', 'pressed', 'pointer focus', 'focused'].map((state) => `${condition}/${state}`)),
    'a group’s row, hovered',
    'under acme, pressed beats focused beats hovered',
  ]);
  expect(new Set(NVD_4_WALK.map((unit) => ('f' in unit ? `${unit.condition}, ${unit.states.join(', ')}` : unit.part))).size).toBe(NVD_4_WALK.length);
});

test.describe('states, press and focus', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    await acmeSystemCss();
  });

  // One test for each part of NVD_4_WALK, each on a page it mounts and with the whole of the time limit: the walk in one
  // test mounted the drawer ten times and took 18 s in WebKit on a CI runner, over half of 30 s.
  for (const unit of NVD_4_WALK) {
    test(`NVD-4: each state draws the cell from that state’s tokens of its condition, in both forms and on a group’s row; pointer focus is not the focused state — ${'f' in unit ? `${unit.condition}, ${unit.states.join(', ')}` : unit.part}`, async ({ page, browserName }) => {
      if (unit.part === 'pointer' || unit.part === 'keyboard') {
        const { f, n, condition } = unit;
        if (unit.part === 'keyboard') {
          await mount(page, [f]);
          await page.mouse.click(700, 10);
          await tabTo(page, cell(page, 'r', n));
          await expect.poll(() => drawn(item(page, 'r', n)), `${condition} focused`).toEqual(await expected(page, condition, 'focused'));
          return;
        }
        await mount(page, [f]);
        await page.mouse.move(700, 10);
        await expect.poll(() => drawn(item(page, 'r', n)), condition).toEqual(await expected(page, condition));
        await cell(page, 'r', n).hover();
        await expect.poll(() => drawn(item(page, 'r', n)), `${condition} hovered`).toEqual(await expected(page, condition, 'hovered'));
        await page.mouse.down();
        await expect.poll(() => drawn(item(page, 'r', n)), `${condition} pressed`).toEqual(await expected(page, condition, 'pressed'));
        await page.mouse.up();
        await page.mouse.move(700, 10);
        if (browserName !== 'webkit') await expect(cell(page, 'r', n)).toBeFocused();
        const now = condition.startsWith('collapsed') ? 'collapsed-selected' : 'selected';
        await expect.poll(() => drawn(item(page, 'r', n)), `${condition} pointer focus`).toEqual(await expected(page, now));
        return;
      }
      if (unit.part === 'a group’s row, hovered') {
        // A group's row, from the unselected condition.
        await mount(page, [fixture('g', [d('home', 'Home', 'home'), grp('Projects', [d('a', 'A')], { icon: 'folder' })], { value: 'home' })]);
        await page.mouse.move(700, 10);
        await groupRow(page, 'g', 0).hover();
        await expect.poll(() => drawn(group(page, 'g', 0))).toEqual(await expected(page, 'unselected', 'hovered'));
        return;
      }
      expect(unit.part).toBe('under acme, pressed beats focused beats hovered');
      // Under acme the three states differ: pressed beats focused beats hovered.
      await mount(page, [fixture('r', MAIL)], { system: 'acme', systemCss: await acmeSystemCss() });
      const bg = () => css(item(page, 'r', 0).locator('.indicator'), 'background-color');
      const [rest, hovered, focus, down] = await Promise.all(['', 'hovered-', 'focused-', 'pressed-'].map((s) => resolveColor(page, T(`selected-${s}item-container-color`))));
      expect(new Set([rest, hovered, focus, down]).size).toBe(4);
      await page.mouse.move(700, 10);
      await expect.poll(bg).toBe(rest);
      await cell(page, 'r', 0).hover();
      await expect.poll(bg).toBe(hovered);
      await tabTo(page, cell(page, 'r', 0));
      await expect.poll(bg).toBe(focus);
      await page.keyboard.down('Space');
      await expect.poll(bg).toBe(down);
      await page.keyboard.up('Space');
    });
  }

  test('NVD-5: keyboard focus shows the ring around the item container, without animation, in both forms; pointer focus does not', async ({ page }) => {
    await mount(page, [fixture('r', MAIL), rail('c', MAIL)]);
    const [outer, offset, inner] = await Promise.all(['--tanrei-sys-focus-outer-width', '--tanrei-sys-focus-offset', '--tanrei-sys-focus-inner-width'].map((n) => resolveToken(page, n)));
    const container = (id: string, n: number) => item(page, id, n).locator('.container');
    await cell(page, 'r', 1).click();
    await expect(container('r', 1)).toHaveCSS('outline-style', 'none');
    for (const id of ['r', 'c']) {
      await tabTo(page, cell(page, id, 2));
      await expect(container(id, 2)).toHaveCSS('outline-style', 'solid');
      await expect(container(id, 2)).toHaveCSS('outline-width', `${outer}px`);
      await expect(container(id, 2)).toHaveCSS('outline-offset', `${offset + inner}px`);
      expect(await css(container(id, 2), 'transition-property')).not.toContain('outline');
    }
  });

  test('NVD-6: the hit area is the whole cell — the drawer’s width, with half of container.gap above and below, never below the minimum target — in both forms; where the cell and the gap give less, the cell is drawn higher, never its hit area over a neighbour’s; hover over any of it answers on the item container', async ({ page }) => {
    await mount(page, [fixture('r', MAIL), rail('c', MAIL)], { reducedMotion: true });
    const [gap, pointer, medium] = await Promise.all([T('container-gap-medium'), '--tanrei-sys-target-pointer', T('item-container-height-medium')].map((n) => px(page, n)));
    for (const id of ['r', 'c']) {
      await drawer(page, id).scrollIntoViewIfNeeded();
      const box = await bounds(cell(page, id, 1));
      const p = await bounds(panel(page, id));
      expect([box.x, box.width], id).toEqual([p.x, p.width]);
      // The cell is drawn at its container height, which with the gap already reaches the target in the default system.
      expect(box.height, id).toBeCloseTo(medium, 1);
      const hit = await cell(page, id, 1).evaluate((el) => Number.parseFloat(getComputedStyle(el, '::before').height));
      expect(hit, id).toBeCloseTo(Math.max(box.height + gap, pointer), 1);
      const at = (x: number, y: number) => page.evaluate(([xx, yy]) => document.elementFromPoint(xx, yy)?.closest('tanrei-navigation-drawer-item')?.getAttribute('value') ?? null, [x, y]);
      expect(await at(box.x + 2, box.y + 2), id).toBe('sent');
      // To the drawer's end edge: the resize handle's band lies wholly beside it (NVD-96).
      expect(await at(box.x + box.width - 1, box.y + box.height - 2), id).toBe('sent');
      expect(await at(box.x + 2, box.y + box.height + 2), id).toBe('drafts');
      await page.mouse.move(box.x + box.width - 1, box.y + 2);
      await expect.poll(() => css(item(page, id, 1).locator('.indicator'), 'background-color'), id).toBe(await resolveColor(page, T(`${id === 'c' ? 'collapsed-' : ''}unselected-hovered-item-container-color`)));
    }
    // A press on a row's last pixel chooses the row, in both forms.
    await wire(page);
    for (const id of ['r', 'c']) {
      await drawer(page, id).scrollIntoViewIfNeeded();
      const last = await bounds(cell(page, id, 2));
      await page.mouse.click(last.x + last.width - 1, last.y + last.height / 2);
      expect(await drawer(page, id).evaluate((el: any) => el.value), id).toBe('drafts');
    }
    expect(await log(page)).toEqual(['change:drafts:drafts', 'change:drafts:drafts']);
    // A system whose cells and gap give less still reaches the target: the cell is drawn higher, the target less the
    // gap, and its hit area stays the cell and half the gap around it, never over a neighbour's cell (BTN-5).
    for (const narrow of [0, 2]) {
      await override(page, { [T('item-container-height-medium')]: '20px', [T('container-gap-medium')]: `${narrow}px` });
      await drawer(page, 'r').scrollIntoViewIfNeeded();
      const drawnCell = await bounds(cell(page, 'r', 1));
      expect(drawnCell.height, `gap ${narrow}`).toBeCloseTo(pointer - narrow, 1);
      expect(await cell(page, 'r', 1).evaluate((el) => Number.parseFloat(getComputedStyle(el, '::before').height)), `gap ${narrow}`).toBeCloseTo(pointer, 1);
      const next = await bounds(cell(page, 'r', 2));
      expect(next.y - (drawnCell.y + drawnCell.height), `gap ${narrow}`).toBeCloseTo(narrow, 1);
      const at = (x: number, y: number) => page.evaluate(([xx, yy]) => document.elementFromPoint(xx, yy)?.closest('tanrei-navigation-drawer-item')?.getAttribute('value') ?? null, [x, y]);
      expect(await at(drawnCell.x + 2, drawnCell.y + drawnCell.height - 1), `gap ${narrow}`).toBe('sent');
      expect(await at(next.x + 2, next.y + 1), `gap ${narrow}`).toBe('drafts');
    }
  });

  test('NVD-7: a disabled cell is drawn from the disabled tokens of its condition, its trailing content kept', async ({ page }) => {
    await mount(page, [
      fixture('r', [d('inbox', 'Inbox', 'inbox', { disabled: true, trailingText: '3' }), d('sent', 'Sent', 'send', { disabled: true, trailingText: 'New' })]),
      rail('c', [d('inbox', 'Inbox', 'inbox', { disabled: true }), d('sent', 'Sent', 'send', { disabled: true })]),
    ]);
    await page.mouse.move(700, 10);
    await expect.poll(() => drawn(item(page, 'r', 0))).toEqual(await expected(page, 'selected', 'disabled', { trailing: true }));
    await expect.poll(() => drawn(item(page, 'r', 1))).toEqual(await expected(page, 'unselected', 'disabled', { trailing: true }));
    await expect(item(page, 'r', 1).locator('.trailing-text')).toBeVisible();
    await expect.poll(() => drawn(item(page, 'c', 0))).toEqual(await expected(page, 'collapsed-selected', 'disabled'));
    await expect.poll(() => drawn(item(page, 'c', 1))).toEqual(await expected(page, 'collapsed-unselected', 'disabled'));
  });

  test('NVD-8: a press that ends within a frame — Enter, Space, a click — is shown at once and for at least press-hold', async ({ page }) => {
    for (const [name, activate] of [
      ['Enter', () => page.keyboard.press('Enter')],
      ['Space', () => page.keyboard.press('Space')],
      ['click', () => clickCentre(page, cell(page, 'r', 1))],
    ] as const) {
      await mount(page, [fixture('r', MAIL)]);
      const hold = await resolveToken(page, '--tanrei-sys-motion-duration-press-hold', 'duration');
      expect(hold, name).toBe(pressHoldAsRun(100));
      await cell(page, 'r', 1).evaluate((el: HTMLElement) => el.focus());
      await item(page, 'r', 1)
        .locator('.container')
        .evaluate((el) => {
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

  test('NVD-8: a destination and a group pressed by Space stay pressed while the key is down, though the pointer resting over them leaves; the keyup ends the press', async ({ page }) => {
    await mount(page, [fixture('g', [...MAIL, grp('Folders', [d('work', 'Work'), d('home', 'Home')])])]);
    await expectKeyPressOutlastsPointer(page, { control: cell(page, 'g', 1) });
    await expectKeyPressOutlastsPointer(page, { control: groupRow(page, 'g', 0) });
  });

  test('NVD-9: overlay (default), ripple (m3-like), dim (cupertino) and none each answer the press; an unknown name is the first', async ({ page }) => {
    const press = async (system?: string, feedback?: string) => {
      await mount(page, [fixture('r', MAIL)], system ? { system } : {});
      if (feedback) await override(page, { '--tanrei-sys-behavior-pressed-feedback': feedback });
      await override(page, { [T('unselected-pressed-item-label-color')]: 'rgb(0, 0, 255)' });
      const c = cell(page, 'r', 1);
      const fill = item(page, 'r', 1).locator('.indicator');
      await c.hover();
      await expect.poll(() => css(fill, 'background-color')).toBe(await resolveColor(page, T('unselected-hovered-item-container-color')));
      // Pressed once the hovered color has ended its motion: the poll passes on its last frames, where the color reads
      // as its end value and, a frame later, one channel a step of 1e-6 off it (Firefox).
      await motionEnded(item(page, 'r', 1));
      const hovered = await css(fill, 'background-color');
      await page.mouse.down();
      const container = item(page, 'r', 1).locator('.container');
      const result = {
        pressed: await container.getAttribute('data-pressed'),
        bg: await css(fill, 'background-color'),
        hovered,
        label: await css(item(page, 'r', 1).locator('.label'), 'color'),
        ripple: await container.locator('.ripple').count(),
        opacity: await css(c, 'opacity'),
      };
      await page.mouse.move(700, 10);
      await page.mouse.up();
      return result;
    };
    const overlay = await press();
    expect(overlay).toMatchObject({ pressed: 'overlay', ripple: 0, label: 'rgb(0, 0, 255)' });
    expect(overlay.bg).toBe(await resolveColor(page, T('unselected-pressed-item-container-color')));
    const ripple = await press('m3-like');
    expect(ripple).toMatchObject({ pressed: 'ripple', ripple: 1, label: 'rgb(0, 0, 255)' });
    expect(ripple.bg).toBe(ripple.hovered);
    const dim = await press('cupertino');
    expect(dim).toMatchObject({ pressed: 'dim', ripple: 0, label: 'rgb(0, 0, 255)' });
    expect(dim.opacity).toBe(await token(page, T('pressed-opacity')));
    const none = await press(undefined, 'none');
    expect(none).toMatchObject({ pressed: 'none', ripple: 0 });
    expect(none.bg).toBe(none.hovered);
    expect((await press(undefined, 'sparkle')).pressed).toBe('overlay');
    await mount(page, [fixture('r', MAIL)], { system: 'm3-like' });
    await page.mouse.click(700, 10);
    await tabTo(page, cell(page, 'r', 1));
    await page.keyboard.down('Enter');
    const layer = await item(page, 'r', 1)
      .locator('.ripple')
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { x: Number.parseFloat(el.style.getPropertyValue('--_x')) / el.getBoundingClientRect().width, grow: Number.parseFloat(s.animationDuration) * 1000, fade: Number.parseFloat(s.transitionDuration) * 1000 };
      });
    await page.keyboard.up('Enter');
    expect(layer.x).toBeCloseTo(0.5, 5);
    expect(layer.grow).toBe(await resolveToken(page, T('motion-feedback-duration'), 'duration'));
    expect(layer.fade).toBe(await resolveToken(page, T('motion-state-duration'), 'duration'));
  });

  test('NVD-10 corner smoothing and focus-style: cupertino eases the item containers’ and the modal drawer’s end corners; acme shows focus as a glow', async ({ page }) => {
    await mount(page, [fixture('r', MAIL), fixture('m', MAIL, { variant: 'modal' })], { system: 'cupertino' });
    expect(await token(page, '--tanrei-sys-shape-corner-smoothing')).toBe('0.6');
    const c = item(page, 'r', 0).locator('.container');
    const radius = await px(page, T('item-container-shape'));
    if (await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'))) {
      if (radius > 0) {
        expect(Number.parseFloat((await css(c, 'corner-top-left-shape')).replace(/^superellipse\(|\)$/g, ''))).toBeCloseTo(Math.log2(2.6), 3);
        expect(Number.parseFloat(await css(c, 'border-top-left-radius'))).toBeCloseTo(radius * 1.24, 1);
      }
      const p = panel(page, 'm');
      expect(Number.parseFloat((await css(p, 'corner-top-right-shape')).replace(/^superellipse\(|\)$/g, ''))).toBeCloseTo(Math.log2(2.6), 3);
      expect(Number.parseFloat(await css(p, 'border-top-right-radius'))).toBeCloseTo((await px(page, T('container-shape-modal'))) * 1.24, 1);
    } else expect(Number.parseFloat(await css(c, 'border-top-left-radius'))).toBe(radius);

    await mount(page, [fixture('r', MAIL)], { system: 'acme', systemCss: await acmeSystemCss() });
    expect(await token(page, '--tanrei-sys-behavior-focus-style')).toBe('glow');
    await override(page, { '--tanrei-sys-focus-inner-width': '1px', '--tanrei-sys-color-focus-ring-inner': 'rgb(255, 255, 255)' });
    const outer = await px(page, '--tanrei-sys-focus-outer-width');
    await page.mouse.click(700, 10);
    await tabTo(page, cell(page, 'r', 1));
    const container = item(page, 'r', 1).locator('.container');
    expect(await css(container, 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(container, 'box-shadow', '::after')).toBe(`rgb(255, 255, 255) 0px 0px 1px 1px, ${await resolveColor(page, '--tanrei-sys-color-focus-ring')} 0px 0px ${outer}px ${outer + 1}px`);
    await expect(cell(page, 'r', 1)).toHaveAttribute('data-focus-style', 'glow');
  });
});

test.describe('drawing', () => {
  test('NVD-11: container.width expanded and collapsed.container.width collapsed, beside the start inset, the parent’s full height, its variant’s color, elevation and end corners (start corners square) and end edge; mirrored in right-to-left', async ({ page }) => {
    await mount(page, [fixture('s', MAIL), fixture('m', MAIL, { variant: 'modal' }), rail('c', MAIL)], { reducedMotion: true });
    const [width, column, edge] = await Promise.all([T('container-width'), T('collapsed-container-width-medium'), T('outline-width')].map((n) => px(page, n)));
    for (const [id, variant, w] of [
      ['s', 'standard', width],
      ['m', 'modal', width],
      ['c', 'standard', column],
    ] as const) {
      const p = panel(page, id);
      const box = await bounds(p);
      expect(box.width, id).toBeCloseTo(w, 2);
      expect(await css(p, 'background-color'), id).toBe(await resolveColor(page, T(`container-color-${variant}`)));
      expect(await css(p, 'box-shadow'), id).toBe(await shadowOf(page, T(`container-elevation-${variant}`)));
      const shape = await px(page, T(`container-shape-${variant}`));
      expect([await css(p, 'border-top-left-radius'), await css(p, 'border-bottom-left-radius')], id).toEqual(['0px', '0px']);
      expect(Number.parseFloat(await css(p, 'border-top-right-radius')), id).toBeCloseTo(shape, 1);
      const line = drawer(page, id).locator('.edge');
      expect(await css(line, 'background-color'), id).toBe(await resolveColor(page, T(`outline-color-${variant}`)));
      const l = await bounds(line);
      expect(l.x + l.width, id).toBeCloseTo(box.x + box.width, 2);
      expect(l.width, id).toBeCloseTo(edge, 2);
    }
    const [stage, s] = [await bounds(page.locator('[data-fixture="s"]')), await bounds(panel(page, 's'))];
    expect([s.x, s.y, s.height]).toEqual([stage.x, stage.y, stage.height]);
    const m = await bounds(panel(page, 'm'));
    expect([m.x, m.y, m.height]).toEqual([0, 0, page.viewportSize()!.height]);
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    await expect.poll(async () => (await bounds(panel(page, 'm'))).x).toBe(page.viewportSize()!.width - width);
    expect(await css(panel(page, 'm'), 'border-top-right-radius')).toBe('0px');
    expect(Number.parseFloat(await css(panel(page, 'm'), 'border-top-left-radius'))).toBeGreaterThan(0);
  });

  test('NVD-12: the header and then, header.gap below, the items; padding-block measured to the first cell; container.gap between cells; the items scroll and the header stays', async ({ page }) => {
    await mount(page, [fixture('r', [MENU, ...MAIL, ...Array.from({ length: 12 }, (_, i) => d(`x${i}`, `More ${i}`, 'label'))], { collapsible: true }), fixture('bare', MAIL)], { reducedMotion: true });
    const [pb, gap, headerGap] = await Promise.all([T('container-padding-block'), T('container-gap-medium'), T('header-gap')].map((n) => px(page, n)));
    const p = await bounds(panel(page, 'r'));
    const button = await bounds(menu(page, 'r'));
    expect(button.y - p.y).toBeCloseTo(pb, 0);
    const [first, second] = [await bounds(cell(page, 'r', 0)), await bounds(cell(page, 'r', 1))];
    expect(first.y - (button.y + button.height)).toBeCloseTo(headerGap, 0);
    expect(second.y - (first.y + first.height)).toBeCloseTo(gap, 0);
    // Without a header: padding-block above the first cell.
    expect((await bounds(cell(page, 'bare', 0))).y - (await bounds(panel(page, 'bare'))).y).toBeCloseTo(pb, 0);
    const content = drawer(page, 'r').locator('.items');
    expect(await content.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await content.evaluate((el) => (el.scrollTop = 100));
    expect((await bounds(menu(page, 'r'))).y).toBeCloseTo(button.y, 0);
    expect((await bounds(cell(page, 'r', 0))).y).toBeCloseTo(first.y - 100, 0);
  });

  test('NVD-13: an expanded row across the inner width, at least item.container.height, its corners; the icon on the icon column, the wrapping label item.gap after it, the trailing content item.padding-inline from its end; mirrored in right-to-left', async ({ page }) => {
    await mount(page, [fixture('r', [d('inbox', 'Inbox', 'inbox', { trailingText: '24' }), d('long', 'A destination with a name long enough to wrap onto a second line', 'label', { trailingText: 'New' }), d('plain', 'Plain')], { labelWrap: true })]);
    const [height, radius, ipi, gap, column, pi] = await Promise.all([T('item-container-height-medium'), T('item-container-shape'), T('item-padding-inline-medium'), T('item-gap'), T('collapsed-container-width-medium'), T('container-padding-inline')].map((n) => px(page, n)));
    const p = await bounds(panel(page, 'r'));
    const [row, icon, label, trailing] = await Promise.all(['.container', '.icon', '.label', '.trailing-text'].map((s) => bounds(item(page, 'r', 0).locator(s))));
    expect(row.height).toBe(height);
    expect(row.x - p.x).toBeCloseTo(pi, 1);
    expect(p.x + p.width - (row.x + row.width)).toBeCloseTo(pi, 1);
    expect(Number.parseFloat(await css(item(page, 'r', 0).locator('.container'), 'border-top-left-radius'))).toBeCloseTo(radius, 1);
    expect(centre(icon).x - p.x).toBeCloseTo(column / 2, 1);
    expect(centre(icon).y).toBeCloseTo(centre(row).y, 0);
    expect(label.x - (icon.x + icon.width)).toBeCloseTo(gap, 1);
    expect(row.x + row.width - (trailing.x + trailing.width)).toBeCloseTo(ipi, 1);
    expect(trailing.x - (label.x + label.width)).toBeGreaterThanOrEqual(gap - 0.5);
    // Without an icon, among rows that have one, the icon's room is kept (iconSpace auto): the labels stand in one column.
    expect((await bounds(item(page, 'r', 2).locator('.label'))).x).toBeCloseTo(label.x, 1);
    // labelWrap: wrapping, not truncating, the row grows.
    expect((await bounds(item(page, 'r', 1).locator('.container'))).height).toBeGreaterThan(height);
    expect(await item(page, 'r', 1).locator('.label').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const [rp, ri, rt, rr] = [await bounds(panel(page, 'r')), await bounds(item(page, 'r', 0).locator('.icon')), await bounds(item(page, 'r', 0).locator('.trailing-text')), await bounds(item(page, 'r', 0).locator('.container'))];
    expect(rp.x + rp.width - centre(ri).x).toBeCloseTo(column / 2, 1);
    expect(rt.x - rr.x).toBeCloseTo(ipi, 1);
  });

  test('NVD-13, NVD-69, NVD-70: a nested row’s content begins one step of indent further per level — in auto, what its group’s row draws before its label, so its icon stands where its group’s label begins — and its item container begins there under highlight indented, or at the drawer’s padding under full', async ({ page }) => {
    const end = (id: string, props: Fixture['props'] = {}) => ({ ...spec.fixtures.find((f) => f.id === id)!, id: `${id}-${props.highlight ?? 'indented'}`, props: { ...spec.fixtures.find((f) => f.id === id)!.props, chevron: 'end', ...props } });
    await mount(page, [end('groups-nested', { highlight: 'full' }), end('groups-nested'), end('nested-icons')], { reducedMotion: true });
    const [pi, ipi, column] = await Promise.all([T('container-padding-inline'), T('item-padding-inline-medium'), T('collapsed-container-width-medium')].map((n) => px(page, n)));
    // The verify, under the default system.
    expect([pi, ipi, column]).toEqual([12, 12, 72]);
    const full = 'groups-nested-full';
    const p = await bounds(panel(page, full));
    const startOf = async (locator: Locator) => (await bounds(locator)).x - p.x;
    // groups-nested: Foundations (group, an icon) › Color, Design tokens (group, no icon) › Overview, Tiers.
    const top = await bounds(group(page, full, 0).locator('.row > .container').first());
    expect(top.x - p.x).toBe(12);
    expect(top.height).toBe(36);
    // The top-level icon has 12 on its start side inside its item container, and 6 above and below it in a row at the
    // control height (36).
    const topIcon = await bounds(group(page, full, 0).locator('.icon').first());
    expect([topIcon.x - top.x, topIcon.y - top.y, top.y + top.height - (topIcon.y + topIcon.height)]).toEqual([12, 6, 6]);
    expect(topIcon.x + topIcon.width / 2 - p.x).toBe(36);
    // One level deep (auto): one icon and gap further, so the label is under its group's label, 60.
    expect(await startOf(item(page, full, 0).locator('.label'))).toBe(60);
    expect(await startOf(group(page, full, 0).locator('.label').first())).toBe(60);
    // Two levels deep: Design tokens draws nothing before its label, so its items step by the level's indent (36).
    expect(await startOf(item(page, full, 1).locator('.label'))).toBe(96);
    // highlight full: every item container begins at the drawer's padding and ends at its end padding.
    for (const n of [0, 1]) {
      const c = await bounds(box(page, full, n));
      expect([c.x - p.x, p.x + p.width - (c.x + c.width)], `${n}`).toEqual([12, 12]);
    }
    const nested = item(page, full, 0);
    await nested.locator('.cell').hover();
    await expect.poll(() => css(nested.locator('.row > .container > .indicator'), 'background-color')).toBe(await resolveColor(page, T('unselected-hovered-item-container-color')));
    const fill = await bounds(nested.locator('.row > .container > .indicator'));
    expect([fill.x, fill.width]).toEqual([top.x, top.width]);
    // highlight indented (the default): the nested item container begins where its content's level begins, its fill too.
    const ind = 'groups-nested-indented';
    const q = await bounds(panel(page, ind));
    const c = await bounds(box(page, ind, 0));
    expect(c.x - q.x).toBe(48);
    expect(q.x + q.width - (c.x + c.width)).toBe(12);
    const inner = item(page, ind, 0);
    await inner.locator('.cell').hover();
    await expect.poll(() => css(inner.locator('.row > .container > .indicator'), 'background-color')).toBe(await resolveColor(page, T('unselected-hovered-item-container-color')));
    expect((await bounds(inner.locator('.row > .container > .indicator'))).x).toBe(c.x);
    await page.mouse.click(700, 5);
    await tabTo(page, inner.locator('.cell'));
    await expect(box(page, ind, 0)).toHaveCSS('outline-style', 'solid');
    // nested-icons: a nested icon is centred 72 from the start edge, starting at 60 where its group's label starts; its
    // trailing text item.padding-inline and an end chevron's room from the end.
    const n = 'nested-icons-indented';
    const r = await bounds(panel(page, n));
    const icon = await bounds(item(page, n, 2).locator('.icon'));
    const groupLabel = await bounds(group(page, n, 0).locator('.label').first());
    expect(icon.x + icon.width / 2 - r.x).toBe(72);
    expect(icon.x).toBe(groupLabel.x);
    const [row, trailing] = [await bounds(box(page, n, 2)), await bounds(item(page, n, 2).locator('.trailing-text'))];
    expect(row.x - r.x).toBe(48);
    const chevron = await px(page, T('item-trailing-icon-size-medium'));
    const gap = await px(page, T('item-gap'));
    expect(row.x + row.width - (trailing.x + trailing.width)).toBeCloseTo(ipi + chevron + gap, 1);
    // NVD-68: a destination with nothing at its end keeps no room for a chevron it does not have: its text's box ends
    // item.padding-inline from its item container's end.
    const [plain, plainText] = [await bounds(box(page, n, 1)), await bounds(item(page, n, 1).locator('.text'))];
    expect(await item(page, n, 1).locator('.chevron.room').count()).toBe(0);
    expect(plain.x + plain.width - (plainText.x + plainText.width)).toBeCloseTo(ipi, 1);
    // Mirrored in right-to-left.
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const [rp, rc] = [await bounds(panel(page, full)), await bounds(box(page, full, 0))];
    expect(rp.x + rp.width - (rc.x + rc.width)).toBe(12);
    expect(rc.x - rp.x).toBe(12);
    const label = await bounds(item(page, full, 0).locator('.label'));
    expect(rp.x + rp.width - (label.x + label.width)).toBe(60);
  });

  test('NVD-6: a nested destination’s hit area is the drawer’s full width, however deep it is nested, and a press outside the item container answers on it', async ({ page }) => {
    await mount(page, only('groups-nested'), { reducedMotion: true });
    const p = await bounds(panel(page, 'groups-nested'));
    const [hit, c] = [await bounds(cell(page, 'groups-nested', 1)), await bounds(box(page, 'groups-nested', 1))];
    expect(hit.x).toBeCloseTo(p.x, 0);
    expect(hit.width).toBeGreaterThan(c.width);
    // Before the item container's start, at the drawer's start edge: the destination's.
    const at = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('tanrei-navigation-drawer-item')?.getAttribute('value') ?? null, [p.x + 2, c.y + c.height / 2]);
    expect(at).toBe(await item(page, 'groups-nested', 1).getAttribute('value'));
    await page.mouse.move(p.x + 2, c.y + c.height / 2);
    await expect.poll(() => css(item(page, 'groups-nested', 1).locator('.row > .container > .indicator'), 'background-color')).toBe(await resolveColor(page, T('selected-hovered-item-container-color')));
  });

  test('NVD-14: each icon at item.icon.size, in the family and fill of its condition, sys.icon.weight', async ({ page }) => {
    await mount(page, [fixture('r', MAIL)]);
    const sys = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
    const unquote = (family: string) => family.replace(/["']/g, '');
    const size = await px(page, T('item-icon-size-medium'));
    for (const [n, condition] of [
      [0, 'selected'],
      [1, 'unselected'],
    ] as const) {
      const g = await item(page, 'r', n)
        .locator('.icon')
        .evaluate((el) => ({ size: Number.parseFloat(getComputedStyle(el).fontSize), family: getComputedStyle(el).fontFamily, settings: getComputedStyle(el).fontVariationSettings }));
      expect(g.size).toBe(size);
      expect(unquote(g.family)).toBe(unquote(await sys(`--tanrei-sys-icon-family-${condition}`)));
      expect(g.settings).toContain(`"FILL" ${Number(await sys(`--tanrei-sys-icon-fill-${condition}`))}`);
      expect(g.settings).toContain(`"wght" ${Number(await sys('--tanrei-sys-icon-weight'))}`);
    }
  });

  test('NVD-15: trailing content is part of the destination’s description, after its name, state and badge, not an element of its own, and stays while disabled', async ({ page }) => {
    await mount(page, [
      fixture('r', [
        d('inbox', 'Inbox', 'inbox', { trailingText: '24' }),
        d('work', 'Work', 'label', { trailingText: 'New', disabled: true }),
        d('plain', 'Plain', 'label'),
        d('chat', 'Chat', 'chat', { badge: true, badgeLabel: 'New messages', trailingText: '3' }),
      ]),
    ]);
    await expect(cell(page, 'r', 0)).toHaveAccessibleDescription('24');
    await expect(cell(page, 'r', 0)).toHaveAccessibleName('Inbox');
    await expect(cell(page, 'r', 1)).toHaveAccessibleDescription('New');
    await expect(item(page, 'r', 1).locator('.trailing-text')).toBeVisible();
    await expect(cell(page, 'r', 2)).not.toHaveAttribute('aria-description');
    await expect(cell(page, 'r', 3)).toHaveAttribute('aria-description', 'New messages, 3');
    await expect(item(page, 'r', 0).locator('.trailing')).toHaveAttribute('aria-hidden', 'true');
  });

  test('NVD-16: a section heading in heading.typescale and heading.color, at least heading.height, centred, starting where labels without an icon start; a heading, not focusable; collapsed, its row keeps its height, draws no text and is hidden; empty draws none', async ({ page }) => {
    await mount(page, [fixture('r', [section('Mail', MAIL.slice(0, 2)), section('', [d('x', 'X', 'label')])]), rail('c', [section('Mail', MAIL.slice(0, 2))])], { reducedMotion: true });
    const [height, pi, ipi] = await Promise.all([T('heading-height-medium'), T('container-padding-inline'), T('item-padding-inline-medium')].map((n) => px(page, n)));
    const heading = drawer(page, 'r').locator('tanrei-navigation-drawer-section').first().locator('.heading');
    const h = await bounds(heading);
    expect(h.height).toBeGreaterThanOrEqual(height);
    const text = await heading.locator('.heading-text').evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { x: r.x, y: r.y, height: r.height };
    });
    const p = await bounds(panel(page, 'r'));
    expect(text.x - p.x).toBeCloseTo(pi + ipi, 0);
    expect(Math.abs(text.y + text.height / 2 - (h.y + h.height / 2))).toBeLessThanOrEqual(1);
    expect(await css(heading.locator('.heading-text'), 'color')).toBe(await resolveColor(page, T('heading-color')));
    await expect(drawer(page, 'r').getByRole('heading', { name: 'Mail', level: 2 })).toHaveCount(1);
    expect(await heading.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(-1);
    await expect(drawer(page, 'r').locator('tanrei-navigation-drawer-section').nth(1).locator('.heading')).toHaveCount(0);
    // Collapsed: the row is kept, the text is not drawn and not exposed.
    const collapsed = drawer(page, 'c').locator('tanrei-navigation-drawer-section .heading');
    expect((await bounds(collapsed)).height).toBeCloseTo(h.height, 0);
    await expect(collapsed.locator('.heading-text')).toHaveCSS('opacity', '0');
    await expect(collapsed).toHaveAttribute('aria-hidden', 'true');
  });

  test('NVD-17: a section with divider draws the divider component before it, across the inner width in either form; a section in a section, or in a group, draws its items in its place, and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(
      page,
      [
        ...only('standard'),
        rail('c', [section('A', MAIL.slice(0, 2)), section('B', MAIL.slice(2), { divider: true })]),
        fixture('nested', [section('Outer', [d('a', 'A', 'inbox'), section('Inner', [d('b', 'B', 'send')], { divider: true })]), grp('G', [section('In a group', [d('c', 'C')])], { icon: 'folder', open: true })], { value: 'a' }),
      ],
      { reducedMotion: true },
    );
    const pi = await px(page, T('container-padding-inline'));
    for (const id of ['standard', 'c']) {
      const sections = drawer(page, id).locator('tanrei-navigation-drawer-section');
      await expect(sections.nth(0).locator('tanrei-divider')).toHaveCount(0);
      const divider = sections.nth(1).locator('tanrei-divider');
      await expect(divider).toHaveCount(1);
      const [line, p, heading] = [await bounds(divider), await bounds(panel(page, id)), await bounds(sections.nth(1).locator('.heading'))];
      expect(line.x - p.x, id).toBeCloseTo(pi, 1);
      expect(line.width, id).toBeCloseTo(p.width - 2 * pi, 1);
      expect(line.y).toBeLessThan(heading.y);
    }
    await expect(cell(page, 'nested', 1)).toBeVisible();
    await expect(cell(page, 'nested', 2)).toBeVisible();
    const inner = drawer(page, 'nested').locator('tanrei-navigation-drawer-section tanrei-navigation-drawer-section');
    await expect(inner.locator('.heading')).toHaveCount(0);
    await expect(inner.locator('tanrei-divider')).toHaveCount(0);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-17')).length).toBe(2);
  });

  test('NVD-25: the color reaches under the start, top and bottom insets; the header, destinations and sections stay inside them (env(safe-area-inset-*))', async ({ page }) => {
    await mount(page, [fixture('r', MAIL)], { reducedMotion: true });
    const sheet = await drawer(page, 'r').evaluate((el) => (el.constructor as any).styles.cssText as string);
    for (const side of ['top', 'bottom', 'left', 'right']) expect(sheet).toContain(`env(safe-area-inset-${side}, 0px)`);
    const width = await px(page, T('container-width'));
    const before = await bounds(item(page, 'r', 0).locator('.container'));
    await drawer(page, 'r').evaluate((el) => el.setAttribute('style', '--_inset-top: 24px; --_inset-bottom: 20px; --_inset-start: 30px'));
    const p = await bounds(panel(page, 'r'));
    expect(p.width).toBe(width + 30);
    const after = await bounds(item(page, 'r', 0).locator('.container'));
    expect([after.x - before.x, after.y - before.y, after.width]).toEqual([30, 24, before.width]);
    const content = await bounds(drawer(page, 'r').locator('.items'));
    expect(p.y + p.height - (content.y + content.height)).toBe(20);
  });

  test('NVD-26: a variant the system does not have renders with standard’s tokens and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixture('odd', MAIL, { variant: 'floating' }), fixture('s', MAIL)]);
    for (const property of ['background-color', 'box-shadow', 'border-top-right-radius']) expect(await css(panel(page, 'odd'), property), property).toBe(await css(panel(page, 's'), property));
    await expect(drawer(page, 'odd').locator('dialog')).toHaveCount(0);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-26')).length).toBe(1);
    expect(seen.join('\n')).toMatch(/variant "floating" is not a value of the active design system; it is drawn as "standard"/);
  });

  test('NVD-27: enlarged text keeps both widths, grows each cell and heading alike in both forms, keeps short labels on one line, and does not scale icons, icon indicators or trailing glyphs', async ({ page }) => {
    await mount(page, [...only('standard', 'trailing'), fixture('e', [MENU, section('Mail', MAIL)], { collapsible: true }), rail('c', [section('Mail', MAIL)])], { reducedMotion: true });
    const measure = async () => ({
      panel: (await bounds(panel(page, 'standard'))).width,
      column: (await bounds(panel(page, 'c'))).width,
      row: (await bounds(cell(page, 'standard', 0))).height,
      expanded: (await bounds(cell(page, 'e', 0))).height,
      collapsed: (await bounds(cell(page, 'c', 0))).height,
      heading: (await bounds(drawer(page, 'standard').locator('.heading').first())).height,
      icon: (await bounds(item(page, 'standard', 0).locator('.icon'))).width,
      indicator: (await bounds(item(page, 'c', 0).locator('.icon-indicator'))).height,
      glyph: (await bounds(item(page, 'trailing', 3).locator('.trailing-slot'))).width,
    });
    const before = await measure();
    await override(page, { '--tanrei-dial-type-base': '48px' });
    const after = await measure();
    expect([after.panel, after.column]).toEqual([before.panel, before.column]);
    expect(after.row).toBeGreaterThan(before.row);
    expect(after.heading).toBeGreaterThan(before.heading);
    expect(after.collapsed).toBeGreaterThan(before.collapsed);
    expect(after.expanded).toBeCloseTo(after.collapsed, 0);
    expect([after.icon, after.indicator, after.glyph]).toEqual([before.icon, before.indicator, before.glyph]);
    const short = item(page, 'c', 0).locator('.short');
    expect(await css(short, 'white-space')).toBe('nowrap');
    expect(await short.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  });

  test('NVD-23: a destination taken away or added is counted again in the same turn; words changed inside the drawer alone have it tell no destination anything again', async ({ page }) => {
    await mount(page, only('standard'), { reducedMotion: true });
    const told = await drawer(page, 'standard').evaluate(async (nav: HTMLElement) => {
      const turn = () => new Promise((done) => setTimeout(done, 0));
      const first = nav.querySelector('tanrei-navigation-drawer-item')!;
      const proto = Object.getPrototypeOf(first) as { setDestinationContext(this: Element, ...rest: unknown[]): void };
      const own = proto.setDestinationContext;
      let count = 0;
      proto.setDestinationContext = function (...rest) {
        count += 1;
        return own.apply(this, rest);
      };
      const words = document.createElement('span');
      first.append(words);
      await turn();
      const added = count;
      count = 0;
      words.textContent = 'New mail';
      await turn();
      words.textContent = 'No new mail';
      await turn();
      const rewritten = count;
      words.remove();
      const last = nav.querySelectorAll('tanrei-navigation-drawer-item')[5]!;
      last.remove();
      await turn();
      const taken = count - rewritten;
      proto.setDestinationContext = own;
      return { added, rewritten, taken, size: first.getAttribute('aria-setsize') };
    });
    expect(told.added, 'an element added: every destination is told again').toBeGreaterThan(0);
    expect(told.rewritten, 'words rewritten: no destination is told again').toBe(0);
    expect(told.taken, 'a destination taken away: the others are told again').toBeGreaterThan(0);
    expect(told.size, 'and counted without it').toBe('5');
  });

  test('NVD-23: a navigation landmark named by the label; each destination a button (a link with href) named by its label in both forms, the selected one aria-current, its position among the items of its level, its icon hidden; modal, also a dialog named by the label; the selected destination is the current page — exactly one, or none, and no second state', async ({ page }) => {
    await mount(page, only('standard', 'groups', 'collapsed'), { reducedMotion: true });
    await expect(page.locator('[data-fixture="standard"]').getByRole('navigation', { name: /^Mail\b/ })).toHaveCount(1);
    const nav = drawer(page, 'standard');
    await expect(nav.getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'page');
    for (const n of [0, 5]) {
      await expect(item(page, 'standard', n)).toHaveAttribute('aria-posinset', String(n + 1));
      await expect(item(page, 'standard', n)).toHaveAttribute('aria-setsize', '6');
      await expect(item(page, 'standard', n).locator('.lead')).toHaveAttribute('aria-hidden', 'true');
    }
    // The items of a group are counted among themselves; the group among the top level.
    await expect(group(page, 'groups', 0)).toHaveAttribute('aria-posinset', '2');
    await expect(group(page, 'groups', 0)).toHaveAttribute('aria-setsize', '4');
    await expect(item(page, 'groups', 2)).toHaveAttribute('aria-posinset', '2');
    await expect(item(page, 'groups', 2)).toHaveAttribute('aria-setsize', '3');
    await expect(page.locator('[data-fixture="standard"]')).toMatchAriaSnapshot(`
      - navigation /^Mail/:
        - list:
          - listitem:
            - heading "Mail" [level=2]
            - list:
              - listitem:
                - button "Inbox"
              - listitem:
                - button "Sent"
              - listitem:
                - button "Drafts"
              - listitem:
                - button "Trash"
          - listitem:
            - heading "Labels" [level=2]
            - list:
              - listitem:
                - button "Family"
              - listitem:
                - button "Work"
    `);
    // Collapsed: the same roles, names and state; the short labels are not names.
    await expect(drawer(page, 'collapsed').getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'page');
    await expect(drawer(page, 'collapsed').getByRole('button', { name: 'Starred', exact: true })).toHaveCount(1);
    await mount(page, [fixture('m', MAIL.map((x) => ({ ...x, props: { ...x.props, href: `#${x.props.value}` } })), { variant: 'modal' })]);
    const dialog = page.getByRole('dialog', { name: /^Mail\b/ });
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole('navigation', { name: /^Mail\b/ })).toHaveCount(1);
    await expect(drawer(page, 'm').getByRole('link', { name: 'Inbox' })).toHaveAttribute('aria-current', 'page');
    // A site's sidebar: links and disclosure buttons in the landmark; the page's own link is the one current thing,
    // whoever said which it is, and a drawer whose value names no destination exposes none.
    await mount(page, only('site-sidebar'), { reducedMotion: true });
    const site = drawer(page, 'site-sidebar');
    await expect(page.locator('[data-fixture="site-sidebar"]').getByRole('navigation', { name: /^Documentation\b/ })).toHaveCount(1);
    await expect(site.getByRole('link', { name: 'Navigation drawer' })).toHaveAttribute('aria-current', 'page');
    await expect(site.getByRole('link', { name: 'Source code' })).toHaveCount(1);
    await expect(site.getByRole('button', { name: 'Components' })).toHaveAttribute('aria-expanded', 'true');
    await expect(site.locator('[aria-current]')).toHaveCount(1);
    await expect(site.locator('[aria-selected], [aria-pressed]')).toHaveCount(0);
    await setProps(page, 'site-sidebar', { value: '/components/tabs/' });
    await expect(site.locator('[aria-current]')).toHaveCount(1);
    await expect(site.getByRole('link', { name: 'Tabs' })).toHaveAttribute('aria-current', 'page');
    await setProps(page, 'site-sidebar', { value: '/nowhere/' });
    await expect(site.locator('[aria-current]')).toHaveCount(0);
  });

  test('NVD-51: in right-to-left a destination’s and a group’s glyph — a group’s openIcon too — is mirrored exactly when the icon set marks its name, unless data-mirror on its element decides: always mirrors an unmarked name, never keeps a marked one; nothing is mirrored in left-to-right; a change of the word or of an ancestor’s direction is drawn at once, without a motion, and the row mirrors nothing itself', async ({ page }) => {
    // The groups' items draw no glyph, so a group's `.lead .icon` is its own.
    const words = (id: string, direction?: 'rtl'): Fixture => ({
      ...fixture(id, [
        d('inbox', 'Inbox', 'arrow_forward'),
        d('sent', 'Sent', 'check', { 'data-mirror': 'always' }),
        d('drafts', 'Drafts', 'send', { 'data-mirror': 'never' }),
        grp('Kept', [d('kept-a', 'A')], { icon: 'folder', openIcon: 'arrow_forward', open: true, 'data-mirror': 'never' }),
        grp('Listed', [d('listed-a', 'B')], { icon: 'folder', openIcon: 'arrow_forward', open: true }),
      ]),
      ...(direction ? { direction } : {}),
    });
    await mountFixtures(page, spec, { icons: true, fixtures: [words('words', 'rtl'), words('words-ltr')] });
    const glyphs = (id: string) => [...[0, 1, 2].map((n) => item(page, id, n).locator('.lead .icon')), ...[0, 1].map((n) => group(page, id, n).locator('.lead .icon'))];
    const RTL = ['mirrored', 'mirrored', 'plain', 'plain', 'mirrored'];
    const LTR = RTL.map(() => 'plain');
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(RTL);
    await expect.poll(() => mirroring(glyphs('words-ltr'))).toEqual(LTR);
    // The open groups draw their openIcon.
    for (const n of [0, 1]) await expect(group(page, 'words', n).locator('.lead .icon')).toHaveText('arrow_forward');
    // The row mirrors nothing itself, whatever its word.
    for (const part of [item(page, 'words', 1), item(page, 'words', 1).locator('.row'), group(page, 'words', 0), group(page, 'words', 0).locator('.row').first()]) expect(await part.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    // The word changed on a destination and on a group already drawn.
    await item(page, 'words', 0).evaluate((el) => el.setAttribute('data-mirror', 'never'));
    await group(page, 'words', 0).evaluate((el) => el.setAttribute('data-mirror', 'always'));
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(['plain', 'mirrored', 'plain', 'mirrored', 'mirrored']);
    await item(page, 'words', 0).evaluate((el) => el.removeAttribute('data-mirror'));
    await group(page, 'words', 0).evaluate((el) => el.setAttribute('data-mirror', 'never'));
    await expect.poll(() => mirroring(glyphs('words'))).toEqual(RTL);
    // The direction changed on an ancestor while drawn: the glyphs read in the same task, before any frame; and nothing
    // moves in the first frame drawn after it — an open group's start chevron, which turns the other way there, is
    // drawn turned the new way at once (NVD-50).
    for (const id of ['words-ltr', 'words']) await motionEnded(drawer(page, id));
    expect(await mirroringAfterDirection(page.locator('[data-fixture="words-ltr"]'), 'rtl', glyphs('words-ltr'))).toEqual(RTL);
    expect(await mirroringAfterDirection(page.locator('[data-fixture="words"]'), 'ltr', glyphs('words'))).toEqual(LTR);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (const id of ['words-ltr', 'words']) expect(await motionCount(drawer(page, id)), id).toBe(0);
  });

  test('NVD-50: the direction is the nearest ancestor’s that sets one — the document’s where none does — and the drawer has no setting of its own; changed while it is shown, the drawer is drawn for the new direction at once, without a motion — an open group’s start chevron turned the new way in the first frame — keeping its form, its open state, the selected destination and its focus', async ({ page }) => {
    const tree = [d('inbox', 'Inbox', 'inbox'), grp('Folders', [d('work', 'Work', 'work'), d('home', 'Home', 'home')], { icon: 'folder', open: true }), grp('Labels', [d('red', 'Red', 'label')], { icon: 'label' })];
    // The verify: the direction set on an ancestor inside the page (each fixture's stage), not on the root, before the
    // first render; one drawer expanded with its chevrons at the start (the default), one collapsed.
    await mount(page, [{ ...fixture('tree', tree, { value: 'work' }), direction: 'rtl' }, { ...rail('rail', MAIL), direction: 'rtl' }, fixture('plain', MAIL)]);
    expect(await page.evaluate(() => document.documentElement.getAttribute('dir'))).toBeNull();
    // No ancestor sets one: the document's own, left to right.
    expect(await css(drawer(page, 'plain'), 'direction')).toBe('ltr');
    // No setting of its own: neither the spec nor the element has a property or an attribute that names a direction,
    // and the drawer writes no `dir` on itself.
    expect((spec.props ?? []).filter((p) => /dir/i.test(p.name))).toEqual([]);
    for (const id of ['tree', 'rail']) {
      expect(
        await drawer(page, id).evaluate((el) => [el.getAttribute('dir'), el.matches(':dir(rtl)'), (el.constructor as unknown as { observedAttributes: string[] }).observedAttributes.filter((name) => /dir/i.test(name))]),
        id,
      ).toEqual([null, true, []]);
    }
    const column = await px(page, T('collapsed-container-width-medium'));
    /** Where each drawer stands in its stage, and how the tree's open and closed groups' start chevrons are turned. */
    const probe = (root: Element) => {
      const at = (id: string) => {
        const stage = root.querySelector(`[data-fixture="${id}"]`)!.getBoundingClientRect();
        const panel = root.querySelector(`[data-fixture="${id}"] tanrei-navigation-drawer`)!.shadowRoot!.querySelector('.drawer')!.getBoundingClientRect();
        return { start: Math.round(panel.left - stage.left), end: Math.round(stage.right - panel.right), width: Math.round(panel.width) };
      };
      const [open, closed] = [...root.querySelectorAll('[data-fixture="tree"] tanrei-navigation-drawer-group')].map((group) => getComputedStyle(group.shadowRoot!.querySelector('.chevron.start')!).rotate);
      const [tree, rail] = [at('tree'), at('rail')];
      return { treeAt: tree.start === 0 ? 'left' : tree.end === 0 ? 'right' : `${tree.start} ${tree.end}`, railAt: rail.start === 0 ? 'left' : rail.end === 0 ? 'right' : `${rail.start} ${rail.end}`, railWidth: rail.width, open, closed };
    };
    const quarter = (dir: 'ltr' | 'rtl') => page.evaluate((turn) => {
      const el = document.createElement('div');
      el.style.rotate = turn;
      document.body.append(el);
      const value = getComputedStyle(el).rotate;
      el.remove();
      return value;
    }, dir === 'rtl' ? '-0.25turn' : '0.25turn');
    const drawnFor = async (dir: 'ltr' | 'rtl') => ({ treeAt: dir === 'rtl' ? 'right' : 'left', railAt: dir === 'rtl' ? 'right' : 'left', railWidth: column, open: await quarter(dir), closed: 'none' });
    expect(await page.locator(':root').evaluate(probe), 'right-to-left from the first render').toEqual(await drawnFor('rtl'));
    // Focused on a destination of the open group, then the direction changed on both stages while they are shown.
    await tabTo(page, cell(page, 'tree', 2));
    await motionEnded(page);
    // Without a motion: no turn begins at all — not even one ended before a frame paints it, whose events a page hears.
    await page.evaluate(() => {
      const heard: string[] = [];
      (window as unknown as { nvd50Turns: string[] }).nvd50Turns = heard;
      for (const each of document.querySelectorAll('tanrei-navigation-drawer-group'))
        for (const type of ['transitionrun', 'transitionstart', 'transitionend'])
          each.shadowRoot!.addEventListener(type, (event) => {
            const { propertyName } = event as TransitionEvent;
            if (propertyName === 'rotate') heard.push(`${type} ${propertyName} on ${[...(event.target as Element).classList].join('.')}`);
          }, { capture: true });
    });
    for (const dir of ['ltr', 'rtl'] as const) {
      const seen = await sampleFrames(page, () => page.evaluate((to) => {
        for (const id of ['tree', 'rail']) document.querySelector(`[data-fixture="${id}"]`)!.setAttribute('dir', to);
      }, dir), { probe });
      // At once: the first frame drawn after the change is the state it rests in, the chevron turned the new way.
      expectFirstFrameAtRest(seen);
      expect(seen.rest.probe, dir).toEqual(await drawnFor(dir));
      // Its form, its open state, the selected destination and its focus are kept.
      expect(await drawer(page, 'tree').evaluate((el: HTMLElement & { open: boolean; value: string; collapsed: boolean }) => [el.open, el.collapsed, el.value]), dir).toEqual([true, false, 'work']);
      expect(await drawer(page, 'rail').evaluate((el: HTMLElement & { open: boolean; collapsed: boolean }) => [el.open, el.collapsed]), dir).toEqual([true, true]);
      expect(await group(page, 'tree', 0).evaluate((el: HTMLElement & { open: boolean }) => el.open), dir).toBe(true);
      await expect(cell(page, 'tree', 1)).toHaveAttribute('aria-current', 'page');
      expect(await activeValue(page), dir).toBe('home');
    }
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => (window as unknown as { nvd50Turns: string[] }).nvd50Turns), 'a turn of a start chevron').toEqual([]);
    // Where no ancestor sets one, the document's.
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    expect(await css(drawer(page, 'plain'), 'direction')).toBe('rtl');
  });

  test('NVD-68, NVD-51, NVD-50: an open group’s start chevron points down in both directions whether or not the icon set mirrors chevron_right — mirrored and turned the other way under the default set, unmirrored and turned as in left-to-right under a product layer’s set that marks nothing (acme) — and a change of direction under that set turns nothing', async ({ page }) => {
    const groups = spec.fixtures.find((f) => f.id === 'groups')!;
    const fixtures: Fixture[] = [{ ...groups, id: 'rtl', direction: 'rtl' }, { ...groups, id: 'ltr' }];
    /** Where chevron_right's tip points as drawn: its rotate after its scale after its transform (CSS Transforms 2), on screen. */
    const pointing = (glyph: Locator) =>
      glyph.evaluate((el) => {
        const style = getComputedStyle(el);
        const degrees = (value: string) => (value === 'none' ? 0 : value.endsWith('turn') ? Number.parseFloat(value) * 360 : Number.parseFloat(value));
        const [sx, sy = sx] = style.scale === 'none' ? [1, 1] : style.scale.split(' ').map(Number);
        const drawn = new DOMMatrix().rotate(degrees(style.rotate)).scale(sx, sy).multiply(new DOMMatrix(style.transform === 'none' ? undefined : style.transform));
        const tip = drawn.transformPoint(new DOMPoint(1, 0));
        return Math.abs(tip.x) > Math.abs(tip.y) ? (tip.x > 0 ? 'right' : 'left') : tip.y > 0 ? 'down' : 'up';
      });
    const chevrons = (id: string) => [0, 1].map((n) => group(page, id, n).locator('.chevron.start'));
    /** Each group's start chevron (Projects open, Archive closed): whether it is marked, and where it points. */
    const drawnNow = (id: string) => Promise.all(chevrons(id).map(async (glyph) => [await glyph.evaluate((el) => el.hasAttribute('data-tanrei-mirrored')), await pointing(glyph)]));

    // The default system: its icon set marks chevron_right, so the helper mirrors it in right-to-left (toward the end of
    // the line, left) and the open one is turned the other way, down.
    await mount(page, fixtures, { reducedMotion: true });
    await expect(chevrons('rtl')[0]).toHaveText('chevron_right');
    await expect.poll(() => drawnNow('rtl')).toEqual([[true, 'down'], [true, 'left']]);
    expect(await drawnNow('ltr')).toEqual([[true, 'down'], [true, 'right']]);

    // A product layer whose icon set (static Material Icons) no set describes: nothing is marked, so chevron_right is
    // drawn as it is in both directions, and the open one is turned as in left-to-right — down, not up.
    await mount(page, fixtures, { reducedMotion: true, system: 'acme', systemCss: await acmeSystemCss() });
    await expect(chevrons('rtl')[0]).toHaveText('chevron_right');
    await expect.poll(() => drawnNow('rtl')).toEqual([[false, 'down'], [false, 'right']]);
    expect(await drawnNow('ltr')).toEqual([[false, 'down'], [false, 'right']]);
    // Its turn does not depend on the direction there, so a change of direction leaves it where it is.
    const turn = await css(chevrons('ltr')[0], 'rotate');
    for (const dir of ['rtl', 'ltr'] as const) {
      expect(await page.locator('[data-fixture="ltr"]').evaluate((el, to) => {
        el.setAttribute('dir', to);
        return getComputedStyle(el.querySelector('tanrei-navigation-drawer-group')!.shadowRoot!.querySelector('.chevron.start')!).rotate;
      }, dir), dir).toBe(turn);
      expect(await drawnNow('ltr'), dir).toEqual([[false, 'down'], [false, 'right']]);
    }
  });
});

test.describe('the collapsed form', () => {
  test('NVD-30: not collapsible, always expanded whatever expanded says; collapsible standard, as expanded says; collapsible modal, collapsed while closed and expanded while open; the collapsed attribute reflects it', async ({ page }) => {
    await mount(page, [fixture('plain', MAIL, { expanded: false }), rail('std', MAIL), rail('mod', MAIL, { variant: 'modal', open: false, expanded: true })], { reducedMotion: true });
    const [width, column] = await Promise.all([T('container-width'), T('collapsed-container-width-medium')].map((n) => px(page, n)));
    await expect(drawer(page, 'plain')).not.toHaveAttribute('collapsed');
    expect((await bounds(panel(page, 'plain'))).width).toBeCloseTo(width, 1);
    await expect(drawer(page, 'std')).toHaveAttribute('collapsed', '');
    await expect(drawer(page, 'std')).toHaveAttribute('expanded', 'false');
    expect((await bounds(panel(page, 'std'))).width).toBeCloseTo(column, 1);
    await setProps(page, 'std', { expanded: true });
    await expect(drawer(page, 'std')).not.toHaveAttribute('collapsed');
    await expect.poll(async () => (await bounds(panel(page, 'std'))).width).toBeCloseTo(width, 1);
    await expect(drawer(page, 'mod')).toHaveAttribute('collapsed', '');
    expect(await drawer(page, 'mod').evaluate((el: any) => el.collapsed)).toBe(true);
    expect((await bounds(drawer(page, 'mod'))).width).toBeCloseTo(column, 1);
    await setProps(page, 'mod', { open: true });
    await expect(drawer(page, 'mod')).not.toHaveAttribute('collapsed');
    await expect.poll(async () => (await bounds(panel(page, 'mod'))).width).toBeCloseTo(width, 1);
  });

  test('NVD-31: every cell, icon, header button and main action glyph is at the same place in both forms; under the default system a cell is 36 high in both with its icon line 18 below its top; collapsedLabels always grows the cells in both forms alike; a heading keeps its row', async ({ page }) => {
    const items = [MAIN, section('Mail', MAIL)];
    await mount(page, [fixture('e', [MENU, ...items], { collapsible: true }), rail('c', items), fixture('ea', [MENU, ...items], { collapsible: true, collapsedLabels: 'always' }), rail('ca', items, { collapsedLabels: 'always' })], { reducedMotion: true });
    const [row, pad, ind, gap] = await Promise.all([T('item-container-height-medium'), T('collapsed-item-container-padding-block-medium'), T('item-icon-indicator-height-medium'), T('collapsed-item-gap')].map((n) => px(page, n)));
    const line = (await bounds(item(page, 'ca', 0).locator('.short'))).height;
    const above = Math.max(row / 2, pad + ind / 2);
    const at = async (id: string) => {
      const p = await bounds(panel(page, id));
      const cells = await Promise.all([0, 1, 2, 3].map((n) => bounds(cell(page, id, n))));
      const icons = await Promise.all([0, 1, 2, 3].map(async (n) => centre(await bounds(item(page, id, n).locator('.icon')))));
      const glyph = async (selector: string) => {
        const c = centre(await bounds(drawer(page, id).locator(selector).first()));
        return { x: Math.round((c.x - p.x) * 2) / 2, y: Math.round((c.y - p.y) * 2) / 2 };
      };
      return {
        cells: cells.map((c) => ({ y: Math.round(c.y - p.y), height: Math.round(c.height) })),
        icons: icons.map((c) => ({ x: Math.round((c.x - p.x) * 2) / 2, y: Math.round((c.y - p.y) * 2) / 2 })),
        menu: await glyph('tanrei-button[slot="header-button"] span[slot="icon"]'),
        main: await glyph('tanrei-main-action-button span[slot="icon"]'),
        heading: (await bounds(drawer(page, id).locator('.heading'))).height,
      };
    };
    const [e, c, ea, ca] = [await at('e'), await at('c'), await at('ea'), await at('ca')];
    // The default (collapsedLabels never): the same cells and the same points in both forms.
    expect(c.cells).toEqual(e.cells);
    expect(c.icons).toEqual(e.icons);
    expect(c.menu).toEqual(e.menu);
    expect(c.heading).toBeCloseTo(e.heading, 0);
    // The verify: 36 high in both forms (the control height), the icon line 18 below the top.
    expect(c.cells[0].height).toBe(36);
    expect(c.icons[0].y - c.cells[0].y).toBe(18);
    expect(c.cells[0].height).toBeCloseTo(above + Math.max(row / 2, ind / 2 + pad), 0);
    // With labels: a cell grows to hold the short label under its item container (the item container's lower half, the
    // gap, the line and collapsed padding-block again), in both forms alike; the verify: 62 high.
    expect(ca.cells).toEqual(ea.cells);
    expect(ca.icons).toEqual(ea.icons);
    expect(ca.cells[0].height).toBeGreaterThan(c.cells[0].height);
    expect(ca.cells[0].height).toBeCloseTo(above + Math.max(row / 2, ind / 2 + pad + gap + line + pad), 0);
    expect(ca.cells[0].height).toBe(62);
    // The main action's glyph does not move, across or down, whatever the button's padding before its glyph: the drawer
    // places the button's start from its own tokens in each form (NVD-39).
    expect(Math.abs(c.main.y - e.main.y)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(c.main.x - e.main.x)).toBeLessThanOrEqual(0.5);
    // At every size of the button, under the systems whose padding before the glyph is not half the difference of the
    // button's height and its glyph (the default system's small and large, cupertino's), in both directions.
    for (const system of [undefined, 'cupertino'] as const) {
      const pairs = (['small', 'medium', 'large'] as const).flatMap((size) =>
        (['ltr', 'rtl'] as const).map((direction) => {
          const action = { ...MAIN, props: { label: 'Compose', size } };
          return [
            { ...fixture(`e-${size}-${direction}`, [MENU, action, ...MAIL], { collapsible: true }), direction },
            { ...rail(`c-${size}-${direction}`, [action, ...MAIL]), direction },
          ];
        }),
      );
      await mount(page, pairs.flat(), { reducedMotion: true, ...(system ? { system } : {}) });
      const glyph = async (id: string) => {
        const p = await bounds(panel(page, id));
        const g = centre(await bounds(drawer(page, id).locator('tanrei-main-action-button span[slot="icon"]').first()));
        // From the drawer's start edge: its left in left to right, its right in right to left.
        return { x: g.x - p.x, rtl: p.x + p.width - g.x, y: g.y - p.y };
      };
      for (const [expanded, collapsed] of pairs) {
        const where = `${system ?? 'tanrei'} ${collapsed.id}`;
        const [g, k] = [await glyph(expanded.id), await glyph(collapsed.id)];
        const fromStart = (m: { x: number; rtl: number }) => (collapsed.direction === 'rtl' ? m.rtl : m.x);
        expect(Math.abs(fromStart(k) - fromStart(g)), `${where}: across`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(k.y - g.y), `${where}: down`).toBeLessThanOrEqual(0.5);
      }
    }
  });

  test('NVD-32: collapsed, a top-level cell is a square as tall as its row — under the default system 36 by 36 with the expanded row’s corners, its icon at the point it has expanded, no label, filled exactly as the expanded row is and never a capsule — with no trailing content and none of a group’s items', async ({ page }) => {
    await mount(page, only('collapsed', 'collapsible-expanded', 'collapsed-groups'), { reducedMotion: true });
    const [column, cw, pad, iw, ih, shape, rowShape] = await Promise.all(
      [T('collapsed-container-width-medium'), T('collapsed-item-container-width-medium'), T('collapsed-item-container-padding-block-medium'), T('item-icon-indicator-width-medium'), T('item-icon-indicator-height-medium'), T('collapsed-item-container-shape'), T('item-container-shape')].map((n) => px(page, n)),
    );
    const p = await bounds(panel(page, 'collapsed'));
    const e = await bounds(panel(page, 'collapsible-expanded'));
    for (const n of [0, 1, 2, 3]) {
      const [c, indicator, icon] = await Promise.all(['.row > .container', '.icon-indicator', '.icon'].map((s) => bounds(item(page, 'collapsed', n).locator(s))));
      // The verify: 36 by 36 (the control height), centred in the icon column.
      expect([c.width, c.height], `${n}`).toEqual([36, 36]);
      expect([c.width, column]).toEqual([cw, 72]);
      expect(centre(c).x - p.x).toBeCloseTo(column / 2, 1);
      expect([indicator.width, indicator.height]).toEqual([iw, ih]);
      expect(centre(indicator).x - p.x).toBeCloseTo(column / 2, 1);
      expect(indicator.y - c.y).toBeCloseTo(pad, 1);
      expect(c.y + c.height - (indicator.y + indicator.height)).toBeCloseTo(pad, 1);
      // The expanded row's corners, not a capsule.
      const radius = Number.parseFloat(await css(item(page, 'collapsed', n).locator('.row > .container'), 'border-top-left-radius'));
      expect(radius).toBeCloseTo(shape, 0);
      expect(shape).toBe(rowShape);
      expect(radius).toBeLessThan(c.height / 4);
      // The icon is at the point it has in the expanded drawer.
      const [expandedIcon, expandedRow] = [await bounds(item(page, 'collapsible-expanded', n).locator('.icon')), await bounds(box(page, 'collapsible-expanded', n))];
      expect([icon.x - p.x, icon.y - p.y]).toEqual([expandedIcon.x - e.x, expandedIcon.y - e.y]);
      // And the cell is a square as tall as the expanded row, at its top: the same top and height, centred in the column.
      expect([c.y - p.y, c.height, c.width]).toEqual([expandedRow.y - e.y, expandedRow.height, expandedRow.height]);
      // No label: neither the expanded one nor a short one under the icon.
      await expect(item(page, 'collapsed', n).locator('.short')).toHaveCSS('opacity', '0');
      await expect(item(page, 'collapsed', n).locator('.row > .text')).toHaveCSS('opacity', '0');
    }
    await expect(item(page, 'collapsed', 0).locator('.trailing')).toHaveCSS('opacity', '0');
    // The selected one is filled exactly as the expanded row is.
    await page.mouse.move(700, 5);
    await expect.poll(() => css(item(page, 'collapsed', 0).locator('.row > .container > .indicator'), 'background-color')).toBe(await css(item(page, 'collapsible-expanded', 0).locator('.row > .container > .indicator'), 'background-color'));
    expect(await css(item(page, 'collapsed', 0).locator('.row > .container > .indicator'), 'background-color')).toBe(await resolveColor(page, T('selected-item-container-color')));
    // A group: one cell, none of its items.
    expect(await group(page, 'collapsed-groups', 0).locator('.items').first().evaluate((el) => el.getBoundingClientRect().height)).toBe(0);
    await expect(item(page, 'collapsed-groups', 1)).toBeHidden();
  });

  test('NVD-32: where a short label is drawn the item container stays the square behind the icon and the label is collapsed.item.gap under it, outside it, centred on one line across the column less its margins, cut with an ellipsis, collapsed padding-block below it, the hit area over both; under m3-like, in collapsed-labels-always, the cell is Material’s — a 56 by 32 indicator behind the glyph and the short label under it', async ({ page }) => {
    await mount(page, only('collapsed-labels-always', 'collapsed-short-labels'), { reducedMotion: true });
    const [pad, gap, cw, column, margin] = await Promise.all(
      [T('collapsed-item-container-padding-block-medium'), T('collapsed-item-gap'), T('collapsed-item-container-width-medium'), T('collapsed-container-width-medium'), T('collapsed-item-label-padding-inline')].map((n) => px(page, n)),
    );
    const p = await bounds(panel(page, 'collapsed-labels-always'));
    for (const n of [0, 1, 2, 3]) {
      const [c, indicator, short, hit] = await Promise.all(['.row > .container', '.icon-indicator', '.short', '.cell'].map((s) => bounds(item(page, 'collapsed-labels-always', n).locator(s))));
      // The verify: the item container is the same 36 by 36 square with a label as without one, behind the icon alone.
      expect([c.width, c.height], `${n}`).toEqual([cw, cw]);
      expect([c.width, c.height]).toEqual([36, 36]);
      expect(indicator.y - c.y).toBeCloseTo(pad, 1);
      expect(c.y + c.height - (indicator.y + indicator.height)).toBeCloseTo(pad, 1);
      // The short label: the gap under the item container, collapsed padding-block below it inside the cell.
      expect(short.y - (c.y + c.height)).toBeCloseTo(gap, 1);
      expect(hit.y + hit.height - (short.y + short.height)).toBeCloseTo(pad, 0);
      // Across nearly the column (64 = 72 - 2 × 4), centred on the icon column, not the item container's width.
      expect(short.width).toBeCloseTo(column - 2 * margin, 1);
      expect(short.width).toBe(64);
      expect(short.x - p.x).toBeCloseTo(margin, 1);
      expect(centre(short).x).toBeCloseTo(centre(c).x, 1);
      // The hit area (the cell) covers the icon and the short label.
      expect(hit.y).toBeLessThanOrEqual(c.y);
      expect(hit.y + hit.height).toBeGreaterThanOrEqual(short.y + short.height);
      expect(hit.x).toBeLessThanOrEqual(short.x);
      expect(hit.x + hit.width).toBeGreaterThanOrEqual(short.x + short.width);
      await expect(item(page, 'collapsed-labels-always', n).locator('.short')).toHaveCSS('opacity', '1');
    }
    expect(await css(item(page, 'collapsed-labels-always', 0).locator('.short'), 'text-align')).toBe('center');
    // The verify: every label but Notifications is drawn whole, Settings among them; a label wider than the column's
    // room (Notifications) is still cut. The text's own width is compared, since scrollWidth is rounded.
    const cut = (id: string, n: number) =>
      item(page, id, n)
        .locator('.short-text')
        .evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().width > el.getBoundingClientRect().width + 0.01;
        });
    expect(await Promise.all([0, 1, 2, 3].map((n) => cut('collapsed-labels-always', n)))).toEqual([false, false, false, false]);
    expect(await Promise.all([0, 1, 2, 3].map((n) => cut('collapsed-short-labels', n)))).toEqual([false, false, false, true]);
    await mount(page, only('collapsed-labels-always'), { reducedMotion: true, system: 'm3-like' });
    const m3 = await Promise.all(['.icon-indicator', '.short', '.icon'].map((s) => bounds(item(page, 'collapsed-labels-always', 0).locator(s))));
    expect([m3[0].width, m3[0].height]).toEqual([56, 32]);
    expect(centre(m3[2]).x).toBeCloseTo(centre(m3[0]).x, 0);
    expect(m3[1].y).toBeGreaterThanOrEqual(m3[0].y + m3[0].height);
    expect(centre(m3[1]).x).toBeCloseTo(centre(m3[0]).x, 0);
    await expect(item(page, 'collapsed-labels-always', 0).locator('.short')).toHaveCSS('opacity', '1');
    await page.mouse.move(700, 5);
    await expect.poll(() => css(item(page, 'collapsed-labels-always', 0).locator('.icon-indicator'), 'background-color')).toBe(await resolveColor(page, T('collapsed-selected-item-icon-indicator-color')));
  });

  test('NVD-33: collapsedLabels never (the default) draws no short label, so a collapsed cell is its row with the label and trailing content gone; selected draws only the selected cell’s; always draws every one; every label stays the accessible name; anything else is never', async ({ page }) => {
    await mount(page, only('collapsed', 'collapsed-labels-selected', 'collapsed-labels-always'), { reducedMotion: true });
    expect(await drawer(page, 'collapsed').evaluate((el: any) => el.collapsedLabels)).toBe('never');
    const shown = (id: string) => Promise.all([0, 1, 2, 3].map((n) => css(item(page, id, n).locator('.short'), 'opacity')));
    expect(await shown('collapsed')).toEqual(['0', '0', '0', '0']);
    expect(await shown('collapsed-labels-selected')).toEqual(['0', '0', '1', '0']);
    expect(await shown('collapsed-labels-always')).toEqual(['1', '1', '1', '1']);
    for (const id of ['collapsed', 'collapsed-labels-selected', 'collapsed-labels-always']) await expect(drawer(page, id).getByRole('button', { name: 'Inbox' })).toHaveCount(1);
    await setProps(page, 'collapsed-labels-always', { collapsedLabels: 'sometimes' });
    await expect.poll(() => shown('collapsed-labels-always')).toEqual(['0', '0', '0', '0']);
  });

  test('NVD-52: a short label that does not fit is cut at the end of its own direction — a left-to-right one at its right end in a right-to-left drawer, a right-to-left one at its left end in a left-to-right drawer — and stays centred where the layout puts it', async ({ page }) => {
    const labels = (id: string, text: string, direction?: 'rtl'): Fixture => ({ ...rail(id, [d('a', text, 'notifications'), d('b', 'Sent', 'send')], { value: 'a', label: 'Mail', collapsedLabels: 'always' }), ...(direction ? { direction } : {}) });
    await mount(page, [labels('latin-rtl', 'Notifications', 'rtl'), labels('arabic-ltr', ARABIC_LONG), labels('latin-ltr', 'Notifications')], { reducedMotion: true });
    const text = (id: string) => item(page, id, 0).locator('.short-text');
    expect(await css(drawer(page, 'latin-rtl'), 'direction')).toBe('rtl');
    for (const id of ['latin-rtl', 'latin-ltr']) {
      const e = await cutEnds(text(id));
      expect([e.overflows, e.direction, e.textOverflow], id).toEqual([true, 'ltr', 'ellipsis']);
      expect(e.first.left, id).toBeCloseTo(e.box.left, 0);
      expect(e.last.left, id).toBeGreaterThan(e.first.left);
      expect(await css(text(id), 'unicode-bidi'), id).toBe('plaintext');
    }
    const arabic = await cutEnds(text('arabic-ltr'));
    expect([arabic.overflows, arabic.direction]).toEqual([true, 'rtl']);
    expect(arabic.first.right).toBeCloseTo(arabic.box.right, 0);
    expect(arabic.last.right).toBeLessThan(arabic.first.right);
    // Placed by the layout: the short label's box is centred on the item container in either direction.
    for (const id of ['latin-rtl', 'latin-ltr', 'arabic-ltr']) {
      const [short, c] = [await bounds(item(page, id, 0).locator('.short')), await bounds(box(page, id, 0))];
      expect(centre(short).x, id).toBeCloseTo(centre(c).x, 0);
    }
  });

  test('NVD-34: a collapsed cell draws its shortLabel, or its label; the label stays its accessible name; a short label that is not part of the label is drawn and reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [...only('collapsed-short-labels'), rail('odd', [d('a', 'Account', 'person', { shortLabel: 'Me' })], { value: 'a', label: 'Odd', collapsedLabels: 'always' })], { reducedMotion: true });
    await expect(item(page, 'collapsed-short-labels', 1).locator('.short')).toHaveText('Shared');
    await expect(drawer(page, 'collapsed-short-labels').getByRole('button', { name: 'Shared with me' })).toHaveCount(1);
    const long = item(page, 'collapsed-short-labels', 3).locator('.short');
    await expect(long).toHaveText('Notifications');
    // The box that cuts it is the text's own, inside the one the layout places (NVD-52).
    expect(await long.locator('.short-text').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await css(long.locator('.short-text'), 'text-overflow')).toBe('ellipsis');
    await expect(item(page, 'odd', 0).locator('.short')).toHaveText('Me');
    await expect.poll(() => seen.filter((w) => w.includes('NVD-34')).length).toBe(1);
  });

  test('NVD-35: a change of form moves the end edge over motion.expand, changes each item container around the same icon line — its end edge alone where the two forms give it the same height and corners — fades the expanded labels over the first half of a collapse and the short labels in over the second, and keeps every icon in place; at once where motion is reduced', async ({ page }) => {
    await mount(page, [fixture('d', [MENU, section('Mail', MAIL)], { collapsible: true }), fixture('a', [MENU, section('Mail', MAIL)], { collapsible: true, collapsedLabels: 'always' })], { reducedMotion: false });
    const expand = await resolveToken(page, T('motion-expand-duration'), 'duration');
    const sample = (id: string) =>
      drawer(page, id).evaluate(async (el: any) => {
        const first = el.querySelector('tanrei-navigation-drawer-item');
        const icon = first.shadowRoot.querySelector('.icon');
        const container = first.shadowRoot.querySelector('.row > .container');
        const before = icon.getBoundingClientRect();
        const rowBefore = container.getBoundingClientRect();
        el.expanded = false;
        await el.updateComplete;
        await first.updateComplete;
        const timing = (e: Element, properties: string[]) => {
          const a = e.getAnimations().find((x: any) => properties.includes(x.transitionProperty)) as any;
          return a ? { duration: Math.round(Number(a.effect.getTiming().duration)), delay: Math.round(Number(a.effect.getTiming().delay)) } : null;
        };
        const moving = (e: Element) => e.getAnimations().map((x: any) => x.transitionProperty).filter(Boolean).sort();
        const root = first.shadowRoot;
        const during = icon.getBoundingClientRect();
        const rowDuring = container.getBoundingClientRect();
        return {
          width: timing(el.shadowRoot.querySelector('.drawer'), ['inline-size', 'width']),
          label: timing(root.querySelector('.text'), ['opacity']),
          short: timing(root.querySelector('.short'), ['opacity']),
          container: timing(container, ['inline-size', 'width']),
          containerMoves: moving(container),
          still: [during.x - before.x, during.y - before.y],
          rowStill: [rowDuring.x - rowBefore.x, rowDuring.y - rowBefore.y, rowDuring.height - rowBefore.height],
          formChange: el.hasAttribute('data-form-change'),
        };
      });
    const sampled = await sample('d');
    expect(sampled.width?.duration).toBeCloseTo(expand, -1);
    expect(sampled.container?.duration).toBeCloseTo(expand, -1);
    expect(sampled.label?.duration).toBeCloseTo(expand / 2, -1);
    expect(sampled.label?.delay).toBe(0);
    expect(sampled.still).toEqual([0, 0]);
    expect(sampled.formChange).toBe(true);
    // The default system: the same height and corners in both forms, so only the item container's width changes — its
    // start, its top and its height stay.
    expect(sampled.rowStill).toEqual([0, 0, 0]);
    expect(sampled.short).toBeNull();
    // Where short labels are drawn they fade in over the second half.
    const labelled = await sample('a');
    expect(labelled.short?.duration).toBeCloseTo(expand / 2, -1);
    expect(labelled.short?.delay).toBeCloseTo(expand / 2, -1);
    // A header button is the Button it is on the way: not stretched, not reshaped.
    const button = menu(page, 'd');
    const size = await bounds(button);
    expect(size.width).toBe(size.height);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setProps(page, 'd', { expanded: true });
    expect(Number.parseFloat(await css(panel(page, 'd'), 'transition-duration'))).toBe(0);
    expect((await bounds(panel(page, 'd'))).width).toBeCloseTo(await px(page, T('container-width')), 1);
  });

  /**
   * Changes the form of drawer `id` (`expanded` to `to`) and reads, in every frame the page draws until the change's
   * motion has run and ended and the change is let go: whether a motion of the host runs, whether the change of form's
   * motion is in force (`data-form-change`), and the recolor motion a cell takes. With `rate` below 1 the host's own
   * motions play at that much of their speed from the frame they begin in — as where a slowed page or a first frame
   * drawn late has the motion outlast its duration.
   */
  const formFrames = (page: P, id: string, to: boolean, rate = 1) =>
    drawer(page, id).evaluate(
      async (el: HTMLElement, { to, rate }) => {
        if (rate !== 1)
          el.addEventListener('transitionrun', (event) => {
            if (event.composedPath()[0] !== el) return;
            for (const motion of el.getAnimations()) motion.playbackRate = rate;
          });
        const cell = el.querySelector('tanrei-navigation-drawer-item')!.shadowRoot!.querySelector('.cell')!;
        const read = () => ({
          at: performance.now(),
          moving: el.getAnimations().some((motion) => motion.playState === 'running'),
          formChange: el.hasAttribute('data-form-change'),
          recolor: getComputedStyle(cell).getPropertyValue('--_recolor-duration').trim(),
        });
        const drawer = el as HTMLElement & { expanded: boolean; updateComplete: Promise<unknown> };
        drawer.expanded = to;
        await drawer.updateComplete;
        const frames = [read()];
        // A frame at a time (each a frame the page draws, not a loop of its own), to a bound well past a motion slowed
        // to a quarter of its speed; where none has begun by the third frame (motion reduced), from there.
        for (let n = 0; n < 600; n++) {
          await new Promise((frame) => requestAnimationFrame(frame));
          const now = read();
          frames.push(now);
          if ((n >= 3 || frames.some((f) => f.moving)) && !now.moving && !now.formChange) break;
        }
        const ms = (value: string) => {
          const probe = document.createElement('div');
          probe.style.transitionDuration = value;
          document.body.append(probe);
          const seconds = Number.parseFloat(getComputedStyle(probe).transitionDuration);
          probe.remove();
          return Math.round(seconds * 1000);
        };
        return frames.map((f) => ({ ...f, recolor: f.recolor ? ms(f.recolor) : null }));
      },
      { to, rate },
    );

  test('NVD-35: where the change of form’s motion plays slower than its duration — a slowed page, a first frame drawn late — the change’s motion stays in force, and every part the form recolors keeps the change’s duration, to the motion’s end, and is let go then', async ({ page }) => {
    await mount(page, [fixture('d', [MENU, section('Mail', MAIL)], { collapsible: true })], { reducedMotion: false });
    const [expand, state] = await Promise.all([resolveToken(page, T('motion-expand-duration'), 'duration'), resolveToken(page, T('motion-state-duration'), 'duration')]);
    expect(expand, 'the change of form’s duration is not the state motion’s, so the two can be told apart').not.toBe(state);
    for (const to of [false, true]) {
      const what = to ? 'unfolding' : 'folding';
      const frames = await formFrames(page, 'd', to, 0.25);
      const moving = frames.filter((f) => f.moving);
      expect(moving.length, what).toBeGreaterThanOrEqual(2);
      // Slowed: it moved past the change's duration and 100 ms.
      expect(moving.at(-1)!.at - moving[0]!.at, `how long the slowed motion ran, ${what}`).toBeGreaterThan(expand + 100);
      // In every frame the motion runs, the change of form's motion is in force, and a cell recolors over its duration.
      expect(
        moving.filter((f) => !f.formChange || f.recolor !== expand),
        what,
      ).toEqual([]);
      // …and it is let go once the motion has ended: the cell recolors over the state motion again.
      const last = frames.at(-1)!;
      expect({ moving: last.moving, formChange: last.formChange, recolor: last.recolor }, what).toEqual({ moving: false, formChange: false, recolor: state });
      expect(await drawer(page, 'd').evaluate((el) => el.hasAttribute('collapsed')), what).toBe(!to);
    }
  });

  test('NVD-35, MOT-6: where motion is reduced a change of form is drawn at once — no motion of it is in force from the update that changes the form, and a cell recolors over the state motion', async ({ page }) => {
    await mount(page, [fixture('d', [MENU, section('Mail', MAIL)], { collapsible: true })], { reducedMotion: true });
    const state = await resolveToken(page, T('motion-state-duration'), 'duration');
    for (const to of [false, true]) {
      const what = to ? 'unfolding' : 'folding';
      const frames = await formFrames(page, 'd', to);
      expect(
        frames.filter((f) => f.formChange || f.recolor !== state),
        what,
      ).toEqual([]);
      expect(await drawer(page, 'd').evaluate((el) => el.hasAttribute('collapsed')), what).toBe(!to);
    }
  });

  test('NVD-36: a change of form keeps focus where it is; focus on what the collapsed form does not draw moves to the menu button; that content leaves the focus order and the accessibility tree; a destination’s role, name and state do not change', async ({ page }) => {
    await mount(page, [fixture('d', [MENU, d('home', 'Home', 'home'), grp('Projects', [d('a', 'Alpha'), d('b', 'Beta')], { icon: 'folder', open: true })], { collapsible: true, value: 'home', label: 'Work' })], { reducedMotion: true });
    await drawer(page, 'd').evaluate((el) => el.insertAdjacentHTML('beforeend', '<button slot="header" id="switcher">Account</button>'));
    await item(page, 'd', 0).evaluate((el: HTMLElement) => el.focus());
    await setProps(page, 'd', { expanded: false });
    expect(await activeValue(page)).toBe('home');
    await expect(drawer(page, 'd').getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    // The header slot and a group's items are out of the focus order while collapsed.
    expect(await page.locator('#switcher').evaluate((el: HTMLElement) => (el.focus(), document.activeElement === el))).toBe(false);
    expect(await item(page, 'd', 1).evaluate((el: HTMLElement) => (el.focus(), document.activeElement === el))).toBe(false);
    await expect(drawer(page, 'd').getByRole('button', { name: 'Alpha' })).toHaveCount(0);
    await setProps(page, 'd', { expanded: true });
    await item(page, 'd', 1).evaluate((el: HTMLElement) => el.focus());
    expect(await activeValue(page)).toBe('a');
    await setProps(page, 'd', { expanded: false });
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');
    await setProps(page, 'd', { expanded: true });
    await page.locator('#switcher').focus();
    await setProps(page, 'd', { expanded: false });
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');
  });

  test('NVD-37: the first header button of a collapsible drawer is its menu button — aria-expanded and aria-controls on its native button, naming nothing while the drawer is open as its own modal dialog — and asks for the other form: expanded set, then expandedchange; an open modal drawer closes instead; without a header button it is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [rail('std', MAIL), rail('mod', MAIL, { variant: 'modal', open: false }), fixture('plain', [MENU, ...MAIL]), fixture('none', MAIL, { collapsible: true })], { reducedMotion: true });
    await wire(page);
    const inner = (id: string) => menu(page, id).locator('button');
    await expect(inner('std')).toHaveAttribute('aria-expanded', 'false');
    expect(await inner('std').evaluate((el: any) => (el.ariaControlsElements === undefined ? ['unsupported'] : (el.ariaControlsElements ?? []).map((e: Element) => e.localName)))).toEqual(
      expect.arrayContaining([expect.stringMatching(/^(tanrei-navigation-drawer|unsupported)$/)]),
    );
    await expect(inner('plain')).not.toHaveAttribute('aria-expanded');
    await inner('std').click();
    await expect(inner('std')).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer(page, 'std')).not.toHaveAttribute('collapsed');
    await inner('std').click();
    expect(await log(page)).toEqual(['expandedchange:true:true:true', 'expandedchange:false:false:true']);
    // Modal: the menu button opens it; open, it closes it. In the column it names the drawer; open as its own modal
    // dialog it names nothing, since the dialog keeps the drawer's host out of the accessibility tree.
    const controlled = async (id: string) => (await controlledElements(inner(id)))?.map((each) => ('role' in each ? each.role : 'missing')) ?? null;
    expect(await controlled('mod')).toEqual(['tanrei-navigation-drawer']);
    await page.evaluate(() => ((window as any).log.length = 0));
    await inner('mod').click();
    await expect(drawer(page, 'mod')).toHaveAttribute('open', '');
    await expect(inner('mod')).toHaveAttribute('aria-expanded', 'true');
    expect(await controlled('mod')).toBeNull();
    expect(await controlled('std')).toEqual(['tanrei-navigation-drawer']);
    await inner('mod').click();
    await expect(drawer(page, 'mod')).not.toHaveAttribute('open');
    expect(await controlled('mod')).toEqual(['tanrei-navigation-drawer']);
    expect(await log(page)).toEqual(['expandedchange:true:false:true', 'close:false']);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-37')).length).toBe(1);
  });

  test('NVD-38: the header — header buttons stacked on the icon column header.item-gap apart, the header slot item.gap after the first one and centred in its row, then the main action — comes first in reading and focus order', async ({ page }) => {
    await mount(page, [fixture('h', [{ ...MENU, content: 'menu_open' }, { kind: 'header-button', props: { label: 'Search' }, content: 'search' }, ...MAIL, MAIN], { collapsible: true }), fixture('t', MAIL)], { reducedMotion: true });
    // (A block, so that its box is its line: an inline box is as high as its font's ascent and descent, each rounded
    // to a whole pixel — 17 in a line of 18 in the default serif of the CI's Linux, half a pixel off the centre of the
    // line it stands in, which is the row's centre.)
    await drawer(page, 'h').evaluate((el) => el.insertAdjacentHTML('beforeend', '<span slot="header" id="title" style="display: block">Mail</span>'));
    await drawer(page, 't').evaluate((el) => el.insertAdjacentHTML('beforeend', '<span slot="header" id="t-title">Mail</span>'));
    const [column, itemGap, gap, pi] = await Promise.all([T('collapsed-container-width-medium'), T('header-item-gap'), T('item-gap'), T('container-padding-inline')].map((n) => px(page, n)));
    const p = await bounds(panel(page, 'h'));
    const buttons = drawer(page, 'h').locator('tanrei-button[slot="header-button"]');
    const [first, second] = [await bounds(buttons.nth(0)), await bounds(buttons.nth(1))];
    expect(centre(first).x - p.x).toBeCloseTo(column / 2, 1);
    expect(centre(second).x - p.x).toBeCloseTo(column / 2, 1);
    expect(second.y - (first.y + first.height)).toBeCloseTo(itemGap, 1);
    const title = await bounds(page.locator('#title'));
    expect(title.x - (first.x + first.width)).toBeCloseTo(gap, 0);
    expect(centre(title).y).toBeCloseTo(centre(first).y, 1);
    const main = await bounds(drawer(page, 'h').locator('tanrei-main-action-button'));
    expect(main.y - (second.y + second.height)).toBeCloseTo(itemGap, 1);
    // Without a header button the header slot starts at padding-inline.
    expect((await bounds(page.locator('#t-title'))).x - (await bounds(panel(page, 't'))).x).toBeCloseTo(pi, 0);
    // Plain text in the header slot inherits header.typescale and header.color; an element that sets its own keeps it.
    const style = await page.evaluate((name) => {
      const probe = document.createElement('span');
      probe.style.font = `var(${name}-font-weight) var(${name}-font-size)/var(${name}-line-height) var(${name}-font-family)`;
      probe.style.color = `var(${name.replace('-typescale', '')}-color)`;
      document.body.appendChild(probe);
      const { fontFamily, fontSize, fontWeight, color } = getComputedStyle(probe);
      probe.remove();
      return { fontFamily, fontSize, fontWeight, color };
    }, '--tanrei-comp-navigation-drawer-header-typescale');
    for (const id of ['#title', '#t-title']) {
      const drawn = await page.locator(id).evaluate((el) => {
        const { fontFamily, fontSize, fontWeight, color } = getComputedStyle(el);
        return { fontFamily, fontSize, fontWeight, color };
      });
      expect(drawn, id).toEqual(style);
    }
    await page.locator('#t-title').evaluate((el) => (el.style.fontSize = '30px'));
    expect(await css(page.locator('#t-title'), 'font-size')).toBe('30px');
    // First in focus order, wherever the items stand among the children.
    await page.mouse.click(700, 5);
    await tabTo(page, buttons.nth(0).locator('button'));
    await tab(page);
    expect(await activeValue(page)).toBe('header-button:Search');
    await tab(page);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('tanrei-main-action-button');
    await tab(page);
    expect(await activeValue(page)).toBe('inbox');
  });

  test('NVD-39: the main action is the Main Action Button — collapsed to its icon while the drawer is collapsed, extended while expanded, centred in the icon column and started at the same place; its label its name; a second one is not drawn and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixture('d', [MENU, MAIN, { ...MAIN, props: { label: 'Other' } }, ...MAIL], { collapsible: true })], { reducedMotion: true });
    const column = await px(page, T('collapsed-container-width-medium'));
    const main = drawer(page, 'd').locator('tanrei-main-action-button').first();
    expect(await main.evaluate((el: any) => el.collapsed)).toBe(false);
    const expanded = await bounds(main);
    await setProps(page, 'd', { expanded: false });
    await expect.poll(() => main.evaluate((el: any) => el.collapsed)).toBe(true);
    await expect(main).toHaveAttribute('collapsed', '');
    await expect.poll(async () => Math.round((await bounds(main)).width)).toBe(Math.round((await bounds(main)).height));
    const collapsed = await bounds(main);
    const p = await bounds(panel(page, 'd'));
    expect(centre(collapsed).x - p.x).toBeCloseTo(column / 2, 1);
    // Its glyph does not move: in the default system the padding before it is half its square less the glyph.
    expect(expanded.x).toBeCloseTo(collapsed.x, 1);
    await expect(drawer(page, 'd').getByRole('button', { name: 'Compose' })).toHaveCount(1);
    await expect(drawer(page, 'd').locator('tanrei-main-action-button').nth(1)).toBeHidden();
    await expect.poll(() => seen.filter((w) => w.includes('NVD-39')).length).toBe(1);
  });

  test('NVD-39: the main action’s glyph is centred on the destinations’ icon line — small, medium and large, in a medium and a small drawer, expanded and collapsed, left to right and right to left, under the default system, m3-like and cupertino; a square wider than the column and a trailing glyph are reported', async ({ page }) => {
    test.setTimeout(120_000);
    const SIZES = ['small', 'medium', 'large'] as const;
    const ROWS = ['medium', 'small'] as const;
    const glyph = async (id: string) => centre(await bounds(drawer(page, id).locator('tanrei-main-action-button').locator('.icon-box'))).x;
    const icon = async (id: string) => centre(await bounds(item(page, id, 0).locator('.icon'))).x;
    const measured: string[] = [];
    for (const system of [undefined, 'm3-like', 'cupertino'] as const) {
      for (const direction of ['ltr', 'rtl'] as const) {
        const seen = warnings(page);
        const fixtures = ROWS.flatMap((rows) =>
          SIZES.map((size) => ({ ...fixture(`${rows}-${size}`, [MENU, { ...MAIN, props: { label: 'Compose', size } }, ...MAIL], { collapsible: true, size: rows }), direction })),
        );
        await mount(page, fixtures, { reducedMotion: true, ...(system ? { system } : {}) });
        for (const form of ['expanded', 'collapsed'] as const) {
          if (form === 'collapsed') for (const f of fixtures) await setProps(page, f.id, { expanded: false });
          for (const f of fixtures) {
            const main = drawer(page, f.id).locator('tanrei-main-action-button');
            await expect.poll(() => main.evaluate((el: any) => el.collapsed)).toBe(form !== 'expanded');
            const where = `${system ?? 'tanrei'} ${direction} ${f.id} ${form}`;
            const [g, i] = [await glyph(f.id), await icon(f.id)];
            measured.push(`${where}: ${(g - i).toFixed(2)}`);
            expect(Math.abs(g - i), where).toBeLessThanOrEqual(0.5);
          }
        }
        // Under the default system the line is 36 from the start edge in the medium column and 28 in the small one.
        if (!system && direction === 'ltr') {
          for (const rows of ROWS) {
            const p = await bounds(panel(page, `${rows}-medium`));
            expect((await icon(`${rows}-medium`)) - p.x).toBe(rows === 'medium' ? 36 : 28);
          }
        }
        // Reported: a collapsed square wider than the column — the large one in the default system's columns.
        if (!system) {
          await expect.poll(() => seen.filter((w) => w.includes('NVD-39') && w.includes('collapsed square')).length).toBe(2);
          const large = await resolveToken(page, '--tanrei-comp-main-action-button-container-height-large');
          expect(seen.filter((w) => w.includes('NVD-39') && w.includes('collapsed square') && !w.includes(`is ${large} wide`))).toEqual([]);
        }
      }
    }
    test.info().annotations.push({ type: 'glyph minus icon, in px', description: measured.join('; ') });
    // A trailing glyph is placed as collapsed, and reported.
    const seen = warnings(page);
    await mount(page, [fixture('t', [MENU, { ...MAIN, props: { label: 'Compose', iconPosition: 'trailing' } }, ...MAIL], { collapsible: true, expanded: false })], { reducedMotion: true });
    expect(Math.abs((await glyph('t')) - (await icon('t')))).toBeLessThanOrEqual(0.5);
    await expect.poll(() => seen.some((w) => w.includes('NVD-39') && w.includes('trailing glyph'))).toBe(true);
  });

  test('NVD-40: a modal collapsible drawer keeps its column in the layout in the standard look while closed, and widens over the content from it in the modal look with the scrim, over motion.expand, without resizing the content', async ({ page }) => {
    await mount(page, only('modal-collapsible-closed'));
    const [column, width] = await Promise.all([T('collapsed-container-width-medium'), T('container-width')].map((n) => px(page, n)));
    const id = 'modal-collapsible-closed';
    const host = await bounds(drawer(page, id));
    expect(host.width).toBeCloseTo(column, 1);
    await expect(drawer(page, id).locator('dialog')).toHaveCount(0);
    expect(await css(panel(page, id), 'background-color')).toBe(await resolveColor(page, T('container-color-standard')));
    expect(await css(drawer(page, id).locator('.edge'), 'background-color')).toBe(await resolveColor(page, T('outline-color-standard')));
    await expect(page.locator(`[data-fixture="${id}"]`).getByRole('navigation', { name: /^Mail\b/ })).toHaveCount(1);
    await menu(page, id).locator('button').click();
    const dialog = drawer(page, id).locator('dialog');
    await expect(dialog).toHaveJSProperty('open', true);
    expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(Number.parseFloat(await css(dialog, 'transition-duration'))).toBeCloseTo((await resolveToken(page, T('motion-expand-duration'), 'duration')) / 1000, 3);
    await expect.poll(async () => (await bounds(dialog)).width).toBeCloseTo(width, 1);
    const box = await bounds(dialog);
    expect([box.x, box.y]).toEqual([host.x, host.y]);
    expect((await bounds(drawer(page, id))).width).toBeCloseTo(column, 1);
    expect(await css(dialog, 'background-color')).toBe(await resolveColor(page, T('container-color-modal')));
    expect(await css(dialog, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    await page.keyboard.press('Escape');
    await expect(drawer(page, id)).toHaveAttribute('collapsed', '');
    await expect.poll(() => drawer(page, id).locator('dialog').count(), { timeout: 5000 }).toBe(0);
  });

  test('NVD-40: a modal collapsible drawer added open after the document’s first paint widens from its column — its first frame the column’s width, its scrim faded in from nothing — to its full width over its scrim (MOT-4; written open in the page’s markup it is drawn open at once: NVD-19, NVD-40, NVD-55 below)', async ({ page }) => {
    await page.setViewportSize(drawerWindow('modal-collapsible-open'));
    // The scrim is the dialog's `::backdrop`, which the frames do not read of themselves.
    const look = (root: Element) => {
      const dialog = root.querySelector('tanrei-navigation-drawer')?.shadowRoot?.querySelector('dialog');
      return { scrim: dialog ? Number(getComputedStyle(dialog, '::backdrop').opacity) : -1, width: dialog ? Math.round(dialog.getBoundingClientRect().width) : -1 };
    };
    const seen = await appearingFixture(page, spec, 'modal-collapsible-open', { sample: { probe: look } });
    expect(seen.rest.probe).toEqual({ scrim: 1, width: 240 });
    expect(seen.frames[0]!.probe.width).toBe(72);
    expect(seen.frames[0]!.probe.scrim as number).toBeLessThan(0.1);
    expectAnimated(seen, 'width');
  });

  test('NVD-40: a modal collapsible drawer written open in a dialog that is shown only one to three frames after the drawer was first drawn — where its column has no layout to be measured — stands over its column once the dialog is shown: as tall as the column and at its start, 240 wide, its rows as wide as they are in a page of its own', async ({ page }) => {
    const id = 'modal-collapsible-open';
    await page.setViewportSize(drawerWindow(id));
    /** The drawer's dialog and its column (the host) as they are drawn, and the first destination's row. */
    const measure = () =>
      drawer(page, id).evaluate((el: HTMLElement) => {
        const dialog = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
        const host = el.getBoundingClientRect();
        const row = el.querySelector('tanrei-navigation-drawer-item')!.shadowRoot!.querySelector('.row > .container')!.getBoundingClientRect();
        const r = (n: number) => Math.round(n * 100) / 100;
        return { top: r(dialog.top - host.top), start: r(dialog.left - host.left), height: r(dialog.height - host.height), width: r(dialog.width), row: r(row.width), column: host.height > 0 };
      });
    await mount(page, only(id));
    await motionEnded(page);
    const own = await measure();
    expect(own).toEqual({ top: 0, start: 0, height: 0, width: 240, row: own.row, column: true });
    expect(own.row).toBeGreaterThan(72);
    for (const after of [1, 2, 3]) {
      await mount(page, only(id));
      await page.evaluate(async (count) => {
        // The same drawer, drawn in a closed dialog: its column has no layout in its first frame.
        const stage = document.querySelector<HTMLElement>('.stage[data-fixture]')!;
        const markup = stage.outerHTML;
        stage.remove();
        const dialog = document.createElement('dialog');
        dialog.style.cssText = 'max-block-size: none; padding: 0; border: 0;';
        dialog.innerHTML = markup;
        document.body.append(dialog);
        await (dialog.querySelector('tanrei-navigation-drawer') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        for (let i = 0; i < count; i++) await frame();
        dialog.showModal();
      }, after);
      await motionEnded(page);
      expect(await measure(), `shown ${after} frame(s) after its first update`).toEqual(own);
    }
  });

  /** A collapsible modal drawer of eighteen destinations and a group of four after the ninth, its column as tall as the window. */
  const tallColumn = (value: string, groupOpen: boolean) =>
    rail(
      'tall',
      Array.from({ length: 18 }, (_, i) => [d(`d${i}`, `Destination ${i}`, 'inbox'), ...(i === 8 ? [grp('Archive', ['a0', 'a1', 'a2', 'a3'].map((v) => d(v, `Archived ${v}`, 'label')), { icon: 'archive', open: groupOpen })] : [])]).flat(),
      { variant: 'modal', open: false, value, expanded: true },
    );
  /** The drawer's dialog and its column (the host), and the items' space and the row of the destination `value`, as drawn. */
  const tallLook = (page: P, value: string) =>
    drawer(page, 'tall').evaluate((el: HTMLElement, v) => {
      const box = (e: Element | null | undefined) => {
        const r = e?.getBoundingClientRect();
        return r ? { top: Math.round(r.top * 100) / 100, bottom: Math.round(r.bottom * 100) / 100, height: Math.round(r.height * 100) / 100 } : null;
      };
      const items = el.shadowRoot!.querySelector<HTMLElement>('.items[part~="content"]')!;
      const space = items.getBoundingClientRect();
      const row = [...el.querySelectorAll('tanrei-navigation-drawer-item')].find((item) => item.getAttribute('value') === v)!.shadowRoot!.querySelector('.container');
      return { dialog: box(el.shadowRoot!.querySelector('dialog')), column: box(el), space: { top: space.top + items.clientTop, bottom: space.top + items.clientTop + items.clientHeight }, row: box(row) };
    }, value);

  test('NVD-40: the dialog of an open collapsible modal drawer keeps standing over its column while the column changes height — a column as tall as the window, the window made taller and lower — its top and height the column’s', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 480 });
    await mount(page, [tallColumn('d0', false)], { reducedMotion: true });
    await restyle(drawer(page, 'tall'), { 'block-size': '100vh' });
    await setProps(page, 'tall', { open: true });
    await askForFrame(page);
    await motionEnded(page);
    for (const height of [480, 560, 400]) {
      await page.setViewportSize({ width: 600, height });
      await askForFrame(page);
      await expect
        .poll(async () => {
          const { dialog, column } = await tallLook(page, 'd0');
          return { column: column!.height, top: dialog!.top - column!.top, height: dialog!.height - column!.height };
        }, { message: `the window ${height} high` })
        .toEqual({ column: height, top: 0, height: 0 });
    }
  });

  for (const reducedMotion of [true, false]) {
    test(`NVD-19, NVD-57, NVD-40: a collapsible modal drawer opened while its group is open widens from its column and gives focus to the selected destination — one in the group, and one after it in a window too low to hold every row — wholly in view once it is open${reducedMotion ? ', where motion is reduced' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: 600, height: 480 });
      for (const value of ['a1', 'd16']) {
        await mount(page, [tallColumn(value, true)], { reducedMotion });
        await restyle(drawer(page, 'tall'), { 'block-size': '100vh' });
        await setProps(page, 'tall', { open: true });
        await askForFrame(page);
        await motionEnded(page);
        expect(await activeValue(page), `NVD-19: focus on ${value}`).toBe(value);
        const { row, space } = await tallLook(page, value);
        expect(row!.top, `NVD-57: ${value} wholly inside the items' space`).toBeGreaterThanOrEqual(space.top - 1);
        expect(row!.bottom, `NVD-57: ${value} wholly inside the items' space`).toBeLessThanOrEqual(space.bottom + 1);
      }
    });
  }

  for (const how of ['wheel', 'PageUp'] as const) {
    test(`NVD-19, NVD-57: while the group of a collapsible modal drawer opened with it open still unfolds, the reader scrolling the items (${how === 'wheel' ? 'a turn of the wheel' : 'a key that scrolls'}) keeps them where the reader took them: the focused destination is not brought back into view, then or once the group has settled`, async ({ page }) => {
      await page.setViewportSize({ width: 600, height: 480 });
      const items = drawer(page, 'tall').locator('.items[part~="content"]');
      const fold = drawer(page, 'tall').locator('tanrei-navigation-drawer-group').locator('.items');
      await mount(page, [tallColumn('a1', true)]);
      // The change of form, over which the group's items are revealed, is drawn long enough for the reader to scroll in it.
      await restyle(drawer(page, 'tall'), { 'block-size': '100vh', '--tanrei-comp-navigation-drawer-motion-expand-duration': '3s' });
      await setProps(page, 'tall', { open: true });
      await expect.poll(() => activeValue(page), { message: 'NVD-19: focus on a1' }).toBe('a1');
      // Focus brings a1 wholly into view (NVD-57); the items are scrolled to bring it there.
      const before = await tallLook(page, 'a1');
      expect(before.row!.bottom, `${how}: a1 wholly in view as focus is given`).toBeLessThanOrEqual(before.space.bottom + 1);
      // The reader scrolls back toward the start, which takes a1 out of view below. The wheel is turned over the items
      // within the column's width, which the change of form starts from.
      if (how === 'wheel') {
        await page.mouse.move(40, 240);
        await page.mouse.wheel(0, -300);
      } else await page.keyboard.press(how);
      const left = await atRest(items);
      expect(await motionCount(fold), `${how}: the group still unfolds after the reader's scroll`).toBeGreaterThan(0);
      const after = await tallLook(page, 'a1');
      expect(after.row!.top, `${how}: the items stay where the reader left them, a1 out of view below`).toBeGreaterThanOrEqual(after.space.bottom - 1);
      await motionEnded(page);
      expect((await atRest(items)).top, `${how}: the items stay where the reader left them once the group has settled`).toBe(left.top);
      expect(await activeValue(page), `${how}: focus stays on a1`).toBe('a1');
    });
  }

  test('NVD-19, NVD-57: while the group of a collapsible modal drawer opened with it open still unfolds, a press on the items themselves and not on a row — as on their scrollbar, taken to drag it — keeps them where the reader then takes them: the focused destination is not brought back into view, then or once the group has settled', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 480 });
    const host = drawer(page, 'tall');
    const items = host.locator('.items[part~="content"]');
    const fold = host.locator('tanrei-navigation-drawer-group').locator('.items');
    await mount(page, [tallColumn('a1', true)]);
    // The change of form, over which the group's items are revealed, is drawn long enough for the reader to scroll in it.
    await restyle(host, { 'block-size': '100vh', '--tanrei-comp-navigation-drawer-motion-expand-duration': '3s' });
    await setProps(page, 'tall', { open: true });
    await expect.poll(() => activeValue(page), { message: 'NVD-19: focus on a1' }).toBe('a1');
    const before = await tallLook(page, 'a1');
    expect(before.row!.bottom, 'a1 wholly in view as focus is given').toBeLessThanOrEqual(before.space.bottom + 1);
    // A scrollbar takes no room in these engines as Playwright launches them (Chromium hides it, headless Firefox's
    // driver sets every element's scrollbar-width to none, WebKit on macOS overlays it), so what a press on it gives the
    // page is dispatched: a pointerdown whose target is the items themselves, which moves no focus, then the scroll the
    // drag makes, back to the start, which takes a1 out of view below. A drag of a scrollbar the engine draws is driven in
    // navigation-drawer.scrollbar.test.ts. (A real press on the items' own padding gives focus to the dialog in every
    // engine, which ends the following on its own.)
    await items.evaluate((el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const press = (type: string, buttons: number) =>
        new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons, clientX: r.right - 2, clientY: r.top + r.height / 2 });
      el.dispatchEvent(press('pointerdown', 1));
      el.scrollTop = 0;
      el.dispatchEvent(press('pointerup', 0));
    });
    const left = await atRest(items);
    expect(left.top, 'the drag took the items back to their start').toBe(0);
    expect(await motionCount(fold), "the group still unfolds after the reader's drag").toBeGreaterThan(0);
    const after = await tallLook(page, 'a1');
    expect(after.row!.top, 'the items stay where the reader took them, a1 out of view below').toBeGreaterThanOrEqual(after.space.bottom - 1);
    await motionEnded(page);
    expect((await atRest(items)).top, 'the items stay where the reader took them once the group has settled').toBe(left.top);
    expect(await activeValue(page), 'focus stays on a1').toBe('a1');
  });

  test('NVD-40: closing, the drawer is never swapped for another look — 800 wide the dialog narrows to its column and its color, elevation, corners and edge move to the column’s with it, in every engine, the column then drawn as its last frame was, and the selected destination’s color moves with its width, focused or not (NVD-35); 390 wide the modal drawer slides all the way out before it leaves, its scrim gone from the first frame (MOT-8); 1280 wide the standard drawer keeps its look while it collapses — and the column’s last look is the docked column’s', async ({ page }) => {
    const docs = (open: boolean) => [rail('r', MAIL, { responsive: true, open, expanded: true })];
    // 1280: the docked drawer collapses to its column (NVD-35); its look is the standard drawer's throughout.
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(page, docs(false));
    expect(await drawer(page, 'r').evaluate((el: any) => el.presentation)).toBe('standard');
    const docking = await sampleFrames(page.locator('[data-fixture="r"]'), () => menu(page, 'r').locator('button').click(), { probe: panelLook, elements: false });
    expect(docking.complete).toBe(true);
    expectSteady(docking, LOOK);
    expectNoJump(docking, ['width']);
    const docked = docking.rest.probe;
    expect(docked).toMatchObject({ tag: 'nav', width: 72 });

    // 800: the column opens over the content from its own look, and closes back to it.
    await page.setViewportSize({ width: 800, height: 720 });
    await mount(page, docs(false));
    expect(await drawer(page, 'r').evaluate((el: any) => el.presentation)).toBe('column');
    const column = await drawer(page, 'r').evaluate(panelLook);
    expect(lookOf(column), 'the column at rest is the docked column').toEqual(lookOf(docked));
    const opening = await sampleFrames(page.locator('[data-fixture="r"]'), () => menu(page, 'r').locator('button').click(), { probe: panelLook, elements: false });
    expect(opening.complete).toBe(true);
    expect(opening.rest.probe).toMatchObject({ tag: 'dialog', modal: true, width: 240, scrim: 1 });
    // Its first frame is the column it widens from; then every part of its look moves, none of it at once.
    expect(lookOf(opening.frames[0]!.probe), 'the first frame opening').toEqual(lookOf(column));
    expectNoJump(opening, [...LOOK, ...SELECTED, 'width', 'scrim']);
    const closing = await sampleFrames(page.locator('[data-fixture="r"]'), () => page.keyboard.press('Escape'), { probe: panelLook, elements: false });
    expect(closing.complete).toBe(true);
    // No longer modal from its first frame (MDL-5), and still in the top layer, over its scrim, until its motion has
    // ended; then the column, in the last frame's look.
    expect(closing.frames.filter((frame) => frame.probe.modal).map((frame) => frame.index)).toEqual([]);
    expect(closing.frames.filter((frame) => frame.probe.top).length).toBeGreaterThan(4);
    expectNoJump(closing, [...LOOK, ...SELECTED, 'width']);
    expectScrimGone(closing);
    const last = [closing.before, ...closing.frames].filter((frame) => frame.probe.top).at(-1)!;
    expect(lookOf(last.probe), 'the last frame in the top layer').toEqual(lookOf(docked));
    expect(closing.rest.probe).toMatchObject({ tag: 'nav', modal: false, width: 72, x: column.x, y: column.y });
    expect(lookOf(closing.rest.probe), 'the column after closing is the docked column').toEqual(lookOf(docked));
    expect(selectedOf(closing.rest.probe), 'the selected destination after closing is the column’s').toEqual(selectedOf(column));
    // The panel is drawn in every frame: never a frame without it.
    expect(closing.frames.filter((frame) => !frame.probe.shown).map((frame) => frame.index)).toEqual([]);
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');

    // Opened from the keyboard, the selected destination takes focus as the drawer widens, drawn focused, and loses it
    // as the drawer closes: both ways its color moves with the width, over the change of form's motion — never over the
    // state motion, which ends before the width does (Chromium did, closing), nor ahead of the column it becomes.
    await mount(page, docs(false));
    await tabTo(page, menu(page, 'r').locator('button'));
    const keyed = await sampleFrames(page.locator('[data-fixture="r"]'), () => page.keyboard.press('Enter'), { probe: panelLook, elements: false });
    expect(keyed.complete).toBe(true);
    await expect.poll(() => activeValue(page)).toBe('inbox');
    expect(keyed.rest.probe.selA, 'the selected destination is drawn focused').toBeGreaterThan(column.selA as number);
    expectNoJump(keyed, SELECTED);
    expectInStep(keyed, 'selA');
    const unkeyed = await sampleFrames(page.locator('[data-fixture="r"]'), () => page.keyboard.press('Escape'), { probe: panelLook, elements: false });
    expect(unkeyed.complete).toBe(true);
    expectNoJump(unkeyed, SELECTED);
    expectInStep(unkeyed, 'selA');
    const lastKeyed = [unkeyed.before, ...unkeyed.frames].filter((frame) => frame.probe.top).at(-1)!;
    expect(selectedOf(lastKeyed.probe), 'the selected destination in the last frame in the top layer').toEqual(selectedOf(column));
    expect(selectedOf(unkeyed.rest.probe), 'the selected destination after closing').toEqual(selectedOf(column));
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');

    // 390: the modal drawer slides out, and its look stays the modal drawer's while it does.
    await page.setViewportSize({ width: 390, height: 720 });
    await mount(page, docs(false));
    expect(await drawer(page, 'r').evaluate((el: any) => el.presentation)).toBe('modal');
    await drawer(page, 'r').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
    });
    await motionEnded(drawer(page, 'r'));
    const sliding = await sampleFrames(page.locator('[data-fixture="r"]'), () => page.keyboard.press('Escape'), { probe: panelLook, elements: false });
    expect(sliding.complete).toBe(true);
    const shown = [sliding.before, ...sliding.frames].filter((frame) => frame.probe.shown);
    expect(shown.length).toBeGreaterThan(4);
    expectSteady({ ...sliding, frames: shown.slice(1), rest: shown.at(-1)! }, LOOK);
    // What of it is on screen goes to nothing without a frame that cuts it short; its scrim is gone from the first frame (MOT-8).
    expectNoJump(sliding, ['reach']);
    expectScrimGone(sliding);
    expect(sliding.rest.probe).toMatchObject({ shown: false, modal: false, reach: 0, scrim: 0 });
  });

  test('NVD-23, NVD-40: narrowing back to its column, closed, the drawer is exposed as its column is — the navigation landmark named by its label and its destinations, no dialog — in every engine; opened again as it narrows, it is the modal dialog again', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 800, height: 720 });
    await mount(page, [rail('r', MAIL, { responsive: true, open: false, expanded: true })]);
    const stage = page.locator('[data-fixture="r"]');
    // The tree computed from the page's roles and names (Playwright's, in every engine), and Chromium's own, the one
    // engine that gives it to a test: Chromium keeps a dialog's role where the page says none. It also marks a dialog
    // element focusable whatever its role and tabindex (no key reaches it: it is in no sequential focus order), so the
    // landmark's line is read without that state.
    const trees = async () => ({
      aria: await stage.ariaSnapshot(),
      engine: browserName === 'chromium' ? (await axTree(page, '[data-fixture="r"]')).map((line) => line.replace(/^(\s*navigation "[^"]*") focusable=true$/, '$1')) : [],
    });
    const column = await trees();
    expect(column.aria).toMatch(/^- navigation "Mail/);
    expect(column.aria).not.toContain('dialog');
    await menu(page, 'r').locator('button').click();
    await motionEnded(drawer(page, 'r'));
    expect(await stage.ariaSnapshot()).toMatch(/^- dialog "Mail/);
    // Every motion of the drawer held halfway, from the task that closes it: the moment read is mid-narrowing on any
    // machine.
    const holdHalfway = () =>
      drawer(page, 'r').evaluate((el, source) => {
        el.addEventListener(
          'close',
          () => {
            for (const motion of ((0, eval)(source) as (root: Element) => Animation[])(el)) {
              const end = Number(motion.effect?.getComputedTiming().endTime);
              if (!Number.isFinite(end)) continue;
              motion.pause();
              motion.currentTime = end / 2;
            }
          },
          { once: true },
        );
      }, EVERY_ANIMATION);
    const held = () =>
      drawer(page, 'r').evaluate((el) => {
        const dialog = el.shadowRoot!.querySelector('dialog');
        return { open: dialog?.open, top: dialog?.matches(':popover-open'), width: Math.round(dialog?.getBoundingClientRect().width ?? 0) };
      });
    const letGo = () =>
      drawer(page, 'r').evaluate((el, source) => {
        for (const motion of ((0, eval)(source) as (root: Element) => Animation[])(el)) if (motion.playState === 'paused') motion.play();
      }, EVERY_ANIMATION);
    await holdHalfway();
    await page.keyboard.press('Escape');
    const halfway = await held();
    expect(halfway, 'closed, still narrowing in the top layer').toMatchObject({ open: false, top: true });
    expect(halfway.width).toBeGreaterThan(72);
    expect(halfway.width).toBeLessThan(240);
    expect(await trees(), 'narrowing, it is exposed as its column is').toEqual(column);
    expect(await activeValue(page)).toBe('header-button:Menu');
    // Opened again while it narrows: the modal dialog named by its label (MOT-2: it widens from where it is).
    await drawer(page, 'r').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
    });
    expect(await drawer(page, 'r').locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await stage.ariaSnapshot()).toMatch(/^- dialog "Mail/);
    await letGo();
    await motionEnded(drawer(page, 'r'));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    // Once it has narrowed, the column's own tree, focus on the menu button.
    await holdHalfway();
    await page.keyboard.press('Escape');
    expect(await trees()).toEqual(column);
    await letGo();
    await expect(drawer(page, 'r').locator('nav.column')).toHaveCount(1);
    await expect(drawer(page, 'r').locator('dialog')).toHaveCount(0);
    expect(await trees()).toEqual(column);
    expect(await activeValue(page)).toBe('header-button:Menu');
  });

  test('NVD-37, NVD-40, NVD-35, NVD-22: a pointer’s press on its menu button closes the open drawer without moving focus first — the focused destination keeps its color until the drawer narrows, then moves with the width — and focus goes back to the menu button as the press would give it, with no focus indicator, in every engine', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 720 });
    await mount(page, [rail('r', MAIL, { responsive: true, open: false, expanded: true })]);
    const stage = page.locator('[data-fixture="r"]');
    const column = await drawer(page, 'r').evaluate(panelLook);
    // Opened from the keyboard: the selected destination has focus, drawn focused.
    await tabTo(page, menu(page, 'r').locator('button'));
    await page.keyboard.press('Enter');
    await motionEnded(drawer(page, 'r'));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    const open = await drawer(page, 'r').evaluate(panelLook);
    expect(open.selA, 'the selected destination is drawn focused').toBeGreaterThan(column.selA as number);
    // The pointer goes down on the menu button: nothing has focus but what had it (Chromium and Firefox gave it to the
    // button, WebKit to the dialog itself), so no color of the destination begins to move before the drawer does.
    const at = centre((await menu(page, 'r').boundingBox())!);
    await page.mouse.move(at.x, at.y);
    await motionEnded(drawer(page, 'r'));
    await watchFocus(page);
    const pressed = await sampleFrames(stage, () => page.mouse.down(), { probe: panelLook, elements: false });
    expect(await activeValue(page), 'the press moves no focus').toBe('inbox');
    expect(await focusMoves(page), 'the press moves no focus').toEqual([]);
    expect(selectedOf(pressed.rest.probe), 'the selected destination as it was').toEqual(selectedOf(open));
    expect(pressed.motions.filter((motion) => motion.on.startsWith('span.indicator')), 'no motion of the destination’s container').toEqual([]);
    // It goes up: the drawer closes, the destination's color moving with its width to the column's (NVD-35, NVD-40).
    const closing = await sampleFrames(stage, () => page.mouse.up(), { probe: panelLook, elements: false });
    expect(closing.complete).toBe(true);
    expect(closing.rest.probe).toMatchObject({ tag: 'nav', modal: false, width: 72 });
    expectNoJump(closing, [...LOOK, ...SELECTED, 'width']);
    expectScrimGone(closing);
    expectInStep(closing, 'selA');
    expect(selectedOf(closing.rest.probe), 'the selected destination after closing').toEqual(selectedOf(column));
    // NVD-22: focus back where it was when the drawer opened, once the change of form is under way — and given as the
    // pointer's press would have given it, with no focus indicator (as before this press moved none).
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');
    expect(await focusMoves(page)).toEqual(['focusout button.cell.selected (changing form)', 'focusin button.has-icon.icon-only (changing form)']);
    expect(await menu(page, 'r').locator('button').evaluate((button) => button.matches(':focus-visible')), 'the menu button is given focus as a press gives it').toBe(false);
  });

  test('NVD-37, NVD-22: in an engine without the focusVisible focus option (Chromium before 145, Safari before 18.4), a pointer’s press on the menu button of the open drawer gives focus as the platform does, and the drawer closes with no focus indicator on the menu button', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 720 });
    await mount(page, [rail('r', MAIL, { responsive: true, open: false, expanded: true })]);
    // Such an engine: focus() never reads the option (a dictionary member it does not know), so a script's focus is
    // drawn by its own rule — after a drawer opened from the keyboard, with the indicator.
    await withoutFocusVisibleOption(page);
    await tabTo(page, menu(page, 'r').locator('button'));
    await page.keyboard.press('Enter');
    await motionEnded(drawer(page, 'r'));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    const at = centre((await menu(page, 'r').boundingBox())!);
    await page.mouse.move(at.x, at.y);
    await motionEnded(drawer(page, 'r'));
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');
    await motionEnded(drawer(page, 'r'));
    expect(await drawer(page, 'r').evaluate((el: HTMLElement & { open: boolean }) => el.open), 'it closed').toBe(false);
    expect(await menu(page, 'r').locator('button').evaluate((button) => button.matches(':focus-visible')), 'the menu button has focus as a press gives it, with no focus indicator').toBe(false);
  });

  test('NVD-40, NVD-35, NVD-19, NVD-22: opened by its product while the selected destination in its column has focus, the destination keeps focus as the drawer widens and as it narrows back — nothing else takes focus on the way, and no frame changes its focused color — in every engine', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 800, height: 720 });
    await mount(page, [rail('r', MAIL, { responsive: true, open: false, expanded: true })]);
    const stage = page.locator('[data-fixture="r"]');
    const resting = await drawer(page, 'r').evaluate(panelLook);
    await tabTo(page, cell(page, 'r', 0));
    await motionEnded(drawer(page, 'r'));
    // The column's selected destination, focused from the keyboard.
    const column = await drawer(page, 'r').evaluate(panelLook);
    expect(column.selA, 'the column’s selected destination is drawn focused').toBeGreaterThan(resting.selA as number);
    await watchFocus(page);
    const opening = await sampleFrames(
      stage,
      () =>
        drawer(page, 'r').evaluate(async (el: any) => {
          el.open = true;
          await el.updateComplete;
        }),
      { probe: panelLook, elements: false },
    );
    expect(opening.complete).toBe(true);
    expect(opening.rest.probe).toMatchObject({ tag: 'dialog', modal: true, width: 240 });
    expect(await activeValue(page), 'NVD-19: the selected destination keeps focus').toBe('inbox');
    // Chromium gives focus to nothing else on the way. Firefox and WebKit give it to the dialog itself as it is shown —
    // their showModal() looks for what to focus in the dialog's own tree, and the destinations are slotted into it — and
    // the destination has it back in the same task, before any style is read: no frame and no motion shows it.
    const DIALOG_FOR_NO_FRAME = ['focusout button.cell.selected (changing form)', 'focusin dialog.drawer.widening (changing form)', 'focusout dialog.drawer.widening (changing form)', 'focusin button.cell.selected (changing form)'];
    expect(await focusMoves(page), 'NVD-19: nothing else had focus on the way').toEqual(browserName === 'chromium' ? [] : DIALOG_FOR_NO_FRAME);
    expectNoJump(opening, [...LOOK, 'width', 'scrim']);
    // The column's focused destination is drawn as the open drawer's (the collapsed form's selected container aliases
    // the expanded one's): no frame changes it, and no motion of it begins — before the change, the engines gave focus
    // to the menu button (Chromium) or the dialog (Firefox, WebKit) as it was shown, and the destination's color turned
    // round in no time (Chromium) or was drawn unfocused in the first frame (WebKit).
    expect(selectedOf(opening.rest.probe), 'the open drawer’s focused destination').toEqual(selectedOf(column));
    expectSteady(opening, SELECTED);
    await watchFocus(page);
    const closing = await sampleFrames(
      stage,
      () =>
        drawer(page, 'r').evaluate(async (el: any) => {
          el.open = false;
          await el.updateComplete;
        }),
      { probe: panelLook, elements: false },
    );
    expect(closing.complete).toBe(true);
    expect(closing.rest.probe).toMatchObject({ tag: 'nav', modal: false, width: 72 });
    expectNoJump(closing, [...LOOK, 'width']);
    expectScrimGone(closing);
    // NVD-22: focus back on the destination that had it when the drawer opened — it never left it — drawn focused as it was.
    await expect.poll(() => activeValue(page)).toBe('inbox');
    expect(await focusMoves(page), 'NVD-22: focus stays on the destination').toEqual([]);
    expectSteady(closing, SELECTED);
    expect(selectedOf(closing.rest.probe), 'the destination after closing, focused, as before it opened').toEqual(selectedOf(column));
  });

  test('NVD-41: a new selection changes the item containers’ colors in place over motion.state — no frame shows one narrower than at rest, expanded or collapsed, and none grows, shrinks or slides — and grows the icon indicator from its centre over motion.selection; collapsedLabels selected moves its short label with it and no cell; at once where motion is reduced', async ({ page }) => {
    await mount(page, [fixture('e', MAIL), rail('c', MAIL), ...only('collapsed-labels-selected')], { reducedMotion: false });
    // The two motions are told apart only where the selection's is the longer: a system may time them alike (the
    // default system's state.large and selection.mark roles are both 250 ms), so the test sets the selection's longer.
    await override(page, { [T('motion-selection-duration')]: `calc(var(${T('motion-state-duration')}) * 2)` });
    const [selection, state] = await Promise.all([resolveToken(page, T('motion-selection-duration'), 'duration'), resolveToken(page, T('motion-state-duration'), 'duration')]);
    for (const [id, n, old] of [
      ['e', 2, 0],
      ['c', 2, 0],
      ['collapsed-labels-selected', 1, 2],
    ] as const) {
      const before = await Promise.all([0, 1, 2, 3].map((k) => bounds(cell(page, id, k))));
      const rest = await Promise.all([n, old].map((k) => bounds(item(page, id, k).locator('.row > .container > .indicator'))));
      const change = await item(page, id, n).evaluate(async (el: any, previous) => {
        const other = el.parentElement.closest('tanrei-navigation-drawer').querySelectorAll('tanrei-navigation-drawer-item')[previous];
        el.click();
        await el.updateComplete;
        await other.updateComplete;
        const read = (cell: any) => {
          const fill = cell.shadowRoot.querySelector('.row > .container > .indicator');
          const transitions = fill.getAnimations().filter((x: any) => x.transitionProperty);
          const rect = fill.getBoundingClientRect();
          return {
            // Everything that animates the fill: its color, and nothing else.
            properties: transitions.map((x: any) => x.transitionProperty),
            duration: transitions.length ? Math.round(Number(transitions[0].effect.getTiming().duration)) : null,
            scripted: fill.getAnimations().filter((x: any) => !x.transitionProperty).length,
            box: [rect.x, rect.width, rect.height],
          };
        };
        const indicator = el.shadowRoot.querySelector('.icon-indicator');
        const grow = indicator.getAnimations().find((x: Animation) => x.id === 'tanrei-drawer-grow') as any;
        const frames = grow?.effect.getKeyframes();
        return { now: read(el), was: read(other), grow: grow ? { duration: Math.round(Number(grow.effect.getTiming().duration)), from: frames[0].inlineSize, to: frames.at(-1).inlineSize } : null };
      }, old);
      // In place, at full size, in the first frame of the change and in every one after it: only the color moves.
      for (const [index, each] of [change.now, change.was].entries()) {
        expect(each.properties, `${id} ${index}`).toEqual(['background-color']);
        // The state motion — never the longer selection motion (a browser shortens a transition that reverses one
        // still running, so it is at most the state motion).
        expect(state, id).toBeLessThan(selection);
        expect(each.duration, `${id} ${index}`).toBeGreaterThan(0);
        expect(each.duration, `${id} ${index}`).toBeLessThanOrEqual(Math.round(state));
        expect(each.scripted, `${id} ${index}`).toBe(0);
        expect(each.box, `${id} ${index}`).toEqual([expect.closeTo(rest[index].x, 2), expect.closeTo(rest[index].width, 2), expect.closeTo(rest[index].height, 2)]);
      }
      // The icon indicator — transparent in the default system — grows in width from its centre, at full height.
      expect(change.grow, id).toEqual({ duration: Math.round(selection), from: '0px', to: `${await px(page, T('item-icon-indicator-width-medium'))}px` });
      expect(await Promise.all([0, 1, 2, 3].map((k) => bounds(cell(page, id, k))))).toEqual(before);
    }
    await expect.poll(() => css(item(page, 'collapsed-labels-selected', 1).locator('.short'), 'opacity')).toBe('1');
    await expect.poll(() => css(item(page, 'collapsed-labels-selected', 2).locator('.short'), 'opacity')).toBe('0');
    await expect.poll(() => css(item(page, 'e', 2).locator('.row > .container > .indicator'), 'background-color')).toBe(await resolveColor(page, T('selected-hovered-item-container-color')).then(async (hovered) => ((await item(page, 'e', 2).locator('.cell').evaluate((el) => el.matches(':hover'))) ? hovered : resolveColor(page, T('selected-item-container-color')))));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await item(page, 'e', 3).evaluate(async (el: any) => {
      el.click();
      await el.updateComplete;
      return [el.shadowRoot.querySelector('.row > .container > .indicator').getAnimations().length, el.shadowRoot.querySelector('.icon-indicator').getAnimations().length];
    });
    expect(reduced).toEqual([0, 0]);
  });

  test('NVD-41: under m3-like, collapsed, the indicator behind the glyph still grows from its centre, as Material’s does', async ({ page }) => {
    await mount(page, only('collapsed-labels-always'), { reducedMotion: false, system: 'm3-like' });
    const grow = await item(page, 'collapsed-labels-always', 2).evaluate(async (el: any) => {
      el.click();
      await el.updateComplete;
      const indicator = el.shadowRoot.querySelector('.icon-indicator');
      const a = indicator.getAnimations().find((x: Animation) => x.id === 'tanrei-drawer-grow') as any;
      const before = indicator.getBoundingClientRect();
      a.pause();
      a.currentTime = Number(a.effect.getTiming().duration) / 2;
      const mid = indicator.getBoundingClientRect();
      a.finish();
      const end = indicator.getBoundingClientRect();
      return { centre: [mid.x + mid.width / 2, end.x + end.width / 2], widths: [mid.width, end.width], heights: [mid.height, end.height], start: before.width };
    });
    expect(grow.widths[1]).toBe(56);
    expect(grow.widths[0]).toBeGreaterThan(0);
    expect(grow.widths[0]).toBeLessThan(56);
    expect(grow.heights).toEqual([32, 32]);
    expect(grow.centre[0]).toBeCloseTo(grow.centre[1], 0);
  });

  test('NVD-42: a badge (the badge component) on the icon in both forms, kept while disabled, its description after the name and state', async ({ page }) => {
    await mount(page, [...only('collapsed-badges'), fixture('e', [d('inbox', 'Inbox', 'inbox', { badge: true, badgeCount: 3, badgeLabel: '3 unread' }), d('x', 'Off', 'chat', { badge: true, badgeLabel: 'New', disabled: true })])], { reducedMotion: true });
    for (const id of ['collapsed-badges', 'e']) {
      const badge = item(page, id, 0).locator('tanrei-badge');
      await expect(badge).toHaveCount(1);
      await expect(badge.locator('.icon')).toHaveCount(1);
      await expect(cell(page, id, 0)).toHaveAccessibleDescription('3 unread');
    }
    await expect(item(page, 'e', 1).locator('tanrei-badge')).toHaveCount(1);
    await expect(cell(page, 'collapsed-badges', 1)).toHaveAccessibleDescription('New messages');
  });

  test('NVD-43: the trailing slot’s glyph at item.trailing-icon.size in its condition’s trailing icon color, else the trailing text on one line in its color; both given, the slot wins and it is reported; a focusable element in it leaves the focus order and is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [...only('trailing'), fixture('both', [{ ...d('a', 'A', 'inbox', { trailingText: '9' }), content: 'open_in_new' }], { value: 'a' }), fixture('focusable', [d('a', 'A', 'inbox'), d('b', 'B', 'send')], { value: 'a' })], { reducedMotion: true });
    await page.mouse.move(700, 5);
    const size = await px(page, T('item-trailing-icon-size-medium'));
    const glyph = item(page, 'trailing', 3).locator('.trailing-slot');
    expect((await bounds(glyph)).width).toBe(size);
    expect(await css(glyph, 'color')).toBe(await resolveColor(page, T('unselected-item-trailing-icon-color')));
    const text = item(page, 'trailing', 1).locator('.trailing-text');
    expect(await css(text, 'white-space')).toBe('nowrap');
    expect(await css(text, 'color')).toBe(await resolveColor(page, T('unselected-item-trailing-text-color')));
    expect(await css(item(page, 'trailing', 0).locator('.trailing-text'), 'color')).toBe(await resolveColor(page, T('selected-item-trailing-text-color')));
    await expect(text).toHaveText('1,280');
    await expect(item(page, 'both', 0).locator('.trailing-text')).toHaveCount(0);
    await drawer(page, 'focusable').evaluate((el) => el.querySelector('tanrei-navigation-drawer-item')!.insertAdjacentHTML('beforeend', '<button slot="trailing" id="inner">More</button>'));
    await page.mouse.click(700, 5);
    await tabTo(page, cell(page, 'focusable', 0));
    await tab(page);
    expect(await activeValue(page)).toBe('b');
    await expect.poll(() => seen.filter((w) => w.includes('NVD-43')).length).toBe(2);
  });

  test('NVD-44, NVD-68: a group’s row is drawn as a destination’s with its chevron — at the end expand_more at trailing-icon.size, turned half a turn while open; at the start chevron_right, turned a quarter turn; open and close move the cells below over motion.disclosure', async ({ page }) => {
    const groups = spec.fixtures.find((f) => f.id === 'groups')!;
    await mount(page, [{ ...groups, id: 'end', props: { ...groups.props, chevron: 'end' } }, { ...groups, id: 'start' }], { reducedMotion: false });
    const [trailing, height] = await Promise.all([T('item-trailing-icon-size-medium'), T('item-container-height-medium')].map((n) => px(page, n)));
    const chevron = group(page, 'end', 0).locator('.chevron').first();
    await expect(chevron).toHaveText('expand_more');
    expect((await bounds(chevron)).width).toBe(trailing);
    expect(await css(chevron, 'rotate')).toBe('180deg');
    expect(await css(group(page, 'end', 1).locator('.chevron').first(), 'rotate')).toBe('none');
    expect((await bounds(groupRow(page, 'end', 0))).height).toBeGreaterThanOrEqual(height);
    // At the start (the default): chevron_right, pointing down while open; every row of the drawer keeps its box, so the
    // icons of a level stand in one column.
    const start = group(page, 'start', 0).locator('.chevron').first();
    await expect(start).toHaveText('chevron_right');
    expect(await css(start, 'rotate')).toBe('90deg');
    expect(await css(group(page, 'start', 1).locator('.chevron').first(), 'rotate')).toBe('none');
    const iconX = async (locator: Locator) => (await bounds(locator.locator('.icon').first())).x;
    expect(await iconX(group(page, 'start', 0))).toBe(await iconX(item(page, 'start', 0)));
    const disclosure = await resolveToken(page, T('motion-disclosure-duration'), 'duration');
    expect(Number.parseFloat(await css(group(page, 'end', 0).locator('.items').first(), 'transition-duration'))).toBeCloseTo(disclosure / 1000, 3);
    const below = (await bounds(groupRow(page, 'end', 1))).y;
    await groupRow(page, 'end', 0).click();
    await expect.poll(async () => (await bounds(groupRow(page, 'end', 1))).y).toBeLessThan(below);
    await expect.poll(() => css(chevron, 'rotate')).toBe('none');
  });

  test('NVD-45: activating a group’s row toggles it — open set, then toggle, no change, reselect or close; the arrow toward the end opens, toward the start closes, and inside a group moves to its row; a disabled group does nothing', async ({ page }) => {
    await mount(page, only('groups', 'groups-nested'), { reducedMotion: true });
    await wire(page);
    await groupRow(page, 'groups', 1).click();
    await expect(group(page, 'groups', 1)).toHaveAttribute('open', '');
    await tabTo(page, groupRow(page, 'groups', 1));
    await page.keyboard.press('Enter');
    await expect(group(page, 'groups', 1)).not.toHaveAttribute('open');
    await page.keyboard.press('ArrowRight');
    await expect(group(page, 'groups', 1)).toHaveAttribute('open', '');
    await page.keyboard.press('ArrowLeft');
    await expect(group(page, 'groups', 1)).not.toHaveAttribute('open');
    expect(await log(page)).toEqual(['toggle:Archive:true:true', 'toggle:Archive:false:false', 'toggle:Archive:true:true', 'toggle:Archive:false:false']);
    // Inside an open group, the arrow toward the start goes to its row.
    await item(page, 'groups', 1).evaluate((el: HTMLElement) => el.focus());
    await page.keyboard.press('ArrowLeft');
    expect(await activeValue(page)).toBe('group:Projects');
    // Right-to-left: mirrored.
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    await page.keyboard.press('ArrowRight');
    await expect(group(page, 'groups', 0)).not.toHaveAttribute('open');
    // A disabled group.
    await group(page, 'groups-nested', 3).evaluate((el: any) => el.shadowRoot.querySelector('.cell').click());
    await expect(group(page, 'groups-nested', 3)).not.toHaveAttribute('open');
    await expect(groupRow(page, 'groups-nested', 3)).toBeDisabled();
  });

  test('NVD-46: a group’s row is one button named by its label with aria-expanded and aria-controls; its items a list labelled by it; closed or collapsed, its items are neither exposed nor focusable and the row names nothing; an empty label is reported', async ({ page, browserName }) => {
    const seen = warnings(page);
    await mount(page, [...only('groups', 'collapsed-groups'), fixture('blank', [grp('', [d('a', 'A')], { icon: 'folder' })], { value: 'a' })], { reducedMotion: true });
    const projects = drawer(page, 'groups').getByRole('button', { name: 'Projects' });
    await expect(projects).toHaveAttribute('aria-expanded', 'true');
    await expect(projects).toHaveAttribute('aria-controls', 'items');
    await expect(drawer(page, 'groups').getByRole('list', { name: 'Projects' })).toHaveCount(1);
    await expect(drawer(page, 'groups').getByRole('button', { name: 'Archive' })).toHaveAttribute('aria-expanded', 'false');
    await expect(drawer(page, 'groups').getByRole('button', { name: '2025' })).toHaveCount(0);
    await expect(drawer(page, 'collapsed-groups').getByRole('button', { name: 'Website' })).toHaveCount(0);
    await expect(group(page, 'collapsed-groups', 0).locator('.items').first()).toHaveAttribute('inert', '');
    // What a row names is its items' list while they are shown, exposed; closed, or the drawer collapsed, it names
    // nothing — the items are not displayed or inert, and a reference to them would reach nothing.
    expect(await controlledElements(projects)).toEqual([{ found: true, role: 'list', exposed: true }]);
    const archive = drawer(page, 'groups').getByRole('button', { name: 'Archive' });
    expect(await controlledElements(archive)).toBeNull();
    expect(await controlledElements(group(page, 'collapsed-groups', 0).locator('#row'))).toBeNull();
    if (browserName === 'chromium') expect(await controlledInTree(page, 'Projects', 'button')).toMatchObject([{ inTree: true, role: 'list', name: 'Projects' }]);
    await archive.click();
    await expect(archive).toHaveAttribute('aria-expanded', 'true');
    expect(await controlledElements(archive)).toEqual([{ found: true, role: 'list', exposed: true }]);
    if (browserName === 'chromium') expect(await controlledInTree(page, 'Archive', 'button')).toMatchObject([{ inTree: true, role: 'list', name: 'Archive' }]);
    await archive.click();
    await expect(archive).toHaveAttribute('aria-expanded', 'false');
    expect(await controlledElements(archive)).toBeNull();
    await expect.poll(() => seen.filter((w) => w.includes('NVD-46')).length).toBe(1);
  });

  test('NVD-47: a closed group holding the selection is drawn selected, and collapsed its top-level group; activating a group’s cell while collapsed expands the drawer, opens the group and takes focus to its row', async ({ page }) => {
    await mount(page, only('group-closed-selected', 'collapsed-groups'), { reducedMotion: true });
    await page.mouse.move(700, 5);
    expect(await drawn(group(page, 'group-closed-selected', 0))).toEqual(await expected(page, 'selected'));
    expect(await drawn(group(page, 'collapsed-groups', 0))).toEqual(await expected(page, 'collapsed-selected'));
    await setProps(page, 'collapsed-groups', { expanded: true });
    await group(page, 'collapsed-groups', 0).evaluate(async (el: any) => {
      el.open = false;
      await el.updateComplete;
    });
    await setProps(page, 'collapsed-groups', { expanded: false });
    await wire(page);
    await groupRow(page, 'collapsed-groups', 0).click();
    await expect(drawer(page, 'collapsed-groups')).not.toHaveAttribute('collapsed');
    await expect(group(page, 'collapsed-groups', 0)).toHaveAttribute('open', '');
    expect(await log(page)).toEqual(['expandedchange:true:true:true', 'toggle:Projects:true:true']);
    await expect.poll(() => activeValue(page)).toBe('group:Projects');
  });

  test('NVD-48, NVD-69: groups nested deeper than three levels still render, each level a step further in, no row’s label beginning past half of the drawer’s width, and are reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fixture('deep', [grp('1', [grp('2', [grp('3', [grp('4', [d('x', 'Deep')], { open: true })], { open: true })], { open: true })], { icon: 'folder', open: true })], { value: 'x' })], { reducedMotion: true });
    await expect(cell(page, 'deep', 0)).toBeVisible();
    const width = await px(page, T('container-width'));
    const p = await bounds(panel(page, 'deep'));
    const labels = await Promise.all([0, 1, 2, 3].map(async (n) => (await bounds(group(page, 'deep', n).locator('.label').first())).x - p.x));
    // The top level: the padding, the chevron's room and the icon's before the label (12 + 12 + 20 + 12 + 24 + 12).
    expect(labels[0]).toBe(92);
    // Deeper, the step would begin each label past half of the width: each begins there.
    for (const n of [1, 2, 3]) expect(labels[n], `level ${n}`).toBeCloseTo(width / 2, 1);
    expect((await bounds(item(page, 'deep', 0).locator('.label'))).x - p.x).toBeCloseTo(width / 2, 1);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-48')).length).toBe(1);
  });

  test('NVD-49: collapsed, a top-level cell without an icon is still drawn — an empty icon indicator on the icon column and, where labels are drawn, its short label — and it is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [rail('c', [d('a', 'Alpha', 'inbox'), d('b', 'Beta')], { value: 'a', collapsedLabels: 'always' })], { reducedMotion: true });
    await expect(item(page, 'c', 1).locator('.short')).toHaveText('Beta');
    await expect(item(page, 'c', 1).locator('.short')).toHaveCSS('opacity', '1');
    await expect(item(page, 'c', 1).locator('.icon-indicator')).toHaveCount(1);
    const column = await px(page, T('collapsed-container-width-medium'));
    expect(centre(await bounds(item(page, 'c', 1).locator('.icon-indicator'))).x - (await bounds(panel(page, 'c'))).x).toBeCloseTo(column / 2, 1);
    await expect.poll(() => seen.filter((w) => w.includes('NVD-49')).length).toBe(1);
  });
});

test.describe('forms and focus', () => {
  const opener = (page: P) =>
    page.evaluate(() => {
      document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<button id="menu">Menu</button>');
      document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button id="after-drawer">After</button>');
    });

  test('NVD-19, NVD-40: opened at the end of a task that outlasts its motions, a modal drawer slides in and its selected destination takes its focused colors from the first frame drawn after that task — and a collapsible one widens from its column, its rows with it, and narrows back to it the same way', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where opening took longer than the motions
    // last, the destination was drawn focused, and a collapsible drawer's rows drawn wide, at once, with no frame of them.
    const closed = (id: string) => {
      const given = spec.fixtures.find((f) => f.id === id)!;
      return { ...given, props: { ...given.props, open: false } };
    };
    await mountFixtures(page, spec, { icons: true, fixtures: [closed('modal')] });
    await expectFromNextFrame(drawer(page, 'modal'), '(el) => { el.open = true; }', ['tanrei-navigation-drawer dialog.drawer translate', 'tanrei-navigation-drawer-item span.indicator background-color'], 'the modal drawer opened', { firstShowing: true });
    await mountFixtures(page, spec, { icons: true, fixtures: [closed('modal-collapsible-closed')] });
    const rows = ['tanrei-navigation-drawer dialog.drawer width', 'tanrei-navigation-drawer-item span.container width', 'tanrei-navigation-drawer-item span.text opacity'];
    await expectFromNextFrame(drawer(page, 'modal-collapsible-closed'), '(el) => { el.open = true; }', rows, 'the collapsible drawer opened');
    await motionEnded(page);
    await expectFromNextFrame(drawer(page, 'modal-collapsible-closed'), '(el) => { el.open = false; }', rows, 'the collapsible drawer closed');
  });

  test('NVD-19: opened at the end of a task that outlasts its motions, a modal drawer slides in and the opener outside it takes its unfocused colors from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where opening took longer than the colors'
    // state motion lasts, the opener focus left (the menu button) was drawn unfocused at once, before the drawer's first frame.
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<tanrei-button id="menu">Menu</tanrei-button>'));
    // Settled first (MOT-3): focus given to it while it settles starts no motion, and so would its loss.
    await allSettled(page);
    await tabTo(page, page.locator('#menu'));
    // Its focus motion over first: the opening's blur begins one of its own.
    await motionEnded(page);
    await expectFromNextFrame(drawer(page, 'm'), '(el) => { el.open = true; }', ['tanrei-navigation-drawer dialog.drawer translate', 'tanrei-navigation-drawer-item span.indicator background-color', 'tanrei-button button background-color'], 'the modal drawer opened', { firstShowing: true });
    expect(await activeValue(page)).toBe('inbox');
  });

  test('NVD-22: closed at the end of a task that outlasts its motions, a modal drawer slides out and the opener outside it takes its focused colors back from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where closing took longer than the
    // colors' state motion lasts, the opener focus went back to would be drawn at its end at once.
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<tanrei-button id="menu">Menu</tanrei-button>'));
    // Settled first (MOT-3): focus given to it while it settles starts no motion, and so would its loss.
    await allSettled(page);
    await tabTo(page, page.locator('#menu'));
    await drawer(page, 'm').evaluate((el: HTMLElement & { open: boolean }) => {
      el.open = true;
    });
    await motionEnded(page);
    expect(await activeValue(page)).toBe('inbox');
    await expectFromNextFrame(drawer(page, 'm'), '(el) => { el.open = false; }', ['tanrei-navigation-drawer dialog.drawer translate', 'tanrei-navigation-drawer-item span.indicator background-color', 'tanrei-button button background-color'], 'the modal drawer closed');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('menu');
  });

  test('NVD-22, NVD-40, MOT-8: closing a modal drawer — sliding out, or narrowing back to its column — its scrim is drawn at no opacity and takes no press from the first frame while the drawer still moves, and opening fades it in from no opacity, in every engine; where motion is reduced it is gone from the first frame too', async ({ page }) => {
    const closedFixture = (id: string) => {
      const given = spec.fixtures.find((f) => f.id === id)!;
      return { ...given, props: { ...given.props, open: false } };
    };
    for (const [id, what] of [['modal', 'sliding out'], ['modal-collapsible-closed', 'narrowing to its column']] as const) {
      await mountFixtures(page, spec, { icons: true, fixtures: [closedFixture(id)] });
      const set = (value: boolean) => () => drawer(page, id).evaluate((el, v) => ((el as unknown as { open: boolean }).open = v), value);
      await set(true)();
      await motionEnded(page);
      await expectScrimTakenAwayAtClose(page, page.locator(`[data-fixture="${id}"]`), { open: set(true), close: set(false), what: `a modal drawer ${what}` });
    }
  });

  test('NVD-22: a closing modal drawer with no collapsed form, outside an app shell (a dialog handed from modal to leaving), keeps every row’s glyph drawn — painted in its first frame as it was open, and in every frame visible, opaque, shaped and in its place in the panel until the panel carries it past the window’s start edge', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 600 });
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    const set = (open: boolean) => () => drawer(page, 'm').evaluate((el, value) => ((el as unknown as { open: boolean }).open = value), open);
    await set(true)();
    await motionEnded(page);
    await expectGlyphsKeptWhileClosing(page, page.locator('[data-fixture="m"]'), { open: set(true), close: set(false), what: 'a modal dialog' });
  });

  test('NVD-18, NVD-28: opened, and closed with focus inside, at the end of a task that outlasts its motions, a standard drawer slides in and out and what focus goes to takes its focused colors from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where the task took longer than the
    // motions last, the drawer was drawn in place or gone, and what focus went to drawn focused, at once.
    await mount(page, [fixture('s', MAIL, { open: false })]);
    await page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<tanrei-button id="menu">Menu</tanrei-button>'));
    // Settled first (MOT-3): focus given to it while it settles starts no motion, and so would its loss.
    await allSettled(page);
    await tabTo(page, page.locator('#menu'));
    // Its focus motion over first: the opening's blur begins one of its own.
    await motionEnded(page);
    const motions = [' tanrei-navigation-drawer width', 'tanrei-navigation-drawer-item span.indicator background-color', 'tanrei-button button background-color'];
    await expectFromNextFrame(drawer(page, 's'), '(el) => { el.open = true; }', motions, 'the standard drawer opened');
    await motionEnded(page);
    expect(await activeValue(page)).toBe('inbox');
    await expectFromNextFrame(drawer(page, 's'), '(el) => { el.open = false; }', motions, 'the standard drawer closed');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('menu');
  });

  test('NVD-18: a standard drawer takes its form’s width while open and none while closed — hidden from assistive technology and focus — sliding over the enter and exit motion, at once where motion is reduced; no scrim, no close, no trap', async ({ page }) => {
    await mount(page, [fixture('s', MAIL), rail('c', MAIL)]);
    await wire(page);
    const [width, column, enter, exit] = [await px(page, T('container-width')), await px(page, T('collapsed-container-width-medium')), await resolveToken(page, T('motion-enter-duration'), 'duration'), await resolveToken(page, T('motion-exit-duration'), 'duration')];
    expect((await bounds(drawer(page, 's'))).width).toBe(width);
    expect((await bounds(drawer(page, 'c'))).width).toBe(column);
    // Mid-slide is sampled on the transition's own timeline, not the wall clock.
    const slide = await drawer(page, 's').evaluate(async (el: any) => {
      el.open = false;
      await el.updateComplete;
      const t = el.getAnimations().find((a: Animation) => ['inline-size', 'width'].includes((a as CSSTransition).transitionProperty)) as CSSTransition | undefined;
      if (!t) return null;
      const duration = Number(t.effect!.getTiming().duration);
      t.pause();
      t.currentTime = duration / 3;
      const mid = el.getBoundingClientRect().width;
      t.play();
      return { duration, mid };
    });
    expect(slide).not.toBeNull();
    expect(slide!.duration).toBeCloseTo(exit, 0);
    expect(slide!.mid).toBeGreaterThan(0);
    expect(slide!.mid).toBeLessThan(width);
    await expect.poll(async () => (await bounds(drawer(page, 's'))).width).toBe(0);
    await expect(drawer(page, 's')).toHaveCSS('visibility', 'hidden');
    await expect(page.locator('[data-fixture="s"]').getByRole('navigation')).toHaveCount(0);
    await cell(page, 's', 1).evaluate((el: HTMLElement) => el.focus());
    expect(await drawer(page, 's').evaluate((el) => el.contains(document.activeElement))).toBe(false);
    await drawer(page, 's').evaluate((el: any) => (el.open = true));
    expect(Number.parseFloat(await css(drawer(page, 's'), 'transition-duration'))).toBeCloseTo(enter / 1000, 3);
    await expect.poll(async () => (await bounds(drawer(page, 's'))).width).toBe(width);
    await expect(drawer(page, 's').locator('dialog')).toHaveCount(0);
    expect(await log(page)).toEqual([]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await drawer(page, 's').evaluate((el: any) => (el.open = false));
    expect((await bounds(drawer(page, 's'))).width).toBe(0);
  });

  test('NVD-28: opening a standard drawer moves focus to the selected destination (else the first); closing it with focus inside returns focus; Tab leaves it open', async ({ page }) => {
    await mount(page, [fixture('s', MAIL, { open: false }), fixture('none', MAIL, { open: false, value: '' })]);
    await opener(page);
    await page.locator('#menu').focus();
    await drawer(page, 's').evaluate((el: any) => (el.open = true));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await tabTo(page, cell(page, 's', 3));
    // After the last row, the resize handle (NVD-102), and then out.
    await tab(page);
    await expect(drawer(page, 's').locator('tanrei-handle [role="separator"]')).toBeFocused();
    await tab(page);
    await expect.poll(() => drawer(page, 's').evaluate((el) => el.contains(document.activeElement))).toBe(false);
    // …to the next control of the page: the closed standard drawer between them is not in the focus order (NVD-18).
    expect(await activeValue(page)).toBe('after-drawer');
    await expect(drawer(page, 's')).toHaveAttribute('open', '');
    await cell(page, 's', 2).evaluate((el: HTMLElement) => el.focus());
    await drawer(page, 's').evaluate((el: any) => (el.open = false));
    await expect.poll(() => activeValue(page)).toBe('menu');
    await drawer(page, 'none').evaluate((el: any) => (el.open = true));
    await expect.poll(() => activeValue(page)).toBe('inbox');
  });

  test('NVD-19: a modal drawer slides in over a scrim, takes focus to the selected destination (or the group row that shows it), keeps it inside and makes everything behind it inert', async ({ page }) => {
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    await opener(page);
    await page.locator('#menu').focus();
    const enter = await resolveToken(page, T('motion-enter-duration'), 'duration');
    await drawer(page, 'm').evaluate((el: any) => (el.open = true));
    const dialog = drawer(page, 'm').locator('dialog');
    await expect(dialog).toHaveJSProperty('open', true);
    expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(Number.parseFloat(await css(dialog, 'transition-duration'))).toBeCloseTo(enter / 1000, 3);
    expect(await css(dialog, 'transition-property')).toContain('translate');
    expect(await css(dialog, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await cell(page, 'm', 3).evaluate((el: HTMLElement) => el.focus());
    await page.keyboard.press('Tab');
    expect(await activeValue(page)).toBe('inbox');
    await page.keyboard.press('Shift+Tab');
    expect(await activeValue(page)).toBe('trash');
    expect(await page.evaluate(() => document.elementFromPoint(5, 5)?.closest('button')?.id ?? null)).not.toBe('menu');
    // The selection inside a closed group: focus to the group's row.
    const [closed] = only('group-closed-selected');
    await mount(page, [{ ...closed, props: { ...closed.props, variant: 'modal', open: false } }]);
    await drawer(page, 'group-closed-selected').evaluate((el: any) => (el.open = true));
    await expect.poll(() => activeValue(page)).toBe('group:Projects');
  });

  test('NVD-19, NVD-40, NVD-55: a modal drawer in the page’s markup with open — a responsive one in its modal presentation, and a collapsible one — is there in its first frame, neither it nor its scrim playing its entrance, and one mounted open after the first paint slides in over its fading scrim, or widens from its column (MOT-4)', async ({ page }) => {
    for (const id of ['modal', 'resized-modal', 'responsive-narrow']) {
      await page.setViewportSize(drawerWindow(id));
      const atLoad = await loadOpen(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === id) });
      expect(entrances(atLoad), `${id} in the page’s markup`).toEqual([]);
      expectDrawnFromFirstFrame(page, `${id} in the page’s markup`);
      await expect(drawer(page, id).locator('dialog')).toHaveJSProperty('open', true);
      await mountOpenAgain(page);
      // (WebKit names no pseudo-element for the scrim's fade: it is counted as the drawer's.)
      expect(entrances(await runsAtRest(page)).map((run) => run.name).sort(), `${id} mounted after the first paint`).toEqual(['opacity', 'translate']);
      await expect(drawer(page, `${id}-again`).locator('dialog')).toHaveJSProperty('open', true);
    }
    // A collapsible one: at once in the page's markup, widening from its column (its width) once added after the paint.
    await page.setViewportSize(drawerWindow('modal-collapsible-open'));
    const atLoad = await loadOpen(page, spec, { icons: true, fixtures: only('modal-collapsible-open') });
    expect(entrances(atLoad), 'modal-collapsible-open in the page’s markup').toEqual([]);
    expectDrawnFromFirstFrame(page, 'modal-collapsible-open in the page’s markup');
    await mountOpenAgain(page);
    const widening = entrances(await runsAtRest(page)).map((run) => run.name);
    expect(widening.some((name) => name === 'width' || name === 'inline-size'), `modal-collapsible-open mounted after the first paint: ${widening.join(', ')}`).toBe(true);
    await expect(drawer(page, 'modal-collapsible-open-again').locator('dialog')).toHaveJSProperty('open', true);
  });

  test('NVD-19: a modal drawer written open takes focus to its selected destination (or else its first focusable element) whether it is mounted with the page or inserted into a page already drawn — a product that draws a view in answer to a click — in every engine', async ({ page }) => {
    // Each written open, as the spec writes it; and without a selection, focus goes to the first focusable element.
    const unselected = (id: string): Fixture => {
      const [written] = only(id);
      const { value: _, ...props } = written!.props;
      return { ...written!, id: `${id}-unselected`, props };
    };
    const cases: [Fixture, string][] = [
      ...only('modal', 'modal-collapsible-open', 'responsive-narrow', 'resized-modal').map((f): [Fixture, string] => [f, 'inbox']),
      [unselected('modal'), 'inbox'],
      [unselected('modal-collapsible-open'), 'header-button:Menu'],
    ];
    for (const [written, focused] of cases) {
      await page.setViewportSize(drawerWindow(written.id.replace(/-unselected$/, '')));
      // (A document written into a page that drew one before is parsed with its elements defined: the drawer is shown
      // before its items are there, and they take focus as they arrive.)
      await mountForAppearing(page, spec, { fixtures: [written] });
      await expect.poll(() => activeValue(page), `${written.id} mounted with the page`).toBe(focused);
      // Taken off, the page drawn without it, and the same markup inserted again.
      await page.evaluate(async (id) => {
        const holder = document.querySelector('body > main, body > div.stages')!;
        holder.replaceChildren();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const stages = (window as unknown as { __tanreiStages: DocumentFragment }).__tanreiStages;
        holder.insertAdjacentHTML('beforeend', stages.querySelector(`[data-fixture="${CSS.escape(id)}"]`)!.outerHTML);
      }, written.id);
      await expect(drawer(page, written.id).locator('dialog')).toHaveJSProperty('open', true);
      await expect.poll(() => activeValue(page), `${written.id} inserted into a page already drawn`).toBe(focused);
    }
    // Shown before its items are there — a product that adds them after the drawer — its panel takes focus, and the
    // selected destination takes it once the items have arrived.
    await page.setViewportSize(drawerWindow('modal'));
    await mount(page, [fixture('later', [], { variant: 'modal', value: 'sent' })]);
    await expect(drawer(page, 'later').locator('dialog')).toHaveJSProperty('open', true);
    expect(await activeValue(page), 'no item to take focus yet').toBe('dialog');
    await drawer(page, 'later').evaluate((el: HTMLElement) => {
      el.insertAdjacentHTML('beforeend', ['inbox', 'sent'].map((value) => `<tanrei-navigation-drawer-item value="${value}" label="${value}"></tanrei-navigation-drawer-item>`).join(''));
    });
    await expect.poll(() => activeValue(page), 'items added after the drawer was shown').toBe('sent');
  });

  test('NVD-20: the scrim, Escape, back, the menu button and a drag past half its width (or a fling) close a modal drawer: open is false and close fires once', async ({ page }) => {
    const width = await (async () => {
      await mount(page, [fixture('m', MAIL, { variant: 'modal' })]);
      return px(page, T('container-width'));
    })();
    const cases: [string, () => Promise<unknown>][] = [
      ['scrim', () => page.mouse.click(width + 40, 300)],
      ['Escape', () => page.keyboard.press('Escape')],
      ['back', () => drawer(page, 'm').locator('dialog').evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })))],
      [
        'drag',
        async () => {
          await page.mouse.move(width - 20, 500);
          await page.mouse.down();
          for (let x = width - 20; x >= width / 2 - 40; x -= 10) await page.mouse.move(x, 500);
          await page.waitForTimeout(100); // slow: not a fling
          await page.mouse.move(width / 2 - 50, 500);
          await page.mouse.up();
        },
      ],
      ['fling', () => fling(page, 'm', { x: width - 20, y: 500 }, [width - 40, width - 90])],
    ];
    for (const [name, act] of cases) {
      await mount(page, [fixture('m', MAIL, { variant: 'modal' })]);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await wire(page);
      await act();
      await expect.poll(() => log(page), name).toEqual(['close:false']);
      await expect(drawer(page, 'm'), name).not.toHaveAttribute('open');
    }
    // The menu button of a collapsible modal drawer.
    await mount(page, [rail('mc', MAIL, { variant: 'modal', open: true })], { reducedMotion: true });
    await wire(page);
    await menu(page, 'mc').locator('button').click();
    await expect.poll(() => log(page)).toEqual(['close:false']);
    // A short, slow drag springs back and stays open; a press inside the drawer does not close it.
    await mount(page, [fixture('m', MAIL, { variant: 'modal' })]);
    await wire(page);
    await page.mouse.move(width - 20, 500);
    await page.mouse.down();
    await page.mouse.move(width - 30, 500);
    await page.waitForTimeout(100);
    await page.mouse.move(width - 40, 500);
    await page.waitForTimeout(100);
    await page.mouse.move(width - 41, 500);
    await page.mouse.up();
    await page.mouse.click(width - 20, 600);
    expect(await log(page)).toEqual([]);
    await expect(drawer(page, 'm')).toHaveAttribute('open', '');
  });

  test('NVD-20: a fast drag toward the start edge that holds still for more than 40 ms before its release is no fling — the drawer stays open — and the same drag released within 40 ms of its last move closes it', async ({ page }) => {
    await mount(page, [fixture('m', MAIL, { variant: 'modal' })], { reducedMotion: true });
    await wire(page);
    const width = await px(page, T('container-width'));
    // 30 px toward the start edge at 2.5 px per ms, far short of half the drawer: only a fling closes it.
    const from = { x: width - 20, y: 500 };
    const moves = strokes(from, { x: -10, y: 0 });
    const inside = drawer(page, 'm').locator('nav.landmark');
    await flingThenHold(page, inside, { from, moves, hold: STOPPED_AFTER + 1 });
    expect(await log(page)).toEqual([]);
    await expect(drawer(page, 'm')).toHaveAttribute('open', '');
    await flingThenHold(page, inside, { from, moves, hold: STOPPED_AFTER });
    await expect.poll(() => log(page)).toEqual(['close:false']);
    await expect(drawer(page, 'm')).not.toHaveAttribute('open');
  });

  test('NVD-21: activating a destination of a modal drawer emits change or reselect, then closes it; a link opened somewhere else — a modified click, a link to a new context — leaves it open', async ({ page, context }) => {
    await mount(page, [fixture('m', MAIL, { variant: 'modal' })]);
    await wire(page);
    await cell(page, 'm', 1).click();
    expect(await log(page)).toEqual(['change:sent:sent', 'close:false']);
    await drawer(page, 'm').evaluate((el: any) => (el.open = true));
    await cell(page, 'm', 1).click();
    expect(await log(page)).toEqual(['change:sent:sent', 'close:false', 'reselect:sent:sent', 'close:false']);
    // Links: a person opening pages in other tabs from the menu keeps the menu.
    await mount(page, [fixture('n', [link('Inbox', '#inbox'), link('Sent', '#sent'), link('Help', '#help', { target: 'new', targetLabel: 'opens in a new tab' })], { variant: 'modal', value: '#inbox' })]);
    await wire(page);
    await cell(page, 'n', 1).click({ modifiers: ['ControlOrMeta'] });
    await cell(page, 'n', 2).click();
    await page.waitForTimeout(200);
    expect(await log(page)).toEqual([]);
    expect(await drawer(page, 'n').evaluate((el: any) => el.open)).toBe(true);
    await expect(panel(page, 'n')).toBeVisible();
    for (const other of context.pages()) if (other !== page) await other.close();
    // A plain activation follows the link here: change, then close.
    await cell(page, 'n', 1).click();
    await expect.poll(() => log(page)).toEqual(['change:#sent:#inbox', 'close:false']);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#sent');
  });

  test('NVD-22, NVD-19: a modal drawer opened in the same update as a modal picker, or inserted open in the task that opens a dialog, stacks with it in the order they open; focus goes into the upper one, returns on its closing to where the one under it moves focus as it opens, and on that one’s closing to the element that had it before either opened', async ({ page }) => {
    /** Where focus is: a day's date or a destination's value, else the element's id or tag, and the overlay it is inside. */
    const where = () =>
      page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        let inside: string | null = null;
        let value: string | null = null;
        for (let at: Node | null = active; at && !inside; at = at instanceof ShadowRoot ? at.host : at.parentNode) {
          if (at instanceof Element && at.localName === 'tanrei-navigation-drawer-item') value ??= at.getAttribute('value');
          if (at instanceof Element && at.matches('tanrei-navigation-drawer, tanrei-date-time-picker, tanrei-dialog')) inside = at.id;
        }
        return `${active?.getAttribute('data-date') || value || active?.id || active?.localName} in ${inside}`;
      });
    const setOpenOf = (id: string, open: boolean) =>
      page.locator(`#${id}`).evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<boolean> }, o) => {
        el.open = o;
        await el.updateComplete;
      }, open);
    const PICKER =
      '<tanrei-date-time-picker id="picker" presentation="modal" today="2026-09-24" locale="en-US" value="2026-09-17" label="Select date" confirm-label="OK" cancel-label="Cancel" previous-month-label="Previous month" next-month-label="Next month" year-view-label="Choose a year" date-label="Date"></tanrei-date-time-picker>';
    const DIALOG = '<tanrei-dialog id="dialog" headline="Mail"><button id="d-a">A</button> <button id="d-marked" autofocus>B</button><tanrei-button slot="actions" confirming>OK</tanrei-button></tanrei-dialog>';
    const ITEMS = '<tanrei-navigation-drawer-item value="inbox" label="Inbox"></tanrei-navigation-drawer-item><tanrei-navigation-drawer-item value="sent" label="Sent"></tanrei-navigation-drawer-item>';
    // Every modal surface opens in the write that follows the reads of the turn, in the order of the updates: the picker,
    // whose `open` is set first, opens first and moves focus in once its calendar has drawn (DTM-3); the drawer opens above
    // it while it still owes focus. A drawer inserted open with its items in the task that opens a dialog opens above
    // the dialog, and moves focus in once its items have drawn (NVD-19). A collapsible drawer reads where focus is before
    // its column gives way to its dialog (NVD-40). (Opened with a dialog or a modal layer in either order: the test of
    // stacked modal surfaces, below.)
    const MODAL = fixture('m', MAIL, { variant: 'modal', open: false });
    const COLLAPSIBLE = rail('m', MAIL, { variant: 'modal', open: false });
    const cases: [name: string, drawn: Fixture, lead: string, inserted: boolean, upper: string, focusedAbove: string, target: string][] = [
      ['above a picker', MODAL, PICKER, false, 'drawer', 'inbox in drawer', '2026-09-17 in picker'],
      ['collapsible, above a picker', COLLAPSIBLE, PICKER, false, 'drawer', 'inbox in drawer', '2026-09-17 in picker'],
      ['above a dialog, inserted with its items', MODAL, DIALOG, true, 'drawer', 'inbox in drawer', 'd-marked in dialog'],
    ];
    for (const [name, drawn, lead, inserted, upper, focusedAbove, target] of cases) {
      await page.setViewportSize(drawerWindow('modal'));
      await mount(page, [drawn]);
      // Inserted with its items, the drawer is another one: the fixture's stays closed.
      if (!inserted) await drawer(page, 'm').evaluate((el) => (el.id = 'drawer'));
      await page.evaluate((m) => document.querySelector('main')!.insertAdjacentHTML('beforeend', `<button id="opener">Open</button>${m}`), lead);
      const lower = lead === PICKER ? 'picker' : 'dialog';
      await page.locator('#opener').focus();
      await page.evaluate(
        async ([first, items]) => {
          const opening = (id: string) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> };
          opening(first!).open = true;
          if (items) {
            document.querySelector('main')!.insertAdjacentHTML('beforeend', `<tanrei-navigation-drawer id="drawer" variant="modal" open label="Mail" value="inbox">${items}</tanrei-navigation-drawer>`);
          } else opening('drawer').open = true;
          await Promise.all([opening(first!).updateComplete, opening('drawer').updateComplete]);
        },
        [lower, inserted ? ITEMS : ''] as const,
      );
      await expect.poll(where, name).toBe(focusedAbove);
      // The upper one is what is at a point of the window that only the scrims cover.
      expect(await page.evaluate(() => document.elementFromPoint(470, 4)?.id), name).toBe(upper);
      await setOpenOf(upper, false);
      expect(await where(), name).toBe(target);
      await setOpenOf(lower, false);
      expect(await where(), name).toBe('opener in null');
    }
  });

  test('NVD-22: a closing modal drawer slides out over the exit motion (a collapsible one narrows over motion.expand) and returns focus to where it was as it closes, not when its motion ends, the page behind no longer inert — or drops it when that element is gone', async ({ page }) => {
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    await opener(page);
    await page.locator('#menu').focus();
    await drawer(page, 'm').evaluate((el: any) => (el.open = true));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    const exit = await resolveToken(page, T('motion-exit-duration'), 'duration');
    await page.keyboard.press('Escape');
    const dialog = drawer(page, 'm').locator('dialog');
    expect(Number.parseFloat(await css(dialog, 'transition-duration'))).toBeCloseTo(exit / 1000, 3);
    // Focus goes back as it closes, not when its motion ends (MDL-5): the drawer is no longer modal, and slides out.
    expect(await activeValue(page)).toBe('menu');
    await drawer(page, 'm').evaluate((el: any) => (el.open = true));
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await page.locator('#menu').evaluate((el) => el.remove());
    await page.keyboard.press('Escape');
    await expect.poll(() => dialog.evaluate((el: HTMLDialogElement) => el.open)).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('body');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await css(dialog, 'transition-duration')).toBe('0s');
    // Collapsible: it narrows back to its column over the change's motion. It is no longer modal from the moment it
    // closes, not from when its column takes the dialog's place (MDL-5): focus is back on the menu button that opened
    // it — slotted in the narrowing panel — and the page behind takes focus and the pointer, while the panel narrows and
    // its scrim fades in the top layer.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mount(page, [rail('mc', MAIL, { variant: 'modal', open: false })]);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="behind" style="position:fixed;inset-inline-end:0;inset-block-end:0">Behind</button>'));
    await menu(page, 'mc').locator('button').click();
    await expect.poll(() => activeValue(page)).toBe('inbox');
    // Wide before it closes: a close asked before the widening has drawn its first frame finds the dialog at its
    // column's width and look, so nothing is left to narrow.
    await motionEnded(drawer(page, 'mc'));
    const expand = await resolveToken(page, T('motion-expand-duration'), 'duration');
    // Read in the task that closes it, as it closes.
    await drawer(page, 'mc').evaluate((el: any) =>
      el.addEventListener(
        'close',
        () => {
          const dialog = el.shadowRoot.querySelector('dialog');
          const focused = document.activeElement as HTMLElement | null;
          const behind = document.querySelector<HTMLElement>('#behind')!;
          const at = behind.getBoundingClientRect();
          const hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
          behind.focus();
          const takesFocus = document.activeElement === behind;
          focused?.focus();
          // Every engine names the transition of `inline-size` by its physical property.
          const width = dialog?.getAnimations().find((animation: any) => animation.transitionProperty === 'width');
          (window as any).narrowing = {
            modal: !!dialog?.matches(':modal'),
            drawn: !!dialog && getComputedStyle(dialog).display !== 'none' && (dialog.matches(':modal') || dialog.matches(':popover-open')),
            focus: focused?.getAttribute('slot') === 'header-button' ? `header-button:${focused.getAttribute('label')}` : (focused?.localName ?? null),
            takesFocus,
            hit: hit?.id || hit?.localName || null,
            // Begun, or held at its start until the next frame (startFromNextFrame).
            width: width ? { playing: width.playState === 'running' || width.playState === 'paused', duration: Math.round(Number(width.effect.getTiming().duration)) } : null,
          };
        },
        { once: true },
      ),
    );
    await page.keyboard.press('Escape');
    const narrowing = await page.evaluate(() => (window as any).narrowing);
    expect(narrowing).toEqual({ modal: false, drawn: true, focus: 'header-button:Menu', takesFocus: true, hit: 'behind', width: { playing: true, duration: Math.round(expand) } });
    // Once it has narrowed its column takes the dialog's place, and focus stays on the menu button.
    await expect(drawer(page, 'mc').locator('nav.column')).toHaveCount(1);
    await expect(drawer(page, 'mc').locator('dialog')).toHaveCount(0);
    expect(await activeValue(page)).toBe('header-button:Menu');
    // Where motion is reduced it is its column again at once — in the first frame after the close — focus back.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await menu(page, 'mc').locator('button').click();
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await drawer(page, 'mc').evaluate((el: any) => {
      (window as any).collapsed = new Promise((resolve) =>
        el.addEventListener(
          'close',
          () => requestAnimationFrame(() => resolve({ columns: el.shadowRoot.querySelectorAll('nav.column').length, dialogs: el.shadowRoot.querySelectorAll('dialog').length, focus: document.activeElement?.getAttribute('label') ?? null })),
          { once: true },
        ),
      );
    });
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => (window as any).collapsed)).toEqual({ columns: 1, dialogs: 0, focus: 'Menu' });
  });
});

test.describe('stacked in one task with other modal surfaces', () => {
  test('NVD-19, NVD-22, NVD-40, DLG-15, MDL-8: a modal drawer, collapsible or not, and a dialog or a modal layer opened in one task stack in the order their open was set, either way — the later above, focus in it, given back on its closing to where the earlier gives it as it opens, and on the earlier’s closing to the element that had it before either opened', async ({ page }) => {
    await page.setViewportSize(drawerWindow('modal'));
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false }), rail('c', MAIL, { variant: 'modal', open: false })]);
    await drawer(page, 'm').evaluate((el) => (el.id = 'drawer'));
    await drawer(page, 'c').evaluate((el) => (el.id = 'rail'));
    await addStackedSurfaces(page);
    const ids = ['drawer', 'rail', STACKED_DIALOG, STACKED_LAYER];
    // The drawer gives focus to its selected destination (NVD-19): the cell inside Inbox's item.
    const target = (id: string) => (id === 'drawer' || id === 'rail' ? new RegExp(` in ${id}$`) : `${id}-marked in ${id}`);
    for (const surface of ['drawer', 'rail']) {
      for (const other of [STACKED_DIALOG, STACKED_LAYER]) {
        for (const order of [[surface, other], [other, surface]] as [string, string][]) {
          await expectStackedInOrder(page, ids, { name: order.join(', then '), order, backInFirst: target(order[0]) });
        }
      }
    }
  });

  test('NVD-19, NVD-40, DLG-15, MDL-8: a collapsible modal drawer inserted open — a product that draws a view — in the task that opens a dialog or a modal layer stacks with it in the order they come, either way — the later above, focus in it, given back on its closing to where the earlier gives it as it opens, and on the earlier’s closing to the element that had it before either opened', async ({ page }) => {
    await page.setViewportSize(drawerWindow('modal'));
    await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })]);
    await addStackedSurfaces(page);
    // The spec's modal-collapsible-open, with only a menu button in its header: the header is drawn for that button
    // from the drawer's first render, which the write that shows it follows.
    const MOUNTED =
      '<tanrei-navigation-drawer id="mounted" variant="modal" collapsible open value="inbox" label="Mail">' +
      '<tanrei-button slot="header-button" variant="text" label="Menu"><span slot="icon">menu_open</span></tanrei-button>' +
      ['inbox', 'sent', 'drafts'].map((value) => `<tanrei-navigation-drawer-item value="${value}" label="${value}"></tanrei-navigation-drawer-item>`).join('') +
      '</tanrei-navigation-drawer>';
    const ids = ['mounted', STACKED_DIALOG, STACKED_LAYER];
    // The drawer gives focus to its selected destination (NVD-19): the cell inside Inbox's item.
    const target = (id: string) => (id === 'mounted' ? / in mounted$/ : `${id}-marked in ${id}`);
    for (const other of [STACKED_DIALOG, STACKED_LAYER]) {
      for (const order of [['mounted', other], [other, 'mounted']] as [string, string][]) {
        await expectStackedInOrder(page, ids, { name: `${order.join(', then ')} (inserted open)`, order, backInFirst: target(order[0]), inserted: { mounted: MOUNTED } });
      }
    }
  });

  test('NVD-19, DLG-15, MDL-8: a dialog and a modal drawer written open in a loading page’s markup stack in the order they stand in the document, either way — the later above, focus in it only, given back on its closing to where the earlier gives it as it opens', async ({ page }) => {
    await page.setViewportSize(drawerWindow('modal'));
    // Written open, and opened before the document's first paint: the order their elements are defined in (the
    // bundle's) says nothing of the page, and neither surface was shown before the other.
    const markup: Record<string, string> = {
      [STACKED_DIALOG]: `<tanrei-dialog id="${STACKED_DIALOG}" headline="Dialog" open><button id="${STACKED_DIALOG}-marked" autofocus>D</button><tanrei-button slot="actions" confirming>OK</tanrei-button></tanrei-dialog>`,
      drawer:
        '<tanrei-navigation-drawer id="drawer" variant="modal" open value="inbox" label="Mail">' +
        ['inbox', 'sent', 'drafts'].map((value) => `<tanrei-navigation-drawer-item value="${value}" label="${value}"></tanrei-navigation-drawer-item>`).join('') +
        '</tanrei-navigation-drawer>',
    };
    const ids = ['drawer', STACKED_DIALOG];
    // The drawer gives focus to its selected destination (NVD-19): the cell inside Inbox's item; the dialog to its
    // marked button (DLG-2).
    const target = (id: string) => (id === 'drawer' ? / in drawer$/ : new RegExp(`^${STACKED_DIALOG}-marked in ${STACKED_DIALOG}$`));
    for (const order of [['drawer', STACKED_DIALOG], [STACKED_DIALOG, 'drawer']] as [string, string][]) {
      const [first, later] = order;
      const name = `${order.join(', then ')} in the markup`;
      await loadOpen(page, spec, { tail: order.map((id) => markup[id]).join('') });
      expect(await modalAmong(page, order), name).toEqual([true, true]);
      // Above the earlier one: a point that the earlier one's scrim or surface covers hits the later one.
      expect(await hitAmong(page, ids), name).toBe(later);
      // Focus in the later one only, where it gives focus as it opens.
      await expect.poll(() => focusAmong(page, ids), { message: name }).toMatch(target(later));
      // Closed, the later gives focus back where the earlier gave it as it opened.
      await setOpenInOneTask(page, [later], false);
      await expect.poll(() => focusAmong(page, ids), { message: name }).toMatch(target(first));
    }
  });

  test('NVD-28: a standard drawer opened under a modal surface — in the task that opens it, or after — gives focus back on its closing to the element that had it before that surface opened, never to one inside the closed surface', async ({ page }) => {
    await mount(page, [fixture('s', MAIL, { open: false })]);
    await drawer(page, 's').evaluate((el) => (el.id = 'drawer'));
    await addStackedSurfaces(page);
    const ids = ['drawer', STACKED_DIALOG];
    for (const sameUpdate of [true, false]) {
      await page.locator('#opener').focus();
      // The dialog opens, and the standard drawer opens under it: in the dialog's update, or in a later one of the task.
      await page.evaluate(async ([dialogId, together]) => {
        const [dialog, drawn] = [dialogId as string, 'drawer'].map((id) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> });
        dialog!.open = true;
        if (!together) await dialog!.updateComplete;
        drawn!.open = true;
        await Promise.all([dialog!.updateComplete, drawn!.updateComplete]);
      }, [STACKED_DIALOG, sameUpdate] as const);
      await expect.poll(() => focusAmong(page, ids), String(sameUpdate)).toBe(`${STACKED_DIALOG}-marked in ${STACKED_DIALOG}`);
      // In one update the drawer moved focus to its selected destination before the dialog opened above it, and focus
      // goes back there.
      await setOpenInOneTask(page, [STACKED_DIALOG], false);
      if (sameUpdate) await expect.poll(() => focusAmong(page, ids)).toMatch(/ in drawer$/);
      else await expect.poll(() => focusAmong(page, ids)).toBe('opener in page');
      // Focus moves into the drawer, which then closes: it goes back to the element that had it before the dialog opened.
      await cell(page, 's', 2).evaluate((el: HTMLElement) => el.focus());
      await expect.poll(() => focusAmong(page, ids)).toMatch(/ in drawer$/);
      await setOpenInOneTask(page, ['drawer'], false);
      await expect.poll(() => focusAmong(page, ids), String(sameUpdate)).toBe('opener in page');
    }
  });
});

test.describe('a collapsed cell’s name', () => {
  const tip = (page: P, id: string, n: number) => item(page, id, n).locator('tanrei-tooltip.tip');
  const surface = (page: P, id: string, n: number) => tip(page, id, n).locator('.surface');

  test('NVD-56: in collapsed, hovering Sent shows "Sent" in a plain tooltip beside the cell, toward the content, after the tooltip’s show delay, and the accessibility tree is unchanged; it goes when the pointer leaves, and on activation', async ({ page }) => {
    await mount(page, only('collapsed'), { reducedMotion: true });
    const stage = page.locator('[data-fixture="collapsed"]');
    await page.mouse.move(700, 5);
    const before = await stage.ariaSnapshot();
    await expect(tip(page, 'collapsed', 1)).toHaveCount(1);
    await expect(tip(page, 'collapsed', 1)).toHaveAttribute('aria-hidden', 'true');
    await expect(tip(page, 'collapsed', 1)).toHaveAttribute('no-describe', '');
    expect(await tip(page, 'collapsed', 1).evaluate((el: any) => [el.variant, el.placement, el.text])).toEqual(['plain', 'end', 'Sent']);
    // The tooltip answers no pointer itself: the cell is the one hit target (NVD-5's reason).
    expect(await css(tip(page, 'collapsed', 1), 'pointer-events')).toBe('none');
    const delay = await resolveToken(page, '--tanrei-comp-tooltip-motion-show-delay', 'duration');
    expect(delay).toBeGreaterThan(0);
    // The delay runs on the page's clock, held still and moved on by the test: not one millisecond before it, at it.
    await holdClock(page);
    await cell(page, 'collapsed', 1).hover();
    await page.clock.runFor(delay - 1);
    expect(await tip(page, 'collapsed', 1).evaluate((el: any) => el.open)).toBe(false);
    await page.clock.runFor(1);
    expect(await tip(page, 'collapsed', 1).evaluate((el: any) => el.open)).toBe(true);
    await releaseClock(page);
    await expect(surface(page, 'collapsed', 1)).toBeVisible();
    await expect(surface(page, 'collapsed', 1)).toHaveText('Sent');
    // Beside the item container, on the side of the content (the end), vertically on the cell.
    const [shown, c] = [await bounds(surface(page, 'collapsed', 1)), await bounds(box(page, 'collapsed', 1))];
    expect(shown.x).toBeGreaterThanOrEqual(c.x + c.width);
    expect(shown.y + shown.height / 2).toBeCloseTo(c.y + c.height / 2, 0);
    // Not added to the cell's name or description, which already hold it; nothing new is exposed.
    expect(await stage.ariaSnapshot()).toBe(before);
    expect(await cell(page, 'collapsed', 1).evaluate((el) => [el.getAttribute('aria-label'), el.getAttribute('aria-description'), el.getAttribute('aria-describedby')])).toEqual(['Sent', null, null]);
    await page.mouse.move(700, 5);
    await expect(surface(page, 'collapsed', 1)).toBeHidden();
    // An activation closes it.
    await cell(page, 'collapsed', 2).hover();
    await expect(surface(page, 'collapsed', 2)).toBeVisible();
    await page.mouse.down();
    await page.mouse.up();
    await expect(surface(page, 'collapsed', 2)).toBeHidden();
  });

  test('NVD-56: keyboard focus shows the name at once and focus leaving hides it; a touch shows none; in collapsed-labels-always nothing is shown, because the label is drawn, and the expanded drawer has none; under labels selected only the cells without a label have one', async ({ page }) => {
    await mount(page, only('collapsed', 'collapsed-labels-always', 'collapsible-expanded', 'collapsed-labels-selected', 'collapsed-groups'), { reducedMotion: true });
    await page.mouse.click(700, 5);
    await tabTo(page, cell(page, 'collapsed', 0));
    await expect(surface(page, 'collapsed', 0)).toBeVisible();
    await expect(surface(page, 'collapsed', 0)).toHaveText('Inbox');
    await tabTo(page, cell(page, 'collapsed', 1));
    await expect(surface(page, 'collapsed', 0)).toBeHidden();
    await expect(surface(page, 'collapsed', 1)).toBeVisible();
    // Where the label is drawn there is nothing to show.
    for (const id of ['collapsed-labels-always', 'collapsible-expanded']) await expect(drawer(page, id).locator('tanrei-navigation-drawer-item').locator('tanrei-tooltip.tip')).toHaveCount(0);
    // The show delay runs on the page's clock, held still and moved on by the test: once it is over, nothing has opened.
    const delay = await resolveToken(page, '--tanrei-comp-tooltip-motion-show-delay', 'duration');
    expect(delay).toBeGreaterThan(0);
    await holdClock(page);
    await cell(page, 'collapsed-labels-always', 1).hover();
    await page.clock.runFor(delay);
    expect(await page.locator('tanrei-tooltip.tip[open]').count()).toBeLessThanOrEqual(1);
    await releaseClock(page);
    await expect(item(page, 'collapsed-labels-always', 1).locator('.short')).toHaveCSS('opacity', '1');
    // Labels selected: Starred draws its label and has no tooltip; the others have one.
    expect(await Promise.all([0, 1, 2, 3].map((n) => tip(page, 'collapsed-labels-selected', n).count()))).toEqual([1, 1, 0, 1]);
    // A group's cell is named the same way.
    await expect(group(page, 'collapsed-groups', 0).locator('tanrei-tooltip.tip').first()).toHaveCount(1);
    // A touch does not hover: nothing opens.
    await holdClock(page);
    await cell(page, 'collapsed', 3).dispatchEvent('pointerenter', { pointerType: 'touch' });
    await page.clock.runFor(delay);
    expect(await tip(page, 'collapsed', 3).evaluate((el: any) => el.open)).toBe(false);
  });

  test('NVD-56: keyboard focus on a cell outside the window shows its name once the browser has brought it into view, however many frames that takes', async ({ page }) => {
    // The page scrolls smoothly, so the focused cell comes into view over many frames, as WebKit sometimes brings it a
    // few frames late: the name must not be lost to a tooltip that opened while its anchor was still out of sight.
    await page.setViewportSize({ width: 800, height: 300 });
    await mount(page, only('collapsible-expanded', 'collapsed'), { reducedMotion: true });
    await page.addStyleTag({ content: 'html { scroll-behavior: smooth; }' });
    await page.mouse.click(790, 5);
    await tabTo(page, cell(page, 'collapsed', 0));
    // Back to the top of the page, with focus where it is: the next cell is then well below the window.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const target = cell(page, 'collapsed', 1);
    expect((await bounds(target)).y).toBeGreaterThan(300);
    await tab(page);
    await expect(target).toBeFocused();
    await expect(surface(page, 'collapsed', 1)).toBeVisible();
    await expect(surface(page, 'collapsed', 1)).toHaveText('Sent');
    const [shown, c] = [await bounds(surface(page, 'collapsed', 1)), await bounds(box(page, 'collapsed', 1))];
    expect(shown.x).toBeGreaterThanOrEqual(c.x + c.width);
  });

  test('NVD-56: keyboard focus on a cell that only touches the window\u2019s edge waits until part of it is seen, then shows its name', async ({ page }) => {
    // An intersection observer calls a box that touches the window's edge intersecting, though nothing of it is seen,
    // and a tooltip counts that anchor out of sight and closes at once: the name must open once part of it is seen.
    await page.setViewportSize({ width: 800, height: 300 });
    await mount(page, only('collapsible-expanded', 'collapsed'), { reducedMotion: true });
    await page.mouse.click(790, 5);
    await tabTo(page, cell(page, 'collapsed', 0));
    await expect(surface(page, 'collapsed', 0)).toBeVisible();
    // The next cell's box just below the window, its top on the window's bottom edge.
    const edge = await tip(page, 'collapsed', 1).evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top - document.documentElement.clientHeight, behavior: 'instant' });
      return [el.getBoundingClientRect().top, document.documentElement.clientHeight];
    });
    expect(edge[0]).toBe(edge[1]);
    // Keyboard focus moves to it without scrolling (focus that follows keyboard focus is keyboard focus), and the
    // observers' answer for that layout has arrived: the cell's own, and one made after it, in the same task.
    const touching = await tip(page, 'collapsed', 1).evaluate(async (el) => {
      const answer = () => new Promise<IntersectionObserverEntry>((resolve) => {
        const observer = new IntersectionObserver((entries) => (observer.disconnect(), resolve(entries[0])));
        observer.observe(el);
      });
      const target = (el.getRootNode() as ShadowRoot).querySelector<HTMLElement>('.cell')!;
      target.focus({ preventScroll: true });
      const entry = await answer();
      await new Promise((resolve) => setTimeout(resolve));
      return { keyboard: target.matches(':focus-visible'), intersecting: entry.isIntersecting, ratio: entry.intersectionRatio, open: (el as HTMLElement & { open: boolean }).open };
    });
    expect(touching).toEqual({ keyboard: true, intersecting: true, ratio: 0, open: false });
    // Part of it comes into view: its name is shown.
    await page.evaluate(() => window.scrollBy({ top: 12, behavior: 'instant' }));
    await expect(surface(page, 'collapsed', 1)).toBeVisible();
    await expect(surface(page, 'collapsed', 1)).toHaveText('Sent');
  });
});

test.describe('a drawer that follows the window', () => {
  const RESPONSIVE = spec.fixtures.find((f) => f.id === 'responsive-wide')!;
  /** One responsive drawer alone in a window `width` wide, as the three responsive fixtures are drawn. */
  const inWindow = async (page: P, width: number, props: Fixture['props'] = {}, options: Parameters<typeof mountFixtures>[2] = {}) => {
    await page.setViewportSize({ width, height: 640 });
    await mount(page, [{ ...RESPONSIVE, id: 'r', props: { ...RESPONSIVE.props, ...props } }], options);
  };
  const resize = async (page: P, width: number) => {
    await page.setViewportSize({ width, height: 640 });
    await drawer(page, 'r').evaluate(async (el: any) => {
      await el.updateComplete;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))));
    });
  };
  const state = (page: P) =>
    drawer(page, 'r').evaluate((el: any) => ({ presentation: el.presentation, attribute: el.getAttribute('presentation'), open: el.open, expanded: el.expanded, variant: el.variant, collapsed: el.collapsed }));
  /** Logs the events of the drawer `r`. */
  const wire = (page: P) =>
    drawer(page, 'r').evaluate((el: any) => {
      const log: string[] = ((window as any).log = []);
      el.addEventListener('presentationchange', (e: CustomEvent) => {
        log.push(`presentation:${e.detail.presentation}`);
        // What is drawn when the change is announced: the new presentation, whole, with nothing on its way.
        const panel = el.shadowRoot.querySelector('.drawer');
        const moving = (node: any) => (node.getAnimations?.() ?? []).filter((a: any) => ['inline-size', 'width', 'translate'].includes(a.transitionProperty) && a.playState === 'running').length;
        (window as any).drawn = { tag: panel.localName, width: panel.getBoundingClientRect().width, host: el.getBoundingClientRect().width, running: moving(el) + moving(panel), instant: el.hasAttribute('data-instant'), formChange: el.hasAttribute('data-form-change'), sliding: el.hasAttribute('data-sliding') };
      });
      el.addEventListener('close', () => log.push('close'));
      el.addEventListener('expandedchange', (e: CustomEvent) => log.push(`expanded:${e.detail.expanded}`));
    });
  const log = (page: P) => page.evaluate(() => (window as any).log as string[]);

  test('NVD-53: the three responsive fixtures in their windows — 1280 wide the drawer is beside the content, expanded, shown whether open or not while no one hid it there; 800 wide its column, in the layout; 400 wide, open, over the content with its scrim — and the two widths are 1024 and 600', async ({ page }) => {
    const only1 = (id: string) => spec.fixtures.filter((f) => f.id === id);
    const [width, column] = [240, 72];
    // responsive-wide: 1280.
    await page.setViewportSize(drawerWindow('responsive-wide'));
    expect(drawerWindow('responsive-wide').width).toBe(1280);
    await mount(page, only1('responsive-wide'), { reducedMotion: true });
    expect([await px(page, T('breakpoint-expanded')), await px(page, T('breakpoint-collapsed'))]).toEqual([1024, 600]);
    expect(await drawer(page, 'responsive-wide').evaluate((el: any) => [el.presentation, el.open, el.collapsed, el.getAttribute('presentation')])).toEqual(['standard', false, false, 'standard']);
    await expect(panel(page, 'responsive-wide')).toHaveJSProperty('localName', 'nav');
    expect((await bounds(drawer(page, 'responsive-wide'))).width).toBe(width);
    expect(await panel(page, 'responsive-wide').evaluate((el) => el.hasAttribute('inert'))).toBe(false);
    await expect(cell(page, 'responsive-wide', 0)).toBeVisible();
    // The stage stands for the window: as wide as it.
    expect((await bounds(page.locator('[data-fixture="responsive-wide"]'))).width).toBe(1280);
    // responsive-medium: 800.
    await page.setViewportSize(drawerWindow('responsive-medium'));
    expect(drawerWindow('responsive-medium').width).toBe(800);
    await mount(page, only1('responsive-medium'), { reducedMotion: true });
    expect(await drawer(page, 'responsive-medium').evaluate((el: any) => [el.presentation, el.open, el.collapsed])).toEqual(['column', false, true]);
    expect((await bounds(drawer(page, 'responsive-medium'))).width).toBe(column);
    await expect(drawer(page, 'responsive-medium').locator('nav.column')).toHaveCount(1);
    // Its column is drawn as a standard drawer's (NVD-40).
    expect(await css(panel(page, 'responsive-medium'), 'background-color')).toBe(await resolveColor(page, T('container-color-standard')));
    // responsive-narrow: 400, open.
    await page.setViewportSize(drawerWindow('responsive-narrow'));
    expect(drawerWindow('responsive-narrow').width).toBe(400);
    await mount(page, only1('responsive-narrow'), { reducedMotion: true });
    expect(await drawer(page, 'responsive-narrow').evaluate((el: any) => [el.presentation, el.open, el.collapsed])).toEqual(['modal', true, false]);
    await expect(drawer(page, 'responsive-narrow').locator('dialog[open]')).toHaveCount(1);
    expect(await drawer(page, 'responsive-narrow').locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await css(panel(page, 'responsive-narrow'), 'background-color')).toBe(await resolveColor(page, T('container-color-modal')));
    // Nothing in the layout.
    expect((await bounds(drawer(page, 'responsive-narrow')))?.height ?? 0).toBe(0);
  });

  test('NVD-53: a window exactly 1024 wide is standard and 1023 the column, 600 the column and 599 modal, and a drawer that is not collapsible is modal at 800; variant is ignored; each presentation behaves as the drawer it stands for; while responsive is false the window’s width is not read', async ({ page }) => {
    for (const [width, expected] of [
      [1024, 'standard'],
      [1023, 'column'],
      [600, 'column'],
      [599, 'modal'],
    ] as const) {
      await inWindow(page, width, { variant: 'modal' }, { reducedMotion: true });
      expect((await state(page)).presentation, `${width}`).toBe(expected);
    }
    await inWindow(page, 800, { collapsible: false }, { reducedMotion: true });
    expect((await state(page)).presentation).toBe('modal');
    // variant is ignored, and never written: a "modal" drawer in a wide window is a standard one, a nav beside the content.
    await inWindow(page, 1280, { variant: 'modal', open: false }, { reducedMotion: true });
    expect(await state(page)).toMatchObject({ presentation: 'standard', variant: 'modal', open: false });
    await expect(drawer(page, 'r').locator('dialog')).toHaveCount(0);
    expect(await css(panel(page, 'r'), 'background-color')).toBe(await resolveColor(page, T('container-color-standard')));
    // Standard: collapsible, in the form expanded chooses (NVD-30) — the menu button collapses it.
    await wire(page);
    await menu(page, 'r').click();
    expect(await state(page)).toMatchObject({ expanded: false, collapsed: true, presentation: 'standard' });
    expect(await log(page)).toEqual(['expanded:false']);
    // Column: the menu button opens it over the content (NVD-37, NVD-40), a destination closes it (NVD-21).
    await inWindow(page, 800, {}, { reducedMotion: true });
    await wire(page);
    await menu(page, 'r').click();
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    expect(await state(page)).toMatchObject({ open: true, collapsed: false, presentation: 'column' });
    await cell(page, 'r', 1).click();
    await expect.poll(async () => (await state(page)).open).toBe(false);
    expect(await log(page)).toEqual(['expanded:true', 'close']);
    // Modal: a modal drawer that is not collapsible — closed it draws nothing, open it is the full drawer, and Escape closes it.
    await inWindow(page, 400, {}, { reducedMotion: true });
    await wire(page);
    expect(await state(page)).toMatchObject({ presentation: 'modal', collapsed: false });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(0);
    await setProps(page, 'r', { open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    expect((await bounds(panel(page, 'r'))).width).toBe(240);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    expect(await log(page)).toEqual(['close']);
    // Not responsive: the width decides nothing, and nothing listens to it.
    await inWindow(page, 400, { responsive: false, open: true }, { reducedMotion: true });
    await wire(page);
    expect(await state(page)).toMatchObject({ presentation: null, attribute: null });
    await expect(drawer(page, 'r').locator('nav.standard')).toHaveCount(1);
    await resize(page, 1280);
    await resize(page, 400);
    expect(await log(page)).toEqual([]);
    await expect(drawer(page, 'r').locator('nav.standard')).toHaveCount(1);
  });

  test('NVD-54, NVD-55: open over the content at 800 wide and resized to 1280, the drawer is standard and expanded and still open — one presentationChange, no close — the page behind free and Tab leaving it; resized back to 800 it is over the content again, open, its scrim drawn at once, and focus left outside it moves to its menu button', async ({ page }) => {
    await inWindow(page, 800, {}, { reducedMotion: false });
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="after">After</button>'));
    await wire(page);
    await menu(page, 'r').click();
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    await expect.poll(async () => (await bounds(panel(page, 'r'))).width).toBe(240);
    expect(await log(page)).toEqual(['expanded:true']);
    // Resized: when the change is announced the drawer is the standard one, its place in the layout at its full width.
    await resize(page, 1280);
    const drawn = await page.evaluate(() => (window as any).drawn);
    expect(drawn).toMatchObject({ tag: 'nav', host: 240 });
    expect(await state(page)).toMatchObject({ presentation: 'standard', open: true, expanded: true, collapsed: false });
    expect(await log(page)).toEqual(['expanded:true', 'presentation:standard']);
    await expect(drawer(page, 'r').locator('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelectorAll(':modal').length)).toBe(0);
    // The page behind is free again, and focus that the overlay kept inside is free to leave: Tab goes on to the content.
    await motionEnded(drawer(page, 'r'));
    await page.locator('#after').focus();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
    await tabTo(page, cell(page, 'r', 0));
    await tabTo(page, page.locator('#after'));
    // 800 again: over the content, open, as the person left it — its scrim there in the first frame (MOT-8), and focus,
    // left on the page that is now inert, on the drawer's menu button.
    const back = await sampleFrames(page.locator('body'), () => page.setViewportSize({ width: 800, height: 640 }), {
      elements: false,
      probe: (root) => {
        const host = root.querySelector('[data-fixture="r"] tanrei-navigation-drawer')!;
        const dialog = host.shadowRoot!.querySelector('dialog');
        const shown = !!dialog && (dialog.matches(':modal') || dialog.matches(':popover-open'));
        return { modal: !!dialog && dialog.matches(':modal'), scrim: shown ? Number(getComputedStyle(dialog!, '::backdrop').opacity) : -1 };
      },
    });
    const first = back.frames.find((frame) => frame.probe.modal);
    expect(first?.probe.scrim, 'the scrim in the first frame it is over the content').toBe(1);
    expect(back.frames.filter((frame) => frame.probe.modal).map((frame) => frame.probe.scrim)).not.toContain(0);
    expect(await state(page)).toMatchObject({ presentation: 'column', open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    await expect.poll(() => activeValue(page)).toBe('header-button:Menu');
    expect(await log(page)).toEqual(['expanded:true', 'presentation:standard', 'presentation:column']);
  });

  test('NVD-54: collapsed by its menu button at 1280, resized to 800 and back, the drawer is collapsed again and no resize emitted expandedChange; resized from 1280 to 400 it draws nothing, in one frame, and an open group is still open when it is next shown; value is kept', async ({ page }) => {
    await inWindow(page, 1280, {}, { reducedMotion: false });
    await wire(page);
    await menu(page, 'r').click();
    expect(await state(page)).toMatchObject({ expanded: false, collapsed: true });
    // Resized while the collapse is still on its way: it stops where the new presentation puts it.
    await resize(page, 800);
    expect(await state(page)).toMatchObject({ presentation: 'column', expanded: false, open: false, collapsed: true });
    expect((await bounds(drawer(page, 'r'))).width).toBe(72);
    await resize(page, 1280);
    expect(await state(page)).toMatchObject({ presentation: 'standard', expanded: false, collapsed: true });
    expect((await bounds(drawer(page, 'r'))).width).toBe(72);
    expect(await log(page)).toEqual(['expanded:false', 'presentation:column', 'presentation:standard']);
    // Expanded again by the user, a group open, another destination chosen.
    await menu(page, 'r').click();
    await cell(page, 'r', 1).click();
    await expect(group(page, 'r', 0)).toHaveAttribute('open', '');
    expect(await drawer(page, 'r').evaluate((el: any) => el.value)).toBe('sent');
    // 1280 to 400: nothing in the layout, in the frame after.
    await page.setViewportSize({ width: 400, height: 640 });
    const gone = await drawer(page, 'r').evaluate(async (el: any) => {
      await el.updateComplete;
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const dialog = el.shadowRoot.querySelector('dialog');
      return { presentation: el.presentation, dialog: !!dialog, open: dialog?.open ?? null, height: el.getBoundingClientRect().height, visible: dialog ? getComputedStyle(dialog).display : null };
    });
    expect(gone).toEqual({ presentation: 'modal', dialog: true, open: false, height: 0, visible: 'none' });
    expect(await state(page)).toMatchObject({ open: false, expanded: true });
    // Shown next: the group is still open, the value kept.
    await setProps(page, 'r', { open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    await expect(group(page, 'r', 0)).toHaveAttribute('open', '');
    await expect(item(page, 'r', 2).locator('.cell')).toBeVisible();
    expect(await drawer(page, 'r').evaluate((el: any) => el.value)).toBe('sent');
    await expect(cell(page, 'r', 1)).toHaveAttribute('aria-current', 'page');
    expect((await log(page)).filter((entry) => entry.startsWith('expanded'))).toEqual(['expanded:false', 'expanded:true']);
    expect((await log(page)).at(-1)).toBe('presentation:modal');
  });

  test('NVD-54, NVD-55: a drawer with no collapsed form open at 400 wide stays open through 1280 and back — no close, focus kept on the destination that had it, the modal dialog again at 400 — and closed then gives focus back to where it was before it opened', async ({ page }) => {
    await inWindow(page, 400, { collapsible: false }, { reducedMotion: true });
    await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button id="before">Before</button>'));
    await wire(page);
    await page.locator('#before').focus();
    await setProps(page, 'r', { open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await resize(page, 1280);
    expect(await state(page)).toMatchObject({ presentation: 'standard', open: true, expanded: true });
    await expect(drawer(page, 'r').locator('dialog')).toHaveCount(0);
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await tabTo(page, cell(page, 'r', 1));
    await resize(page, 400);
    expect(await state(page)).toMatchObject({ presentation: 'modal', open: true });
    expect(await drawer(page, 'r').locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    await expect.poll(() => activeValue(page)).toBe('sent');
    expect(await log(page)).toEqual(['presentation:standard', 'presentation:modal']);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('before');
    expect(await log(page)).toEqual(['presentation:standard', 'presentation:modal', 'close']);
    // Closed by the product while it stands beside the content, it is not over the content when the window narrows.
    await setProps(page, 'r', { open: true });
    await resize(page, 1280);
    await setProps(page, 'r', { open: false });
    await resize(page, 400);
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(0);
  });

  test('NVD-54: open over the content at 400 wide and resized to 800 and back, the drawer stays open — no close, the modal dialog still, focus where it was — and closed then gives focus back to where it was before it opened', async ({ page }) => {
    await inWindow(page, 400, {}, { reducedMotion: true });
    await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<button id="before">Before</button>'));
    await wire(page);
    await page.locator('#before').focus();
    await setProps(page, 'r', { open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await resize(page, 800);
    expect(await state(page)).toMatchObject({ presentation: 'column', open: true });
    await expect(drawer(page, 'r').locator('dialog[open]')).toHaveCount(1);
    expect(await drawer(page, 'r').locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    await expect.poll(() => activeValue(page)).toBe('inbox');
    await resize(page, 400);
    expect(await state(page)).toMatchObject({ presentation: 'modal', open: true });
    await expect.poll(() => activeValue(page)).toBe('inbox');
    expect(await log(page)).toEqual(['presentation:column', 'presentation:modal']);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('before');
    expect(await log(page)).toEqual(['presentation:column', 'presentation:modal', 'close']);
  });

  test('NVD-53, NVD-106: beside the content a responsive drawer — collapsible or not, in either form — is hidden while standardHidden is true and open is false — no width in the layout, nothing to focus, no landmark — and shown while open is true or standardHidden is false; expanded false no longer hides a drawer that is not collapsible; the product’s writes emit nothing; across a change of width standardHidden is kept and the narrower presentations follow open', async ({ page }) => {
    for (const props of [{ collapsible: false }, { collapsible: true }, { collapsible: true, expanded: false }] as Fixture['props'][]) {
      const what = JSON.stringify(props);
      await inWindow(page, 1280, props, { reducedMotion: true });
      await wire(page);
      await drawer(page, 'r').evaluate((el: any) => el.addEventListener('standardhiddenchange', (e: CustomEvent) => (window as any).log.push(`hidden:${e.detail.standardHidden}`)));
      const form = (await bounds(drawer(page, 'r'))).width;
      expect(form, what).toBe(props!.expanded === false ? 72 : 240);
      await setProps(page, 'r', { standardHidden: true });
      await expect.poll(async () => (await bounds(drawer(page, 'r'))).width, what).toBe(0);
      expect(await panel(page, 'r').evaluate((el) => el.hasAttribute('inert')), what).toBe(true);
      await expect(page.getByRole('navigation', { name: 'Mail' }), what).toHaveCount(0);
      await expect(drawer(page, 'r'), what).toHaveAttribute('standard-hidden', '');
      expect(await state(page), what).toMatchObject({ presentation: 'standard', open: false });
      // open shows it, in its form, whatever standardHidden says.
      await setProps(page, 'r', { open: true });
      await expect.poll(async () => (await bounds(drawer(page, 'r'))).width, what).toBe(form);
      await expect(page.getByRole('navigation', { name: 'Mail' }), what).toHaveCount(1);
      await setProps(page, 'r', { open: false });
      await expect.poll(async () => (await bounds(drawer(page, 'r'))).width, what).toBe(0);
      // Kept across the width: closed over the content (or as its column), hidden again when wide.
      await resize(page, 400);
      expect(await state(page), what).toMatchObject({ presentation: 'modal', open: false });
      await expect(drawer(page, 'r').locator('dialog[open]'), what).toHaveCount(0);
      await resize(page, 1280);
      expect((await bounds(drawer(page, 'r'))).width, what).toBe(0);
      await setProps(page, 'r', { standardHidden: false });
      await expect.poll(async () => (await bounds(drawer(page, 'r'))).width, what).toBe(form);
      expect(await log(page), what).toEqual(['presentation:modal', 'presentation:standard']);
    }
    // A drawer that is not collapsible ignores expanded: false does not hide it.
    await inWindow(page, 1280, { collapsible: false }, { reducedMotion: true });
    await setProps(page, 'r', { expanded: false });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect((await bounds(drawer(page, 'r'))).width).toBe(240);
  });

  test('NVD-54: presentationChange fires once when the presentation is first decided, without a close; focus on something the new presentation does not show moves to the menu button, and where it shows nothing is left to the platform', async ({ page }) => {
    // The first decision: heard by a listener that is there before the drawer is.
    await page.setViewportSize({ width: 1280, height: 640 });
    const html = await fixturesDocument(spec, { fixtures: [{ ...RESPONSIVE, id: 'r' }], icons: true });
    await page.setContent(html.replace('<body>', `<body><script>window.log = []; for (const type of ['presentationchange', 'close']) document.addEventListener(type, (e) => window.log.push(type + ':' + (e.detail ? e.detail.presentation : '')), true);</script>`));
    await page.waitForFunction(() => !!customElements.get('tanrei-navigation-drawer'));
    await drawer(page, 'r').evaluate((el: any) => el.updateComplete);
    expect(await log(page)).toEqual(['presentationchange:standard']);
    // Focus on an item inside a group (the column does not draw it) goes to the menu button.
    await page.mouse.click(700, 5);
    await tabTo(page, cell(page, 'r', 2));
    await resize(page, 800);
    /** The name of what has focus, wherever it is in the shadow trees. */
    const focusedName = () =>
      page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return active && active !== document.body ? (active.getAttribute('aria-label') ?? active.getAttribute('label')) : null;
      });
    await expect.poll(focusedName).toBe('Menu');
    // Focus on a top-level destination, which the column still shows, stays.
    await resize(page, 1280);
    await tabTo(page, cell(page, 'r', 1));
    await resize(page, 800);
    await expect.poll(focusedName).toBe('Sent');
    // Where the new presentation shows nothing, focus is the platform's: not in the drawer.
    await resize(page, 400);
    await expect.poll(focusedName).toBeNull();
    expect((await log(page)).filter((entry) => entry.startsWith('close'))).toEqual([]);
  });

  test('NVD-55: the presentation is derived from the width alone and written into no prop; open is false again after every close and kept by every change of presentation; expanded is the user’s, written by no change of presentation and stored nowhere, and neither follows the other; a drawer created in a window 400 wide with open false shows nothing in its first frame and animates nothing', async ({ page }) => {
    // The first frame: decided before the element first renders, so nothing moves into place.
    await page.setViewportSize({ width: 400, height: 640 });
    const html = await fixturesDocument(spec, { fixtures: [{ ...RESPONSIVE, id: 'r' }], icons: true });
    await page.setContent(
      html.replace(
        '<body>',
        `<body><script>
          window.first = null;
          // Every motion in the page, in the document and in each shadow root: the drawer's run in its own, which
          // document.getAnimations() leaves out in Chromium, Firefox and WebKit alike.
          const running = ${EVERY_ANIMATION};
          customElements.whenDefined('tanrei-navigation-drawer').then(() => {
            const el = document.querySelector('tanrei-navigation-drawer');
            // As it connects — before its first render — the presentation is already the window's.
            window.first = { presentation: el.presentation, as: el.getAttribute('data-as'), rendered: !!el.shadowRoot?.querySelector('.drawer') };
            el.updateComplete.then(() => {
              const dialog = el.shadowRoot.querySelector('dialog');
              window.frame = { open: dialog?.open ?? null, inert: !!el.shadowRoot.querySelector('[inert]'), running: running(document).length, height: el.getBoundingClientRect().height };
            });
          });
        </script>`,
      ),
    );
    await page.waitForFunction(() => !!(window as any).frame);
    expect(await page.evaluate(() => (window as any).first)).toEqual({ presentation: 'modal', as: 'modal', rendered: false });
    expect(await page.evaluate(() => (window as any).frame)).toEqual({ open: false, inert: false, running: 0, height: 0 });
    // Read-only, and written into no prop the product sets.
    await wire(page);
    expect(await drawer(page, 'r').evaluate((el: any) => {
      try {
        el.presentation = 'standard';
      } catch {
        // A getter without a setter throws in strict code; either way nothing changes.
      }
      return [el.presentation, el.variant, el.getAttribute('variant'), el.open, el.expanded, el.hasAttribute('collapsible')];
    })).toEqual(['modal', 'standard', 'standard', false, true, true]);
    // open is transient: false again after a close, and kept by every change of presentation (NVD-54).
    await setProps(page, 'r', { open: true });
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await setProps(page, 'r', { open: true });
    await resize(page, 800);
    expect(await state(page)).toMatchObject({ open: true, presentation: 'column' });
    await resize(page, 1280);
    expect(await state(page)).toMatchObject({ open: true, presentation: 'standard' });
    await resize(page, 400);
    expect(await state(page)).toMatchObject({ open: true, presentation: 'modal' });
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await resize(page, 1280);
    expect(await state(page)).toMatchObject({ open: false, presentation: 'standard' });
    // expanded is the user's choice, kept for the element's lifetime and written to no storage.
    await menu(page, 'r').click();
    await resize(page, 400);
    await resize(page, 1280);
    expect(await state(page)).toMatchObject({ expanded: false, variant: 'standard' });
    // Neither follows the other: collapsed beside the content it does not open in a narrower window, and opened there it
    // leaves expanded as it was.
    await resize(page, 400);
    expect(await state(page)).toMatchObject({ open: false, expanded: false });
    await setProps(page, 'r', { open: true });
    expect(await state(page)).toMatchObject({ open: true, expanded: false });
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).open).toBe(false);
    await resize(page, 1280);
    // (A test document has no storage to look into; the element's own code names none.)
    expect(await drawer(page, 'r').evaluate((el) => /localStorage|sessionStorage|indexedDB|document\.cookie/.test(String(el.constructor)))).toBe(false);
    // A new drawer starts from its props again: nothing was remembered for it.
    await inWindow(page, 1280, {}, { reducedMotion: true });
    expect(await state(page)).toMatchObject({ expanded: true, collapsed: false });
  });

  test('NVD-55: before the width is known — the element not upgraded yet, as in markup rendered on a server — no dialog is open and nothing is inert', async ({ page }) => {
    // The fixture's markup alone, with no script: what a server sends, before the element is defined.
    const html = await fixturesDocument(spec, { fixtures: spec.fixtures.filter((f) => f.id === 'responsive-narrow'), icons: true });
    await page.setContent(html.replace(/<script type="module">[\s\S]*<\/script>/, ''));
    expect(await page.evaluate(() => !!customElements.get('tanrei-navigation-drawer'))).toBe(false);
    expect(await page.evaluate(() => ({ dialogs: document.querySelectorAll('dialog[open]').length, inert: document.querySelectorAll('[inert]').length, modal: document.querySelectorAll(':modal').length }))).toEqual({ dialogs: 0, inert: 0, modal: 0 });
    await expect(page.locator('tanrei-navigation-drawer-item').first()).toBeAttached();
  });
});

test.describe('a site’s sidebar', () => {
  const LONG = spec.fixtures.find((f) => f.id === 'site-sidebar-long')!;
  const RESTORED = spec.fixtures.find((f) => f.id === 'site-sidebar-restored')!;
  /** The long tree with other props, and each group's `open` as `open(label)` says (as the fixture has it where it says nothing). */
  const long = (props: Fixture['props'], open: (label: string) => boolean | undefined = () => undefined): Fixture => ({
    ...LONG,
    props: { ...LONG.props, ...props },
    items: LONG.items!.map((each) => (each.kind === 'group' ? { ...each, props: { ...each.props, open: open(String(each.props.label)) ?? each.props.open ?? false } } : each)),
  });
  const LINKS = [link('Inbox', '#inbox'), link('Sent', '#sent'), link('Drafts', '#drafts'), link('Trash', '#trash')];
  /**
   * What a page sees of a drawer from before its elements are upgraded: every frame in which its cells are drawn (how far
   * the items are scrolled, each group's shown height, what is animating, whether focus is still the page's), every
   * event the drawer and its groups fire, and every call to the browser's storage. (A function's own scope: a page
   * mounted twice keeps its window, and a second `const` of the same name would stop the script.)
   */
  const WATCH = `(() => {
    const seen = (window.seen = { frames: [], events: [], storage: 0 });
    for (const type of ['toggle', 'change', 'reselect', 'close']) {
      document.addEventListener(type, (event) => seen.events.push(type === 'toggle' ? 'toggle:' + event.target.label + ':' + event.detail.open : type), true);
    }
    for (const method of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) {
      const original = Storage.prototype[method].__original || Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        seen.storage++;
        return original.apply(this, args);
      };
      Storage.prototype[method].__original = original;
    }
    const frame = () => {
      const drawer = document.querySelector('tanrei-navigation-drawer');
      const items = drawer && drawer.shadowRoot && drawer.shadowRoot.querySelector('.items');
      const cell = drawer && drawer.querySelector('tanrei-navigation-drawer-item');
      if (items && cell && cell.shadowRoot && cell.getBoundingClientRect().height > 0) {
        const roots = [drawer, ...drawer.querySelectorAll('*')].map((element) => element.shadowRoot).filter(Boolean);
        seen.frames.push({
          top: items.scrollTop,
          groups: [...drawer.querySelectorAll('tanrei-navigation-drawer-group')].map((group) => Math.round(group.shadowRoot.querySelector('.items').getBoundingClientRect().height)),
          moving: roots.flatMap((root) => root.getAnimations().map((animation) => animation.transitionProperty || animation.animationName || animation.id)),
          focus: document.activeElement === document.body,
        });
      }
      if (seen.frames.length < 20) next();
    };
    // Each frame is read where it is painted: after its layout and the page's own resize observers (the drawer places
    // its items in the frame's read phase, src/primitives/read-phase.ts), from an observer made anew in each frame's
    // callback, so it is told after them. A frame callback reads what the frame was before it was laid out.
    const next = () =>
      requestAnimationFrame(() => {
        const painted = new ResizeObserver(() => {
          painted.disconnect();
          frame();
        });
        painted.observe(document.documentElement);
      });
    next();
  })();`;
  type Seen = { frames: { top: number; groups: number[]; moving: string[]; focus: boolean }[]; events: string[]; storage: number };
  /** Mounts `fixtures` in a page that has watched them since before they were upgraded, and waits for twenty drawn frames. */
  const watched = async (page: P, fixtures: Fixture[], inline = '') => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const html = await fixturesDocument(spec, { icons: true, fixtures });
    // `inline`: a script of the page's own right after the drawer's markup, as a site's would stand.
    await page.setContent(html.replace('<head>', `<head><script>${WATCH}</script>`).replace('</main>', () => `</main><script>${inline}</script>`));
    await page.waitForFunction(() => (window as any).seen.frames.length >= 20);
  };
  const seen = (page: P) => page.evaluate(() => (window as any).seen as Seen);
  /** How far the items are scrolled, their range, and where the row that shows the selection (`.cell.selected`) is in the space they scroll in. */
  const scrolled = (page: P, id: string) =>
    drawer(page, id).evaluate((el: any) => {
      const items = el.shadowRoot.querySelector('.items') as HTMLElement;
      const space = items.getBoundingClientRect();
      const shower = [...el.querySelectorAll('tanrei-navigation-drawer-item, tanrei-navigation-drawer-group')].find((each: any) => each.shadowRoot.querySelector('.cell.selected')) as any;
      const row = shower?.shadowRoot.querySelector('.container').getBoundingClientRect();
      return { offset: el.scrollOffset as number, top: items.scrollTop, range: items.scrollHeight - items.clientHeight, height: items.scrollHeight, space: items.clientHeight, row: row ? row.top - space.top : null, centre: row ? row.top + row.height / 2 - (space.top + space.height / 2) : null };
    });
  /** Where a cell's row is: from the start of the items, and from the top of the space they scroll in. */
  const rowOf = (locator: Locator) =>
    locator.evaluate((el: any) => {
      const items = el.closest('tanrei-navigation-drawer').shadowRoot.querySelector('.items') as HTMLElement;
      const row = el.shadowRoot.querySelector('.container').getBoundingClientRect();
      const inView = row.top - items.getBoundingClientRect().top;
      return { inView, fromStart: inView + items.scrollTop, height: row.height };
    });
  const longItem = (page: P, href: string) => drawer(page, 'site-sidebar-long').locator(`tanrei-navigation-drawer-item[href="${href}"]`);
  const longGroup = (page: P, label: string) => drawer(page, 'site-sidebar-long').locator(`tanrei-navigation-drawer-group[label="${label}"]`);
  /** Logs what a drawer of links fires, what the click that caused it came to, and stops the browser where a test says so. */
  const wireLinks = (page: P) =>
    page.evaluate(() => {
      const log: string[] = ((window as any).log = []);
      const drawer = document.querySelector<any>('tanrei-navigation-drawer');
      for (const type of ['change', 'reselect']) {
        drawer.addEventListener(type, (e: any) => {
          log.push(`${type}:${e.detail.value}:${e.detail.href}:${drawer.value}:${location.hash}:${e.cancelable}`);
          if ((window as any).cancel) e.preventDefault();
        });
      }
      drawer.addEventListener('close', () => log.push('close'));
      // On the window, so after the drawer has heard the click: what the drawer left of it, and — only where a test
      // asks, and only now — the browser held back from opening a tab or saving a file.
      for (const type of ['click', 'auxclick', 'contextmenu']) {
        window.addEventListener(type, (e: any) => {
          const anchor = e.composedPath().find((node: any) => node.localName === 'a');
          if (!anchor) return;
          log.push(`${type}:${anchor.id === 'plain' ? 'plain' : 'drawer'}:${e.defaultPrevented ? 'prevented' : 'left alone'}`);
          if ((window as any).hold) e.preventDefault();
        });
      }
    });

  test('NVD-57: in site-sidebar-long, a frame 800 high, the items are scrolled by 2310 in the first frame and the selected row is centred; site-sidebar-restored stays at its 2096 because the row is in view there; no frame shows the items at 0 and focus does not move', async ({ page }) => {
    for (const [f, top, row] of [
      [LONG, 2310, 382],
      [RESTORED, 2096, 596],
    ] as const) {
      await watched(page, [f]);
      const { frames, events } = await seen(page);
      expect([...new Set(frames.map((each) => each.top))], f.id).toEqual([top]);
      expect(frames.every((each) => each.focus)).toBe(true);
      expect(events).toEqual([]);
      const at = await scrolled(page, f.id);
      // 78 cells of 36 a gap of 4 apart, 3140 tall, in a frame 800 high; the selected row 2692 from the start of the items.
      expect(at).toMatchObject({ offset: top, top, height: 3140, space: 800, range: 2340, row });
      expect(at.row! + top).toBe(2692);
    }
    expect((await scrolled(page, RESTORED.id)).centre).not.toBe(0);
    await watched(page, [LONG]);
    expect((await scrolled(page, LONG.id)).centre).toBe(0);
  });

  test('NVD-57, NVD-61, NVD-62: a drawer first drawn where it is not laid out — in a dialog shown only frames after the drawer’s first frame — appears at its scrollOffset with the selection in view once the dialog is shown, in the first frame drawn: site-sidebar-long at 2310 with its selected row centred, site-sidebar-restored at its 2096', async ({ page }) => {
    await mount(page, [LONG, RESTORED]);
    const drawn = await page.evaluate(async () => {
      // The same drawers, drawn in a closed dialog: their items have no layout in their first frame.
      const stages = [...document.querySelectorAll<HTMLElement>('.stage[data-fixture]')];
      const markup = stages.map((stage) => stage.outerHTML).join('');
      for (const stage of stages) stage.remove();
      const dialog = document.createElement('dialog');
      dialog.style.cssText = 'max-block-size: none; padding: 0; border: 0;';
      // What the dialog gives focus to as it opens: focus in a drawer would scroll its cell into view (NVD-61).
      dialog.innerHTML = `<button autofocus></button>${markup}`;
      document.body.append(dialog);
      const drawers = [...dialog.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('tanrei-navigation-drawer')];
      await Promise.all(drawers.map((drawer) => drawer.updateComplete));
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      // The drawers' first frame comes and goes while the dialog is closed.
      for (let i = 0; i < 3; i++) await frame();
      const read = () =>
        drawers.map((drawer) => {
          const items = drawer.shadowRoot!.querySelector<HTMLElement>('.items')!;
          const shower = [...drawer.querySelectorAll('tanrei-navigation-drawer-item, tanrei-navigation-drawer-group')].find((each) => each.shadowRoot!.querySelector('.cell.selected'))!;
          const [row, space] = [shower.shadowRoot!.querySelector('.container')!.getBoundingClientRect(), items.getBoundingClientRect()];
          return { top: items.scrollTop, row: Math.round(row.top - space.top) };
        });
      // Opened in a frame callback: what the frame paints is read in a callback of the frame after.
      return new Promise<{ top: number; row: number }[]>((resolve) =>
        requestAnimationFrame(() => {
          dialog.showModal();
          requestAnimationFrame(() => resolve(read()));
        }),
      );
    });
    // As in a page of their own (the test above): 2692 from the start of the items, centred at 2310; in view at 2096.
    expect(drawn).toEqual([
      { top: 2310, row: 382 },
      { top: 2096, row: 596 },
    ]);
  });

  test('NVD-57: when value changes the selection is brought into view at once — centred if it was not wholly in view, as far as the range allows, and not moved at all if it was — without motion and without moving focus; a closed group’s row that shows it is the row brought into view', async ({ page }) => {
    await mount(page, [LONG]);
    const set = (value: string) => drawer(page, LONG.id).evaluate(async (el: any, v) => {
      el.value = v;
      await el.updateComplete;
      // The cells are told, drawn, and the row is brought into view, all before the next frame.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return { top: el.scrollOffset, body: document.activeElement === document.body };
    }, value);
    // The first page of the site: far out of view, so centred — which the start of the range cuts short.
    expect(await set('/getting-started/')).toEqual({ top: 0, body: true });
    // In view: nothing moves, wherever in view it is.
    await drawer(page, LONG.id).evaluate((el: any) => (el.scrollOffset = 100));
    expect(await set('/getting-started/react/')).toEqual({ top: 100, body: true });
    expect(await set('/foundations/principles/')).toEqual({ top: 100, body: true });
    // Half out of view counts as out of view.
    const half = await rowOf(longItem(page, '/getting-started/web/'));
    await drawer(page, LONG.id).evaluate((el: any, to) => (el.scrollOffset = to), half.fromStart + 18);
    expect((await set('/getting-started/web/')).top).toBe(0);
    // Out of view below: centred exactly.
    const far = await rowOf(longItem(page, '/components/button/'));
    expect(await set('/components/button/')).toEqual({ top: far.fromStart + 18 - 400, body: true });
    expect((await scrolled(page, LONG.id)).centre).toBe(0);
    // The last page: centred as far as the end of the range allows.
    expect((await set('/roadmap/')).top).toBe(2340);
    // NVD-47's row: Components closed, its row shows the selection and is what is brought into view.
    await mount(page, [long({}, (label) => (label === 'Components' ? false : undefined))]);
    const closed = await scrolled(page, LONG.id);
    await expect(longGroup(page, 'Components').locator('.cell').first()).toHaveClass(/\bselected\b/);
    expect(closed.row).not.toBeNull();
    expect(closed.row! >= 0 && closed.row! + 36 <= closed.space).toBe(true);
    // Centred, as far as the range allows: with Components closed the items end before the row reaches the middle.
    expect(closed.centre === 0 || closed.top === closed.range, JSON.stringify(closed)).toBe(true);
    // A standard drawer that was closed takes its place only now: the offset it was given, then its selection.
    await mount(page, [long({ open: false, scrollOffset: 2096 }), { ...long({ open: false }), id: RESTORED.id }], { reducedMotion: true });
    for (const id of [LONG.id, RESTORED.id]) await setProps(page, id, { open: true });
    expect(await scrolled(page, LONG.id)).toMatchObject({ top: 2096, row: 596 });
    expect(await scrolled(page, RESTORED.id)).toMatchObject({ top: 2310, centre: 0 });
  });

  test('NVD-58: in site-sidebar every group’s open is false and revealSelected draws Components open in the first frame, without the disclosure motion, with one toggle and no change, reselect or close; closed again by its row it shows the selection and stays closed until value changes; without revealSelected group-closed-selected is as before', async ({ page }) => {
    const SITE = spec.fixtures.find((f) => f.id === 'site-sidebar')!;
    expect(SITE.items!.filter((each) => each.kind === 'group').every((each) => !each.props.open)).toBe(true);
    await watched(page, [SITE]);
    const { frames, events } = await seen(page);
    // Getting started, Foundations, Components, Project: only the third is shown, at its full height, in every frame.
    const heights = frames.map((each) => each.groups.join(','));
    expect(new Set(heights).size).toBe(1);
    expect(frames[0].groups[0]).toBe(0);
    expect(frames[0].groups[1]).toBe(0);
    expect(frames[0].groups[2]).toBe(4 * 40);
    expect(frames[0].groups[3]).toBe(0);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    expect(events).toEqual(['toggle:Components:true']);
    const opens = () => drawer(page, 'site-sidebar').evaluate((el: any) => el.groups.map((g: any) => g.open));
    expect(await opens()).toEqual([false, false, true, false]);
    await expect(cell(page, 'site-sidebar', 8)).toHaveAttribute('aria-current', 'page');
    await expect(groupRow(page, 'site-sidebar', 2)).not.toHaveClass(/\bselected\b/);
    // The user closes it: its row shows the selection (NVD-47), and nothing opens it again while value is the same.
    await groupRow(page, 'site-sidebar', 2).click();
    await expect(groupRow(page, 'site-sidebar', 2)).toHaveClass(/\bselected\b/);
    await groupRow(page, 'site-sidebar', 0).click();
    await setProps(page, 'site-sidebar', { label: 'Docs' });
    expect(await opens()).toEqual([true, false, false, false]);
    // value changes: the group that holds the new page opens, with the motion this time; the others are left alone.
    await page.evaluate(() => ((window as any).seen.events.length = 0));
    const moving = await drawer(page, 'site-sidebar').evaluate(async (el: any) => {
      el.value = '/foundations/color/';
      await el.updateComplete;
      await el.groups[1].updateComplete;
      // Read in the page, as soon as the group is drawn open: a loaded browser may take longer than the motion to answer the test.
      return el.groups[1].shadowRoot.querySelector('.items').getAnimations().length as number;
    });
    expect(moving).toBeGreaterThan(0);
    expect(await opens()).toEqual([true, true, false, false]);
    await setProps(page, 'site-sidebar', { value: '/components/navigation-drawer/' });
    expect(await opens()).toEqual([true, true, true, false]);
    expect((await seen(page)).events).toEqual(['toggle:Foundations:true', 'toggle:Components:true']);
    // Turned on later, it shows the selection it has; collapsed, the groups are opened all the same.
    await mount(page, [{ ...SITE, id: 'late', props: { ...SITE.props, revealSelected: false } }, rail('c', [grp('Projects', [d('tanrei', 'Tanrei')], { icon: 'folder' })], { value: 'tanrei', revealSelected: true })], { reducedMotion: true });
    expect(await drawer(page, 'late').evaluate((el: any) => el.groups.map((g: any) => g.open))).toEqual([false, false, false, false]);
    await expect(groupRow(page, 'late', 2)).toHaveClass(/\bselected\b/);
    await setProps(page, 'late', { revealSelected: true });
    expect(await drawer(page, 'late').evaluate((el: any) => el.groups.map((g: any) => g.open))).toEqual([false, false, true, false]);
    expect(await drawer(page, 'c').evaluate((el: any) => [el.collapsed, el.groups[0].open])).toEqual([true, true]);
    // revealSelected false: a closed group stays closed and shows the selection.
    await mount(page, only('group-closed-selected'), { reducedMotion: true });
    expect(await drawer(page, 'group-closed-selected').evaluate((el: any) => el.groups.map((g: any) => g.open))).toEqual([false]);
    await expect(groupRow(page, 'group-closed-selected', 0)).toHaveClass(/\bselected\b/);
  });

  test('NVD-59: a destination with an href is an anchor with that address, drawn exactly as a button destination and with its hit area; a control-, command-, shift- and middle click and the context menu are the browser’s — the drawer prevents none and does what a plain anchor does; Space does not activate it; its href stands as its value; disabled, it is a link without an address', async ({ page, context, browserName }) => {
    await mount(page, [fixture('k', [d('inbox', 'Inbox', 'inbox'), d('sent', 'Sent', 'send'), link('Drafts', '#drafts', { icon: 'draft' }), link('Trash', '#trash', { icon: 'delete' }), link('Spam', '#spam', { icon: 'report', disabled: true })], { value: 'inbox' })], { reducedMotion: true });
    const middle = await middlePressAimed(page);
    await page.mouse.move(700, 5);
    await expect(cell(page, 'k', 2)).toHaveJSProperty('localName', 'a');
    await expect(cell(page, 'k', 2)).toHaveAttribute('href', '#drafts');
    await expect(cell(page, 'k', 1)).toHaveJSProperty('localName', 'button');
    // The same tokens in every condition: a link beside a button, unselected and selected.
    expect(await drawn(item(page, 'k', 2))).toEqual(await drawn(item(page, 'k', 1)));
    expect(await drawn(item(page, 'k', 2))).toEqual(await expected(page, 'unselected'));
    const size = async (n: number) => {
      const b = await bounds(cell(page, 'k', n));
      return [b.width, b.height];
    };
    expect(await size(2)).toEqual(await size(1));
    // NVD-6: the hit area is the link's.
    expect(await cell(page, 'k', 2).evaluate((el) => [getComputedStyle(el, '::before').position, el.matches('a[href]')])).toEqual(['absolute', true]);
    // No look of its own for a visited link.
    expect(await item(page, 'k', 2).evaluate((el) => [...el.shadowRoot!.adoptedStyleSheets].some((sheet) => [...sheet.cssRules].some((rule) => rule.cssText.includes(':visited'))))).toBe(false);
    // Its href stands as its value: the page names itself by its address and the link is the selected one.
    expect(await item(page, 'k', 2).evaluate((el: any) => [el.value, el.hasAttribute('value')])).toEqual(['#drafts', false]);
    await setProps(page, 'k', { value: '#drafts' });
    await expect(cell(page, 'k', 2)).toHaveAttribute('aria-current', 'page');
    expect(await drawn(item(page, 'k', 2))).toEqual(await expected(page, 'selected'));
    await setProps(page, 'k', { value: 'inbox' });
    // Disabled: the link role, the disabled state and no address; nothing opens and nothing is fired.
    await expect(cell(page, 'k', 4)).toHaveJSProperty('localName', 'a');
    expect(await cell(page, 'k', 4).evaluate((el) => [el.getAttribute('href'), el.getAttribute('role'), el.getAttribute('aria-disabled')])).toEqual([null, 'link', 'true']);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<a id="plain" href="#plain" style="position:fixed;inset-inline-end:8px;inset-block-start:8px">Plain</a>'));
    await wireLinks(page);
    await cell(page, 'k', 4).click({ force: true });
    await item(page, 'k', 4).evaluate((el: HTMLElement) => el.click());
    expect((await log(page)).filter((each) => !each.startsWith('click:'))).toEqual([]);
    expect(await page.evaluate(() => location.hash)).toBe('');
    await page.evaluate(() => ((window as any).log.length = 0));
    // Space scrolls, as on any link, and shows no pressed state.
    await tabTo(page, cell(page, 'k', 2));
    await page.keyboard.down('Space');
    await expect(box(page, 'k', 2)).not.toHaveAttribute('data-pressed');
    await page.keyboard.up('Space');
    expect(await log(page)).toEqual([]);
    // What the browser does with an anchor, it does with this one: the same events reach the page, none of them
    // prevented, as many tabs or windows open as a plain anchor opens, and the drawer fires nothing.
    // How many tabs or windows a press opened: counted until the number has stood still for a while (a loaded browser
    // opens them late), or until it is the number `wanted`.
    const opened = async (press: () => Promise<void>, wanted?: number) => {
      const before = context.pages().length;
      await press();
      let pages = -1;
      for (let turn = 0, still = 0; turn < 60 && still < 8; turn++) {
        await page.waitForTimeout(100);
        const now = context.pages().length - before;
        still = now === pages && (wanted === undefined || now === wanted) ? still + 1 : 0;
        pages = now;
      }
      for (const other of context.pages()) if (other !== page) await other.close();
      const said = await log(page);
      // Whether this page itself went to the link, and back to where it was for the next press.
      const navigated = await page.evaluate(() => {
        (window as any).log.length = 0;
        const went = location.hash !== '';
        if (went) location.hash = '';
        return went;
      });
      return { pages, said, navigated };
    };
    const plain = page.locator('#plain');
    const presses: NonNullable<Parameters<Locator['click']>[0]>[] = [{ modifiers: ['ControlOrMeta'] }, { modifiers: ['Shift'] }, ...(middle ? [{ button: 'middle' as const }] : []), { button: 'right' }];
    for (const press of presses) {
      const there = await opened(() => plain.click(press));
      const here = await opened(() => cell(page, 'k', 3).click(press), there.pages);
      const what = `${browserName} ${JSON.stringify(press)}`;
      expect(here.said.every((each) => /^(click|auxclick|contextmenu):drawer:left alone$/.test(each)), `${what}: ${here.said}`).toBe(true);
      expect(here.said.map((each) => each.replace(':drawer:', ':')), what).toEqual(there.said.map((each) => each.replace(':plain:', ':')));
      // The count of tabs is compared where the browser reports a new tab before the press returns. Firefox and WebKit
      // report theirs late under load — a tab of the press before turns up in the next count — so there the events
      // that reached the page, none of them prevented, are the evidence.
      if (browserName === 'chromium') expect(here.pages, what).toBe(there.pages);
      expect(here.navigated, what).toBe(there.navigated);
    }
    expect(await drawer(page, 'k').evaluate((el: any) => el.value)).toBe('inbox');
  });

  test('NVD-60: a plain click on a link that is not selected emits one cancelable change with its value and href before the link is followed, leaves value to the page and navigates; cancelled, it does not navigate; a modified click, a link to a new context and a download emit nothing and change nothing; click() and Enter count, Enter with a modifier does not', async ({ page, context }) => {
    await mount(page, [fixture('k', [...LINKS, link('Help', '#help', { target: 'new', targetLabel: 'opens in a new tab' }), link('Export', '#export', { download: 'mail.txt' }), d('local', 'Local', '', { href: '#local' })], { value: '#inbox' })], { reducedMotion: true });
    const middle = await middlePressAimed(page);
    await wireLinks(page);
    const said = async () => {
      const all = await log(page);
      await page.evaluate(() => ((window as any).log.length = 0));
      return all;
    };
    const state = () => drawer(page, 'k').evaluate((el: any) => [el.value, location.hash, el.items.findIndex((each: any) => each.selected)]);
    // The event carries the value and the href, is cancelable, and comes while the page is still where it was; the
    // click is left alone, so the browser follows the link at once — nothing waits for the press to have been shown.
    await cell(page, 'k', 1).click();
    expect(await said()).toEqual(['change:#sent:#sent:#inbox::true', 'click:drawer:left alone']);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#sent');
    expect(await state()).toEqual(['#inbox', '#sent', 0]);
    // A value of its own is what is carried, beside the address.
    await cell(page, 'k', 6).click();
    expect(await said()).toEqual(['change:local:#local:#inbox:#sent:true', 'click:drawer:left alone']);
    // The product that routes by itself cancels it: the link is not followed.
    await page.evaluate(() => ((window as any).cancel = true));
    await cell(page, 'k', 2).click();
    expect(await said()).toEqual(['change:#drafts:#drafts:#inbox:#local:true', 'click:drawer:prevented']);
    await page.waitForTimeout(100);
    expect(await state()).toEqual(['#inbox', '#local', 0]);
    await page.evaluate(() => ((window as any).cancel = false));
    // The selected link again: reselect, as change.
    await cell(page, 'k', 0).click();
    expect(await said()).toEqual(['reselect:#inbox:#inbox:#inbox:#local:true', 'click:drawer:left alone']);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#inbox');
    // click() — the default action of assistive technology — and Enter count.
    await item(page, 'k', 3).evaluate((el: HTMLElement) => el.click());
    expect(await said()).toEqual(['change:#trash:#trash:#inbox:#inbox:true', 'click:drawer:left alone']);
    await tabTo(page, cell(page, 'k', 1));
    await page.keyboard.press('Enter');
    expect(await said()).toEqual(['change:#sent:#sent:#inbox:#trash:true', 'click:drawer:left alone']);
    // Opened somewhere else: nothing is fired, value and the drawn selection stay. (The browser is held back only
    // after the drawer has heard the click, so that the test opens no window and saves no file.)
    await page.evaluate(() => ((window as any).hold = true));
    for (const press of [() => cell(page, 'k', 2).click({ modifiers: ['ControlOrMeta'] }), () => cell(page, 'k', 2).click({ modifiers: ['Shift'] }), () => cell(page, 'k', 2).click({ modifiers: ['Alt'] }), ...(middle ? [() => cell(page, 'k', 2).click({ button: 'middle' })] : []), () => cell(page, 'k', 4).click(), () => cell(page, 'k', 5).click()]) {
      await press();
      expect((await said()).filter((each) => !/^(click|auxclick):drawer:left alone$/.test(each))).toEqual([]);
    }
    await tabTo(page, cell(page, 'k', 2));
    await page.keyboard.press('ControlOrMeta+Enter');
    await page.keyboard.press('Shift+Enter');
    expect((await said()).filter((each) => !/^click:drawer:left alone$/.test(each))).toEqual([]);
    expect(await state()).toEqual(['#inbox', '#sent', 0]);
    expect(context.pages().length).toBe(1);
    // A click the product already cancelled is not an activation either.
    await item(page, 'k', 2).evaluate((el) => el.addEventListener('click', (e) => e.preventDefault(), { capture: true }));
    await cell(page, 'k', 2).click();
    expect(await said()).toEqual(['click:drawer:prevented']);
  });

  test('NVD-61: scrollOffset reads the present distance and writes it at once, held inside the range (5000 gives 2340 in site-sidebar-long); the attribute is read for the first frame only; a wheel turned past the end of the items leaves the page where it was; closing and opening Foundations with its row 200 from the top leaves the row at 200; keyboard focus on a cell that is not wholly in view scrolls it by the least distance', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(page, [LONG], { reducedMotion: true });
    const long = drawer(page, LONG.id);
    const offset = (to?: number) => long.evaluate((el: any, to) => (to === undefined ? el.scrollOffset : ((el.scrollOffset = to), el.scrollOffset)), to);
    expect(await offset()).toBe(2310);
    expect(await offset(5000)).toBe(2340);
    expect(await offset(-40)).toBe(0);
    expect(await offset(1234)).toBe(1234);
    expect((await scrolled(page, LONG.id)).top).toBe(1234);
    expect(await long.evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('.items')!).scrollBehavior)).toBe('auto');
    // The header stays (NVD-12): there is none here, and the scroller is the list alone.
    // After the first frame the attribute is not read again: a page that renders the same markup twice does not pull the drawer back.
    await long.evaluate((el) => el.setAttribute('scroll-offset', '10'));
    expect(await offset()).toBe(1234);
    // The user's own scrolling is read back, and fires nothing the drawer defines.
    await wire(page);
    await page.mouse.move(100, 300);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => offset()).toBe(1534);
    expect(await log(page)).toEqual([]);
    // Past the end of the items the page behind stays where it is, however the wheel is turned there: on past the end
    // in the gesture that reached it, and again once the browser has let that gesture go. (Gecko keeps a run of wheel
    // events with the box that took the first only 1.5 s after the last one that scrolled something,
    // `mousewheel.transaction.timeout`, and gives the next run to the first box that can scroll, overscroll-behavior or
    // not: a person still turning the wheel 1.5 s after the end, or turning it again, scrolled the page 400 px a turn.)
    // The same wheel beside the drawer does scroll the page.
    await page.evaluate(() => (document.body.style.minBlockSize = '3000px'));
    expect(await long.evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('.items')!).overscrollBehaviorY)).toBe('contain');
    await offset(2340 - 200);
    for (let turn = 0; turn < 4; turn++) await page.mouse.wheel(0, 400);
    await atRest(page);
    await expect.poll(() => offset()).toBe(2340);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // Longer than Gecko keeps the gesture, on the browser's own clock, which no page clock holds: the next turn is a new one.
    await page.waitForTimeout(1600);
    for (let turn = 0; turn < 4; turn++) await page.mouse.wheel(0, 400);
    await atRest(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await offset()).toBe(2340);
    // What the drawer cancels is only a wheel its items cannot take and nothing else would: one toward the end they are
    // at. Not one back up, not one with Ctrl (the page's zoom, and how a trackpad's pinch arrives), not one sideways,
    // and not one that a scroller inside the items can still take.
    // What crosses to the page: a wheel event's init without the objects it may name (a view, a related target).
    const cancelled = (init: Omit<WheelEventInit, 'view' | 'relatedTarget'>, from = 'tanrei-navigation-drawer-item') =>
      long.evaluate((el, [init, from]) => {
        const event = new WheelEvent('wheel', { bubbles: true, composed: true, cancelable: true, ...(init as WheelEventInit) });
        el.querySelector(from as string)!.dispatchEvent(event);
        return event.defaultPrevented;
      }, [init, from] as const);
    expect([await cancelled({ deltaY: 100 }), await cancelled({ deltaY: -100 }), await cancelled({ deltaY: 100, ctrlKey: true }), await cancelled({ deltaX: 100 })]).toEqual([true, false, false, false]);
    await long.evaluate((el) => el.insertAdjacentHTML('beforeend', '<div class="inner" style="overflow-y: auto; block-size: 40px"><div style="block-size: 200px"></div></div>'));
    expect(await cancelled({ deltaY: 100 }, '.inner > div')).toBe(false);
    await long.evaluate((el) => el.querySelector('.inner')!.remove());
    await offset(0);
    expect([await cancelled({ deltaY: -100 }), await cancelled({ deltaY: 100 })]).toEqual([true, false]);
    await offset(2340);
    await page.mouse.move(900, 300);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // The page is put back once the wheel's scroll has ended: an engine may take a turn over many frames (WebKit on
    // Linux: ten or so), and what is left of it would move the page again under what is read next.
    await atRest(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    // A group that closes or opens keeps its own row where it is; only what follows moves.
    const foundations = longGroup(page, 'Foundations');
    const row = foundations.locator('.cell').first();
    await offset((await rowOf(foundations)).fromStart - 200);
    expect((await rowOf(foundations)).inView).toBe(200);
    const below = longGroup(page, 'Token reference');
    const before = (await rowOf(below)).inView;
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    expect((await rowOf(foundations)).inView).toBe(200);
    expect((await rowOf(below)).inView).toBe(before - 14 * 40);
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    expect((await rowOf(foundations)).inView).toBe(200);
    expect((await rowOf(below)).inView).toBe(before);
    // Keyboard focus: a cell half below the fold comes up by exactly what shows it whole, and one half above it comes
    // down by the same; one wholly in view moves nothing.
    const cells = long.locator('tanrei-navigation-drawer-item');
    await tabTo(page, cells.nth(40).locator('.cell'));
    const next = await rowOf(cells.nth(41));
    await offset(next.fromStart - 800 + 20);
    await tab(page);
    await expect(cells.nth(41)).toBeFocused();
    expect(await offset()).toBe(next.fromStart + 36 - 800);
    await tab(page);
    await expect(cells.nth(42)).toBeFocused();
    expect(await offset()).toBe(next.fromStart + 36 - 800 + 40);
    const previous = await rowOf(cells.nth(41));
    await offset(previous.fromStart + 20);
    await tab(page, { back: true });
    await expect(cells.nth(41)).toBeFocused();
    expect(await offset()).toBe(previous.fromStart);
    await offset(previous.fromStart - 300);
    await tab(page);
    await expect(cells.nth(42)).toBeFocused();
    expect(await offset()).toBe(previous.fromStart - 300);
  });

  test('NVD-58, NVD-62: a state the product gives back loses to revealSelected in the first frame — a group given open false by a script before its element is upgraded, or closed again by the product before that frame, is drawn open where it holds the selected destination, without motion and with one toggle; once the frame is drawn, a group the product closes stays closed until value changes', async ({ page }) => {
    const SITE = spec.fixtures.find((f) => f.id === 'site-sidebar')!;
    const opens = () => drawer(page, 'site-sidebar').evaluate((el: any) => el.groups.map((g: any) => g.open));
    // What a site gives back from its own storage, as the README's script does — `open = false` on every group, as a property, by an inline script after
    // the drawer's markup and before the elements are upgraded. The group that holds the page opens all the same.
    await watched(page, [SITE], `document.querySelectorAll('tanrei-navigation-drawer-group').forEach((group) => { if (customElements.get('tanrei-navigation-drawer-group')) throw new Error('upgraded already'); group.open = false; });`);
    let { frames, events } = await seen(page);
    expect(new Set(frames.map((each) => each.groups.join(','))).size, 'the same in every frame').toBe(1);
    expect(frames[0].groups).toEqual([0, 0, 4 * 40, 0]);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    expect(events).toEqual(['toggle:Components:true']);
    expect(await opens()).toEqual([false, false, true, false]);
    await expect(drawer(page, 'site-sidebar').locator('tanrei-navigation-drawer-group').nth(2)).toHaveAttribute('open', '');
    await expect(cell(page, 'site-sidebar', 8)).toHaveAttribute('aria-current', 'page');
    // The others are as they were given back: one given open is open, with no event of its own.
    await watched(page, [SITE], `document.querySelectorAll('tanrei-navigation-drawer-group').forEach((group, index) => (group.open = index === 0));`);
    ({ frames, events } = await seen(page));
    expect(frames[0].groups.map((height) => height > 0)).toEqual([true, false, true, false]);
    expect(new Set(frames.map((each) => each.groups.join(','))).size).toBe(1);
    expect(events).toEqual(['toggle:Components:true']);
    expect(await opens()).toEqual([true, false, true, false]);
    // Closed again by the product once the drawer has opened it and before the first frame is drawn (the page's script
    // answers the toggle): still the first frame's, so it is drawn open — and the one toggle has been fired.
    // (Only before a frame is drawn: where the module ran before this script the toggle was fired already, and the
    // script that gave the state back late, above, was that case.)
    await watched(page, [SITE], `document.addEventListener('toggle', (event) => { if (!window.seen.frames.length) queueMicrotask(() => (event.target.open = false)); });`);
    ({ frames, events } = await seen(page));
    expect(frames[0].groups).toEqual([0, 0, 4 * 40, 0]);
    expect(new Set(frames.map((each) => each.groups.join(','))).size).toBe(1);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    expect(events).toEqual(['toggle:Components:true']);
    expect(await opens()).toEqual([false, false, true, false]);
    // Once the first frame is drawn the group is as its open says: closed by the product it stays closed, its row
    // showing the selection (NVD-47), until value changes.
    await drawer(page, 'site-sidebar').evaluate(async (el: any) => {
      el.groups[2].open = false;
      await el.groups[2].updateComplete;
      await el.updateComplete;
    });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await opens()).toEqual([false, false, false, false]);
    await expect(groupRow(page, 'site-sidebar', 2)).toHaveClass(/\bselected\b/);
    expect((await seen(page)).events).toEqual(['toggle:Components:true']);
    const other = await drawer(page, 'site-sidebar').evaluate((el: any) => el.groups[2].querySelector('tanrei-navigation-drawer-item:not([selected])')?.value ?? el.items.filter((each: any) => each.closest('tanrei-navigation-drawer-group') === el.groups[2]).find((each: any) => each.value !== el.value).value);
    await setProps(page, 'site-sidebar', { value: other });
    await expect.poll(opens).toEqual([false, false, true, false]);
  });

  test('NVD-62, NVD-35: a drawer first drawn collapsed draws every cell collapsed in its first frame and animates nothing — the first destination included, whichever is selected: the change of form’s motion is for a change of form', async ({ page }) => {
    for (const value of ['inbox', 'drafts']) {
      await watched(page, [rail('c', MAIL, { value })]);
      const { frames, events } = await seen(page);
      expect(frames.flatMap((each) => each.moving), value).toEqual([]);
      expect(events, value).toEqual([]);
      const column = await px(page, T('collapsed-item-container-width-medium'));
      for (const n of [0, 1, 2, 3]) expect((await bounds(box(page, 'c', n))).width, `${value} ${n}`).toBe(column);
    }
  });

  test('NVD-62: a drawer rendered with two groups’ open, a scrollOffset and a value shows all four in its first frame and animates nothing; the first frame’s order is the groups as given, what revealSelected opens, the offset, then the selection; nothing is read from or written to the browser’s storage', async ({ page }) => {
    // Two groups open as the product kept them, the place it kept, and the page: all in view, so nothing else moves.
    await watched(page, [long({ scrollOffset: 100, value: '/getting-started/react/' }, (label) => label === 'Getting started' || label === 'Components')]);
    let { frames, events } = await seen(page);
    expect([...new Set(frames.map((each) => each.top))]).toEqual([100]);
    expect(new Set(frames.map((each) => each.groups.join(','))).size).toBe(1);
    expect(frames[0].groups.map((height) => height > 0)).toEqual([true, false, false, true, false]);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    expect(events).toEqual([]);
    expect(await drawer(page, LONG.id).evaluate((el: any) => el.items.find((each: any) => each.selected)?.label)).toBe('React');
    // The order: every group closed as the product gave it; revealSelected opens Components; the items go to the
    // offset given; and only then is the selection looked for — out of view at 40, so it is centred. Had the selection
    // been brought into view before the group was open, or the offset written last, the drawer would stand at 40.
    await watched(page, [long({ scrollOffset: 40, revealSelected: true }, () => false)]);
    ({ frames, events } = await seen(page));
    expect(events).toEqual(['toggle:Components:true']);
    expect(new Set(frames.map((each) => each.top)).size).toBe(1);
    expect(frames[0].top).toBeGreaterThan(40);
    expect(frames[0].groups.map((height) => height > 0)).toEqual([false, false, false, true, false]);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    const at = await scrolled(page, LONG.id);
    expect(at.top === at.range || at.centre === 0).toBe(true);
    // An offset alone, with no destination selected, is where the drawer stands.
    await watched(page, [long({ scrollOffset: 700, value: '' })]);
    expect([...new Set((await seen(page)).frames.map((each) => each.top))]).toEqual([700]);
    // What a site gives back from its own storage, by an inline script after the drawer's markup — properties set on
    // elements that are upgraded only afterwards: the first frame is that state.
    await watched(
      page,
      [long({ value: '/tokens/color/' })],
      `{
        const drawer = document.querySelector('tanrei-navigation-drawer');
        drawer.querySelectorAll('tanrei-navigation-drawer-group').forEach((group, index) => (group.open = index !== 1));
        drawer.scrollOffset = 250;
      }`,
    );
    ({ frames, events } = await seen(page));
    expect([...new Set(frames.map((each) => each.top))]).toEqual([250]);
    expect(frames[0].groups.map((height) => height > 0)).toEqual([true, false, true, true, true]);
    expect(frames.flatMap((each) => each.moving)).toEqual([]);
    expect(events).toEqual([]);
    // Nothing is kept: the user scrolls, opens and closes, follows a link and the value changes — the storage is never
    // touched, and a new drawer of the same markup starts from its markup.
    await longGroup(page, 'Foundations').locator('.cell').first().click();
    await page.mouse.move(100, 300);
    await page.mouse.wheel(0, 200);
    await setProps(page, LONG.id, { value: '/status/' });
    await drawer(page, LONG.id).evaluate((el: any) => (el.scrollOffset = 300));
    expect((await seen(page)).storage).toBe(0);
    expect(await page.evaluate(() => Object.keys((window as any).seen).includes('storage'))).toBe(true);
    await watched(page, [long({ scrollOffset: 700, value: '' })]);
    expect(await drawer(page, LONG.id).evaluate((el: any) => [el.scrollOffset, el.groups.map((g: any) => g.open)])).toEqual([700, [true, true, true, true, true]]);
  });

  test('NVD-63: in site-sidebar Source code opens a new tab without a handle to this page, ends in open_in_new at trailing-icon.size in its condition’s trailing icon color, mirrored in right-to-left and hidden from assistive technology, and is described as "opens in a new tab"; no other row has a mark; trailing text or slot content stands in its place and the description is still said; an empty targetLabel is reported', async ({ page }) => {
    const said = warnings(page);
    await mount(page, only('site-sidebar'), { reducedMotion: true });
    await page.mouse.move(700, 5);
    const site = drawer(page, 'site-sidebar');
    const source = site.locator('tanrei-navigation-drawer-item[label="Source code"]');
    const anchor = source.locator('.cell');
    expect(await anchor.evaluate((el) => [el.localName, el.getAttribute('href'), el.getAttribute('target'), el.getAttribute('rel'), el.getAttribute('aria-description')])).toEqual(['a', 'https://example.com/tanrei', '_blank', 'noopener', 'opens in a new tab']);
    const mark = source.locator('.link-mark');
    await expect(mark).toHaveText('open_in_new');
    await expect(site.locator('.link-mark')).toHaveCount(1);
    const size = await px(page, T('item-trailing-icon-size-medium'));
    expect(await bounds(mark)).toMatchObject({ width: size, height: size });
    expect(await css(mark, 'color')).toBe(await resolveColor(page, T('unselected-item-trailing-icon-color')));
    expect(await css(mark, 'font-size')).toBe(`${size}px`);
    // Where trailing content is: item.padding-inline from the row's end.
    const row = await bounds(source.locator('.row > .container'));
    const at = await bounds(mark);
    expect(row.x + row.width - (at.x + at.width)).toBeCloseTo(await px(page, T('item-padding-inline-medium')), 1);
    // Decorative, and not interactive: inside the row's inert, hidden trailing box.
    expect(await mark.evaluate((el) => [el.closest('[aria-hidden="true"]') !== null, el.closest('[inert]') !== null])).toEqual([true, true]);
    // The icon set marks the name, so the helper mirrors it in a right-to-left layout.
    expect(await mark.evaluate((el) => [el.hasAttribute('data-tanrei-mirrored'), getComputedStyle(el).transform])).toEqual([true, 'none']);
    // No mark on a link that stays, on Tabs (which has trailing text) or on a group's row; the rest say nothing of a target.
    await expect(site.locator('tanrei-navigation-drawer-item[label="Tabs"] .trailing-text')).toHaveText('New');
    await expect(site.locator('tanrei-navigation-drawer-item[label="Button"] .cell')).not.toHaveAttribute('aria-description');
    await expect(site.locator('tanrei-navigation-drawer-item[label="Button"] .cell')).not.toHaveAttribute('target');
    // Selected, the mark takes the selected condition's color.
    await setProps(page, 'site-sidebar', { value: 'https://example.com/tanrei' });
    await expect.poll(() => css(mark, 'color')).toBe(await resolveColor(page, T('selected-item-trailing-icon-color')));
    await mount(page, only('site-sidebar'), { reducedMotion: true, dir: 'rtl' });
    expect(await mark.evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');
    // The product's own trailing content stands; the words are said all the same, after the badge and the trailing content.
    const NEW = { target: 'new', targetLabel: 'opens in a new tab' };
    await mount(page, [
      fixture('t', [
        link('Text', '#a', { ...NEW, trailingText: '24' }),
        { ...link('Slot', '#b', NEW), content: 'launch' },
        link('Badge', '#c', { ...NEW, icon: 'inbox', badge: true, badgeCount: 3, badgeLabel: '3 unread', trailingText: 'New' }),
        link('Same', '#d', { target: 'same', targetLabel: 'opens in a new tab' }),
        link('Html', '#e', { target: '_blank', targetLabel: 'opens in a new tab' }),
        link('Silent', '#f', { target: 'new' }),
        d('button', 'Button', '', NEW),
      ]),
      rail('c', [link('Out', '#g', { ...NEW, icon: 'launch' })], { value: '' }),
    ], { reducedMotion: true });
    const described = (id: string, n: number) => cell(page, id, n).evaluate((el) => [el.getAttribute('aria-description'), el.getAttribute('target'), el.parentNode!.querySelectorAll('.link-mark').length]);
    expect(await described('t', 0)).toEqual(['24, opens in a new tab', '_blank', 0]);
    expect(await described('t', 1)).toEqual(['opens in a new tab', '_blank', 0]);
    expect(await described('t', 2)).toEqual(['3 unread, New, opens in a new tab', '_blank', 0]);
    // target same: no mark, and targetLabel is ignored.
    expect(await described('t', 3)).toEqual([null, null, 0]);
    // HTML's spelling is read as `new`.
    expect(await described('t', 4)).toEqual(['opens in a new tab', '_blank', 1]);
    // Without the words it still renders, marked, and says so in a debug build.
    expect(await described('t', 5)).toEqual([null, '_blank', 1]);
    await expect.poll(() => said.filter((each) => each.includes('NVD-63')).length).toBe(1);
    expect(said.join('\n')).toMatch(/opens a new context and targetLabel is empty.*NVD-63/);
    // NVD-64: without an address there is no link, so no target, no words and no mark.
    expect(await described('t', 6)).toEqual([null, null, 0]);
    // Collapsed, the trailing content is not drawn; the description is said in both forms.
    expect(await described('c', 0)).toEqual(['opens in a new tab', '_blank', 1]);
    expect(await css(item(page, 'c', 0).locator('.trailing'), 'opacity')).toBe('0');
  });

  test('NVD-64: an unknown target is same and is reported; an href of white space makes a button and says nothing; a javascript: address and one that cannot be read make a button and are reported; without an href target and targetLabel are ignored', async ({ page }) => {
    const said = warnings(page);
    await mount(page, [
      fixture('k', [
        link('Frame', '#a', { target: 'sidebar', targetLabel: 'opens in a new tab' }),
        link('Blank', '   '),
        link('Script', 'javascript:alert(1)'),
        link('Broken', 'http://['),
        d('plain', 'Plain', '', { target: 'new', targetLabel: 'opens in a new tab' }),
        link('Path', 'guide/'),
      ], { value: '' }),
    ], { reducedMotion: true });
    const what = (n: number) => cell(page, 'k', n).evaluate((el) => [el.localName, el.getAttribute('href'), el.getAttribute('target'), el.getAttribute('aria-description'), el.parentNode!.querySelectorAll('.link-mark').length]);
    expect(await what(0)).toEqual(['a', '#a', null, null, 0]);
    expect(await what(1)).toEqual(['button', null, null, null, 0]);
    expect(await what(2)).toEqual(['button', null, null, null, 0]);
    expect(await what(3)).toEqual(['button', null, null, null, 0]);
    expect(await what(4)).toEqual(['button', null, null, null, 0]);
    expect(await what(5)).toEqual(['a', 'guide/', null, null, 0]);
    await expect.poll(() => said.filter((each) => each.includes('NVD-64')).length).toBe(3);
    const text = said.join('\n');
    expect(text).toMatch(/target "sidebar" is not a value it defines.*NVD-64/);
    expect(text).toMatch(/href names a script to run.*NVD-64/);
    expect(text).toMatch(/href "http:\/\/\[" cannot be read as an address.*NVD-64/);
    // A button made of a refused address is a button: it has no value of its own to select by, takes Space, and a
    // press selects it only if the product gave it a value.
    expect(await drawer(page, 'k').evaluate((el: any) => el.items.map((each: any) => each.value))).toEqual(['#a', '', '', '', 'plain', 'guide/']);
    await wire(page);
    await tabTo(page, cell(page, 'k', 4));
    await page.keyboard.press('Space');
    expect(await log(page)).toEqual(['change:plain:plain']);
  });
});

test.describe('size', () => {
  const COMPACT = spec.fixtures.find((f) => f.id === 'compact')!;
  const COMPACT_COLLAPSED = spec.fixtures.find((f) => f.id === 'compact-collapsed')!;

  test('NVD-105: at control height 32, 36 and 40, the minimum no higher, a destination’s row of a medium drawer is that tall under a fine pointer, and a collapsed medium drawer’s cell is a square of that side with its icon where it stands expanded', async ({ page }) => {
    await mount(page, [fixture('r', MAIL), fixture('c', MAIL, { collapsible: true, expanded: false })], { reducedMotion: true });
    for (const height of CONTROL_HEIGHTS) {
      await atControlHeight(page, height);
      await expect.poll(async () => (await bounds(box(page, 'r', 0))).height, `a row at ${height}`).toBeCloseTo(height, 1);
      const pill = await bounds(box(page, 'c', 0));
      expect([pill.width, pill.height], `a collapsed cell at ${height}`).toEqual([height, height]);
      const [p, icon] = [await bounds(panel(page, 'c')), centre(await bounds(item(page, 'c', 0).locator('.icon')))];
      const expandedIcon = centre(await bounds(item(page, 'r', 0).locator('.icon'))).x - (await bounds(panel(page, 'r'))).x;
      expect(icon.x - p.x, `the icon at ${height}`).toBeCloseTo(expandedIcon, 0);
      expect(icon.y, `the icon centred in the cell at ${height}`).toBeCloseTo(pill.y + pill.height / 2, 0);
    }
  });

  test('NVD-65: a small drawer draws every row, glyph, gap, indent and heading from the small tokens, and a nested icon stands where its group’s label starts (NVD-13’s verify)', async ({ page }) => {
    await mount(page, [COMPACT, fixture('r', MAIL)], { reducedMotion: true });
    const [height, icon, gap, heading, nest, itemGap] = await Promise.all(
      ['item-container-height-small', 'item-icon-size-small', 'container-gap-small', 'heading-height-small', 'item-nest-indent-small', 'item-gap'].map((n) => px(page, T(n))),
    );
    // The verify, under the default system.
    // The small row is the small step of the control heights, held at the minimum target (36).
    expect([height, icon, gap, heading, nest, itemGap]).toEqual([36, 16, 2, 28, 24, 12]);
    const p = await bounds(panel(page, 'compact'));
    const x = (b: { x: number }) => b.x - p.x;
    // compact: Home, then the section Projects › Tanrei (group) › Tokens, Components (group) › Button, Tree view; Archive.
    const home = item(page, 'compact', 0);
    const [row, homeIcon, homeLabel] = await Promise.all(['.row > .container', '.icon', '.label'].map((s) => bounds(home.locator(s))));
    expect(row.height).toBe(36);
    expect([homeIcon.width, homeIcon.height]).toEqual([16, 16]);
    expect(x(homeIcon) + homeIcon.width / 2).toBe(28);
    expect(x(homeLabel)).toBe(48);
    expect(centre(homeIcon).y).toBeCloseTo(centre(row).y, 0);
    // One level deep (Tokens): its icon centred 56 from the start edge, starting at 48 — where its group's label starts.
    const tanrei = group(page, 'compact', 0);
    const tanreiLabel = await bounds(tanrei.locator('.label').first());
    const tokensIcon = await bounds(item(page, 'compact', 1).locator('.icon'));
    expect(x(tokensIcon) + tokensIcon.width / 2).toBe(56);
    expect(x(tokensIcon)).toBe(x(tanreiLabel));
    // Two levels deep (Button): 84 and 76, under the label of the group that holds it.
    const componentsLabel = await bounds(group(page, 'compact', 1).locator('.label').first());
    const buttonIcon = await bounds(item(page, 'compact', 2).locator('.icon'));
    expect(x(buttonIcon) + buttonIcon.width / 2).toBe(84);
    expect(x(buttonIcon)).toBe(x(componentsLabel));
    // Every item container ends at the drawer's end padding, and (highlight indented) begins where its row's level does:
    // its icon item.padding-inline in.
    for (const n of [0, 2, 3]) {
      const [c, i] = [await bounds(box(page, 'compact', n)), await bounds(item(page, 'compact', n).locator('.icon'))];
      expect(c.x + c.width, `${n}`).toBe(row.x + row.width);
      expect(i.x - c.x, `${n}`).toBe(homeIcon.x - row.x);
    }
    // container.gap between two cells; the heading's row at its least height.
    const [first, second] = [await bounds(cell(page, 'compact', 2)), await bounds(cell(page, 'compact', 3))];
    expect(second.y - (first.y + first.height)).toBeCloseTo(gap, 1);
    expect((await bounds(drawer(page, 'compact').locator('tanrei-navigation-drawer-section').locator('.heading'))).height).toBe(heading);
    // The group's chevron and a trailing glyph are the small trailing size; the label is the small text style.
    expect((await bounds(tanrei.locator('.chevron').first())).width).toBe(await px(page, T('item-trailing-icon-size-small')));
    expect(await css(home.locator('.label'), 'font-size')).toBe(await css(item(page, 'r', 0).locator('.label'), 'font-size'));
    // A medium drawer beside it is unchanged.
    expect((await bounds(box(page, 'r', 0))).height).toBe(await px(page, T('item-container-height-medium')));
    expect((await bounds(item(page, 'r', 0).locator('.icon'))).width).toBe(await px(page, T('item-icon-size-medium')));
  });

  test('NVD-65: compact-collapsed is a 56 column of 36 by 36 cells, every icon, the menu button and the selection at the point it has in the same drawer expanded (NVD-31 at each size)', async ({ page }) => {
    await mount(page, [COMPACT_COLLAPSED], { reducedMotion: true });
    const p = await bounds(panel(page, 'compact-collapsed'));
    expect(p.width).toBe(await px(page, T('collapsed-container-width-small')));
    expect(p.width).toBe(56);
    const pill = await bounds(box(page, 'compact-collapsed', 0));
    expect([pill.width, pill.height]).toEqual([36, 36]);
    expect(pill.x - p.x + pill.width / 2).toBe(28);
    const at = async () => ({
      icons: await Promise.all([0, 1, 2].map(async (n) => centre(await bounds(item(page, 'compact-collapsed', n).locator('.icon'))))),
      menu: centre(await bounds(menu(page, 'compact-collapsed'))),
      cells: await Promise.all([0, 1, 2].map(async (n) => (await bounds(cell(page, 'compact-collapsed', n))).height)),
    });
    const collapsed = await at();
    expect(collapsed.cells).toEqual([36, 36, 36]);
    for (const icon of collapsed.icons) expect(icon.x - p.x).toBe(28);
    await setProps(page, 'compact-collapsed', { expanded: true });
    await page.waitForTimeout(50);
    await expect.poll(async () => (await bounds(panel(page, 'compact-collapsed'))).width).toBe(await px(page, T('container-width')));
    expect(await at()).toEqual(collapsed);
  });

  test('NVD-65: a change of size on a shown drawer is drawn at once and emits nothing; the form, the selection, every group’s open and focus stay', async ({ page }) => {
    await mount(page, [{ ...COMPACT, props: { ...COMPACT.props, size: 'medium' } }]);
    await wire(page);
    await tabTo(page, cell(page, 'compact', 2));
    const before = await page.evaluate(() => [...document.querySelectorAll<any>('tanrei-navigation-drawer-group')].map((g) => g.open));
    for (const size of ['small', 'medium', 'small']) {
      await setProps(page, 'compact', { size });
      // No motion: the row is the new size's height in the frame after the change.
      expect((await bounds(box(page, 'compact', 2))).height, size).toBe(await px(page, T(`item-container-height-${size}`)));
      expect(await drawer(page, 'compact').getAttribute('size')).toBe(size);
    }
    expect(await log(page)).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll<any>('tanrei-navigation-drawer-group')].map((g) => g.open))).toEqual(before);
    expect(await drawer(page, 'compact').evaluate((el: any) => el.value)).toBe('tree-view');
    await expect(cell(page, 'compact', 2)).toBeFocused();
  });

  test('NVD-26: a size the active system does not have is drawn as medium and reported; a size a layer added is drawn from its own tokens', async ({ page }) => {
    const seen: string[] = [];
    page.on('console', (message) => !isRobotoMonoGlyphWarning(message) && seen.push(message.text()));
    await mount(page, [fixture('r', MAIL, { size: 'roomy' })], { reducedMotion: true });
    expect((await bounds(box(page, 'r', 0))).height).toBe(await px(page, T('item-container-height-medium')));
    await expect.poll(() => seen.some((line) => line.includes('NVD-26') && line.includes('size "roomy"'))).toBe(true);
    // A layer that adds the value: its tokens draw it, medium's stand in for any it leaves out.
    await override(page, { [T('item-container-height-roomy')]: '56px' });
    await setProps(page, 'r', { size: 'medium' });
    await setProps(page, 'r', { size: 'roomy' });
    expect((await bounds(box(page, 'r', 0))).height).toBe(56);
    expect((await bounds(item(page, 'r', 0).locator('.icon'))).width).toBe(await px(page, T('item-icon-size-medium')));
  });

  test('NVD-6: a small cell’s hit area is the cell and half the gap around it for a fine pointer; for touch a small cell is drawn at least the touch target high', async ({ page, browser, browserName }) => {
    await mount(page, [COMPACT], { reducedMotion: true });
    const gap = await px(page, T('container-gap-small'));
    const c = cell(page, 'compact', 0);
    const hit = await c.evaluate((el) => Number.parseFloat(getComputedStyle(el, '::before').height));
    expect(hit).toBeCloseTo((await bounds(c)).height + gap, 1);
    // In the default system a small cell is held at the minimum target, which the pointer target aliases.
    expect((await bounds(c)).height).toBeCloseTo(await px(page, '--tanrei-sys-target-pointer'), 1);
    test.skip(browserName !== 'chromium', 'only Chromium emulates a device whose pointer is coarse');
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 600, height: 900 }, deviceScaleFactor: 2 });
    const touch = await context.newPage();
    await mount(touch, [COMPACT], { reducedMotion: true });
    expect(await touch.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    // Under a system whose touch target (48) is taller than the small cell, as the default system's (36) is not.
    await rootTokens(touch, { '--tanrei-sys-target-touch': '48px' });
    const target = await px(touch, '--tanrei-sys-target-touch');
    expect(target).toBe(48);
    expect((await bounds(cell(touch, 'compact', 0))).height).toBeCloseTo(target, 2);
    expect((await bounds(box(touch, 'compact', 0))).height).toBeCloseTo(target, 2);
    await context.close();
  });
});

test.describe('groups that are destinations', () => {
  const SELECTABLE = spec.fixtures.find((f) => f.id === 'selectable-groups')!;
  /** The chevron's own button of a group that is a destination. */
  const toggle = (page: P, id: string, n: number) => group(page, id, n).locator('.toggle').first();
  /** The value of the group or item at a point of the page. */
  const at = (page: P, x: number, y: number) =>
    page.evaluate(([xx, yy]) => {
      let node: Element | null = document.elementFromPoint(xx, yy);
      // Into the shadow roots, to the deepest element at the point.
      while (node?.shadowRoot) {
        const inner = node.shadowRoot.elementFromPoint(xx, yy);
        if (!inner || inner === node) break;
        node = inner;
      }
      return node?.classList.contains('toggle') ? 'toggle' : node?.classList.contains('cell') ? 'row' : (node?.localName ?? null);
    }, [x, y]);

  test('NVD-66: with selectableGroups a group with a value is a destination — selected by value and drawn from the selected parts, the current page, chosen by its row (change, then reselect) without opening or closing; one without a value only opens and closes; with selectableGroups false every group only opens and closes, and a value on one is reported', async ({ page }) => {
    const seen: string[] = [];
    page.on('console', (message) => !isRobotoMonoGlyphWarning(message) && seen.push(message.text()));
    await mount(page, [SELECTABLE], { reducedMotion: true });
    await wire(page);
    const id = 'selectable-groups';
    // Components (group 1) is the selected destination.
    await expect.poll(() => drawn(group(page, id, 1))).toEqual(await expected(page, 'selected'));
    await expect(groupRow(page, id, 1)).toHaveAttribute('aria-current', 'page');
    await expect(groupRow(page, id, 1)).not.toHaveAttribute('aria-expanded');
    await expect(groupRow(page, id, 0)).not.toHaveAttribute('aria-current');
    // The drawer's items are its items; a group that is a destination is selected through value alone.
    expect(await drawer(page, id).evaluate((el: any) => el.items.length)).toBe(6);
    // A press on Foundations' label: one change, no toggle, and it stays closed.
    await group(page, id, 0).locator('.label').first().click();
    expect(await log(page)).toEqual(['change:foundations:foundations']);
    expect(await group(page, id, 0).evaluate((el: any) => el.open)).toBe(false);
    await expect(groupRow(page, id, 0)).toHaveAttribute('aria-current', 'page');
    await group(page, id, 0).locator('.label').first().click();
    expect((await log(page)).at(-1)).toBe('reselect:foundations:foundations');
    // Resources has no value: its row is the disclosure button it always was.
    await expect(groupRow(page, id, 2)).toHaveAttribute('aria-expanded', 'false');
    expect(await group(page, id, 2).locator('.toggle').count()).toBe(0);
    await groupRow(page, id, 2).click();
    expect((await log(page)).at(-1)).toBe('toggle:Resources:true:true');
    // selectableGroups false: Foundations only opens and closes, and its value is reported.
    await setProps(page, id, { selectableGroups: false, value: 'button' });
    await page.evaluate(() => ((window as any).log.length = 0));
    await groupRow(page, id, 0).click();
    expect(await log(page)).toEqual(['toggle:Foundations:true:true']);
    await expect(groupRow(page, id, 0)).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => seen.some((line) => line.includes('NVD-66') && line.includes('"Foundations"'))).toBe(true);
    // Turned on again while shown: drawn at once, nothing emitted, every group's open kept.
    await page.evaluate(() => ((window as any).log.length = 0));
    const opens = await page.evaluate(() => [...document.querySelectorAll<any>('tanrei-navigation-drawer-group')].map((g) => g.open));
    await setProps(page, id, { selectableGroups: true });
    expect(await log(page)).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll<any>('tanrei-navigation-drawer-group')].map((g) => g.open))).toEqual(opens);
    await expect(toggle(page, id, 0)).toHaveAttribute('aria-expanded', 'true');
  });

  test('NVD-66: a group with an href is a link, counted as a link destination is (NVD-60), its href standing as its value', async ({ page }) => {
    await mount(page, [fixture('l', [{ kind: 'group', props: { label: 'Guides', icon: 'menu_book', href: '#guides' }, items: [link('Start', '#start')] }, link('About', '#about')], { selectableGroups: true, value: '#guides' })], { reducedMotion: true });
    await wire(page);
    const row = groupRow(page, 'l', 0);
    await expect(row).toHaveAttribute('href', '#guides');
    await expect(row).toHaveAttribute('aria-current', 'page');
    expect(await group(page, 'l', 0).evaluate((el: any) => el.value)).toBe('#guides');
    await drawer(page, 'l').evaluate((el) => el.addEventListener('reselect', (e) => e.preventDefault()));
    await row.click();
    expect(await log(page)).toEqual(['reselect:#guides:#guides']);
    // A modified click is the browser's: nothing is emitted.
    await row.click({ modifiers: ['ControlOrMeta'] });
    expect(await log(page)).toEqual(['reselect:#guides:#guides']);
  });

  test('NVD-67: the chevron opens and the row chooses — a press on the chevron toggles and chooses nothing, a press just before its hit area chooses and toggles nothing; its hit area reaches the cell’s end and is at least the pointer target wide; hover anywhere shows on the item container', async ({ page }) => {
    await mount(page, [{ ...SELECTABLE, props: { ...SELECTABLE.props, chevron: 'end' } }], { reducedMotion: true });
    await wire(page);
    const id = 'selectable-groups';
    const target = await px(page, '--tanrei-sys-target-pointer');
    const c = await bounds(groupRow(page, id, 1));
    const hit = await toggle(page, id, 1).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const before = getComputedStyle(el, '::before');
      return { right: box.right, width: Number.parseFloat(before.width) };
    });
    const p = await bounds(panel(page, id));
    // The hit area ends at the cell's end edge.
    expect(hit.width).toBeGreaterThanOrEqual(target - 0.5);
    const startOfHit = p.x + p.width - hit.width;
    const y = c.y + c.height / 2;
    expect(await at(page, startOfHit + 1, y)).toBe('toggle');
    // To the drawer's end edge: the resize handle's band lies wholly beside it (NVD-96), and takes the press past it.
    expect(await at(page, p.x + p.width - 1, y)).toBe('toggle');
    expect(await page.evaluate(([xx, yy]) => document.elementFromPoint(xx!, yy!)?.shadowRoot?.elementFromPoint(xx!, yy!)?.localName, [p.x + p.width + 1, y])).toBe('tanrei-handle');
    expect(await at(page, startOfHit - 1, y)).toBe('row');
    // The chevron's box covers the chevron.
    const chevron = await bounds(group(page, id, 1).locator('.chevron').first());
    const box = await bounds(toggle(page, id, 1));
    expect(box.x).toBeLessThanOrEqual(chevron.x);
    expect(box.x + box.width).toBeGreaterThanOrEqual(chevron.x + chevron.width);
    // The whole target is the chevron's, to the drawer's last pixel.
    await page.mouse.click(p.x + p.width - 1, y);
    expect(await log(page)).toEqual(['toggle:Components:false:false']);
    await page.mouse.click(startOfHit - 2, y);
    expect(await log(page)).toEqual(['toggle:Components:false:false', 'reselect:components:components']);
    // Hover on the chevron is a hover on the cell.
    await page.mouse.move(700, 5);
    await page.mouse.move(p.x + p.width - target / 2 - 4, y);
    await expect.poll(() => css(group(page, id, 1).locator('.indicator').first(), 'background-color')).toBe(await resolveColor(page, T('selected-hovered-item-container-color')));
    // A press on the chevron shows the pressed state on the item container.
    await page.mouse.down();
    expect(await group(page, id, 1).locator('.row > .container').first().getAttribute('data-pressed')).toBe('overlay');
    await page.mouse.up();
  });

  test('NVD-67: Tab moves from the row to its chevron and on to the first item; Enter and Space on the chevron toggle; the arrows open and close from the row and the chevron; the ring is drawn around the chevron’s own box', async ({ page }) => {
    await mount(page, [SELECTABLE], { reducedMotion: true });
    await wire(page);
    const id = 'selectable-groups';
    await tabTo(page, groupRow(page, id, 1));
    await tab(page);
    await expect(toggle(page, id, 1)).toBeFocused();
    await expect(toggle(page, id, 1)).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle(page, id, 1)).toHaveAttribute('aria-label', 'Components');
    await expect(toggle(page, id, 1)).toHaveCSS('outline-style', 'solid');
    await expect(group(page, id, 1).locator('.row > .container').first()).toHaveCSS('outline-style', 'none');
    await tab(page);
    await expect(cell(page, id, 3)).toBeFocused();
    // Back to the chevron: Enter and Space close and open it; nothing is chosen.
    await tab(page, { back: true });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect(await log(page)).toEqual(['toggle:Components:false:false', 'toggle:Components:true:true']);
    await page.keyboard.press('ArrowLeft');
    expect((await log(page)).at(-1)).toBe('toggle:Components:false:false');
    // On the row: Right opens it, Left closes it, Enter chooses it.
    await tab(page, { back: true });
    await expect(groupRow(page, id, 1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    expect((await log(page)).at(-1)).toBe('toggle:Components:true:true');
    await page.keyboard.press('Enter');
    expect((await log(page)).at(-1)).toBe('reselect:components:components');
    expect(await group(page, id, 1).evaluate((el: any) => el.open)).toBe(true);
  });

  test('NVD-67, NVD-47: collapsed, a group that is a destination is its cell alone — a press chooses it, does not expand the drawer and opens nothing; NVD-36: focus on its chevron when the drawer collapses goes to the menu button', async ({ page }) => {
    await mount(page, [rail('c', [{ kind: 'group', props: { label: 'Folders', icon: 'folder', value: 'folders' }, items: [d('work', 'Work', 'work')] }, ...MAIL], { selectableGroups: true })], { reducedMotion: true });
    await wire(page);
    expect(await group(page, 'c', 0).locator('.toggle').count()).toBe(0);
    await groupRow(page, 'c', 0).click();
    expect(await log(page)).toEqual(['change:folders:folders']);
    expect(await drawer(page, 'c').evaluate((el: any) => [el.expanded, el.collapsed])).toEqual([false, true]);
    expect(await group(page, 'c', 0).evaluate((el: any) => el.open)).toBe(false);
    await expect(groupRow(page, 'c', 0)).toHaveAttribute('aria-current', 'page');
    // Expanded, the chevron is drawn; focus on it when the drawer collapses goes to the menu button.
    await setProps(page, 'c', { expanded: true });
    await tabTo(page, toggle(page, 'c', 0));
    await setProps(page, 'c', { expanded: false });
    await expect.poll(() => menu(page, 'c').evaluate((el) => el.matches(':focus-within'))).toBe(true);
  });

  test('NVD-58: revealSelected opens a group that is itself the selected destination, and the groups that hold it, emitting toggle for each', async ({ page }) => {
    const nested = { kind: 'group', props: { label: 'Navigation', value: 'navigation' }, items: [d('drawer', 'Navigation drawer')] } as FixtureItem;
    await mount(page, [fixture('s', [{ kind: 'group', props: { label: 'Components', value: 'components' }, items: [d('button', 'Button'), nested] }, d('home', 'Home')], { selectableGroups: true, revealSelected: true, value: 'navigation' })], { reducedMotion: true });
    expect(await page.evaluate(() => [...document.querySelectorAll<any>('tanrei-navigation-drawer-group')].map((g) => g.open))).toEqual([true, true]);
    await expect(groupRow(page, 's', 1)).toHaveAttribute('aria-current', 'page');
  });
});

test.describe('the row model shared with the tree view', () => {
  const F = (id: string) => spec.fixtures.find((f) => f.id === id)!;
  const with_ = (id: string, props: Fixture['props'], as = id) => ({ ...F(id), id: as, props: { ...F(id).props, ...props } });
  const x = async (locator: Locator) => (await bounds(locator)).x;
  const glyphText = (locator: Locator) => locator.locator('.icon').first().textContent();

  test('NVD-68: with chevron none a press on a group’s icon opens and closes it and its icon shows openIcon while open; a group without an icon opens by its row unless it is a destination, which its row chooses while the arrows still open it; a group without an icon or an openIcon is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [F('chevron-none'), with_('selectable-groups', { chevron: 'none' }, 'sel'), fixture('bare', [grp('Plain', [d('a', 'A')], { open: true })], { chevron: 'none' })], { reducedMotion: true });
    await wire(page);
    const projects = group(page, 'chevron-none', 0);
    expect(await projects.locator('.chevron').count()).toBe(0);
    expect(await glyphText(projects)).toBe('folder_open');
    await projects.locator('.icon').first().click();
    expect(await log(page)).toEqual(['toggle:Projects:false:false']);
    expect(await glyphText(projects)).toBe('folder');
    // A destination group with an icon: the icon is its toggle, the label chooses.
    await page.evaluate(() => ((window as any).log.length = 0));
    await group(page, 'sel', 0).locator('.label').first().click();
    expect(await log(page)).toEqual(['change:foundations:foundations']);
    await group(page, 'sel', 0).locator('.toggle').first().click();
    expect((await log(page)).at(-1)).toBe('toggle:Foundations:true:true');
    // A group without an icon opens by its row; reported, as nothing shows whether it is open.
    await groupRow(page, 'bare', 0).click();
    expect((await log(page)).at(-1)).toBe('toggle:Plain:false:false');
    await expect.poll(() => seen.some((w) => w.includes('NVD-68') && w.includes('"Plain"'))).toBe(true);
  });

  test('NVD-69: auto lines a nested row’s first part up with its group’s label; indent 0 begins it where its group’s row begins; a number steps by that many pixels', async ({ page }) => {
    await mount(page, [F('chevron-end'), with_('chevron-end', { indent: 0 }, 'zero'), with_('chevron-end', { indent: 20 }, 'twenty')], { reducedMotion: true });
    for (const [id, expectStart] of [
      ['chevron-end', async () => x(group(page, 'chevron-end', 0).locator('.label').first())],
      ['zero', async () => x(group(page, 'zero', 0).locator('.icon').first())],
      ['twenty', async () => (await x(group(page, 'twenty', 0).locator('.icon').first())) + 20],
    ] as const) {
      expect(await x(item(page, id, 1).locator('.icon')), id).toBeCloseTo(await expectStart(), 1);
    }
  });

  test('NVD-71: iconSpace auto keeps an icon’s room where another row of the level has an icon; never keeps none; always keeps it everywhere', async ({ page }) => {
    await mount(page, [F('icon-space'), with_('icon-space', { iconSpace: 'never' }, 'never'), with_('icon-space', { iconSpace: 'always' }, 'always')], { reducedMotion: true });
    const label = (id: string, n: number) => x(item(page, id, n).locator('.label'));
    expect(await label('icon-space', 1)).toBeCloseTo(await label('icon-space', 0), 1);
    // Work and Family: no row of their level has an icon.
    const ipi = await px(page, T('item-padding-inline-medium'));
    expect((await label('icon-space', 3)) - (await x(box(page, 'icon-space', 3)))).toBeCloseTo(ipi, 1);
    expect((await label('never', 1)) - (await x(box(page, 'never', 1)))).toBeCloseTo(ipi, 1);
    expect((await label('always', 3)) - (await x(box(page, 'always', 3)))).toBeGreaterThan(ipi + 1);
  });

  test('NVD-72: while expandable is false every group is shown open, draws no chevron, takes no focus and is not exposed as expandable; a press on its row does nothing', async ({ page }) => {
    await mount(page, [F('not-expandable')], { reducedMotion: true });
    await wire(page);
    const id = 'not-expandable';
    for (const n of [0, 1, 2]) await expect(cell(page, id, n)).toBeVisible();
    expect(await drawer(page, id).locator('.chevron').count()).toBe(0);
    for (const n of [0, 1]) {
      const row = group(page, id, n).locator('#row');
      await expect(row).not.toHaveAttribute('aria-expanded');
      await expect(row).toHaveAttribute('aria-hidden', 'true');
    }
    await group(page, id, 0).locator('#row').click();
    expect(await log(page)).toEqual([]);
    await tabTo(page, cell(page, id, 0));
    await tab(page);
    await expect(cell(page, id, 1)).toBeFocused();
    await tab(page);
    await expect(cell(page, id, 2)).toBeFocused();
    // The list of a group's items is named by its label.
    await expect(drawer(page, id).getByRole('list', { name: 'Foundations' })).toHaveCount(1);
  });

  test('NVD-73: a guide line runs from an open group’s row to its last shown row, under the start chevron, else the icon, else the label’s start; hover draws it only while the pointer is over the drawer; indent 0 draws none', async ({ page }) => {
    await mount(page, [F('guides'), F('guides-chevron-none'), with_('chevron-end', { guides: 'shown', indent: 0 }, 'zero'), with_('chevron-end', { guides: 'hover' }, 'hover'), fixture('labels', [grp('Folders', [d('a', 'A'), d('b', 'B')], { open: true })], { guides: 'shown', chevron: 'end' })], { reducedMotion: true });
    const line = (id: string, n: number) =>
      group(page, id, n).evaluate((el) => {
        const fold = el.shadowRoot!.querySelector('.fold')!;
        const style = getComputedStyle(fold, '::before');
        const box = fold.getBoundingClientRect();
        const start = Number.parseFloat(style.insetInlineStart);
        return { display: style.display, opacity: style.opacity, centre: box.left + start + Number.parseFloat(style.width) / 2, top: box.top, bottom: box.bottom };
      });
    const centreOf = async (locator: Locator) => centre(await bounds(locator)).x;
    // Chevron start: under the chevron.
    const g = await line('guides', 0);
    expect(g.display).toBe('block');
    expect(g.centre).toBeCloseTo(await centreOf(group(page, 'guides', 0).locator('.chevron').first()), 0);
    expect(g.top).toBeCloseTo((await bounds(groupRow(page, 'guides', 0))).y + (await bounds(groupRow(page, 'guides', 0))).height, 0);
    const lastRow = await bounds(cell(page, 'guides', 3));
    expect(g.bottom).toBeCloseTo(lastRow.y + lastRow.height, 0);
    // Chevron none: under the icon.
    expect((await line('guides-chevron-none', 0)).centre).toBeCloseTo(await centreOf(group(page, 'guides-chevron-none', 0).locator('.icon').first()), 0);
    // No icon and an end chevron: at the label's start.
    expect((await line('labels', 0)).centre).toBeCloseTo(await x(group(page, 'labels', 0).locator('.label').first()), 0);
    // indent 0: none.
    expect((await line('zero', 0)).display).toBe('none');
    // hover: drawn while the pointer is over the drawer.
    await page.mouse.move(1200, 700);
    await expect.poll(async () => (await line('hover', 0)).opacity).toBe('0');
    await groupRow(page, 'hover', 0).hover();
    await expect.poll(async () => (await line('hover', 0)).opacity).toBe('1');
  });

  test('NVD-74: supporting text below the label grows the row; inline it stands after the label on its line; it is read as the row’s description', async ({ page }) => {
    await mount(page, [F('supporting')], { reducedMotion: true });
    const id = 'supporting';
    const height = await px(page, T('item-container-height-medium'));
    const [label, note] = [await bounds(item(page, id, 0).locator('.label')), await bounds(item(page, id, 0).locator('.supporting'))];
    expect(note.y).toBeGreaterThanOrEqual(label.y + label.height - 0.5);
    const row = await bounds(box(page, id, 0));
    const padBlock = await px(page, T('item-padding-block-medium'));
    expect(row.height).toBeGreaterThanOrEqual(height);
    expect(row.y + row.height - (note.y + note.height)).toBeGreaterThanOrEqual(padBlock - 0.5);
    const [l2, n2] = [await bounds(item(page, id, 1).locator('.label')), await bounds(item(page, id, 1).locator('.supporting'))];
    expect(n2.x).toBeGreaterThan(l2.x + l2.width);
    expect(Math.abs(centre(n2).y - centre(l2).y)).toBeLessThan(4);
    await expect(cell(page, id, 0)).toHaveAttribute('aria-description', '3 new');
    await expect(groupRow(page, id, 0)).toHaveAttribute('aria-description', '2 folders');
  });

  test('NVD-75: a label that does not fit is one line ending in an ellipsis and its whole text is shown in a tooltip on hover and keyboard focus — never for a row drawn whole; Escape dismisses it; labelWrap wraps and shows none', async ({ page }) => {
    await mount(page, [F('one-line'), F('label-wrap')], { reducedMotion: true });
    const tip = (id: string, n: number) => item(page, id, n).locator('tanrei-tooltip.cut-tip');
    const open = async (id: string, n: number) => (await tip(id, n).count()) > 0 && (await tip(id, n).evaluate((el: any) => el.open));
    const long = item(page, 'one-line', 1).locator('.label');
    expect(await long.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await css(long, 'text-overflow')).toBe('ellipsis');
    const delay = await resolveToken(page, '--tanrei-comp-tooltip-motion-show-delay', 'duration');
    expect(delay).toBeGreaterThan(0);
    // The show delay runs on the page's clock, held still and moved on by the test: a row drawn whole shows nothing
    // once it is over; a cut one nothing a millisecond before it, and its tooltip at it.
    await holdClock(page);
    await cell(page, 'one-line', 0).hover();
    await page.clock.runFor(delay);
    expect(await open('one-line', 0)).toBe(false);
    await cell(page, 'one-line', 1).hover();
    await page.clock.runFor(delay - 1);
    expect(await open('one-line', 1)).toBe(false);
    await page.clock.runFor(1);
    expect(await tip('one-line', 1).evaluate((el: any) => el.open)).toBe(true);
    await releaseClock(page);
    // A rich tooltip: the label as its title, the supporting text as its text.
    expect(await tip('one-line', 1).evaluate((el: any) => [el.variant, el.title, el.text])).toEqual(['rich', 'A destination whose name is far too long for one line of the drawer', 'and a note that is also longer than the row can hold']);
    await page.keyboard.press('Escape');
    await expect.poll(() => tip('one-line', 1).evaluate((el: any) => el.open)).toBe(false);
    await page.mouse.move(1200, 700);
    // Keyboard focus shows it at once.
    await page.mouse.click(1200, 700);
    await tabTo(page, cell(page, 'one-line', 1));
    await expect.poll(() => tip('one-line', 1).evaluate((el: any) => el.open)).toBe(true);
    // The accessible name is the whole label.
    await expect(cell(page, 'one-line', 1)).toHaveAttribute('aria-label', 'A destination whose name is far too long for one line of the drawer');
    // labelWrap: drawn whole, so no tooltip.
    expect(await item(page, 'label-wrap', 1).locator('.label').evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5)).toBe(true);
    await holdClock(page);
    await cell(page, 'label-wrap', 1).hover();
    await page.clock.runFor(delay);
    expect(await open('label-wrap', 1)).toBe(false);
  });

  test('NVD-75: keyboard focus on a cut row that only touches the window\u2019s edge waits until part of it is seen, then shows its tooltip', async ({ page }) => {
    // An intersection observer calls a box that touches the window's edge intersecting, though nothing of it is seen,
    // and a tooltip counts that anchor out of sight and closes at once: the tooltip must open once part of it is seen.
    await page.setViewportSize({ width: 800, height: 300 });
    await mount(page, [F('collapsible-expanded'), F('one-line')], { reducedMotion: true });
    const tip = item(page, 'one-line', 1).locator('tanrei-tooltip.cut-tip');
    await page.mouse.click(790, 5);
    await tabTo(page, cell(page, 'one-line', 0));
    // The cut row's cell just below the window, its top on the window's bottom edge.
    const edge = await cell(page, 'one-line', 1).evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top - document.documentElement.clientHeight, behavior: 'instant' });
      return [el.getBoundingClientRect().top, document.documentElement.clientHeight];
    });
    expect(edge[0]).toBe(edge[1]);
    // Keyboard focus moves to it without scrolling (focus that follows keyboard focus is keyboard focus), and the
    // observers' answer for that layout has arrived: the cell's own, and one made after it, in the same task.
    const touching = await cell(page, 'one-line', 1).evaluate(async (el) => {
      const answer = () => new Promise<IntersectionObserverEntry>((resolve) => {
        const observer = new IntersectionObserver((entries) => (observer.disconnect(), resolve(entries[0])));
        observer.observe(el);
      });
      (el as HTMLElement).focus({ preventScroll: true });
      const entry = await answer();
      await new Promise((resolve) => setTimeout(resolve));
      const tooltip = (el.getRootNode() as ShadowRoot).querySelector<HTMLElement & { open: boolean }>('tanrei-tooltip.cut-tip');
      return { keyboard: el.matches(':focus-visible'), intersecting: entry.isIntersecting, ratio: entry.intersectionRatio, open: !!tooltip?.open };
    });
    expect(touching).toEqual({ keyboard: true, intersecting: true, ratio: 0, open: false });
    // Part of it comes into view: its tooltip opens.
    await page.evaluate(() => window.scrollBy({ top: 12, behavior: 'instant' }));
    await expect.poll(() => tip.evaluate((el: any) => el.open)).toBe(true);
  });

  test('NVD-76: an open group that is loading draws a loading row under its items, one step further in, named by loadingLabel, taking no focus; its list is busy', async ({ page }) => {
    await mount(page, [F('group-loading')], { reducedMotion: true });
    const archive = group(page, 'group-loading', 0);
    const row = archive.locator('.loading-row');
    await expect(row).toBeVisible();
    await expect(row).toContainText('Loading…');
    await expect(archive.locator('#items')).toHaveAttribute('aria-busy', 'true');
    expect(await row.evaluate((el) => el.querySelectorAll('[tabindex], button, a').length)).toBe(0);
    const [loading, item2025] = [await bounds(row.locator('.loading-box')), await bounds(item(page, 'group-loading', 1).locator('.icon'))];
    expect(loading.x).toBeCloseTo(item2025.x, 0);
    expect(loading.y).toBeGreaterThan(item2025.y);
  });

  test('NVD-77: with stickyParents the rows of the open groups the top rows belong to are pinned, the innermost stickyMax of them, each under the one above, the last with its line; Tab to a row under them scrolls it below them; none while collapsed or off', async ({ page }) => {
    await mount(page, [{ ...F('sticky'), props: { ...F('sticky').props, scrollOffset: 0 } }], { reducedMotion: true });
    const id = 'sticky';
    const scroller = drawer(page, id).locator('[part="content"]');
    const pinned = () => drawer(page, id).evaluate((el) => [...el.querySelectorAll<any>('tanrei-navigation-drawer-group')].filter((g) => g.isPinned).map((g) => g.label));
    expect(await pinned()).toEqual([]);
    // The scroll distance at which the first row shown under the pinned rows begins 2 below their band (\`under\`), found
    // by scrolling a pixel at a time, and 4 higher up (\`over\`): the distances follow the rows' heights.
    const under = await page.evaluate(
      async ([fixture]) => {
        const drawerEl = document.querySelector(`[data-fixture="${fixture}"] tanrei-navigation-drawer`)!;
        const box = drawerEl.shadowRoot!.querySelector('[part="content"]') as HTMLElement;
        const groups = [...drawerEl.querySelectorAll<any>('tanrei-navigation-drawer-group')];
        const items = [...drawerEl.querySelectorAll<any>('tanrei-navigation-drawer-item')];
        const row = (host: any) => host.shadowRoot.querySelector('.cell').getBoundingClientRect();
        // From where the inner group's row has reached the top under the outer one's.
        for (let to = 0; to <= box.scrollHeight - box.clientHeight; to++) {
          box.scrollTop = to;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const [outer, inner, week] = [row(groups[0]), row(groups[1]), row(items[4])];
          if (inner.top > outer.bottom + 8) continue;
          if (Math.round(week.top - inner.bottom) === 2) return to;
        }
        return -1;
      },
      [id] as const,
    );
    expect(under, 'a scroll distance with the row 2 under the band').toBeGreaterThan(0);
    const over = under - 4;
    await scroller.evaluate((el, to) => (el.scrollTop = to), over);
    await expect.poll(pinned).toEqual(['2026', 'February']);
    const top = (await bounds(scroller)).y;
    const rows = await Promise.all([0, 1].map(async (n) => bounds(groupRow(page, id, n))));
    const gap = await px(page, T('container-gap-medium'));
    expect(rows[0].y).toBeCloseTo(top, 0);
    // The gap between two cells (NVD-12) under the one above, as in the list, so that each keeps the half of it in its
    // hit area (NVD-6): a press on the outer row's lower edge is the outer row's, and the gap is split at its middle.
    expect(rows[1].y).toBeCloseTo(rows[0].y + rows[0].height + gap, 0);
    expect(await group(page, id, 1).locator('.pinned-last').count()).toBe(1);
    // What a press at a point goes to, through the shadow roots: the label of the row whose cell takes it.
    const pressed = (y: number) =>
      page.evaluate(
        ([x, py]) => {
          let at: Element | null = document.elementFromPoint(x, py);
          while (at?.shadowRoot) {
            const inner = at.shadowRoot.elementFromPoint(x, py);
            if (!inner || inner === at) break;
            at = inner;
          }
          const root = at?.getRootNode();
          // A cell's host is its destination or group, whose label names it.
          return root instanceof ShadowRoot ? ((root.host as unknown as { label?: string }).label ?? null) : null;
        },
        [rows[0].x + rows[0].width / 2, y],
      );
    const outerEnd = rows[0].y + rows[0].height;
    expect(await pressed(outerEnd - 1.5)).toBe('2026');
    expect(await pressed(outerEnd + gap / 2 - 1.5)).toBe('2026');
    expect(await pressed(outerEnd + gap / 2 + 0.5)).toBe('February');
    // Under the last pinned row the rows scroll by: 4 further, the first row shown under it (Week 4) begins 2 below it,
    // less than the gap. A press in that room goes to the nearer row (BTN-5): the pinned row reaches half of it, not half
    // the gap, which would take the row's own upper edge.
    await scroller.evaluate((el, to) => (el.scrollTop = to), under);
    const band = rows[1].y + rows[1].height;
    await expect.poll(async () => (await bounds(cell(page, id, 4))).y - band).toBeCloseTo(2, 0);
    await expect.poll(() => pressed(band + 0.25)).toBe('February');
    expect(await pressed(band + 1.5)).toBe('Week 4');
    await scroller.evaluate((el, to) => (el.scrollTop = to), over);
    // A focused row under the pinned rows is brought in below them.
    await page.mouse.click(790, 5);
    const target = cell(page, id, 3);
    await target.evaluate((el: any) => el.scrollIntoView({ block: 'start' }));
    await scroller.evaluate((el, to) => (el.scrollTop = to), over);
    await tabTo(page, target);
    const b = await bounds(target);
    expect(b.y).toBeGreaterThanOrEqual(rows[1].y + rows[1].height - 1);
    // stickyMax 1: the innermost alone.
    await setProps(page, id, { stickyMax: 1 });
    await scroller.evaluate((el, to) => (el.scrollTop = to), over + 32);
    await expect.poll(pinned).toEqual(['February']);
    // Off: none.
    await setProps(page, id, { stickyParents: false });
    await scroller.evaluate((el, to) => (el.scrollTop = to), over + 33);
    await expect.poll(pinned).toEqual([]);
  });

  test('NVD-77: a drawer that is not rendered (an ancestor `display: none`) keeps the rows it pinned, and draws them pinned from the frame it is shown again in — a space of no height does not read as one that nothing scrolled under', async ({ page }) => {
    const id = 'sticky';
    await mount(page, [F(id)]);
    const pinned = () => drawer(page, id).evaluate((el) => [...el.querySelectorAll<HTMLElement & { isPinned: boolean; label: string }>('tanrei-navigation-drawer-group')].filter((g) => g.isPinned).map((g) => g.label));
    await expect.poll(pinned).not.toEqual([]);
    const before = await pinned();
    const seen = await shownAgain(page.locator(`[data-fixture="${id}"]`), {
      whileHidden: async () => expect(await pinned(), 'the rows pinned while the drawer is not rendered').toEqual(before),
    });
    expectFirstFrameAtRest(seen);
    expect(await pinned()).toEqual(before);
  });

  test('NVD-39: the main action keeps its place under a page’s reset (* { margin: 0; padding: 0 }) in both forms: it is placed by the drawer’s own box, not by a margin on it', async ({ page }) => {
    await mount(page, [fixture('reset', [MENU, MAIN, ...MAIL], { collapsible: true })], { reducedMotion: true });
    await page.addStyleTag({ content: '* { margin: 0; padding: 0; }' });
    for (const expanded of [true, false]) {
      await setProps(page, 'reset', { expanded });
      await expect.poll(() => drawer(page, 'reset').locator('tanrei-main-action-button').evaluate((el: any) => el.collapsed)).toBe(!expanded);
      const glyph = centre(await bounds(drawer(page, 'reset').locator('tanrei-main-action-button').locator('.icon-box'))).x;
      const icon = centre(await bounds(item(page, 'reset', 0).locator('.icon'))).x;
      expect(Math.abs(glyph - icon), String(expanded)).toBeLessThanOrEqual(0.5);
    }
  });

  test('NVD-39, NVD-68: with a start chevron the main action’s glyph moves with the destinations’ icons, a chevron’s room and a gap further in', async ({ page }) => {
    await mount(page, [fixture('s', [MENU, MAIN, d('home', 'Home', 'home'), grp('Projects', [d('a', 'A', 'palette')], { icon: 'folder', open: true })], { value: 'home' })], { reducedMotion: true });
    const glyph = centre(await bounds(drawer(page, 's').locator('tanrei-main-action-button').locator('.icon-box'))).x;
    const icon = centre(await bounds(item(page, 's', 0).locator('.icon'))).x;
    expect(Math.abs(glyph - icon)).toBeLessThanOrEqual(0.5);
    const p = await bounds(panel(page, 's'));
    const [chevron, gap] = await Promise.all([T('item-trailing-icon-size-medium'), T('item-gap')].map((n) => px(page, n)));
    expect(icon - p.x).toBeCloseTo(36 + chevron + gap, 1);
  });
});

test.describe('accessibility', () => {
  // A responsive fixture is what its window makes it: each alone, in its window (`drawerWindow`).
  const responsive = spec.fixtures.filter((f) => f.props.responsive);
  const inline = spec.fixtures.filter((f) => !f.props.responsive && (f.props.variant !== 'modal' || !f.props.open));
  // The fixtures drawn in place, a few to a test: axe's contrast rule reads every node of a page, and the forty-odd
  // drawers of the whole set took WebKit on a CI runner past a test's time in two analyses, and eleven still took one
  // group to 31.9 s of its 30. Five keeps each group at about half its time there.
  const PER_TEST = 5;
  const inlineGroups = Array.from({ length: Math.ceil(inline.length / PER_TEST) }, (_, i) => inline.slice(i * PER_TEST, (i + 1) * PER_TEST));
  // A test per group of fixtures, in both themes: two mounts a page, not one page that mounts every group twice.
  const groups: [string, Fixture[]][] = [
    ...inlineGroups.map((fixtures): [string, Fixture[]] => [`${fixtures[0].id} to ${fixtures.at(-1)!.id}`, fixtures]),
    ['modal', only('modal')],
    ['modal-collapsible-open', only('modal-collapsible-open')],
    ...responsive.map((f): [string, Fixture[]] => [f.id, [f]]),
  ];
  for (const [label, fixtures] of groups) {
    test(`no axe violations in light and dark: ${label}`, async ({ page }) => {
      for (const theme of ['light', 'dark'] as const) {
        await page.setViewportSize(fixtures.length === 1 ? drawerWindow(fixtures[0].id) : { width: 1280, height: 720 });
        await mount(page, fixtures, { theme, reducedMotion: true });
        // The second mount writes its document into a window that was painted already, so an open modal drawer plays
        // its entrance (MOT-4; under reduced motion, a cross-fade): axe reads it at rest, once every motion in the page
        // has ended.
        await motionEnded(page);
        const results = await new AxeBuilder({ page }).include('.stage').analyze();
        expect(results.violations, `${label} ${theme}: ${results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')}`).toEqual([]);
        expect(await coveredText(page, results), `${label} ${theme}: no text left unchecked as covered`).toEqual([]);
      }
    });
  }
});

/**
 * NVD-40: the drawer's panel — whichever element draws it, the column's `<nav>` or the `<dialog>` — as one frame paints
 * it: its look (the container color and the end edge's as premultiplied channels, the end corner's radius, the
 * elevation's alpha and blur), its box, how much of it is on screen, whether it is in the top layer, and the scrim.
 */
const panelLook = (root: Element) => {
  const host = (root.localName === 'tanrei-navigation-drawer' ? root : root.querySelector('tanrei-navigation-drawer')) as HTMLElement;
  const panel = host.shadowRoot!.querySelector<HTMLElement>('[part="container"]')!;
  const style = getComputedStyle(panel);
  const channels = (value: string) => {
    const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
    return [r * a, g * a, b * a, a * 255].map((channel) => Math.round(channel * 10) / 10);
  };
  const [bgR, bgG, bgB, bgA] = channels(style.backgroundColor);
  const [edgeR, edgeG, edgeB, edgeA] = channels(getComputedStyle(panel.querySelector('.edge')!).backgroundColor);
  // The selected destination's item container (its active indicator), which the change of form recolors too.
  const selected = [...host.querySelectorAll('tanrei-navigation-drawer-item')].map((item) => item.shadowRoot?.querySelector('.cell.selected .indicator')).find(Boolean);
  const [selR, selG, selB, selA] = selected ? channels(getComputedStyle(selected).backgroundColor) : [0, 0, 0, 0];
  // Each shadow of the list: its colour's alpha and its blur.
  const shadows = style.boxShadow === 'none' ? [] : style.boxShadow.split(/,(?![^(]*\))/);
  const shadowAlpha = shadows.reduce((sum, shadow) => sum + (Number(shadow.match(/rgba?\([^)]*?,\s*([\d.]+)\)/)?.[1] ?? (/transparent/.test(shadow) ? 0 : 1))), 0);
  const shadowBlur = shadows.reduce((sum, shadow) => sum + (Number.parseFloat(shadow.replace(/rgba?\([^)]*\)|transparent/g, '').trim().split(/\s+/)[2] ?? '0') || 0), 0);
  const box = panel.getBoundingClientRect();
  const shown = style.display !== 'none' && box.width > 0;
  const dialog = panel instanceof HTMLDialogElement ? panel : null;
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    tag: panel.localName,
    shown,
    modal: !!dialog?.matches(':modal'),
    // In the top layer: modal, or closed and still leaving there (MDL-7, closeModal).
    top: !!dialog && (dialog.matches(':modal') || dialog.matches(':popover-open')),
    x: round(box.x),
    y: round(box.y),
    width: shown ? round(box.width) : 0,
    reach: shown ? round(Math.max(0, Math.min(box.right, innerWidth) - Math.max(box.left, 0))) : 0,
    bgR,
    bgG,
    bgB,
    bgA,
    edgeR,
    edgeG,
    edgeB,
    edgeA,
    radius: round(Number.parseFloat(style.borderStartEndRadius) || 0),
    shadowAlpha: round(shadowAlpha * 100) / 100,
    shadowBlur: round(shadowBlur),
    selR,
    selG,
    selB,
    selA,
    // The scrim while the dialog is in the top layer: open, or closed and still leaving there (MDL-7, closeModal).
    scrim: dialog && (dialog.open || dialog.matches(':popover-open')) ? Number(getComputedStyle(dialog, '::backdrop').opacity) : 0,
  };
};
/** The parts of the panel's look NVD-40 moves between the column's and the modal variant's. */
const LOOK = ['bgR', 'bgG', 'bgB', 'bgA', 'edgeR', 'edgeG', 'edgeB', 'edgeA', 'radius', 'shadowAlpha', 'shadowBlur'];
const lookOf = (probe: Record<string, unknown>) => Object.fromEntries(LOOK.map((name) => [name, probe[name]]));
/** The selected destination's item container color, as premultiplied channels (NVD-35 recolors it with the form). */
const SELECTED = ['selR', 'selG', 'selB', 'selA'];
const selectedOf = (probe: Record<string, unknown>) => Object.fromEntries(SELECTED.map((name) => [name, probe[name]]));
/**
 * How far the share of its way a color has gone may stand from the share the width has gone: Firefox draws a moving
 * translucent color in coarser steps than the frames (the selected indicator's alpha × 255 stood at 43.4 for three
 * frames on its way from 62.2 to 40.8, 0.06 of its way behind the width at most), and an engine that moves it over the
 * state motion instead is 0.25 ahead within five frames.
 */
const IN_STEP = 0.1;
/**
 * What `name` reads moves in step with the panel's width while the panel changes width (NVD-35, NVD-40: the change of
 * form's one duration and easing draw both): in every frame it has gone the same share of its way as the width has of
 * its own, within `IN_STEP`.
 */
function expectInStep(seen: Frames, name: string) {
  const frames = course(seen);
  const share = (key: string) => {
    const values = frames.map((frame) => Number(frame.probe[key]));
    const start = values[0]!;
    const total = values.at(-1)! - start;
    return { total, shares: values.map((value) => (total === 0 ? 0 : (value - start) / total)) };
  };
  const widths = share('width').shares;
  const { total, shares: values } = share(name);
  expect(total, `${name} moves`).not.toBe(0);
  const behind = frames.flatMap((frame, i) => (Math.abs(values[i]! - widths[i]!) > IN_STEP ? [`frame ${frame.index}: ${name} ${Math.round(values[i]! * 100)}% of its way, width ${Math.round(widths[i]! * 100)}%`] : []));
  expect(behind, `${name} moves with the width`).toEqual([]);
}
/** The frames of a change, from before it to where it rests. */
const course = (seen: Frames) => [seen.before, ...seen.frames, ...(seen.complete ? [seen.rest] : [])];
/** MOT-8: a closing draws its scrim at no opacity from its first frame (a frame without one reads no scrim). */
function expectScrimGone(seen: Frames) {
  const drawn = seen.frames.filter((frame) => frame.probe.scrim !== undefined && Number(frame.probe.scrim) !== 0).map((frame) => `frame ${frame.index}: ${frame.probe.scrim}`);
  expect(drawn, 'the scrim from the first frame of the closing').toEqual([]);
}
/**
 * No frame changes what `names` read at once: each one either stays where it was or goes from where it started to where
 * it rests on its way (never past either end, beyond rounding) and in no step of more than a third of the whole way —
 * an instant change, or a motion finished in one frame, is one step.
 */
function expectNoJump(seen: Frames, names: string[]) {
  const frames = course(seen);
  const jumps: string[] = [];
  for (const name of names) {
    const values = frames.map((frame) => Number(frame.probe[name]));
    const start = values[0]!;
    const end = values.at(-1)!;
    const total = Math.abs(end - start);
    const tolerance = Math.max(0.6, total * 0.01);
    values.forEach((value, i) => {
      if (value < Math.min(start, end) - tolerance || value > Math.max(start, end) + tolerance) jumps.push(`${name} leaves its way in frame ${frames[i]!.index}: ${value} (from ${start} to ${end})`);
      if (i > 0 && total > tolerance && Math.abs(value - values[i - 1]!) > total / 3) jumps.push(`${name} jumps in frame ${frames[i]!.index}: ${values[i - 1]} → ${value} (of ${start} → ${end})`);
    });
  }
  expect(jumps, 'no frame changes the panel at once').toEqual([]);
}
/**
 * Logs every element that gains or loses focus from now on, the deepest one, through shadow roots — and, where the
 * drawer's change of form is under way as it does (`data-form-change`), says so. Read with `focusMoves()`.
 */
const watchFocus = (page: P) =>
  page.evaluate(() => {
    const w = window as any;
    w.focusMoves = [];
    if (w.focusWatched) return;
    w.focusWatched = true;
    const name = (el: Element) => [el.localName, ...[...el.classList].slice(0, 2)].join('.');
    const changing = () => (document.querySelector('tanrei-navigation-drawer')?.hasAttribute('data-form-change') ? ' (changing form)' : '');
    for (const type of ['focusin', 'focusout']) document.addEventListener(type, (event) => w.focusMoves.push(`${type} ${name(event.composedPath()[0] as Element)}${changing()}`), true);
  });
const focusMoves = (page: P): Promise<string[]> => page.evaluate(() => (window as any).focusMoves);
/** What `names` read is the same in every frame of the change. */
function expectSteady(seen: Frames, names: string[]) {
  const frames = course(seen);
  const changed = names.filter((name) => frames.some((frame) => frame.probe[name] !== frames[0]!.probe[name]));
  expect(changed.map((name) => `${name}: ${frames.map((frame) => frame.probe[name]).join(' → ')}`), 'the panel keeps its look').toEqual([]);
}

/** An open modal fixture's window and its drawing: opened after a pointer press, as from a menu button (no focus ring). */
async function modalWindow(page: P, fixture: Fixture, options: Parameters<typeof mountFixtures>[2] = {}) {
  await page.setViewportSize(drawerWindow(fixture.id));
  await mount(page, [{ ...fixture, props: { ...fixture.props, open: false } }], options);
  // A menu button pressed with the pointer opens it, and is gone from the picture once it has.
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="opener" style="position:fixed;inset-inline-end:0;inset-block-end:0">Menu</button>'));
  await page.locator('#opener').click();
  await page.locator('tanrei-navigation-drawer').evaluate((el: any) => (el.open = true));
  await page.locator('tanrei-navigation-drawer').evaluate((el: any) => el.updateComplete);
  await page.locator('#opener').evaluate((el) => el.remove());
}

// ---- the filter (NVD-79…95) ----

/** A fixture of the spec's, by its id. */
const fx = (id: string): Fixture => {
  const found = spec.fixtures.find((f) => f.id === id);
  if (!found) throw new Error(`no fixture ${id}`);
  return found;
};
/** The filter field (the text input's host), its native input, the status line and the status. */
const field = (page: P, id: string) => drawer(page, id).locator('.filter');
const fieldInput = (page: P, id: string) => field(page, id).locator('input');
const statusLine = (page: P, id: string) => drawer(page, id).locator('.filter-status');
const said = (page: P, id: string) => drawer(page, id).locator('.filter-said');
/** A destination or a group's row by its label: its host (a drawer's labels are unique in the fixtures). */
const byLabel = (page: P, id: string, label: string) => drawer(page, id).locator(`tanrei-navigation-drawer-item[label="${label}"], tanrei-navigation-drawer-group[label="${label}"]`);
/** The labels of the cells a filter shows, in reading order. */
const shownLabels = (page: P, id: string) =>
  drawer(page, id).evaluate((el) =>
    [...el.querySelectorAll<HTMLElement & { label: string }>('tanrei-navigation-drawer-item, tanrei-navigation-drawer-group')].filter((cell) => cell.checkVisibility({ visibilityProperty: true })).map((cell) => cell.label),
  );
/** Every filterchange, toggle, change and reselect the drawers emit, in order; a link's change is cancelled (no page is left). */
const wireFilter = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const r of document.querySelectorAll<any>('tanrei-navigation-drawer')) {
      r.addEventListener('filterchange', (e: any) => log.push(`filterchange:${e.detail.value}:${r.filterValue}`));
      r.addEventListener('toggle', (e: any) => log.push(`toggle:${e.target.label}:${e.detail.open}`));
      for (const type of ['change', 'reselect']) {
        r.addEventListener(type, (e: any) => {
          log.push(`${type}:${e.detail.value}`);
          if (e.cancelable) e.preventDefault();
        });
      }
    }
  });
/** The deepest focused element: its id, its class or its tag, and the label of the drawer cell that holds it. */
const focusedAt = (page: P) =>
  page.evaluate(() => {
    let deep: Element | null = document.activeElement;
    while (deep?.shadowRoot?.activeElement) deep = deep.shadowRoot.activeElement;
    let cell: Element | null = deep;
    while (cell && !/^tanrei-navigation-drawer-(item|group)$/.test(cell.localName)) cell = (cell.getRootNode() as ShadowRoot).host ?? null;
    return { tag: deep?.localName ?? null, label: (cell as any)?.label ?? null };
  });
const SIDEBAR = fx('filter-empty-field').items!;

test.describe('filter', () => {
  test('NVD-79: the field stands after the header, filter.gap above what it narrows, inside the padding; a medium text input in a medium drawer, a small one in a small drawer; a collapsed drawer draws none and keeps the text', async ({ page }) => {
    await mount(page, [fx('filter'), fx('filter-compact'), { id: 'col', props: { ...fx('filter').props, collapsible: true, expanded: false }, items: [MENU, ...SIDEBAR.map((x) => ({ ...x, props: { ...x.props, icon: 'folder' } }))] }]);
    const [pad, padBlock, gap] = await Promise.all([T('container-padding-inline'), T('container-padding-block'), T('filter-gap')].map((n) => px(page, n)));
    const [medium, small] = await Promise.all(['--tanrei-comp-input-box-stacked-container-height-medium', '--tanrei-comp-input-box-stacked-container-height-small'].map((n) => px(page, n)));
    const p = await bounds(panel(page, 'filter'));
    const f = await bounds(field(page, 'filter'));
    expect(f.x - p.x).toBeCloseTo(pad, 0);
    expect(f.y - p.y).toBeCloseTo(padBlock, 0);
    expect(f.height).toBeCloseTo(medium, 0);
    await expect(field(page, 'filter')).toHaveAttribute('type', 'search');
    await expect(field(page, 'filter')).toHaveAttribute('variant', 'stacked');
    const line = await bounds(statusLine(page, 'filter'));
    expect(line.y - (f.y + f.height)).toBeCloseTo(gap, 0);
    expect((await bounds(field(page, 'filter-compact'))).height).toBeCloseTo(small, 0);
    // The field stays where it is while the items scroll (it is outside the scroller).
    expect(await field(page, 'filter').evaluate((el) => !!el.closest('.items'))).toBe(false);
    // Collapsed: no field, every top-level cell drawn, the text kept; expanded again, the filter applies again.
    await expect(field(page, 'col')).toHaveCount(0);
    expect(await shownLabels(page, 'col')).toEqual(['Getting started', 'Foundations', 'Components', 'Project', 'Source code']);
    await setProps(page, 'col', { expanded: true });
    await expect(field(page, 'col')).toHaveCount(1);
    expect(await shownLabels(page, 'col')).toEqual(['Components', 'Navigation drawer']);
    expect(await drawer(page, 'col').evaluate((el: any) => el.filterValue)).toBe('dr');
  });

  test('NVD-80: each change the person makes emits filterchange once with the new text, filterValue set first; a value the product sets is shown and applied and emits nothing', async ({ page }) => {
    await mount(page, [fx('filter-empty-field')]);
    await wireFilter(page);
    await fieldInput(page, 'filter-empty-field').focus();
    await page.keyboard.type('na');
    await page.keyboard.press('Backspace');
    expect(await log(page)).toEqual(['filterchange:n:n', 'filterchange:na:na', 'filterchange:n:n']);
    await setProps(page, 'filter-empty-field', { filterValue: 'tabs' });
    await expect(fieldInput(page, 'filter-empty-field')).toHaveValue('tabs');
    expect(await shownLabels(page, 'filter-empty-field')).toEqual(['Components', 'Tabs']);
    expect(await log(page)).toHaveLength(3);
  });

  test('NVD-81: a row matches while its label holds every word, in any order, without regard to case, width or marks — its label alone; disabled rows match and stay disabled', async ({ page }) => {
    const items: FixtureItem[] = [
      d('resume', 'Résumé', '', { supportingText: 'curriculum' }),
      d('wide', 'ＴＯＫＥＮＳ list', '', { trailingText: 'tokens' }),
      d('off', 'Settings', '', { disabled: true }),
      d('nav', 'Navigation drawer'),
    ];
    await mount(page, [fixture('m', items, { value: '', filterable: true, filterLabel: 'Filter', filterCountText: 'Matches: {count}', filterEmptyText: 'No matches' })]);
    const shownFor = async (text: string) => {
      await setProps(page, 'm', { filterValue: text });
      return shownLabels(page, 'm');
    };
    expect(await shownFor('nav dr')).toEqual(['Navigation drawer']);
    expect(await shownFor('DR NAV')).toEqual(['Navigation drawer']);
    expect(await shownFor('drawer')).toEqual(['Navigation drawer']);
    expect(await shownFor('resume')).toEqual(['Résumé']);
    expect(await shownFor('tokens')).toEqual(['ＴＯＫＥＮＳ list']);
    // The supporting text and the trailing text are not compared.
    expect(await shownFor('curriculum')).toEqual([]);
    expect(await shownFor('sett')).toEqual(['Settings']);
    expect(await byLabel(page, 'm', 'Settings').evaluate((el: any) => el.disabled)).toBe(true);
    // White space alone applies no filter.
    expect(await shownFor('   ')).toEqual(['Résumé', 'ＴＯＫＥＮＳ list', 'Settings', 'Navigation drawer']);
  });

  test('NVD-82: filter keeps each match, the groups that hold one, and the whole of a group found by its name; everything else and a section left empty are hidden, with nothing changed of them', async ({ page }) => {
    const sections: FixtureItem[] = [section('Mail', [d('inbox', 'Inbox'), d('sent', 'Sent')], { divider: false }), section('Labels', [d('work', 'Work'), d('home', 'Home')], { divider: true })];
    await mount(page, [fx('filter'), fx('filter-group'), fixture('sec', sections, { value: 'inbox', filterable: true, filterLabel: 'Filter', filterValue: 'work', filterCountText: 'Matches: {count}' })]);
    expect(await shownLabels(page, 'filter')).toEqual(['Components', 'Navigation drawer']);
    for (const label of ['Getting started', 'Foundations', 'Project', 'Source code', 'Button']) await expect(byLabel(page, 'filter', label)).toHaveAttribute('data-filter-hidden', '');
    // Found by its name: the group is shown closed, as its open says, and opening it shows all it holds.
    expect(await shownLabels(page, 'filter-group')).toEqual(['Foundations']);
    await expect(byLabel(page, 'filter-group', 'Foundations')).not.toHaveAttribute('open', '');
    await byLabel(page, 'filter-group', 'Foundations').locator('.cell').first().click();
    expect(await shownLabels(page, 'filter-group')).toEqual(['Foundations', 'Principles', 'Color', 'Typography']);
    // A section with no row shown is hidden with its heading and its divider; the other keeps both.
    const sectionShown = (n: number) => drawer(page, 'sec').locator('tanrei-navigation-drawer-section').nth(n).evaluate((el) => el.checkVisibility());
    expect([await sectionShown(0), await sectionShown(1)]).toEqual([false, true]);
    expect(await drawer(page, 'sec').locator('tanrei-navigation-drawer-section').nth(1).locator('tanrei-divider').count()).toBe(1);
    // Emptied, every row is shown as it was; the selection was kept.
    await setProps(page, 'sec', { filterValue: '' });
    expect(await shownLabels(page, 'sec')).toEqual(['Inbox', 'Sent', 'Work', 'Home']);
    await expect(item(page, 'sec', 0).locator('.cell')).toHaveAttribute('aria-current', 'page');
  });

  test('NVD-84: a closed group that holds a match is drawn open for the filter, at once, without writing open or emitting toggle; the person’s open and close are real; emptied, it is as its open says', async ({ page }) => {
    await mount(page, [fx('filter-empty-field')]);
    await wireFilter(page);
    const foundations = byLabel(page, 'filter-empty-field', 'Foundations');
    const started = byLabel(page, 'filter-empty-field', 'Getting started');
    const row = (group: Locator) => group.locator('.cell').first();
    await setProps(page, 'filter-empty-field', { filterValue: 'color' });
    await expect(foundations).not.toHaveAttribute('open', '');
    await expect(row(foundations)).toHaveAttribute('aria-expanded', 'true');
    expect(await motionCount(foundations.locator('.items'))).toBe(0);
    // Emptied: closed again at once, and nothing emitted.
    await setProps(page, 'filter-empty-field', { filterValue: '' });
    await expect(row(foundations)).toHaveAttribute('aria-expanded', 'false');
    expect(await log(page)).toEqual([]);
    // During a filter the person opens a group found by its name: one toggle, and it stays open afterwards.
    await setProps(page, 'filter-empty-field', { filterValue: 'found' });
    await row(foundations).click();
    await setProps(page, 'filter-empty-field', { filterValue: '' });
    expect(await log(page)).toEqual(['toggle:Foundations:true']);
    await expect(foundations).toHaveAttribute('open', '');
    // A group the filter opened, closed by the person: drawn closed, its open unchanged, nothing emitted; the filter
    // opens it again once its text changes.
    await setProps(page, 'filter-empty-field', { filterValue: 'web' });
    await expect(row(started)).toHaveAttribute('aria-expanded', 'true');
    await row(started).click();
    await expect(row(started)).toHaveAttribute('aria-expanded', 'false');
    await expect(started).not.toHaveAttribute('open', '');
    expect(await log(page)).toEqual(['toggle:Foundations:true']);
    await setProps(page, 'filter-empty-field', { filterValue: 'we' });
    await expect(row(started)).toHaveAttribute('aria-expanded', 'true');
  });

  test('NVD-85: a row that matches is drawn as it is without a filter — no run of its label marked, no element of its own — and is named by its whole label', async ({ page }) => {
    await mount(page, [fx('filter-matches'), { id: 'plain', props: { ...fx('filter-matches').props, filterValue: '' }, items: SIDEBAR }]);
    const look = (id: string, label: string) =>
      byLabel(page, id, label)
        .locator('.label')
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return { color: style.color, fill: style.backgroundColor, weight: style.fontWeight, elements: el.children.length, text: el.textContent };
        });
    for (const label of ['Navigation bar', 'Navigation drawer']) {
      const drawn = await look('filter-matches', label);
      expect(drawn).toEqual(await look('plain', label));
      expect([drawn.elements, drawn.text]).toEqual([0, label]);
      await expect(byLabel(page, 'filter-matches', label).locator('.cell')).toHaveAttribute('aria-label', label);
    }
    // Nothing of the drawer's is drawn in a label while a filter is applied: no mark anywhere.
    expect(await drawer(page, 'filter-matches').evaluate((el) => [...el.querySelectorAll('*')].filter((cell) => cell.shadowRoot?.querySelector('mark')).length)).toBe(0);
  });

  test('NVD-86: the first match is active while focus stays in the field — drawn as the focused row; Enter takes it, Down Arrow moves focus to it; Escape empties, then returns focus to where the chord took it from', async ({ page }) => {
    await mount(page, [fx('filter-matches')]);
    await wireFilter(page);
    const bar = byLabel(page, 'filter-matches', 'Navigation bar');
    await expect(bar).not.toHaveAttribute('data-filter-active', '');
    await fieldInput(page, 'filter-matches').focus();
    await expect(bar).toHaveAttribute('data-filter-active', '');
    expect(await focusedAt(page)).toEqual({ tag: 'input', label: null });
    // Drawn with the focused state's paints and the focus ring.
    await expect.poll(() => bar.locator('.container').evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    // The pointer over another row does not make it the active match.
    await byLabel(page, 'filter-matches', 'Components').locator('.cell').first().hover();
    await expect(bar).toHaveAttribute('data-filter-active', '');
    // Enter takes it, as Enter on its row would (a link: the drawer says change, which the test cancels).
    await page.keyboard.press('Enter');
    expect(await log(page)).toEqual(['change:/components/navigation-bar/']);
    expect((await focusedAt(page)).tag).toBe('input');
    // Typing goes on in the field; a new first match is the active one.
    await page.keyboard.press('End');
    await page.keyboard.type(' dr');
    await expect(byLabel(page, 'filter-matches', 'Navigation drawer')).toHaveAttribute('data-filter-active', '');
    await expect(bar).not.toHaveAttribute('data-filter-active', '');
    // Down Arrow moves focus to it, and changes nothing else.
    await page.keyboard.press('ArrowDown');
    expect(await focusedAt(page)).toEqual({ tag: 'a', label: 'Navigation drawer' });
    expect(await log(page)).toEqual(['change:/components/navigation-bar/', 'filterchange:nav :nav ', 'filterchange:nav d:nav d', 'filterchange:nav dr:nav dr']);
    // No row is active while focus is not in the field.
    await expect(byLabel(page, 'filter-matches', 'Navigation drawer')).not.toHaveAttribute('data-filter-active', '');
    // Escape in the field: with text it empties it and keeps focus; empty, back to where "/" came from.
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="before">Before</button>'));
    await page.locator('#before').focus();
    await page.keyboard.press('/');
    expect((await focusedAt(page)).tag).toBe('input');
    await page.keyboard.press('Escape');
    await expect(fieldInput(page, 'filter-matches')).toHaveValue('');
    expect((await focusedAt(page)).tag).toBe('input');
    expect((await log(page)).at(-1)).toBe('filterchange::');
    await page.keyboard.press('Escape');
    expect((await focusedAt(page)).tag).toBe('button');
  });

  test('NVD-87: the empty field draws the chord with the keyboard shortcut and exposes it as aria-keyshortcuts; "/" anywhere focuses the field, typed in a text field it is typed; a collapsed drawer expands first; of two drawers, or a drawer and a search, the first keeps it', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('filter-empty-field'), { id: 'second', props: { ...fx('filter-empty-field').props }, items: SIDEBAR }]);
    const hint = drawer(page, 'filter-empty-field').locator('.filter-hint');
    await expect(hint).toBeVisible();
    await expect(hint).toHaveAttribute('aria-hidden', 'true');
    await expect(fieldInput(page, 'filter-empty-field')).toHaveAttribute('aria-keyshortcuts', '/');
    await expect(fieldInput(page, 'second')).not.toHaveAttribute('aria-keyshortcuts', /./);
    expect(seen.some((w) => w.includes('NVD-87') && w.includes('another navigation drawer or search'))).toBe(true);
    await page.mouse.click(700, 5);
    await page.keyboard.press('/');
    await expect(fieldInput(page, 'filter-empty-field')).toBeFocused();
    await expect(fieldInput(page, 'filter-empty-field')).toHaveValue('');
    // The hint is hidden while the field has focus.
    await expect(hint).toBeHidden();
    // In a text field of the page "/" is typed there.
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<input id="other">'));
    await page.locator('#other').focus();
    await page.keyboard.press('/');
    await expect(page.locator('#other')).toHaveValue('/');
    // A search shown after the drawer finds the chord taken: one owner per chord, for the searches and the drawers alike.
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<tanrei-search id="later" label="Search" bind-shortcut shortcut="/"></tanrei-search>'));
    await expect.poll(() => seen.some((w) => w.includes('SRC-39') && w.includes('another search or navigation drawer'))).toBe(true);
    await page.locator('#later').evaluate((el) => el.remove());
    // Removed, the first gives the chord to the second.
    await drawer(page, 'filter-empty-field').evaluate((el) => el.remove());
    await expect(fieldInput(page, 'second')).toHaveAttribute('aria-keyshortcuts', '/');
    // Collapsed: the chord expands the drawer (expandedchange) and then focuses its field.
    await mount(page, [{ id: 'col', props: { ...fx('filter-empty-field').props, collapsible: true, expanded: false }, items: [MENU, ...SIDEBAR.map((x) => ({ ...x, props: { ...x.props, icon: 'folder' } }))] }]);
    await wire(page);
    await page.mouse.click(700, 5);
    await page.keyboard.press('/');
    await expect(fieldInput(page, 'col')).toBeFocused();
    expect(await log(page)).toEqual(['expandedchange:true:true:true']);
  });

  test('NVD-88: focusFilter() does what the chord does; a closed modal drawer gives its field focus when it next opens', async ({ page }) => {
    await mount(page, [fx('filter-empty-field'), { id: 'modal', props: { ...fx('filter-empty-field').props, variant: 'modal', open: false, filterShortcut: [] }, items: SIDEBAR }]);
    await drawer(page, 'filter-empty-field').evaluate((el: any) => el.focusFilter());
    await expect(fieldInput(page, 'filter-empty-field')).toBeFocused();
    await drawer(page, 'modal').evaluate((el: any) => el.focusFilter());
    await expect(fieldInput(page, 'modal')).not.toBeFocused();
    await setProps(page, 'modal', { open: true });
    await expect(fieldInput(page, 'modal')).toBeFocused();
  });

  test('NVD-89: while the field holds text its end is a small text Button showing close, named by filterClearLabel, never with the hint; activating it empties the field and gives it focus', async ({ page }) => {
    await mount(page, [fx('filter')]);
    await wireFilter(page);
    const clear = drawer(page, 'filter').locator('.filter-clear');
    await expect(clear).toHaveAttribute('variant', 'text');
    await expect(clear).toHaveAttribute('size', 'small');
    await expect(clear.locator('button')).toHaveAccessibleName('Clear');
    await expect(drawer(page, 'filter').locator('.filter-hint')).toBeHidden();
    await clear.click();
    await expect(fieldInput(page, 'filter')).toHaveValue('');
    await expect(fieldInput(page, 'filter')).toBeFocused();
    await expect(clear).toHaveCount(0);
    expect(await log(page)).toEqual(['filterchange::']);
  });

  test('NVD-90: a status line at the top of the results — the count in filter.status, inset as a row’s content, or the words for none; filterCountHidden draws no count', async ({ page }) => {
    await mount(page, [fx('filter'), fx('filter-count-hidden'), fx('filter-none')]);
    await expect(statusLine(page, 'filter')).toHaveText('Matches: 1');
    await expect(statusLine(page, 'filter')).toHaveAttribute('aria-hidden', 'true');
    const [pad, itemPad] = await Promise.all([T('container-padding-inline'), T('item-padding-inline-medium')].map((n) => px(page, n)));
    const look = await statusLine(page, 'filter').evaluate((el) => {
      const style = getComputedStyle(el);
      return { start: parseFloat(style.paddingInlineStart), color: style.color, size: style.fontSize };
    });
    expect(look.start).toBeCloseTo(pad + itemPad, 0);
    expect(look.color).toBe(await resolveColor(page, T('filter-status-color')));
    // The first row follows the line.
    const line = await bounds(statusLine(page, 'filter'));
    expect((await bounds(byLabel(page, 'filter', 'Components'))).y).toBeGreaterThanOrEqual(line.y + line.height - 0.5);
    await expect(statusLine(page, 'filter-count-hidden')).toHaveCount(0);
    expect(await shownLabels(page, 'filter-none')).toEqual([]);
    await expect(statusLine(page, 'filter-none')).toHaveText('No matches');
  });

  test('NVD-91: once the result has stayed for one second the drawer’s status says the count, or the words for none, politely; emptied, it says nothing; the status is not drawn', async ({ page }) => {
    await mount(page, [fx('filter-empty-field'), { id: 'hidden-count', props: { ...fx('filter-empty-field').props, filterCountHidden: true, filterShortcut: [] }, items: SIDEBAR }]);
    await expect(said(page, 'filter-empty-field')).toHaveAttribute('role', 'status');
    await expect(said(page, 'filter-empty-field')).toHaveAttribute('aria-atomic', 'true');
    expect(await said(page, 'filter-empty-field').evaluate((el) => el.getBoundingClientRect().width <= 1 && getComputedStyle(el).clipPath !== 'none')).toBe(true);
    await holdClock(page);
    await fieldInput(page, 'filter-empty-field').fill('dr');
    await page.clock.runFor(999);
    await expect(said(page, 'filter-empty-field')).toHaveText('');
    await page.clock.runFor(1);
    await expect(said(page, 'filter-empty-field')).toHaveText('Matches: 1');
    await fieldInput(page, 'filter-empty-field').fill('zzz');
    await expect(said(page, 'filter-empty-field')).toHaveText('');
    await page.clock.runFor(1000);
    await expect(said(page, 'filter-empty-field')).toHaveText('No matches');
    await fieldInput(page, 'filter-empty-field').fill('');
    await page.clock.runFor(1000);
    await expect(said(page, 'filter-empty-field')).toHaveText('');
    // With the count hidden it is still said.
    await fieldInput(page, 'hidden-count').fill('dr');
    await page.clock.runFor(1000);
    await expect(said(page, 'hidden-count')).toHaveText('Matches: 1');
    await releaseClock(page);
  });

  test('NVD-92: a filter changes nothing but what is drawn; the items go to their start as the text changes and back to where they stood once it is emptied', async ({ page }) => {
    const many: FixtureItem[] = Array.from({ length: 30 }, (_, n) => d(`p${n}`, `Page ${n}`));
    await mount(page, [fixture('long', many, { value: 'p3', filterable: true, filterLabel: 'Filter', filterCountText: 'Matches: {count}', filterEmptyText: 'No matches', filterShortcut: [] })]);
    await wireFilter(page);
    await drawer(page, 'long').evaluate((el: any) => (el.scrollOffset = 200));
    await fieldInput(page, 'long').fill('page 2');
    await expect.poll(() => drawer(page, 'long').evaluate((el: any) => el.scrollOffset)).toBe(0);
    await fieldInput(page, 'long').fill('');
    await expect.poll(() => drawer(page, 'long').evaluate((el: any) => el.scrollOffset)).toBe(200);
    expect(await drawer(page, 'long').evaluate((el: any) => [el.value, el.expanded, el.open])).toEqual(['p3', true, true]);
    expect((await log(page)).filter((entry) => !entry.startsWith('filterchange'))).toEqual([]);
  });

  test('NVD-93: a filter that hides the focused row moves focus to the field; Escape on a row of a standard drawer opens the groups the filter opened around it, empties the filter and keeps focus there; a modal drawer closes', async ({ page }) => {
    await mount(page, [fx('filter-matches')]);
    await wireFilter(page);
    await setProps(page, 'filter-matches', { filterValue: 'tabs' });
    await byLabel(page, 'filter-matches', 'Tabs').locator('.cell').focus();
    await setProps(page, 'filter-matches', { filterValue: 'nav' });
    await expect(fieldInput(page, 'filter-matches')).toBeFocused();
    // Escape on a row: emptied, and the row keeps focus.
    await fieldInput(page, 'filter-matches').focus();
    await page.keyboard.press('ArrowDown');
    expect((await focusedAt(page)).label).toBe('Navigation bar');
    await page.keyboard.press('Escape');
    await expect(fieldInput(page, 'filter-matches')).toHaveValue('');
    expect((await focusedAt(page)).label).toBe('Navigation bar');
    expect((await log(page)).at(-1)).toBe('filterchange::');
    // A row shown only because the filter opened its group: the group is opened as the person would open it, so that
    // the row stays shown.
    await setProps(page, 'filter-matches', { filterValue: 'web' });
    await fieldInput(page, 'filter-matches').focus();
    await page.keyboard.press('ArrowDown');
    expect((await focusedAt(page)).label).toBe('Web');
    await page.keyboard.press('Escape');
    await expect(byLabel(page, 'filter-matches', 'Getting started')).toHaveAttribute('open', '');
    expect((await log(page)).slice(-2)).toEqual(['toggle:Getting started:true', 'filterchange::']);
    expect((await focusedAt(page)).label).toBe('Web');
    expect(await byLabel(page, 'filter-matches', 'Web').evaluate((el) => el.checkVisibility({ visibilityProperty: true }))).toBe(true);
    // Modal: Escape closes it, and the filter is left as it is.
    await mount(page, [{ id: 'modal', props: { ...fx('filter').props, variant: 'modal', open: true }, items: SIDEBAR }]);
    await page.locator('[data-fixture="modal"] tanrei-navigation-drawer-item[label="Navigation drawer"]').locator('.cell').focus();
    await page.keyboard.press('Escape');
    await expect.poll(() => drawer(page, 'modal').evaluate((el: any) => el.open)).toBe(false);
    expect(await drawer(page, 'modal').evaluate((el: any) => el.filterValue)).toBe('dr');
  });

  test('NVD-94: every change a filter makes is drawn at once — rows, and groups opened and closed for it — without the motion of a group', async ({ page }) => {
    await mount(page, [fx('filter-empty-field')]);
    const components = byLabel(page, 'filter-empty-field', 'Foundations');
    const motion = async () => ({ running: await motionCount(components.locator('.items')), rows: await components.locator('.items').evaluate((el) => getComputedStyle(el).gridTemplateRows) });
    await setProps(page, 'filter-empty-field', { filterValue: 'color' });
    const opened = await motion();
    expect(opened.running).toBe(0);
    expect(opened.rows).not.toBe('0px');
    await setProps(page, 'filter-empty-field', { filterValue: '' });
    expect((await motion()).running).toBe(0);
  });

  test('NVD-95: the field is a search field named by filterLabel that controls the list, before the items; positions and sizes count the rows shown; an empty filterLabel is reported', async ({ page }) => {
    const seen = warnings(page);
    await mount(page, [fx('filter'), { id: 'bare', props: { ...fx('filter').props, filterLabel: '', filterShortcut: [] }, items: SIDEBAR }]);
    const input = fieldInput(page, 'filter');
    await expect(input).toHaveAttribute('type', 'search');
    await expect(input).toHaveAccessibleName('Filter navigation');
    expect(await input.evaluate((el: any) => el.ariaControlsElements?.[0]?.getAttribute('part'))).toBe('content');
    // Before the items in the order focus takes.
    expect(await drawer(page, 'filter').evaluate((el) => !!(el.shadowRoot!.querySelector('.filter')!.compareDocumentPosition(el.shadowRoot!.querySelector('.items')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    // The Components group's list holds one shown item; the top level one shown group.
    await expect(byLabel(page, 'filter', 'Navigation drawer')).toHaveAttribute('aria-posinset', '1');
    await expect(byLabel(page, 'filter', 'Navigation drawer')).toHaveAttribute('aria-setsize', '1');
    await expect(byLabel(page, 'filter', 'Components')).toHaveAttribute('aria-setsize', '1');
    expect(await shownLabels(page, 'bare')).toEqual(['Components', 'Navigation drawer']);
    expect(seen.some((w) => w.includes('NVD-95') && w.includes('filterLabel is empty'))).toBe(true);
  });

  test('no axe violations with a filter applied, matching nothing and with focus in the field', async ({ page }) => {
    await mount(page, only('filter-empty-field', 'filter', 'filter-count-hidden', 'filter-group', 'filter-matches', 'filter-none', 'filter-compact'), { reducedMotion: true });
    await fieldInput(page, 'filter-matches').focus();
    const results = await new AxeBuilder({ page }).include('.stage').analyze();
    expect(results.violations, results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')).toEqual([]);
  });
});

// ---- the width (NVD-96…104) ----

/** The drawer's resize handle (its host in the drawer's shadow root), and the separator inside it. */
const resizer = (page: P, id: string) => drawer(page, id).locator('tanrei-handle');
const separator = (page: P, id: string) => resizer(page, id).locator('[role="separator"]');
/** The drawer's drawn width: its host's (the start inset is 0 here). */
const drawnWidth = async (page: P, id: string) => (await bounds(drawer(page, id))).width;
/** Every `widthchange` and `expandedchange` of the page's drawers, with the property the drawer had written when it fired. */
const listenResize = (page: P) =>
  page.evaluate(() => {
    const log: string[] = ((window as any).resizeLog = []);
    for (const el of document.querySelectorAll('tanrei-navigation-drawer')) {
      const own = el as unknown as { width: number | null; expanded: boolean };
      el.addEventListener('widthchange', (e) => log.push(`width ${(e as CustomEvent).detail.width} set ${own.width}`));
      el.addEventListener('expandedchange', (e) => log.push(`expanded ${(e as CustomEvent).detail.expanded} set ${own.expanded}`));
    }
  });
const resizeLog = (page: P): Promise<string[]> => page.evaluate(() => (window as any).resizeLog);
const clearResizeLog = (page: P) => page.evaluate(() => ((window as any).resizeLog.length = 0));
/** Where a press on the edge is taken: the first pixel past the edge (the handle's target lies wholly beside the drawer), at a height from the drawer's top. */
const edgeAt = async (page: P, id: string, fromTop = 300) => {
  const box = await bounds(drawer(page, id));
  const rtl = await drawer(page, id).evaluate((el) => getComputedStyle(el).direction === 'rtl');
  return { x: rtl ? box.x - 1 : box.x + box.width, y: box.y + fromTop };
};
/** A drag on the edge: pressed at `fromTop`, moved by each of `steps` (inline distances from the press), released. Returns the width drawn after each move. */
const dragEdge = async (page: P, id: string, steps: number[], { fromTop = 300, release = true } = {}) => {
  const at = await edgeAt(page, id, fromTop);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  const widths: number[] = [];
  for (const dx of steps) {
    await page.mouse.move(at.x + dx, at.y);
    widths.push(await drawnWidth(page, id));
  }
  if (release) await page.mouse.up();
  return widths;
};
const SIDE = [d('inbox', 'Inbox', 'inbox', { trailingText: '24' }), d('sent', 'Sent', 'send'), d('drafts', 'Drafts', 'draft')];
/** A window wide enough for the greatest width, and tall enough for three of the 560-high stages. */
const wide = (page: P) => page.setViewportSize({ width: 1280, height: 1800 });

test.describe('resizable', () => {
  test('NVD-96: a standard drawer that is open, expanded or collapsed, has a Handle with axis horizontal, size medium and reach edge beside its end edge, its box at the middle of its target, which starts at the edge, halfway down; a modal drawer, a collapsible modal drawer’s column, a closed drawer and resizable false have none', async ({ page }) => {
    await wide(page);
    await mount(page, [
      fixture('open', SIDE),
      rail('folded', SIDE),
      fixture('closed', SIDE, { open: false }),
      fixture('off', SIDE, { resizable: false }),
      rail('column', SIDE, { variant: 'modal', open: false }),
    ]);
    for (const id of ['open', 'folded']) {
      await expect(resizer(page, id), id).toHaveCount(1);
      await expect(resizer(page, id), id).toHaveAttribute('axis', 'horizontal');
      await expect(resizer(page, id), id).toHaveAttribute('size', 'medium');
      await expect(resizer(page, id), id).toHaveAttribute('reach', 'edge');
      const edge = await bounds(drawer(page, id));
      const box = await bounds(resizer(page, id).locator('.container'));
      const reach = await px(page, '--tanrei-sys-target-pointer');
      expect(box.x + box.width / 2, id).toBeCloseTo(edge.x + edge.width + reach / 2, 0);
      expect(box.y + box.height / 2, id).toBeCloseTo(edge.y + edge.height / 2, 0);
    }
    for (const id of ['closed', 'off', 'column']) await expect(resizer(page, id), id).toHaveCount(0);
    // The host says whether it draws one (data-resize), for an app shell to start its main content past the target (APS-8).
    for (const id of ['open', 'folded']) await expect(drawer(page, id), id).toHaveAttribute('data-resize', '');
    for (const id of ['closed', 'off', 'column']) await expect(drawer(page, id), id).not.toHaveAttribute('data-resize');
    await expect(drawer(page, 'off')).toHaveAttribute('resizable', 'false');
    // Turned on again, it has one.
    await drawer(page, 'off').evaluate((el: any) => (el.resizable = true));
    await expect(resizer(page, 'off')).toHaveCount(1);
    await expect(drawer(page, 'off')).toHaveAttribute('data-resize', '');
  });

  test('NVD-96, APS-8: a drawer that is connected writes the attributes an app shell reads (its handle’s `data-resize`) before it first reads the cascade, so the page is styled once with them, not with the shell’s band taken away first', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('open', SIDE)]);
    // A drawer made and connected now, as a page's module upgrades one: what each of its reads of the cascade found on it.
    const found = await page.evaluate(() => {
      const made = document.createElement('tanrei-navigation-drawer');
      made.setAttribute('responsive', '');
      made.setAttribute('label', 'Mail');
      const seen: (string | null)[] = [];
      const read = window.getComputedStyle;
      window.getComputedStyle = function (element: Element, pseudo?: string | null) {
        if (element === made) seen.push(made.getAttribute('data-resize'));
        return read.call(window, element, pseudo);
      };
      try {
        document.body.append(made);
      } finally {
        window.getComputedStyle = read;
      }
      made.remove();
      return seen;
    });
    expect(found.length, 'the drawer reads its widths from the cascade as it connects (NVD-53)').toBeGreaterThan(0);
    expect(found[0], 'its handle is written before its first read').toBe('');
  });

  test('NVD-96: a press is taken along the edge’s whole height — 10 from its top and its bottom — wholly over the content, from the end edge; the drawer’s last pixel is its row’s; the line is out of sight at rest and comes into sight with the resize cursor; a drag from the band’s far side resizes', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('open', SIDE)]);
    const edge = await bounds(drawer(page, 'open'));
    const reach = await px(page, '--tanrei-sys-target-pointer');
    const hit = (x: number, y: number) => drawer(page, 'open').evaluate((el, [hx, hy]) => el.shadowRoot!.elementFromPoint(hx!, hy!)?.localName ?? null, [x, y]);
    const end = edge.x + edge.width;
    for (const y of [edge.y + 10, edge.y + edge.height - 10]) {
      expect(await hit(end + 1, y), `at the edge at ${y}`).toBe('tanrei-handle');
      expect(await hit(end + reach - 1, y), `at the target's far side at ${y}`).toBe('tanrei-handle');
      expect(await hit(end - 1, y), `over the drawer at ${y}`).not.toBe('tanrei-handle');
      expect(await hit(end + reach + 1, y), `past the target at ${y}`).not.toBe('tanrei-handle');
    }
    const line = resizer(page, 'open').locator('.capsule');
    expect(Number(await css(line, 'opacity'))).toBe(0);
    await page.mouse.move(end, edge.y + 10);
    await expect.poll(async () => Number(await css(line, 'opacity'))).toBe(1);
    await expect(resizer(page, 'open').locator('.container')).toHaveCSS('cursor', 'ew-resize');
    // A drag pressed at the band's far side, not on the edge, resizes the drawer.
    await listenResize(page);
    await page.mouse.move(end + reach - 2, edge.y + 300);
    await page.mouse.down();
    await page.mouse.move(end + reach - 2 + 40, edge.y + 300);
    expect(await drawnWidth(page, 'open')).toBe(edge.width + 40);
    await page.mouse.up();
    expect(await resizeLog(page)).toEqual([`width ${edge.width + 40} set ${edge.width + 40}`]);
  });

  test('NVD-96: where the items show a scrollbar that takes room, the target still lies wholly beside the drawer and the scrollbar is still taken', async ({ page, browserName }) => {
    await wide(page);
    // A scrollbar that takes room: Chromium's and WebKit's drawn by ::-webkit-scrollbar through the part, Firefox's by
    // scrollbar-width (which takes room where the platform's scrollbars are not overlaid). As Playwright launches them,
    // only WebKit draws it: Chromium runs with --hide-scrollbars, and headless Firefox's driver sets every element's
    // scrollbar-width to none (src/primitives/page-scroll-hold.test.ts), so both skip.
    const style = browserName === 'firefox' ? `tanrei-navigation-drawer::part(content) { scrollbar-width: auto; }` : `tanrei-navigation-drawer::part(content)::-webkit-scrollbar { width: 14px; background: #ddd; } tanrei-navigation-drawer::part(content)::-webkit-scrollbar-thumb { background: #888; }`;
    const many = Array.from({ length: 30 }, (_, n) => d(`d${n}`, `Destination ${n}`, 'inbox'));
    await mount(page, [fixture('long', many, { value: 'd0' })], { lead: `<style>${style}</style>` });
    const scroller = drawer(page, 'long').locator('.items');
    const room = await scroller.evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth);
    test.skip(room === 0, 'this engine overlays its scrollbars here: they take no room');
    const edge = await bounds(drawer(page, 'long'));
    const end = edge.x + edge.width;
    const hit = (x: number, y: number) => drawer(page, 'long').evaluate((el, [hx, hy]) => el.shadowRoot!.elementFromPoint(hx!, hy!)?.localName ?? null, [x, y]);
    const reach = await px(page, '--tanrei-sys-target-pointer');
    expect(await hit(end - room / 2, edge.y + 200), 'the scrollbar').not.toBe('tanrei-handle');
    expect(await hit(end + 2, edge.y + 200)).toBe('tanrei-handle');
    expect(await hit(end + reach - 2, edge.y + 200)).toBe('tanrei-handle');
    // Its thumb is still taken: a drag on it scrolls the items. WebKit on macOS scrolls an overflow off the main thread,
    // so the page learns the new position a frame or more after the release: the items' scroll event says it arrived.
    await scroller.evaluate((el: HTMLElement & { scrolled?: Promise<number> }) => {
      el.scrolled = new Promise((resolve) => el.addEventListener('scroll', () => resolve(el.scrollTop), { once: true }));
    });
    await page.mouse.move(end - room / 2, edge.y + 20);
    await page.mouse.down();
    await page.mouse.move(end - room / 2, edge.y + 200, { steps: 4 });
    await page.mouse.up();
    expect(await scroller.evaluate((el: HTMLElement & { scrolled?: Promise<number> }) => el.scrolled)).toBeGreaterThan(0);
  });

  test('NVD-97: width null is container.width, 320 is 320, 120 the least (200), 900 the greatest (400), and max-width 600 lets 900 be 600; a narrower parent holds it, and it comes back with the room, emitting nothing; collapsed and over the content it keeps its own widths', async ({ page }) => {
    await wide(page);
    const tok = async (name: string) => px(page, T(name));
    await mount(page, [
      fixture('given', SIDE),
      fixture('w320', SIDE, { width: 320 }),
      fixture('w120', SIDE, { width: 120 }),
      fixture('w900', SIDE, { width: 900 }),
      fixture('w900-600', SIDE, { width: 900, maxWidth: 600 }),
      rail('folded', SIDE, { width: 320 }),
      fixture('m', SIDE, { variant: 'modal', open: false, width: 320 }),
    ]);
    const [width, least, most] = await Promise.all([tok('container-width'), tok('container-min-width'), tok('container-max-width')]);
    expect([width, least, most]).toEqual([240, 200, 400]);
    expect(await drawnWidth(page, 'given')).toBe(width);
    expect(await drawnWidth(page, 'w320')).toBe(320);
    expect(await drawnWidth(page, 'w120')).toBe(least);
    expect(await drawnWidth(page, 'w900')).toBe(most);
    expect(await drawnWidth(page, 'w900-600')).toBe(600);
    expect(await drawnWidth(page, 'folded')).toBe(await px(page, T('collapsed-container-width-medium')));
    // The rows are laid out at the width.
    expect((await bounds(box(page, 'w320', 0))).width).toBe(320 - 2 * (await tok('container-padding-inline')));
    // A parent narrower than the width holds it there, and gives it back when it is wide again; nothing is emitted.
    await listenResize(page);
    const stage = page.locator('[data-fixture="w320"]');
    // The stage's padding at its end is 16: its content box is 260 wide.
    await restyle(stage, { 'inline-size': '276px' });
    await expect.poll(() => drawnWidth(page, 'w320')).toBe(260);
    await restyle(stage, { 'inline-size': '400px' });
    await expect.poll(() => drawnWidth(page, 'w320')).toBe(320);
    expect(await resizeLog(page)).toEqual([]);
    // Over the content it is container.width.
    await drawer(page, 'm').evaluate((el: any) => (el.open = true));
    await expect.poll(async () => (await bounds(drawer(page, 'm').locator('dialog'))).width).toBe(width);
  });

  test('NVD-97: in a parent narrower than its width the drawer lays its rows out at the room — every row within the drawer, a label that no longer fits cut with an ellipsis — resizable or not, and at its width again when the room comes back', async ({ page }) => {
    await wide(page);
    const rows = [d('inbox', 'Inbox for everything the team writes', 'inbox', { trailingText: '24' }), d('sent', 'Sent', 'send'), d('drafts', 'Drafts', 'draft')];
    await mount(page, [fixture('n', rows, { width: 360 }), fixture('n-off', rows, { width: 360, resizable: false })]);
    const pad = await px(page, T('container-padding-inline'));
    for (const id of ['n', 'n-off']) {
      const stage = page.locator(`[data-fixture="${id}"]`);
      expect((await bounds(box(page, id, 0))).width, id).toBe(360 - 2 * pad);
      expect(await item(page, id, 0).locator('.label').evaluate((el) => el.scrollWidth > el.clientWidth), id).toBe(false);
      // The stage's padding at its end is 16: its content box is 280 wide.
      await restyle(stage, { 'inline-size': '296px' });
      await expect.poll(() => drawnWidth(page, id), id).toBe(280);
      // The host is held at once; the rows follow in the same frame, before it is painted (a resize observer).
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const p = await bounds(panel(page, id));
      const host = await bounds(drawer(page, id));
      expect([p.x, p.width], id).toEqual([host.x, 280]);
      for (const n of [0, 1, 2]) {
        const row = await bounds(box(page, id, n));
        expect([row.x, row.width], `${id} row ${n}`).toEqual([p.x + pad, 280 - 2 * pad]);
        const c = await bounds(cell(page, id, n));
        expect([c.x, c.width], `${id} cell ${n}`).toEqual([p.x, 280]);
      }
      const trailing = await bounds(item(page, id, 0).locator('.trailing-text'));
      expect(trailing.x + trailing.width, id).toBeLessThanOrEqual(p.x + p.width - pad);
      const label = item(page, id, 0).locator('.label');
      expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth), id).toBe(true);
      expect(await css(label, 'text-overflow'), id).toBe('ellipsis');
      // The room comes back: the width, and the rows at it.
      await restyle(stage, { 'inline-size': '400px' });
      await expect.poll(() => drawnWidth(page, id), id).toBe(360);
      await expect.poll(async () => (await bounds(box(page, id, 0))).width, id).toBe(360 - 2 * pad);
    }
  });

  test('NVD-97, NVD-102: in a parent narrower than its least width the room wins — the drawer is as wide as the room, its rows within it and nothing past the parent’s end; its handle’s value, least and greatest are the room, and a drag, a key or a press on its edge changes nothing and emits nothing; the width given is kept for when the room comes back', async ({ page }) => {
    await wide(page);
    // n: the least width is container.min-width (200), the room 160. m: minWidth 300, the room 280.
    await mount(page, [fixture('n', SIDE, { width: 360 }), fixture('m', SIDE, { minWidth: 300 })]);
    const [least, pad] = await Promise.all([px(page, T('container-min-width')), px(page, T('container-padding-inline'))]);
    expect(least).toBe(200);
    await listenResize(page);
    for (const [id, room, back] of [
      ['n', 160, 360],
      ['m', 280, 300],
    ] as const) {
      const stage = page.locator(`[data-fixture="${id}"]`);
      // The stage's padding at its end is 16.
      await restyle(stage, { 'inline-size': `${room + 16}px` });
      await expect.poll(() => drawnWidth(page, id), id).toBe(room);
      // The host is held at once; the rows follow in the same frame, before it is painted (a resize observer): read
      // after that frame, the rows laid out at the room, inside the drawer, and nothing reaching past the parent's end.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const p = await bounds(panel(page, id));
      const host = await bounds(drawer(page, id));
      expect([p.x, p.width], id).toEqual([host.x, room]);
      for (const n of [0, 1, 2]) {
        const row = await bounds(box(page, id, n));
        expect([row.x, row.width], `${id} row ${n}`).toEqual([p.x + pad, room - 2 * pad]);
      }
      const trailing = await bounds(item(page, id, 0).locator('.trailing-text'));
      expect(trailing.x + trailing.width, id).toBeLessThanOrEqual(p.x + p.width - pad);
      // (The handle's target reaches over what follows the drawer, as it does at any width: NVD-96.)
      const parentEnd = await stage.evaluate((el: HTMLElement) => el.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(el).paddingRight));
      expect(p.x + p.width, `${id}: the drawer ends within its parent`).toBeLessThanOrEqual(parentEnd);
      // The handle says the width drawn, and that no other can be given here.
      for (const name of ['aria-valuenow', 'aria-valuemin', 'aria-valuemax']) await expect(separator(page, id), `${id} ${name}`).toHaveAttribute(name, String(room));
      // A drag outward and inward, every key and a press on the edge: the room stays, and nothing is emitted.
      expect(await dragEdge(page, id, [40, -20]), id).toEqual([room, room]);
      await tabTo(page, separator(page, id));
      for (const key of ['ArrowRight', 'Shift+ArrowLeft', 'Home', 'End', 'Enter']) {
        await page.keyboard.press(key);
        expect(await drawnWidth(page, id), `${id} ${key}`).toBe(room);
      }
      expect(await resizeLog(page), id).toEqual([]);
      // The room comes back: the width given (n's 360; m's container.width held at its least, 300).
      await restyle(stage, { 'inline-size': '400px' });
      await expect.poll(() => drawnWidth(page, id), id).toBe(back);
      await expect(separator(page, id), id).toHaveAttribute('aria-valuenow', String(back));
      await expect(separator(page, id), id).toHaveAttribute('aria-valuemin', String(id === 'n' ? least : 300));
    }
    expect(await drawer(page, 'n').evaluate((el) => (el as unknown as { width: number | null }).width)).toBe(360);
    expect(await drawer(page, 'm').evaluate((el) => (el as unknown as { width: number | null }).width)).toBe(null);
    expect(await resizeLog(page)).toEqual([]);
  });

  test('NVD-97, NVD-99, NVD-102: a collapsible drawer in a parent narrower than its least width is as wide as the room; its handle’s least is its column and its greatest the room, and a key’s step changes nothing', async ({ page }) => {
    await wide(page);
    await mount(page, [rail('c', SIDE, { expanded: true })]);
    const column = await px(page, T('collapsed-container-width-medium'));
    const room = 160;
    await listenResize(page);
    await restyle(page.locator('[data-fixture="c"]'), { 'inline-size': `${room + 16}px` });
    await expect.poll(() => drawnWidth(page, 'c')).toBe(room);
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuenow', String(room));
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuemin', String(column));
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuemax', String(room));
    await tabTo(page, separator(page, 'c'));
    for (const key of ['ArrowRight', 'ArrowLeft', 'End']) {
      await page.keyboard.press(key);
      expect(await drawnWidth(page, 'c'), key).toBe(room);
    }
    expect(await resizeLog(page)).toEqual([]);
  });

  test('NVD-18, NVD-97: a standard drawer that opens lays its rows out at its width from the task that opens it — its slide, held at its start until the next frame, is no narrower room — and slides in to its width', async ({ page }) => {
    // The slide stands at a width of none until the next frame draws it (statesFromNextFrame). Read as the room the
    // parent gives, it had the rows laid out at none through the slide, and the drawer drawn without motion (as a room's
    // change is) from that task, and again once the room came back: a slide cut off, or a close in those frames drawn at once.
    await mount(page, [fixture('s', MAIL, { open: false })]);
    await allSettled(page);
    const pad = await px(page, T('container-padding-inline'));
    const opened = await drawer(page, 's').evaluate(async (el: HTMLElement) => {
      (el as HTMLElement & { open: boolean }).open = true;
      // The drawer's update and the reads it asks for together (src/primitives/read-phase.ts): microtasks of this task.
      for (let turn = 0; turn < 200; turn++) await null;
      const row = el.querySelector('tanrei-navigation-drawer-item')!.shadowRoot!.querySelector('.row > .container')!;
      return { row: row.getBoundingClientRect().width, host: el.getBoundingClientRect().width };
    });
    await motionEnded(page);
    const width = await drawnWidth(page, 's');
    expect(opened, 'in the task that opens it: its rows at its width, and the drawer at the start of its slide').toEqual({ row: width - 2 * pad, host: 0 });
    expect((await bounds(box(page, 's', 0))).width).toBe(width - 2 * pad);
  });

  test('NVD-18, NVD-97: closed in the frames after its room changed, a standard drawer still slides out — the room is followed at once, the close over the exit motion', async ({ page }) => {
    // The rows follow a change of room at once (data-resizing, for the frames until their style has settled): a close
    // made in those frames drew the drawer gone at once, without its slide.
    await wide(page);
    await mount(page, [fixture('n', SIDE, { width: 360 })]);
    await allSettled(page);
    // The room is followed without a motion, so the only width the host's own transition moves is the close's.
    await watchTransitions(drawer(page, 'n'));
    const following = await drawer(page, 'n').evaluate(async (el: HTMLElement) => {
      const stage = el.closest<HTMLElement>('[data-fixture]')!;
      const written = new Promise<void>((done) => {
        const watch = new MutationObserver(() => {
          if (!el.hasAttribute('data-resizing')) return;
          watch.disconnect();
          done();
        });
        watch.observe(el, { attributes: true, attributeFilter: ['data-resizing'] });
      });
      // The stage's padding at its end is 16: its content box is 280 wide, less than the drawer's 360.
      stage.style.inlineSize = '296px';
      await written;
      await new Promise((frame) => requestAnimationFrame(frame));
      const still = el.hasAttribute('data-resizing');
      (el as HTMLElement & { open: boolean }).open = false;
      return still;
    });
    expect(following, 'closed in the next frame, while the room is still followed').toBe(true);
    await expect.poll(() => transitionsRun(drawer(page, 'n')), 'the width’s transition begins').toContainEqual(expect.objectContaining({ property: 'width', own: true }));
    await motionEnded(page);
    expect(await drawnWidth(page, 'n')).toBe(0);
  });

  test('NVD-98: a drag follows the press from the width drawn, in every move and without a motion, held between the least and the greatest; on release the drawer writes width and then emits widthChange once', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('d', SIDE, { width: 300 })]);
    await listenResize(page);
    const widths = await dragEdge(page, 'd', [20, 40, 60], { release: false });
    expect(widths).toEqual([320, 340, 360]);
    await page.mouse.up();
    expect(await resizeLog(page)).toEqual(['width 360 set 360']);
    expect(await drawnWidth(page, 'd')).toBe(360);
    // Past the greatest and the least it stops there.
    await clearResizeLog(page);
    expect(await dragEdge(page, 'd', [100, 300])).toEqual([400, 400]);
    expect(await resizeLog(page)).toEqual(['width 400 set 400']);
    await clearResizeLog(page);
    expect(await dragEdge(page, 'd', [-150, -390])).toEqual([250, 200]);
    expect(await resizeLog(page)).toEqual(['width 200 set 200']);
    // A drag that ends at the width it began at emits nothing.
    await clearResizeLog(page);
    await dragEdge(page, 'd', [30, 0]);
    expect(await resizeLog(page)).toEqual([]);
    // The document is given back: nothing is kept unselectable.
    expect(await page.evaluate(() => document.documentElement.style.userSelect)).toBe('');
  });

  test('NVD-98: while a drag lasts no row answers the pointer that passes over it; a press the platform cancels ends the drag at the last width drawn; an iframe beside it does not take the drag', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('d', SIDE, { width: 300 })], { lead: '<iframe id="frame" title="Preview" srcdoc="<p>Preview</p>" style="position:absolute; inset-block-start:0; inset-inline-start:420px; inline-size:300px; block-size:500px; border:0"></iframe>' });
    await listenResize(page);
    const at = await edgeAt(page, 'd', 40);
    // The id of the press, for the platform's cancel below.
    await resizer(page, 'd')
      .locator('.container')
      .evaluate((el) => el.addEventListener('pointerdown', (e) => ((window as any).pointer = (e as PointerEvent).pointerId)));
    const row = cell(page, 'd', 1);
    const over = await bounds(row);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x - 20, at.y);
    await page.mouse.move(at.x - 60, over.y + over.height / 2);
    expect(await row.evaluate((el) => el.matches(':hover'))).toBe(false);
    // Over the iframe: the drag goes on.
    const frame = await bounds(page.locator('#frame'));
    await page.mouse.move(frame.x + 40, at.y);
    expect(await drawnWidth(page, 'd')).toBe(Math.min(400, 300 + frame.x + 40 - at.x));
    expect(await page.locator('#frame').evaluate((el: HTMLElement) => el.style.pointerEvents)).toBe('none');
    await page.mouse.move(at.x + 50, at.y);
    // The platform cancels the press: the drag ends at 350.
    await resizer(page, 'd')
      .locator('.container')
      .evaluate((el) => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: (window as any).pointer, bubbles: true })));
    await page.mouse.move(at.x + 80, at.y);
    await page.mouse.up();
    expect(await drawnWidth(page, 'd')).toBe(350);
    expect(await resizeLog(page)).toEqual(['width 350 set 350']);
    expect(await page.locator('#frame').evaluate((el: HTMLElement) => el.style.pointerEvents)).toBe('');
  });

  test('NVD-98: a drag on a responsive drawer whose window narrows to a column ends as released at the last width drawn', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('r', [MENU, ...SIDE], { responsive: true, collapsible: true, open: false, width: 300 })]);
    await listenResize(page);
    await dragEdge(page, 'r', [40], { release: false });
    await page.setViewportSize({ width: 800, height: 640 });
    await expect(drawer(page, 'r')).toHaveAttribute('presentation', 'column');
    await page.mouse.up();
    expect(await resizeLog(page)).toEqual(['width 340 set 340']);
    await page.setViewportSize({ width: 1280, height: 640 });
    await expect.poll(() => drawnWidth(page, 'r')).toBe(340);
  });

  test('NVD-99: a collapsible drawer narrowed past its least stops there, folds to its column past halfway between its column and its least, and on release emits expandedChange false once and no widthChange, keeping its width; pulled out of the column it unfolds at the least width; one that cannot fold stops at its least', async ({ page }) => {
    await wide(page);
    await mount(page, [rail('c', SIDE, { expanded: true, width: 300 }), fixture('n', SIDE, { width: 300 })], { reducedMotion: true });
    await listenResize(page);
    const column = await px(page, T('collapsed-container-width-medium'));
    // 300 → 200 (stops), → 150 (still 200: above the fold point, 136), → 130 (folds).
    const widths = await dragEdge(page, 'c', [-100, -150, -170]);
    expect(widths.slice(0, 2)).toEqual([200, 200]);
    await expect.poll(() => drawnWidth(page, 'c')).toBe(column);
    await expect(drawer(page, 'c')).toHaveAttribute('collapsed', '');
    expect(await resizeLog(page)).toEqual(['expanded false set false']);
    await expect(drawer(page, 'c')).toHaveAttribute('width', '300');
    // From the column, pulled to 140 (past the fold point): it unfolds at the least width, 200.
    await clearResizeLog(page);
    await dragEdge(page, 'c', [140 - column]);
    await expect.poll(() => drawnWidth(page, 'c')).toBe(200);
    expect(await resizeLog(page)).toEqual(['expanded true set true', 'width 200 set 200']);
    // Not collapsible: it stops at the least width and never folds.
    await clearResizeLog(page);
    expect(await dragEdge(page, 'n', [-100, -250])).toEqual([200, 200]);
    await expect(drawer(page, 'n')).not.toHaveAttribute('collapsed');
    expect(await resizeLog(page)).toEqual(['width 200 set 200']);
  });

  test('NVD-99: folding while a drag lasts moves as a change of form does — the end edge over motion.expand, every icon in place — and the drag goes on', async ({ page }) => {
    await wide(page);
    await mount(page, [rail('c', SIDE, { expanded: true, width: 300 })]);
    const icon = item(page, 'c', 0).locator('.icon');
    const before = await bounds(icon);
    await watchTransitions(drawer(page, 'c'));
    await dragEdge(page, 'c', [-100, -170], { release: false });
    const duration = await page.evaluate((n) => {
      const probe = document.createElement('div');
      probe.style.transitionDuration = `var(${n})`;
      document.body.appendChild(probe);
      const value = Number.parseFloat(getComputedStyle(probe).transitionDuration) * 1000;
      probe.remove();
      return Math.round(value);
    }, T('motion-expand-duration'));
    await expect.poll(() => transitionsRun(drawer(page, 'c'))).toContainEqual(expect.objectContaining({ property: 'width', own: true, duration }));
    expect((await bounds(icon)).x).toBeCloseTo(before.x, 1);
    await page.mouse.up();
    await motionEnded(drawer(page, 'c'));
    expect((await bounds(icon)).x).toBeCloseTo(before.x, 1);
  });

  test('NVD-100: → widens by 10, Shift+→ and Page Down by 100, ← narrows by 10, Home gives the least and End the greatest, each at once and with one widthChange; at the least ← does nothing; on the column → expands it at the least width and ← does nothing', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('k', SIDE, { width: 240 }), rail('c', SIDE)]);
    await listenResize(page);
    await tabTo(page, separator(page, 'k'));
    const steps: [string, number][] = [['ArrowRight', 250], ['Shift+ArrowRight', 350], ['ArrowLeft', 340], ['PageUp', 240], ['PageDown', 340], ['Home', 200], ['End', 400]];
    for (const [key, expected] of steps) {
      await page.keyboard.press(key);
      // At once: the first read after the key draws the new width (a motion would draw one on the way).
      expect(await drawnWidth(page, 'k'), key).toBe(expected);
      await expect(separator(page, 'k'), key).toHaveAttribute('aria-valuenow', String(expected));
    }
    expect(await resizeLog(page)).toEqual(steps.map(([, w]) => `width ${w} set ${w}`));
    await page.keyboard.press('Home');
    await clearResizeLog(page);
    await page.keyboard.press('ArrowLeft');
    expect(await drawnWidth(page, 'k')).toBe(200);
    await expect(drawer(page, 'k')).not.toHaveAttribute('collapsed');
    expect(await resizeLog(page)).toEqual([]);
    // The column.
    await tabTo(page, separator(page, 'c'));
    await page.keyboard.press('ArrowLeft');
    expect(await resizeLog(page)).toEqual([]);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => drawnWidth(page, 'c')).toBe(200);
    expect(await resizeLog(page)).toEqual(['expanded true set true', 'width 200 set 200']);
    await expect(separator(page, 'c')).toBeFocused();
  });

  test('NVD-101: on a collapsible drawer Enter, Space and a press without a drag fold and unfold it at the person’s width, emitting expandedChange once each, focus staying on the handle; on another, Enter gives the default width and then the width before, and at the default with none before does nothing; where motion is reduced at once', async ({ page }) => {
    await wide(page);
    await mount(page, [rail('c', SIDE, { expanded: true, width: 320 }), fixture('n', SIDE, { width: 320 })]);
    await listenResize(page);
    await tabTo(page, separator(page, 'c'));
    await page.keyboard.press('Enter');
    await expect(drawer(page, 'c')).toHaveAttribute('collapsed', '');
    await expect(separator(page, 'c')).toBeFocused();
    await page.keyboard.press(' ');
    await expect(drawer(page, 'c')).not.toHaveAttribute('collapsed');
    await motionEnded(drawer(page, 'c'));
    expect(await drawnWidth(page, 'c')).toBe(320);
    expect(await resizeLog(page)).toEqual(['expanded false set false', 'expanded true set true']);
    // A press without a drag (a click) does the same.
    await clearResizeLog(page);
    const at = await edgeAt(page, 'c', 40);
    await page.mouse.click(at.x, at.y);
    await expect(drawer(page, 'c')).toHaveAttribute('collapsed', '');
    expect(await resizeLog(page)).toEqual(['expanded false set false']);
    // Not collapsible: 320 → the default (240) → back to 320; at 240 with nothing before, nothing.
    await clearResizeLog(page);
    await tabTo(page, separator(page, 'n'));
    await page.keyboard.press('Enter');
    await expect.poll(() => drawnWidth(page, 'n')).toBe(240);
    await page.keyboard.press('Enter');
    await expect.poll(() => drawnWidth(page, 'n')).toBe(320);
    expect(await resizeLog(page)).toEqual(['width 240 set 240', 'width 320 set 320']);
    // The width changed another way after the press: the next press gives the default again, not the width before.
    await page.keyboard.press('Enter');
    await expect.poll(() => drawnWidth(page, 'n')).toBe(240);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect.poll(() => drawnWidth(page, 'n')).toBe(240);
    await page.keyboard.press('Enter');
    await expect.poll(() => drawnWidth(page, 'n')).toBe(250);
    // At the default, reached by keys, with no width before: nothing.
    await page.keyboard.press('Home');
    for (let n = 0; n < 4; n++) await page.keyboard.press('ArrowRight');
    expect(await drawnWidth(page, 'n')).toBe(240);
    await clearResizeLog(page);
    await page.keyboard.press('Enter');
    expect(await resizeLog(page)).toEqual([]);
    // Where motion is reduced, at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await drawer(page, 'n').evaluate((el: any) => (el.width = 320));
    await expect.poll(() => drawnWidth(page, 'n')).toBe(320);
    await page.keyboard.press('Enter');
    expect(await drawnWidth(page, 'n')).toBe(240);
  });

  test('NVD-102: the handle is a focusable separator named by label (resize-label where given), its value the drawn width, its least the column’s width where it folds and the least width otherwise, its greatest the greatest width, controlling the navigation; one Tab stop after the last row; no axe violations; no name is reported', async ({ page }) => {
    await wide(page);
    const seen = warnings(page);
    await mount(page, [rail('c', SIDE, { expanded: true, width: 300 }), fixture('n', SIDE, { resizeLabel: 'Resize navigation' }), fixture('none', SIDE, { label: '' })], { lead: '<button id="before">Before</button>' });
    const column = await px(page, T('collapsed-container-width-medium'));
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuenow', '300');
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuemin', String(column));
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuemax', '400');
    await expect(separator(page, 'c')).toHaveAttribute('aria-orientation', 'vertical');
    await expect(separator(page, 'n')).toHaveAttribute('aria-valuenow', '240');
    await expect(separator(page, 'n')).toHaveAttribute('aria-valuemin', '200');
    await expect(page.getByRole('separator', { name: 'Mail' })).toHaveCount(1);
    await expect(page.getByRole('separator', { name: 'Resize navigation' })).toHaveCount(1);
    const controls = await separator(page, 'c').evaluate((el) => {
      const named = (el as HTMLElement & { ariaControlsElements?: Element[] | null }).ariaControlsElements;
      return named?.map((each) => each.localName) ?? (el.getAttribute('aria-controls') ? ['by id'] : []);
    });
    expect(controls).toEqual(['nav']);
    const results = await new AxeBuilder({ page }).include('[data-fixture="c"]').include('[data-fixture="n"]').analyze();
    expect(results.violations, results.violations.map((v) => v.id).join(', ')).toEqual([]);
    // Collapsed, its value is the column's width.
    await drawer(page, 'c').evaluate((el: any) => (el.expanded = false));
    await expect(separator(page, 'c')).toHaveAttribute('aria-valuenow', String(column));
    // The focus order: the last row, then the handle, then what follows the drawer.
    await tabTo(page, cell(page, 'n', 2));
    await tab(page);
    await expect(separator(page, 'n')).toBeFocused();
    await expect.poll(() => seen.some((w) => w.includes('NVD-102') && w.includes('no accessible name'))).toBe(true);
  });

  test('NVD-103: given a width, the drawer draws it in its first frame without a motion or an event; a width set afterwards moves over motion.expand and emits nothing; nothing is written to storage', async ({ page }) => {
    await wide(page);
    await mount(page, [fixture('w', SIDE, { width: 320 })], { beforePaint: true });
    await page.evaluate(() => {
      (window as any).stored = 0;
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (...args: [string, string]) {
        (window as any).stored++;
        return set.apply(this, args);
      };
    });
    expect(await drawnWidth(page, 'w')).toBe(320);
    await expect(drawer(page, 'w')).toHaveJSProperty('width', 320);
    expect(await drawer(page, 'w').evaluate((el: HTMLElement) => el.style.getPropertyValue('--tanrei-navigation-drawer-width'))).toBe('320px');
    await listenResize(page);
    await watchTransitions(drawer(page, 'w'));
    await drawer(page, 'w').evaluate((el: any) => (el.width = 280));
    await expect.poll(() => transitionsRun(drawer(page, 'w'))).toContainEqual(expect.objectContaining({ property: 'width', own: true }));
    await motionEnded(drawer(page, 'w'));
    expect(await drawnWidth(page, 'w')).toBe(280);
    await dragEdge(page, 'w', [30]);
    expect(await resizeLog(page)).toEqual(['width 310 set 310']);
    expect(await page.evaluate(() => (window as any).stored)).toBe(0);
  });

  test('NVD-104: in right-to-left the handle stands on the drawer’s left edge, and a press moved left and Left Arrow widen it', async ({ page }) => {
    await wide(page);
    // Room at the stage's end (the left), so that a press moved left stays in the window (Firefox's driver sends none outside it).
    await mount(page, [{ ...fixture('rtl', SIDE, { width: 300 }), direction: 'rtl' }], { lead: `<style>.stage[data-fixture='rtl'] { padding-inline-end: 200px; }</style>` });
    await listenResize(page);
    const edge = await bounds(drawer(page, 'rtl'));
    const box = await bounds(resizer(page, 'rtl').locator('.container'));
    // Its target lies wholly beside the drawer, on the left: the box at its middle.
    expect(box.x + box.width / 2).toBeCloseTo(edge.x - (await px(page, '--tanrei-sys-target-pointer')) / 2, 0);
    expect(await dragEdge(page, 'rtl', [-40])).toEqual([340]);
    await tabTo(page, separator(page, 'rtl'));
    await page.keyboard.press('ArrowLeft');
    expect(await drawnWidth(page, 'rtl')).toBe(350);
    await page.keyboard.press('ArrowRight');
    expect(await drawnWidth(page, 'rtl')).toBe(340);
    expect(await resizeLog(page)).toEqual(['width 340 set 340', 'width 350 set 350', 'width 340 set 340']);
  });
});

test.describe('the room over the content and a column’s room', () => {
  const DIRECTIONS = ['ltr', 'rtl'] as const;
  /** The modal drawer's dialog. */
  const dialogOf = (page: P, id: string) => drawer(page, id).locator('dialog');
  /** The dialog's box in each frame, while it is open (sampleFrames). */
  const dialogBox = (root: Element) => {
    const dialog = root.querySelector('tanrei-navigation-drawer')?.shadowRoot?.querySelector('dialog');
    // Drawn: open, or leaving (closed and still drawn in the top layer while it slides out, MDL-7).
    if (!dialog || !dialog.getClientRects().length) return {};
    const box = dialog.getBoundingClientRect();
    const tenth = (n: number) => Math.round(n * 10) / 10;
    return { left: tenth(box.left), right: tenth(box.right), width: tenth(box.width) };
  };
  /** Where a press lands on the strip of scrim beside the drawer's end edge: the middle of the strip, halfway down. */
  const stripMiddle = (dir: 'ltr' | 'rtl', window: number, end: number) => (dir === 'rtl' ? end / 2 : window - (window - end) / 2);

  for (const dir of DIRECTIONS) {
    test(`NVD-97, NVD-19, NVD-20: in a 280 and a 300 wide window (${dir}) a modal drawer is no wider than the window less sys.target.touch — under the default system and under one that sets the touch target to 64 — at the window’s start edge, its rows laid out at its width, and a press on the strip of scrim left beside its end edge closes it`, async ({ page }) => {
      for (const width of [280, 300]) {
        for (const given of ['', '64px']) {
          const what = `${width} wide, ${given || 'the default'} touch target`;
          await page.setViewportSize({ width, height: 640 });
          await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })], { dir, reducedMotion: true });
          if (given) await rootTokens(page, { '--tanrei-sys-target-touch': given });
          const [touch, full, pad] = await Promise.all([px(page, '--tanrei-sys-target-touch'), px(page, T('container-width')), px(page, T('container-padding-inline'))]);
          expect(touch, what).toBe(given ? 64 : 36);
          await wire(page);
          await setProps(page, 'm', { open: true });
          await expect(dialogOf(page, 'm'), what).toHaveJSProperty('open', true);
          // 280 less 36 and 300 less 36 leave container.width (240) whole; 280 less 64 (216) and 300 less 64 (236) do not.
          const most = Math.min(full, width - touch);
          await expect.poll(async () => (await bounds(dialogOf(page, 'm'))).width, what).toBe(most);
          const d = await bounds(dialogOf(page, 'm'));
          expect(d.x, `${what}: at the window’s start edge`).toBe(dir === 'rtl' ? width - most : 0);
          const strip = dir === 'rtl' ? d.x : width - (d.x + d.width);
          expect(strip, `${what}: the strip of scrim`).toBeGreaterThanOrEqual(touch);
          for (const n of [0, 1, 2, 3]) {
            const row = await bounds(box(page, 'm', n));
            expect([row.x, row.width], `${what}: row ${n} inside the drawer`).toEqual([d.x + pad, most - 2 * pad]);
          }
          const trailing = await bounds(item(page, 'm', 0).locator('.trailing-text'));
          if (dir === 'rtl') expect(trailing.x, `${what}: the trailing text inside the row`).toBeGreaterThanOrEqual(d.x + pad);
          else expect(trailing.x + trailing.width, `${what}: the trailing text inside the row`).toBeLessThanOrEqual(d.x + d.width - pad);
          // The strip is the scrim: a press on its middle closes the drawer (MDL-6).
          await page.mouse.click(stripMiddle(dir, width, dir === 'rtl' ? d.x : d.x + d.width), 320);
          await expect.poll(() => log(page), what).toEqual(['close:false']);
          await expect(drawer(page, 'm'), what).not.toHaveAttribute('open');
        }
      }
    });

    test(`NVD-97, NVD-19, NVD-22: the cap follows the window (${dir}) — open, the drawer narrows with a window that narrows and widens back to container.width with one that widens, its rows with it — and it slides in from wholly outside the window and out to there at its capped width`, async ({ page }) => {
      await page.setViewportSize({ width: 300, height: 640 });
      await mount(page, [fixture('m', MAIL, { variant: 'modal', open: false })], { dir });
      await rootTokens(page, { '--tanrei-sys-target-touch': '64px' });
      const [full, pad] = await Promise.all([px(page, T('container-width')), px(page, T('container-padding-inline'))]);
      // The slide in: every frame at the capped width (300 less 64), the first wholly outside the window, the last at its start edge.
      const opening = await sampleFrames(page.locator('[data-fixture="m"]'), () => setProps(page, 'm', { open: true }), { probe: dialogBox, elements: false });
      const shown = opening.frames.map((f) => f.probe).filter((p) => p.width !== undefined);
      expect(shown.length, 'the slide is drawn').toBeGreaterThan(2);
      for (const p of shown) expect(p.width, 'the slide at the capped width').toBe(236);
      expect(dir === 'rtl' ? shown[0].left : shown[0].right, 'its first frame wholly outside the window').toBe(dir === 'rtl' ? 300 : 0);
      expect(opening.rest.probe, 'at rest at the window’s start edge').toEqual(dir === 'rtl' ? { left: 64, right: 300, width: 236 } : { left: 0, right: 236, width: 236 });
      // The window narrows and widens: the drawer and its rows follow it.
      for (const [width, most] of [
        [260, 196],
        [480, full],
        [300, 236],
      ] as const) {
        await page.setViewportSize({ width, height: 640 });
        await expect.poll(async () => (await bounds(dialogOf(page, 'm'))).width, `${width} wide`).toBe(most);
        await expect.poll(async () => (await bounds(box(page, 'm', 0))).width, `${width} wide: the rows`).toBe(most - 2 * pad);
        const d = await bounds(dialogOf(page, 'm'));
        expect(d.x, `${width} wide: at the start edge`).toBe(dir === 'rtl' ? width - most : 0);
      }
      // The slide out: at the capped width to its last frame, which is wholly outside the window.
      const closing = await sampleFrames(page.locator('[data-fixture="m"]'), () => setProps(page, 'm', { open: false }), { probe: dialogBox, elements: false });
      const leaving = closing.frames.map((f) => f.probe).filter((p) => p.width !== undefined);
      expect(leaving.length, 'the slide out is drawn').toBeGreaterThan(2);
      for (const p of leaving) expect(p.width, 'the slide out at the capped width').toBe(236);
      const last = leaving[leaving.length - 1];
      if (dir === 'rtl') expect(Number(last.left), 'its last frame drawn at the window’s edge').toBeGreaterThanOrEqual(299);
      else expect(Number(last.right), 'its last frame drawn at the window’s edge').toBeLessThanOrEqual(1);
    });

    test(`NVD-97: a window that changes width (${dir}) writes no custom property on an open modal drawer — not on its host, its dialog, its panel or anything in it, below the width from which the window no longer holds the rows narrower than container.width or above it — as every element under the one written inherits it and each was restyled with the whole token set it inherits; the drawer and its rows follow the window all the same, in the frame it changes`, async ({ page }) => {
      await page.setViewportSize({ width: 400, height: 640 });
      await mount(page, [fixture('m', MAIL, { variant: 'modal', open: true })], { dir, reducedMotion: true });
      const [touch, full, pad] = await Promise.all([px(page, '--tanrei-sys-target-touch'), px(page, T('container-width')), px(page, T('container-padding-inline'))]);
      await expect(dialogOf(page, 'm')).toHaveJSProperty('open', true);
      // A watch of the test's own on the root's box, made after the drawer's: told of a width, the drawer was told first.
      // Every element of the drawer — the host, what its shadow root holds, its items and what their shadow roots hold —
      // is watched for a write to its own style that changes a custom property.
      await page.evaluate(() => {
        const w = window as unknown as { widthsSeen: number; written: string[] };
        w.widthsSeen = 0;
        w.written = [];
        const host = document.querySelector('tanrei-navigation-drawer') as HTMLElement;
        const own = (style: string | null) => (style ?? '').split(';').map((declaration) => declaration.trim()).filter((declaration) => declaration.startsWith('--')).sort().join('; ');
        const watch = new MutationObserver((records) => {
          for (const record of records) {
            const element = record.target as HTMLElement;
            const before = own(record.oldValue);
            const after = own(element.getAttribute('style'));
            if (before !== after) w.written.push(`${element.localName}${element.className ? `.${String(element.className).split(' ').join('.')}` : ''}: ${before} → ${after}`);
          }
        });
        const options = { attributes: true, attributeFilter: ['style'], attributeOldValue: true, subtree: true };
        const roots: Node[] = [host];
        for (let n = 0; n < roots.length; n++) {
          watch.observe(roots[n], options);
          const elements = roots[n] instanceof Element ? [roots[n] as Element, ...(roots[n] as Element).querySelectorAll('*')] : [...(roots[n] as ShadowRoot).querySelectorAll('*')];
          for (const element of elements) if (element.shadowRoot) roots.push(element.shadowRoot);
        }
        new ResizeObserver(() => w.widthsSeen++).observe(document.documentElement, { box: 'border-box' });
      });
      const seen = () => page.evaluate(() => (window as unknown as { widthsSeen: number }).widthsSeen);
      const written = () => page.evaluate(() => (window as unknown as { written: string[] }).written.splice(0));
      const resize = async (width: number) => {
        const before = await seen();
        await page.setViewportSize({ width, height: 640 });
        await expect.poll(seen, `${width} wide: the width seen`).toBeGreaterThan(before);
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      };
      // container.width and the touch target leave the rows whole down to their sum (240 and 36: 276 wide).
      for (const width of [360, 320, full + touch, 300, full + touch + 40, 260, 250, 270, 480, 268]) {
        await resize(width);
        const most = Math.min(full, width - touch);
        expect(await written(), `${width} wide: no custom property written in the drawer`).toEqual([]);
        expect((await bounds(dialogOf(page, 'm'))).width, `${width} wide: the drawer`).toBe(most);
        expect((await bounds(box(page, 'm', 0))).width, `${width} wide: the rows`).toBe(most - 2 * pad);
      }
    });

    test(`NVD-97: a token changed by script while a modal drawer is open (${dir}) — container.width, or sys.target.touch — is followed at once, the window as it was: the drawer and its rows are the new container.width, held to the window less the new touch target`, async ({ page }) => {
      await page.setViewportSize({ width: 400, height: 640 });
      await mount(page, [fixture('m', MAIL, { variant: 'modal', open: true })], { dir, reducedMotion: true });
      const pad = await px(page, T('container-padding-inline'));
      await expect(dialogOf(page, 'm')).toHaveJSProperty('open', true);
      for (const [tokens, most] of [
        // Wider than the window leaves: held to 400 less the touch target (36).
        [{ [T('container-width')]: '380px' }, 364],
        // A touch target of 64 holds it narrower still.
        [{ [T('container-width')]: '380px', '--tanrei-sys-target-touch': '64px' }, 336],
        // Back to the system's own: container.width (240) whole.
        [{ [T('container-width')]: '', '--tanrei-sys-target-touch': '' }, 240],
      ] as const) {
        await rootTokens(page, tokens);
        const what = JSON.stringify(tokens);
        await expect.poll(async () => (await bounds(dialogOf(page, 'm'))).width, `${what}: the drawer`).toBe(most);
        expect((await bounds(box(page, 'm', 0))).width, `${what}: the rows`).toBe(most - 2 * pad);
      }
    });

    test(`NVD-97, NVD-40, NVD-31: a collapsed drawer in a parent narrower than its column (${dir}) — standard, and a collapsible modal drawer’s column — is the room’s width, laid out from its start edge with every icon in its place and cut at its end edge, where its edge is drawn, nothing past its parent; the column opened there widens from the width it is drawn at to the window less sys.target.touch, and narrows back to it`, async ({ page }) => {
      await page.setViewportSize({ width: 280, height: 640 });
      await mount(page, [rail('c', MAIL), rail('mc', MAIL, { variant: 'modal', open: false })], { dir });
      const column = await px(page, T('collapsed-container-width-medium'));
      expect(column).toBe(72);
      // The stage's padding at its end is 16: its content box is 56 wide, narrower than the column.
      const room = 56;
      for (const id of ['c', 'mc']) await restyle(page.locator(`[data-fixture="${id}"]`), { 'inline-size': `${room + 16}px` });
      for (const id of ['c', 'mc']) {
        await expect.poll(() => drawnWidth(page, id), id).toBe(room);
        const host = await bounds(drawer(page, id));
        const p = await bounds(panel(page, id));
        expect([p.x, p.width], `${id}: the panel is the room`).toEqual([host.x, room]);
        const parentEnd = await page.locator(`[data-fixture="${id}"]`).evaluate((el: HTMLElement, rtl) => {
          const r = el.getBoundingClientRect();
          return rtl ? r.left + Number.parseFloat(getComputedStyle(el).paddingLeft) : r.right - Number.parseFloat(getComputedStyle(el).paddingRight);
        }, dir === 'rtl');
        if (dir === 'rtl') expect(p.x, `${id}: nothing past its parent`).toBeGreaterThanOrEqual(parentEnd);
        else expect(p.x + p.width, `${id}: nothing past its parent`).toBeLessThanOrEqual(parentEnd);
        // The icons keep their line, half the column from the start edge (NVD-31): laid out from the start, not cut there.
        for (const n of [0, 1]) {
          const icon = await bounds(item(page, id, n).locator('.icon'));
          const centre = icon.x + icon.width / 2;
          expect(centre, `${id}: icon ${n} on its line`).toBeCloseTo(dir === 'rtl' ? host.x + host.width - column / 2 : host.x + column / 2, 0);
        }
        // Its edge is drawn at its end edge.
        const edge = await bounds(drawer(page, id).locator('.edge'));
        if (dir === 'rtl') expect(edge.x, `${id}: the edge`).toBe(p.x);
        else expect(edge.x + edge.width, `${id}: the edge`).toBe(p.x + p.width);
      }
      // The standard drawer closed and slid in again: once its slide has ended, at the room from its start edge again.
      await setProps(page, 'c', { open: false });
      await motionEnded(page);
      await setProps(page, 'c', { open: true });
      await motionEnded(page);
      await expect
        .poll(async () => {
          const [h, p] = [await bounds(drawer(page, 'c')), await bounds(panel(page, 'c'))];
          return [p.x - h.x, p.width];
        }, 'slid in again')
        .toEqual([0, room]);
      // The column opened: it widens from the 56 it is drawn at to the window less the touch target (280 less 64 is 216,
      // narrower than container.width) and narrows back to 56, from its own start edge.
      // (Alone in its page: opened, it makes the other drawer inert, whose header button then changes its colors.)
      await mount(page, [rail('mc', MAIL, { variant: 'modal', open: false })], { dir });
      await restyle(page.locator('[data-fixture="mc"]'), { 'inline-size': `${room + 16}px` });
      await rootTokens(page, { '--tanrei-sys-target-touch': '64px' });
      await expect.poll(() => drawnWidth(page, 'mc')).toBe(room);
      const host = await bounds(drawer(page, 'mc'));
      // Its menu button widens it (NVD-37), pressed near its start, within the room.
      const button = await bounds(menu(page, 'mc'));
      const opening = await sampleFrames(page.locator('[data-fixture="mc"]'), () => page.mouse.click(dir === 'rtl' ? button.x + button.width - 8 : button.x + 8, button.y + button.height / 2), { probe: dialogBox, elements: false });
      expect(opening.complete).toBe(true);
      const shown = opening.frames.map((f) => f.probe).filter((p) => p.width !== undefined);
      expect(shown.length, 'the widening is drawn').toBeGreaterThan(2);
      expect(Number(shown[0].width), 'its first frame the column as it is drawn').toBeCloseTo(room, 0);
      expect(opening.rest.probe.width, 'at rest the window less the touch target').toBe(216);
      for (const p of shown) expect(dir === 'rtl' ? Number(p.right) : Number(p.left), 'from the column’s start edge').toBeCloseTo(dir === 'rtl' ? host.x + host.width : host.x, 0);
      const strip = dir === 'rtl' ? Number(opening.rest.probe.left) : 280 - Number(opening.rest.probe.right);
      expect(strip, 'the strip of scrim').toBeGreaterThanOrEqual(64);
      await expect.poll(() => activeValue(page), 'focus in the drawer').toBe('inbox');
      const closing = await sampleFrames(page.locator('[data-fixture="mc"]'), () => page.keyboard.press('Escape'), { probe: dialogBox, elements: false });
      const narrowing = closing.frames.map((f) => f.probe).filter((p) => p.width !== undefined);
      expect(Number(narrowing[narrowing.length - 1].width), 'its last frame the column as it is drawn').toBeCloseTo(room, 0);
      await expect.poll(() => dialogOf(page, 'mc').count()).toBe(0);
      expect((await bounds(panel(page, 'mc'))).width, 'the column again').toBe(room);
    });

    test(`NVD-97, NVD-35, NVD-18: in a parent narrower than its column (${dir}) a standard drawer unfolds from the room it is drawn at and folds back to it — in every frame of the change of form its panel is no wider than the room, laid out from its start edge and nothing past its parent, never the column’s own width for a frame — and sliding in, it starts no motion of its panel when the slide ends`, async ({ page }) => {
      await page.setViewportSize({ width: 280, height: 640 });
      await mount(page, [rail('c', MAIL)], { dir });
      expect(await px(page, T('collapsed-container-width-medium'))).toBe(72);
      // The stage's padding at its end is 16: its content box is 56 wide, narrower than the column.
      const room = 56;
      const stage = page.locator('[data-fixture="c"]');
      await restyle(stage, { 'inline-size': `${room + 16}px` });
      await expect.poll(() => drawnWidth(page, 'c')).toBe(room);
      /** The panel against its host and the parent's content box, to a tenth, in each frame. */
      const against = (root: Element) => {
        const host = root.querySelector('tanrei-navigation-drawer')!;
        const panel = host.shadowRoot!.querySelector('.drawer')!.getBoundingClientRect();
        const box = host.getBoundingClientRect();
        const style = getComputedStyle(root);
        const parent = root.getBoundingClientRect();
        const tenth = (n: number) => Math.round(n * 10) / 10;
        return {
          left: tenth(panel.left - box.left),
          right: tenth(box.right - panel.right),
          width: tenth(panel.width),
          pastParent: tenth(Math.max(panel.right - (parent.right - Number.parseFloat(style.paddingRight)), parent.left + Number.parseFloat(style.paddingLeft) - panel.left)),
        };
      };
      const expectAtRoom = (seen: Frames, what: string) => {
        expect(seen.complete, what).toBe(true);
        expect(seen.frames.length, `${what}: drawn over frames`).toBeGreaterThan(2);
        for (const f of [...seen.frames, seen.rest]) expect(f.probe, `${what}: frame ${f.index}`).toEqual({ left: 0, right: 0, width: room, pastParent: 0 });
      };
      // The change of form: the host is the room throughout, and so is its panel (the rows inside cross-fade, NVD-35).
      expectAtRoom(await sampleFrames(stage, () => setProps(page, 'c', { expanded: true }), { probe: against, elements: false }), 'unfolding');
      expectAtRoom(await sampleFrames(stage, () => setProps(page, 'c', { expanded: false }), { probe: against, elements: false }), 'folding');
      // Closed and opened again: the panel slides in with the host and, at rest, is the room from its start edge — by no
      // motion of its own when the slide ends (NVD-18: the host's width is the only motion of the slide).
      await setProps(page, 'c', { open: false });
      await motionEnded(page);
      const opening = await sampleFrames(stage, () => setProps(page, 'c', { open: true }), { probe: against, elements: false });
      expect(opening.complete).toBe(true);
      expect(opening.motions.filter((m) => m.on.startsWith('nav.drawer') || m.on.includes('.drawer')).map((m) => `${m.on} ${m.name}`), 'no motion of the panel').toEqual([]);
      expect(opening.rest.probe, 'slid in: the room from its start edge').toEqual({ left: 0, right: 0, width: room, pastParent: 0 });
    });
  }
});

test.describe('fixtures', () => {
  /** Presented in the top layer: an open modal drawer. A collapsible modal drawer that is closed is its column in the layout. */
  const presented = (f: Fixture) => (f.props.variant === 'modal' || f.id === 'responsive-narrow') && f.props.open === true;
  /** A responsive fixture is drawn alone in the window that makes it what it shows (NVD-53's verify: 1280, 800, 400 wide). */
  const windowed = (f: Fixture) => f.props.responsive === true;
  for (const f of spec.fixtures) {
    test(`snapshot: ${f.id}`, async ({ page }) => {
      if (presented(f)) {
        await modalWindow(page, f, { reducedMotion: true });
        await page.waitForTimeout(100);
        await expectBaseline(page, [spec.name, `${f.id}.png`]);
        return;
      }
      if (windowed(f)) {
        await page.setViewportSize(drawerWindow(f.id));
        await mount(page, [f], { reducedMotion: true });
        await page.mouse.move(drawerWindow(f.id).width - 20, 5);
        await expectBaseline(page, [spec.name, `${f.id}.png`]);
        return;
      }
      await mount(page, spec.fixtures.filter((each) => !presented(each) && !windowed(each)), { reducedMotion: true });
      await page.mouse.move(700, 5);
      await expectBaseline(page.locator(`[data-fixture="${f.id}"]`) as Locator, [spec.name, `${f.id}.png`]);
    });
  }
});

test('web: a section’s title is the headline attribute and property, drawn as a heading; heading names no attribute', async ({ page }) => {
  await mount(page, [{ id: 's', props: { label: 'Menu', open: true }, items: [section('Mail', [d('inbox', 'Inbox', 'inbox')])] }]);
  const element = page.locator('[data-fixture="s"] tanrei-navigation-drawer-section');
  await expect(element).toHaveAttribute('headline', 'Mail');
  await expect(element.locator('[role="heading"]')).toHaveText('Mail');
  await element.evaluate(async (el) => {
    el.removeAttribute('headline');
    el.setAttribute('heading', 'Mail');
    await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  await expect(element.locator('[role="heading"]')).toHaveCount(0);
});

test.describe('accessibility: what is drawn under a row\'s text', () => {
  test('NVD-13, NVD-74: the item container hides no label or supporting text from a contrast check — a faint label is reported, the drawer\'s own colors pass, in a destination and a group\'s row', async ({ page }) => {
    // The item container lies under the row at a negative level, which axe's color-contrast takes for an element over a
    // text that is not positioned beside it: it left every label incomplete ("overlapped by another element") instead of
    // checking it, so a faint one passed unseen.
    const lead = '<style>tanrei-navigation-drawer-item[value="sent"]::part(label), tanrei-navigation-drawer-group::part(label) { color: #bbb; }</style>';
    const items = [d('inbox', 'Inbox', '', { supportingText: 'All mail' }), d('sent', 'Sent'), grp('Projects', [d('alpha', 'Alpha'), d('beta', 'Beta')], { open: true })];
    await mount(page, [fixture('faint', items, { value: 'alpha' })], { lead });
    const checked = await contrastChecked(page);
    expect(checked.violations, 'the faint labels are reported').toEqual(['Projects', 'Sent']);
    expect(checked.passes, 'the drawer\'s own colors pass, selected and not').toEqual(['All mail', 'Alpha', 'Beta', 'Inbox']);
    expect(checked.incomplete, 'nothing is left unchecked').toEqual([]);
  });
});
