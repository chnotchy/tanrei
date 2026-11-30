// The pointer away from what a test reads at rest, before it reads it.
//
// A test that reads a resting look and then hovers to see it change has to read the look of a control the pointer is
// not over. After any pointer action of the test's (a click, a press, a hover, a move to the window's corner) the
// pointer rests where it was left, and the page can move under it: a key that moves focus scrolls the control into
// view, a page mounted again lays it out elsewhere, a system with other lengths makes it larger. Every engine then
// hovers what has come under the resting pointer (Firefox once the scroll ends, Chromium and WebKit on their next
// frame), so the "resting" look read next is already the hovered one, or a frame of the motion towards it, and the
// hover the test makes changes nothing: RGP-12 read a radio button that Tab had scrolled 146 px up under the pointer
// that had clicked the group above it.
//
// `pointerAway()` takes the pointer to a corner of the window over none of the targets, waits until none of them is
// hovered, and waits for their motion back to rest to end. A rest read that follows a pointer action goes through it
// (test/timing-guards.test.mjs refuses one that does not).
import { type Locator, type Page, expect } from '@playwright/test';
import { motionEnded } from './motions.js';

/**
 * Whether the point (`x`, `y`) is over one of the elements `targets` matches: over the element, or over anything in it
 * in the flat tree — a part in its shadow root, a slotted child, its `::before` — which is what makes it `:hover`.
 */
const over = (target: Locator, x: number, y: number): Promise<boolean> =>
  target.evaluateAll(
    (els, [px, py]) => {
      const own: readonly Element[] = els;
      // The innermost element under the point, through every shadow root on the way down.
      let hit: Element | null = document.elementFromPoint(px, py);
      while (hit?.shadowRoot) {
        const inner = hit.shadowRoot.elementFromPoint(px, py);
        if (!inner || inner === hit) break;
        hit = inner;
      }
      for (let node: Element | null = hit; node; node = node.assignedSlot ?? node.parentElement ?? ((node.parentNode as ShadowRoot | null)?.host ?? null)) {
        if (own.includes(node)) return true;
      }
      return false;
    },
    [x, y] as const,
  );

/** Whether any element `target` matches is hovered. */
const hovered = (target: Locator): Promise<boolean> => target.evaluateAll((els) => els.some((el) => el.matches(':hover')));

/**
 * Takes the pointer off every element the `targets` match, waits until none of them is `:hover`, and waits until no
 * motion in them still runs (their way back to the resting look, a press-hold that a press let go: `motionEnded()`).
 *
 * The pointer goes to the first corner of the window — top left, top right, bottom left, bottom right — over none of
 * them; a test whose targets cover all four says where the pointer goes some other way. Read the resting look after
 * it; read with `settledCss()` (test/motions.ts) where the value follows an ancestor's motion, which no motion of the
 * target's own shows.
 */
export async function pointerAway(page: Page, ...targets: Locator[]): Promise<void> {
  if (!targets.length) throw new Error('pointerAway(): name the elements whose resting look the test reads');
  const { width, height } = await page.evaluate(() => ({ width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }));
  const corners = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ] as const;
  let away: readonly [number, number] | undefined;
  for (const [x, y] of corners) {
    if (!(await Promise.all(targets.map((target) => over(target, x, y)))).includes(true)) {
      away = [x, y];
      break;
    }
  }
  if (!away) throw new Error('pointerAway(): every corner of the window is over a target; move the pointer somewhere else that is over none of them');
  await page.mouse.move(away[0], away[1]);
  await expect
    .poll(async () => (await Promise.all(targets.map(hovered))).includes(true), { message: 'the pointer rests over none of the elements whose resting look the test reads' })
    .toBe(false);
  // One element at a time: a target may match several (every radio button of a group).
  for (const target of targets) for (const one of await target.all()) await motionEnded(one);
}
