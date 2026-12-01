// An anchored surface whose anchor stops being drawn by the page's own style sheet, with no attribute changed anywhere:
// what an app shell does to its header's controls at a width change (a media query gives the one a window class does
// not show `display: none`), and what a container query does when its container is resized by the page. Each
// component's own test hides its anchor by an inline style — an attribute changed on an ancestor, which the follow
// loop hears as such (src/primitives/follow.ts) — so this is the reach those leave: the anchor goes because the window
// or a container changed size, and the surface hears of it only from that size.
//
//   menu              MNU-65: close, reason anchor-hidden
//   popover           POP-5, POP-21: close, reason anchor-hidden
//   date-time picker  DTM-51 (docked): close, reason anchor-hidden
//   select            SEL-24, SEL-27: the list closed, toggle with the reason anchor-hidden (the anchor is its container)
//   combobox          CMB-22: the same
//   tooltip           TIP-9: it closes (toggle false; a tooltip's toggle carries no reason)
import { type Page, expect, test } from '@playwright/test';
import { askForFrame, rewrite } from '../test/frame-asked.js';
import { loadSpec, mountFixtures } from '../test/harness.js';

const OPTIONS = '<tanrei-option value="a">Alpha</tanrei-option><tanrei-option value="b">Beta</tanrei-option>';

/** Each component, its markup in a wrapper `#w`, the element its surface stands against, and what its close says. */
const SUBJECTS = [
  { name: 'menu', ids: 'MNU-65', anchor: '#a', heard: 'close:anchor-hidden', markup: `<div id="w"><button id="a" type="button">Edit</button></div><tanrei-menu id="s" anchor="a"><tanrei-menu-item label="Cut"></tanrei-menu-item></tanrei-menu>` },
  { name: 'popover', ids: 'POP-5, POP-21', anchor: '#a', heard: 'close:anchor-hidden', markup: `<div id="w"><button id="a" type="button">Storage</button></div><tanrei-popover id="s" anchor="a" label="Storage"><p>Used</p></tanrei-popover>` },
  { name: 'date-time-picker', ids: 'DTM-51', anchor: '#a', heard: 'close:anchor-hidden', markup: `<div id="w"><button id="a" type="button">Date</button></div><tanrei-date-time-picker id="s" presentation="docked" anchor="a" label="Date" value="2026-09-17"></tanrei-date-time-picker>` },
  { name: 'select', ids: 'SEL-24, SEL-27', anchor: '#s', heard: 'toggle:anchor-hidden', markup: `<div id="w"><tanrei-select id="s" label="Letter">${OPTIONS}</tanrei-select></div>` },
  { name: 'combobox', ids: 'CMB-22', anchor: '#s', heard: 'toggle:anchor-hidden', markup: `<div id="w"><tanrei-combobox id="s" label="Letter">${OPTIONS}</tanrei-combobox></div>` },
  { name: 'tooltip', ids: 'TIP-9', anchor: '#a', heard: 'toggle:false', markup: `<div id="w"><tanrei-tooltip id="s" text="Copy"><button id="a" type="button">Copy</button></tanrei-tooltip></div>` },
] as const;

type Overlay = HTMLElement & { open: boolean };

/** The markup on a page of its own, with what the component says logged; a `close` is granted, as a product does. */
async function mount(page: Page, markup: string) {
  await page.setViewportSize({ width: 800, height: 600 });
  await mountFixtures(page, loadSpec('popover'), { icons: true, fixtures: [], reducedMotion: true });
  await page.evaluate((html) => {
    const main = document.querySelector('main') as HTMLElement;
    main.style.display = 'block';
    main.innerHTML = `<div style="padding: 100px">${html}</div>`;
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const overlay = document.getElementById('s') as Overlay;
    for (const type of ['close', 'toggle']) {
      overlay.addEventListener(type, (event) => {
        const detail = ((event as CustomEvent).detail ?? {}) as { reason?: string; open?: boolean };
        log.push(`${type}:${detail.reason ?? detail.open}`);
        if (type === 'close') overlay.open = false;
      });
    }
  }, markup);
}

const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log);
const isOpen = (page: Page) => page.evaluate(() => (document.getElementById('s') as Overlay).open);
/** Whether a surface of the component stands in the top layer. */
const shown = (page: Page) => page.evaluate(() => [...document.getElementById('s')!.shadowRoot!.querySelectorAll('[popover]')].some((element) => element.matches(':popover-open')));

/** Opened by the product, placed beside its anchor, and nothing heard yet. */
async function openIt(page: Page) {
  await page.evaluate(() => ((document.getElementById('s') as Overlay).open = true));
  await expect.poll(() => shown(page)).toBe(true);
  expect(await log(page)).toEqual([]);
}

async function expectClosed(page: Page, heard: string) {
  await expect.poll(() => log(page)).toEqual([heard]);
  await expect.poll(() => isOpen(page)).toBe(false);
  await expect.poll(() => shown(page)).toBe(false);
  expect(await log(page), 'once').toEqual([heard]);
}

for (const subject of SUBJECTS) {
  test.describe(subject.name, () => {
    test(`${subject.ids}: an anchor that a media query gives display none at a width change — a style sheet's rule, no attribute changed — closes the open surface once`, async ({ page }) => {
      await mount(page, subject.markup);
      await page.addStyleTag({ content: `@media (width < 700px) { ${subject.anchor} { display: none; } }` });
      await openIt(page);
      await page.setViewportSize({ width: 600, height: 600 });
      await expectClosed(page, subject.heard);
    });

    test(`${subject.ids}: an anchor that a container query gives display none as the page resizes its container — no window resize, no attribute changed on an ancestor of the anchor — closes the open surface once`, async ({ page }) => {
      await mount(page, subject.markup);
      // The container is the wrapper, resized by a rule in a sheet added to the page: the anchor's ancestors keep every
      // attribute they had.
      await page.addStyleTag({ content: `#w { container-type: inline-size; } @container (width < 300px) { ${subject.anchor} { display: none; } }` });
      await openIt(page);
      await page.addStyleTag({ content: `#w { inline-size: 200px; }` });
      await expectClosed(page, subject.heard);
    });
  });
}

// An anchor that has not been drawn yet has not gone (POP-5, SEL-24, CMB-22, MNU-65, DTM-51): a surface written open
// inside a dialog the page's markup writes open stands against an anchor with no box until the dialog is shown, and
// waits for it — then it is placed beside it, above the dialog in the top layer, and a surface that takes focus when it
// opens takes it then (MNU-1, DTM-3). An anchor that goes once it has been drawn closes it as above.
/** More options than the list shows at once, the chosen one last: the list scrolls it into view (SEL-25, CMB-23). */
const MANY = Array.from({ length: 30 }, (_, n) => `<tanrei-option value="o${n}">Option ${n}</tanrei-option>`).join('');
/** `focus`: what has focus once the surface is shown, for a surface that moves it into itself (the page's focused element). */
const UNDRAWN = [
  { name: 'popover', ids: 'POP-5, POP-21', anchor: '#a', heard: 'close:anchor-hidden', chosen: null, focus: null, markup: `<button id="a" type="button">Storage</button><tanrei-popover id="s" anchor="a" label="Storage" open><p>Used</p></tanrei-popover>` },
  { name: 'select', ids: 'SEL-24, SEL-25, SEL-27', anchor: '#s', heard: 'toggle:anchor-hidden', chosen: 'Option 29', focus: null, markup: `<tanrei-select id="s" label="Letter" value="o29" open>${MANY}</tanrei-select>` },
  { name: 'combobox', ids: 'CMB-22, CMB-23', anchor: '#s', heard: 'toggle:anchor-hidden', chosen: 'Option 29', focus: null, markup: `<tanrei-combobox id="s" label="Letter" value="o29" open>${MANY}</tanrei-combobox>` },
  { name: 'menu', ids: 'MNU-65, MNU-1', anchor: '#a', heard: 'close:anchor-hidden', chosen: null, focus: '#s > tanrei-menu-item[label="Cut"]', markup: `<button id="a" type="button">Edit</button><tanrei-menu id="s" anchor="a" open><tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-menu-item label="Copy"></tanrei-menu-item></tanrei-menu>` },
  { name: 'date-time-picker', ids: 'DTM-51, DTM-3', anchor: '#a', heard: 'close:anchor-hidden', chosen: null, focus: '#s', markup: `<button id="a" type="button">Date</button><tanrei-date-time-picker id="s" presentation="docked" anchor="a" label="Date" value="2026-09-17" open></tanrei-date-time-picker>` },
] as const;

/** What has focus in the page: the element `document.activeElement` names (a shadow root's focus is its host's). */
const hasFocus = (page: Page, selector: string) => page.evaluate((each) => !!document.activeElement?.matches(each), selector);

/** The dialog the page's markup writes open, holding the subject: a document of its own, as a product's page writes it. */
async function mountInDialog(page: Page, content: string) {
  await page.setViewportSize({ width: 800, height: 600 });
  await mountFixtures(page, loadSpec('dialog'), { icons: true, fixtures: [{ id: 'd', props: { open: true, headline: 'Letters' }, content }], reducedMotion: true });
}

/** The log of what the component says, from now on; a `close` is granted, as a product does. */
const listen = (page: Page) =>
  page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const overlay = document.getElementById('s') as Overlay;
    for (const type of ['close', 'toggle']) {
      overlay.addEventListener(type, (event) => {
        const detail = ((event as CustomEvent).detail ?? {}) as { reason?: string; open?: boolean };
        log.push(`${type}:${detail.reason ?? detail.open}`);
        if (type === 'close') overlay.open = false;
      });
    }
  });

const setOpen = (page: Page, selector: string, open: boolean) =>
  rewrite(page.locator(selector), (el, value) => {
    (el as Overlay).open = value;
  }, open);

/**
 * The surface stands beside its anchor and is the topmost thing drawn there: what the window shows at the middle of its
 * box is the component (its shadow root's surface), not the dialog it is in.
 */
async function expectBeside(page: Page, anchor: string, chosen: string | null, focus: string | null) {
  await expect.poll(() => shown(page)).toBe(true);
  const placed = () =>
    page.evaluate((selector) => {
      const host = document.getElementById('s')!;
      const surface = [...host.shadowRoot!.querySelectorAll<HTMLElement>('[popover]')].find((element) => element.matches(':popover-open'));
      if (!surface) return null;
      const [s, a] = [surface.getBoundingClientRect(), document.querySelector(selector)!.getBoundingClientRect()];
      const hit = document.elementFromPoint(s.x + s.width / 2, s.y + s.height / 2);
      // The component, or what it slots into its surface (a popover's content).
      // On the side it took — below, or above where a long list has more room there — and off the anchor's edge (a
      // docked picker names no side: below or above it).
      const side = surface.dataset.side;
      const [below, above] = [s.top >= a.bottom - 0.5, s.bottom <= a.top + 0.5];
      const beside = side === undefined ? below || above : side === 'bottom' ? below : side === 'top' && above;
      return { beside, topmost: !!hit && host.contains(hit) };
    }, anchor);
  await expect.poll(placed).toEqual({ beside: true, topmost: true });
  if (focus) await expect.poll(() => hasFocus(page, focus), 'focus moved into the surface once it is shown').toBe(true);
  if (!chosen) return;
  // The whole of the chosen option is in view in the list's box that scrolls.
  const revealed = () =>
    page.evaluate((label) => {
      const root = document.getElementById('s')!.shadowRoot!;
      const scroll = root.querySelector('.scroll')!.getBoundingClientRect();
      const row = [...root.querySelectorAll('.scroll .row')].find((each) => each.querySelector('.option-label')?.textContent?.trim() === label);
      if (!row) return null;
      const box = row.getBoundingClientRect();
      return box.top >= scroll.top - 0.5 && box.bottom <= scroll.bottom + 0.5;
    }, chosen);
  await expect.poll(revealed).toBe(true);
}

for (const subject of UNDRAWN) {
  test.describe(`${subject.name} in a dialog not shown yet`, () => {
    test(`${subject.ids}: an anchor not drawn yet has not gone — written open in a dialog the page's markup writes open, the surface waits for the dialog and is then shown beside its anchor, above the dialog, a list with its chosen option in view; opened by the product while the dialog is closed, it waits again; once drawn, the anchor hidden with the dialog closes it once`, async ({ page }) => {
      await mountInDialog(page, subject.markup);
      await expect.poll(() => isOpen(page), 'still open: an anchor not drawn yet is not one that went').toBe(true);
      await expectBeside(page, subject.anchor, subject.chosen, subject.focus);
      await listen(page);
      // Drawn, then hidden with its dialog: gone, once.
      await setOpen(page, 'tanrei-dialog', false);
      await expectClosed(page, subject.heard);
      // Opened by the product while its anchor is not drawn: it waits, out of the top layer, and says nothing.
      await page.evaluate(() => ((window as unknown as { log: string[] }).log.length = 0));
      await setOpen(page, '#s', true);
      // A second frame: a placement asked for by the opening has been made by then.
      await askForFrame(page);
      expect(await shown(page), 'waits out of the top layer').toBe(false);
      expect(await log(page)).toEqual([]);
      expect(await isOpen(page)).toBe(true);
      // Its anchor drawn: placed and shown, and nothing said.
      await setOpen(page, 'tanrei-dialog', true);
      await expectBeside(page, subject.anchor, subject.chosen, subject.focus);
      expect(await log(page)).toEqual([]);
    });
  });
}
