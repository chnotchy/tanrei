// Waits for the stylesheet of the reader's own theme to be kept (src/lib/custom-theme.ts): computed in the worker, it is
// kept once the worker has answered, which a page asks of it after it is drawn. `until` asks the page again (`evaluate`
// waits for a promise the function returns) until it says yes.
import { bounded } from './launch.mjs';

/** How often the page is asked again, in milliseconds. */
const EVERY = 250;

/**
 * Resolves once `fn(arg)`, run in the page and awaited there, is truthy; fails after `timeout` saying what it waited for.
 * @template A
 * @param {import('@playwright/test').Page} page
 * @param {string} what
 * @param {(arg: A) => unknown} fn
 * @param {A} arg
 * @param {number} [timeout]
 */
export async function until(page, what, fn, arg, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    if (await bounded(what, page.evaluate(fn, arg))) return;
    if (Date.now() > deadline) throw new Error(`${what}: not so within ${timeout / 1000} s`);
    await new Promise((resolve) => setTimeout(resolve, EVERY));
  }
}

/**
 * Run in the page: whether storage keeps the stylesheet of the theme whose layer's hash is `hash` (under any build's
 * key), where the page keeps it (`key`, src/lib/appearance.ts `SHEET_KEY`: `{ key, css }`).
 * @param {{ key: string, hash: string }} where
 */
export function sheetKept({ key, hash }) {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null');
    return typeof kept?.key === 'string' && kept.key.endsWith(`:${hash}`) && typeof kept.css === 'string';
  } catch {
    return false;
  }
}
