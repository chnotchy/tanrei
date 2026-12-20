// The reader's own theme ("My theme", src/lib/custom-theme.ts): a layer Theme Studio gives the documentation from its
// Share menu — off until the reader turns it on, kept in this browser only — and the documentation drawn in it, the
// whole page and every example, from the first paint of every page after; the header naming it and listing it, and
// going back to the default system in one choice; the switch turned off taking it away; each press answered within
// 150 ms, the stylesheet computed in a worker; nothing refused by the site's policy, and nothing axe finds.
//
//   pnpm --filter @tanrei/docs build && DOCS_ENGINES=chromium,firefox,webkit node --test test/browser/custom-theme.test.mjs
//
// It reads `dist/` and serves it on a free port, as the host does (host.mjs: the site's headers, its policy with them).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { serveDist } from './host.mjs';
import { sheetKept, until } from './kept-sheet.mjs';
import { bounded, engines, launch, settlePage } from './launch.mjs';
import { siteBuilt } from './site-built.mjs';

register('../vite-shim.mjs', import.meta.url);
const { strings } = await import('../../src/lib/i18n.ts');
const { APPEARANCE_KEY, CUSTOM_ATTR, CUSTOM_KEY, CUSTOM_LOOK, LOOK_SHEET_ID, LATE_ATTR, SHEET_KEY, SHEET_SCRIPT_ID } = await import('../../src/lib/appearance.ts');

const docs = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(docs, 'dist');
siteBuilt('studio/index.html');
const DEFAULT = JSON.parse(fs.readFileSync(path.join(docs, '../../tanrei.config.json'), 'utf8')).namespace;

// Each test's limit: the backstop for what has no limit of its own (launch.mjs). A theme computed in a worker for the
// first time takes a few seconds in CI's engines.
const LIMIT = { timeout: 180_000 };
/** The most a press may take before the page draws what it answers (an interaction's next paint), in milliseconds. */
const INTERACTION = 150;

const ENGINES = engines('chromium,firefox,webkit');
// The engines whose first page under a theme not kept yet is drawn in the theme from its first frame, asserted: every
// one. The head's script gives the parser the worker's script, which computes the sheet before the body is read, so
// the first frame waits for the sheet however long it takes — no time limit, no race with the page's own work. (A page
// hidden until a worker answered, for at most three seconds, was drawn in the default system in Firefox and WebKit on
// a slow machine: their main thread took the worker's answer only after the parse of the button's 1 MB page.)
const IN_TIME = new Set(['chromium', 'firefox', 'webkit']);
const WIDE = { width: 1440, height: 900 };
const PAGE = '/components/button/';
const en = strings('en');
/** A layer as Theme Studio's switch would give it: a brand color of its own, the `primary` palette the Studio's brand color row writes (the engine draws the primary roles from it). */
const LAYER = {
  id: 'acme',
  extends: DEFAULT,
  palettes: { primary: { source: { seed: '#0b6e4f' } } },
};

let host;
let origin;
before(async () => {
  host = await serveDist(dist);
  origin = host.origin;
});
after(async () => host?.close());

/** What `<html>` says of the look, and what this browser keeps. */
const state = (page) =>
  page.evaluate(
    ({ appearance, custom, style, available, late }) => ({
      look: document.documentElement.dataset.docsLook,
      kept: document.documentElement.hasAttribute(available),
      late: document.documentElement.getAttribute(late),
      sheet: Boolean(document.getElementById(style)),
      stored: JSON.parse(localStorage.getItem(appearance) ?? 'null'),
      theme: JSON.parse(localStorage.getItem(custom) ?? 'null'),
    }),
    { appearance: APPEARANCE_KEY, custom: CUSTOM_KEY, style: LOOK_SHEET_ID, available: CUSTOM_ATTR, late: LATE_ATTR },
  );

/**
 * Run in the page as an init script: the first frame that draws the page — its body there — and whether the theme's
 * sheet was in then (`window.firstFrame`); and when the sheet was put in, from navigation (`window.sheetIn`, ms).
 */
function watchFirstFrame(style) {
  window.firstFrame = null;
  window.sheetIn = null;
  const look = () => {
    if (!document.body) return requestAnimationFrame(look);
    window.firstFrame = { at: Math.round(performance.now()), sheet: Boolean(document.getElementById(style)), look: document.documentElement.dataset.docsLook };
  };
  requestAnimationFrame(look);
  // (The document has no root element yet when this runs: the document is watched, its head with it.)
  new MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) if (node.id === style) window.sheetIn ??= Math.round(performance.now());
  }).observe(document, { subtree: true, childList: true });
}

/**
 * The brand role as drawn: the color a probe takes from it on the root (`root`) and in the first example's stage
 * (`example`, with whether the stage has a system scope of its own); and whether the theme's sheet declares it.
 */
const primary = (page) =>
  page.evaluate((style) => {
    const name = '--tanrei-sys-color-primary';
    const drawnIn = (parent) => {
      const probe = parent.appendChild(document.createElement('span'));
      probe.style.color = `var(${name})`;
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    const stage = document.querySelector('[data-example] [data-example-stage]');
    return {
      root: drawnIn(document.body),
      example: stage ? drawnIn(stage) : null,
      scoped: stage?.getAttribute('data-tanrei-system') ?? null,
      declared: Boolean(document.getElementById(style)?.textContent?.includes(`${name}:`)),
    };
  }, LOOK_SHEET_ID);

/** Waits for the theme's sheet to be in. */
const drawn = (page) =>
  bounded(
    `${page.url()}: the theme's stylesheet in`,
    page.waitForFunction((style) => document.getElementById(style), LOOK_SHEET_ID, { timeout: 60_000 }),
    () => state(page).then((now) => JSON.stringify({ ...now, theme: Boolean(now.theme) })),
  );

/** Waits for the first frame of a page watched by `watchFirstFrame`, and answers it. */
const firstFrameOf = async (page) => {
  await bounded(`${page.url()}: the first frame`, page.waitForFunction(() => window.firstFrame !== null, undefined, { timeout: 60_000 }));
  return page.evaluate(() => window.firstFrame);
};

/**
 * How long a press takes to be drawn: from its pointerdown to the frame after the `change` it fires, in the page's clock;
 * and the look on the root in that frame.
 */
async function pressed(page, locator, event = 'change') {
  await page.evaluate((type) => {
    window.pressTimes = null;
    let start = 0;
    let heard = 0;
    addEventListener('pointerdown', () => (start = performance.now()), { capture: true, once: true });
    document.addEventListener(type, () => ((heard = performance.now()), requestAnimationFrame(() => (window.pressTimes = { total: performance.now() - start, heard: heard - start, look: document.documentElement.dataset.docsLook }))), { capture: true, once: true });
  }, event);
  await locator.click();
  await page.waitForFunction(() => window.pressTimes !== null);
  return page.evaluate(() => window.pressTimes);
}

for (const engine of ENGINES) {
  describe(`the reader's own theme in ${engine}`, () => {
    let browser;
    before(async () => {
      browser = await launch(engine);
    });
    after(async () => {
      await browser?.close();
    });
    /** A context whose pages are watched: what the console says, what the policy refuses, and every request. */
    const context = async () => {
      const made = await browser.newContext({ viewport: WIDE, reducedMotion: 'reduce', colorScheme: 'light', locale: 'en-US' });
      made.setDefaultTimeout(30_000);
      const problems = [];
      const requests = [];
      made.on('page', (page) => {
        page.on('console', (message) => message.type() === 'error' && problems.push(`${page.url()}: ${message.text()}`));
        page.on('pageerror', (error) => problems.push(`${page.url()}: ${error.message}`));
      });
      made.on('request', (request) => requests.push(request.url()));
      await made.addInitScript(() => document.addEventListener('securitypolicyviolation', (event) => console.error(`CSP ${event.violatedDirective} ${event.blockedURI}`)));
      return { context: made, problems, requests };
    };

    test('the Studio’s Share menu: off by default; on, the documentation keeps the layer and shows it, every page from its first paint, the examples with it; off, it is gone', LIMIT, async (t) => {
      const { context: tabs, problems, requests } = await context();
      const studio = await tabs.newPage();
      await studio.goto(`${origin}/studio/`);
      await studio.waitForSelector('[data-studio][data-pane] [data-share-open]');
      await settlePage(studio, { tags: ['tanrei-popover'], fonts: false, frames: 0 });
      // The layer the Studio keeps: given as a person would load it, through the browser's own storage.
      await studio.evaluate((layer) => localStorage.setItem('tanrei-theme-studio', JSON.stringify({ layer })), LAYER);
      // Its faces in first: a reload cancels a face still downloading, and Firefox logs the cancelled download as an error.
      await settlePage(studio, { frames: 0 });
      await studio.reload();
      await studio.waitForSelector('[data-studio][data-pane] [data-share-open]');
      // The Studio drawn: every element defined, its faces in, and two frames since (its first computation is done).
      // Each wait bounded (launch.mjs).
      await settlePage(studio, { among: '*' });
      // A tab of the documentation, open beside the Studio.
      const reader = await tabs.newPage();
      await reader.goto(`${origin}${PAGE}`);
      await reader.waitForFunction(() => customElements.get('tanrei-app-bar'));
      assert.deepEqual(await state(reader), { look: DEFAULT, kept: false, late: null, sheet: false, stored: null, theme: null }, 'nothing kept before the switch');
      const own = await primary(reader);

      await studio.locator('[data-share-open]').click();
      const toggle = studio.locator('[data-share-docs]');
      await toggle.waitFor();
      assert.equal(await toggle.evaluate((element) => element.checked), false, 'off by default');
      // Grown in: a menu still fading in is no color to measure (WebKit, its fade 0.6 of the way in when the switch
      // was found: axe read the Copy link button's label at 2.8 to 1). The entrance is held paused at its start until
      // the next frame, so the wait is for every motion that has an end to have ended, in the menu's shadow root and in
      // each of its elements'.
      await studio.waitForFunction(() => {
        const menu = document.querySelector('[data-share]');
        if (menu?.open !== true) return false;
        const roots = [menu, ...menu.querySelectorAll('*')].flatMap((element) => (element.shadowRoot ? [element.shadowRoot] : []));
        return roots.flatMap((root) => root.getAnimations()).every((animation) => animation.playState === 'finished' || !Number.isFinite(animation.effect?.getComputedTiming().endTime));
      });
      const axe = await new AxeBuilder({ page: studio }).include('[data-share]').analyze();
      assert.deepEqual(axe.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`), [], 'axe: the Share menu');

      const took = await pressed(studio, toggle);
      t.diagnostic(`${engine} the switch: drawn ${took.total.toFixed(0)} ms after its press, heard after ${took.heard.toFixed(0)} ms`);
      assert.ok(took.total < INTERACTION, `the switch is drawn on within ${INTERACTION} ms of its press (${took.total.toFixed(0)} ms; heard after ${took.heard.toFixed(0)} ms)`);
      const kept = await state(studio);
      assert.equal(kept.stored.look, CUSTOM_LOOK, 'the look is the reader’s theme');
      assert.deepEqual(kept.theme.layer, LAYER, 'the layer the Studio keeps, in this browser');

      // The open tab follows: the whole page in the theme, the examples with it.
      await reader.waitForFunction((look) => document.documentElement.dataset.docsLook === look, CUSTOM_LOOK);
      await drawn(reader);
      const colors = await primary(reader);
      assert.ok(colors.declared, 'the theme’s sheet declares the brand role');
      assert.notEqual(colors.root, own.root, 'the root draws the theme’s brand color, not the default system’s');
      assert.deepEqual({ example: colors.example, scoped: colors.scoped }, { example: colors.root, scoped: null }, 'an example is drawn in the theme, on the root’s tokens');
      assert.equal(await reader.locator('#docs-appearance .docs-look-name').textContent(), en.frame.myTheme, 'the header names it');
      assert.equal(await reader.locator('#docs-appearance').getAttribute('label'), en.frame.appearanceOf.replace('{look}', en.frame.myTheme));

      // The next page: the sheet from storage, in before anything is drawn, and nothing computed. (The open tab's sheet
      // is kept once the worker has answered: the next page is opened once it is kept.)
      await until(reader, 'the theme’s sheet kept', sheetKept, { key: SHEET_KEY, hash: kept.theme.hash });
      const next = await tabs.newPage();
      await next.addInitScript(watchFirstFrame, LOOK_SHEET_ID);
      const before = requests.length;
      await next.goto(`${origin}/foundations/accessibility/`);
      const first = await firstFrameOf(next);
      assert.deepEqual({ sheet: first.sheet, look: first.look }, { sheet: true, look: CUSTOM_LOOK }, `the first frame drawn is drawn in the theme (${JSON.stringify(first)})`);
      assert.equal((await primary(next)).root, colors.root, 'the theme survives the navigation');
      assert.deepEqual(requests.slice(before).filter((url) => /sheet-worker/.test(url)), [], 'the kept sheet is read, not computed again');

      // Off: the documentation keeps nothing, and the open tabs are drawn in the default system again.
      await toggle.click();
      await reader.waitForFunction((look) => document.documentElement.dataset.docsLook === look, DEFAULT);
      const off = await state(reader);
      assert.deepEqual({ ...off, stored: off.stored?.look ?? null }, { look: DEFAULT, kept: false, late: null, sheet: false, stored: null, theme: null });
      assert.equal(await reader.locator('#docs-appearance .docs-look-name').textContent(), DEFAULT);
      assert.equal((await primary(reader)).root, own.root, 'the default system’s brand color again');
      await tabs.close();
      assert.deepEqual(problems, [], 'no console errors, page errors or refusals of the policy');
    });

    test('the header: “My theme” listed while it is kept, chosen in one press, and the default system one choice away; axe finds nothing in the panel', LIMIT, async (t) => {
      const { context: tabs, problems } = await context();
      const page = await tabs.newPage();
      await page.goto(`${origin}${PAGE}`);
      await page.waitForFunction(() => customElements.get('tanrei-app-bar'));
      // Not kept: the panel does not offer it.
      await page.locator('#docs-appearance').click();
      const panel = page.locator('tanrei-popover[anchor="docs-appearance"]');
      await page.waitForFunction(() => document.querySelector('tanrei-popover[anchor="docs-appearance"]')?.open === true);
      assert.equal(await panel.getByRole('option', { name: en.frame.myTheme }).count(), 0, 'no theme kept: no choice of it');
      await page.keyboard.press('Escape');

      // Kept (as the Studio's switch keeps it, the look left as it was): offered, and chosen in one press.
      await page.evaluate(({ key, layer }) => localStorage.setItem(key, JSON.stringify({ hash: 'k3x9', layer })), { key: CUSTOM_KEY, layer: LAYER });
      await page.reload();
      await page.waitForFunction(() => customElements.get('tanrei-app-bar'));
      assert.deepEqual(await state(page).then(({ look, kept, late }) => ({ look, kept, late })), { look: DEFAULT, kept: true, late: null });
      await settlePage(page, { frames: 0 });
      const underDefault = [...new Set((await new AxeBuilder({ page }).include('main').analyze()).violations.map((violation) => violation.id))];
      await page.locator('#docs-appearance').click();
      await page.waitForFunction(() => document.querySelector('tanrei-popover[anchor="docs-appearance"]')?.open === true);
      const mine = panel.getByRole('option', { name: en.frame.myTheme });
      await mine.waitFor();
      const axe = await new AxeBuilder({ page }).include('tanrei-popover[anchor="docs-appearance"]').analyze();
      assert.deepEqual(axe.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`), [], 'axe: the panel with the reader’s theme');
      const took = await pressed(page, mine, 'docs-appearance');
      t.diagnostic(`${engine} the choice: drawn ${took.total.toFixed(0)} ms after its press, heard after ${took.heard.toFixed(0)} ms`);
      assert.ok(took.total < INTERACTION, `the choice is drawn within ${INTERACTION} ms of its press (${took.total.toFixed(0)} ms; heard after ${took.heard.toFixed(0)} ms)`);
      await drawn(page);
      assert.equal((await state(page)).stored.look, CUSTOM_LOOK);
      // The page under the theme: axe finds nothing in it that it does not find under the default system (what it
      // finds there is the page's, whatever the look, and is not this test's to judge).
      const ids = (report) => [...new Set(report.violations.map((violation) => violation.id))].sort();
      const themed = await new AxeBuilder({ page }).include('main').analyze();
      assert.deepEqual(ids(themed).filter((id) => !underDefault.includes(id)), [], `axe: the page in the theme (${themed.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`).join('; ')})`);

      // One choice back.
      await panel.getByRole('option', { name: DEFAULT, exact: true }).click();
      await page.waitForFunction((look) => document.documentElement.dataset.docsLook === look, DEFAULT);
      const back = await state(page);
      assert.equal(back.sheet, false, 'the theme’s sheet is taken away');
      assert.equal(back.kept, true, 'and still kept, to be chosen again');
      await tabs.close();
      assert.deepEqual(problems, [], 'no console errors, page errors or refusals of the policy');
    });

    test('the header: “My theme” chosen again on the same page, its sheet kept, after the default system and after a gallery example: drawn in the theme within 150 ms of the press', LIMIT, async (t) => {
      const { context: tabs, problems, requests } = await context();
      const page = await tabs.newPage();
      await page.goto(`${origin}${PAGE}`);
      await page.evaluate(({ key, layer }) => localStorage.setItem(key, JSON.stringify({ hash: 'again1', layer })), { key: CUSTOM_KEY, layer: LAYER });
      await page.reload();
      await page.waitForFunction(() => customElements.get('tanrei-app-bar'));
      await settlePage(page, { frames: 0 });
      const own = await primary(page);
      const panel = page.locator('tanrei-popover[anchor="docs-appearance"]');
      const open = async () => {
        if (await panel.evaluate((popover) => popover.open === true)) return;
        await page.locator('#docs-appearance').click();
        await page.waitForFunction(() => document.querySelector('tanrei-popover[anchor="docs-appearance"]')?.open === true);
      };
      const mine = panel.getByRole('option', { name: en.frame.myTheme });
      const looks = (await panel.getAttribute('data-docs-looks')).split(' ');
      const gallery = looks.find((look) => look !== DEFAULT);
      assert.ok(gallery, 'a gallery example to choose');

      // The first choice: the sheet computed in the worker, put in and kept; the custom theme's module loaded with it.
      await open();
      await mine.click();
      await drawn(page);
      await until(page, 'the theme’s sheet kept', sheetKept, { key: SHEET_KEY, hash: 'again1' });
      const theme = (await primary(page)).root;
      assert.notEqual(theme, own.root, 'the theme’s brand color, not the default system’s');

      for (const [other, sheet] of [[DEFAULT, null], [gallery, 'link']]) {
        await open();
        await panel.getByRole('option', { name: other, exact: true }).click();
        await page.waitForFunction(({ look, id, sheet }) => document.documentElement.dataset.docsLook === look && (document.getElementById(id)?.localName ?? null) === sheet, { look: other, id: LOOK_SHEET_ID, sheet });
        await settlePage(page, { frames: 2 });
        assert.notEqual((await primary(page)).root, theme, `${other}: the theme is no longer drawn`);

        // Chosen again, the sheet kept: the press answered within the same time as the first choice, and the page drawn
        // in the theme after it, from the kept sheet (nothing computed again).
        await open();
        const asked = requests.length;
        const took = await pressed(page, mine, 'docs-appearance');
        t.diagnostic(`${engine}: “My theme” chosen again after ${other}, ${took.total.toFixed(0)} ms from press to the next frame (heard after ${took.heard.toFixed(0)} ms)`);
        assert.equal(took.look, CUSTOM_LOOK, `after ${other}: the frame that answers the press says the look is the reader’s theme`);
        assert.ok(took.total < INTERACTION, `after ${other}: the choice is drawn within ${INTERACTION} ms of its press (${took.total.toFixed(0)} ms; heard after ${took.heard.toFixed(0)} ms)`);
        await drawn(page);
        await page.waitForFunction((id) => document.getElementById(id)?.localName === 'style', LOOK_SHEET_ID);
        assert.equal((await primary(page)).root, theme, `after ${other}: the page is drawn in the theme`);
        assert.deepEqual(requests.slice(asked).filter((url) => /sheet-worker/.test(url)), [], `after ${other}: the kept sheet is read, not computed again`);
      }
      await tabs.close();
      assert.deepEqual(problems, [], 'no console errors, page errors or refusals of the policy');
    });

    test('a page opened under a theme whose sheet is not kept yet: computed by the worker’s script before the body is read, and drawn in the theme from its first frame', LIMIT, async (t) => {
      const { context: tabs, problems, requests } = await context();
      await tabs.addInitScript(({ key, appearance, layer, look }) => {
        if (location.protocol !== 'http:' || localStorage.getItem(key)) return;
        localStorage.setItem(key, JSON.stringify({ hash: 'fresh1', layer }));
        localStorage.setItem(appearance, JSON.stringify({ look }));
      }, { key: CUSTOM_KEY, appearance: APPEARANCE_KEY, layer: LAYER, look: CUSTOM_LOOK });
      const page = await tabs.newPage();
      // The first frame that draws the page, and whether the sheet was in then; and where the time went, from
      // navigation (`performance.now()`, ms): the sheet put in (`sheetIn`), whether the body had been read then, the
      // document's milestones, the fetch of the worker's script (`resources`: start–end), and the main thread's long
      // tasks before the first frame (Chromium only).
      await page.addInitScript(watchFirstFrame, LOOK_SHEET_ID);
      await page.addInitScript((style) => {
        window.longTasks = [];
        window.bodyAtSheet = null;
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) window.longTasks.push([Math.round(entry.startTime), Math.round(entry.duration)]);
          }).observe({ type: 'longtask', buffered: true });
        } catch {
          // Only Chromium reports long tasks.
        }
        new MutationObserver((records) => {
          for (const record of records) for (const node of record.addedNodes) if (node.id === style && window.bodyAtSheet === null) window.bodyAtSheet = Boolean(document.body);
        }).observe(document, { subtree: true, childList: true });
      }, LOOK_SHEET_ID);
      await page.goto(`${origin}${PAGE}`);
      const first = await firstFrameOf(page);
      const timings = await page.evaluate((frame) => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance
          .getEntriesByType('resource')
          .filter((entry) => /sheet-worker/.test(entry.name))
          .map((entry) => `${entry.name.replace(/^.*\//, '')} ${Math.round(entry.startTime)}–${Math.round(entry.responseEnd)}`);
        const before = window.longTasks.filter(([start]) => start < frame);
        return {
          sheetIn: window.sheetIn,
          bodyAtSheet: window.bodyAtSheet,
          response: Math.round(nav.responseEnd),
          interactive: Math.round(nav.domInteractive),
          parsed: Math.round(nav.domContentLoadedEventStart),
          loaded: Math.round(nav.loadEventStart),
          resources,
          longTasksBeforeFirstFrame: { count: before.length, ms: before.reduce((sum, [, ms]) => sum + ms, 0), longest: before.sort((a, b) => b[1] - a[1]).slice(0, 3) },
        };
      }, first.at);
      const measured = JSON.stringify({ firstFrame: first, ...timings });
      t.diagnostic(`${engine} first load, ms from navigation: ${measured}`);
      if (IN_TIME.has(engine)) {
        assert.deepEqual({ sheet: first.sheet, look: first.look }, { sheet: true, look: CUSTOM_LOOK }, `the first frame drawn is drawn in the theme (${measured})`);
        assert.equal(timings.bodyAtSheet, false, `the sheet is in before the parser reads the body (${measured})`);
      }
      assert.equal(await page.evaluate((late) => document.documentElement.getAttribute(late), LATE_ATTR), null, 'no look given up on');
      await drawn(page);
      assert.ok(requests.some((url) => /sheet-worker/.test(url)), 'computed by the worker’s script');
      assert.equal(await page.evaluate((id) => document.getElementById(id)?.localName ?? null, SHEET_SCRIPT_ID), 'script', 'a script of the head');
      const colors = await primary(page);
      assert.ok(colors.declared, 'the theme’s sheet declares the brand role');
      assert.deepEqual({ example: colors.example, scoped: colors.scoped }, { example: colors.root, scoped: null });
      // Kept: the next page reads it, and computes nothing.
      assert.ok(await page.evaluate(sheetKept, { key: SHEET_KEY, hash: 'fresh1' }), 'the sheet kept for the next page');
      const before = requests.length;
      await page.reload();
      const again = await firstFrameOf(page);
      assert.deepEqual({ sheet: again.sheet, look: again.look }, { sheet: true, look: CUSTOM_LOOK }, `the next page’s first frame is drawn in the theme (${JSON.stringify(again)})`);
      assert.deepEqual(requests.slice(before).filter((url) => /sheet-worker/.test(url)), [], 'the kept sheet is read, not computed again');
      await tabs.close();
      assert.deepEqual(problems, [], 'no console errors, page errors or refusals of the policy');
    });
  });
}
