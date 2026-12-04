// The reader's appearance (src/lib/appearance.ts): one type, one key of storage, one set of attributes on `<html>`, and
// the head's script made of the same functions. The script is run here against a document and a storage of plain
// objects; what it does in each engine is asked by test/browser/appearance.test.mjs.
//
//   pnpm --filter @tanrei/docs test:node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

register('./vite-shim.mjs', import.meta.url);
const appearance = await import('../src/lib/appearance.ts');
const { manifests } = await import('../src/lib/repo.ts');
const { PAGE_SHEETS_EVENT } = await import('@tanrei/studio/page-sheets-event');
const { APPEARANCE_EVENT, APPEARANCE_KEY, CONTRAST_ATTR, CUSTOM_ATTR, CUSTOM_KEY, CUSTOM_LOOK, LATE_ATTR, LOOK_ATTR, LOOK_SHEET_ID, MODE_ATTR, SHARED_ATTR, SHEET_KEY, SHEET_SCRIPT_ID, TANREI_THEME_ATTR, THEME_ATTR, appearanceBootstrap, attributesOf, bootConfig, customOf, keptSheetOf, linkTo, markupOf, normalize, sharedFrom, sheetKey, standaloneBootstrap, withoutShared } = appearance;
/** The key of a build, as lib/sheet-key.mjs gives one. */
const BUILD = '0123456789abcdef';
/** The address of the worker's script, as lib/sheet-worker.mjs gives one. */
const WORKER = '/_astro/sheet-worker-0a1b2c3d.js';

const read = (file) => fs.readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), 'utf8');
const looks = manifests.map((manifest) => manifest.system);
const DEFAULT = JSON.parse(read('../../tanrei.config.json')).namespace;
const GALLERY_LOOK = looks.find((id) => id !== DEFAULT);
/** The address of each gallery example's stylesheet, as the build names them (lib/look-sheets.mjs). */
const SHEETS = Object.fromEntries(looks.filter((id) => id !== DEFAULT).map((id) => [id, `/_astro/look-${id}.0a1b2c3d.css`]));

/**
 * The head's script, run with a storage that holds `stored` (or throws), the reader's theme `custom` and its kept sheet
 * `sheet` (`{ key, css }`, as JSON), an address, and the device's scheme: the attributes it leaves on the root, and what
 * it puts in the head (`head`; the look's sheet, `sheet`) — appended (`appended`) or written for the parser
 * (`written`, the markup as given to `document.write`, and each element the parser makes of it in `head`). An
 * element's `fire(type, event)` sends it an event (a link's `error`, a script's `load`). The events it sends on the
 * document are in `events` (`{ type, detail }`), what it writes in storage in `writes`, what it says in the console in
 * `warnings`, and the timers and workers it starts in `timers` and `workers`.
 */
function boot({ stored = null, custom = null, sheet = null, search = '', dark = false, script = appearanceBootstrap(bootConfig(looks, BUILD, WORKER, SHEETS)) } = {}) {
  const attributes = {};
  const head = [];
  const appended = [];
  const written = [];
  const element = (localName) => {
    const own = {};
    const listeners = {};
    const made = {
      localName,
      setAttribute: (name, value) => (own[name] = String(value)),
      getAttribute: (name) => own[name] ?? null,
      attributes: own,
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
      fire: (type, event = { type }) => (listeners[type] ?? []).forEach((listener) => listener(event)),
      remove: () => head.includes(made) && head.splice(head.indexOf(made), 1),
      replaceWith: (other) => head.splice(head.indexOf(made), 1, other),
      get isConnected() {
        return head.includes(made);
      },
    };
    for (const name of ['id', 'rel', 'href', 'src']) Object.defineProperty(made, name, { get: () => own[name] ?? '', set: (value) => (own[name] = String(value)) });
    return made;
  };
  const events = [];
  class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  }
  const document = {
    dispatchEvent: (event) => events.push({ type: event.type, detail: event.detail }),
    documentElement: { setAttribute: (name, value) => (attributes[name] = String(value)), removeAttribute: (name) => delete attributes[name], getAttribute: (name) => attributes[name] ?? null, hasAttribute: (name) => name in attributes },
    createElement: element,
    getElementById: (id) => head.find((node) => node.id === id) ?? null,
    head: {
      appendChild: (node) => {
        appended.push(node);
        head.push(node);
      },
    },
    // The parser, as far as the head's script asks it: one element, its attributes written in double quotes or empty.
    write: (markup) => {
      written.push(markup);
      const [, name, rest] = markup.match(/^<([a-z]+)((?:\s[^>]*)?)>(?:<\/\1>)?$/);
      const made = element(name);
      for (const [, attribute, value] of rest.matchAll(/\s([a-z-]+)(?:="([^"]*)")?/g)) made.setAttribute(attribute, (value ?? '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      head.push(made);
    },
  };
  const writes = {};
  const values = { [APPEARANCE_KEY]: stored, [CUSTOM_KEY]: custom, [SHEET_KEY]: sheet };
  const localStorage = {
    getItem: (key) => (stored instanceof Error ? (() => { throw stored; })() : values[key] ?? null),
    setItem: (key, value) => (writes[key] = value),
  };
  const matchMedia = (query) => ({ matches: query.includes('dark') && dark });
  const timers = [];
  const setTimeout = (run, ms) => timers.push({ run, ms });
  const workers = [];
  class Worker {
    constructor(url, options) {
      workers.push({ url, options });
    }
  }
  const warnings = [];
  const console = { warn: (text) => warnings.push(text) };
  new Function('document', 'localStorage', 'location', 'matchMedia', 'URLSearchParams', 'setTimeout', 'Worker', 'CustomEvent', 'console', script)(document, localStorage, { search }, matchMedia, URLSearchParams, setTimeout, Worker, CustomEvent, console);
  return { attributes, events, get sheet() { return head.find((node) => node.id === LOOK_SHEET_ID); }, get script() { return head.find((node) => node.id === SHEET_SCRIPT_ID); }, head, appended, written, writes, warnings, timers, workers };
}

/** The page sheet as the worker's script gives it its element: each layer's sheet, or a refusal, in a microtask. */
const pageSheets = (answer) => ({ asked: [], pageSheet(layer) { this.asked.push(layer); return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer); } });

describe('the appearance', () => {
  test('one shape: anything stored or asked for that is not an allowed value is the default’s', () => {
    assert.deepEqual(normalize(null, looks, DEFAULT), { mode: 'system', contrast: 'standard', look: DEFAULT });
    assert.deepEqual(normalize({ mode: 'dark', contrast: 'high', look: GALLERY_LOOK }, looks, DEFAULT), { mode: 'dark', contrast: 'high', look: GALLERY_LOOK });
    assert.deepEqual(normalize({ mode: 'dim', contrast: 'max', look: 'not-a-system' }, looks, DEFAULT), { mode: 'system', contrast: 'standard', look: DEFAULT });
    assert.deepEqual(normalize('"]{}*{display:none}', looks, DEFAULT), { mode: 'system', contrast: 'standard', look: DEFAULT });
  });

  test('the attributes of the root: the scheme drawn twice, the mode chosen, the contrast only when it is not standard, the look', () => {
    const names = bootConfig(looks).names;
    assert.deepEqual(attributesOf({ mode: 'system', contrast: 'standard', look: DEFAULT }, true, names), { [THEME_ATTR]: 'dark', [TANREI_THEME_ATTR]: 'dark', [MODE_ATTR]: 'system', [CONTRAST_ATTR]: null, [LOOK_ATTR]: DEFAULT });
    assert.deepEqual(attributesOf({ mode: 'light', contrast: 'medium', look: GALLERY_LOOK }, true, names), { [THEME_ATTR]: 'light', [TANREI_THEME_ATTR]: 'light', [MODE_ATTR]: 'light', [CONTRAST_ATTR]: 'medium', [LOOK_ATTR]: GALLERY_LOOK });
    assert.equal(LOOK_ATTR, 'data-docs-look');
  });

  test('the address shares an appearance: ?look=&mode=&contrast=, and leaves the rest of the address alone', () => {
    assert.equal(sharedFrom('?q=1'), null);
    assert.deepEqual(sharedFrom(`?look=${GALLERY_LOOK}&mode=dark`), { look: GALLERY_LOOK, mode: 'dark' });
    const link = linkTo('https://example.com/components/button/?tab=specs#anatomy', { mode: 'dark', contrast: 'high', look: GALLERY_LOOK });
    assert.equal(link, `https://example.com/components/button/?tab=specs&look=${GALLERY_LOOK}&mode=dark&contrast=high#anatomy`);
    assert.equal(withoutShared(link), 'https://example.com/components/button/?tab=specs#anatomy');
  });

  test('markup for the parser: each value written as an attribute’s, an empty attribute bare, a script closed', () => {
    assert.equal(markupOf('link', { rel: 'stylesheet', href: '/a.css?x=1&y="2"', 'data-docs-look-sheet': '' }), '<link rel="stylesheet" href="/a.css?x=1&amp;y=&quot;2&quot;" data-docs-look-sheet>');
    assert.equal(markupOf('script', { src: '/w.js' }), '<script src="/w.js"></script>');
  });

  test('the head’s script: the default on a first visit, a blocked storage, an older key or a broken value; the stored one otherwise', () => {
    for (const stored of [null, new Error('blocked'), '{', 'dark']) {
      const { attributes } = boot({ stored });
      assert.equal(attributes[LOOK_ATTR], DEFAULT, String(stored));
      assert.equal(attributes[MODE_ATTR], 'system');
      assert.equal(attributes[THEME_ATTR], 'light', 'the device’s scheme');
      assert.equal(attributes[CONTRAST_ATTR], undefined);
    }
    assert.equal(boot({ dark: true }).attributes[THEME_ATTR], 'dark');
    const { attributes, head } = boot({ stored: JSON.stringify({ mode: 'dark', contrast: 'high', look: GALLERY_LOOK }) });
    assert.deepEqual(attributes, { [THEME_ATTR]: 'dark', [TANREI_THEME_ATTR]: 'dark', [MODE_ATTR]: 'dark', [CONTRAST_ATTR]: 'high', [LOOK_ATTR]: GALLERY_LOOK });
    assert.deepEqual(head.map((node) => node.localName), ['link'], 'the look’s sheet, and nothing else');
    assert.deepEqual(boot().head, [], 'the default system: no sheet of its own');
  });

  test('the head’s script under a gallery example: its sheet’s link written for the parser, which holds the first paint for it in every engine; nothing hidden, no time limit', () => {
    const stored = JSON.stringify({ look: GALLERY_LOOK });
    const run = boot({ stored });
    assert.deepEqual(run.written, [`<link rel="stylesheet" href="${SHEETS[GALLERY_LOOK]}" id="${LOOK_SHEET_ID}" data-docs-look-sheet>`], 'a link the parser puts in the head: render-blocking');
    assert.deepEqual(run.appended, [], 'none appended by the script: a stylesheet a script appends holds no first paint in Firefox or WebKit');
    assert.equal(run.sheet.localName, 'link');
    assert.deepEqual([run.sheet.rel, run.sheet.href, run.sheet.getAttribute('data-docs-look-sheet')], ['stylesheet', SHEETS[GALLERY_LOOK], '']);
    assert.deepEqual(run.timers, [], 'no time limit');
    run.sheet.fire('load');
    assert.deepEqual([run.attributes[LOOK_ATTR], run.attributes[LATE_ATTR]], [GALLERY_LOOK, undefined]);
    assert.deepEqual(run.events, [], 'and nothing is announced');
    // A sheet that cannot be had: the default system, and the change announced: the header says what is drawn.
    const failed = boot({ stored });
    failed.sheet.fire('error');
    assert.deepEqual([failed.attributes[LOOK_ATTR], failed.attributes[LATE_ATTR], failed.sheet], [DEFAULT, GALLERY_LOOK, undefined]);
    assert.deepEqual(failed.events, [{ type: APPEARANCE_EVENT, detail: { appearance: { mode: 'system', contrast: 'standard', look: DEFAULT }, shared: false } }]);
    // A look the build names no sheet for (the dev server's before it serves one) is drawn without one.
    assert.deepEqual(boot({ stored, script: appearanceBootstrap(bootConfig(looks, BUILD)) }).head, []);
  });

  test('the head’s script shows what the address shares over what is stored, and marks it shared', () => {
    const stored = JSON.stringify({ mode: 'light', contrast: 'medium', look: DEFAULT });
    const { attributes, sheet } = boot({ stored, search: `?look=${GALLERY_LOOK}&mode=dark` });
    assert.equal(sheet.href, SHEETS[GALLERY_LOOK], 'drawn in the look it shares');
    assert.deepEqual(attributes, { [THEME_ATTR]: 'dark', [TANREI_THEME_ATTR]: 'dark', [MODE_ATTR]: 'dark', [CONTRAST_ATTR]: 'medium', [LOOK_ATTR]: GALLERY_LOOK, [SHARED_ATTR]: '' });
    assert.equal(boot({ search: '?look=not-a-system' }).attributes[LOOK_ATTR], DEFAULT, 'an unknown look is the default');
    assert.equal(boot({ stored }).attributes[SHARED_ATTR], undefined);
  });

  test('the reader’s own theme is a look only while this browser keeps one; what is kept of it is read whole or not at all', () => {
    assert.equal(normalize({ look: CUSTOM_LOOK }, looks, DEFAULT).look, DEFAULT, 'no theme kept: the default look');
    assert.equal(normalize({ look: CUSTOM_LOOK }, looks, DEFAULT, true).look, CUSTOM_LOOK);
    assert.ok(!looks.includes(CUSTOM_LOOK), 'no shipped system has the look’s name');
    const layer = { id: 'acme', extends: GALLERY_LOOK };
    assert.deepEqual(customOf({ hash: 'k3x9', layer }), { hash: 'k3x9', layer });
    for (const broken of [null, 'x', { hash: 'k3x9' }, { layer: {} }, { hash: '"]{}', layer: {} }, { hash: 'K', layer: {} }]) assert.equal(customOf(broken), null, JSON.stringify(broken));
    assert.equal(sheetKey(BUILD, 'k3x9'), `${BUILD}:k3x9`);
    // Its sheet, kept with its key: read only under that key.
    assert.equal(keptSheetOf({ key: sheetKey(BUILD, 'k3x9'), css: 'x' }, sheetKey(BUILD, 'k3x9')), 'x');
    for (const other of [null, 'x', { key: sheetKey('fedcba9876543210', 'k3x9'), css: 'x' }, { key: sheetKey(BUILD, 'k3x9') }, { key: sheetKey(BUILD, 'k3x9'), css: 1 }]) assert.equal(keptSheetOf(other, sheetKey(BUILD, 'k3x9')), null, JSON.stringify(other));
  });

  test('the head’s script under the reader’s theme with its sheet kept: put in place at once, before anything is drawn', () => {
    const custom = JSON.stringify({ hash: 'k3x9', layer: { id: 'acme', extends: GALLERY_LOOK } });
    const stored = JSON.stringify({ mode: 'dark', contrast: 'standard', look: CUSTOM_LOOK });
    const css = '@layer tanrei.tokens { :root { --tanrei-sys-color-primary: #0b6e4f; } }';
    const found = boot({ stored, custom, sheet: JSON.stringify({ key: sheetKey(BUILD, 'k3x9'), css }) });
    assert.deepEqual([found.attributes[LOOK_ATTR], found.attributes[CUSTOM_ATTR], found.attributes[LATE_ATTR]], [CUSTOM_LOOK, '', undefined]);
    assert.equal(found.sheet?.localName, 'style');
    assert.equal(found.sheet?.textContent, css);
    assert.equal(found.sheet.getAttribute('data-key'), sheetKey(BUILD, 'k3x9'));
    assert.deepEqual([found.written, found.workers, found.timers, found.events], [[], [], [], []], 'nothing computed, nothing waited for, nothing announced');
    assert.equal(found.head.filter((node) => node.localName === 'link').length, 0, 'no gallery example’s sheet, whatever the theme extends');
  });

  test('the head’s script under the reader’s theme with no sheet kept for this build and theme: the worker’s script written for the parser, and the sheet computed in the microtasks after it, kept', async () => {
    const layer = { id: 'acme', extends: GALLERY_LOOK };
    const custom = JSON.stringify({ hash: 'k3x9', layer });
    const stored = JSON.stringify({ look: CUSTOM_LOOK });
    const key = sheetKey(BUILD, 'k3x9');
    const css = '@layer tanrei.tokens { :root { --tanrei-sys-color-primary: #0b6e4f; } }';
    for (const sheet of [null, JSON.stringify({ key: sheetKey(BUILD, 'other1'), css: 'x' }), JSON.stringify({ key: sheetKey('fedcba9876543210', 'k3x9'), css: 'x' }), '{']) {
      const run = boot({ stored, custom, sheet });
      assert.deepEqual(run.written, [`<script src="${WORKER}" id="${SHEET_SCRIPT_ID}"></script>`], `a classic script of the head, which the parser runs before it reads the body (kept: ${sheet})`);
      assert.deepEqual([run.sheet, run.workers, run.timers, run.appended], [undefined, [], [], []], 'no sheet yet, no worker, no time limit');
      // The script runs, and gives its element the page sheet: the sheet is in once the microtasks after it have run.
      const sheets = pageSheets(css);
      run.script.fire(PAGE_SHEETS_EVENT, { type: PAGE_SHEETS_EVENT, detail: sheets });
      run.script.fire('load');
      assert.deepEqual(sheets.asked, [layer], 'the layer kept is asked for');
      await null;
      assert.equal(run.sheet?.localName, 'style');
      assert.equal(run.sheet?.textContent, css);
      assert.equal(run.sheet.getAttribute('data-key'), key);
      assert.deepEqual(JSON.parse(run.writes[SHEET_KEY]), { key, css }, 'and kept for the next page');
      assert.deepEqual([run.attributes[LOOK_ATTR], run.attributes[LATE_ATTR], run.events, run.warnings], [CUSTOM_LOOK, undefined, [], []]);
    }
  });

  test('the head’s script under the reader’s theme whose sheet cannot be had before the page is drawn: the default system, announced, and the sheet left to the modules', async () => {
    const custom = JSON.stringify({ hash: 'k3x9', layer: { id: 'acme', extends: DEFAULT } });
    const stored = JSON.stringify({ mode: 'dark', look: CUSTOM_LOOK });
    const drawnDefault = { type: APPEARANCE_EVENT, detail: { appearance: { mode: 'dark', contrast: 'standard', look: DEFAULT }, shared: false } };
    const lateOf = (run) => [run.attributes[LOOK_ATTR], run.attributes[LATE_ATTR], run.sheet, run.events];
    // The theme cannot be computed (the engine refuses the layer).
    const refused = boot({ stored, custom });
    refused.script.fire(PAGE_SHEETS_EVENT, { type: PAGE_SHEETS_EVENT, detail: pageSheets(new Error('no palette')) });
    await null;
    await null;
    assert.deepEqual(lateOf(refused), [DEFAULT, CUSTOM_LOOK, undefined, [drawnDefault]]);
    assert.match(refused.warnings.join('\n'), /no palette/, 'and the console says why');
    assert.equal(refused.writes[SHEET_KEY], undefined);
    // The worker's script does not load, or loads and gives no page sheet.
    const missing = boot({ stored, custom });
    missing.script.fire('error');
    assert.deepEqual(lateOf(missing), [DEFAULT, CUSTOM_LOOK, undefined, [drawnDefault]]);
    const silent = boot({ stored, custom });
    silent.script.fire('load');
    assert.deepEqual(lateOf(silent), [DEFAULT, CUSTOM_LOOK, undefined, [drawnDefault]]);
    // The build names no worker's script (`astro dev`): at once.
    const dev = boot({ stored, custom, script: appearanceBootstrap(bootConfig(looks, BUILD, null, SHEETS)) });
    assert.deepEqual(dev.written, []);
    assert.deepEqual(lateOf(dev), [DEFAULT, CUSTOM_LOOK, undefined, [drawnDefault]]);
  });

  test('the head’s script with a theme kept and another look: nothing computed for the theme, the mark that one is kept; with none kept, the look `custom` is the default', () => {
    const custom = JSON.stringify({ hash: 'k3x9', layer: { id: 'acme', extends: DEFAULT } });
    const other = boot({ stored: JSON.stringify({ look: GALLERY_LOOK }), custom });
    assert.equal(other.attributes[LOOK_ATTR], GALLERY_LOOK);
    assert.equal(other.attributes[CUSTOM_ATTR], '');
    assert.equal(other.sheet.href, SHEETS[GALLERY_LOOK], 'the look’s own sheet');
    assert.equal(other.script, undefined, 'no worker’s script');
    const gone = boot({ stored: JSON.stringify({ look: CUSTOM_LOOK }) });
    assert.equal(gone.attributes[LOOK_ATTR], DEFAULT);
    assert.equal(gone.attributes[CUSTOM_ATTR], undefined);
    assert.deepEqual(gone.written, []);
    // A shared link cannot name the reader's theme for someone who keeps none.
    assert.equal(boot({ search: `?look=${CUSTOM_LOOK}` }).attributes[LOOK_ATTR], DEFAULT);
  });

  test('the worker’s file, run by a page as a classic script, gives its element the page sheet under the event the head’s script listens for', () => {
    assert.equal(bootConfig(looks).custom.event, PAGE_SHEETS_EVENT);
    assert.match(read('../../packages/studio/src/sheet-worker.ts'), /dispatchEvent\(new CustomEvent\(PAGE_SHEETS_EVENT, \{ detail: pageSheets \}\)\)/);
    assert.match(read('astro.config.mjs'), /worker: \{ format: 'iife'/, 'bundled as a classic script');
  });

  test('a document outside the frame reads the same key: the scheme the reader forced, and the contrast', () => {
    assert.deepEqual(boot({ script: standaloneBootstrap, stored: JSON.stringify({ mode: 'dark', contrast: 'high', look: GALLERY_LOOK }) }).attributes, { [TANREI_THEME_ATTR]: 'dark', [CONTRAST_ATTR]: 'high' });
    assert.deepEqual(boot({ script: standaloneBootstrap, stored: JSON.stringify({ mode: 'system' }) }).attributes, {}, 'the device’s mode: the tokens follow the device');
    assert.deepEqual(boot({ script: standaloneBootstrap, stored: new Error('blocked') }).attributes, {});
  });

  test('is the head’s one script of the appearance, in place of the framework’s, and the only reader of its key', () => {
    assert.match(read('astro.config.mjs'), /ThemeProvider: '\.\/src\/components\/frame\/ThemeProvider\.astro'/);
    assert.doesNotMatch(read('astro.config.mjs'), /localStorage/);
    assert.match(read('src/components/StudioPage.astro'), /<script is:inline set:html=\{standaloneBootstrap\} \/>/);
    // No other key of an appearance is read anywhere in the site.
    const sources = fs.readdirSync(fileURLToPath(new URL('../src/', import.meta.url)), { recursive: true }).filter((file) => /\.(astro|ts|mjs)$/.test(file));
    for (const file of sources) assert.doesNotMatch(read(`src/${file}`), /starlight-theme|tanrei-docs-contrast|tanrei-docs-tabs-system/, file);
  });
});
