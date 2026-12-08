// PointerMovedController (src/primitives/pointer-moved.ts) at connection: a menu (MNU-8), a select's list (SEL-32) and
// a combobox's (CMB-26) note where each pointer last was through the page's one set of pointer listeners — the
// document's passive `pointermove` and the window's `pointerup` and `pointercancel` that `DocumentPointerMoves` keeps —
// never a set of their own beside it. Playwright's WebKit on Linux, as CI runs it, restyles the whole document at the
// next read of a style after a `pointermove` listener is added to the document or the window or taken off it, and pays
// for a `pointerup` or `pointercancel` listener on the window too (test/window-listeners.ts has the numbers).
//
// What each does when the pointer moves, or rests while what is under it scrolls, is tested with each component, in
// every engine: the MNU-8, SEL-32 and CMB-26 tests of menu.test.ts, select.test.ts and combobox.test.ts.
import { expect, test } from '@playwright/test';
import { loadSpec, mountFixtures } from '../../test/harness.js';
import { countListeners, listenersCounted } from '../../test/window-listeners.js';

const TAGS = ['tanrei-menu', 'tanrei-select', 'tanrei-combobox'];
const ONE_SET = ['pointermove on the document', 'pointerup on the window', 'pointercancel on the window'];

test('MNU-8, SEL-32, CMB-26: a menu, a select and a combobox connected and disconnected, two of each, add the one set of pointer listeners as the first connects and take it off as the last disconnects — none on the window for the moves, and none of their own', async ({ page }) => {
  // A page with no fixture: nothing on it follows the pointer before the test's elements connect.
  await mountFixtures(page, loadSpec('menu'), { fixtures: [] });
  const connectAndDisconnect = () =>
    page.evaluate((tags) => {
      const made = [...tags, ...tags].map((tag) => document.body.appendChild(document.createElement(tag)));
      const defined = made.map((element) => element.constructor !== HTMLElement);
      for (const element of made) element.remove();
      return defined;
    }, TAGS);
  // The first overlay that connects starts the page's press watcher (`watchPress()`, src/primitives/overlay-focus.ts),
  // whose listeners stay for the life of the page: they are added once, before the count starts.
  await connectAndDisconnect();
  await countListeners(page, 'pointer(move|up|cancel)');
  // Each tag is defined by the page's bundle, so each element connected as itself.
  expect(await connectAndDisconnect()).toEqual([...TAGS, ...TAGS].map(() => true));
  expect(await listenersCounted(page)).toEqual([...ONE_SET.map((one) => `addEventListener ${one}`), ...ONE_SET.map((one) => `removeEventListener ${one}`)]);
});
