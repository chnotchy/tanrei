// The "place once laid out" primitive (src/primitives/laid-out.ts), in every engine, on a page of its own: a size or a
// position is read only from an element that is laid out, and a host that read one not laid out is called back once,
// in the frame it is laid out — after that frame's callbacks and its layout, before the next frame's callbacks.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { build } from 'esbuild';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** The address the test's pages are served at (nothing is fetched from it). */
const PAGE = 'http://laid-out.test/';

type Primitive = typeof import('./laid-out.js');

/** The primitive alone, as a script that puts its exports on `window.laidOut`. */
async function primitiveScript(): Promise<string> {
  const result = await build({ entryPoints: [path.join(pkg, 'src/primitives/laid-out.ts')], bundle: true, write: false, format: 'iife', globalName: 'laidOut', target: 'es2022' });
  return result.outputFiles[0].text;
}

const BODY = `
<div id="shown" style="inline-size: 120px; block-size: 40px; padding: 5px; border: 2px solid; overflow: auto"><div style="block-size: 200px"></div></div>
<dialog id="dialog"><div id="list" style="inline-size: 80px"><div id="row" style="block-size: 24px"></div></div></dialog>
<div id="none" style="display: none"><div id="inside" style="block-size: 10px"></div></div>
<div id="contents" style="display: contents"></div>
<div id="hidden" style="visibility: hidden; block-size: 12px"></div>
`;

async function open(page: Page) {
  await page.route(PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><body>${BODY}<script>${SCRIPT}</script></body></html>` }));
  await page.goto(PAGE);
}

let SCRIPT = '';
test.beforeAll(async () => {
  SCRIPT = await primitiveScript();
});

test.describe('the "place once laid out" primitive', () => {
  test('an element laid out is read at once, as the element reads itself, and nothing waits', async ({ page }) => {
    await open(page);
    const read = await page.evaluate(() => {
      const { LaidOut } = (window as unknown as { laidOut: Primitive }).laidOut;
      const shown = document.getElementById('shown')!;
      let placed = 0;
      const laid = new LaidOut(() => placed++);
      const layout = laid.read(shown)!;
      return {
        waiting: laid.waiting,
        placed,
        read: [layout.width, layout.height, layout.innerWidth, layout.innerHeight, layout.overflowHeight, layout.box.width, layout.rects.length],
        own: [shown.offsetWidth, shown.offsetHeight, shown.clientWidth, shown.clientHeight, shown.scrollHeight, shown.getBoundingClientRect().width, shown.getClientRects().length],
      };
    });
    expect(read.read).toEqual(read.own);
    expect(read.read[0]).toBeGreaterThan(0);
    expect(read.waiting).toBe(false);
    expect(read.placed).toBe(0);
  });

  test('an element in a dialog not shown yet reads as nothing; its host is called back once, in the frame the dialog is shown in, before the next, and reads it then', async ({ page }) => {
    await open(page);
    const log = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const { LaidOut } = (window as unknown as { laidOut: Primitive }).laidOut;
          const dialog = document.getElementById('dialog') as HTMLDialogElement;
          const row = document.getElementById('row')!;
          const log: string[] = [];
          const laid: InstanceType<Primitive['LaidOut']> = new LaidOut(() => log.push(`placed with ${laid.read(row)?.height}`));
          log.push(`read: ${laid.read(row)}, waiting: ${laid.waiting}`);
          // Two frames go by with the dialog closed: nothing is called back.
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              // Shown in a frame callback: the frame lays it out after its callbacks, and the host places in that frame.
              dialog.showModal();
              log.push('shown');
              requestAnimationFrame(() => {
                log.push('the next frame');
                requestAnimationFrame(() => {
                  log.push(`waiting: ${laid.waiting}`);
                  done(log);
                });
              });
            }),
          );
        }),
    );
    expect(log).toEqual(['read: null, waiting: true', 'shown', 'placed with 24', 'the next frame', 'waiting: false']);
  });

  test('a row read while the list that holds it is watched: called back once the row is laid out', async ({ page }) => {
    await open(page);
    const log = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const { LaidOut } = (window as unknown as { laidOut: Primitive }).laidOut;
          const none = document.getElementById('none')!;
          const inside = document.getElementById('inside')!;
          const log: string[] = [];
          const laid: InstanceType<Primitive['LaidOut']> = new LaidOut(() => {
            log.push(`placed with ${laid.read(inside, none)?.height}`);
            done(log);
          });
          log.push(`read: ${laid.read(inside, none)}`);
          requestAnimationFrame(() => {
            none.style.display = 'block';
          });
        }),
    );
    expect(log).toEqual(['read: null', 'placed with 10']);
  });

  test('a host that stops waiting is not called back', async ({ page }) => {
    await open(page);
    const placed = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          const { LaidOut } = (window as unknown as { laidOut: Primitive }).laidOut;
          const dialog = document.getElementById('dialog') as HTMLDialogElement;
          let placed = 0;
          const laid = new LaidOut(() => placed++);
          laid.read(document.getElementById('row')!);
          laid.stop();
          dialog.showModal();
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done(placed))));
        }),
    );
    expect(placed).toBe(0);
  });

  test('readLayout: nothing under display: none or for display: contents; a layout for one hidden, which is laid out', async ({ page }) => {
    await open(page);
    const read = await page.evaluate(() => {
      const { readLayout, laidOut } = (window as unknown as { laidOut: Primitive }).laidOut;
      const of = (id: string) => document.getElementById(id)!;
      return {
        inside: readLayout(of('inside')),
        contents: readLayout(of('contents')),
        hidden: readLayout(of('hidden'))?.height,
        detached: laidOut(document.createElement('div')),
      };
    });
    expect(read).toEqual({ inside: null, contents: null, hidden: 12, detached: false });
  });
});
