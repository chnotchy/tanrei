// PressUntilClick (src/primitives/press-until-click.ts), in every engine, on a page of its own: a press the host answered
// as it came down is held from its `pointerdown` until its click — the menu swallows that click (MNU-47), the select
// does not answer it a second time (SEL-23) — or, where no click comes, until the task after the press ends; a press
// held while its host is disconnected is over, and leaves nothing to take the first click after the host comes back.
//
// Each case runs in one `evaluate`, its events dispatched in order in the page, and waits for "the next task" there with
// a timer of its own queued after the primitive's: the order is the page's, the same on any machine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** The modules as they are built, served beside the page by name: the primitive and the listeners it hears the end by. */
const MODULES = path.join(pkg, 'dist/primitives');
const PAGE = 'http://press-until-click.test/';

/**
 * `<x-host>`: the least a reactive controller host is — it keeps its controllers and tells them of its connection — with
 * one `PressUntilClick` (`press`). `window.Waits.task()` resolves in a later task than every timer queued before it.
 */
const ELEMENTS = `
import { PressUntilClick } from '/press-until-click.js';
customElements.define('x-host', class extends HTMLElement {
  constructor() {
    super();
    this.controllers = [];
    this.press = new PressUntilClick(this);
  }
  addController(controller) { this.controllers.push(controller); if (this.isConnected) controller.hostConnected?.(); }
  removeController() {}
  requestUpdate() {}
  get updateComplete() { return Promise.resolve(true); }
  connectedCallback() { for (const controller of this.controllers) controller.hostConnected?.(); }
  disconnectedCallback() { for (const controller of this.controllers) controller.hostDisconnected?.(); }
});
window.Waits = { task: () => new Promise((resolve) => setTimeout(resolve)) };
`;

async function open(page: Page) {
  await page.route(PAGE, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>press until click</title></head><body><x-host></x-host><script type="module">${ELEMENTS}</script></body></html>`,
    }),
  );
  await page.route(`${PAGE}*.js`, (route) => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(MODULES, path.basename(new URL(route.request().url()).pathname)), 'utf8') }));
  await page.goto(PAGE);
  await page.waitForFunction(() => customElements.get('x-host') !== undefined);
}

/** The press's end, as the window hears it: `pointerup` or `pointercancel`, dispatched on the host. */
type End = 'pointerup' | 'pointercancel';

test.describe('PressUntilClick', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('MNU-47, SEL-23: the click that follows the release is the press\'s own and ends it: a second click in the same task is not; a click while the press is still down is its own too', async ({ page }) => {
    expect(
      await page.evaluate(() => {
        const host = document.querySelector('x-host') as any;
        const up = () => host.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true }));
        host.press.begin();
        up();
        const own = host.press.take();
        const again = host.press.take();
        // A click before any release (a press the browser ends with a click of its own) is the press's as well.
        host.press.begin();
        const early = host.press.take();
        up();
        const after = host.press.take();
        return { own, again, early, after };
      }),
    ).toEqual({ own: true, again: false, early: true, after: false });
  });

  for (const end of ['pointerup', 'pointercancel'] as const satisfies readonly End[]) {
    test(`MNU-47, SEL-23: a press ended by ${end} with no click is still held in that task, and over in the next: a later click is another press's`, async ({ page }) => {
      expect(
        await page.evaluate(async (type) => {
          const host = document.querySelector('x-host') as any;
          const waits = (window as any).Waits;
          host.press.begin();
          // Held across tasks while it is down: it ends with its release, not with time.
          await waits.task();
          await waits.task();
          const down = host.press.take();
          // Ended: in the task of the end, a click is still the press's own (a release's click comes in that task).
          host.press.begin();
          window.dispatchEvent(new PointerEvent(type));
          const sameTask = host.press.take();
          host.press.begin();
          window.dispatchEvent(new PointerEvent(type));
          await waits.task();
          const nextTask = host.press.take();
          return { down, sameTask, nextTask };
        }, end),
      ).toEqual({ down: true, sameTask: true, nextTask: false });
    });
  }

  test('MNU-47, SEL-23: the next press begun while the last one waits for its next task is held on its own — the last one\'s wait does not end it; end() ends a press at once', async ({ page }) => {
    expect(
      await page.evaluate(async () => {
        const host = document.querySelector('x-host') as any;
        const waits = (window as any).Waits;
        host.press.begin();
        window.dispatchEvent(new PointerEvent('pointerup'));
        host.press.begin();
        await waits.task();
        const second = host.press.take();
        host.press.begin();
        host.press.end();
        const ended = host.press.take();
        return { second, ended };
      }),
    ).toEqual({ second: true, ended: false });
  });

  test('MNU-47, SEL-23: a host disconnected while a press is held lets it go: connected again in the same task, the press\'s release and the click after it are not the press\'s', async ({ page }) => {
    expect(
      await page.evaluate(async () => {
        const host = document.querySelector('x-host') as any;
        const waits = (window as any).Waits;
        const parent = host.parentNode;
        // Down, then the host is taken out and put back before the release: nothing of the press is left.
        host.press.begin();
        host.remove();
        const gone = host.press.take();
        parent.append(host);
        host.press.begin();
        host.remove();
        parent.append(host);
        window.dispatchEvent(new PointerEvent('pointerup'));
        const back = host.press.take();
        // Released, then disconnected before the next task: the wait is cleared with it.
        host.press.begin();
        window.dispatchEvent(new PointerEvent('pointerup'));
        host.remove();
        parent.append(host);
        await waits.task();
        const afterWait = host.press.take();
        // And it still works once back: a new press is held until its click.
        host.press.begin();
        window.dispatchEvent(new PointerEvent('pointerup'));
        const again = host.press.take();
        return { gone, back, afterWait, again };
      }),
    ).toEqual({ gone: false, back: false, afterWait: false, again: true });
  });

  test('MNU-47: from one press to the next — ended by the release or cancelled — no listener is added to the window or the document, or taken off', async ({ page }) => {
    expect(
      await page.evaluate(async () => {
        const host = document.querySelector('x-host') as any;
        const waits = (window as any).Waits;
        const calls: string[] = [];
        for (const target of [window, document] as EventTarget[]) {
          const name = target === window ? 'window' : 'document';
          const add = target.addEventListener;
          const remove = target.removeEventListener;
          target.addEventListener = function (type: string, ...rest: any[]) {
            calls.push(`${name} add ${type}`);
            return (add as any).call(this, type, ...rest);
          };
          target.removeEventListener = function (type: string, ...rest: any[]) {
            calls.push(`${name} remove ${type}`);
            return (remove as any).call(this, type, ...rest);
          };
        }
        for (const type of ['pointerup', 'pointercancel', 'pointerup']) {
          host.press.begin();
          window.dispatchEvent(new PointerEvent(type));
          if (type === 'pointerup') host.press.take();
          await waits.task();
        }
        return calls;
      }),
    ).toEqual([]);
  });
});
