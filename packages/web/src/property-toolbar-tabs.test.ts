// Property tests of the two components that rove one Tab stop over a row of items: the toolbar and the tabs. Each
// sequence mounts one of them on a page of its own and takes a seeded run of steps — the length the layout offers
// changed across the toolbar's overflow and the tabs' scroll, the arrow keys, Home, End, Enter, Space, Escape, Tab and
// Shift+Tab, a press, a drag of the tabs' thumb and a wheel over their strip, the product's script setting a value or
// disabling an item, the size and the direction switched, the container hidden and shown — and after every step checks
// what the specs say holds whatever came before:
//
//   one stop     the row is one Tab stop: exactly one item at tabindex 0, enabled and drawn — the toolbar's item focused
//                last, or the overflow button once that item is hidden, or the first enabled item (TBR-10, TBR-21); the
//                tabs' selected tab (TAB-12, TAB-2); Tab from before the row lands on it
//   focus        focus is where the step puts it — the next or previous enabled item by the arrow keys, wrapping, Home
//                and End to the ends, mirrored in right-to-left, the orthogonal arrows of a column or a row (TBR-10,
//                TBR-7, TAB-12, TAB-42, TAB-54, TAB-21) — and, inside the row, never on an item that is hidden, disabled
//                or not drawn (TBR-21, TBR-10, TAB-2)
//   overflow     the toolbar's hidden items are the last of those that may be hidden, in reading order; the overflow
//                button is drawn exactly while one is; the toolbar stays inside the length it is offered and keeps its
//                size across its axis (TBR-18, TBR-19); its open menu holds exactly the hidden items, in reading order,
//                a toggle as a checkbox row with its state, disabled while the item is (TBR-20)
//   choices      a toggle's state and its pressed or checked state for assistive technology, a selection group's value
//                and values (TBR-9, TBR-28); the tabs' value, its one selected tab, its roles and its one panel shown
//                (TAB-11, TAB-13, TAB-42, TAB-55), a second row of the same group following the choice (TAB-36, TAB-37)
//   thumb        the tabs draw one thumb, on the selected tab, in its state layer's box (TAB-16, TAB-17, TAB-24)
//   in view      the selected tab is wholly inside a strip that scrolls after it was selected, after keyboard focus
//                reached it and after the direction switched, until a wheel scrolls the strip (TAB-15, TAB-31, TAB-44)
//   reasons      a step emits exactly what the spec says it does — a click and a change only from the item activated,
//                once (TBR-9, TBR-10, TBR-20, TBR-28), a tabs' change once, from the row a person chose on (TAB-1, TAB-2,
//                TAB-12, TAB-29, TAB-37) — and nothing for a move of focus, a resize, a direction or size switched, a
//                wheel, a value the product set or an item disabled
//
// The generator and its seeds are test/property-toolbar-tabs/sequence.ts: a failure prints the seed, the page and the
// steps taken, and `TANREI_PROPERTY_REPLAY` runs those steps again (take steps out of the list to shrink it).
import { type Page, expect, test } from '@playwright/test';
import { askForFrame, rewrite } from '../test/frame-asked.js';
import { loadSpec, mountFixtures, tab } from '../test/harness.js';
import { motionEnded } from '../test/motions.js';
import { restyle } from '../test/restyle.js';
import { STOPPED_AFTER } from '../test/stopped-release.js';
import { type ThumbPiece, readThumb } from '../test/thumb.js';
import { type Action, type Key, type PageConfig, BASE_SEED, REPLAY, RUNS, STEPS, TABS, nextAction, pageConfig, random, sequenceSeed } from '../test/property-toolbar-tabs/sequence.js';

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

// ── The pages ──

/** The toolbar's items in reading order: label, glyph, and what each is. Groups hold 2–4 and 5–7 where they are drawn. */
const TOOLBAR: { label: string; glyph: string; toggle?: boolean; value?: string; selected?: boolean }[] = [
  { label: 'Undo', glyph: 'undo' },
  { label: 'Redo', glyph: 'redo' },
  { label: 'Bold', glyph: 'format_bold', toggle: true, value: 'bold', selected: true },
  { label: 'Italic', glyph: 'format_italic', toggle: true, value: 'italic' },
  { label: 'Underline', glyph: 'format_underlined', toggle: true, value: 'underline' },
  { label: 'Align left', glyph: 'format_align_left', toggle: true, value: 'left', selected: true },
  { label: 'Align center', glyph: 'format_align_center', toggle: true, value: 'center' },
  { label: 'Align right', glyph: 'format_align_right', toggle: true, value: 'right' },
  { label: 'Mark', glyph: 'ink_highlighter', toggle: true },
  { label: 'Print', glyph: 'print' },
  { label: 'Delete', glyph: 'delete' },
];
const VALUES = ['overview', 'activity', 'settings', 'deployments', 'analytics', 'logs', 'billing'] as const;
/** The second row of a group has every tab but this one: a choice it has no tab for leaves it as it was (TAB-36). */
const MISSING_IN_SECOND = 'logs';

function toolbarMarkup(config: PageConfig) {
  const item = (n: number) => {
    const it = TOOLBAR[n]!;
    // Without groups the alignment buttons are plain actions, and the style toggles independent ones.
    const toggle = it.toggle && (config.groups || n < 5 || n === 8);
    const attrs = [`variant="text"`, `label="${it.label}"`, toggle ? 'toggle' : '', toggle && it.value ? `value="${it.value}"` : '', toggle && it.selected && !config.groups ? 'selected' : '', config.never === n ? 'toolbar-overflow="never"' : ''];
    return `<tanrei-button ${attrs.filter(Boolean).join(' ')}><span slot="icon">${it.glyph}</span></tanrei-button>`;
  };
  const run = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => item(from + i)).join('');
  const middle = config.groups
    ? `<tanrei-toolbar-group label="Text style" selection="multiple" values="bold">${run(2, 5)}</tanrei-toolbar-group><tanrei-toolbar-group label="Alignment" selection="single" value="left">${run(5, 8)}</tanrei-toolbar-group>`
    : `${run(2, 5)}<tanrei-divider></tanrei-divider>${run(5, 8)}`;
  const size = config.size ? ` size="${config.size}"` : '';
  const along = config.orientation === 'vertical' ? `display: block; block-size: ${config.length}px;` : `display: block; inline-size: ${config.length}px;`;
  return `<section id="w" style="${along}"><tanrei-toolbar id="s" label="Edit" overflow-label="More actions" orientation="${config.orientation}"${size}>${run(0, 2)}<tanrei-divider></tanrei-divider>${middle}${run(8, 11)}</tanrei-toolbar></section>`;
}

/** The first value of each row: the first row's from the page, the second's another of its enabled tabs. */
function firstValues(config: PageConfig): [string, string] {
  let first = config.value;
  if (first === config.disabled) first = (first + 1) % TABS;
  let second = (first + 2) % TABS;
  if (VALUES[second] === MISSING_IN_SECOND) second = (second + 1) % TABS;
  return [VALUES[first]!, VALUES[second]!];
}

function tabsMarkup(config: PageConfig) {
  const [first, second] = firstValues(config);
  const row = (id: string, values: readonly string[], value: string, disabled: number) => {
    const tabs = values.map((v, n) => `<tanrei-tab value="${v}" label="${v[0]!.toUpperCase()}${v.slice(1)}"${n === disabled ? ' disabled' : ''}></tanrei-tab>`).join('');
    const panels = config.panels ? values.map((v) => `<tanrei-tab-panel value="${v}"><p>About ${v}</p></tanrei-tab-panel>`).join('') : '';
    const attrs = [`id="${id}"`, `label="Sections ${id}"`, `value="${value}"`, `size="${config.size}"`, `orientation="${config.orientation}"`, config.fullWidth ? 'full-width' : '', config.shared ? 'group="sections"' : ''];
    const style = config.orientation === 'vertical' ? ` style="block-size: ${config.length}px"` : '';
    return `<tanrei-tabs ${attrs.filter(Boolean).join(' ')}${style}>${tabs}${panels}</tanrei-tabs>`;
  };
  const along = config.orientation === 'vertical' ? 'inline-size: 560px;' : `inline-size: ${config.length}px;`;
  const second$ = config.shared ? row('t', VALUES.filter((v) => v !== MISSING_IN_SECOND), second, -1) : '';
  return `<section id="w" style="display: flex; flex-direction: column; gap: 16px; ${along}">${row('s', VALUES, first, config.disabled)}${second$}</section>`;
}

async function mount(page: Page, config: PageConfig) {
  await page.setViewportSize({ width: 1000, height: 800 });
  await mountFixtures(page, loadSpec(config.component), { icons: true, fixtures: [], reducedMotion: config.reducedMotion });
  const markup = config.component === 'toolbar' ? toolbarMarkup(config) : tabsMarkup(config);
  const html = `<div id="stage" dir="${config.dir}" style="display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 8px 48px; min-block-size: 760px; box-sizing: border-box;">
    <button id="before" type="button">Before</button>${markup}<button id="other" type="button">Other</button>
  </div>`;
  await rewrite(
    page.locator('main'),
    (main, [content, component]) => {
      main.style.display = 'block';
      main.style.padding = '0';
      main.innerHTML = content;
      const log: string[] = [];
      (window as unknown as { log: string[] }).log = log;
      if (component === 'toolbar') {
        const bar = document.getElementById('s')!;
        bar.addEventListener('click', (event) => {
          // An item's click, from its own button or from the overflow menu's row that stands for it; the overflow
          // button's own is the toolbar's, retargeted to the toolbar.
          const item = (event.target as Element).closest('tanrei-button');
          if (item && bar.contains(item)) log.push(`click:${item.getAttribute('label')}`);
        });
        bar.addEventListener('change', (event) => {
          const target = event.target as Element & { selected?: boolean };
          const detail = ((event as CustomEvent).detail ?? {}) as { value?: string; values?: string[]; selected?: boolean };
          if (target.localName === 'tanrei-toolbar-group') log.push(`group:${target.getAttribute('label')}:${detail.value ?? ''}:${(detail.values ?? []).join(',')}`);
          else if (target.localName === 'tanrei-button') log.push(`change:${target.getAttribute('label')}:${detail.selected}`);
          else log.push(`change:${target.localName}`);
        });
      } else {
        document.addEventListener('change', (event) => {
          const target = event.target as Element;
          if (target.localName === 'tanrei-tabs') log.push(`change:${target.id}:${((event as CustomEvent).detail as { value: string }).value}`);
        });
      }
    },
    [html, config.component] as const,
  );
  await page.evaluate(async () => {
    const hosts = [...document.querySelectorAll('tanrei-toolbar, tanrei-tabs, tanrei-tab, tanrei-button, tanrei-toolbar-group')];
    await Promise.all([...new Set(hosts.map((el) => el.localName))].map((name) => customElements.whenDefined(name)));
    await Promise.all(hosts.map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
  });
  await settle(page);
}

const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log.slice());

/** Until what the step set off has played out: a frame, every motion in every tree of the page, two frames more. */
async function settle(page: Page) {
  await askForFrame(page);
  await motionEnded(page);
  await askForFrame(page);
  await askForFrame(page);
}

/** The pointer rests where no item is: the window's bottom-left corner, under the stage's padding. */
const park = async (page: Page) => {
  const { vh } = await page.evaluate(() => ({ vh: document.documentElement.clientHeight }));
  await page.mouse.move(2, vh - 2);
};

// ── What the page shows ──

interface ItemSeen {
  label: string;
  drawn: boolean;
  disabled: boolean;
  tabindex: string | null;
  toggle: boolean;
  selected: boolean;
  value: string;
  /** The native button's role, aria-pressed and aria-checked. */
  role: string | null;
  pressed: string | null;
  checked: string | null;
  /** The selection group it is a member of (0 multiple, 1 single), or -1. */
  group: number;
  never: boolean;
}

interface ToolbarSeen {
  shown: boolean;
  items: ItemSeen[];
  overflow: { drawn: boolean; tabindex: string | null; expanded: string | null };
  menu: { open: boolean; rows: { label: string; kind: string; checked: boolean; disabled: boolean }[] };
  groups: { label: string; selection: string; value: string; values: string[] }[];
  focus: string;
  box: Box;
  section: Box;
  role: string | null;
  orientation: string | null;
  dir: string;
}

const observeToolbar = (page: Page): Promise<ToolbarSeen> =>
  page.evaluate(() => {
    const bar = document.getElementById('s') as HTMLElement;
    const root = bar.shadowRoot!;
    const section = document.getElementById('w') as HTMLElement;
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const drawn = (el: Element | null) => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0 && !el.hasAttribute('data-off');
    const groups: Element[] = [...bar.querySelectorAll('tanrei-toolbar-group')];
    const items = [...bar.querySelectorAll('tanrei-button')].map((el) => {
      const own = el as HTMLElement & { selected?: boolean };
      const native = el.shadowRoot!.querySelector('button');
      return {
        label: el.getAttribute('label') ?? '',
        drawn: drawn(el),
        disabled: el.hasAttribute('disabled'),
        tabindex: el.getAttribute('tabindex'),
        toggle: el.hasAttribute('toggle'),
        selected: !!own.selected,
        value: el.getAttribute('value') ?? '',
        role: native?.getAttribute('role') ?? null,
        pressed: native?.getAttribute('aria-pressed') ?? null,
        checked: native?.getAttribute('aria-checked') ?? null,
        group: el.parentElement?.localName === 'tanrei-toolbar-group' ? groups.indexOf(el.parentElement) : -1,
        never: el.getAttribute('toolbar-overflow') === 'never',
      };
    });
    const overflow = root.querySelector('.overflow');
    const menu = root.querySelector('.overflow-menu') as (HTMLElement & { open?: boolean }) | null;
    const rows = menu ? [...menu.querySelectorAll(':scope > tanrei-menu-group > *')] : [];
    const active = document.activeElement;
    let focus = 'body';
    if (active && active !== document.body) {
      if (active.id === 'before' || active.id === 'other') focus = `#${active.id}`;
      else if (active === bar) {
        const inner = root.activeElement;
        focus = !inner ? 'toolbar' : inner === overflow ? 'overflow' : inner.closest('.overflow-menu') ? (inner.localName === 'tanrei-menu' ? 'menu' : `row:${inner.getAttribute('label')}`) : `toolbar:${inner.localName}`;
      } else if (bar.contains(active)) {
        const item = active.closest('tanrei-button');
        focus = item ? `item:${item.getAttribute('label')}` : `in:${active.localName}`;
      } else focus = active.localName;
    }
    return {
      shown: section.style.display !== 'none',
      items,
      overflow: { drawn: drawn(overflow), tabindex: overflow?.getAttribute('tabindex') ?? null, expanded: overflow?.shadowRoot?.querySelector('button')?.getAttribute('aria-expanded') ?? null },
      menu: {
        open: !!menu?.open,
        rows: rows.map((row) => ({ label: row.getAttribute('label') ?? '', kind: row.localName, checked: row.hasAttribute('checked'), disabled: row.hasAttribute('disabled') })),
      },
      groups: groups.map((g) => {
        // The group's own members, through a cast: its element type is the component's class.
        const own = g as unknown as { value?: string; values?: string[] };
        return { label: g.getAttribute('label') ?? '', selection: g.getAttribute('selection') ?? '', value: own.value ?? '', values: [...(own.values ?? [])] };
      }),
      focus,
      box: box(bar),
      section: box(section),
      role: bar.getAttribute('role'),
      orientation: bar.getAttribute('aria-orientation'),
      dir: (document.getElementById('stage') as HTMLElement).dir,
    };
  });

interface TabSeen {
  value: string;
  disabled: boolean;
  tabindex: string | null;
  role: string | null;
  /** aria-selected in a tab list, aria-checked in a radio group. */
  selected: string | null;
  ariaDisabled: string | null;
  drawn: boolean;
  /** Wholly inside the strip's box; its centre inside it. */
  inView: boolean;
  centreInView: boolean;
}

interface RowSeen {
  id: string;
  value: string | null;
  role: string | null;
  orientation: string | null;
  tabs: TabSeen[];
  panels: { value: string; shown: boolean }[];
  drawn: boolean;
}

interface TabsSeen {
  shown: boolean;
  rows: RowSeen[];
  focus: string;
  dir: string;
}

const observeTabs = (page: Page): Promise<TabsSeen> =>
  page.evaluate(() => {
    const section = document.getElementById('w') as HTMLElement;
    const rows = [...document.querySelectorAll('tanrei-tabs')].map((row) => {
      const root = row.shadowRoot!;
      const list = root.querySelector('[part~="tablist"]');
      const scroller = root.querySelector('.scroller');
      const s = scroller?.getBoundingClientRect();
      const tabs = [...row.querySelectorAll(':scope > tanrei-tab')].map((tab) => {
        const r = tab.getBoundingClientRect();
        const drawn = tab.getClientRects().length > 0 && r.width > 0;
        const inside = !!s && drawn && r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1;
        const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
        // Its centre in the strip and in the window: where a pointer can press it.
        const centre = !!s && drawn && cx > s.left + 2 && cx < s.right - 2 && cy > s.top + 2 && cy < s.bottom - 2 && cx > 0 && cx < innerWidth && cy > 0 && cy < innerHeight;
        return {
          value: tab.getAttribute('value') ?? '',
          disabled: tab.hasAttribute('disabled'),
          tabindex: tab.getAttribute('tabindex'),
          role: tab.getAttribute('role'),
          selected: tab.getAttribute('aria-selected') ?? tab.getAttribute('aria-checked'),
          ariaDisabled: tab.getAttribute('aria-disabled'),
          drawn,
          inView: inside,
          centreInView: centre,
        };
      });
      const panels = [...row.querySelectorAll(':scope > tanrei-tab-panel')].map((panel) => ({ value: panel.getAttribute('value') ?? '', shown: (panel as HTMLElement).checkVisibility() }));
      return { id: row.id, value: (row as HTMLElement & { value: string | null }).value, role: list?.getAttribute('role') ?? null, orientation: list?.getAttribute('aria-orientation') ?? null, tabs, panels, drawn: row.getClientRects().length > 0 };
    });
    const active = document.activeElement;
    let focus = 'body';
    if (active && active !== document.body) {
      if (active.id === 'before' || active.id === 'other') focus = `#${active.id}`;
      else if (active.localName === 'tanrei-tab') focus = `tab:${active.closest('tanrei-tabs')!.id}:${active.getAttribute('value')}`;
      else if (active.localName === 'tanrei-tab-panel') focus = `panel:${active.closest('tanrei-tabs')!.id}:${active.getAttribute('value')}`;
      else if (active.localName === 'tanrei-tabs') focus = `row:${active.id}:${active.shadowRoot?.activeElement?.className ?? ''}`;
      else focus = active.localName;
    }
    return { shown: section.style.display !== 'none', rows, focus, dir: (document.getElementById('stage') as HTMLElement).dir };
  });

// ── Expectations ──

/** Where focus must be after a step: one descriptor (or one of several), 'kept' (where it was), or null (not checked). */
type FocusRule = string | string[] | 'kept' | null;

interface Want {
  /** The events the step must emit, as one of these lists (each compared sorted). */
  events: string[][];
  focus: FocusRule;
}

const sorted = (list: readonly string[]) => [...list].sort();
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((one, i) => one === b[i]);
const oneOf = (heard: string[], allowed: string[][]) => allowed.some((list) => sameList(sorted(list), sorted(heard)));
const focusOk = (rule: FocusRule, now: string, before: string) => rule === null || (rule === 'kept' ? now === before : Array.isArray(rule) ? rule.includes(now) : now === rule);

/** What the toolbar's step did beyond what the action says: the item it acted on, by its index among the items. */
interface Done {
  item?: number;
  /** A menu row activated by Space (MNU-6: a checkbox row then stays open). */
  space?: boolean;
  /** Tabs: the row and the value a press, a drag or a script chose, and the tab under the pointer at a drag's release. */
  row?: 0 | 1;
  value?: string;
  pointed?: string | null;
}

/** The toolbar's model: the state each toggle and group must have, and which element is its Tab stop. */
interface ToolbarModel {
  selected: boolean[];
  stop: string | null;
  /** Its length across its axis at each size it was drawn at (TBR-19). */
  cross: Map<string, number>;
  size: string;
  /** The items the product disabled, enabled or selected while the overflow menu was open, until it closes (`toolbarProblems`). */
  stale: Set<string>;
}

/** What activating item `n` does from `seen` (TBR-9, TBR-28): its events, and the toggles' states after it. */
function activation(seen: ToolbarSeen, n: number, selected: boolean[]): { events: string[]; selected: boolean[] } {
  const it = seen.items[n]!;
  const next = selected.slice();
  if (it.disabled) return { events: [], selected: next };
  const click = `click:${it.label}`;
  if (!it.toggle) return { events: [click], selected: next };
  const group = it.group >= 0 ? seen.groups[it.group]! : null;
  if (!group || group.selection === 'none') {
    next[n] = !next[n];
    return { events: [click, `change:${it.label}:${next[n]}`], selected: next };
  }
  const members = seen.items.map((each, i) => ({ each, i })).filter(({ each }) => each.group === it.group);
  if (group.selection === 'single') {
    if (next[n]) return { events: [click], selected: next };
    for (const { i } of members) next[i] = i === n;
    return { events: [click, `group:${group.label}:${it.value}:`], selected: next };
  }
  next[n] = !next[n];
  const values = members.filter(({ i }) => next[i]).map(({ each }) => each.value);
  return { events: [click, `group:${group.label}::${values.join(',')}`], selected: next };
}

/** The toolbar's stops in arrow-key order: each drawn enabled item, then the overflow button while it is drawn (TBR-10, TBR-21). */
const toolbarStops = (seen: ToolbarSeen) => [...seen.items.filter((it) => it.drawn && !it.disabled).map((it) => `item:${it.label}`), ...(seen.overflow.drawn ? ['overflow'] : [])];
/** The element at tabindex 0, as a focus descriptor; every one there is, to see two. */
const toolbarStopsAtZero = (seen: ToolbarSeen) => [...seen.items.filter((it) => it.tabindex === '0').map((it) => `item:${it.label}`), ...(seen.overflow.tabindex === '0' ? ['overflow'] : [])];

/** Where an arrow key, Home or End moves focus from `index` among `count` stops, or undefined for a key that moves nothing. */
function moved(key: Key, index: number, count: number, forward: string[], backward: string[]): number | undefined {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (forward.includes(key)) return (index + 1) % count;
  if (backward.includes(key)) return (index - 1 + count) % count;
  return undefined;
}

type ToolbarWant = Want & { selected: boolean[]; menuOpen?: boolean | null };

/** What each step owes, from what the page showed before it (and, for where focus goes, after it). */
function expectToolbar(config: PageConfig, action: Action, done: Done, before: ToolbarSeen, model: ToolbarModel, after: ToolbarSeen | null, engine: string): ToolbarWant {
  const selected = model.selected.slice();
  const quiet = { events: [[]] as string[][], selected };
  const vertical = config.orientation === 'vertical';
  const inToolbar = before.focus.startsWith('item:') || before.focus === 'overflow';
  const inMenu = before.menu.open && (before.focus.startsWith('row:') || before.focus === 'menu');
  // The first row of the menu that takes focus as it opens (MNU-1): its first enabled row, which stands for the first
  // enabled hidden item.
  const hidden = before.items.filter((it) => !it.drawn);
  const firstRow = hidden.find((it) => !it.disabled);
  switch (action.kind) {
    case 'key': {
      const key = action.key;
      if (inMenu) {
        if (key === 'Escape') return { ...quiet, focus: 'overflow', menuOpen: false };
        if (key === 'Enter' || key === 'Space') {
          const label = before.focus.slice('row:'.length);
          const n = before.items.findIndex((it) => it.label === label);
          if (n < 0) return { ...quiet, events: [[]], focus: null, menuOpen: null };
          const act = activation(before, n, selected);
          // MNU-6: a checkbox row activated by Space keeps the menu open; any other activation closes it (TBR-20).
          const stays = key === 'Space' && before.items[n]!.toggle;
          return { events: [act.events], selected: act.selected, focus: stays ? 'kept' : 'overflow', menuOpen: stays };
        }
        // The menu's own keys move among its rows, and activate nothing.
        return { ...quiet, focus: before.focus.startsWith('row:') ? before.menu.rows.filter((row) => !row.disabled).map((row) => `row:${row.label}`) : null, menuOpen: true };
      }
      if (!inToolbar) return { ...quiet, focus: 'kept' };
      if (key === 'Escape') return { ...quiet, focus: 'kept' };
      // An engine may leave focus on an item of a container just hidden until its next focus fixup: its own keys still
      // act on it, and the arrows are not checked, since nothing is drawn to move among.
      if (!before.shown && key !== 'Enter' && key !== 'Space') return { ...quiet, focus: null };
      if (key === 'Enter' || key === 'Space') {
        if (before.focus === 'overflow') return { ...quiet, focus: firstRow ? `row:${firstRow.label}` : null, menuOpen: true };
        const n = before.items.findIndex((it) => `item:${it.label}` === before.focus);
        const act = activation(before, n, selected);
        return { events: [act.events], selected: act.selected, focus: 'kept' };
      }
      const stops = toolbarStops(before);
      const index = stops.indexOf(before.focus);
      const rtl = before.dir === 'rtl';
      // TBR-10, TBR-7: Right and Left in a row (mirrored in right-to-left), Down and Up in a column; the others not named.
      const [forward, backward] = vertical ? [['ArrowDown'], ['ArrowUp']] : rtl ? [['ArrowLeft'], ['ArrowRight']] : [['ArrowRight'], ['ArrowLeft']];
      const target = moved(key, index, stops.length, forward, backward);
      // The arrows across the axis are not the toolbar's (TBR-10 names none): focus is not checked, nothing is emitted.
      if (target === undefined) return { ...quiet, focus: null };
      return { ...quiet, focus: stops[target]! };
    }
    case 'tab-in':
      // TBR-10: Tab from before the toolbar lands on its one stop. Focus moved out of an open menu closes it (MNU-5).
      return { ...quiet, focus: before.shown ? toolbarStopsAtZero(before)[0] ?? null : '#other', menuOpen: false };
    case 'tab': {
      // MNU-5: Tab or Shift+Tab in the menu closes it and moves on from its anchor, the overflow button: forward past the
      // toolbar; backward to what stands before its Tab stop, which is the overflow button only while it is the stop.
      if (inMenu) return { ...quiet, focus: action.back ? (before.overflow.tabindex === '0' ? '#before' : null) : '#other', menuOpen: false };
      // Shift+Tab from a focused item that is not the stop (WebKit's overflow button: see `focusMakesStop`) reaches the stop.
      if (inToolbar) return { ...quiet, focus: action.back ? (toolbarStopsAtZero(before)[0] === before.focus ? '#before' : null) : '#other' };
      if (before.focus === '#before' && !action.back) return { ...quiet, focus: before.shown ? toolbarStopsAtZero(before)[0] ?? null : '#other' };
      if (before.focus === '#other' && action.back) return { ...quiet, focus: before.shown ? toolbarStopsAtZero(before)[0] ?? null : '#before' };
      return { ...quiet, focus: null };
    }
    case 'press': {
      const n = done.item!;
      const act = activation(before, n, selected);
      const it = before.items[n]!;
      // A press focuses the item where the engine gives a button focus on a click; WebKit gives it none, and takes focus
      // from where it was to the page. A disabled item takes none (BTN-2).
      return { events: [act.events], selected: act.selected, focus: it.disabled ? null : [`item:${it.label}`, before.focus, ...(engine === 'webkit' ? ['body'] : [])] };
    }
    case 'overflow':
      return { ...quiet, focus: firstRow ? `row:${firstRow.label}` : null, menuOpen: true };
    case 'menu-row': {
      const n = done.item!;
      const act = activation(before, n, selected);
      const stays = !!done.space && before.items[n]!.toggle;
      return { events: [act.events], selected: act.selected, focus: stays ? `row:${before.items[n]!.label}` : 'overflow', menuOpen: stays };
    }
    case 'script-value': {
      // TBR-28: the product sets value or values, the members follow, and nothing is emitted.
      const g = done.row ?? 0;
      const members = before.items.map((it, i) => ({ it, i })).filter(({ it }) => it.group === g);
      const values = (done.value ?? '').split(',').filter(Boolean);
      for (const { it, i } of members) selected[i] = values.includes(it.value);
      return { ...quiet, focus: 'kept' };
    }
    case 'resize':
    case 'size': {
      // An open menu whose items change is closed with focus back on its anchor, which may be gone: where focus goes then
      // is not the spec's, nor whether a menu whose items stayed the same stays open.
      if (before.menu.open) return { ...quiet, focus: null, menuOpen: null };
      // TBR-21: an item hidden with focus hands it to the overflow button. The overflow button gone with focus: the
      // spec does not say where focus goes.
      const on = before.items.find((it) => `item:${it.label}` === before.focus);
      const gone = !!on && !!after && !after.items.find((it) => it.label === on.label)!.drawn;
      return { ...quiet, focus: gone ? 'overflow' : before.focus === 'overflow' && after && !after.overflow.drawn ? null : 'kept', menuOpen: false };
    }
    case 'dir':
      // TBR-15: drawn for the new direction at once, keeping focus and the Tab stop.
      return { ...quiet, focus: 'kept', menuOpen: before.menu.open };
    case 'hide':
      // An element hidden with focus loses it to the page (the browser's focus fixup); MNU-65: the menu's anchor is gone.
      return { ...quiet, focus: inToolbar || inMenu ? null : 'kept', menuOpen: false };
    case 'show':
      return { ...quiet, focus: 'kept', menuOpen: false };
    case 'disable':
      return { ...quiet, focus: 'kept', menuOpen: before.menu.open };
    case 'focus-elsewhere':
      // MNU-5: focus moved out of an open menu closes it.
      return { ...quiet, focus: '#other', menuOpen: false };
    case 'drag':
    case 'wheel':
      return { ...quiet, focus: 'kept' };
  }
}

/** The problems with the toolbar now, or an empty list. */
function toolbarProblems(config: PageConfig, seen: ToolbarSeen, model: ToolbarModel, menuOpen: boolean | null | undefined): string[] {
  const found: string[] = [];
  // TBR-11: a toolbar, with its orientation.
  if (seen.role !== 'toolbar') found.push(`role is ${seen.role}, not toolbar (TBR-11)`);
  if (seen.orientation !== config.orientation) found.push(`aria-orientation is ${seen.orientation}, not ${config.orientation} (TBR-11)`);
  // TBR-9, TBR-28: each toggle's state and what assistive technology is told of it; a group's value and values.
  seen.items.forEach((it, i) => {
    if (it.selected !== model.selected[i]) found.push(`${it.label} is ${it.selected ? '' : 'not '}selected, expected ${model.selected[i] ? '' : 'not '}(TBR-9, TBR-28)`);
    const radio = it.group >= 0 && seen.groups[it.group]!.selection === 'single';
    if (radio) {
      if (it.role !== 'radio' || it.checked !== String(it.selected) || it.pressed !== null) found.push(`${it.label}, a member of a single selection, is role ${it.role} aria-checked ${it.checked} aria-pressed ${it.pressed} (TBR-28, BTN-47)`);
    } else if (it.toggle ? it.pressed !== String(it.selected) : it.pressed !== null) found.push(`${it.label} has aria-pressed ${it.pressed}, selected ${it.selected} (TBR-9)`);
  });
  seen.groups.forEach((g, gi) => {
    const members = seen.items.filter((it) => it.group === gi);
    if (g.selection === 'single') {
      const on = members.filter((it) => it.selected);
      if (on.length > 1 || (on[0]?.value ?? '') !== g.value) found.push(`group ${g.label} has value "${g.value}" and ${on.map((it) => it.label).join(', ') || 'no member'} selected (TBR-28)`);
    } else if (g.selection === 'multiple') {
      const on = members.filter((it) => it.selected).map((it) => it.value);
      if (!sameList(on, g.values)) found.push(`group ${g.label} has values ${JSON.stringify(g.values)} and ${JSON.stringify(on)} selected (TBR-28)`);
    }
  });
  if (menuOpen !== null && menuOpen !== undefined && seen.menu.open !== menuOpen) found.push(`the overflow menu is ${seen.menu.open ? 'open' : 'closed'}, expected ${menuOpen ? 'open' : 'closed'} (TBR-20, MNU-1, MNU-5)`);
  if (!seen.shown) return found;
  // TBR-18: what is hidden is the last of what may be hidden, in reading order; the overflow button is drawn exactly
  // while something is; an item whose overflow is never is always drawn.
  const hideable = seen.items.filter((it) => !it.never);
  const hidden = seen.items.filter((it) => !it.drawn);
  const suffix = hideable.slice(hideable.length - hidden.length);
  if (!sameList(hidden.map((it) => it.label), suffix.map((it) => it.label))) found.push(`hidden ${JSON.stringify(hidden.map((it) => it.label))}, not the last of ${JSON.stringify(hideable.map((it) => it.label))} (TBR-18)`);
  if (seen.overflow.drawn !== hidden.length > 0) found.push(`the overflow button is ${seen.overflow.drawn ? '' : 'not '}drawn with ${hidden.length} item(s) hidden (TBR-18)`);
  // TBR-17, TBR-18: inside the length the layout offers it, along its axis.
  const vertical = config.orientation === 'vertical';
  const [start, end, from, to] = vertical ? [seen.box.top, seen.box.bottom, seen.section.top, seen.section.bottom] : [seen.box.left, seen.box.right, seen.section.left, seen.section.right];
  if (start < from - 0.5 || end > to + 0.5) found.push(`the toolbar [${start.toFixed(1)}, ${end.toFixed(1)}] is not inside the ${vertical ? 'height' : 'width'} it is offered [${from.toFixed(1)}, ${to.toFixed(1)}] (TBR-17, TBR-18)`);
  // TBR-19: its size across its axis never changes because an item was hidden or shown.
  const cross = vertical ? seen.box.width : seen.box.height;
  const was = model.cross.get(model.size);
  if (was === undefined) model.cross.set(model.size, cross);
  else if (Math.abs(was - cross) > 0.5) found.push(`its length across its axis is ${cross}, was ${was} at the same size (TBR-19)`);
  // TBR-10: one Tab stop, an enabled item drawn or the overflow button; TBR-21: hidden items are not stops.
  const zero = toolbarStopsAtZero(seen);
  if (zero.length !== 1) found.push(`${zero.length} stops at tabindex 0: ${JSON.stringify(zero)} (TBR-10)`);
  for (const it of seen.items) if (it.tabindex === '0' && (!it.drawn || it.disabled)) found.push(`${it.label} is the Tab stop while ${it.drawn ? 'disabled' : 'hidden'} (TBR-10, TBR-21)`);
  if (model.stop !== null && zero.length === 1 && zero[0] !== model.stop) found.push(`the Tab stop is ${zero[0]}, expected ${model.stop} (TBR-10, TBR-21)`);
  // Focus inside the toolbar is on what is drawn: an enabled item, the overflow button, or a row of its open menu.
  if (seen.focus.startsWith('item:')) {
    const it = seen.items.find((each) => `item:${each.label}` === seen.focus)!;
    if (!it.drawn || it.disabled) found.push(`focus is on ${it.label}, which is ${it.drawn ? 'disabled' : 'hidden into the overflow menu'} (TBR-10, TBR-21)`);
  }
  if (seen.focus === 'overflow' && !seen.overflow.drawn) found.push('focus is on the overflow button, which is not drawn (TBR-21)');
  if ((seen.focus.startsWith('row:') || seen.focus === 'menu') && !seen.menu.open) found.push(`focus is on ${seen.focus} of a closed menu (MNU-1)`);
  if (seen.focus.startsWith('toolbar:') || seen.focus.startsWith('in:')) found.push(`focus is on ${seen.focus}, no item of the toolbar (TBR-10)`);
  // TBR-18: the overflow button tells whether its menu is open.
  if (seen.overflow.drawn && seen.overflow.expanded !== String(seen.menu.open)) found.push(`the overflow button has aria-expanded ${seen.overflow.expanded}, its menu is ${seen.menu.open ? 'open' : 'closed'} (TBR-18)`);
  // TBR-20: the open menu holds the hidden items in reading order, a toggle as a checkbox row with its state, disabled
  // while the item is.
  if (seen.menu.open) {
    const rows = seen.menu.rows;
    const got = rows.map((row) => ({ label: row.label, kind: row.kind, checked: row.kind === 'tanrei-menu-checkbox-item' && row.checked, disabled: row.disabled }));
    // Left out: a hidden item the product disables, enables or selects while the menu is open keeps the row it had as
    // the menu opened (TBR-20 has a row disabled while its item is, a toggle's row with its selected state): the menu is
    // built as it opens and not again. Shortest sequences: the eleven items 200 px wide, the overflow menu opened,
    // `disabled` set on Print — its row stays enabled; with the two selection groups 150 px wide, the menu opened, the
    // multiple group's `values` set to [] — Bold's row stays checked. Checked again once the menu has closed.
    const row = (label: string) => got.find((each) => each.label === label);
    const want = hidden.map((it) => ({
      label: it.label,
      kind: it.toggle ? 'tanrei-menu-checkbox-item' : 'tanrei-menu-item',
      checked: model.stale.has(it.label) ? !!row(it.label)?.checked : it.toggle && it.selected,
      disabled: model.stale.has(it.label) ? !!row(it.label)?.disabled : it.disabled,
    }));
    if (JSON.stringify(got) !== JSON.stringify(want)) found.push(`the overflow menu holds ${JSON.stringify(got)}, expected ${JSON.stringify(want)} (TBR-20)`);
  }
  return found;
}

/** Brings the toolbar's model up to what the step did: the stop focus reached, or where TBR-21 and TBR-10 move it. */
function updateToolbarStop(seen: ToolbarSeen, model: ToolbarModel, focusMakesStop = true) {
  if (!seen.shown) return;
  if (!focusMakesStop) model.stop = null;
  else if (seen.focus.startsWith('item:') || seen.focus === 'overflow') {
    model.stop = seen.focus;
    return;
  }
  if (model.stop?.startsWith('item:')) {
    const it = seen.items.find((each) => `item:${each.label}` === model.stop)!;
    // TBR-21: the stop hidden hands it to the overflow button; TBR-10: a stop disabled, to the first enabled item.
    if (!it.drawn && seen.overflow.drawn) model.stop = 'overflow';
    else if (it.disabled) model.stop = toolbarStops(seen)[0] ?? null;
  } else if (model.stop === 'overflow' && !seen.overflow.drawn) {
    // The overflow button gone: the item focused last before it, or the first enabled one — not the spec's to say which.
    model.stop = null;
  }
  // A stop not known (above, or a press whose focus is the engine's) is the one the page shows, from now on.
  if (model.stop === null) {
    const zero = toolbarStopsAtZero(seen);
    if (zero.length === 1) model.stop = zero[0]!;
  }
}

// ── Tabs ──

interface TabsModel {
  value: string[];
  /** The group's choice (TAB-36), none until a person or the product makes one after the first frame (TAB-37). */
  choice: string | null;
  /** Whether each row's selected tab must be wholly in view now (TAB-15, TAB-31, TAB-44). */
  inView: boolean[];
}

interface TabsWant extends Want {
  value: string[];
  choice: string | null;
  inView: boolean[];
  /** A drag released over no enabled tab: the row's new value is taken from the page, with one change where it moved. */
  adopt?: number;
}

function expectTabs(config: PageConfig, action: Action, done: Done, before: TabsSeen, model: TabsModel): TabsWant {
  const value = model.value.slice();
  let choice = model.choice;
  const inView = model.inView.slice();
  const events: string[] = [];
  const ids = before.rows.map((row) => row.id);
  // A person's choice emits change once from its row (TAB-1, TAB-12, TAB-29); the product's emits nothing; either makes
  // the group's choice, which every other row that has an enabled tab of it follows at once (TAB-36, TAB-37, TAB-38).
  const select = (r: number, v: string, person: boolean) => {
    if (v === value[r]) return;
    if (person) events.push(`change:${ids[r]}:${v}`);
    value[r] = v;
    inView[r] = true;
    if (!config.shared) return;
    choice = v;
    before.rows.forEach((row, o) => {
      if (o === r || value[o] === v) return;
      if (row.tabs.some((t) => t.value === v && !t.disabled)) {
        value[o] = v;
        inView[o] = true;
      }
    });
  };
  // Focus in a panel that a new selection hides falls to the page: the spec does not say where it goes then.
  const want = (focus: FocusRule, extra: Partial<TabsWant> = {}): TabsWant => {
    const panel = /^panel:(\w+):(\w+)$/.exec(before.focus);
    const hidden = !!panel && value[ids.indexOf(panel[1]!)] !== panel[2];
    return { events: [events], focus: hidden && focus === 'kept' ? null : focus, value, choice, inView, ...extra };
  };
  const focused = /^tab:(\w+):(\w+)$/.exec(before.focus);
  const sel = (r: number) => `tab:${ids[r]}:${value[r]}`;
  switch (action.kind) {
    case 'key': {
      if (!focused) return want('kept');
      const r = ids.indexOf(focused[1]!);
      const row = before.rows[r]!;
      const index = row.tabs.findIndex((t) => t.value === focused[2]);
      const key = action.key;
      if (key === 'Enter' || key === 'Space') {
        // TAB-1: the focused tab is activated; it is the selected one unless the product or the group moved the selection.
        select(r, focused[2]!, true);
        return want('kept');
      }
      if (key === 'Escape') return want('kept');
      const rtl = before.dir === 'rtl';
      const [right, left] = rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
      // TAB-42: a row without panels moves by every arrow; TAB-12 a row by Right and Left, TAB-54 a column by Down and Up.
      const [forward, backward] = !config.panels ? [[right, 'ArrowDown'], [left, 'ArrowUp']] : config.orientation === 'vertical' ? [['ArrowDown'], ['ArrowUp']] : [[right], [left]];
      const enabled = row.tabs.map((t, i) => ({ t, i })).filter(({ t }) => !t.disabled);
      const at = enabled.findIndex(({ i }) => i === index);
      const target = moved(key, at, enabled.length, forward, backward);
      if (target === undefined) return want('kept');
      const next = enabled[target]!.t;
      select(r, next.value, true);
      return want(`tab:${ids[r]}:${next.value}`);
    }
    case 'tab-in':
      if (!before.shown) return want('#other');
      inView[0] = true;
      return want(sel(0));
    case 'tab': {
      // TAB-12, TAB-13, TAB-42: from the selected tab to its panel, or past the row; one stop per row.
      const order = before.shown ? ids.flatMap((id, r) => [sel(r), ...(config.panels ? [`panel:${id}:${value[r]}`] : [])]) : [];
      const chain = ['#before', ...order, '#other'];
      const at = chain.indexOf(before.focus);
      if (at < 0 || (action.back && at === 0) || (!action.back && at === chain.length - 1)) return want(null);
      const to = chain[at + (action.back ? -1 : 1)]!;
      const landed = /^tab:(\w+):/.exec(to);
      if (landed) inView[ids.indexOf(landed[1]!)] = true;
      return want(to);
    }
    case 'press': {
      const r = done.row!;
      const tab = before.rows[r]!.tabs.find((t) => t.value === done.value)!;
      // TAB-2: a disabled tab is not selected, emits nothing and takes no focus.
      if (tab.disabled) return want(null);
      select(r, tab.value, true);
      return want([`tab:${ids[r]}:${tab.value}`, before.focus]);
    }
    case 'drag': {
      const r = done.row!;
      if (done.pointed === undefined) return want(null);
      // TAB-29: the release chooses the tab under the pointer (the indicator is at the pointer, the nearer tab is the
      // one it is over); over a disabled tab, either of its neighbours.
      if (done.pointed === null) return want(null, { adopt: r });
      select(r, done.pointed, true);
      return want(null);
    }
    case 'script-value':
      select(done.row!, done.value!, false);
      return want('kept');
    case 'disable': {
      // TAB-36: a row that gains an enabled tab of the group's choice follows it, with no change.
      const r = done.row!;
      if (!config.shared || done.value === undefined || choice !== done.value || value[r] === choice) return want('kept');
      if (!action.on) {
        value[r] = choice;
        inView[r] = true;
      }
      return want('kept');
    }
    case 'wheel':
      // A wheel scrolls the strip: the selected tab may leave the view until the next selection or focus.
      inView[done.row!] = false;
      return want('kept');
    case 'resize':
      // The selected tab of a row made narrower may lie beyond its end: no behaviour scrolls it back (TAB-17 places the
      // indicator on it at once, and nothing more).
      inView.fill(false);
      return want('kept');
    case 'size':
      // TAB-44: changing size changes neither the selection, nor focus, nor what is scrolled into view.
      return want('kept');
    case 'dir':
      // TAB-31: drawn for the new direction at once, the selected tab kept and scrolled into view, focus kept.
      inView.fill(true);
      return want('kept');
    case 'hide':
      return want(before.focus.startsWith('tab:') || before.focus.startsWith('panel:') ? null : 'kept');
    case 'show':
      return want('kept');
    case 'focus-elsewhere':
      return want('#other');
    case 'overflow':
    case 'menu-row':
      return want('kept');
  }
}

/** Problems with one row's thumb: one drawn piece, on the selected tab, in its state layer's box (TAB-16, TAB-24). */
function thumbProblems(id: string, pieces: ThumbPiece[]): string[] {
  const TOLERANCE = 0.5;
  const covers = (piece: ThumbPiece) => {
    if (!piece.drawn || !piece.clip) return false;
    const across = Math.min(piece.tab.w, piece.clip.x + piece.clip.w) - Math.max(0, piece.clip.x);
    const down = Math.min(piece.tab.h, piece.clip.y + piece.clip.h) - Math.max(0, piece.clip.y);
    return across > TOLERANCE && down > TOLERANCE;
  };
  const drawn = pieces.map((piece, i) => ({ piece, i })).filter(({ piece }) => covers(piece));
  const selected = pieces.findIndex((piece) => piece.selected);
  if (drawn.length !== 1) return [`row ${id} draws ${drawn.length} thumbs, on tabs ${JSON.stringify(drawn.map(({ i }) => i))}, the selected being ${selected} (TAB-16, TAB-24)`];
  const [{ piece, i }] = drawn as [{ piece: ThumbPiece; i: number }];
  if (!piece.selected) return [`row ${id} draws its thumb on tab ${i}, the selected being ${selected} (TAB-16, TAB-17)`];
  const clip = piece.clip!;
  const off = (['x', 'y', 'w', 'h'] as const).filter((k) => Math.abs(clip[k] - piece.box[k]) > TOLERANCE);
  return off.length ? [`row ${id}'s thumb ${JSON.stringify(clip)} is not its selected tab's state layer ${JSON.stringify(piece.box)} (TAB-16, TAB-24)`] : [];
}

function tabsProblems(config: PageConfig, seen: TabsSeen, model: TabsModel, thumbs: ThumbPiece[][]): string[] {
  const found: string[] = [];
  seen.rows.forEach((row, r) => {
    const at = `row ${row.id}`;
    if (row.value !== model.value[r]) found.push(`${at} has value ${row.value}, expected ${model.value[r]} (TAB-1, TAB-12, TAB-36, TAB-37)`);
    // TAB-13, TAB-42, TAB-55: a tab list with panels, a radio group without; a column's tab list says it is vertical.
    const choice = !config.panels;
    if (row.role !== (choice ? 'radiogroup' : 'tablist')) found.push(`${at} has role ${row.role} (TAB-13, TAB-42)`);
    const orientation = choice ? null : config.orientation === 'vertical' ? 'vertical' : [null, 'horizontal'];
    if (Array.isArray(orientation) ? !orientation.includes(row.orientation) : row.orientation !== orientation) found.push(`${at} has aria-orientation ${row.orientation} (TAB-55)`);
    // TAB-11: exactly the tab of the row's value is selected; TAB-12, TAB-2: it, enabled, is the one Tab stop.
    const on = row.tabs.filter((t) => t.selected === 'true');
    if (on.length !== 1 || on[0]!.value !== row.value) found.push(`${at} tells ${JSON.stringify(on.map((t) => t.value))} selected, its value being ${row.value} (TAB-11, TAB-13, TAB-42)`);
    for (const t of row.tabs) {
      if (t.role !== (choice ? 'radio' : 'tab')) found.push(`${at}: tab ${t.value} has role ${t.role} (TAB-13, TAB-42)`);
      if (t.disabled && (t.tabindex !== null || t.ariaDisabled !== 'true')) found.push(`${at}: disabled tab ${t.value} has tabindex ${t.tabindex}, aria-disabled ${t.ariaDisabled} (TAB-2)`);
    }
    const stops = row.tabs.filter((t) => t.tabindex === '0');
    if (stops.length !== 1 || stops[0]!.value !== row.value || stops[0]!.disabled) found.push(`${at} has the Tab stop(s) ${JSON.stringify(stops.map((t) => t.value))}, its value being ${row.value} (TAB-12, TAB-2)`);
    // TAB-13: the selected tab's panel shows, and no other.
    if (config.panels) {
      const shown = row.panels.filter((p) => p.shown).map((p) => p.value);
      if (seen.shown && !sameList(shown, [row.value ?? ''])) found.push(`${at} shows the panels ${JSON.stringify(shown)}, its value being ${row.value} (TAB-13)`);
    }
    if (!seen.shown) return;
    // TAB-15, TAB-31: the selected tab wholly in a strip that scrolls.
    const selected = row.tabs.find((t) => t.value === row.value);
    if (model.inView[r] && selected && !selected.inView) found.push(`${at}: the selected tab ${row.value} is not wholly inside the strip (TAB-15, TAB-31)`);
    found.push(...thumbProblems(row.id, thumbs[r]!));
  });
  // Focus on a tab is on an enabled one that is drawn (TAB-2).
  const focused = /^tab:(\w+):(\w+)$/.exec(seen.focus);
  if (focused) {
    const t = seen.rows.find((row) => row.id === focused[1])?.tabs.find((each) => each.value === focused[2]);
    if (!t || t.disabled || !t.drawn) found.push(`focus is on ${seen.focus}, which is ${t?.disabled ? 'disabled' : 'not drawn'} (TAB-2)`);
  }
  if (seen.focus.startsWith('row:')) found.push(`focus is on the row ${seen.focus} itself, no tab (TAB-12)`);
  return found;
}

// ── Acting ──

const centre = (page: Page, selector: string, index: number) =>
  page.evaluate(
    ([sel, n]) => {
      const el = document.querySelectorAll(sel)[n];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    },
    [selector, index] as const,
  );

/**
 * Left out: in Firefox the tabs' strip, while it scrolls, is a Tab stop of its own before the tabs (Firefox makes a
 * scroll container focusable by the keyboard), where TAB-12 has the row be one Tab stop, the selected tab. Shortest
 * sequence: seven tabs in a row 200 px wide, focus on the button before it, Tab — focus is on the shadow root's
 * `.scroller`, and a second Tab reaches the selected tab. Tab is pressed once more where it landed there, so that the
 * steps after it go on from the tab.
 */
async function pastScroller(page: Page, back: boolean) {
  const onScroller = () => page.evaluate(() => document.activeElement?.localName === 'tanrei-tabs' && !!document.activeElement.shadowRoot?.activeElement?.classList.contains('scroller'));
  if (page.context().browser()?.browserType().name() === 'firefox' && (await onScroller())) await tab(page, { back });
}

/** Does what the action says, and returns what it acted on — or false where there was nothing to do it on. */
async function act(page: Page, config: PageConfig, action: Action, seenToolbar: ToolbarSeen | null, seenTabs: TabsSeen | null): Promise<Done | false> {
  const host = page.locator('#s');
  switch (action.kind) {
    case 'resize': {
      if (config.component === 'tabs' && config.orientation === 'vertical') {
        for (const id of ['s', 't']) if ((await page.locator(`#${id}`).count()) > 0) await restyle(page.locator(`#${id}`), { 'block-size': `${action.length}px` });
      } else await restyle(page.locator('#w'), { [config.orientation === 'vertical' ? 'block-size' : 'inline-size']: `${action.length}px` });
      return {};
    }
    case 'key':
      await page.keyboard.press(action.key);
      return {};
    case 'tab-in':
      await page.locator('#before').evaluate((el) => (el as HTMLElement).focus());
      await askForFrame(page);
      await tab(page);
      await pastScroller(page, false);
      return {};
    case 'tab':
      await tab(page, { back: action.back });
      await pastScroller(page, action.back);
      return {};
    case 'focus-elsewhere':
      await page.locator('#other').evaluate((el) => (el as HTMLElement).focus());
      await askForFrame(page);
      return {};
    case 'dir':
      await rewrite(page.locator('#stage'), (el) => (el.dir = el.dir === 'rtl' ? 'ltr' : 'rtl'));
      return {};
    // The section's own display is inline (its layout), so it is hidden by the same property, not by `hidden`.
    case 'hide':
      await restyle(page.locator('#w'), { display: 'none' });
      return {};
    case 'show':
      await restyle(page.locator('#w'), { display: config.component === 'toolbar' ? 'block' : 'flex' });
      return {};
    case 'size':
      for (const id of ['s', 't']) {
        if ((await page.locator(`#${id}`).count()) === 0) continue;
        await rewrite(page.locator(`#${id}`), (el, size) => (size ? el.setAttribute('size', size) : el.removeAttribute('size')), action.size);
      }
      return {};
  }
  if (seenToolbar) {
    const seen = seenToolbar;
    switch (action.kind) {
      case 'press': {
        const candidates = seen.items.map((it, i) => ({ it, i })).filter(({ it }) => it.drawn);
        if (!candidates.length) return false;
        const { i } = candidates[action.n % candidates.length]!;
        const point = await centre(page, '#s tanrei-button', i);
        if (!point) return false;
        await page.mouse.click(point.x, point.y);
        await park(page);
        return { item: i };
      }
      case 'overflow': {
        if (!seen.overflow.drawn) return false;
        const point = await host.locator('.overflow').evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        await page.mouse.click(point.x, point.y);
        await park(page);
        return {};
      }
      case 'menu-row': {
        if (!seen.menu.open) return false;
        const rows = seen.menu.rows.map((row, k) => ({ row, k })).filter(({ row }) => !row.disabled);
        if (!rows.length) return false;
        const { row, k } = rows[action.n % rows.length]!;
        const item = seen.items.findIndex((it) => it.label === row.label);
        if (action.how === 'press') {
          const point = await host.evaluate((el, at) => {
            const r = el.shadowRoot!.querySelectorAll('.overflow-menu > tanrei-menu-group > *')[at]!.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }, k);
          await page.mouse.click(point.x, point.y);
          await park(page);
          return { item };
        }
        // The keyboard: Home to the first enabled row, Down Arrow to this one, then Enter or Space.
        await page.keyboard.press('Home');
        for (let step = 0; step < rows.findIndex((each) => each.k === k); step++) await page.keyboard.press('ArrowDown');
        const at = await host.evaluate((el) => el.shadowRoot!.activeElement?.getAttribute('label') ?? null);
        if (at !== row.label) return false;
        await page.keyboard.press(action.how);
        return { item, space: action.how === 'Space' };
      }
      case 'script-value': {
        // Even: the single selection's value, to a member it is not; odd: the multiple selection's values, a subset.
        const single = action.n % 2 === 0;
        const g = single ? 1 : 0;
        const members = seen.items.filter((it) => it.group === g);
        if (!members.length) return false;
        if (single) {
          const others = members.filter((it) => it.value !== seen.groups[g]!.value);
          const to = others[(action.n >> 1) % others.length]!.value;
          await rewrite(host.locator('tanrei-toolbar-group').nth(g), (el, v) => ((el as HTMLElement & { value: string }).value = v), to);
          return { row: g as 0 | 1, value: to };
        }
        const values = members.filter((_, i) => ((action.n >> 1) >> i) & 1).map((it) => it.value);
        await rewrite(host.locator('tanrei-toolbar-group').nth(g), (el, v) => ((el as HTMLElement & { values: string[] }).values = v), values);
        return { row: g as 0 | 1, value: values.join(',') };
      }
      case 'disable': {
        // Never the item that has focus: what a focused control does as it is disabled is the engine's.
        const candidates = seen.items.map((it, i) => ({ it, i })).filter(({ it }) => it.disabled !== action.on && seen.focus !== `item:${it.label}`);
        if (!candidates.length) return false;
        const { i } = candidates[action.n % candidates.length]!;
        await rewrite(host.locator('tanrei-button').nth(i), (el, on) => el.toggleAttribute('disabled', on), action.on);
        return { item: i };
      }
      default:
        return false;
    }
  }
  const seen = seenTabs!;
  const id = (r: number) => seen.rows[r]?.id;
  switch (action.kind) {
    case 'press': {
      const row = seen.rows[action.row];
      if (!row || !row.drawn) return false;
      const candidates = row.tabs.map((t, i) => ({ t, i })).filter(({ t }) => t.centreInView);
      if (!candidates.length) return false;
      const { t, i } = candidates[action.n % candidates.length]!;
      const point = await centre(page, `#${row.id} > tanrei-tab`, i);
      if (!point) return false;
      await page.mouse.click(point.x, point.y);
      await park(page);
      return { row: action.row, value: t.value };
    }
    case 'drag': {
      const row = seen.rows[action.row];
      if (!row || !row.drawn) return false;
      const from = row.tabs.findIndex((t) => t.value === row.value);
      if (from < 0 || !row.tabs[from]!.inView) return false;
      const candidates = row.tabs.map((t, i) => ({ t, i })).filter(({ t, i }) => t.centreInView && !t.disabled && i !== from);
      if (!candidates.length) return false;
      const { i } = candidates[action.n % candidates.length]!;
      const [a, b] = [await centre(page, `#${row.id} > tanrei-tab`, from), await centre(page, `#${row.id} > tanrei-tab`, i)];
      if (!a || !b) return false;
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 12 });
      await page.waitForTimeout(STOPPED_AFTER * 2); // twice the stillness after which a pointer has stopped: not a fling (TAB-29)
      // The tab under the pointer as it is released: the strip may have scrolled under it on the way (TAB-28).
      const pointed = await page.evaluate(([x, y]) => {
        const hit = document.elementFromPoint(x, y)?.closest('tanrei-tab');
        return hit && !hit.hasAttribute('disabled') ? hit.getAttribute('value') : null;
      }, [b.x, b.y] as const);
      await page.mouse.up();
      await park(page);
      return { row: action.row, pointed };
    }
    case 'wheel': {
      const row = seen.rows[action.row];
      if (!row || !row.drawn) return false;
      const point = await page.locator(`#${row.id}`).evaluate((el) => {
        const r = el.shadowRoot!.querySelector('.scroller')!.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await page.mouse.move(point.x, point.y);
      await page.mouse.wheel(config.orientation === 'vertical' ? 0 : action.by, config.orientation === 'vertical' ? action.by : 0);
      await park(page);
      return { row: action.row };
    }
    case 'script-value': {
      const row = seen.rows[action.row];
      if (!row) return false;
      const candidates = row.tabs.filter((t) => !t.disabled && t.value !== row.value);
      if (!candidates.length) return false;
      const value = candidates[action.n % candidates.length]!.value;
      await rewrite(page.locator(`#${id(action.row)}`), (el, v) => ((el as HTMLElement & { value: string }).value = v), value);
      return { row: action.row, value };
    }
    case 'disable': {
      const row = seen.rows[action.row];
      if (!row) return false;
      // Never a row's selected tab, nor the one with focus: what a selected tab disabled is draws no spec's answer.
      const taken = new Set(seen.rows.map((each) => each.value));
      const candidates = row.tabs.filter((t) => t.disabled !== action.on && (!action.on || (!taken.has(t.value) && seen.focus !== `tab:${row.id}:${t.value}`)));
      if (!candidates.length) return false;
      const value = candidates[action.n % candidates.length]!.value;
      await rewrite(page.locator(`#${row.id} > tanrei-tab[value="${value}"]`), (el, on) => el.toggleAttribute('disabled', on), action.on);
      return { row: action.row, value };
    }
    default:
      return false;
  }
}

// ── The sequences ──

interface Sequence {
  title: string;
  config: PageConfig;
  steps: Action[] | null;
  rng: () => number;
}

function sequences(): Sequence[] {
  if (REPLAY) return [{ title: `replay (${REPLAY.page.component})`, config: REPLAY.page, steps: REPLAY.steps, rng: random(0) }];
  return Array.from({ length: RUNS }, (_, index) => {
    const rng = random(sequenceSeed(BASE_SEED, index));
    const config = pageConfig(index, rng);
    return { title: `sequence ${index} (${config.component}, seed ${BASE_SEED}#${index})`, config, steps: null, rng };
  });
}

const IDS = {
  toolbar: 'TBR-7, TBR-9, TBR-10, TBR-11, TBR-15, TBR-17, TBR-18, TBR-19, TBR-20, TBR-21, TBR-28, MNU-1, MNU-5, MNU-6',
  tabs: 'TAB-1, TAB-2, TAB-11, TAB-12, TAB-13, TAB-15, TAB-16, TAB-17, TAB-24, TAB-29, TAB-31, TAB-36, TAB-37, TAB-42, TAB-44, TAB-54, TAB-55',
};

/** The thumb of every row, read with its motions held (test/thumb.ts). */
const thumbs = (page: Page, seen: TabsSeen) => Promise.all(seen.rows.map((row) => readThumb(page.locator(`#${row.id}`))));

for (const run of sequences()) {
  const { config } = run;
  test(`${run.title}: ${IDS[config.component]}: after every step of a seeded run of resizes across the overflow and the scroll, arrow keys, Home, End, Enter, Space, Tab, presses, drags, wheels, values set by script, items disabled, the size and the direction switched and the container hidden and shown, the row is one Tab stop, focus is where the spec puts it and on a drawn item, overflowed items are reachable through the overflow menu alone, the selected tab is in view with the thumb on it, and events come only for the spec's reasons`, async ({ page, browserName }) => {
    await mount(page, config);
    const toolbar = config.component === 'toolbar';
    const toolbarModel: ToolbarModel = { selected: [], stop: null, cross: new Map(), size: config.size, stale: new Set() };
    const tabsModel: TabsModel = { value: [...firstValues(config)].slice(0, config.shared ? 2 : 1), choice: null, inView: [true, true] };
    // The first frame: TBR-10 makes the first enabled item the stop; TAB-11 and TAB-15 draw each row's value, in view.
    if (toolbar) {
      const first = await observeToolbar(page);
      toolbarModel.selected = first.items.map((it) => it.selected);
      toolbarModel.stop = toolbarStops(first)[0] ?? null;
      const found = toolbarProblems(config, first, toolbarModel, false);
      if (found.length) throw new Error(`as mounted: ${found.join('\n  ')}\n  page: ${JSON.stringify(config)}`);
    } else {
      const first = await observeTabs(page);
      const found = tabsProblems(config, first, tabsModel, await thumbs(page, first));
      if (found.length) throw new Error(`as mounted: ${found.join('\n  ')}\n  page: ${JSON.stringify(config)}`);
    }
    const done: Action[] = [];
    let hidden = false;
    let heardSoFar = 0;
    const trace: string[] = [];
    const count = run.steps ? run.steps.length : STEPS;
    for (let step = 0; step < count; step++) {
      const beforeToolbar = toolbar ? await observeToolbar(page) : null;
      const beforeTabs = toolbar ? null : await observeTabs(page);
      const before = (beforeToolbar ?? beforeTabs)!;
      const action: Action = run.steps ? run.steps[step]! : nextAction(run.rng, config, { hidden, menuOpen: !!beforeToolbar?.menu.open });
      done.push(action);
      const fail = (what: string): never => {
        const replay = JSON.stringify({ page: config, steps: done });
        throw new Error(
          `${what}\n  at step ${step} (${JSON.stringify(action)}) of ${run.title} in ${browserName}\n  page: ${JSON.stringify(config)}\n  steps: ${JSON.stringify(done)}\n  trace:\n    ${trace.join('\n    ')}\n  replay: TANREI_PROPERTY_REPLAY='${replay}' pnpm exec playwright test src/property-toolbar-tabs.test.ts${run.steps ? '' : `\n  or: TANREI_PROPERTY_SEED=${BASE_SEED} pnpm exec playwright test src/property-toolbar-tabs.test.ts -g "sequence ${run.title.match(/sequence (\d+)/)?.[1]} "`}`,
        );
      };
      const did = await act(page, config, action, beforeToolbar, beforeTabs);
      if (!did) {
        done[done.length - 1] = { ...action, skipped: true };
        trace.push(`${step} ${JSON.stringify(action)} skipped: nothing to do it on`);
        continue;
      }
      if (action.kind === 'hide') hidden = true;
      if (action.kind === 'show') hidden = false;
      if (action.kind === 'size') toolbarModel.size = action.size;
      // A press on the overflow button gives it focus, and so the stop, where the engine focuses a button on a click.
      if (action.kind === 'overflow') toolbarModel.stop = null;
      if (action.kind === 'disable' && beforeToolbar?.menu.open) toolbarModel.stale.add(beforeToolbar.items[did.item!]!.label);
      if (action.kind === 'script-value' && beforeToolbar?.menu.open) for (const it of beforeToolbar.items.filter((each) => each.group === did.row)) toolbarModel.stale.add(it.label);
      await settle(page);
      // Left out: in WebKit, focus given back to the overflow button as its menu closes (MNU-1) does not make it the Tab
      // stop, which stays on the item it was on before the menu opened — where TBR-10 makes the stop the item that had
      // focus last, and TBR-24 keeps a menu's anchor the stop. Shortest sequence: the eleven items 200 px wide, the
      // overflow button pressed (WebKit gives it no focus), Escape — focus is on the overflow button and tabindex 0 on
      // Undo, so Shift+Tab goes to Undo and the toolbar is two stops. The stop is not checked after a step that starts in
      // the menu there, nor while focus stays on that overflow button that is not the stop.
      const leftOnOverflow = !!beforeToolbar && beforeToolbar.focus === 'overflow' && toolbarStopsAtZero(beforeToolbar)[0] !== 'overflow';
      const focusMakesStop = !(browserName === 'webkit' && !!beforeToolbar && (beforeToolbar.focus.startsWith('row:') || beforeToolbar.focus === 'menu' || leftOnOverflow));
      const want: ToolbarWant | TabsWant = toolbar ? expectToolbar(config, action, did, beforeToolbar!, toolbarModel, null, browserName) : expectTabs(config, action, did, beforeTabs!, tabsModel);
      const heardNow = async () => (await log(page)).slice(heardSoFar);
      const adopt = 'adopt' in want ? want.adopt : undefined;
      if (adopt === undefined && !want.events.some((list) => list.length === 0)) {
        await expect
          .poll(async () => (await heardNow()).length >= Math.min(...want.events.map((list) => list.length)), { message: 'the step emitted what it owes' })
          .toBe(true)
          .catch(async () => fail(`emitted ${JSON.stringify(await heardNow())}, expected one of ${JSON.stringify(want.events)}`));
        await settle(page);
      }
      const heard = await heardNow();
      heardSoFar += heard.length;
      // A drag released over a disabled tab: whichever neighbour it chose, with one change where the value moved.
      if (adopt !== undefined) {
        const now = (await observeTabs(page)).rows[adopt]!;
        const tw = want as TabsWant;
        if (now.value !== tw.value[adopt]) {
          if (!sameList(heard, [`change:${now.id}:${now.value}`])) fail(`a drag released over no enabled tab moved the value to ${now.value} and emitted ${JSON.stringify(heard)} (TAB-29)`);
          tw.value[adopt] = now.value!;
          tw.inView[adopt] = true;
          // TAB-37: the person's choice is the group's, which the other row follows where it has an enabled tab of it.
          if (config.shared) {
            tw.choice = now.value;
            beforeTabs!.rows.forEach((row, o) => {
              if (o !== adopt && row.tabs.some((t) => t.value === now.value && !t.disabled)) {
                tw.value[o] = now.value!;
                tw.inView[o] = true;
              }
            });
          }
        } else if (heard.length) fail(`a drag that chose the selected tab again emitted ${JSON.stringify(heard)} (TAB-29)`);
      } else if (!oneOf(heard, want.events)) fail(`emitted ${JSON.stringify(heard)}, expected one of ${JSON.stringify(want.events)}`);
      // What the page shows follows from the step: polled, for a focus given back and a menu that leaves with its motion.
      let found: string[] = [];
      let focusNow = '';
      await expect
        .poll(
          async () => {
            if (toolbar) {
              const after = await observeToolbar(page);
              focusNow = after.focus;
              const tw = expectToolbar(config, action, did, beforeToolbar!, toolbarModel, after, browserName);
              const model: ToolbarModel = { ...toolbarModel, selected: tw.selected };
              updateToolbarStop(after, model, focusMakesStop);
              found = toolbarProblems(config, after, model, tw.menuOpen);
              if (!focusOk(tw.focus, after.focus, before.focus)) found.push(`focus is on ${after.focus}, expected ${JSON.stringify(tw.focus)} (from ${before.focus})`);
              return found;
            }
            const after = await observeTabs(page);
            focusNow = after.focus;
            const tw = want as TabsWant;
            found = tabsProblems(config, after, { value: tw.value, choice: tw.choice, inView: tw.inView }, await thumbs(page, after));
            if (!focusOk(tw.focus, after.focus, before.focus)) found.push(`focus is on ${after.focus}, expected ${JSON.stringify(tw.focus)} (from ${before.focus})`);
            return found;
          },
          { message: 'what the page shows after the step' },
        )
        .toEqual([])
        .catch(() => fail(found.join('\n  ')));
      if (toolbar) {
        const after = await observeToolbar(page);
        toolbarModel.selected = (want as ToolbarWant).selected;
        updateToolbarStop(after, toolbarModel, focusMakesStop);
        if (!after.menu.open) toolbarModel.stale.clear();
      } else {
        const tw = want as TabsWant;
        Object.assign(tabsModel, { value: tw.value, choice: tw.choice, inView: tw.inView });
      }
      trace.push(`${step} ${JSON.stringify(action)}${JSON.stringify(did) === '{}' ? '' : ` ${JSON.stringify(did)}`} → ${JSON.stringify(heard)} focus=${focusNow}`);
    }
    await test.info().attach('steps', { body: `${JSON.stringify(config)}\n${trace.join('\n')}`, contentType: 'text/plain' });
    if (process.env.TANREI_PROPERTY_TRACE) console.log(`${run.title}\n  ${JSON.stringify(config)}\n  ${trace.join('\n  ')}`);
  });
}
