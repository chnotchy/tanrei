// The reader's own theme ("My theme"): a layer made in Theme Studio, which its Share menu gives the docs, in this
// browser only (components/StudioPage.astro hands the Studio `keepCustomTheme` and `keptCustomTheme`). lib/appearance.ts
// holds the look; this module holds the theme and its stylesheet.
//
//   the theme        localStorage `tanrei-docs-custom-theme`: `{ hash, layer }`, the layer file and a hash of its text
//   its stylesheet   Theme Studio's page sheet of the layer (@tanrei/studio/page-sheet): only what differs from the
//                    default system's sheet, which every page already holds on the root, in the same cascade layer —
//                    applied after it, the whole page is drawn in the theme. Kept in localStorage
//                    `tanrei-docs-custom-sheet` with its key, the build's (lib/sheet-key.mjs: a sheet another build
//                    computed is not used) and the layer's hash: one sheet, the last computed.
//
// The head's script puts the sheet in before the first paint (lib/appearance.ts): from storage, else computed by the
// worker's script, run by the parser. What is computed once a page is drawn — a theme Theme Studio gives the docs, the
// reader's choice of it in the header, a page whose head could not have it — is computed here, in the worker, off the
// page's thread, so that the page answers its reader meanwhile.
import build from 'virtual:tanrei-docs/sheet-key';
import { pageSheetInWorker } from '@tanrei/studio/page-sheet';
import { APPEARANCE_KEY, CUSTOM_KEY, CUSTOM_LOOK, LATE_ATTR, LOOK_ATTR, LOOK_SHEET_EVENT, LOOK_SHEET_ID, SHEET_KEY, customOf, keptSheetOf, placeSheet, sheetKey } from './appearance';

/** The theme as it is kept. */
interface Kept {
  hash: string;
  layer: Record<string, unknown>;
}

/** A short hash of a text (53 bits, in base 36): the name of a layer's stylesheet, made when the layer is kept. */
export function hashOf(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** The theme this browser keeps, or null. */
function kept(): Kept | null {
  try {
    const value = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? 'null');
    return customOf(value) ? (value as Kept) : null;
  } catch {
    return null;
  }
}

/** Whether this browser keeps a theme of the reader's own. */
export const keptCustomTheme = () => kept() !== null;

/** Storage keeps `css` as the theme's sheet under `key`, in the place of any other: the head's script of the next page reads it. */
function writeSheet(key: string, css: string): void {
  try {
    localStorage.setItem(SHEET_KEY, JSON.stringify({ key, css }));
  } catch {}
}

/** The sheet storage keeps under `key`, or null. */
function keptSheet(key: string): string | null {
  try {
    return keptSheetOf(JSON.parse(localStorage.getItem(SHEET_KEY) ?? 'null'), key);
  } catch {
    return null;
  }
}

/** The stylesheets being computed now, by their key: a sheet asked for again meanwhile is computed once, not twice. */
const asked = new Map<string, Promise<string>>();

/**
 * Once the next frame is drawn: a task queued from a frame callback runs after that frame's rendering. A hidden page
 * draws no frame, and is answered at once.
 */
const afterFrame = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) resolve();
    else requestAnimationFrame(() => setTimeout(resolve));
  });

/**
 * The theme's stylesheet: the one storage keeps, else computed in the worker, and kept. The worker is started after the
 * next frame: what asks for the sheet is a press (the header's choice of the theme, the Studio's switch), and a worker
 * started before the frame that answers the press — its script is a megabyte — held that frame back in WebKit by about
 * a tenth of a second. The sheet takes far longer than a frame to compute either way.
 */
function sheetOf(theme: Kept): Promise<string> {
  const key = sheetKey(build, theme.hash);
  const cached = keptSheet(key);
  if (cached !== null) return Promise.resolve(cached);
  const asking = asked.get(key);
  if (asking) return asking;
  const sheet = afterFrame().then(() => pageSheetInWorker(theme.layer)).then((css) => {
    writeSheet(key, css);
    return css;
  });
  asked.set(key, sheet);
  const done = () => void asked.delete(key);
  sheet.then(done, done);
  return sheet;
}

/** The sheet being put in place now, by its key, and the call made meanwhile (`next`), which runs once it has ended. */
let showing: { key: string; done: Promise<void>; next?: Promise<void> } | null = null;

/**
 * The theme's stylesheet in place, while the look is the reader's theme. A page whose head could not have it
 * (`LATE_ATTR`) stays in the default system: the sheet is only computed and kept, for the next page. A sheet that cannot
 * be had (the worker failed) leaves the page in the default system, and says why in the console.
 *
 * A call made while the same sheet is being put in place runs again once that one has ended (calls made meanwhile run
 * once), and does not take its outcome for its own: that one may have been asked for when nothing was to be drawn (a
 * page whose look came too late computes the sheet only to keep it), and may fail (its worker's script could not be had
 * while the page loaded, or did not come in the time a worker is given to start) after the reader has asked for the
 * theme on this page ("Apply now"), which then has its own try: the sheet kept, or the worker started again.
 */
export function showCustomSheet(): Promise<void> {
  const theme = kept();
  const key = theme ? sheetKey(build, theme.hash) : '';
  if (showing?.key === key) return (showing.next ??= showing.done.then(() => showCustomSheet()));
  const done = placeCustomSheet(theme, key);
  const now = { key, done };
  showing = now;
  void done.then(() => {
    if (showing === now) showing = null;
  });
  return done;
}

async function placeCustomSheet(theme: Kept | null, key: string): Promise<void> {
  const root = document.documentElement;
  if (!theme || (root.getAttribute(LOOK_ATTR) !== CUSTOM_LOOK && root.getAttribute(LATE_ATTR) !== CUSTOM_LOOK)) return;
  try {
    if (document.getElementById(LOOK_SHEET_ID)?.getAttribute('data-key') === key) return;
    const css = await sheetOf(theme);
    // Put in after the frame that answers the press that asked for it (the header's choice of the theme), as the worker
    // is started: whatever the sheet holds, the root's tokens change with it, and every element of the page is styled
    // again — in WebKit, on a long page, for about half a second, measured the same for a sheet of one custom property
    // and for one held in the document and switched on by its `disabled` or by an attribute on the root. Put in before
    // that frame, a sheet storage keeps held the press's answer back by as long.
    await afterFrame();
    // Still asked for: the look, or the theme, may have changed meanwhile.
    if (root.getAttribute(LOOK_ATTR) !== CUSTOM_LOOK || kept()?.hash !== theme.hash) return;
    // In the place of the look's sheet before it (a gallery example's link, where one was chosen before).
    for (const link of document.querySelectorAll(`link[data-docs-look-sheet]:not(#${LOOK_SHEET_ID})`)) link.remove();
    placeSheet(css, key, LOOK_SHEET_ID);
    document.dispatchEvent(new CustomEvent(LOOK_SHEET_EVENT));
  } catch (error) {
    console.warn(`[docs] The theme this browser keeps could not be drawn (${(error as Error).message}): the page is drawn in the default system.`);
  }
}


/** The look kept in storage, changed as `change` says. */
function keepLook(change: (look: unknown) => string | undefined) {
  try {
    const stored = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? 'null');
    const given = stored && typeof stored === 'object' ? stored : {};
    const look = change(given.look);
    if (look === given.look) return;
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...given, look }));
  } catch {}
}

/**
 * Theme Studio gives the docs a layer (its Share menu): kept as the reader's theme, in the place of any before it, and
 * its stylesheet computed now, so that the next page of the docs finds it. With `show`, the docs are drawn in it from
 * now on. `null`: the docs keep no theme, and a reader whose look it was has the default look again.
 */
export function keepCustomTheme(layer: Record<string, unknown> | null, { show = false }: { show?: boolean } = {}): void {
  if (!layer) {
    try {
      localStorage.removeItem(CUSTOM_KEY);
    } catch {}
    keepLook((look) => (look === CUSTOM_LOOK ? undefined : (look as string | undefined)));
    return;
  }
  const theme: Kept = { hash: hashOf(JSON.stringify(layer)), layer };
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(theme));
  } catch {
    return;
  }
  if (show) keepLook(() => CUSTOM_LOOK);
  void sheetOf(theme).catch((error) => console.warn(`[docs] The theme’s stylesheet could not be computed (${(error as Error).message}).`));
}
