// DocumentPointerMoves (src/primitives/document-pointer-moves.ts), in every engine. What hears only how a press ends —
// a menu's press that closed a covering submenu (MNU-47), a select's mouse press (SEL-23), a press on a number input's
// stepper (NMI-27), on a resizable frame's handle (RSF-10), on a carousel (CRL-33) — gives no `moved`: it hears the
// window's `pointerup` and `pointercancel` through the page's one pair, kept from the first connection to the last
// disconnection, and is no reason for the document's `pointermove` listener. Playwright's WebKit on Linux, as CI runs
// it, restyles the whole document at the next read of a style after a `pointermove` listener is added to the document
// or taken off it, and pays for a `pointerup` or `pointercancel` listener on the window too (test/window-listeners.ts
// has the numbers).
//
// First on a page of its own, with the primitive as it is built; then with the components, on the package's bundle.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { loadSpec, mountFixtures } from '../../test/harness.js';
import { countListeners, listenersCounted } from '../../test/window-listeners.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** The modules as they are built, served beside the page by name. */
const MODULES = path.join(pkg, 'dist/primitives');
const PAGE = 'http://document-pointer-moves.test/';

/**
 * `<x-ends>`: the least a reactive controller host is, with one `DocumentPointerMoves` (`heard`) that gives no `moved`
 * and notes each end it is handed in `window.heard`; `<x-moves>` gives a `moved` as well, and notes each move.
 */
const ELEMENTS = `
import { DocumentPointerMoves } from '/document-pointer-moves.js';
window.heard = [];
const host = (name, moves) => customElements.define(name, class extends HTMLElement {
  constructor() {
    super();
    this.controllers = [];
    this.heard = new DocumentPointerMoves(
      this,
      moves ? (event) => window.heard.push(this.id + ' ' + event.type) : null,
      (event) => window.heard.push(this.id + ' ' + event.type),
    );
  }
  addController(controller) { this.controllers.push(controller); if (this.isConnected) controller.hostConnected?.(); }
  removeController() {}
  requestUpdate() {}
  get updateComplete() { return Promise.resolve(true); }
  connectedCallback() { for (const controller of this.controllers) controller.hostConnected?.(); }
  disconnectedCallback() { for (const controller of this.controllers) controller.hostDisconnected?.(); }
});
host('x-ends', false);
host('x-moves', true);
`;

async function open(page: Page) {
  await page.route(PAGE, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>document pointer moves</title></head><body><script type="module">${ELEMENTS}</script></body></html>`,
    }),
  );
  await page.route(`${PAGE}*.js`, (route) => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(MODULES, path.basename(new URL(route.request().url()).pathname)), 'utf8') }));
  await page.goto(PAGE);
  await page.waitForFunction(() => customElements.get('x-ends') !== undefined && customElements.get('x-moves') !== undefined);
}

const ENDS = ['pointerup on the window', 'pointercancel on the window'];

test.describe('DocumentPointerMoves', () => {
  test('MNU-47, SEL-23, NMI-27, RSF-10, CRL-33: hosts that hear only how a press ends add the window\'s one pair at the first connection and take it off at the last, and no pointermove listener; each hears the ends while it follows them, and none after', async ({ page }) => {
    await open(page);
    await countListeners(page, 'pointer(move|up|cancel)');
    const result = await page.evaluate(() => {
      const w = window as unknown as { heard: string[] };
      const [a, b] = ['a', 'b'].map((id) => Object.assign(document.body.appendChild(document.createElement('x-ends')), { id })) as (HTMLElement & { heard: { follow(on: boolean): void; following: boolean } })[];
      const end = (type: string) => window.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      // Neither follows yet: an end is handed to no one.
      end('pointerup');
      const before = [...w.heard];
      a.heard.follow(true);
      b.heard.follow(true);
      const following = [a.heard.following, b.heard.following];
      end('pointerup');
      end('pointercancel');
      // A move is handed to no host that gives no `moved`, even while it follows.
      document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      const followed = [...w.heard];
      w.heard.length = 0;
      a.heard.follow(false);
      end('pointerup');
      const oneLeft = [...w.heard];
      w.heard.length = 0;
      // A host disconnected while it follows is handed nothing more.
      b.remove();
      end('pointercancel');
      const gone = [...w.heard];
      a.remove();
      return { before, following, followed, oneLeft, gone, after: [a.heard.following, b.heard.following] };
    });
    expect(result).toEqual({
      before: [],
      following: [true, true],
      followed: ['a pointerup', 'b pointerup', 'a pointercancel', 'b pointercancel'],
      oneLeft: ['b pointerup'],
      gone: [],
      after: [false, false],
    });
    expect(await listenersCounted(page), 'one pair on the window, kept from the first connection to the last disconnection; no pointermove on the document').toEqual([
      ...ENDS.map((one) => `addEventListener ${one}`),
      ...ENDS.map((one) => `removeEventListener ${one}`),
    ]);
  });

  test('MNU-60: a host that follows the moves adds the document\'s passive pointermove listener at its connection and takes it off at its disconnection; one that hears only ends connected beside it changes neither', async ({ page }) => {
    await open(page);
    await countListeners(page, 'pointer(move|up|cancel)');
    const heard = await page.evaluate(() => {
      const w = window as unknown as { heard: string[] };
      const ends = Object.assign(document.body.appendChild(document.createElement('x-ends')), { id: 'ends' });
      const moves = Object.assign(document.body.appendChild(document.createElement('x-moves')), { id: 'moves' }) as HTMLElement & { heard: { follow(on: boolean): void } };
      moves.heard.follow(true);
      document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
      ends.remove();
      moves.remove();
      return [...w.heard];
    });
    expect(heard).toEqual(['moves pointermove', 'moves pointerup']);
    expect(await listenersCounted(page)).toEqual([
      ...ENDS.map((one) => `addEventListener ${one}`),
      'addEventListener pointermove on the document',
      'removeEventListener pointermove on the document',
      ...ENDS.map((one) => `removeEventListener ${one}`),
    ]);
  });

  test('NMI-27, RSF-10, CRL-33: number inputs, resizable frames and carousels, three of each, rendered and then taken out, add only the window\'s one pair for the ends of their presses as the first connects and take it off as the last disconnects — no pointermove listener on the document, and no pair of their own', async ({ page }) => {
    // A page with no fixture: nothing on it hears the pointer before the test's elements connect.
    await mountFixtures(page, loadSpec('number-input'), { fixtures: [] });
    await countListeners(page, 'pointer(move|up|cancel)');
    const tags = ['tanrei-number-input', 'tanrei-resizable-frame', 'tanrei-carousel'];
    const defined = await page.evaluate(async (names) => {
      const made = [...names, ...names, ...names].map((tag) => document.body.appendChild(document.createElement(tag)) as HTMLElement & { updateComplete?: Promise<unknown> });
      // Each rendered, so what it draws in its shadow root is connected too.
      await Promise.all(made.map((element) => element.updateComplete));
      const asItself = made.map((element) => element.constructor !== HTMLElement);
      for (const element of made) element.remove();
      return asItself;
    }, tags);
    expect(defined, 'each tag is defined by the page\'s bundle').toEqual(Array(9).fill(true));
    expect(await listenersCounted(page)).toEqual([...ENDS.map((one) => `addEventListener ${one}`), ...ENDS.map((one) => `removeEventListener ${one}`)]);
  });
});
