// <tanrei-navigation-drawer> over the content under a scroll bar that takes room in the window
// (specs/navigation-drawer.spec.json, NVD-97): the room over the content — the window from where the drawer starts, less
// sys.target.touch — is taken from the window's own box, less such a bar, never from `100vw`, which counts it.
// The panel is held to its containing block, the window exactly, so a room taken from `100vw` laid the rows out a bar's
// width wider than the panel, and their ends (a trailing text, the end of the active indicator) were cut there. Every
// length is read back from the tokens.
//
// A file of its own because the engines must draw their scroll bars for the whole file (`launchOptions` is a worker's
// option, which Playwright takes only at the top of a file); what each engine does with a bar while a modal surface holds
// the page's scroll is said at the head of src/primitives/page-scroll-hold.test.ts:
// - Chromium: Playwright launches headless Chromium with `--hide-scrollbars`; this file takes that switch away. A bar
//   styled with `::-webkit-scrollbar` then takes its width in every OS. On Linux (CI's container) Chromium keeps a gutter
//   of its width while the scroll is held, so the window stays that much narrower than `100vw` while the drawer is open;
//   on macOS it pads the root instead, and the window widens while the scroll is held and narrows again as the drawer
//   leaves, when the hold gives the bar back during its slide out. Chromium on macOS keeps no gutter for a styled bar, not
//   even where the root keeps a stable gutter of its own (page-scroll-hold.test.ts), so the gutter branch runs on Linux.
// - WebKit: a styled bar takes its width; WebKit pads the root as Chromium on macOS does: the slide out is drawn with the
//   bar back.
// - Firefox: headless Firefox under Playwright draws no scroll bar (its driver's sheet sets `scrollbar-width: none`) and
//   has no `::-webkit-scrollbar`, so the window is never narrower than `100vw` there: skipped, with that reason.
//
// "The window" is the window's own box, the containing block of what is fixed to it, where the panel and its scrim are
// laid out: read here as the drawer reads it, from an element fixed across the window. Not the root's `clientWidth`,
// which Chromium does not narrow by the gutter its scroll hold keeps: there it reads the whole window while the strip of
// scrim, and the panel held to its containing block, end at the gutter.
import { type Page, expect, test } from '@playwright/test';
import { type Fixture, type FixtureItem, loadSpec, mountFixtures, resolveToken } from '../../../test/harness.js';
import { sampleFrames } from '../../../test/frames.js';
import { EVERY_ANIMATION, HOLD_NOW, motionCount, motionEnded } from '../../../test/motions.js';
import { DRAWN_BARS, STYLED_BAR } from '../../../test/page-scroll-hold.js';
import { atRest } from '../../../test/at-rest.js';
import { restyle } from '../../../test/restyle.js';

// A worker-scoped option: the whole file.
test.use({ launchOptions: DRAWN_BARS });

const spec = loadSpec('navigation-drawer');
type P = Page;
const T = (name: string) => `--tanrei-comp-navigation-drawer-${name}`;
const d = (value: string, label: string, icon: string, props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'destination', props: { value, label, icon, ...props } });
const MAIL = [d('inbox', 'Inbox', 'inbox', { trailingText: '24' }), d('sent', 'Sent', 'send'), d('drafts', 'Drafts', 'draft'), d('trash', 'Trash', 'delete')];
const MODAL: Fixture = { id: 'm', props: { variant: 'modal', open: false, value: 'inbox', label: 'Mail' }, items: MAIL };
const drawer = (page: P) => page.locator('[data-fixture="m"] tanrei-navigation-drawer');
const setOpen = (page: P, open: boolean) =>
  drawer(page).evaluate(async (el, o) => {
    const host = el as unknown as { open: boolean; updateComplete: Promise<unknown> };
    host.open = o;
    await host.updateComplete;
  }, open);

/**
 * The dialog and its rows as one frame paints them, while the dialog is drawn (open, or sliding out in the top layer),
 * and the window's own box then — read from an element fixed across it, for the instant it is measured: the window less
 * a scroll bar that takes room in it, or the gutter kept for one.
 */
const look = (root: Element) => {
  const host = root.querySelector('tanrei-navigation-drawer')!;
  const dialog = host.shadowRoot!.querySelector('dialog');
  if (!dialog || !dialog.getClientRects().length) return {};
  const box = dialog.getBoundingClientRect();
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const rows = [...host.querySelectorAll('tanrei-navigation-drawer-item')].map((item) => item.shadowRoot!.querySelector('.row > .container')!.getBoundingClientRect());
  const probe = document.createElement('div');
  probe.style.cssText = 'position: fixed; left: 0; right: 0; top: 0; height: 0; margin: 0; padding: 0; border: 0; visibility: hidden; pointer-events: none';
  document.documentElement.append(probe);
  const win = probe.getBoundingClientRect();
  probe.remove();
  return {
    window: tenth(win.width),
    windowLeft: tenth(win.left),
    windowRight: tenth(win.right),
    width: tenth(box.width),
    left: tenth(box.left),
    // Every row's width, and how far the widest reaches past the dialog's content box at either side.
    rows: rows.map((row) => tenth(row.width)).join(' '),
    rowLeft: tenth(Math.min(...rows.map((row) => row.left)) - box.left),
    rowRight: tenth(box.right - Math.max(...rows.map((row) => row.right))),
  };
};

for (const dir of ['ltr', 'rtl'] as const) {
  test(`NVD-97, NVD-19, NVD-22: under a scroll bar that takes room in the window (${dir}), a modal drawer in a window narrower than container.width, sys.target.touch and the bar together lays its rows out at its own width — open, resized while open, and in every frame of its slide out, as the page’s scroll is given back and the bar with it — every row inside the drawer, never cut by the bar’s width, and the strip of scrim beside its end edge at least a touch target wide`, async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'headless Firefox draws no scroll bar and has no ::-webkit-scrollbar (see the head of this file)');
    // 270 less the bar (10) less the touch target (36) is 224, narrower than container.width (240); 270 less 36 is not.
    // Taller than the drawer's stage (560): the page has no scroll bar until the bar's style is in it (WebKit keeps the
    // overlay bar it drew before the style came).
    await page.setViewportSize({ width: 270, height: 640 });
    await mountFixtures(page, spec, { icons: true, fixtures: [MODAL], dir });
    await page.evaluate((bar) => {
      document.head.insertAdjacentHTML('beforeend', `<style>${bar}</style>`);
      document.body.insertAdjacentHTML('beforeend', '<div style="block-size: 3000px"></div>');
    }, STYLED_BAR);
    const [touch, full, pad] = [await resolveToken(page, '--tanrei-sys-target-touch'), await resolveToken(page, T('container-width')), await resolveToken(page, T('container-padding-inline'))];
    await expect.poll(() => page.evaluate(() => window.innerWidth - document.documentElement.clientWidth), 'the styled bar takes its width').toBe(10);
    expect(270 - 10 - touch).toBeLessThan(full);
    /**
     * What a frame must show: the drawer as wide as the room the window leaves (at the window's start edge, where it
     * rests), its rows its width less its paddings, every row inside it.
     */
    const expectRoom = (p: Record<string, unknown>, what: string, { resting }: { resting: boolean }) => {
      const room = Math.min(full, Number(p.window) - touch);
      expect(p.width, `${what}: as wide as the window less the touch target`).toBe(room);
      if (resting) expect(p.left, `${what}: at the window’s start edge`).toBe(dir === 'rtl' ? Number(p.windowRight) - room : Number(p.windowLeft));
      expect(p.rows, `${what}: the rows laid out at its width`).toBe(Array.from({ length: MAIL.length }, () => room - 2 * pad).join(' '));
      expect([p.rowLeft, p.rowRight], `${what}: every row inside the drawer`).toEqual([pad, pad]);
    };
    const fixture = page.locator('[data-fixture="m"]');
    // Where Chromium keeps the bar's gutter while the scroll is held (off macOS), the window stays the bar's width
    // narrower than the page's own width while the drawer is open; where the hold pads the root instead (WebKit, Chromium
    // on macOS), the window widens by the bar.
    const gutter = browserName === 'chromium' && process.platform !== 'darwin';
    await setOpen(page, true);
    await motionEnded(page);
    const open = await fixture.evaluate(look);
    expect(open.window, gutter ? 'open: the gutter the scroll hold keeps is left out of the window' : 'open: the window widens by the bar as the hold pads the root').toBe(gutter ? 260 : 270);
    expectRoom(open, 'open', { resting: true });
    // The window resized while the drawer is open: the drawer measures the window again, and the scroll hold its room
    // (MDL-2) — 280 wide, so that the room is still narrower than container.width where the gutter is kept.
    for (const width of [280, 270]) {
      await page.setViewportSize({ width, height: 640 });
      await expect.poll(() => fixture.evaluate(look).then((p) => p.window), `resized to ${width}: the window`).toBe(gutter ? width - 10 : width);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expectRoom(await fixture.evaluate(look), `open, resized to ${width}`, { resting: true });
    }
    const closing = await sampleFrames(fixture, () => setOpen(page, false), { probe: look, elements: false });
    expect(closing.complete).toBe(true);
    const drawn = closing.frames.filter((f) => f.probe.width !== undefined);
    expect(drawn.length, 'the slide out is drawn').toBeGreaterThan(2);
    // The width is the drawer's while it slides out, however much of it is still in the window.
    for (const f of drawn) expectRoom(f.probe, `frame ${f.index}`, { resting: false });
    // The page given back, the bar is back: the room is the window less the bar.
    expect(Number(drawn[drawn.length - 1].probe.window), 'the bar is back as it slides out').toBe(260);
  });
}

/** A collapsible modal drawer of eighteen destinations and a group of four, open, after the ninth: taller than the window. */
const TALL: Fixture = {
  id: 'tall',
  props: { variant: 'modal', collapsible: true, expanded: true, open: false, value: 'a1', label: 'Mail' },
  items: [
    { kind: 'header-button', props: { label: 'Menu' }, content: 'menu' },
    ...Array.from({ length: 18 }, (_, i): FixtureItem[] => [
      d(`d${i}`, `Destination ${i}`, 'inbox'),
      ...(i === 8 ? [{ kind: 'group', props: { label: 'Archive', icon: 'archive', open: true }, items: ['a0', 'a1', 'a2', 'a3'].map((v) => d(v, `Archived ${v}`, 'label')) } as FixtureItem] : []),
    ]).flat(),
  ],
};

// A press on the items' scrollbar reaches the page as a pointerdown on the items themselves. In Chromium and WebKit it
// also gives focus to the dialog (it has a tabindex of -1, and the bar is no focusable area of its own), which takes
// focus off the destination; a drawer that stopped following only once focus left would pass this drag too. That the
// press alone ends the following, focus or not, is held by navigation-drawer.test.ts, which dispatches the press.
test('NVD-19, NVD-57: while the group of a collapsible modal drawer opened with it open still unfolds, a drag of the items’ scrollbar keeps them where the reader drags them: the press reaches the items themselves, and the focused destination is not brought back into view, then or once the group has settled', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'headless Firefox draws no scroll bar and has no ::-webkit-scrollbar (see the head of this file)');
  await page.setViewportSize({ width: 600, height: 480 });
  // A bar that takes room, drawn through the items' part.
  const bar = 'tanrei-navigation-drawer::part(content)::-webkit-scrollbar { width: 10px; background: Canvas; } tanrei-navigation-drawer::part(content)::-webkit-scrollbar-thumb { background: CanvasText; }';
  await mountFixtures(page, spec, { icons: true, fixtures: [TALL], lead: `<style>${bar}</style>` });
  const host = page.locator('[data-fixture="tall"] tanrei-navigation-drawer');
  const items = host.locator('.items[part~="content"]');
  const fold = host.locator('tanrei-navigation-drawer-group').locator('.items');
  /** What has focus, as deep as it goes: a destination by its value, anything else by its tag. */
  const focused = () =>
    page.evaluate(() => {
      let at: Element | null = document.activeElement;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      for (let node: Node | null = at; node; node = node.parentNode ?? (node as ShadowRoot).host ?? null) {
        if ((node as Element).localName === 'tanrei-navigation-drawer-item') return (node as Element).getAttribute('value');
      }
      return at?.localName ?? null;
    });
  /** Where the destination `a1`'s row is against the items' space, as drawn. */
  const a1 = () =>
    host.evaluate((el) => {
      const space = el.shadowRoot!.querySelector<HTMLElement>('.items[part~="content"]')!;
      const row = [...el.querySelectorAll('tanrei-navigation-drawer-item')].find((item) => item.getAttribute('value') === 'a1')!.shadowRoot!.querySelector('.container')!.getBoundingClientRect();
      const top = space.getBoundingClientRect().top + space.clientTop;
      return { top: row.top, bottom: row.bottom, spaceBottom: top + space.clientHeight };
    });
  // The change of form, over which the group's items are revealed, is drawn long enough for the reader to scroll in it.
  await restyle(host, { 'block-size': '100vh', '--tanrei-comp-navigation-drawer-motion-expand-duration': '3s' });
  await host.evaluate(async (el) => {
    const drawer = el as unknown as { open: boolean; updateComplete: Promise<unknown> };
    drawer.open = true;
    await drawer.updateComplete;
  });
  await expect.poll(focused, { message: 'NVD-19: focus on a1' }).toBe('a1');
  const shown = await a1();
  expect(shown.bottom, 'NVD-57: a1 wholly in view as focus is given').toBeLessThanOrEqual(shown.spaceBottom + 1);
  // Every motion of the drawer is held where it is while the bar is dragged, so the bar stands still under the pointer
  // (the dialog widens over the change of form, and the bar at its end edge with it); they play on once it is let go.
  await host.evaluate(
    (el, [every, holdNow]) => {
      const motions = ((0, eval)(every) as (root: Element) => Animation[])(el);
      (el as unknown as { resume: () => void }).resume = ((0, eval)(holdNow) as (held: Animation[]) => () => void)(motions);
    },
    [EVERY_ANIMATION, HOLD_NOW] as const,
  );
  const thumb = await items.evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const room = el.offsetWidth - el.clientWidth;
    // The thumb's length and place along its track, the items' whole height (a styled bar draws no buttons).
    const length = (el.clientHeight * el.clientHeight) / el.scrollHeight;
    const start = r.top + el.clientTop + (el.scrollTop / (el.scrollHeight - el.clientHeight)) * (el.clientHeight - length);
    const x = r.left + el.clientLeft + el.clientWidth + room / 2;
    const y = start + length / 2;
    return { room, x, y, hit: (el.getRootNode() as ShadowRoot).elementFromPoint(x, y) === el };
  });
  expect(thumb.room, 'the styled bar takes its width').toBe(10);
  expect(thumb.hit, 'the bar is the items’ own').toBe(true);
  // What the press gives the page: the drawer hears it as a pointerdown whose target is the items themselves.
  await items.evaluate((el: HTMLElement & { pressedOn?: string[] }) => {
    el.pressedOn = [];
    el.addEventListener('pointerdown', (event) => el.pressedOn!.push(event.composedPath()[0] === el ? 'items' : String((event.composedPath()[0] as Element).localName)), { once: true });
  });
  // The thumb dragged up past the start of its track takes the items back to their start, and a1 out of view below.
  await page.mouse.move(thumb.x, thumb.y);
  await page.mouse.down();
  await page.mouse.move(thumb.x, thumb.y - 240, { steps: 6 });
  await page.mouse.up();
  expect(await items.evaluate((el: HTMLElement & { pressedOn?: string[] }) => el.pressedOn), 'the press on the bar is a pointerdown on the items themselves').toEqual(['items']);
  // WebKit on macOS scrolls an overflow off the main thread: the page learns where the drag left it a frame or more later.
  await expect.poll(() => items.evaluate((el: HTMLElement) => el.scrollTop), { message: 'the drag scrolled the items to their start' }).toBe(0);
  const left = await atRest(items);
  await host.evaluate((el) => (el as unknown as { resume: () => void }).resume());
  expect(await motionCount(fold), 'the group still unfolds after the reader’s drag').toBeGreaterThan(0);
  expect((await atRest(items)).top, 'the items stay where the reader dragged them').toBe(left.top);
  const after = await a1();
  expect(after.top, 'a1 out of view below').toBeGreaterThanOrEqual(after.spaceBottom - 1);
  await motionEnded(page);
  expect((await atRest(items)).top, 'the items stay where the reader dragged them once the group has settled').toBe(left.top);
});
