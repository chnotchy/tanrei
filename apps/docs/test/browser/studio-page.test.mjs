// Theme Studio's page (components/StudioPage.astro): the Studio, the whole window, with its own bar and none of the
// documentation's frame; the rail of the look and the panel it opens; its layer in the page's address, so that a link
// opens it on the same layer, under the banner of a shared layer, without writing over the one a browser kept; Export,
// with the next steps the CLI takes and a link to share; the start point, and a layer file loaded from it; undo and
// redo, from the bar and from the keyboard; every part of it within reach of the Tab key; the preview's five screens,
// in light, dark and side by side; and nothing axe finds, wide and narrow.
//
//   pnpm --filter @tanrei/docs build && pnpm --filter @tanrei/docs test:browser
//   DOCS_ENGINES=chromium,firefox,webkit node --test test/browser/studio-page.test.mjs   # in each engine
//
// It reads `dist/` and serves it on a free port, as the host does (host.mjs).
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { serveDist } from './host.mjs';
import { engines, launch, outstanding, settlePage } from './launch.mjs';
import { SETTLE } from './waits.mjs';
import { siteBuilt } from './site-built.mjs';

// Each test's limit, the backstop for a wait with none of its own (launch.mjs): the slowest, the preview’s five
// screens, took 64 s in CI.
const LIMIT = { timeout: 240_000 };

const docs = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(docs, 'dist');
siteBuilt('studio/index.html');

const ENGINES = engines();
const WIDE = { width: 1440, height: 900 };
const NARROW = { width: 390, height: 844 };

let host;
let origin;
before(async () => {
  host = await serveDist(dist);
  origin = host.origin;
});
after(async () => host?.close());

/** The Studio's page, opened and drawn; what the page said in its console is collected. */
async function open(browser, { viewport = WIDE, url = '/studio/', locale = 'en-US', colorScheme = 'light' } = {}) {
  const context = await browser.newContext({ viewport, locale, colorScheme });
  context.setDefaultTimeout(30_000);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(origin + url);
  await page.waitForSelector('[data-studio][data-pane] [data-rail] [data-row]');
  // Every element of the page defined, the fonts in, and two frames since (each wait bounded: launch.mjs).
  await settlePage(page, { among: '*' });
  return { context, page, problems, close: () => context.close() };
}

const box = (page, selector) => page.locator(selector).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) }; });
const layer = (page) => page.evaluate(() => window.tanreiStudio.getLayer());
const param = (page) => page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('layer'));
/**
 * From now on, what each snackbar says as it is shown (`window.shown`), not read afterwards: a message with no action
 * leaves by itself 4 s after it is shown (the snackbar's short timeout), and on a busy runner a read after the action
 * that shows it could come later. Over the open Export sheet a snackbar is shown inside the sheet's modal dialog, in its
 * shadow root, where a `toggle` (which does not cross a shadow root) never reaches the document: both are listened to.
 */
const keepSnackbars = (page) =>
  page.evaluate(() => {
    window.shown = [];
    const keep = (event) => event.target.localName === 'tanrei-snackbar' && event.newState === 'open' && window.shown.push(event.target.message);
    for (const root of [document, document.querySelector('[data-export-sheet]')?.shadowRoot]) root?.addEventListener('toggle', keep, true);
  });
/** Choose a base system, as a person does: the rail's Base system, then its radio button. */
const chooseBase = async (page, id) => {
  if (!(await page.locator('[data-panel="base"]').count())) await page.locator('[data-rail] [data-row="base"]').click();
  await page.locator(`[data-panel="base"] tanrei-radio-button[data-value="${id}"]`).click();
};
/** Where the focus is: the element that has it, through shadow roots, and the Studio's part it stands in. */
const focused = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    const host = el;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const part = host?.closest('[data-bar], [data-rail], .ts-preview, [data-panel-handle], [data-inspector]');
    return { tag: host?.localName ?? '', part: part ? (part.dataset.bar !== undefined ? 'bar' : part.dataset.rail !== undefined ? 'rail' : part.dataset.panelHandle !== undefined ? 'handle' : part.dataset.inspector !== undefined ? 'panel' : 'preview') : 'page', undo: Boolean(host?.closest('[data-undo]')), redo: Boolean(host?.closest('[data-redo]')), brand: Boolean(host?.closest('.docs-studio-brand')) };
  });

for (const engine of ENGINES) {
  describe(`in ${engine}`, () => {
    let browser;
    before(async () => (browser = await launch(engine)));
    after(async () => browser?.close());

    test('1440 wide: the Studio is the whole window — its bar, then the rail, the preview and the panel side by side, each scrolling by itself', LIMIT, async () => {
      const { page, problems, close } = await open(browser);
      try {
        assert.equal(await page.locator('tanrei-app-shell, .docs-app-bar').count(), 0, 'none of the documentation’s frame');
        // The page's brand and its link to the page about the tool stand in the Studio's bar.
        assert.equal(await page.locator('[data-bar] .docs-studio-brand').getAttribute('href'), '/');
        assert.equal(await page.locator('[data-bar] .docs-studio-about').getAttribute('href'), '/foundations/theme-studio/');
        const [bar, rail, preview, panel] = await Promise.all(['[data-bar]', '[data-rail]', '.ts-preview', '[data-inspector]'].map((selector) => box(page, selector)));
        assert.equal(bar.top, 0);
        for (const part of [rail, preview, panel]) assert.ok(Math.abs(part.top - bar.bottom) <= 1 && part.bottom === WIDE.height, `under the bar, down to the window’s foot: ${JSON.stringify(part)}`);
        assert.ok(rail.left === 0 && rail.right <= preview.left && preview.right <= panel.left && panel.right === WIDE.width, `rail | preview | panel: ${JSON.stringify({ rail, preview, panel })}`);
        assert.ok(preview.width > panel.width && panel.width >= 320, `the preview has the most room: ${preview.width}, the panel ${panel.width}`);
        const scroll = await page.evaluate(() => ({ width: document.scrollingElement.scrollWidth, height: document.scrollingElement.scrollHeight }));
        assert.deepEqual(scroll, { width: WIDE.width, height: WIDE.height }, 'the page itself does not scroll');
        assert.equal(await page.locator('[data-rail] .ts-rail-rows').evaluate((el) => getComputedStyle(el).display), 'grid', 'the rows stand in a column in the rail');
        assert.equal(await page.locator('[data-rail-rows] [data-row]').count(), 9, 'the nine rows of the look');
        assert.equal(await page.locator('[data-rail] [data-row="color"]').getAttribute('aria-current'), 'true', 'the brand color is the row the panel shows');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('1440 wide, in each of the six languages, light and dark: the preview’s bar is one line — the screens, the scheme, and the button of the contrast and the emphasis — each label whole', LIMIT, async () => {
      for (const prefix of ['', '/ja', '/es', '/ar', '/hi', '/zh-cn']) {
        for (const colorScheme of ['light', 'dark']) {
          const { page, problems, close } = await open(browser, { url: `${prefix}/studio/`, colorScheme });
          try {
            const bar = await page.evaluate(() => {
              const shown = [...document.querySelectorAll('.ts-preview-bar > tanrei-tabs, .ts-preview-conditions > *')].filter((el) => el.getClientRects().length);
              const middles = shown.map((el) => { const r = el.getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
              const box = document.querySelector('.ts-preview-bar').getBoundingClientRect();
              // A tab's label cut short: wider than the room its tab gives it. A row of tabs that scrolls: a tab out of sight.
              const cut = [...document.querySelectorAll('.ts-preview-bar tanrei-tab')].map((tab) => tab.shadowRoot.querySelector('[part~="label"]')).filter((label) => label && label.scrollWidth > label.clientWidth + 1).map((label) => label.textContent);
              for (const tabs of document.querySelectorAll('.ts-preview-bar tanrei-tabs')) {
                const scroller = tabs.shadowRoot.querySelector('[part~="scroller"]');
                if (scroller.scrollWidth > scroller.clientWidth + 1) cut.push(`${tabs.getAttribute('label')} scrolls`);
              }
              return { spread: Math.max(...middles) - Math.min(...middles), count: shown.length, inside: shown.every((el) => { const r = el.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1; }), cut };
            });
            assert.ok(bar.spread <= 2 && bar.count >= 3 && bar.inside, `${prefix || '/en'} ${colorScheme}: the bar is one line, inside the preview: ${JSON.stringify(bar)}`);
            assert.deepEqual(bar.cut, [], `${prefix || '/en'} ${colorScheme}: no label is cut`);
            const [label, tip] = await page.locator('[data-view-more]').evaluate((el) => [el.label, el.parentElement.localName === 'tanrei-tooltip' && el.parentElement.text]);
            assert.ok(label && label === tip, `the button that shows its glyph alone is named, and its tooltip says its name: ${label} / ${tip}`);
            assert.deepEqual(problems, []);
          } finally {
            await close();
          }
        }
      }
    });

    test('1280 wide, in each of the six languages: the overview is two columns beside the rail and the panel, and nothing in it is wider than its panel', LIMIT, async () => {
      for (const prefix of ['', '/ja', '/es', '/ar', '/hi', '/zh-cn']) {
        const { page, problems, close } = await open(browser, { url: `${prefix}/studio/`, viewport: { width: 1280, height: 900 } });
        try {
          const overview = await page.evaluate(() => {
            const grid = document.querySelector('[data-scope] .ts-s-overview');
            const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
            const wide = [...grid.querySelectorAll('.ts-s-panel *')].filter((el) => {
              if (!el.getClientRects().length) return false;
              const [box, panel] = [el.getBoundingClientRect(), el.closest('.ts-s-panel').getBoundingClientRect()];
              return box.right > panel.right + 1 || box.left < panel.left - 1;
            }).map((el) => el.localName);
            return { columns, wide };
          });
          assert.deepEqual(overview, { columns: 2, wide: [] }, `${prefix || '/en'}: ${JSON.stringify(overview)}`);
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      }
    });

    test('a device in dark: the page follows it, and the preview opens in dark too, until the person chooses', LIMIT, async () => {
      const { page, close } = await open(browser, { colorScheme: 'dark' });
      try {
        assert.equal(await page.locator('html').getAttribute('data-tanrei-theme'), null, 'the page follows the device');
        assert.equal(await page.locator('[data-modes]').evaluate((tabs) => tabs.value), 'dark');
        assert.equal(await page.locator('[data-scope]').getAttribute('data-mode'), 'dark');
      } finally {
        await close();
      }
    });

    test('1440 wide: the handle resizes the panel, from the keyboard, between its least and what leaves the preview its own', LIMIT, async () => {
      const { page, close } = await open(browser);
      try {
        const handle = page.locator('[data-panel-handle]');
        const before = (await box(page, '[data-inspector]')).width;
        assert.equal(await handle.evaluate((el) => el.value), before, 'the handle says the panel’s width');
        await handle.focus();
        await page.keyboard.press('ArrowLeft'); // toward the start edge: the panel widens
        await page.keyboard.press('ArrowLeft');
        const wider = (await box(page, '[data-inspector]')).width;
        assert.equal(wider, before + 32);
        await page.keyboard.press('Home');
        const least = (await box(page, '[data-inspector]')).width;
        assert.equal(least, 320, 'Home: the least');
        await page.keyboard.press('End');
        const most = await box(page, '[data-inspector]');
        assert.ok(most.width > wider && (await box(page, '.ts-preview')).width >= 360, `End: the most that leaves the preview its least (${most.width})`);
        assert.equal(await handle.evaluate((el) => [el.value, el.min, el.max].every(Number.isFinite)), true);
      } finally {
        await close();
      }
    });

    for (const width of [390, 360]) {
      test(`${width} wide, in Spanish: the start point's menu lists each example on one line, and on a long start with an invalid edit at Source the bar is still one line`, LIMIT, async () => {
        const { page, problems, close } = await open(browser, { viewport: { width, height: 844 }, url: '/es/studio/', locale: 'es' });
        try {
          await page.locator('[data-start-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-start-menu]')?.open === true);
          // The gallery as the approved design lists it, each example's line on one line of the menu.
          const gallery = await page.locator('[data-start-group="gallery"] tanrei-menu-radio-item').evaluateAll((items) => items.map((item) => { const line = item.shadowRoot.querySelector('[part="supporting-text"]'); return [item.value, line.textContent, Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight))]; }));
          assert.deepEqual(gallery, [['m3-like', 'Ejemplo al estilo de Material 3', 1], ['cupertino', 'Ejemplo al estilo de Apple', 1]]);
          await page.locator('[data-start="cupertino"]').click();
          await page.waitForFunction(() => document.querySelector('[data-start-short]')?.textContent === 'cupertino');
          // An edit at Source that does not parse: its button stands in the bar in Inspect's place, its glyph alone, named
          // and with a tooltip; it opens Inspect, at Source.
          await page.locator('[data-inspect]').click();
          await page.locator('[data-inspect-tabs] tanrei-tab[data-value="source"]').click();
          await page.locator('[data-source]').fill('{ "draft": ');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.querySelector('[data-inspect-sheet]')?.open === false);
          const draft = page.locator('[data-bar] [data-draft-button]');
          assert.deepEqual(await draft.evaluate((el) => [el.label, el.textContent.trim(), el.parentElement.localName, el.parentElement.text]), ['El JSON tiene ediciones no válidas', 'warning', 'tanrei-tooltip', 'El JSON tiene ediciones no válidas']);
          assert.equal(await page.locator('[data-bar] [data-draft-badge]').isVisible(), false, 'the chip of a wider window is not drawn');
          const bar = await page.evaluate(() => {
            const shown = [...document.querySelectorAll('[data-bar] tanrei-button, [data-bar] a, [data-bar] tanrei-chip')].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
            const middles = shown.map((el) => { const r = el.getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
            return { spread: Math.max(...middles) - Math.min(...middles), right: Math.max(...shown.map((el) => Math.round(el.getBoundingClientRect().right))) };
          });
          assert.ok(bar.spread <= 2 && bar.right <= width, `the bar is one line, inside the window: ${JSON.stringify(bar)}`);
          assert.equal(await page.locator('[data-bar] [data-inspect]').isVisible(), false, 'Inspect gives the draft its place');
          await draft.click();
          await page.waitForFunction(() => document.querySelector('[data-inspect-sheet]')?.open === true && document.querySelector('[data-inspect-tabs]')?.value === 'source');
          assert.equal(await page.locator('[data-source]').inputValue(), '{ "draft": ');
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      });
    }

    test('390 wide: the preview takes the window, the rail is one line at its foot, and a row opens the panel between them; nothing scrolls sideways', LIMIT, async () => {
      const { page, problems, close } = await open(browser, { viewport: NARROW });
      try {
        const [bar, preview, rail] = await Promise.all(['[data-bar]', '.ts-preview', '[data-rail]'].map((selector) => box(page, selector)));
        assert.ok(Math.abs(preview.top - bar.bottom) <= 1 && preview.bottom <= rail.top && rail.bottom === NARROW.height, `the preview under the bar, the rail at the window’s foot: ${JSON.stringify({ bar, preview, rail })}`);
        assert.equal((await box(page, '[data-inspector]')).width, 0, 'the panel is closed until a row is chosen');
        // The bar is one line: what it shows stands on one line, a control with a glyph alone is named and has a tooltip.
        const bar1 = await page.evaluate(() => {
          const shown = [...document.querySelectorAll('[data-bar] tanrei-button, [data-bar] a, [data-bar] tanrei-chip')].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
          const middles = shown.map((el) => { const r = el.getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
          const glyphsAlone = shown.filter((el) => el.localName === 'tanrei-button' && !el.textContent.replace(/\s/g, '').replace(el.querySelector('[slot="icon"]')?.textContent ?? '', ''));
          return { spread: Math.max(...middles) - Math.min(...middles), unnamed: glyphsAlone.filter((el) => !el.label).map((el) => el.outerHTML.slice(0, 80)), untipped: glyphsAlone.filter((el) => el.parentElement?.localName !== 'tanrei-tooltip').map((el) => el.outerHTML.slice(0, 80)), count: shown.length };
        });
        assert.ok(bar1.spread <= 2 && bar1.count >= 6, `the bar is one line: ${JSON.stringify(bar1)}`);
        assert.deepEqual([bar1.unnamed, bar1.untipped], [[], []], 'a control that shows its glyph alone is named, and has a tooltip');
        assert.deepEqual(await page.locator('[data-rail] .ts-rail-lists').evaluate((el) => [getComputedStyle(el).display, getComputedStyle(el).overflowX, el.getBoundingClientRect().right <= innerWidth + 1]), ['flex', 'auto', true], 'the rail stands in one line that scrolls by itself, inside the page');
        assert.equal(await page.locator('[data-panel-handle]').evaluate((el) => el.getBoundingClientRect().width), 0, 'no handle: nothing to resize');
        // A row opens the panel: under the preview, over the rail, with the row's name and a way to close it.
        await page.locator('[data-rail] [data-row="radius"]').click();
        const [open, panel, under] = await Promise.all(['.ts-preview', '[data-inspector]', '[data-rail]'].map((selector) => box(page, selector)));
        assert.ok(open.bottom <= panel.top && panel.bottom <= under.top && under.bottom === NARROW.height, `preview, panel, rail: ${JSON.stringify({ open, panel, under })}`);
        assert.equal(await page.locator('[data-sheet-title]').textContent(), 'Corners');
        // (What stands inside the rail's line is in a box that scrolls by itself.)
        const wide = await page.evaluate(() => [...document.querySelectorAll('[data-bar] *, [data-rail] *, [data-inspector] [data-panel] > header *')].filter((el) => !el.closest('.ts-rail-lists') && el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.localName));
        assert.deepEqual({ page: await page.evaluate(() => document.scrollingElement.scrollWidth), wide }, { page: NARROW.width, wide: [] });
        await page.locator('[data-sheet-close]').click();
        assert.equal((await box(page, '[data-inspector]')).width, 0, 'closed again');
        assert.equal(await page.evaluate(() => document.activeElement?.closest('[data-row]')?.dataset.row), 'radius', 'the focus back on the row');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('the layer is in the address: a link opens the Studio on the same layer, in a browser that kept nothing, under a banner that says where it came from', LIMIT, async () => {
      const first = await open(browser);
      let link;
      try {
        assert.equal(await param(first.page), null, 'an untouched layer writes no address');
        await chooseBase(first.page, 'cupertino');
        await first.page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('layer'));
        link = first.page.url();
        assert.match(link, /\/studio\/#layer=[A-Za-z0-9_-]+$/);
        assert.equal((await layer(first.page)).extends, 'cupertino');
        assert.deepEqual(first.problems, []);
      } finally {
        await first.close();
      }
      const second = await open(browser, { url: link.slice(origin.length) });
      try {
        assert.equal((await layer(second.page)).extends, 'cupertino', 'the link’s layer');
        // The banner: what the layer is, and that this browser keeps it; nothing of its own was kept, so it may be put away.
        const banner = second.page.locator('[data-shared-banner]');
        assert.equal(await banner.evaluate((el) => el.open), true);
        assert.match(await banner.textContent(), /A shared layer: acme, on Cupertino \(Apple HIG-inspired\)/);
        assert.equal(await banner.evaluate((el) => el.closable), true, 'nothing to choose: it may be closed');
        assert.equal(await second.page.locator('[data-keep-shared], [data-back-to-mine]').count(), 0);
        await second.page.locator('[data-export-shared]').click();
        await second.page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
        await second.page.keyboard.press('Escape');
        await second.page.waitForFunction(() => !document.querySelector('[data-export-sheet]').open);
        await second.page.locator('[data-rail] [data-row="base"]').click();
        assert.equal(await second.page.locator('[data-panel="base"] tanrei-radio-group').evaluate((group) => group.value), 'cupertino', 'and the controls show it');
        assert.deepEqual(second.problems, []);
      } finally {
        await second.close();
      }
    });

    test('a link opened in a browser that kept a layer of its own: the link’s layer is shown, the kept one is not written over, and the notice leads back to it or keeps the link’s', LIMIT, async () => {
      const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('tanrei-theme-studio')).layer.extends);
      const first = await open(browser);
      let link;
      try {
        await chooseBase(first.page, 'cupertino');
        await first.page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('layer'));
        link = first.page.url().slice(origin.length);
      } finally {
        await first.close();
      }
      const { page, problems, close } = await open(browser);
      try {
        // This browser's own layer.
        await chooseBase(page, 'm3-like');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('tanrei-theme-studio') ?? '{}').layer?.extends === 'm3-like');
        const banner = page.locator('[data-shared-banner]');
        // The link, loaded anew each time: an address of its own (a query the page ignores), so it is no step within the page.
        let visit = 0;
        const openLink = async () => {
          await page.goto(`${origin}/studio/?visit=${++visit}${link.slice(link.indexOf('#'))}`);
          await page.waitForSelector('[data-studio][data-pane]');
          await page.waitForFunction(() => window.tanreiStudio.getLayer().extends === 'cupertino');
        };
        await openLink();
        assert.equal(await banner.evaluate((el) => el.open), true, 'the banner says the layer is the link’s');
        assert.match(await banner.textContent(), /A shared layer: acme, on Cupertino \(Apple HIG-inspired\)/, 'what it is');
        assert.match(await banner.textContent(), /Your own layer, acme, is still the one this browser keeps/, 'and that the visitor’s own is kept');
        assert.equal(await banner.evaluate((el) => el.closable), false, 'a choice to make: it stays until it is made');
        assert.equal(await kept(), 'm3-like', 'and the layer this browser kept is still the one kept');
        assert.equal(await page.locator('[data-undo]').evaluate((el) => el.disabled), true, 'nothing to undo: the link’s layer is no edit');
        await page.locator('[data-back-to-mine]').click();
        assert.equal((await layer(page)).extends, 'm3-like', 'back to the kept layer');
        assert.equal(await banner.evaluate((el) => el.open), false);
        const linked = new URLSearchParams(link.slice(link.indexOf('#') + 1)).get('layer');
        await page.waitForFunction((code) => { const now = new URLSearchParams(location.hash.slice(1)).get('layer'); return now && now !== code; }, linked);
        // Keeping the link's layer: this browser keeps it from then on.
        await openLink();
        await page.locator('[data-keep-shared]').click();
        assert.equal(await banner.evaluate((el) => el.open), false);
        assert.equal(await kept(), 'cupertino', 'kept');
        // An edit of the link's layer keeps it too.
        await chooseBase(page, 'm3-like');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('tanrei-theme-studio')).layer.extends === 'm3-like');
        await openLink();
        await chooseBase(page, 'tanrei');
        assert.equal(await banner.evaluate((el) => el.open), false, 'the notice goes with the first edit');
        assert.equal(await kept(), 'tanrei', 'and the edited layer is the one kept');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('undo and redo: from the bar’s buttons and from the keyboard, the address following', LIMIT, async () => {
      const { page, problems, close } = await open(browser);
      try {
        const undo = page.locator('[data-undo]');
        const redo = page.locator('[data-redo]');
        assert.deepEqual([await undo.evaluate((el) => el.disabled), await redo.evaluate((el) => el.disabled)], [true, true], 'nothing to undo or redo yet');
        await chooseBase(page, 'cupertino');
        await page.waitForFunction(() => window.tanreiStudio.getState().canUndo);
        await undo.click();
        assert.equal((await layer(page)).extends, 'tanrei', 'the button undoes');
        await page.waitForFunction(() => !location.hash.includes('layer='));
        assert.equal(await redo.evaluate((el) => el.disabled), false);
        await redo.click();
        assert.equal((await layer(page)).extends, 'cupertino', 'and redoes');
        await page.waitForFunction(() => location.hash.includes('layer='));
        // The keys, with the focus in the rail (a control that holds no text).
        await page.locator('[data-rail] [data-row="color"]').focus();
        await page.keyboard.press('ControlOrMeta+z');
        assert.equal((await layer(page)).extends, 'tanrei', '⌘Z undoes');
        await page.keyboard.press('ControlOrMeta+Shift+z');
        assert.equal((await layer(page)).extends, 'cupertino', '⇧⌘Z redoes');
        assert.equal(await page.locator('[data-status]').textContent(), 'Redone.', 'and says so');
        // In a field that holds text, the keys are the field's.
        await page.locator('[data-export-open]').click();
        await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
        await page.locator('[data-id] input').focus();
        await page.keyboard.press('ControlOrMeta+z');
        assert.equal((await layer(page)).extends, 'cupertino', 'not taken from a text field');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('the address is the last step’s: the layer of a step before, packed only after the next step’s is written, is not written over it', LIMIT, async () => {
      const { page, problems, close } = await open(browser);
      try {
        // The next layer packed for the address is held until it is let go: as a busy runner's page may take longer to
        // pack it than the person takes to the next step. (The pack reads its compressed text back through a Response
        // made of the stream, which has no URL; a fetched one has one.) `packReturned` is set as the held read returns,
        // so a later task that sees it comes after whatever the Studio did with the layer.
        await page.evaluate(() => {
          const read = Response.prototype.arrayBuffer;
          let release;
          const held = new Promise((resolve) => (release = resolve));
          Object.assign(window, { packHeld: false, packReturned: false, releasePack: release });
          Response.prototype.arrayBuffer = async function () {
            if (this.url !== '' || window.packHeld) return read.call(this);
            window.packHeld = true;
            const bytes = await read.call(this);
            await held;
            window.packReturned = true;
            return bytes;
          };
        });
        await chooseBase(page, 'cupertino');
        await page.waitForFunction(() => window.packHeld);
        // The next step, written while the step before is still being packed.
        await chooseBase(page, 'm3-like');
        assert.equal((await layer(page)).extends, 'm3-like');
        await page.waitForFunction(() => location.hash.includes('layer='));
        const written = await param(page);
        await page.evaluate(() => window.releasePack());
        await page.waitForFunction(() => window.packReturned);
        assert.equal(await param(page), written, 'the address still holds the last step’s layer');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('the start point: an example of the theme gallery, undone; the root listed and not offered; a layer file loaded, and one refused with the reason in the panel', LIMIT, async () => {
      const { page, problems, close } = await open(browser);
      try {
        const menu = page.locator('[data-start-menu]');
        const openMenu = async () => {
          await page.locator('[data-start-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-start-menu]')?.open === true);
        };
        assert.equal(await page.locator('[data-start-label]').textContent(), 'Start: Tanrei');
        await openMenu();
        assert.equal(await menu.locator('[data-start="core"]').evaluate((el) => el.disabled), true, 'the root is listed, and not offered yet');
        await menu.locator('[data-start="m3-like"]').click();
        await page.waitForFunction(() => window.tanreiStudio.getLayer().extends === 'm3-like');
        assert.equal(await page.locator('[data-start-label]').textContent(), 'Start: m3-like');
        await page.waitForFunction(() => location.hash.includes('layer='));
        await page.locator('[data-undo]').click();
        assert.equal((await layer(page)).extends, 'tanrei', 'one step to undo');
        // A file, through the browser's own picker.
        const load = async (name, text) => {
          await openMenu();
          const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu.locator('[data-start-file]').click()]);
          await chooser.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
        };
        await load('acme.system.json', JSON.stringify({ id: 'acme', extends: 'cupertino', palettes: { primary: { source: { seed: '#0b6e4f' } } } }));
        await page.waitForFunction(() => window.tanreiStudio.getLayer().extends === 'cupertino');
        assert.equal((await layer(page)).palettes.primary.source.seed, '#0b6e4f');
        await load('nope.json', JSON.stringify({ id: 'acme', extends: 'nope' }));
        await page.waitForFunction(() => document.querySelector('[data-import-report]')?.open === true);
        assert.match(await page.locator('[data-import-report]').textContent(), /nope\.json was not loaded[\s\S]*"extends": "nope" is not a shipped system/);
        assert.equal((await layer(page)).extends, 'cupertino', 'the layer is as it was');
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('every part is within reach of the Tab key, in the order it is drawn: the bar, the rail, the preview, the handle, the panel', LIMIT, async () => {
      const { page, close } = await open(browser);
      try {
        await page.locator('body').focus();
        const seen = [];
        // WebKit moves through buttons and links with Option+Tab, as Safari does unless the reader asks otherwise.
        const tab = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
        // The preview's screen is a product's page: each of its controls is a stop on the way to the panel, and the
        // rail's rows, their locks and the rest of what a layer holds are stops of their own.
        for (let i = 0; i < 200; i += 1) {
          await page.keyboard.press(tab);
          const at = await focused(page);
          seen.push(at);
          if (at.part === 'panel') break;
        }
        const parts = seen.map((at) => at.part).filter((part, i, all) => part !== all[i - 1]);
        assert.deepEqual(parts, ['bar', 'rail', 'preview', 'handle', 'panel'], JSON.stringify(seen));
        assert.ok(seen.some((at) => at.undo) && seen.some((at) => at.redo), 'undo and redo are stops while there is nothing to do');
      } finally {
        await close();
      }
    });

    test('the preview’s five screens, from its bar: light, dark and side by side; axe finds nothing on any; each switch is drawn at once', LIMIT, async (t) => {
      const { page, problems, close } = await open(browser);
      try {
        const screens = ['overview', 'dashboard', 'settings', 'list', 'docs'];
        /**
         * A tab of the preview's bar pressed; how long until the frame after the one the switch was drawn in. The two
         * frames are given the bound of `settle` (waits.mjs), and fail at once when they do not come.
         */
        const press = async (group, value) => {
          const ms = await page.evaluate(
            ([selector, value, bound]) =>
              new Promise((resolve) => {
                const started = performance.now();
                const timer = setTimeout(() => resolve(null), bound);
                document.querySelector(`${selector} > tanrei-tab[data-value="${value}"]`).click();
                requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(timer), resolve(Math.round(performance.now() - started)))));
              }),
            [group, value, SETTLE.frames],
          );
          if (ms === null) throw new Error(`${value} pressed in ${group}: two frames not drawn in ${SETTLE.frames / 1000} s. Outstanding: ${outstanding(page)}.`);
          return ms;
        };
        const drawn = async (screen) => {
          await page.waitForSelector(`[data-scope] [data-screen="${screen}"]`);
          await settlePage(page, { among: '[data-scope] *', fonts: false });
        };
        const times = {};
        for (const mode of ['light', 'dark', 'both']) {
          times[mode] = await press('[data-modes]', mode);
          for (const screen of screens) {
            times[`${mode} ${screen}`] = await press('[data-screens]', screen);
            await drawn(screen);
            assert.equal(await page.locator(`[data-scope] [data-screen="${screen}"]`).count(), mode === 'both' ? 2 : 1, `${mode}: ${screen}`);
            const report = await new AxeBuilder({ page }).include('[data-scope]').analyze();
            assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), [], `axe: ${screen}, ${mode}`);
          }
        }
        t.diagnostic(`${engine}: ${Object.entries(times).map(([what, ms]) => `${what} ${ms} ms`).join(', ')}`);
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('390 wide, in each of the six languages: Export’s Command tab fits the window, its commands wrapped and whole, and axe finds nothing', LIMIT, async () => {
      for (const prefix of ['', '/ja', '/es', '/ar', '/hi', '/zh-cn']) {
        const { page, problems, close } = await open(browser, { url: `${prefix}/studio/`, viewport: NARROW });
        try {
          await page.locator('[data-export-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
          await page.locator('[data-export-tabs] > tanrei-tab[data-tab="command"]').click();
          const commands = page.locator('[data-export-commands]');
          await commands.waitFor();
          assert.match(await commands.evaluate((el) => el.code), /\nnpx tanrei init --from acme\.system\.json\n/, prefix);
          const sheet = await box(page, '[data-export-sheet] [data-export]');
          const block = await box(page, '[data-export-commands]');
          assert.ok(block.left >= sheet.left && block.right <= sheet.right, `${prefix || '/'}: the block within the sheet ${JSON.stringify({ sheet, block })}`);
          assert.equal(await page.evaluate(() => document.scrollingElement.scrollWidth), NARROW.width, `${prefix || '/'}: nothing wider than the window`);
          const report = await new AxeBuilder({ page }).include('[data-export-sheet]').analyze();
          assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), [], `${prefix || '/'}: axe`);
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      }
    });

    test('1440 and 390 wide, in English, Spanish and Arabic: each command of Export’s What next reads whole in the sheet, wrapped, and none scrolls sideways', LIMIT, async () => {
      for (const viewport of [WIDE, NARROW]) {
        for (const prefix of ['', '/es', '/ar']) {
          const { page, problems, close } = await open(browser, { url: `${prefix}/studio/`, viewport });
          try {
            await page.locator('[data-export-open]').click();
            await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
            await page.locator('[data-export-tabs] > tanrei-tab[data-tab="next"]').click();
            await page.locator('[data-export-command]').first().waitFor();
            const blocks = await page.locator('[data-export-command]').evaluateAll((els) =>
              els.map((el) => { const body = el.shadowRoot.querySelector('[part~="body"]'); return { code: el.code, wrap: el.hasAttribute('wrap'), scrolls: body.scrollWidth > body.clientWidth + 1 }; }),
            );
            const where = `${viewport.width} ${prefix || '/'}`;
            assert.deepEqual(blocks.map((block) => block.code), ['npm install --save-dev @tanrei/cli', 'npx tanrei init --from acme.system.json', 'npx tanrei build', 'npx tanrei studio'], where);
            assert.deepEqual(blocks.filter((block) => !block.wrap || block.scrolls), [], `${where}: every command wrapped and whole`);
            const sheet = await box(page, '[data-export-sheet] [data-export]');
            for (const block of await page.locator('[data-export-command]').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right) }; }))) {
              assert.ok(block.left >= sheet.left && block.right <= sheet.right, `${where}: the block within the sheet ${JSON.stringify({ sheet, block })}`);
            }
            assert.deepEqual(problems, []);
          } finally {
            await close();
          }
        }
      }
    });

    test('Export: the file, the next steps as the CLI takes them, and a link to the layer', LIMIT, async () => {
      const { page, problems, close } = await open(browser);
      try {
        await chooseBase(page, 'cupertino');
        await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('layer'));
        await page.locator('[data-export-open]').click();
        await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
        // A product on Cupertino: the build's checks warn (a product layer reports what it does not meet), and say where.
        assert.equal(await page.locator('[data-export-status]').getAttribute('data-state'), 'warning');
        assert.match(await page.locator('[data-export-status]').textContent(), /Valid, with \d+ warnings? from the build’s checks/);
        assert.deepEqual(await page.locator('[data-export-json]').evaluate((el) => JSON.parse(el.code)), await layer(page));
        // The example the layer is on: depend on it (the default), or write every value.
        assert.equal(await page.locator('[data-export-every]').evaluate((el) => el.value), 'depend');
        // Command: the CLI's commands as one block to copy — the tool, the downloaded file taken in, the build. The CLI
        // takes the file, never the link, so the block names the file.
        await page.locator('[data-export-tabs] > tanrei-tab[data-tab="command"]').click();
        const commands = page.locator('[data-export-commands]');
        await commands.waitFor();
        assert.equal(await commands.evaluate((el) => el.code), 'npm install --save-dev @tanrei/cli\nnpx tanrei init --from acme.system.json\nnpx tanrei build');
        assert.deepEqual(await commands.evaluate((el) => [el.getAttribute('label'), el.hasAttribute('copy'), el.getAttribute('copy-label'), el.hasAttribute('wrap')]), ['Commands to run in your product', true, 'Copy the command', true], 'named, copied whole, and wrapped: nothing scrolls sideways');
        assert.doesNotMatch(await commands.evaluate((el) => el.code), /https?:|#/, 'no link in the command');
        // The keyboard reaches its copy button: Tab from the tab row lands in the block.
        await page.locator('[data-export-tabs] > tanrei-tab[data-tab="command"]').focus();
        let inBlock = false;
        for (let step = 0; step < 6 && !inBlock; step += 1) {
          await page.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
          inBlock = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-export-commands]')));
        }
        assert.ok(inBlock, 'Tab reaches the copy button of the commands');
        await page.locator('[data-export-tabs] > tanrei-tab[data-tab="next"]').click();
        assert.deepEqual(await page.locator('[data-export-command]').evaluateAll((els) => els.map((el) => el.code)), ['npm install --save-dev @tanrei/cli', 'npx tanrei init --from acme.system.json', 'npx tanrei build', 'npx tanrei studio']);
        assert.equal(await page.locator('[data-export-next] ~ p a').last().getAttribute('href'), '/getting-started/your-design-system/');
        // Written out, the file extends the root: init --from takes it as it is, whatever it extends.
        await page.locator('[data-export-every] tanrei-radio-button[data-value="every"]').click();
        await page.waitForFunction(() => document.querySelector('[data-export-command="npx tanrei init"]')?.code === 'npx tanrei init --from acme.system.json');
        // At the sheet's foot, whichever tab is shown: Download, and the link — the address of this layer — said in a snackbar.
        assert.deepEqual(await page.locator('[data-export-sheet]').evaluate((el) => [...el.querySelectorAll(':scope > [slot="actions"]')].map((action) => action.dataset.exportCopyLink === '' ? 'copy link' : action.dataset.exportDownload === '' ? 'download' : action.localName)), ['copy link', 'download']);
        if (engine === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await keepSnackbars(page);
        await page.locator('[data-export-copy-link]').click();
        // (Copied, or — where the engine refuses the clipboard — where the link is.)
        const answers = ['Link copied.', 'Couldn’t copy the link. It’s this page’s address — copy it from your browser’s address bar.'];
        const snackbar = await page.waitForFunction((answers) => answers.includes(window.shown.at(-1)) && window.shown.at(-1), answers, { timeout: 5000 }).then(
          (handle) => handle.jsonValue(),
          () => page.evaluate(() => window.shown.at(-1)),
        );
        assert.ok(answers.includes(snackbar), 'the snackbar says what was done');
        if (engine === 'chromium') {
          assert.equal(snackbar, 'Link copied.');
          assert.equal(await page.evaluate(() => navigator.clipboard.readText()), page.url(), 'the address the layer is in');
        }
        const report = await new AxeBuilder({ page }).include('[data-export-sheet]').analyze();
        assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), []);
        // The warnings are listed in Accessibility: the sheet closes there.
        await page.locator('[data-export-warnings]').click();
        await page.waitForSelector('[data-studio][data-section="a11y"]');
        assert.equal(await page.locator('[data-export-sheet]').evaluate((el) => el.open), false);
        assert.deepEqual(problems, []);
      } finally {
        await close();
      }
    });

    test('Copy link, where the browser refuses the clipboard: Export and Share say the link is the page’s address, which holds the layer', LIMIT, async () => {
      for (const [url, said] of [
        ['/studio/', 'Couldn’t copy the link. It’s this page’s address — copy it from your browser’s address bar.'],
        ['/ja/studio/', 'リンクをコピーできませんでした。このページのアドレスがリンクです。ブラウザーのアドレスバーからコピーしてください。'],
      ]) {
        const { page, problems, close } = await open(browser, { url });
        try {
          await chooseBase(page, 'cupertino');
          await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('layer'));
          await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new DOMException('Refused', 'NotAllowedError')) } }));
          await page.locator('[data-export-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
          await keepSnackbars(page);
          await page.locator('[data-export-copy-link]').click();
          const messages = await page.waitForFunction((said) => window.shown.includes(said) && window.shown, said, { timeout: 5000 }).then(
            (handle) => handle.jsonValue(),
            () => page.evaluate(() => window.shown),
          );
          assert.ok(messages.includes(said), `the snackbar says where the link is: ${JSON.stringify(messages)}`);
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('[data-export-sheet]').open);
          await page.locator('[data-share-open]').click();
          await page.locator('[data-share-copy-link]').click();
          await page.waitForFunction((text) => document.querySelector('[data-share-link-state]')?.textContent === text, said);
          // What the words say is so: the address holds this layer.
          // (The parameter unpacked as the Studio packs it: raw DEFLATE in base64url, packages/studio/src/address.js.)
          const address = await page.evaluate(async () => {
            const code = new URLSearchParams(location.hash.slice(1)).get('layer').replace(/-/g, '+').replace(/_/g, '/');
            const bytes = Uint8Array.from(atob(code + '='.repeat((4 - (code.length % 4)) % 4)), (char) => char.charCodeAt(0));
            return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
          });
          assert.deepEqual(address, await layer(page));
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      }
    });

    test('Export, left to right and right to left: the id field reads «acme.system.json», one run from the field’s start edge', LIMIT, async () => {
      for (const [url, dir] of [['/studio/', 'ltr'], ['/ar/studio/', 'rtl']]) {
        const { page, problems, close } = await open(browser, { url });
        try {
          await page.locator('[data-export-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
          const field = await page.locator('[data-export-naming] [data-id]').evaluate((el, dir) => {
            const inner = el.shadowRoot.querySelector('[part~="text-input"]').shadowRoot;
            const [input, suffix, container] = ['[part~="input"]', '[part~="suffix"]', '[part~="container"]'].map((part) => inner.querySelector(part));
            const [i, s, c] = [input, suffix, container].map((node) => node.getBoundingClientRect());
            return { value: input.value, suffix: suffix.textContent, align: getComputedStyle(input).textAlign, suffixAfterValue: s.left >= i.right - 1, suffixToStart: dir === 'rtl' ? c.right - s.right < 24 : true, dir: getComputedStyle(el).direction };
          }, dir);
          // The value against the suffix, at the field's start (the right), in a right-to-left page; as a text field lays it
          // out in a left-to-right one.
          assert.deepEqual(field, { value: 'acme', suffix: '.system.json', align: dir === 'rtl' ? 'right' : 'start', suffixAfterValue: true, suffixToStart: true, dir }, url);
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      }
    });

    for (const [name, viewport] of [['1440', WIDE], ['390', NARROW]]) {
      test(`${name} wide, Export open: axe finds nothing`, LIMIT, async () => {
        const { page, close } = await open(browser, { viewport });
        try {
          await page.locator('[data-export-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-export-sheet]').open);
          for (const tab of ['file', 'css', 'next']) {
            await page.locator(`[data-export-tabs] > tanrei-tab[data-tab="${tab}"]`).click();
            const report = await new AxeBuilder({ page }).include('[data-export-sheet]').analyze();
            assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), [], tab);
          }
        } finally {
          await close();
        }
      });
      test(`${name} wide, the start point open: axe finds nothing`, LIMIT, async () => {
        const { page, close } = await open(browser, { viewport });
        try {
          await page.locator('[data-start-open]').click();
          await page.waitForFunction(() => document.querySelector('[data-start-menu]')?.open === true);
          // Grown in: a surface still fading in is no color to measure. The entrance is held paused at its start until
          // the next frame (the web's AppearController), so the wait is for every motion that has an end to have
          // ended — in the menu's shadow root and in each item's — not for none to be running.
          await page.waitForFunction(() => {
            const menu = document.querySelector('[data-start-menu]');
            const roots = [menu, ...menu.querySelectorAll('*')].flatMap((el) => (el.shadowRoot ? [el.shadowRoot] : []));
            return roots.flatMap((root) => root.getAnimations()).every((animation) => animation.playState === 'finished' || !Number.isFinite(animation.effect?.getComputedTiming().endTime));
          });
          const report = await new AxeBuilder({ page }).include('[data-start-menu]').analyze();
          assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), []);
        } finally {
          await close();
        }
      });
      test(`${name} wide: axe finds nothing`, LIMIT, async () => {
        const { page, close } = await open(browser, { viewport });
        try {
          const report = await new AxeBuilder({ page }).analyze();
          assert.deepEqual(report.violations.map((violation) => `${violation.id}: ${violation.nodes.length} — ${violation.nodes[0]?.target}`), []);
        } finally {
          await close();
        }
      });
    }

    test('each language has its page, in its language and direction, with the Studio speaking it', LIMIT, async () => {
      for (const [url, lang, dir, undo] of [['/ja/studio/', 'ja', 'ltr', '元に戻す'], ['/ar/studio/', 'ar', 'rtl', 'تراجع']]) {
        const { page, problems, close } = await open(browser, { url });
        try {
          assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]), [lang, dir]);
          assert.equal(await page.locator('[data-undo]').getAttribute('label'), undo);
          assert.equal(await page.locator('[data-bar] .docs-studio-brand').getAttribute('href'), `/${lang}/`);
          assert.deepEqual(problems, []);
        } finally {
          await close();
        }
      }
    });
  });
}
