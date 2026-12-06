// Theme Studio — the page half. One layer: a rail of what it holds, a live preview, a panel that edits what the rail
// points at, Inspect over that panel (every token, and the file itself), and — when the host gives an adapter — the
// file that layer lives in.
import { missingWords, setWords } from '@tanrei/web';
import { layerParam, packLayer, unpackLayer, withLayer } from './address.js';
import { stringifyLayer } from './core.js';
import { createSourceDraft } from './draft.js';
import { createHistory } from './history.js';
import { studio } from './data';
import { type StudioStrings, studioDirection, studioLanguage, studioStrings } from './strings';
import { type Contrast, type Ctx, type Json, type Layer, type Place, barWord, button, fold, folds, h, isolated, ltr, panel, rename, rich, scrollingList, stateChip, tip, views, wordBesideGlyph } from './ui/dom';
import { sectionPanels } from './ui/panels';
import { createExportSheet } from './ui/export';
import { createShareMenu, type DocsTheme } from './ui/share';
import { createPreview } from './ui/preview';
import { createRail, shuffle } from './ui/rail';
import { createStartPoint } from './ui/start';
import { INSPECT, type Inspect, type Pane, PANES, ROWS, type Row, SECTIONS, type Section } from './ui/sections';
import { sourceLevel } from './ui/source';
import { type TreeState, tokensInspect } from './ui/tokens';

export interface StudioAdapter {
  /** Shown next to the save state: usually the file name. */
  label?: string;
  load(): Promise<{ layer: Layer; etag?: string }>;
  save(layer: Layer, etag?: string): Promise<{ etag?: string; conflict?: { layer: Layer; etag?: string } }>;
  build?(): Promise<{ warnings: string[]; files: { target: string; path: string; changed: boolean | null }[] }>;
  /**
   * The host's own layers this one may extend (a product may stack its layers): `[{ id, layer }]`, read-only.
   * The Studio resolves the chain itself, in the page, exactly as it does for the shipped systems.
   */
  parents?(): Promise<{ id: string; layer: Layer }[]>;
  /** Report changes made to the layer — or, with `onParentsChange`, to its local parents — by someone else; returns how to stop. */
  watch?(onExternalChange: (remote: { layer: Layer; etag?: string }) => void, onParentsChange?: () => void): () => void;
}
export interface StudioOptions {
  /**
   * The language of the Studio's own words: a BCP 47 tag (`ja`, `es`, `zh-CN`; case does not matter). A language the
   * Studio has no translation for — see `studioLanguages()` — is hosted in English.
   */
  lang?: string;
  adapter?: StudioAdapter;
  /** Where the prose links point: the page on layers, the page that takes a product from a layer to every platform. A host without those pages leaves them out. */
  links?: { layers?: string; start?: string };
  /** Autosave delay in ms (adapter only). */
  saveDelay?: number;
  /**
   * The host's own items for the Studio's bar, which stands across the top of the Studio: `start` before the Studio's
   * own (a brand that leads back to the host's pages), `end` after them (a language, a theme). They are moved into it.
   */
  bar?: { start?: Node[]; end?: Node[] };
  /**
   * Keep the layer in the page's address (the fragment, compressed: ./address.js), so that a link opens the Studio on
   * that layer. Without an adapter only: a file is where a layer that has one is kept.
   */
  address?: boolean;
  /**
   * The documentation that hosts the Studio: the bar's Share menu then offers to show the documentation in the layer
   * this browser keeps — off until the person turns it on, in this browser only — and, while it is on, gives the
   * documentation the layer again as it is edited (./ui/share.ts).
   */
  docs?: DocsTheme;
}
export type { DocsTheme } from './ui/share';
type SaveState = 'saved' | 'unsaved' | 'saving' | 'invalid' | 'conflict' | 'error' | 'loading';

const STORE = `${studio.namespace}-theme-studio`;
/** The bar's glyphs: declared, so that the docs site's cut-down icon file has them (packages/tools/src/glyphs.js). */
const EXPORT_GLYPH = 'ios_share';
const SHUFFLE_GLYPH = 'shuffle';
const INSPECT_GLYPH = 'description';
const BUILD_GLYPH = 'build';
const HISTORY_GLYPHS = { undo: 'undo', redo: 'redo', reset: 'restart_alt' };
const CLOSE_GLYPH = 'close';
const DRAFT_GLYPH = 'warning';
const NS = studio.namespace;

export function mountStudio(root: HTMLElement, { lang = 'en', adapter, links = {}, saveDelay = 600, bar: hosted = {}, address = false, docs }: StudioOptions = {}) {
  // The language the Studio speaks: the one asked for when it is translated, English otherwise (./strings/index.ts).
  const speaks = studioLanguage(lang);
  const t: StudioStrings = studioStrings(speaks);
  let layer: Layer = studio.blank();
  /** The layer as it was last COMMITTED: what is saved. `layer` runs ahead of it while a value is typed, stepped or dragged (`preview`). */
  let committed: Layer = layer;
  /** What the panel edits: a row of the rail, or another of its sections (./ui/sections.ts). */
  let section: Section = 'color';
  /** Inspect, open at one of its tabs over the panel, or closed; and the tab it opens at next. */
  let inspect: Inspect | null = null;
  let lastInspect: Inspect = 'tokens';
  /** The rows the shuffle leaves alone. */
  const locks = new Set<Row>();
  let contrast: Contrast = 'standard';
  let last: Json | null = null; // the last VALID preview: what the scope shows
  let latest: Json = {}; // the latest preview, valid or not: what Export shows
  let refreshers: (() => void)[] = [];
  let uid = 0;
  /** Where `show` was asked to go, while the panel is drawn there: a token, a panel to scroll to. */
  let place: Place | undefined;
  const tree: TreeState = { query: '', filter: 'all', open: new Set() };
  /**
   * The width the person gave the panel's column, in CSS pixels; none given, the frame's own (studio.css). The column
   * holds a section's controls (`edit`): Inspect is a sheet of its own, over the Studio. (A width kept for Inspect's tabs
   * by an earlier Studio, when it stood in this column, is read and left unused.)
   */
  const panelWidths: Partial<Record<Pane, number>> = {};
  /** What the person looks at: a section's controls, or Inspect at one of its tabs (the root's `data-pane`). */
  const pane = (): Pane => inspect ?? 'edit';
  const history = createHistory();
  const linked = address && !adapter;

  // ── persistence: the browser (no adapter) or the host's file (adapter) ────────────────────────
  let etag: string | undefined;
  let saveState: SaveState = adapter ? 'loading' : 'saved';
  let saveProblem = '';
  let savedText = '';
  let timer: number | undefined;
  /** The save the host has not answered yet (`saveNow`). */
  let sendingSave: Promise<void> | null = null;
  /**
   * What that save holds, until its answer. The host has written it already, so a commit is saved or not against it,
   * not against `savedText`, which still holds the save before: an undo saved, then a redo back to what that save before
   * wrote, would otherwise be drawn saved and never sent.
   */
  let sendingText: string | null = null;
  let theirs: { layer: Layer; etag?: string } | null = null;

  // Text typed at "Source" that does not parse (./draft.js). It is remembered with the rest, so a reload keeps it too.
  let draft = createSourceDraft();
  /**
   * While the page shows the layer of a link (`address`): the layer this browser kept before it. It stays the one kept
   * until the person edits the link's layer or keeps it, and they can go back to it.
   */
  let mine: Layer | null = null;
  /** The bar's Share menu, where there is something to share (./ui/share.ts). */
  let share: ReturnType<typeof createShareMenu> = null;
  function remember() {
    try {
      const view = { section, inspect, locks: [...locks], contrast, draft, panel: panelWidths };
      localStorage.setItem(STORE, JSON.stringify(adapter ? view : { layer: mine ?? layer, ...view }));
    } catch {}
    // The documentation shows the layer this browser keeps, when it shows one of the Studio's.
    share?.follow(() => mine ?? committed);
  }
  function recall() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE) ?? 'null');
      if (SECTIONS.includes(stored?.section)) section = stored.section;
      if (INSPECT.includes(stored?.inspect)) inspect = lastInspect = stored.inspect;
      for (const row of Array.isArray(stored?.locks) ? stored.locks : []) if (ROWS.includes(row)) locks.add(row);
      if (['standard', 'medium', 'high'].includes(stored?.contrast)) contrast = stored.contrast;
      for (const [at, px] of Object.entries(stored?.panel ?? {})) if (PANES.includes(at as Pane) && Number.isFinite(px) && (px as number) > 0) panelWidths[at as Pane] = px as number;
      if (!adapter && stored?.layer) layer = studio.fromLayer(stored.layer);
      draft = createSourceDraft(stored?.draft);
    } catch {}
  }
  recall();
  committed = layer;

  const ctx: Ctx = {
    studio,
    t,
    root,
    layer: () => layer,
    view: () => last!,
    latest: () => latest,
    commit(next, options) {
      layer = next;
      // An edit of a link's layer makes it the person's: it is kept from now on, in the place of theirs.
      if (mine && !options?.preview) keepShared(t.shared.edited);
      // (A link opened where nothing was kept: its banner only said where the layer came from, and an edit makes it the person's.)
      else if (sharedBanner.open && !options?.preview) sharedBanner.open = false;
      if (!options?.preview) {
        // A step to undo: what was committed before, unless nothing changed.
        if (stringifyLayer(next) !== stringifyLayer(committed)) history.record(committed, { alone: options?.alone });
        committed = next;
        withdrawOffer();
        drawHistory();
      }
      if (options?.rebuild) build();
      else if (options?.preview) follow();
      else update();
      if (!options?.preview) scheduleSave();
    },
    rebuild: () => build(),
    onUpdate: (refresh) => refreshers.push(refresh),
    announce: (message) => (status.textContent = message),
    offerUndo,
    show,
    scope: '',
    locked: { id: Boolean(adapter) },
    uid: (prefix) => `${prefix}-${++uid}`,
    get draft() {
      return draft;
    },
    draftChanged: () => (drawFrame(), remember()),
  };

  // ── the frame: what stays while the panel changes ─────────────────────────────────────────────
  // The bar across the top; under it the rail (what the layer holds), the preview, and the panel of what the rail points
  // at, with the handle that resizes the panel between the preview and it. On a narrow screen they stand in one column
  // (studio.css). The Studio's own chrome is drawn in the default system: the layer being edited is the preview's, and
  // the rail's samples', which carry the preview's system id.
  root.classList.add('ts', 'not-content');
  root.dataset.studio = '';
  // The Studio's words for Tanrei's components, given once — for the Studio alone: its root carries its
  // language with a private-use subtag, and the words are given for that tag. A component inside finds them first; one
  // outside never does, so the host page's own words (the document's, or its language's) are not written over, and a
  // key the Studio does not give is still looked for under the plain language and then in the document's set.
  root.lang = `${speaks}-x-studio`;
  // A language written right-to-left is laid out so. A host that already is — a page in that language —
  // is left alone; one that is not gets the direction on the Studio's root, for the Studio alone.
  if (studioDirection(speaks) === 'rtl' && getComputedStyle(root).direction !== 'rtl') root.dir = 'rtl';
  setWords({ requiredText: t.words.required, optionalText: t.words.optional, incrementLabel: t.words.increase, decrementLabel: t.words.decrease, clearLabel: t.words.clear, emptyText: t.words.noMatches, dragHandleLabel: t.fonts.reorder, dragHandleHint: t.fonts.reorderHint, moveToStartLabel: t.fonts.toStart, moveBeforeLabel: t.fonts.before, moveAfterLabel: t.fonts.after, moveToEndLabel: t.fonts.toEnd, liftedText: t.fonts.lifted, movedText: t.fonts.moved, cancelledText: t.fonts.cancelled }, { lang: root.lang });
  const status = h('p', { class: 'ts-status', role: 'status', 'aria-live': 'polite', 'data-status': true });
  const controls = h('div', { class: 'ts-controls', 'data-controls': true });
  const preview = createPreview(ctx, { contrast, onContrast: (next) => ((contrast = next), update()) });
  ctx.scope = preview.scopeId;
  Object.assign(ctx, { highlight: preview.highlight, clearHighlight: preview.clearHighlight });
  const railView = createRail(ctx, {
    locked: locks,
    onshow: (next) => show({ section: next }),
    onlock: (row, held) => {
      if (held) locks.add(row);
      else locks.delete(row);
      remember();
    },
  });
  const file = h('div', { class: 'ts-file', 'data-file': true });
  // What changed underneath the person, and the two answers: a live callout (it is announced when it opens).
  const banner = h('tanrei-callout', { class: 'ts-banner', status: 'warning', 'status-label': t.file.states.conflict, live: true, open: 'false', 'data-banner': true });
  // The banner of a shared layer: the layer of a link, shown in the place of the one this browser kept, what each of the
  // two is, and the ways on (`address`; `showShared`).
  const sharedBanner = h('tanrei-callout', { class: 'ts-banner ts-shared', status: 'info', 'status-label': t.shared.status, live: true, open: 'false', 'close-label': t.shared.close, 'data-shared-banner': true }) as HTMLElement & { open: boolean; closable: boolean };
  sharedBanner.addEventListener('dismiss', (event) => event.target === sharedBanner && (sharedBanner.open = false));
  const a11y = h('div');
  const glyph = (name: string) => h('span', { class: `${studio.tagPrefix}-icon`, slot: 'icon', 'aria-hidden': 'true', translate: 'no' }, name);
  // The shuffle: every row that is not locked, another of its values, in one step to undo.
  const shuffleButton = h('tanrei-button', { variant: 'text', size: 'small', label: t.rail.shuffle, onclick: () => shuffleRows(), 'data-shuffle': true }, glyph(SHUFFLE_GLYPH));
  // Inspect: a side sheet over the Studio, every token in its tree and the file itself. A toggle that bears the file's
  // name — the theme is that one file — and is named Inspect with it; it says whether it is open (`drawFileName`).
  const fileName = h('span', { class: 'ts-file-name', translate: 'no', 'data-file-name': true });
  const inspectButton = h('tanrei-button', { variant: 'outlined', size: 'small', toggle: true, 'data-inspect': true }, glyph(INSPECT_GLYPH), fileName) as HTMLElement & { selected: boolean; label: string };
  const inspectTip = tip(inspectButton, t.inspect.help);
  inspectButton.addEventListener('change', (event) => event.target === inspectButton && (inspectButton.selected ? show({ inspect: lastInspect }) : closeInspect()));
  function drawFileName() {
    const name = adapter?.label ?? `${layer.id}.system.json`;
    if (fileName.textContent === name) return;
    fileName.textContent = name;
    inspectButton.label = t.labelled(t.inspect.title, name);
  }
  // Export: the side sheet of the file, its stylesheet and what to do next (./ui/export.ts).
  const exportSheet = createExportSheet(ctx, { file: adapter?.label, linked, links, onshow: (to) => show({ section: to }), notify: (message) => notify(message) });
  const exportWord = barWord(t.exporting.open);
  const exportButton = h('tanrei-button', { variant: 'filled', size: 'small', label: t.exporting.open, onclick: () => exportSheet.open(), 'data-export-open': true }, glyph(EXPORT_GLYPH), exportWord);
  // Share: the link to the Studio with this layer, and the documentation shown in it (./ui/share.ts).
  share = createShareMenu(ctx, { linked, docs: adapter ? undefined : docs, glyph });
  // On a phone, Inspect, Share and Export show their glyphs alone (the bar is one line there).
  const unfit = [wordBesideGlyph(inspectButton, fileName), wordBesideGlyph(exportButton, exportWord), ...(share ? [wordBesideGlyph(share.opener, share.word)] : [])];
  // Undo and redo: icon buttons that keep their place in the keyboard's order while there is nothing to do (BTN-38).
  const historyButton = (name: string, label: string, keys: string, act: () => void, attrs: Json) => h('tanrei-button', { variant: 'text', size: 'small', label, 'aria-keyshortcuts': keys, 'focusable-when-disabled': true, disabled: true, onclick: act, ...attrs }, glyph(name));
  const undoButton = historyButton(HISTORY_GLYPHS.undo, t.frame.undo, 'Meta+Z Control+Z', () => undo(), { 'data-undo': true });
  const redoButton = historyButton(HISTORY_GLYPHS.redo, t.frame.redo, 'Meta+Shift+Z Control+Shift+Z Control+Y', () => redo(), { 'data-redo': true });
  // Reset: the layer back to what its start gives, keeping its id; one step to undo, offered at once (`offerUndo`).
  const resetButton = h('tanrei-button', { variant: 'text', size: 'small', label: t.frame.reset, 'focusable-when-disabled': true, disabled: true, onclick: () => resetLayer(), 'data-reset': true }, glyph(HISTORY_GLYPHS.reset));
  // The start point: what the layer starts from, or a file to load in its place (./ui/start.ts).
  const startPoint = createStartPoint(ctx, { onstart: (id) => startFrom(id), onfile: (chosen) => importFile(chosen) });
  const bar = h(
    'header',
    { class: 'ts-bar', 'data-bar': true },
    hosted.start?.length ? h('div', { class: 'ts-bar-host' }, hosted.start) : null,
    startPoint.el,
    // Each control that shows a glyph alone — everywhere, or on a phone — has a tooltip: its name, or what it does.
    h('div', { class: 'ts-bar-history', role: 'group', 'aria-label': t.frame.history }, tip(undoButton, t.frame.undo, true), tip(redoButton, t.frame.redo, true), tip(resetButton, t.frame.reset, true, { 'data-bar-reset': true })),
    h('div', { class: 'ts-bar-tools', 'data-bar-shuffle': true }, tip(shuffleButton, t.rail.shuffleHelp)),
    h('div', { class: 'ts-bar-tools ts-bar-inspect', 'data-bar-inspect': true }, inspectTip),
    file,
    // At the end edge, what goes out of the Studio: what the build's checks say of the layer, Share and Export.
    h('div', { class: 'ts-bar-tools ts-bar-out', 'data-bar-out': true }, preview.badge, share?.el ?? null, tip(exportButton, t.exporting.help)),
    hosted.end?.length ? h('div', { class: 'ts-bar-host ts-bar-end' }, hosted.end) : null,
  );
  const rail = h('nav', { class: 'ts-rail', 'aria-label': t.frame.rail, 'data-rail': true }, railView.el);
  // Inspect: a modal side sheet over the Studio, as Export is — under its head, a line that says it is the file and the
  // tokens it settles, its two tabs (the tokens, the file as JSON) and what the tab shows; at its foot, the way on to
  // Export. The panel keeps the row it showed: closing Inspect is back there, and the focus back on its button.
  const inspectTabs = views<Inspect>({ label: t.inspect.title, attrs: { 'data-inspect-tabs': true }, options: INSPECT.map((value) => ({ value, label: t.inspect[value] })), value: lastInspect, onchange: (value) => show({ inspect: value }) });
  const inspectHead = h('div', { class: 'ts-inspect-head', 'data-inspect-head': true }, h('p', { class: 'ts-help ts-inspect-lead', text: t.inspect.lead }), inspectTabs);
  const inspectControls = h('div', { class: 'ts-controls', 'data-inspect-controls': true });
  const toExport = h('tanrei-button', { slot: 'actions', confirming: true, onclick: () => (closeInspect(false), exportSheet.open()), 'data-inspect-export': true }, t.inspect.toExport);
  const inspectSheet = h('tanrei-side-sheet', { variant: 'modal', headline: t.inspect.title, 'close-label': t.inspect.close, class: 'ts-inspect-sheet', 'data-inspect-sheet': true }, h('div', { class: 'ts-inspect ts-stack' }, inspectHead, inspectControls), toExport) as HTMLElement & { open: boolean };
  inspectSheet.addEventListener('close', (event) => event.target === inspectSheet && closeInspect());
  // What loading a file found, at the top of the panel: why it was not loaded, or the problems of the layer it holds.
  const importReport = h('tanrei-callout', { class: 'ts-banner ts-import-report', live: true, open: 'false', closable: true, 'close-label': t.shared.close, 'data-import-report': true }) as HTMLElement & { open: boolean };
  importReport.addEventListener('dismiss', (event) => event.target === importReport && (importReport.open = false));
  // On a narrow screen the panel is a sheet under the preview, open while a row of the rail is: its head says which,
  // and closes it, back to the row (studio.css hides the head where the panel is a column of its own).
  const sheetTitle = h('h2', { class: 'ts-sheet-title', 'data-sheet-title': true });
  const sheetClose = h('tanrei-button', { variant: 'text', size: 'small', label: t.frame.close, title: t.frame.close, onclick: () => closeSheet(), 'data-sheet-close': true }, glyph(CLOSE_GLYPH));
  const sheetHead = h('div', { class: 'ts-sheet-head', 'data-sheet-head': true }, sheetTitle, sheetClose);
  // The panel scrolls by itself beside the preview; it takes the focus when what had it is drawn again (an undo).
  const inspector = h('section', { class: 'ts-inspector', 'aria-label': t.frame.panel, tabindex: '-1', 'data-inspector': true }, sheetHead, importReport, controls, a11y);
  const handle = h('tanrei-handle', { class: 'ts-handle', axis: 'horizontal', label: t.frame.resize, 'data-panel-handle': true }) as HTMLElement & { value: number | null; min: number; max: number; valueText: string };
  // The frame is the page's main region; what is announced is said from inside it.
  const layout = h('main', { class: 'ts-frame', 'data-frame': true }, rail, preview.el, handle, inspector, status);
  // What a step that replaced the layer says, with the way to undo it (`offerUndo`).
  const snackbars = h('tanrei-snackbar-host', { 'data-snackbars': true }) as HTMLElement & { show(options: { message: string; action?: string; closable?: boolean; closeLabel?: string }): Promise<{ result: string }>; clear(): void };
  root.replaceChildren(bar, h('div', { class: 'ts-notices' }, banner, sharedBanner), layout, inspectSheet, exportSheet.el, snackbars);
  // Where the rail stands among the parts: first in a wide window, at the foot in a narrow one (studio.css), so that
  // the keyboard meets the parts in the order they are drawn.
  const narrow = window.matchMedia('(max-width: 63.999rem)');
  const placeRail = () => (narrow.matches ? layout.insertBefore(rail, status) : layout.prepend(rail));
  placeRail();
  narrow.addEventListener('change', placeRail);
  /** On a narrow screen: the panel closed, the preview alone above the rail; the focus back on the rail's current row. */
  function closeSheet() {
    delete root.dataset.panelOpen;
    (rail.querySelector('[aria-current="true"]') as HTMLElement | null)?.focus();
  }
  /** Inspect closed: the sheet goes, and the focus goes back to its button unless something else takes it (`focus`). */
  function closeInspect(focus = true) {
    if (!inspect) return;
    inspect = null;
    inspectSheet.open = false;
    build();
    remember();
    if (focus) inspectButton.focus();
  }

  // ── the panel's width ─────────────────────────────────────────────────────────────────────────
  // The handle reports how far it was moved and the keys pressed on it (the Handle's window splitter); the Studio
  // keeps the width: at least the panel's least, and never so wide that the preview falls under its own least
  // (studio.css: --ts-panel-min, --ts-preview-min). The width is the person's, remembered in this browser.
  const length = (property: string) => {
    const probe = h('div', { style: `position: absolute; inline-size: var(${property}); visibility: hidden;` });
    layout.append(probe);
    const px = probe.getBoundingClientRect().width;
    probe.remove();
    return px;
  };
  const range = () => {
    const least = length('--ts-panel-min');
    const room = layout.clientWidth - rail.getBoundingClientRect().width - handle.getBoundingClientRect().width - length('--ts-preview-min');
    return [least, Math.max(least, Math.floor(room))];
  };
  const panelNow = () => Math.round(inspector.getBoundingClientRect().width);
  const drawHandle = () => {
    if (!handle.getBoundingClientRect().width) return;
    const [least, most] = range();
    const now = panelNow();
    Object.assign(handle, { min: Math.round(least), max: most, value: now, valueText: t.frame.width(now) });
  };
  function setPanel(px: number, keep = true) {
    const [least, most] = range();
    panelWidths.edit = Math.round(Math.min(most, Math.max(least, px)));
    drawPanelWidth();
    drawHandle();
    if (keep) remember();
  }
  /** The width given to what the column holds now, or none: the frame's own for it. */
  function drawPanelWidth() {
    const px = panelWidths.edit;
    if (px) root.style.setProperty('--ts-panel-width', `${px}px`);
    else root.style.removeProperty('--ts-panel-width');
  }
  drawPanelWidth();
  let dragFrom = 0;
  let restoreTo = 0;
  handle.addEventListener('resizestart', () => (dragFrom = panelNow()));
  // The handle stands at the panel's start edge: moving it toward the end edge narrows the panel, in either direction.
  handle.addEventListener('resize', (event) => setPanel(dragFrom - (event as unknown as CustomEvent).detail.inline, false));
  handle.addEventListener('resizeend', (event) => {
    const { inline, cancelled } = (event as CustomEvent).detail;
    setPanel(cancelled ? dragFrom : dragFrom - inline);
  });
  handle.addEventListener('step', (event) => {
    const { direction, amount } = (event as CustomEvent).detail;
    const [least, most] = range();
    const STEP = { one: 16, large: 64 } as Record<string, number>;
    setPanel(amount === 'limit' ? (direction < 0 ? least : most) : panelNow() - direction * STEP[amount]);
  });
  // Enter, Space or a press without a drag: the panel at its least, and back to where it was.
  handle.addEventListener('activate', () => {
    const [least] = range();
    if (panelNow() > least + 1) {
      restoreTo = panelNow();
      setPanel(least);
    } else setPanel(restoreTo || length('--ts-panel-default'));
  });
  const resized = new ResizeObserver(() => {
    const px = panelWidths.edit;
    if (px && px > range()[1]) setPanel(px, false);
    else drawHandle();
  });
  resized.observe(layout);

  // ── undo and redo ─────────────────────────────────────────────────────────────────────────────
  function drawHistory() {
    undoButton.toggleAttribute('disabled', !history.canUndo);
    redoButton.toggleAttribute('disabled', !history.canRedo);
    resetButton.toggleAttribute('disabled', !studio.holdsChanges(committed));
  }
  /**
   * A step that replaced the layer — a new start, a file loaded, a reset — is said in a snackbar with the way to undo it
   * there, instead of a question asked before it (the step is one to undo, joined to no other). It stays until it is
   * used or closed, or the next commit — after which Undo in the bar is the way back.
   */
  let offered: Layer | null = null;
  function offerUndo(message: string) {
    const step = (offered = committed);
    snackbars.clear();
    void customElements
      .whenDefined(snackbars.localName)
      .then(() => snackbars.show({ message, action: t.frame.undo, closable: true, closeLabel: t.shared.close }))
      .then((answer) => answer.result === 'action' && committed === step && undo());
  }
  /** What an action did (Export's download, its link copied), in a snackbar of its own: an offer to undo goes (Undo in the bar stays). */
  function notify(message: string) {
    offered = null;
    snackbars.clear();
    void snackbars.show({ message });
  }
  /** A commit after the step the snackbar offers to undo: the offer goes. */
  function withdrawOffer() {
    if (!offered || committed === offered) return;
    offered = null;
    snackbars.clear();
  }
  /** The layer back to what its start gives: its id kept, everything else its base's. One step to undo. */
  function resetLayer() {
    if (!studio.holdsChanges(committed)) return;
    importReport.open = false;
    ctx.commit({ ...studio.blank(committed.extends ?? studio.defaultId), id: committed.id }, { rebuild: true, alone: true });
    offerUndo(t.frame.resetDone);
  }
  /** The layer `step` hands back, drawn whole and saved; the focus stays where it was, or goes to the panel. */
  function travel(step: Layer | null, said: string) {
    if (!step) return;
    const inside = root.contains(document.activeElement) && !bar.contains(document.activeElement);
    layer = committed = step as Layer;
    withdrawOffer();
    build();
    drawHistory();
    scheduleSave();
    if (inside && !root.contains(document.activeElement)) inspector.focus({ preventScroll: true });
    ctx.announce(said);
  }
  const undo = () => travel(history.undo(committed) as Layer | null, t.frame.undone);
  const redo = () => travel(history.redo(committed) as Layer | null, t.frame.redone);
  // ⌘Z and ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y elsewhere), wherever the focus is in the Studio, or on no element at
  // all. In a field that holds text the keys are the field's: they undo what was typed in it.
  const editable = (target: EventTarget | undefined) => target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"]), textarea'));
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || !(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    const redoing = (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey);
    if (!redoing && !(key === 'z' && !event.shiftKey)) return;
    const target = event.composedPath()[0];
    const here = event.target === document.body || event.target === document.documentElement || root.contains(event.target as Node);
    if (!here || editable(target)) return;
    event.preventDefault();
    if (redoing) redo();
    else undo();
  };
  document.addEventListener('keydown', onKey);

  // Said wherever the person is: the text they typed at Source is still there, and is not what is saved. What goes back
  // to it: in a wider window than a phone's, a chip that says it in words; on a phone, where the bar is one line, an
  // icon button in Inspect's place (studio.css), as the bar's other controls are there — its glyph alone, named by its
  // label, which says the state, and shown it by its tooltip. What the draft is, is the description of each.
  const draftChip = stateChip(() => show({ inspect: 'source' }), { 'aria-description': t.source.draftHelp, 'data-draft-badge': true });
  draftChip.say(t.source.draftBadge, DRAFT_GLYPH);
  const draftButton = h('tanrei-button', { variant: 'outlined', size: 'small', label: t.source.draftBadge, 'aria-description': t.source.draftHelp, onclick: () => show({ inspect: 'source' }), 'data-draft-button': true }, glyph(DRAFT_GLYPH));
  const draftBadge = h('span', { class: 'ts-draft-badge' }, draftChip, tip(draftButton, t.source.draftBadge, true, { class: 'ts-draft-phone' }));
  /** What the frame says of where the person is: the rail's current row, Inspect open or closed, the draft. */
  function drawFrame() {
    railView.select(section);
    inspectButton.selected = Boolean(inspect);
    if (inspectSheet.open !== Boolean(inspect)) inspectSheet.open = Boolean(inspect);
    sheetTitle.textContent = (ROWS as readonly string[]).includes(section) ? t.rail.rows[section as Row] : t.rail.more[section as Exclude<Section, Row>];
    inspectTabs.value = inspect ?? lastInspect;
    // (It keeps focus while it stays: it is taken out only when the draft is gone.)
    if (draft.pending && !draftBadge.isConnected) inspectTip.before(draftBadge);
    else if (!draft.pending) draftBadge.remove();
  }

  /**
   * Show a section in the panel — Inspect, when it is open, closes — or open Inspect at a tab, over the panel, which
   * keeps its section: at a token, or scrolled to a panel.
   */
  function show(to: Place) {
    place = to;
    if (to.inspect) {
      inspect = lastInspect = to.inspect;
      if (to.token && to.inspect === 'tokens') Object.assign(tree, { selected: to.token, query: '', filter: 'all' });
    } else {
      inspect = null;
      if (to.section) section = to.section;
      // (On a narrow screen the panel opens as a sheet under the preview.)
      root.dataset.panelOpen = '';
    }
    build();
    remember();
    const panelKey = to.panel ?? (to.token && to.inspect === 'tokens' ? 'tree' : undefined);
    if (panelKey) queueMicrotask(() => root.querySelector(`[data-panel="${panelKey}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    else if (!to.inspect) inspector.scrollTo({ top: 0 });
    place = undefined;
  }

  // ── the start point ───────────────────────────────────────────────────────────────────────────
  /**
   * Start the layer from another point: its own id, name and description on that system's defaults (operations are
   * relative to what they inherit). Nothing is asked first: it is one step, and the snackbar that says so undoes it.
   */
  function startFrom(id: string) {
    const name = startPoint.nameOf(id);
    const offered = (studio.startPoints() as Json[]).some((point) => point.id === id && point.offered);
    if (!offered || id === committed.extends) return startPoint.refresh();
    importReport.open = false;
    ctx.commit(studio.setBase(committed, id), { rebuild: true, alone: true });
    offerUndo(t.start.started(name));
  }
  /** What loading a layer found, said at the top of the panel: `error` (it was not loaded) or `warning` (it was, with problems). */
  function report(status: 'error' | 'warning', said: string, problems: string[]) {
    importReport.setAttribute('status', status);
    importReport.setAttribute('status-label', t.exporting.statuses[status]);
    importReport.replaceChildren(h('b', { slot: 'title', text: said }), scrollingList(said, { 'data-import-problems': true }, problems.map((problem) => h('li', {}, isolated(problem)))));
    importReport.open = true;
    inspector.scrollTo({ top: 0 });
  }
  /**
   * Load a layer in the place of the layer — a file chosen from the start point's menu, or a layer handed to the page's
   * API: one path for both. What the schema refuses, or a layer on a system the Studio does not have, is not loaded,
   * and the panel says why; a layer the schema accepts is loaded, and what the token engine and the build's checks say
   * of it is said in the panel. Nothing is asked first: the load is one step to undo, and a file's is said in a snackbar
   * that undoes it. `file`: the file's name; none, the layer came through the API. Returns the problems that kept it
   * out (empty: loaded).
   */
  function loadLayer(text: string, file?: string): string[] {
    const refused = (problems: string[]) => (report('error', t.start.refused(file), problems), ctx.announce(t.start.refused(file)), problems);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return refused([t.labelled(t.source.invalidJson, (error as Error).message)]);
    }
    let next: Layer;
    try {
      next = studio.fromLayer(parsed);
      if (adapter && next.id !== committed.id) throw new Error(t.file.idLocked);
    } catch (error) {
      return refused((error as Error).message.split('\n'));
    }
    importReport.open = false;
    ctx.commit(next, { rebuild: true, alone: true });
    const problems: string[] = latest.problems ?? [];
    const said = problems.length ? t.start.importedProblems(file, problems.length) : t.start.imported(file);
    if (problems.length) report('warning', said, problems);
    if (file === undefined) ctx.announce(said);
    else offerUndo(said);
    return [];
  }
  const importFile = async (chosen: File) => loadLayer(await chosen.text(), chosen.name);

  /** Every row that is not locked, another of its values: one commit, one step to undo. */
  function shuffleRows() {
    ctx.commit(shuffle(ctx, committed, locks), { rebuild: true, alone: true });
    ctx.announce(locks.size ? t.rail.shuffledKept(locks.size) : t.rail.shuffled);
  }

  // ── accessibility ─────────────────────────────────────────────────────────────────────────────
  /** The contrast pairs and the build's warnings: the panel of the rail's Accessibility. */
  function accessibilityPanel() {
    const pairs = h('div', { class: 'ts-pairs', 'data-pairs': true });
    const total = h('bdi', { 'data-warnings-count': true });
    // The build's warnings are listed in a fold, written when it first opens; their count is said on it all along.
    let warnings: HTMLUListElement | undefined;
    const listWarnings = () => last && warnings?.replaceChildren(...(last.warnings.length ? last.warnings.map((warning: string) => h('li', {}, isolated(warning))) : [h('li', { text: t.a11y.none })]));
    const refresh = () => {
      if (!last) return;
      pairs.replaceChildren(
        ...(studio.pairs(last, contrast) as Json[]).map((pair) =>
          h(
            'div',
            { class: 'ts-pair' },
            // A text pair is shown as text; a non-text pair (3:1 — boundaries, icons, the focus ring) as a shape: it is
            // not meant to be read, and "Aa" in it would be text below 4.5:1 drawn by the Studio itself.
            h('span', { class: 'ts-pair-chip', 'aria-hidden': 'true' }, pair.themes.map((theme: Json) => h('span', { style: `background: ${theme.bg}; color: ${theme.fg};`, 'data-kind': pair.required === 3 ? 'non-text' : 'text' }, pair.required === 3 ? h('i') : 'Aa'))),
            h('span', { class: 'ts-pair-name' }, ltr(`${pair.fg} / ${pair.bg}`)),
            h('span', { class: 'ts-pair-ratios' }, pair.themes.map((theme: Json) => h('span', { 'data-fail': !theme.pass }, `${t[theme.theme as 'light' | 'dark']} `, h('b', { dir: 'ltr', text: `${theme.ratio.toFixed(2)}:1` }))), h('span', {}, rich((at) => t.a11y[pair.required === 3 ? 'nonText' : 'text'](at(ltr(`≥ ${pair.required}:1`)))))),
          ),
        ),
      );
      const count = last.warnings.length;
      total.textContent = String(count);
      // What the build says is the build's sentence: a run of its own direction inside the list.
      listWarnings();
    };
    refresh();
    ctx.onUpdate(refresh);
    const all = fold({ label: t.a11y.all, trailing: total, attrs: { 'data-warnings-wrap': true } });
    all.addEventListener('toggle', () => all.open && !warnings && (all.append((warnings = scrollingList(t.a11y.all, { 'data-warnings': true }))), listWarnings()));
    return panel(ctx, { title: t.a11y.title, help: t.a11y.help, key: 'a11y' }, pairs, folds({}, all));
  }

  // ── the file (adapter) ────────────────────────────────────────────────────────────────────────
  const buildResult = h('div', { class: 'ts-build', 'data-build-result': true });
  // Build: made once, a word beside its glyph — the glyph alone on a phone, where the bar is one line.
  const buildWord = barWord(t.file.build);
  const buildButton = adapter?.build
    ? (h('tanrei-button', { variant: 'outlined', size: 'small', label: t.file.build, 'data-build': true, onclick: () => runBuild() }, glyph(BUILD_GLYPH), buildWord) as HTMLElement & { disabled: boolean })
    : null;
  if (buildButton) wordBesideGlyph(buildButton, buildWord);
  const buildTip = buildButton ? tip(buildButton, t.file.build, true) : null;
  async function runBuild() {
    if (!adapter?.build || !buildButton) return;
    buildButton.disabled = true;
    try {
      if (saveState === 'unsaved') await saveNow();
      const result = await adapter.build();
      buildResult.replaceChildren(
        h('p', { class: 'ts-subhead', text: t.listed(t.file.built, t.a11y.warnings(result.warnings.length)) }),
        h('ul', { class: 'ts-checks' }, result.files.map((entry) => h('li', { 'data-state': entry.changed === false ? undefined : 'pending' }, h('span', {}, h('code', { text: entry.path }), ' ', rich((at) => (entry.changed === false ? t.listed(at(ltr(entry.target)), t.file.unchanged) : at(ltr(entry.target)))))))),
        result.warnings.length ? scrollingList(t.a11y.warnings(result.warnings.length), {}, result.warnings.map((warning) => h('li', {}, isolated(warning)))) : '',
      );
    } catch (error) {
      buildResult.replaceChildren(h('p', { class: 'ts-error', text: (error as Error).message }));
    }
    buildButton.disabled = false;
  }
  function drawFile() {
    if (!adapter) return file.replaceChildren();
    // The file's state: its dot, and its word — read, and not drawn on a phone, where the dot says it.
    const state = h('span', { class: 'ts-save', 'data-save-state': saveState, title: saveProblem }, h('i'), h('span', { class: 'ts-save-word', text: t.file.states[saveState] }));
    const parts = [state, buildTip, saveProblem ? h('p', { class: 'ts-error', text: saveProblem }) : null, buildResult];
    file.replaceChildren(...(parts.filter(Boolean) as HTMLElement[]));
  }
  const setSave = (next: SaveState, problem = '') => ((saveState = next), (saveProblem = problem), drawFile());

  function scheduleSave() {
    remember();
    if (linked) writeAddress();
    if (!adapter || saveState === 'loading') return;
    if (saveState === 'conflict') return; // the person decides first
    // Back to what is on its way: its answer says it is saved.
    if (stringifyLayer(committed) === (sendingText ?? savedText)) return setSave(sendingText === null ? 'saved' : 'saving');
    setSave(latest.ok ? 'unsaved' : 'invalid');
    window.clearTimeout(timer);
    // While a save is on its way, the next one waits for its answer (`send`): the answer arms it.
    if (latest.ok && sendingText === null) timer = window.setTimeout(saveNow, saveDelay);
  }
  /**
   * One save at a time. A save sent before the host has answered the last one carries the etag that answer replaces:
   * the host would refuse it as a conflict with the Studio's own write. So a save asked for meanwhile (the autosave, a
   * Build, `api.save`) is sent once the answer has come, if something is still unsaved.
   */
  function saveNow(): Promise<void> {
    window.clearTimeout(timer);
    if (sendingSave) return sendingSave.then(() => (saveState === 'unsaved' ? saveNow() : undefined));
    sendingSave = send().finally(() => (sendingSave = null));
    return sendingSave;
  }
  async function send() {
    if (!adapter || !latest.ok) return;
    const sending = committed;
    const text = (sendingText = stringifyLayer(sending));
    setSave('saving');
    let result: Awaited<ReturnType<StudioAdapter['save']>>;
    try {
      result = await adapter.save(sending, etag);
    } catch (error) {
      return setSave('error', (error as Error).message);
    } finally {
      sendingText = null;
    }
    if (result.conflict) return conflict(result.conflict);
    etag = result.etag;
    savedText = text;
    // What the file holds now against what was committed last: by what they hold, as an undo and a redo give back
    // layers that were committed before.
    if (stringifyLayer(committed) === text) setSave('saved');
    // A commit made while the save was on its way has said the file is unsaved already: only its save is due now.
    else if (saveState === 'unsaved' && latest.ok) timer = window.setTimeout(saveNow, saveDelay);
    else scheduleSave();
  }
  /** The file changed underneath us: never overwrite it, never drop our edits, without being told to. */
  function conflict(remote: { layer: Layer; etag?: string }) {
    if (JSON.stringify(remote.layer) === JSON.stringify(layer)) {
      etag = remote.etag;
      savedText = stringifyLayer(layer);
      return setSave('saved');
    }
    theirs = remote;
    window.clearTimeout(timer);
    const dirty = stringifyLayer(layer) !== savedText;
    setSave('conflict');
    banner.replaceChildren(
      h('b', { slot: 'title', text: t.file.changedOnDisk }),
      ` ${dirty ? t.file.changedDirty : t.file.changedClean}`,
      h(
        'div',
        { class: 'ts-actions', slot: 'actions' },
        button(t.file.reload, () => {
          layer = committed = studio.fromLayer(theirs!.layer);
          history.clear();
          drawHistory();
          etag = theirs!.etag;
          savedText = stringifyLayer(layer);
          dismiss('saved');
          build();
        }, { primary: true, 'data-reload': true }),
        button(dirty ? t.file.keepMine : t.file.keepOpen, () => {
          etag = theirs!.etag; // our next save replaces what is on disk now, knowingly
          dismiss('unsaved');
          saveNow();
        }, { 'data-keep-mine': true }),
      ),
    );
    banner.open = true;
  }
  function dismiss(next: SaveState) {
    theirs = null;
    banner.open = false;
    banner.replaceChildren();
    setSave(next);
  }

  // ── what is typed, stepped or dragged ─────────────────────────────────────────────────────────
  // A drag reports a value for every move of the pointer — a picker or a slider, many times a frame — and computing
  // the layer is the whole build: the token engine, the emitter and the checks. So a value shown while it moves is
  // shown at the next frame, the latest one only. A palette's color and a dial are drawn without computing the layer,
  // into the sheet that is there (core.liveProperties, preview.patch); the layer is computed when the value is
  // committed, or once the pointer has rested a moment — and every other value is computed at that frame.
  // A move puts the rest off at once, and the count starts again at the frame that draws it: a move that arrives after
  // a frame has started the count (later in that frame, or before the next one comes) would otherwise not stop it, and
  // a page slow to bring its next frame took a pointer that was still moving for one at rest.
  let frame = 0;
  let resting: number | undefined;
  const REST = 150;
  function follow() {
    window.clearTimeout(resting);
    window.clearTimeout(wording);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const properties = last ? (studio.liveProperties(last, layer) as Record<string, string> | null) : null;
      if (!properties) return update();
      preview.patch(properties);
      window.clearTimeout(resting);
      window.clearTimeout(wording);
      resting = window.setTimeout(update, REST);
    });
  }

  // ── lifecycle ─────────────────────────────────────────────────────────────────────────────────
  // What is typed into a name, a reason or a description is no value (core.valueKey): the page shows it at once —
  // the file, the fields, the checks — and the layer is not computed for it. A reason, a rationale or a palette's
  // description is also written into the model as text (a token's "fixed" reason in Every token): those words catch
  // up once the typing has rested, as a dragged value does.
  let wording: number | undefined;
  const COMPUTE = `${NS}-studio: compute`;
  /** The layer, computed (core.preview): each time it is, a measure on the page's timeline that DevTools shows — the last one is kept. */
  function compute(options?: { worded?: boolean }) {
    cancelAnimationFrame(frame);
    frame = 0;
    window.clearTimeout(resting);
    window.clearTimeout(wording);
    const started = performance.now();
    const before = latest.computation;
    latest = studio.preview(layer, options) as Json;
    if (latest.computation !== before) {
      performance.clearMeasures(COMPUTE);
      performance.measure(COMPUTE, { start: started });
    }
    if (!latest.worded) wording = window.setTimeout(() => update({ worded: true }), REST);
  }
  function update(options?: { worded?: boolean }) {
    compute(options);
    if (latest.model) last = latest;
    if (last) preview.apply(last, contrast);
    preview.stale.hidden = Boolean(latest.model);
    railView.refresh();
    startPoint.refresh();
    drawFileName();
    for (const refresh of refreshers) refresh();
    exportSheet.refresh();
    remember();
  }

  function build() {
    refreshers = [];
    compute();
    if (latest.model) last = latest;
    // A layer that cannot be computed at all still needs controls to fix it: fall back to its base.
    if (!last) last = studio.preview({ id: 'studio-fallback', extends: studio.systems.some((s: Json) => s.id === layer.extends) ? layer.extends : studio.defaultId }) as Json;
    const switched = root.dataset.pane !== pane();
    root.dataset.pane = pane();
    root.dataset.section = section;
    if (switched) {
      drawPanelWidth();
      drawHandle();
    }
    drawFrame();
    // The panel holds the section; Inspect's sheet, while it is open, its tab.
    controls.replaceChildren(...(sectionPanels(ctx, section, inspect ? undefined : place).filter(Boolean) as HTMLElement[]));
    inspectControls.replaceChildren(...((inspect === 'tokens' ? tokensInspect(ctx, tree) : inspect === 'source' ? sourceLevel(ctx) : []).filter(Boolean) as HTMLElement[]));
    a11y.replaceChildren(section === 'a11y' ? accessibilityPanel() : '');
    drawFile();
    update();
  }

  // ── the layer in the address (`address`) ──────────────────────────────────────────────────────
  // Written a moment after each commit, in place of the address the tab has (the Back button still leaves the Studio):
  // a link copied from the address bar opens the Studio on this layer. An untouched layer writes none. A layer that
  // arrives in the address — the page opened from a link, or a link pasted into this tab — is shown, and the one this
  // browser kept is not written over: it stays the one kept until the person edits the link's layer or keeps it, and
  // the notice above the frame leads back to it.
  //
  // The layer is packed asynchronously, and a busy page may take longer to pack it than the person takes to the next
  // step: a step's code that comes back after a later step asked for its own write, or after a link's layer arrived, is
  // not written — it would put the step before back in the address (an undo whose address kept the layer undone).
  let addressTimer: number | undefined;
  /** Counts the writes asked for, and the links read: a write whose turn has passed writes nothing. */
  let addressTurn = 0;
  let written: string | null = linked ? layerParam(location.hash) : null;
  function writeAddress() {
    window.clearTimeout(addressTimer);
    const turn = ++addressTurn;
    addressTimer = window.setTimeout(async () => {
      const text = stringifyLayer(committed);
      let code: string | null;
      try {
        code = text === stringifyLayer(studio.blank()) ? null : await packLayer(text);
      } catch {
        // The page is going away under the compression (WebKit fails its stream then): there is no address to write.
        return;
      }
      if (!live || turn !== addressTurn || code === written) return;
      written = code;
      window.history.replaceState(window.history.state, '', `${location.pathname}${location.search}${withLayer(location.hash, code)}`);
    }, 250);
  }
  /**
   * Show the layer of a link, under its banner. The layer this browser kept — `kept`, unless one is already set aside —
   * is set aside when it holds anything the link's does not, and the banner names the two and leads back to it or keeps
   * the link's. An untouched layer is no work to lose: the banner only says where the layer came from, and may be put
   * away. The same layer is no news: there is no banner.
   */
  function showShared(next: Layer, kept: Layer) {
    const aside = mine ?? kept;
    layer = committed = next;
    history.clear();
    drawHistory();
    const nameOf = (each: Layer) => isolated(each.name || each.id);
    const baseOf = (each: Layer) => isolated(studio.systems.find((system: Json) => system.id === each.extends)?.name ?? each.extends);
    if (stringifyLayer(aside) === stringifyLayer(next)) {
      mine = null;
      sharedBanner.open = false;
      return;
    }
    const fresh = stringifyLayer(aside) === stringifyLayer(studio.blank());
    mine = fresh ? null : aside;
    const exportIt = button(t.shared.export, () => exportSheet.open(), { 'data-export-shared': true });
    sharedBanner.closable = fresh;
    sharedBanner.replaceChildren(
      h('b', { slot: 'title' }, rich((at) => t.shared.title(at(nameOf(next)), at(baseOf(next))))),
      h('span', {}, fresh ? t.shared.fresh : rich((at) => t.shared.body(at(nameOf(aside))))),
      h(
        'div',
        { class: 'ts-actions', slot: 'actions' },
        fresh ? null : button(t.shared.keep, () => keepShared(t.shared.kept), { primary: true, 'data-keep-shared': true }),
        fresh ? null : button(t.shared.mine, () => backToMine(), { 'data-back-to-mine': true }),
        exportIt,
      ),
    );
    sharedBanner.open = true;
  }
  /** The link's layer is the person's from now on: kept in this browser, in the place of the one set aside. */
  function keepShared(said: string) {
    mine = null;
    sharedBanner.open = false;
    remember();
    ctx.announce(said);
  }
  /** Back to the layer this browser kept: drawn, and written into the address in the place of the link's. */
  function backToMine() {
    if (!mine) return;
    const inside = sharedBanner.contains(document.activeElement);
    layer = committed = mine;
    mine = null;
    sharedBanner.open = false;
    history.clear();
    build();
    drawHistory();
    remember();
    writeAddress();
    if (inside) inspector.focus({ preventScroll: true });
    ctx.announce(t.shared.back);
  }
  /** The layer of the address, or `null` when it holds none, or none that can be read (a link cut short is left alone). */
  async function readAddress(): Promise<Layer | null> {
    const code = layerParam(location.hash);
    if (!code) return null;
    // The link's layer is the address now: a write of the layer before, asked for and not yet done, is not done.
    window.clearTimeout(addressTimer);
    addressTurn++;
    try {
      written = code;
      return studio.fromLayer(await unpackLayer(code));
    } catch {
      return null;
    }
  }
  const onHash = () => {
    if (layerParam(location.hash) === written) return;
    readAddress().then((next) => {
      if (!live || !next) return;
      showShared(next, committed);
      build();
    });
  };
  let live = true;
  if (linked && layerParam(location.hash)) {
    // Read before the first drawing, so that the layer of the link is the first one drawn.
    readAddress().then((next) => {
      if (!live) return;
      if (next) showShared(next, layer);
      build();
      remember();
    });
  } else build();
  if (linked) addEventListener('hashchange', onHash);
  let stopWatching = () => {};
  /** The host's local parent layers, before anything that extends them is computed. A host without them has none. */
  const loadParents = async () => studio.setParents(adapter?.parents ? await adapter.parents().catch(() => []) : []);
  if (adapter) {
    loadParents()
      .then(() => adapter.load())
      .then((loaded) => {
        layer = committed = studio.fromLayer(loaded.layer);
        history.clear();
        drawHistory();
        draft.belongsTo(layer.id);
        etag = loaded.etag;
        savedText = stringifyLayer(layer);
        saveState = 'saved';
        build();
        stopWatching =
          adapter.watch?.(
            (remote) => remote.etag !== etag && conflict(remote),
            // A parent changed on disk: what this layer inherits changed, so everything is computed again.
            () => loadParents().then(build),
          ) ?? stopWatching;
      })
      .catch((error: Error) => setSave('error', error.message));
  }

  // For scripts and agents driving the page: the same layer the controls edit.
  const api = {
    getState: () => ({ layer: structuredClone(layer), section, inspect, locks: [...locks], contrast, saveState, draft: draft.text, canUndo: history.canUndo, canRedo: history.canRedo, export: exportSheet.state() }),
    getLayer: () => structuredClone(layer),
    setLayer: (next: Layer) => ctx.commit(studio.fromLayer(next), { rebuild: true }),
    /** Load a layer in the place of the layer, as the start point's Import a file… does, without asking; throws what kept it out. */
    importLayer: (input: string | object) => {
      const problems = loadLayer(typeof input === 'string' ? input : JSON.stringify(input));
      if (problems.length) throw new Error(problems.join('\n'));
    },
    /** Start the layer from a start point of the bar (`studio.startPoints()`), as its menu does. */
    startFrom: (id: string) => startFrom(id),
    /** Show a section of the rail in the panel, or open Inspect (`{ inspect: 'tokens' | 'source' }`). */
    show: (to: Place) => show(to),
    /** Every row that is not locked, another of its values. */
    shuffle: () => shuffleRows(),
    /** Open Export, at one of its tabs; close it. */
    openExport: (tab?: 'file' | 'command' | 'css' | 'next') => exportSheet.open(tab),
    closeExport: () => exportSheet.close(),
    setContrast: (next: Contrast) => ((contrast = next), build()),
    undo: () => undo(),
    redo: () => redo(),
    /** One operation on one token, or `null` to revert it; returns the problem, if it was not written. */
    applyOperation: (id: string, op: Json | null) => {
      const result = studio.applyOperation(layer, id, op) as Json;
      if (!result.problem) ctx.commit(result.layer, { rebuild: true });
      return result.problem ?? null;
    },
    /** `{ vocabulary, tokens? }`; returns the problem, if it was not written. */
    addExtension: (fragment: Json) => {
      const result = studio.addExtension(layer, fragment) as Json;
      if (!result.problem) ctx.commit(result.layer, { rebuild: true });
      return result.problem ?? null;
    },
    getWarnings: () => [...(last?.warnings ?? [])],
    getProblems: () => [...(latest.problems ?? [])],
    /** The words a component on this page needed and nobody gave (`missingWords()` of @tanrei/web): empty, or a defect. */
    missingWords: () => missingWords(),
    describe: (id: string) => (last ? studio.describe(last, id) : null),
    /** The preview: which screen and mode it shows, and the parts a set of tokens reaches (Ctx.highlight). */
    getPreview: () => preview.state(),
    setScreen: preview.setScreen,
    setMode: preview.setMode,
    highlight: preview.highlight,
    clearHighlight: preview.clearHighlight,
    save: () => saveNow(),
    destroy: () => {
      stopWatching();
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.clearTimeout(resting);
      window.clearTimeout(wording);
      window.clearTimeout(addressTimer);
      live = false;
      document.removeEventListener('keydown', onKey);
      removeEventListener('hashchange', onHash);
      narrow.removeEventListener('change', placeRail);
      for (const stop of unfit) stop();
      resized.disconnect();
    },
  };
  (window as Json)[`${NS}Studio`] = api;
  return api;
}
