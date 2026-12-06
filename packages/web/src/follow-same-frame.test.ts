// An anchored surface follows an anchor that an ancestor's attributes move, in the frame that moves it.
//
// The follow loop (src/primitives/follow.ts) hears an attribute changed on an ancestor of the anchor — a `dir`, a class
// the page's layout reads — through a mutation observer. A product writes such attributes in a frame callback as often
// as in a task (a framework's batched render, a direction switch run before the next paint): the observer's record
// then comes after that frame's callbacks have begun, and a check asked for in a frame callback, or in the read phase
// a frame callback starts (src/primitives/read-phase.ts), is the next frame's. The anchor moved in the frame of the
// change, and the surface stayed where it was for that frame: a docked date-time picker whose holder turned
// right-to-left drew its surface at x 8 while its anchor stood at x 1156, and beside it only a frame later.
//
// Each subject here is opened beside an anchor in a holder at the window's start edge, at rest; then, in one frame
// callback, the holder turns right-to-left and takes a class that moves the anchor down inside it, and in another back.
// The holder keeps its size, so nothing that a resize observer hears changes: the page's root element, the anchor and
// the surface keep theirs, and only the mutation observer hears the change. What
// that frame drew is read where it is painted (`change()`): the anchor at its new place, and the surface where it rests
// beside it — the same place against the anchor as it stands at once the page is at rest.
//
//   popover            POP-5 (it follows the anchor when it moves), POP-34 (start and end in right-to-left)
//   menu               MNU-2
//   date-time picker   DTM-2 (docked)
// affected: each component — each test names in its title the component it draws.
import { type Page, expect, test } from '@playwright/test';
import { loadSpec, mountFixtures } from '../test/harness.js';

const SUBJECTS = [
  { name: 'popover', ids: 'POP-5, POP-34', markup: `<tanrei-popover id="s" anchor="a" label="Storage"><p>Used</p></tanrei-popover>` },
  { name: 'menu', ids: 'MNU-2', markup: `<tanrei-menu id="s" anchor="a" label="Edit"><tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-menu-item label="Copy"></tanrei-menu-item></tanrei-menu>` },
  { name: 'date-time-picker', ids: 'DTM-2', markup: `<tanrei-date-time-picker id="s" presentation="docked" anchor="a" label="Date" value="2026-09-17" today="2026-09-24" locale="en-US"></tanrei-date-time-picker>` },
] as const;

type Overlay = HTMLElement & { open: boolean };
type Box = { x: number; y: number };
/** What one frame drew: the anchor's box, and the surface's place against it. */
type Drawn = { anchor: Box; surface: Box; against: Box };

/** The subject in a page of its own, its anchor in `#w` at the window's start edge; a `close` is granted, as a product does. */
async function mount(page: Page, markup: string) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await mountFixtures(page, loadSpec('popover'), { icons: true, fixtures: [], reducedMotion: true });
  await page.evaluate((html) => {
    const main = document.querySelector('main') as HTMLElement;
    main.style.display = 'block';
    main.innerHTML = `<style>#w { display: flex; align-items: flex-start; box-sizing: border-box; block-size: 120px; } #w.moved { padding-block-start: 48px; }</style><div id="w"><button id="a" type="button">Open</button></div>${html}`;
    const overlay = document.getElementById('s') as Overlay;
    overlay.addEventListener('close', () => (overlay.open = false));
  }, markup);
  await page.evaluate(`window.drawn = ${drawn.toString()}`);
}

/** In the page: the anchor's box and the surface's (the component's element in the top layer), and the one against the other. */
function drawn(): Drawn {
  const surface = [...document.getElementById('s')!.shadowRoot!.querySelectorAll('[popover]')].find((element) => element.matches(':popover-open'));
  if (!surface) throw new Error('no surface of the subject is shown');
  const a = document.getElementById('a')!.getBoundingClientRect();
  const s = surface.getBoundingClientRect();
  const round = (n: number) => Math.round(n * 10) / 10;
  return { anchor: { x: round(a.x), y: round(a.y) }, surface: { x: round(s.x), y: round(s.y) }, against: { x: round(s.x - a.x), y: round(s.y - a.y) } };
}

/** Opened by the product, and at rest: many frames after the last one that could have moved it. */
async function openIt(page: Page) {
  await page.evaluate(() => ((document.getElementById('s') as Overlay).open = true));
  await expect.poll(() => page.evaluate(() => [...document.getElementById('s')!.shadowRoot!.querySelectorAll('[popover]')].some((element) => element.matches(':popover-open')))).toBe(true);
  await rest(page);
}

/** Thirty frames go by: far more than any run of the follow loop's checks. */
const rest = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 0;
        const frame = () => (++frames === 30 ? resolve() : requestAnimationFrame(frame));
        requestAnimationFrame(frame);
      }),
  );

/**
 * In one frame callback, the holder takes `dir` and the class `moved` (or loses it); returns what that frame drew: read
 * where it is painted, after its layout and after the page's own resize observers (where a component placed against
 * what the layout gave writes it), by an observer of the page's root element made in that callback — the newest, so
 * told after every observer the page made, in the same round. Read in a task after the frame instead, it would be read
 * after the tasks the frame queued too: WebKit's intersection observers report in one, before such a task, and a
 * surface placed there was read as placed though the frame was drawn without it.
 */
const change = (page: Page, to: { dir: 'ltr' | 'rtl'; moved: boolean }) =>
  page.evaluate(
    (to) =>
      new Promise<Drawn>((resolve) => {
        const measure = (window as unknown as { drawn: () => Drawn }).drawn;
        requestAnimationFrame(() => {
          const holder = document.getElementById('w')!;
          holder.dir = to.dir;
          holder.classList.toggle('moved', to.moved);
          const painted = new ResizeObserver(() => {
            painted.disconnect();
            resolve(measure());
          });
          painted.observe(document.documentElement);
        });
      }),
    to,
  );

for (const subject of SUBJECTS) {
  test(`${subject.ids}: ${subject.name} — an anchor that an ancestor's dir and class move in a frame callback has its surface beside it in the frame that moved it, not a frame later`, async ({ page }) => {
    await mount(page, subject.markup);
    await openIt(page);
    const before = await page.evaluate(drawn);
    let last = before;
    for (const to of [
      { dir: 'rtl', moved: true },
      { dir: 'ltr', moved: false },
    ] as const) {
      const frame = await change(page, to);
      expect(frame.anchor.x, `the change to ${to.dir} moves the anchor across`).not.toBe(last.anchor.x);
      expect(frame.anchor.y, `the change to ${to.dir} moves the anchor down or up`).not.toBe(last.anchor.y);
      await rest(page);
      const settled = await page.evaluate(drawn);
      last = settled;
      expect(frame.anchor, `the anchor in the frame of the change to ${to.dir} is where it rests`).toEqual(settled.anchor);
      expect(frame.against, `the surface against the anchor in the frame of the change to ${to.dir}, as it rests (frame: ${JSON.stringify(frame)}, at rest: ${JSON.stringify(settled)})`).toEqual(settled.against);
    }
    // …and back where it began.
    expect(await page.evaluate(drawn)).toEqual(before);
  });
}
