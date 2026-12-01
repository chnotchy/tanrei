// What the gallery of fixtures does in the browser (components/fixtures/FixtureGallery.astro): drawing each fixture of
// the page from the web package's document of it when its stage comes near the view (the frame says so,
// lib/example.ts `whenNear`), and the document's step in script for it; each stage's width handle; its scheme;
// opening a fixture drawn closed (from its stage's action, or a modal one from the button in its stage, over the page);
// writing each window's document when the window comes near the view and emptying it
// when it is far from it, drawing it again, and its scale where it is wider than the column. A stage is placed and
// sized by its stylesheet before any of this runs; nothing here moves anything that is already drawn. The frame's own
// actions — the code, its copy, the direction — are the frame's (lib/example.ts).
import { RESIZE_EVENT, resizeHandle } from './resize-handle';
import { CONTRAST_ATTR, LOOK_SHEET_EVENT, LOOK_SHEET_ID, THEME_ATTR } from './appearance';
import { followPageContrast, pageContrast } from './control-height-scope';
import { whenNear } from './example';
import { SUBJECT_ATTR } from './omitted-elements';
import { LEAST } from './stage-least';
import windowSheet from '../styles/fixture-window.css?url';

/** The width a stage can give its canvas: the stage's box (as wide as the column), less its padding. */
function room(canvas: HTMLElement): number {
  const box = canvas.parentElement ?? canvas;
  const style = getComputedStyle(box);
  return Math.max(LEAST, box.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd));
}

/** The style rules of the component's staging (the gallery's scoped stylesheet), those in a group rule included. */
function stagingRules(): CSSStyleRule[] {
  const sheet = document.querySelector<HTMLStyleElement>('style[data-fixture-staging]')?.sheet;
  const found: CSSStyleRule[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) found.push(rule);
      if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules);
    }
  };
  if (sheet) walk(sheet.cssRules);
  return found;
}

const matches = (element: Element, selector: string) => {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/** What the staging makes as wide as a layout: `laidOutBy`. */
interface Layout {
  sized: HTMLElement;
  width: number;
}

/**
 * What the staging makes as wide as a layout, in a drawn stage: the fixture's element, or else the stage, where a rule
 * of the staging that matches it gives it a width in pixels (`.stage > tanrei-text-field { inline-size: 280px }`, a
 * table's stage 752 wide). Nothing where the fixture is as wide as what it draws (a Button). Where both have a width,
 * the stage is the layout when it is the wider (a popover's 480 stage around an anchor 240 wide). Whether the stage
 * stands for an area of a window is read when the site is built, from the same rule (lib/stage-area.ts), and its canvas
 * says so (`areaOf`).
 */
function laidOutBy(stage: Element): Layout | undefined {
  const widthOf = (rule: CSSStyleRule) => rule.style.getPropertyValue('inline-size') || rule.style.getPropertyValue('width');
  const inPixels = (value: string) => /^[\d.]+px$/.test(value);
  const rules = stagingRules().filter((rule) => inPixels(widthOf(rule)));
  const sized = [stage.firstElementChild, stage].flatMap((element) => {
    // The last rule that matches is the one in effect, as their order in the staging says.
    const rule = element instanceof HTMLElement ? rules.findLast((each) => matches(element, each.selectorText)) : undefined;
    return rule ? [{ sized: element as HTMLElement, width: parseFloat(widthOf(rule)) }] : [];
  });
  const [own, ofStage] = sized.length === 2 ? sized : [sized[0], undefined];
  return ofStage && own && ofStage.width > own.width ? ofStage : own;
}

/**
 * The inline stages, fitted to their rows by one observer: it is told of every stage drawn or resized in a frame at
 * once (a stage is fitted when it is first observed, before it is painted), reads the room of each, and only then
 * writes their widths. A stage that read the layout after the one before it had written a width would lay the whole
 * page out again: drawing the stages near the view as the reader scrolled did that for every stage, and spent most of
 * its time on it on a page of hundreds (the Field's has 368).
 */
const fitters = new Map<Element, () => () => void>();
/** What each row asks of its stage once it has settled after a change of its width (`fitStage`). */
const askers = new Map<Element, (width: number) => void>();
const rows = new ResizeObserver((entries) => {
  const writes = entries.flatMap((entry) => fitters.get(entry.target)?.() ?? []);
  for (const write of writes) write();
  // The width each row was told of, read from the observer: nothing is read from the layout after the writes.
  for (const entry of entries) askers.get(entry.target)?.(entry.contentRect.width);
});

/** The property the canvas scales its stage by (`zoom`, components/fixtures/FixtureGallery.astro). */
const SCALE = '--docs-stage-scale';

/**
 * The width a stage that stands for an area of a window is laid out at, padding and border included, as the build read
 * it from the staging (lib/stage-area.ts) and wrote it on its canvas; nothing for any other stage.
 */
function areaOf(canvas: HTMLElement): number | undefined {
  if (!canvas.hasAttribute('data-stage-area')) return undefined;
  return parseFloat(canvas.style.getPropertyValue('--docs-stage-area-width')) || undefined;
}

/**
 * Whether what a stage draws reaches past it sideways, laid out as it is: a calendar 336 wide in a stage that is
 * narrower, a menu's open submenus beside it. Its scrollable overflow, which holds every box it draws that its
 * component does not clip (a carousel's track, a code block's long line, a tab row that scrolls are clipped by their
 * own component, and are not this), on the side its text runs to.
 */
const reachesPast = (stage: HTMLElement) => stage.scrollWidth > stage.clientWidth + 1;

/**
 * A stage drawn in the page, fitted to its row. Its fixture is laid out at the row's width where the row is narrower
 * than its baseline — a layout wider than the column is laid out at the column's width, as a product's is — and the
 * handle, where it has one, sets the width the reader wants, which the stage keeps for as long as the row has room.
 *
 * Except where that would draw it otherwise than its baseline: a stage that stands for an area of a window (`area`, the
 * width the build read it is laid out at: `areaOf`), and one whose drawing, laid out at the row's width, reaches past
 * it (`reachesPast`). Each is drawn as a window is: laid out at its baseline's width (the area's, else the width the
 * staging gives it, else its baseline picture's), or the handle's, and scaled down to the row (`zoom`, so that the
 * canvas holds the room it is drawn in). An area is scaled from the start (`drawFixture`); a stage is known to reach
 * past its row only once it is drawn. Once scaled it stays so: laid out at its baseline's width, it no longer shows
 * whether the row's would do.
 */
function fitStage(canvas: HTMLElement, stage: HTMLElement, layout: Layout | undefined, handle: HTMLElement | null, area: number | undefined) {
  const reserve = parseFloat(canvas.style.getPropertyValue('--docs-stage-reserve-inline')) || 0;
  const natural = layout?.width;
  let wanted = natural;
  let scaled = area !== undefined;
  // What the canvas draws around the sized element, in the sized element's own terms: the stage's padding and border
  // where the fixture's element is sized; where the stage is, its padding unless its width holds it (`border-box`).
  const around = () => {
    if (!layout) return 0;
    const box = getComputedStyle(stage);
    const edges = parseFloat(box.paddingLeft) + parseFloat(box.paddingRight) + parseFloat(box.borderLeftWidth) + parseFloat(box.borderRightWidth);
    return layout.sized === stage ? (box.boxSizing === 'border-box' ? 0 : edges) : edges;
  };
  // The width a scaled stage is laid out at, its padding and border included: its baseline's, or the handle's.
  let laid: number | undefined;
  const baseline = () => area ?? (natural !== undefined ? natural + around() : reserve);
  // Reads the layout and returns the write it calls for: the observer of rows reads every stage it is told of before it
  // writes any.
  const fit = () => {
    const free = room(canvas);
    if (scaled) {
      const width = Math.max(LEAST, laid ?? baseline());
      const scale = Math.min(1, free / width);
      // The stage's own width, in its own box: its padding and border left out where its width does not hold them.
      const box = getComputedStyle(stage);
      const edges = box.boxSizing === 'border-box' ? 0 : parseFloat(box.paddingLeft) + parseFloat(box.paddingRight) + parseFloat(box.borderLeftWidth) + parseFloat(box.borderRightWidth);
      const next = `${width - edges}px`;
      return () => {
        if (layout && layout.sized !== stage && layout.sized.style.inlineSize) layout.sized.style.inlineSize = '';
        if (stage.style.inlineSize !== next) stage.style.inlineSize = next;
        canvas.style.setProperty(SCALE, scale < 1 ? String(scale) : '');
      };
    }
    if (!layout || natural === undefined || wanted === undefined) return () => {};
    const width = Math.max(LEAST - around(), Math.min(wanted, free - around()));
    const next = Math.abs(width - natural) < 0.5 ? '' : `${width}px`;
    return () => {
      if (layout.sized.style.inlineSize !== next) layout.sized.style.inlineSize = next;
    };
  };
  if (handle && layout) {
    resizeHandle(handle, {
      value: () => (scaled ? Math.max(LEAST, laid ?? baseline()) : canvas.getBoundingClientRect().width),
      min: () => LEAST,
      max: () => (scaled ? Math.max(baseline(), room(canvas)) : room(canvas)),
    });
    handle.addEventListener(RESIZE_EVENT, (event) => {
      const value = (event as CustomEvent<{ value: number }>).detail.value;
      if (scaled) laid = value;
      else wanted = value - around();
      fit()();
    });
  } else handle?.remove();
  const row = canvas.parentElement ?? canvas;
  fitters.set(row, fit);
  // Whether what it draws reaches past it is asked once it has settled, as it is drawn and each time its row's width
  // changes: not before its elements are defined (their markup is laid out as text, wider than any of them draws), nor
  // before its faces have loaded and a component has had the frames it takes to fit itself to its width (asked as soon
  // as they were defined, every Tabs fixture at 390 wide read as reaching past its stage, and none does). The canvas
  // carries `data-fitting` while it is being asked: whatever reads the stage as drawn waits for it.
  let asked = 0;
  const ask = async () => {
    const turn = ++asked;
    canvas.setAttribute('data-fitting', '');
    try {
      await settled(stage);
      if (turn !== asked || scaled || !reachesPast(stage)) return;
      scaled = true;
      fit()();
    } finally {
      if (turn === asked) canvas.removeAttribute('data-fitting');
    }
  };
  let width: number | undefined;
  askers.set(row, (now) => {
    if (now === width) return;
    width = now;
    void ask();
  });
  // Observed once its fitter and its asker are both set: the observer tells of it at once, and fits and asks it then.
  rows.observe(row);
}

/** How many frames a stage is left to settle in before what it draws is asked. */
const SETTLE_FRAMES = 3;

/** Once every element a stage holds is defined and has drawn itself, its faces are loaded, and it has had its frames to settle. */
async function settled(stage: HTMLElement) {
  const tags = new Set([...stage.querySelectorAll(':not(:defined)')].map((element) => element.localName));
  await Promise.all([...tags].map((tag) => customElements.whenDefined(tag)));
  await Promise.all([...stage.querySelectorAll('*')].map((element) => (element as Element & { updateComplete?: Promise<unknown> }).updateComplete));
  await document.fonts.ready;
  for (let frame = 0; frame < SETTLE_FRAMES; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
}


// ── Windows ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** How near the view a window's document is written: within half a window of it, as a frame is drawn (lib/example.ts). */
const NEAR_WINDOW = '50% 0px';
/** How far from the view a window's document is emptied: three windows away. */
const FAR_WINDOW = '300% 0px';

/** The mark of a window's root while it draws: `HELD` of lib/fixture-window.ts, which this script does not import (it is that module's own chunk, loaded by its address). */
const HELD = 'data-docs-held';

/** What every window of a gallery writes into its document besides its stage (the gallery's data, `windowScript`). */
interface WindowData {
  staging: string;
  page: boolean;
}

/**
 * The page's look's stylesheet as a window's document takes it, on its root as the page has it: a gallery example's
 * address, or the reader's own theme's text; nothing under the default system (lib/appearance.ts, `LOOK_SHEET_ID`).
 */
function lookSheet(): { href?: string; css?: string } {
  const sheet = document.getElementById(LOOK_SHEET_ID);
  if (sheet instanceof HTMLLinkElement) return { href: sheet.getAttribute('href') ?? undefined };
  if (sheet instanceof HTMLStyleElement) return { css: sheet.textContent ?? '' };
  return {};
}
const inStyle = (css: string) => css.replaceAll('</style', '<\\/style');

let module: Promise<string> | undefined;
/** The address of the module a window's document runs (lib/fixture-window.ts), asked for once. */
const windowModule = () => (module ??= import('./fixture-window').then((loaded) => loaded.windowModule));

const attribute = (name: string, value: string | null | undefined) => (value ? ` ${name}="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"` : '');

/** What a window's document is drawn in: the stage's scheme, the page's contrast and look's stylesheet, the stage's direction. */
interface Look {
  theme: 'light' | 'dark';
  contrast?: string;
  sheet: { href?: string; css?: string };
  dir?: string;
}

/** The look's stylesheet in a window's document, marked so that it is replaced when the page's look changes. */
const lookSheetMarkup = ({ href, css }: Look['sheet']) => (href ? `<link rel="stylesheet" data-docs-look${attribute('href', href)}>` : css !== undefined ? `<style data-docs-look>${inStyle(css)}</style>` : '');

/**
 * A window's document: the fixture's stage, alone, with the component's staging, the stylesheets every page of the site
 * draws a fixture with (styles/fixture-window.css), the page's look's over them, and the module that defines its
 * elements. Its root names the component as its page's frame does (`data-docs-subject`), so that a component the
 * default system does not have is defined in the window of its own fixtures (lib/omitted-elements.ts). It holds no
 * inline script: a document written into a frame (`srcdoc`) keeps the page's policy, which runs only the inline
 * scripts the page itself holds.
 */
function windowDocument(html: string, data: WindowData, look: Look, script: string, subject: string | undefined): string {
  const holder = data.page ? 'div' : 'main';
  return (
    `<!doctype html><html lang="en" ${HELD}${attribute('dir', look.dir)}${attribute('data-tanrei-theme', look.theme)}${attribute('data-tanrei-contrast', look.contrast)}${attribute(SUBJECT_ATTR, subject)}>` +
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<link rel="stylesheet"${attribute('href', windowSheet)}>${lookSheetMarkup(look.sheet)}` +
    `<style>${inStyle(data.staging)}</style></head>` +
    `<body><${holder} class="stages">${html}</${holder}><script type="module"${attribute('src', script)}></script></body></html>`
  );
}

interface WindowStage {
  stage: HTMLElement;
  box: HTMLElement;
  canvas: HTMLElement;
  frame: HTMLIFrameElement;
  /** Its document is wanted: the window is near the view. */
  wanted: boolean;
  /** It holds its fixture's document, or is being given it. */
  written: boolean;
  /** Its document is being written, loaded or defined: it is emptied, if it is no longer wanted, once it is drawn. */
  busy: boolean;
}
const windows = new Map<Element, WindowStage>();

/** The document a window draws now, where it holds its fixture (not the empty one of a frame without one). */
const drawnDocument = (frame: HTMLIFrameElement) => {
  const doc = frame.contentDocument;
  return doc?.querySelector('body > .stages > .stage') ? doc : null;
};

/**
 * The look a window's document is drawn in now. Its direction is the stage's as the page draws it: the page's, or the
 * one the frame's action turned the stage to. A window is a document of its own, which inherits nothing from the page,
 * so its root is given that direction, as an inline stage inherits it; a fixture that names a direction keeps it on its
 * own stage (`dir` on `.stage`).
 */
function lookOf(win: WindowStage): Look {
  const held = stageSchemes.get(win.box);
  return {
    theme: held ? schemeOf(held) : pageScheme(),
    contrast: document.documentElement.dataset.tanreiContrast,
    sheet: lookSheet(),
    dir: getComputedStyle(win.box).direction,
  };
}

/** Gives a drawn window's document the page's look and the stage's direction, as they are now (a reader chose another look, turned the stage). */
function drawLook(win: WindowStage) {
  const doc = drawnDocument(win.frame);
  if (!doc) return;
  const { sheet, dir } = lookOf(win);
  const root = doc.documentElement;
  if (dir) root.setAttribute('dir', dir);
  else root.removeAttribute('dir');
  const held = doc.head.querySelector<HTMLElement>('[data-docs-look]');
  const same = held ? (held instanceof doc.defaultView!.HTMLLinkElement ? held.getAttribute('href') === sheet.href : sheet.css !== undefined && held.textContent === sheet.css) : sheet.href === undefined && sheet.css === undefined;
  if (same) return;
  held?.remove();
  // After the window's own stylesheet, before the staging: where the page's document has it.
  doc.head.querySelector('link[rel="stylesheet"]')?.insertAdjacentHTML('afterend', lookSheetMarkup(sheet));
}

/**
 * Writes a window's document. A presented fixture takes focus when it opens (a modal dialog moves it in), and a window
 * that took it would scroll the page to itself as the reader scrolls past it: while the document draws, its root is
 * held (`HELD`), and its module gives the page back its focus and its scroll after each open and each focus
 * (lib/fixture-window.ts); the frame is `inert`, so that Tab does not go into it. Both are let go once what it draws
 * has opened.
 */
function writeWindow(win: WindowStage, again = false) {
  win.wanted = true;
  // A window left before it was drawn, and come back to, keeps the document it is drawing.
  if (win.written && !again) return;
  win.written = true;
  const gallery = win.stage.closest<HTMLElement>('[data-fixture-gallery]');
  const html = gallery ? drawingsOf(gallery)[win.stage.dataset.fixtureId ?? ''] : undefined;
  const data = gallery ? windowDataOf(gallery) : undefined;
  if (!html || !data) return;
  void windowModule().then((script) => {
    if (!win.wanted || !win.written) return;
    win.busy = true;
    win.frame.setAttribute('inert', '');
    if (win.frame.hasAttribute('srcdoc')) win.frame.removeAttribute('srcdoc');
    win.frame.srcdoc = windowDocument(html, data, lookOf(win), script, gallery?.dataset.component);
  });
}

/**
 * Empties a window far from the view: its document, and every element it defined, is let go. A window still drawing
 * is emptied once it has drawn (`settle`): a document taken away while it loads has the loads of its modules cut off.
 */
function emptyWindow(win: WindowStage) {
  win.wanted = false;
  if (win.busy || !win.written) return;
  win.written = false;
  win.frame.setAttribute('inert', '');
  win.frame.removeAttribute('srcdoc');
}

/** How long a window's elements may take to be defined before the window is taken as drawn without them. */
const DEFINED_WITHIN = 10_000;

/**
 * A window's document has loaded: once its elements are defined and drawn — a modal fixture has opened — it is let go
 * (`HELD`, `inert`), and emptied if it is no longer wanted.
 */
function settle(win: WindowStage, doc: Document, view: Window & typeof globalThis) {
  const elements = [...doc.querySelectorAll('body > .stages *')].filter((element) => element.localName.includes('-'));
  const tags = new Set(elements.map((element) => element.localName));
  // The page's frames and timers: WebKit holds back those of a window out of view.
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const drawn = async () => {
    await Promise.all([...tags].map((tag) => view.customElements.whenDefined(tag)));
    await Promise.all(elements.map((element) => (element as Element & { updateComplete?: Promise<unknown> }).updateComplete));
    await frame();
    await frame();
    await new Promise((resolve) => setTimeout(resolve, 200));
  };
  void Promise.race([drawn(), new Promise((resolve) => setTimeout(resolve, DEFINED_WITHIN))]).then(() => {
    if (win.frame.contentDocument !== doc) return;
    win.busy = false;
    if (!win.wanted) return emptyWindow(win);
    doc.documentElement.removeAttribute(HELD);
    win.frame.removeAttribute('inert');
  });
}

const nearWindows = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const win = windows.get(entry.target);
      if (entry.isIntersecting && win && !win.wanted) writeWindow(win);
    }
  },
  { rootMargin: NEAR_WINDOW },
);
const farWindows = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const win = windows.get(entry.target);
      if (!entry.isIntersecting && win) emptyWindow(win);
    }
  },
  { rootMargin: FAR_WINDOW },
);

/**
 * A window stage: the frame is laid out at the window's width (`--docs-window-width`, which the handle changes, so that
 * what reads the window's width reads the new one) and drawn scaled to the box, which is never wider than the column.
 */
function windowStage(stage: HTMLElement, box: HTMLElement, canvas: HTMLElement, handle: HTMLElement | null) {
  const frame = canvas.querySelector<HTMLIFrameElement>('iframe');
  if (!frame) return;
  const win: WindowStage = { stage, box, canvas, frame, wanted: false, written: false, busy: false };
  windows.set(canvas, win);
  // A fixture that is not presented stands in a frame of its stage's size, read from its baseline. Text set on another
  // machine can take a few pixels more (the baselines are taken on Linux at a device pixel ratio of 2), and a stage's
  // content can reach past the stage the baseline pictures: the frame grows to hold its document, never shrinks below
  // the room it held, and is otherwise left as it was.
  const least = Number(getComputedStyle(canvas).getPropertyValue('--docs-window-height')) || 0;
  frame.addEventListener('load', () => {
    const doc = drawnDocument(frame);
    const view = frame.contentWindow as (Window & typeof globalThis) | null;
    if (!doc || !view) return;
    settle(win, doc, view);
    drawLook(win);
    const held = stageSchemes.get(box);
    if (held) drawScheme(held);
    if (canvas.dataset.fit === undefined) return;
    const fit = () => {
      const root = doc.scrollingElement ?? doc.documentElement;
      canvas.style.setProperty('--docs-window-height', String(Math.max(least, root.scrollHeight)));
    };
    new view.ResizeObserver(fit).observe(doc.body);
    fit();
  });
  // The page's look (the reader's choice in the header, lib/appearance.ts) and the stage's direction (the frame's
  // action) reach its window's document.
  new MutationObserver(() => drawLook(win)).observe(box, { attributes: true, attributeFilter: ['dir'] });
  document.addEventListener(LOOK_SHEET_EVENT, () => drawLook(win));
  nearWindows.observe(canvas);
  farWindows.observe(canvas);
  const width = () => Number(getComputedStyle(canvas).getPropertyValue('--docs-window-width')) || 1;
  const scale = () => canvas.style.setProperty('--docs-window-scale', String(Math.min(1, canvas.getBoundingClientRect().width / width())));
  new ResizeObserver(scale).observe(canvas);
  scale();
  if (!handle) return;
  resizeHandle(handle, { value: width, min: () => LEAST, max: () => Math.max(width(), 1440) });
  handle.addEventListener(RESIZE_EVENT, (event) => {
    canvas.style.setProperty('--docs-window-width', String((event as CustomEvent<{ value: number }>).detail.value));
    scale();
  });
}

// ── Schemes ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The page's scheme: the one the reader's appearance draws on the root (`data-theme`, lib/appearance.ts), else the system's. */
const pageScheme = () => (document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');

/** A stage's scheme: the page's, and every change of it, until the stage's own switch is turned; then the switch's. */
interface StageScheme {
  box: HTMLElement;
  frame: HTMLIFrameElement | null;
  toggle: (HTMLElement & { selected?: boolean }) | null;
  turned: boolean;
}
const stageSchemes = new Map<HTMLElement, StageScheme>();

/** What a stage draws in now. */
const schemeOf = (stage: StageScheme): 'light' | 'dark' => {
  if (!stage.turned) return pageScheme();
  return stage.toggle && (stage.toggle.hasAttribute('selected') || stage.toggle.selected === true) ? 'dark' : 'light';
};

/**
 * Draws a stage in its scheme. A stage in the page inherits the page's scheme: it is marked only where it draws its own
 * surface (dark, or turned). A window is a document of its own, which inherits nothing from the page: its root is
 * given the scheme, and the page's contrast with it (the contrast a live example's switch sets on the page's root).
 */
function drawScheme(stage: StageScheme) {
  const chosen = schemeOf(stage);
  if (stage.turned || chosen === 'dark') stage.box.dataset.tanreiTheme = chosen;
  else delete stage.box.dataset.tanreiTheme;
  if (stage.toggle && !stage.turned) stage.toggle.toggleAttribute('selected', chosen === 'dark');
  const root = stage.frame && drawnDocument(stage.frame)?.documentElement;
  if (!root) return;
  root.dataset.tanreiTheme = chosen;
  const contrast = document.documentElement.dataset.tanreiContrast;
  if (contrast) root.dataset.tanreiContrast = contrast;
  else delete root.dataset.tanreiContrast;
  // A fixture drawn at a control height of its own declares the tokens again on its stage (lib/control-height-scope.ts):
  // in the window's contrast, which is the page's.
  for (const scoped of root.querySelectorAll<HTMLElement>('.stage[data-control-height]')) scoped.dataset.tanreiContrast = pageContrast(root);
}

/** A stage's scheme is held from the start, before its actions are drawn: a window's document is written in it. */
function holdScheme(box: HTMLElement) {
  const stage: StageScheme = { box, frame: box.querySelector<HTMLIFrameElement>('iframe'), toggle: null, turned: false };
  stageSchemes.set(box, stage);
  drawScheme(stage);
}

/** The stage's own switch, once its actions are drawn: it shows the scheme the stage follows, and turning it keeps the stage in its own. */
function scheme(stage: HTMLElement, box: HTMLElement) {
  const held = stageSchemes.get(box);
  const toggle = stage.querySelector<HTMLElement & { selected?: boolean }>('[data-stage-theme]');
  if (!held || !toggle) return;
  held.toggle = toggle;
  toggle.addEventListener('click', () =>
    requestAnimationFrame(() => {
      held.turned = true;
      drawScheme(held);
    }),
  );
  drawScheme(held);
}

// Every change of the page's scheme or contrast reaches every stage that follows it: the reader's appearance
// (lib/appearance.ts) sets `data-theme` and `data-tanrei-contrast` on the root (and follows the device's scheme there
// while the mode is the device's), a live example's switch sets `data-tanrei-contrast`.
const followPage = () => {
  for (const stage of stageSchemes.values()) drawScheme(stage);
};
new MutationObserver(followPage).observe(document.documentElement, { attributes: true, attributeFilter: [THEME_ATTR, CONTRAST_ATTR] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', followPage);

// ── Openers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * An opener's action: the fixture is drawn closed, and the action presents it — sets the attribute its stage's data
 * names (`open`) on its element — and takes it away again. The action shows whether the fixture is presented, however it
 * was closed (Escape, a press outside it, a choice in its menu). A press of the action turns the fixture from what it
 * was when the press began: a press while it is open is also a press outside it, which closes it before the action
 * hears the press, and leaves it closed.
 *
 * The fixture is answered as a product answers it (`answer`): the button with menu, which never opens or closes itself,
 * asks with `toggle` and `close` (a press of its trailing half turns it); one that opens and closes itself (the
 * tooltip) reports the same `toggle` after the fact, and setting the attribute to the value it already has changes
 * nothing.
 */
function opener(stage: HTMLElement) {
  const toggle = stage.querySelector<HTMLElement & { selected?: boolean }>('[data-stage-open]');
  const presence = toggle?.dataset.stageOpen;
  const element = presence ? fixtureOf(stage) : null;
  if (!toggle || !presence || !element) return;
  const open = () => element.hasAttribute(presence);
  new MutationObserver(() => toggle.toggleAttribute('selected', open())).observe(element, { attributes: true, attributeFilter: [presence] });
  answer(element, presence);
  // Heard before the fixture's own listeners, which it adds when it opens: these are added first.
  let openAtPress: boolean | undefined;
  const pressed = (event: Event) => {
    if (event.composedPath().includes(toggle)) openAtPress = open();
  };
  addEventListener('pointerdown', pressed, true);
  addEventListener('keydown', pressed, true);
  toggle.addEventListener('change', () => {
    const next = !(openAtPress ?? open());
    openAtPress = undefined;
    toggle.toggleAttribute('selected', next);
    element.toggleAttribute(presence, next);
  });
}

/** The fixture's element in a stage drawn in the page: the component's element in the stage's canvas. */
function fixtureOf(stage: HTMLElement): Element | null {
  const tag = stage.closest<HTMLElement>('[data-fixture-gallery]')?.dataset.fixtureTag;
  return tag ? stage.querySelector(`[data-fixture-scope] > .stage ${tag}`) : null;
}

/**
 * A fixture drawn closed is answered as a product answers it. A component that leaves its state to the product asks
 * with `toggle` (`detail.open`, the value asked for) and `close`, and the attribute that presents it is set from them;
 * one that closes itself (a dialog dismissed, a modal drawer's destination chosen) reports `close` after the fact, and
 * taking away an attribute it has taken away changes nothing. A press on one of its actions (`slot="actions"`: a
 * dialog's Cancel, a sheet's Apply) closes it, as the product's handler of that action would: no action closes its
 * component by itself.
 */
function answer(element: Element, presence: string) {
  // The element's own events only: what its children dispatch (a submenu item's `toggle`, which bubbles) and a native
  // `toggle` of a popover are not requests of it.
  element.addEventListener('toggle', (event) => {
    const asked = event instanceof CustomEvent ? (event.detail as { open?: unknown } | null)?.open : undefined;
    if (event.target === element && typeof asked === 'boolean') element.toggleAttribute(presence, asked);
  });
  element.addEventListener('close', (event) => {
    if (event.target === element) element.removeAttribute(presence);
  });
  element.addEventListener('click', (event) => {
    const action = event.composedPath().find((node) => node instanceof Element && node.parentElement === element && node.getAttribute('slot') === 'actions');
    if (action && !(action as Element & { disabled?: boolean }).disabled) element.removeAttribute(presence);
  });
}

/**
 * A modal fixture's button: it opens the fixture on the page, in the page's top layer over everything else, as a
 * product's trigger does. Focus is on the button as it opens (a press does not focus a button in WebKit, as in Safari),
 * so that the fixture — which gives focus back where it was when it closes — gives it back to the button. Nothing else
 * opens it: a modal fixture is never open before a reader asks for it.
 */
function modalOpener(stage: HTMLElement) {
  const trigger = stage.querySelector<HTMLElement>('[data-stage-trigger]');
  const presence = trigger?.dataset.stageTrigger;
  const element = presence ? fixtureOf(stage) : null;
  if (!trigger || !presence || !element) return;
  answer(element, presence);
  trigger.addEventListener('click', () => {
    trigger.focus();
    element.setAttribute(presence, '');
  });
}

// ── The stages ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A stage's own actions, once the frame has drawn its actions (they are written in a template and drawn when the stage
 * comes near the view, lib/example.ts): its scheme, opening a fixture drawn closed, and drawing a window's fixture again.
 */
function actions(stage: HTMLElement, box: HTMLElement) {
  scheme(stage, box);
  if (stage.dataset.stage === 'opener') {
    if (stage.dataset.stageModal === undefined) opener(stage);
    else modalOpener(stage);
  }
  stage.querySelector('[data-stage-redraw]')?.addEventListener('click', () => {
    const win = windows.get(box.querySelector('.docs-window') ?? box);
    if (win) writeWindow(win, true);
  });
}

/** The markup of each stage of a gallery, by fixture id (the gallery's data). */
const drawings = new WeakMap<Element, Record<string, string>>();
function drawingsOf(gallery: Element): Record<string, string> {
  let found = drawings.get(gallery);
  if (!found) {
    found = readData<Record<string, string>>(gallery, 'data-fixture-stages') ?? {};
    drawings.set(gallery, found);
  }
  return found;
}

/** What a gallery's windows write into their documents (the gallery's data). */
const windowDatas = new WeakMap<Element, WindowData | null>();
function windowDataOf(gallery: Element): WindowData | undefined {
  if (!windowDatas.has(gallery)) windowDatas.set(gallery, readData<WindowData>(gallery, 'data-fixture-window') ?? null);
  return windowDatas.get(gallery) ?? undefined;
}

function readData<T>(gallery: Element, attribute: string): T | undefined {
  try {
    const text = gallery.querySelector(`:scope > script[${attribute}]`)?.textContent;
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
}

type Step = (element: Element, id: string) => unknown;
/** The component's step in script, once the gallery's script has kept it (`docsFixtureSteps`). */
function stepOf(component: string): Promise<Step | undefined> {
  const kept = () => (window as Window & { docsFixtureSteps?: Record<string, Step> }).docsFixtureSteps?.[component];
  return new Promise((resolve) => {
    if (kept()) return resolve(kept());
    const heard = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== component) return;
      removeEventListener('docs-fixture-step', heard);
      resolve(kept());
    };
    addEventListener('docs-fixture-step', heard);
  });
}

/**
 * A fixture drawn in the page is drawn when its stage comes near the view: a page of hundreds of fixtures (the Field's
 * has 368) would define and lay out every one of them before it had loaded. Its canvas holds the room the fixture's
 * baseline shows until then. It is the document's stage, written in the canvas the staging is scoped to — with
 * `document.importNode`, so that its children are defined before it is connected, as when a page is parsed — and it
 * takes the document's step in script once its element is defined, as the web package's harness runs it. The canvas
 * carries `data-staging` until that step has ended: what the step does may wait for the stage to be near the view (a
 * file item asks for its picture only then), so whatever reads the stage as drawn waits for it there.
 */
export function drawFixture(figure: HTMLElement) {
  const canvas = figure.querySelector<HTMLElement>('.docs-stage-canvas[data-pending]');
  const gallery = figure.closest<HTMLElement>('[data-fixture-gallery]');
  if (!canvas || !gallery) return;
  const html = drawingsOf(gallery)[figure.dataset.fixtureId ?? ''];
  const template = document.createElement('template');
  template.innerHTML = html ?? '';
  // A stage that stands for an area is scaled to its row before it is drawn: its first layout is the scaled one, in
  // the room its canvas held (components/fixtures/FixtureGallery.astro), and nothing moves as it is drawn.
  const area = areaOf(canvas);
  if (area !== undefined) {
    const scale = Math.min(1, room(canvas) / Math.max(LEAST, area));
    canvas.style.setProperty(SCALE, scale < 1 ? String(scale) : '');
  }
  const drawn = document.importNode(template.content, true);
  // A fixture drawn at a control height of its own is drawn in the page's contrast (lib/control-height-scope.ts).
  const scoped = drawn.querySelector<HTMLElement>('.stage[data-control-height]');
  if (scoped) followPageContrast(scoped);
  canvas.prepend(drawn);
  canvas.removeAttribute('data-pending');
  const stage = canvas.querySelector<HTMLElement>(':scope > .stage');
  const handle = canvas.querySelector<HTMLElement>(':scope > [data-resize-handle]');
  // A modal fixture's closed stage draws nothing in the page (it opens over it), and is not fitted.
  if (stage && !canvas.closest('.docs-stage-opener')) fitStage(canvas, stage, laidOutBy(stage), handle, area);
  else handle?.remove();
  const tag = gallery.dataset.fixtureTag;
  if (stage && tag && gallery.dataset.fixtureStep !== undefined) {
    canvas.setAttribute('data-staging', '');
    void Promise.all([stepOf(gallery.dataset.component ?? ''), customElements.whenDefined(tag)])
      .then(([step]) => {
        const element = stage.querySelector(tag);
        if (step && element) return step(element, stage.dataset.fixture ?? '');
      })
      .finally(() => canvas.removeAttribute('data-staging'));
  }
}

/** A stage near the view (the frame tells it once, lib/example.ts): its fixture is drawn, and its own actions take effect. */
function near(stage: HTMLElement) {
  drawFixture(stage);
  const box = stage.querySelector<HTMLElement>('.docs-stage-box');
  if (box) actions(stage, box);
}

for (const stage of document.querySelectorAll<HTMLElement>('.docs-stage[data-drawn]')) {
  const box = stage.querySelector<HTMLElement>('.docs-stage-box');
  const canvas = stage.querySelector<HTMLElement>('.docs-stage-canvas');
  if (!box || !canvas) continue;
  holdScheme(box);
  const handle = canvas.querySelector<HTMLElement>(':scope > [data-resize-handle]');
  if (stage.dataset.stage === 'window') windowStage(stage, box, canvas, handle);
  whenNear(stage, () => near(stage));
}
