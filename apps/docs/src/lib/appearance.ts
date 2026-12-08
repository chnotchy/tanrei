// How the docs look to the reader, in one place: the color mode (the device's, light or dark), the contrast
// (standard, medium, high) and the look — Tanrei's own design system, one of the theme gallery's examples that imitate
// another design system, or the reader's own theme ("My theme"), made in Theme Studio and kept in this browser. One
// type, one key of the origin's storage, one set of attributes on `<html>`, one event.
//
// Every look is drawn the same way: on the whole page, by one stylesheet over the default system's on the root — what
// differs from it, Theme Studio's page sheet — in the head, after the default system's (`LOOK_SHEET_ID`). The default
// system has none; a gallery example's is a file the build computes (lib/look-sheets.mjs), linked; the reader's own
// theme's is computed in this browser and kept in its storage (lib/custom-theme.ts), written in a `<style>`. Nothing is
// drawn under a scope of a system's own but the figures that compare systems or are pinned to one, which say so.
//
//   `<html>`            data-theme             the scheme drawn, light or dark (the framework's styles and
//                                              styles/tanrei-theme.css, which turns it into `color-scheme`)
//                       data-tanrei-theme      the same scheme, as Tanrei's tokens read it on any element
//                       data-docs-mode         what the reader chose: system, light or dark
//                       data-tanrei-contrast   medium or high; absent for standard (the tokens are resolved at :root)
//                       data-docs-look         the look: a shipped system's id, or `custom`, the reader's own theme
//                       data-docs-custom       present while this browser keeps a theme of the reader's own
//                       data-docs-look-late    on a page whose look's stylesheet could not be had before it was drawn: the
//                                              page is drawn in the default system, and the reader's theme's sheet is
//                                              computed and kept for the next page
//                       data-docs-appearance-shared   present while the page shows an appearance from its address
//   storage             `tanrei-docs-appearance`: `{ mode, contrast, look }` as JSON. Nothing else is read: a choice
//                       kept under an older key is not carried over.
//                       `tanrei-docs-custom-theme`: the reader's own theme, `{ hash, layer }` — the layer file Theme
//                       Studio gave the docs (its Share menu; lib/custom-theme.ts writes it) and a hash of its text. The
//                       look `custom` is one only while it is there.
//                       `tanrei-docs-custom-sheet`: the stylesheet of the reader's theme — what differs from the
//                       default system's on the root (Theme Studio's page sheet) — and its key, the build's and the
//                       layer's hash, as `{ key, css }`: the last one computed (lib/custom-theme.ts), a few kilobytes.
//   the page            `docs-appearance` (a CustomEvent on `document`, its detail the appearance shown) whenever it
//                       changes — here, in another tab of the site (the `storage` event), with the device's scheme
//                       while the mode is the device's, or because the look's stylesheet could not be had for the page
//                       (`LATE_ATTR`, which the head's script sets and announces the same way). What is shown is read
//                       from `<html>`: the header's controls say what is drawn, never what was asked for.
//   the address         `?look=<id>&mode=<mode>&contrast=<contrast>`: a link to a page as someone else sees it. It is
//                       shown on that page and not kept: the header offers to keep it (Header.astro), and any choice the
//                       reader makes from there is kept whole and leaves the address.
//
// The head's script (`appearanceBootstrap`, written by components/frame/ThemeProvider.astro in place of the framework's
// own theme script) applies the stored or shared appearance before the first paint. It is made of the same functions
// as the module below — each written as a function of its arguments alone, so that its text is the script — and never
// a second copy of them. It puts the look's stylesheet where the parser reads it (`document.write`), so that no engine
// draws the page without it, as none draws the page without any stylesheet or script the head names: a gallery
// example's `<link>`; the reader's own theme's `<style>`, from storage at once, else computed there and then by the
// worker's script (lib/sheet-worker.mjs), which the head's script gives the parser as a classic script of the head —
// the parser runs it, and the microtasks after it, before it reads the body. How each engine waits for that `<link>`
// when it is slow to come, measured on the built button page under a gallery example, the host holding the sheet 8 s
// (Playwright's Chromium 153.0.8010.12, Firefox 155.0 and WebKit 26.6 on macOS, five loads headless and five headed,
// WebKit's in the light and the dark scheme; each load's video read at 20 frames a second, and an init script counting
// animation frames and reading the root's custom properties in each): no engine drew the page before the sheet had
// loaded, and each drew it in its look after. Chromium and Firefox showed only blank white frames (or, in Chromium's
// video, no frame) and ran no animation frame until the sheet came (10 of 10 loads each). WebKit showed white for about
// 5 s, then its view's own dark grey (rgb(30, 30, 30) in either scheme) until the sheet came (20 of 20), and from 5 s
// ran animation frames (92 to 94 before the sheet came, in each of the 20): in them the root's custom properties
// resolved to the default system's values, while the document was still loading and no element of the page was defined
// (2 of 2 loads where that was read), so no module of the page's own had run to read them. With the sheet held 3 s,
// WebKit showed white until it came and ran no animation frame before it (10 of 10). A page of one box and a `<link>`
// to the same sheet, the parser's or `document.write`'s, with or without a script in its body, held 8 s in headless
// WebKit, stayed white and ran no animation frame until the sheet came (9 of 9): what turns WebKit's wait on the site's
// page grey and lets its animation frames run after 5 s was not found. A stylesheet a script appends to the head
// (measured with Playwright's Chromium 153.0.8010.12, Firefox 155.0 and WebKit 26.6, the sheet held 2 s, ten loads of
// each case, the first contentful paint and the video's frames): Chromium and Firefox draw the page without it at once,
// whether an inline classic script or a module script appends it. WebKit holds the first paint for a sheet an inline
// classic script of the head appends, as it does for the parser's own (also with the sheet held 8 s), and not for one a
// module script appends. A page hidden until the sheet came, with a time limit, was drawn in the default
// system on a long page or a slow machine: the parser's work on the body came first.

import { PAGE_SHEETS_EVENT } from '@tanrei/studio/page-sheets-event';

export type Mode = 'system' | 'light' | 'dark';
export type Contrast = 'standard' | 'medium' | 'high';
export type Scheme = 'light' | 'dark';

/** How the docs look: one value of this type is stored, shown, shared and announced. */
export interface Appearance {
  mode: Mode;
  contrast: Contrast;
  /** A shipped system's id — the default system, or one of the gallery — or `custom`: the reader's own theme. */
  look: string;
}

export const MODES: readonly Mode[] = ['system', 'light', 'dark'];
export const CONTRASTS: readonly Contrast[] = ['standard', 'medium', 'high'];

/** Where the appearance is kept (the origin's localStorage). */
export const APPEARANCE_KEY = 'tanrei-docs-appearance';
/** The event on `document` whenever the appearance shown changes. */
export const APPEARANCE_EVENT = 'docs-appearance';
/** The attributes of `<html>`. */
export const THEME_ATTR = 'data-theme';
export const TANREI_THEME_ATTR = 'data-tanrei-theme';
export const MODE_ATTR = 'data-docs-mode';
export const CONTRAST_ATTR = 'data-tanrei-contrast';
export const LOOK_ATTR = 'data-docs-look';
export const SHARED_ATTR = 'data-docs-appearance-shared';
/** The address's names. */
export const PARAMS = { look: 'look', mode: 'mode', contrast: 'contrast' } as const;

/** The look of the reader's own theme. A shipped system is never so named: its id is a layer's, and no layer of the repository is. */
export const CUSTOM_LOOK = 'custom';
/** Where the reader's own theme is kept: `{ hash, layer }`. */
export const CUSTOM_KEY = 'tanrei-docs-custom-theme';
export const CUSTOM_ATTR = 'data-docs-custom';
/**
 * On a page whose look's stylesheet could not be had before the page was drawn (its file did not load, or the reader's
 * theme could not be computed): that look. The page is drawn in the default system, and the sheet is not put in by
 * itself — it would move everything drawn; the reader's theme's is computed and kept for the next page.
 */
export const LATE_ATTR = 'data-docs-look-late';
/** The look's stylesheet in the head: a gallery example's `<link>`, or the reader's theme's `<style>`; none under the default system. */
export const LOOK_SHEET_ID = 'docs-look-sheet';
/** The worker's script, where the head's script gave it to the parser to compute the reader's theme's stylesheet. */
export const SHEET_SCRIPT_ID = 'docs-look-sheet-script';
/**
 * Where the reader's theme's stylesheet is kept (the origin's localStorage), read by the head's script at once: the
 * last one computed, `{ key, css }`. Storage that cannot hold it has it computed again on the next page.
 */
export const SHEET_KEY = 'tanrei-docs-custom-sheet';
/** Sent on `document` once the look's stylesheet is in, another took its place, or it was taken away: the root's tokens changed. */
export const LOOK_SHEET_EVENT = 'docs-look-sheet';

/** What `docs-appearance` carries. */
export interface AppearanceDetail {
  appearance: Appearance;
  /** Whether it is the one the page's address gave, not the reader's own. */
  shared: boolean;
}

// ── The functions the head's script is made of: each uses its arguments and nothing else ─────────────────────────────

/**
 * An appearance from anything: what storage held (parsed JSON, or nothing) with what the address asked for over it.
 * A value that is not one of the allowed ones is the default's: the device's mode, standard contrast, the default look.
 * The reader's own theme (`custom`) is a look only where this browser keeps one (`custom` is true).
 */
export function normalize(value: unknown, looks: readonly string[], defaultLook: string, custom?: boolean): Appearance {
  const given = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const mode = given.mode === 'light' || given.mode === 'dark' ? given.mode : 'system';
  const contrast = given.contrast === 'medium' || given.contrast === 'high' ? given.contrast : 'standard';
  const look = typeof given.look === 'string' && (looks.indexOf(given.look) >= 0 || (custom === true && given.look === 'custom')) ? given.look : defaultLook;
  return { mode, contrast, look };
}

/** The reader's own theme as storage keeps it (parsed JSON, or nothing): its hash and its layer, or null where there is none, or none that can be read. */
export function customOf(value: unknown): { hash: string; layer: object } | null {
  const given = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const layer = given.layer && typeof given.layer === 'object' ? given.layer : null;
  if (typeof given.hash !== 'string' || !/^[0-9a-z]{1,32}$/.test(given.hash) || !layer) return null;
  return { hash: given.hash, layer };
}

/** The stylesheet storage keeps (parsed JSON, or nothing), where it is the one of `key`; else null. */
export function keptSheetOf(value: unknown, key: string): string | null {
  const given = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return given.key === key && typeof given.css === 'string' ? given.css : null;
}

/**
 * An element of the head as markup for the parser (`document.write`): `name` with `attributes`, each value written as
 * an attribute's, and an empty attribute where the value is ''.
 */
export function markupOf(name: string, attributes: Record<string, string>): string {
  var out = '<' + name;
  for (var attribute in attributes) out += ' ' + attribute + (attributes[attribute] === '' ? '' : '="' + attributes[attribute].replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"');
  return out + (name === 'script' ? '></script>' : '>');
}

/** The reader's theme's stylesheet put in place: one `<style>` at the end of the head, named by its key, in the place of any look's sheet before it. */
export function placeSheet(css: string, key: string, id: string): void {
  var style = document.getElementById(id);
  if (!style || style.localName !== 'style') {
    var made = document.createElement('style');
    made.id = id;
    if (style) style.replaceWith(made);
    else document.head.appendChild(made);
    style = made;
  }
  if (style.getAttribute('data-key') !== key) {
    style.textContent = css;
    style.setAttribute('data-key', key);
  }
}

/** What the address asks for (`?look=&mode=&contrast=`), or null where it names none of the three. */
export function sharedFrom(search: string): Record<string, string> | null {
  const params = new URLSearchParams(search);
  const asked: Record<string, string> = {};
  let any = false;
  for (const name of ['look', 'mode', 'contrast']) {
    const value = params.get(name);
    if (value !== null) {
      asked[name] = value;
      any = true;
    }
  }
  return any ? asked : null;
}

/** The scheme drawn: the one chosen, or the device's while the mode is the device's. */
export function schemeOf(mode: Mode, deviceDark: boolean): Scheme {
  return mode === 'light' || mode === 'dark' ? mode : deviceDark ? 'dark' : 'light';
}

/** The attributes of `<html>` for an appearance; null takes one away. */
export function attributesOf(appearance: Appearance, deviceDark: boolean, names: { theme: string; tanreiTheme: string; mode: string; contrast: string; look: string }): Record<string, string | null> {
  const scheme = appearance.mode === 'light' || appearance.mode === 'dark' ? appearance.mode : deviceDark ? 'dark' : 'light';
  const out: Record<string, string | null> = {};
  out[names.theme] = scheme;
  out[names.tanreiTheme] = scheme;
  out[names.mode] = appearance.mode;
  out[names.contrast] = appearance.contrast === 'standard' ? null : appearance.contrast;
  out[names.look] = appearance.look;
  return out;
}

/**
 * A gallery example's stylesheet linked at the end of the head as the look's sheet (`id`), on a page drawn already (a
 * look the reader chooses). `done` is called once: with true at once where that link is the look's sheet already, else
 * once it has loaded — the look's sheet before it taken away then, so that the page is never drawn in neither — and
 * with false where it could not be loaded (the link is taken away).
 */
export function linkSheet(href: string, id: string, done: (loaded: boolean) => void): void {
  const before = document.getElementById(id);
  if (before && before.localName === 'link' && before.getAttribute('href') === href) {
    done(true);
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  // Every look's link is marked, the one still loading too: a look chosen meanwhile takes them all away.
  link.setAttribute('data-docs-look-sheet', '');
  link.addEventListener('load', () => {
    // A link taken away meanwhile (another look was chosen) is no look's sheet.
    if (!link.isConnected) return;
    const held = document.getElementById(id);
    if (held && held !== link) held.remove();
    link.id = id;
    done(true);
  });
  link.addEventListener('error', () => {
    if (!link.isConnected) return;
    link.remove();
    done(false);
  });
  // Named the look's sheet at once where it is the only one; beside another, once it has taken that one's place.
  if (!before) link.id = id;
  document.head.appendChild(link);
}

/** What the head's script and the module are told: the looks and the names. */
export interface BootConfig {
  key: string;
  /** The event sent on `document` when the head's script changes the appearance shown (a look that could not be had). */
  event: string;
  /**
   * Every look that is a shipped system, the default first, with the address of the stylesheet that draws it over the
   * default system's on the root (lib/look-sheets.mjs) — null for the default, which every page holds already.
   */
  looks: Record<string, string | null>;
  defaultLook: string;
  names: { theme: string; tanreiTheme: string; mode: string; contrast: string; look: string };
  shared: string;
  /** The look's stylesheet: its element's id, and the root's mark where it could not be had. */
  sheet: { id: string; late: string };
  /**
   * The reader's own theme: where it is kept, its mark on the root, where its stylesheet is kept, the build that
   * computes it, and the worker's script that does (its address, null where the build does not name it; its element's
   * id in the head; and the event it sends that element there, @tanrei/studio's `PAGE_SHEETS_EVENT`).
   */
  custom: { key: string; look: string; available: string; build: string; sheet: string; worker: string | null; script: string; event: string };
}

/**
 * The configuration of a site whose shipped systems are `looks`, the first the default. `build` names what a theme's
 * stylesheet is computed from (lib/sheet-key.mjs): a sheet that another build computed is not used. `worker` is the
 * address of the script of the worker that computes it (lib/sheet-worker.mjs), or null. `sheets` is the address of
 * each other system's stylesheet, by id (`virtual:tanrei-docs/looks`).
 */
export const bootConfig = (looks: string[], build = '', worker: string | null = null, sheets: Readonly<Record<string, string>> = {}): BootConfig => ({
  key: APPEARANCE_KEY,
  event: APPEARANCE_EVENT,
  looks: Object.fromEntries(looks.map((look, at) => [look, at === 0 ? null : (sheets[look] ?? null)])),
  defaultLook: looks[0] ?? '',
  names: { theme: THEME_ATTR, tanreiTheme: TANREI_THEME_ATTR, mode: MODE_ATTR, contrast: CONTRAST_ATTR, look: LOOK_ATTR },
  shared: SHARED_ATTR,
  sheet: { id: LOOK_SHEET_ID, late: LATE_ATTR },
  custom: { key: CUSTOM_KEY, look: CUSTOM_LOOK, available: CUSTOM_ATTR, build, sheet: SHEET_KEY, worker, script: SHEET_SCRIPT_ID, event: PAGE_SHEETS_EVENT },
});

/** Where a theme's stylesheet is kept: under the build's key and the layer's hash. */
export const sheetKey = (build: string, hash: string) => `${build}:${hash}`;

/**
 * The script of every page's head: before the first paint it shows the appearance the address shares, over the
 * stored one, else the stored one, else the default, and puts the look's stylesheet in. Storage that is blocked or
 * throws is a reader who has chosen nothing.
 *
 * The look's stylesheet is written into the document where the script stands (`document.write`), for the parser to
 * read as it reads the rest of the head: in every engine, the page is not drawn without a stylesheet the parser puts
 * in the head (on the site's page WebKit shows its view's grey once it has waited about 5 s: the top of this file says
 * what was measured), and a script it puts there holds the parser until it has run. Under a gallery example, its
 * sheet's `<link>`. Under the reader's own theme, its sheet from storage, at once; where storage holds none for this
 * build and theme, the worker's script, as a classic script: run by the parser, it gives its element the page sheet
 * (`PAGE_SHEETS_EVENT`), which computes the theme's sheet in the microtasks that follow it — before the parser reads
 * the body — and storage keeps it for the next page. A sheet that cannot be had (its file does not load, the theme
 * cannot be computed, or the build names no worker's script, as under `astro dev`) leaves the page in the default
 * system, and the change of look is announced as any other is (`docs-appearance`): the header then says what is drawn.
 */
export function appearanceBootstrap(config: BootConfig): string {
  return `(function(c){var normalize=${normalize},sharedFrom=${sharedFrom},attributesOf=${attributesOf},customOf=${customOf},keptSheetOf=${keptSheetOf},placeSheet=${placeSheet},markupOf=${markupOf};var looks=Object.keys(c.looks),stored=null,custom=null;try{stored=JSON.parse(localStorage.getItem(c.key)||'null')}catch(e){}try{custom=customOf(JSON.parse(localStorage.getItem(c.custom.key)||'null'))}catch(e){}var asked=sharedFrom(location.search),given=stored&&typeof stored==='object'?stored:{},merged={};for(var k in given)merged[k]=given[k];if(asked)for(var a in asked)merged[a]=asked[a];var shown=normalize(merged,looks,c.defaultLook,!!custom),root=document.documentElement,attrs=attributesOf(shown,matchMedia('(prefers-color-scheme: dark)').matches,c.names);for(var n in attrs){if(attrs[n]===null)root.removeAttribute(n);else root.setAttribute(n,attrs[n])}if(asked)root.setAttribute(c.shared,'');if(custom)root.setAttribute(c.custom.available,'');var late=function(){if(root.getAttribute(c.names.look)!==shown.look)return;root.setAttribute(c.names.look,c.defaultLook);root.setAttribute(c.sheet.late,shown.look);document.dispatchEvent(new CustomEvent(c.event,{detail:{appearance:{mode:shown.mode,contrast:shown.contrast,look:c.defaultLook},shared:!!asked}}))},href=c.looks[shown.look];if(href){document.write(markupOf('link',{rel:'stylesheet',href:href,id:c.sheet.id,'data-docs-look-sheet':''}));var link=document.getElementById(c.sheet.id);if(link)link.addEventListener('error',function(){if(!link.isConnected)return;link.remove();late()})}if(custom&&shown.look===c.custom.look){var key=c.custom.build+':'+custom.hash,css=null;try{css=keptSheetOf(JSON.parse(localStorage.getItem(c.custom.sheet)||'null'),key)}catch(e){}if(css!==null)placeSheet(css,key,c.sheet.id);else if(!c.custom.worker)late();else{document.write(markupOf('script',{src:c.custom.worker,id:c.custom.script}));var script=document.getElementById(c.custom.script),had=false,failed=function(why){console.warn('[docs] The stylesheet of the theme this browser keeps could not be computed ('+why+'): the page is drawn in the default system.');late()};if(!script)late();else{script.addEventListener(c.custom.event,function(event){had=true;event.detail.pageSheet(custom.layer).then(function(made){if(root.getAttribute(c.names.look)!==c.custom.look)return;placeSheet(made,key,c.sheet.id);try{localStorage.setItem(c.custom.sheet,JSON.stringify({key:key,css:made}))}catch(e){}},function(error){failed(error&&error.message||String(error))})});script.addEventListener('load',function(){if(!had)failed('its script gave no page sheet')});script.addEventListener('error',function(){failed('its script did not load')})}}}})(${JSON.stringify(config)})`;
}

/**
 * The script of a document that stands outside the site's frame (Theme Studio's page): the scheme
 * the reader forced, and the contrast, on its root as Tanrei's tokens read them. The device's mode writes no scheme:
 * the tokens follow the device there by themselves. Its own chrome stays in the default system, whatever the look.
 */
export const standaloneBootstrap = `(function(key){var normalize=${normalize},a;try{a=normalize(JSON.parse(localStorage.getItem(key)||'null'),[],'')}catch(e){a=normalize(null,[],'')}var root=document.documentElement;if(a.mode!=='system')root.setAttribute(${JSON.stringify(TANREI_THEME_ATTR)},a.mode);if(a.contrast!=='standard')root.setAttribute(${JSON.stringify(CONTRAST_ATTR)},a.contrast)})(${JSON.stringify(APPEARANCE_KEY)})`;

/** The address of `href` showing `appearance` (`?look=&mode=&contrast=`, any other part of the address kept). */
export function linkTo(href: string, appearance: Appearance): string {
  const url = new URL(href);
  url.searchParams.set(PARAMS.look, appearance.look);
  url.searchParams.set(PARAMS.mode, appearance.mode);
  url.searchParams.set(PARAMS.contrast, appearance.contrast);
  return url.href;
}

/** `href` without the appearance's names. */
export function withoutShared(href: string): string {
  const url = new URL(href);
  for (const name of Object.values(PARAMS)) url.searchParams.delete(name);
  return url.href;
}

// ── In the browser ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The holder of what the head's script was told of, on the page (the Appearance panel, components/frame/Appearance.astro). */
const holder = () => (typeof document !== 'undefined' ? document.querySelector<HTMLElement>('[data-docs-looks]') : null);

/** The looks that are shipped systems, the default first. */
const looksOnPage = (): string[] => holder()?.dataset.docsLooks?.split(' ').filter(Boolean) ?? [];

/** The address of each gallery example's stylesheet, by look (lib/look-sheets.mjs). */
const sheetsOnPage = (): Record<string, string> => {
  try {
    const sheets = JSON.parse(holder()?.dataset.docsLookSheets ?? '{}');
    return sheets && typeof sheets === 'object' ? sheets : {};
  } catch {
    return {};
  }
};

const deviceDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** The reader's own theme this browser keeps, or null. */
export function keptCustom(): { hash: string } | null {
  try {
    return customOf(JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

function readStored(looks: string[]): Appearance {
  let stored: unknown = null;
  try {
    stored = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? 'null');
  } catch {}
  return normalize(stored, looks, looks[0] ?? '', keptCustom() !== null);
}

/** The appearance shown now, read from `<html>` (the head's script wrote it). */
export function shownAppearance(): Appearance {
  const root = document.documentElement;
  const looks = looksOnPage();
  const look = root.getAttribute(LOOK_ATTR);
  return normalize({ mode: root.getAttribute(MODE_ATTR), contrast: root.getAttribute(CONTRAST_ATTR) ?? 'standard', look }, looks.length ? looks : [look ?? ''], looks[0] ?? '', look === CUSTOM_LOOK);
}

/** The look that came too late for this page (`LATE_ATTR`), drawn in the default system: null on any other page. */
export const lateLook = (): string | null => document.documentElement.getAttribute(LATE_ATTR);

/** The appearance the reader asked for: the one shown, with the look that came too late for this page in its place. */
function chosenAppearance(): Appearance {
  const shown = shownAppearance();
  const late = lateLook();
  return late ? { ...shown, look: late } : shown;
}

/** Whether the page shows the appearance its address shares. */
export const isShared = () => document.documentElement.hasAttribute(SHARED_ATTR);

/** Each choice of the reader's own theme the page has, and where it stands. */
const customChoices = new Map<Element, Element>();
/**
 * The choices of the reader's own theme (`[data-docs-look-custom]`: the Appearance panel's item, the index's option)
 * in their place while this browser keeps a theme, and out of the document while it keeps none: a list counts what it
 * holds, and offers only what can be chosen.
 */
export function placeCustomChoices(): void {
  const kept = document.documentElement.hasAttribute(CUSTOM_ATTR);
  for (const choice of document.querySelectorAll('[data-docs-look-custom]')) if (!customChoices.has(choice) && choice.parentElement) customChoices.set(choice, choice.parentElement);
  for (const [choice, parent] of customChoices) {
    if (kept && !choice.isConnected) parent.append(choice);
    else if (!kept && choice.isConnected) choice.remove();
  }
}

/** The reader's theme's stylesheet, put in place once it is in (lib/custom-theme.ts, loaded when it is first needed). */
const drawCustom = () => import('./custom-theme').then((module) => module.showCustomSheet());

/** Says that the root's tokens changed: the look's sheet is in, another took its place, or it was taken away. */
const announceSheet = () => document.dispatchEvent(new CustomEvent(LOOK_SHEET_EVENT));

/** Says that the appearance shown changed: what `<html>` says now. */
const announce = (shared: boolean) => document.dispatchEvent(new CustomEvent<AppearanceDetail>(APPEARANCE_EVENT, { detail: { appearance: shownAppearance(), shared } }));

/**
 * The look's stylesheet in place, the one way for every look: a gallery example's linked — the one before it kept
 * until it has loaded, so that the page is never drawn in neither — the reader's own theme's put in by
 * lib/custom-theme.ts, and none for the default system, whose tokens are the root's. `late` is the look that could not
 * be had for this page, which it goes on drawing in the default system (`look`), or null.
 */
function showLook(look: string, late: string | null): void {
  const root = document.documentElement;
  const custom = keptCustom();
  root.toggleAttribute(CUSTOM_ATTR, custom !== null);
  if (late) root.setAttribute(LATE_ATTR, late);
  else root.removeAttribute(LATE_ATTR);
  const href = sheetsOnPage()[look];
  // A link still loading for another look is no longer asked for.
  for (const link of document.querySelectorAll('link[data-docs-look-sheet]')) if (link.id !== LOOK_SHEET_ID && link.getAttribute('href') !== href) link.remove();
  const current = document.getElementById(LOOK_SHEET_ID);
  if (custom && look === CUSTOM_LOOK) {
    void drawCustom();
    return;
  }
  if (href) {
    if (current?.localName === 'link' && current.getAttribute('href') === href) return;
    linkSheet(href, LOOK_SHEET_ID, (loaded) => {
      if (loaded) return announceSheet();
      console.warn(`[docs] The stylesheet of ${look} could not be loaded: the page is drawn in the default system.`);
      if (root.getAttribute(LOOK_ATTR) !== look) return;
      document.getElementById(LOOK_SHEET_ID)?.remove();
      root.setAttribute(LOOK_ATTR, looksOnPage()[0] ?? '');
      root.setAttribute(LATE_ATTR, look);
      announceSheet();
      announce(isShared());
    });
    return;
  }
  for (const link of document.querySelectorAll('link[data-docs-look-sheet]')) link.remove();
  if (current) {
    current.remove();
    announceSheet();
  }
}

/**
 * The appearance `chosen` shown. A look that came too late for this page stays drawn in the default system while it is
 * still the one chosen, unless `apply`: only the reader's own choice of it puts its sheet in on this page — a sheet put
 * in by itself would move everything drawn.
 */
function show(chosen: Appearance, shared: boolean, apply: boolean): void {
  const root = document.documentElement;
  const before = shownAppearance();
  const lateBefore = lateLook();
  const scheme = root.getAttribute(THEME_ATTR);
  const late = !apply && lateBefore !== null && chosen.look === lateBefore ? lateBefore : null;
  const appearance = late ? { ...chosen, look: looksOnPage()[0] ?? chosen.look } : chosen;
  for (const [name, value] of Object.entries(attributesOf(appearance, deviceDark(), bootConfig([]).names))) {
    if (value === null) root.removeAttribute(name);
    else if (root.getAttribute(name) !== value) root.setAttribute(name, value);
  }
  root.toggleAttribute(SHARED_ATTR, shared);
  showLook(appearance.look, late);
  const changed = before.mode !== appearance.mode || before.contrast !== appearance.contrast || before.look !== appearance.look || lateBefore !== late || scheme !== root.getAttribute(THEME_ATTR);
  if (changed) announce(shared);
}

/**
 * The reader changes the appearance: what they chose before with `change` over it is kept, shown and announced. A page
 * that showed a shared appearance shows the reader's own from here on, and its address loses the shared names. On a
 * page whose look came too late, that look is still the one kept, and is put in only where `change` chooses it.
 */
export function setAppearance(change: Partial<Appearance>): Appearance {
  const looks = looksOnPage();
  const next = normalize({ ...chosenAppearance(), ...change }, looks, looks[0] ?? '', keptCustom() !== null);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
  } catch {}
  if (isShared()) history.replaceState(history.state, '', withoutShared(location.href));
  show(next, false, change.look !== undefined);
  return next;
}

/** The reader keeps the shared appearance as their own. */
export const keepShared = () => setAppearance({});

/**
 * The reader asks for the look that came too late for this page on this page: its sheet put in now, as a choice of it
 * in the panel would. A shared appearance stays the address's, and nothing is kept.
 */
export function applyLate(): void {
  const look = lateLook();
  if (!look) return;
  if (isShared()) show({ ...shownAppearance(), look }, true, true);
  else setAppearance({ look });
}

/** Calls `listener` with the appearance whenever it changes. */
export function onAppearance(listener: (detail: AppearanceDetail) => void): void {
  document.addEventListener(APPEARANCE_EVENT, (event) => listener((event as CustomEvent<AppearanceDetail>).detail));
}

if (typeof document !== 'undefined' && typeof matchMedia === 'function') {
  // The device's scheme, while the mode is the device's.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const chosen = chosenAppearance();
    if (chosen.mode === 'system') show(chosen, isShared(), false);
  });
  // A choice made in another tab of the site, or a theme Theme Studio gave the docs there; a page that shows a shared
  // appearance keeps showing it.
  addEventListener('storage', (event) => {
    if (event.key !== APPEARANCE_KEY && event.key !== CUSTOM_KEY && event.key !== null) return;
    if (isShared()) {
      document.documentElement.toggleAttribute(CUSTOM_ATTR, keptCustom() !== null);
      return;
    }
    show(readStored(looksOnPage()), false, false);
  });
  // The reader's theme, where the head's script found it the look: its stylesheet is in already, from storage or
  // computed before the body was read. Where it could not be had there (`LATE_ATTR`), it is computed in the worker and
  // kept for the next page.
  if (document.documentElement.getAttribute(LOOK_ATTR) === CUSTOM_LOOK || document.documentElement.getAttribute(LATE_ATTR) === CUSTOM_LOOK) void drawCustom();
}
