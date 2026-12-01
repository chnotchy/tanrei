// Property tests of the navigation drawer in each of its presentations — standard beside the content, modal over it,
// collapsible (a modal drawer whose column stands in the layout), responsive (chosen by the window's width) and held
// by an app shell whose header is filled. Each sequence mounts one of them on a page of its own and takes a seeded run
// of steps — opened and closed by its menu button, an app shell's, a product's button, Escape, a press on the scrim and
// the product's script; destinations chosen by pointer and keyboard; the group opened and closed; Tab; the window
// resized across the window classes' breakpoints; the section or dialog that holds it hidden and shown; the direction
// switched; the page and the drawer's items scrolled — and after every step checks what the spec says holds whatever
// came before:
//
//   on top     open over the content, it is the topmost thing drawn at its centre — a modal dialog in the top layer
//              that keeps focus inside, or, held, the shell's panel below the header and no dialog (NVD-19, NVD-23)
//   column     the dialog of a collapsible modal drawer stands over its column: its top, its start edge and its
//              height are the column's (NVD-40)
//   focus      an opening moves focus to the selected destination, or the group's row that shows it (NVD-19, NVD-28,
//              NVD-47), and a closing with focus inside gives it back to the element that had it as the drawer opened
//              (NVD-22, NVD-28); the person's menu buttons move it as NVD-37 and NVD-106 say, and a change of
//              direction keeps it (NVD-50); focus is never left on something that is not drawn
//   in view    after an opening, and after the selection changed, the row that shows the selection is wholly inside
//              the space the items scroll in (NVD-57, NVD-61, NVD-62)
//   reasons    a step emits exactly what the spec says it does — close only for the scrim, Escape, a menu button or a
//              destination chosen while it is over the content (NVD-20, NVD-21, NVD-37), never for a standard drawer
//              (NVD-18), a change of window size (NVD-54), a direction switched (NVD-50) or a container hidden;
//              change and reselect once (NVD-1), expandedchange, standardhiddenchange and presentationchange each when
//              their spec says (NVD-37, NVD-47, NVD-53, NVD-54, NVD-106), and a group's toggle once (NVD-45); open,
//              expanded, standardHidden and the value follow from what was emitted, and no change of presentation
//              writes any of them (NVD-55)
//   scroll     a wheel over the items scrolls the page behind none (NVD-61), nor does one over the scrim of a drawer
//              open over the content (NVD-19)
//   closed     a drawer that is not over the content leaves nothing in the top layer and nothing inert (NVD-22)
//
// The generator and its seeds are test/property-navigation-drawer/sequence.ts: a failure prints the seed, the page and
// the steps taken, and `TANREI_PROPERTY_REPLAY` runs those steps again (take steps out of the list to shrink it).
import { type Page, expect, test } from '@playwright/test';
import { atRest } from '../test/at-rest.js';
import { askForFrame, rewrite } from '../test/frame-asked.js';
import { loadSpec, mountFixtures, resolveToken, tab } from '../test/harness.js';
import { motionEnded } from '../test/motions.js';
import {
  type Action,
  type By,
  type PageConfig,
  BASE_SEED,
  GROUPED,
  GROUP_AFTER,
  REPLAY,
  RUNS,
  STEPS,
  TOP,
  TRACE,
  nextAction,
  pageConfig,
  random,
  sequenceSeed,
} from '../test/property-navigation-drawer/sequence.js';

const IDS = 'NVD-1, NVD-18, NVD-19, NVD-20, NVD-21, NVD-22, NVD-23, NVD-28, NVD-37, NVD-40, NVD-45, NVD-47, NVD-50, NVD-53, NVD-54, NVD-55, NVD-57, NVD-61, NVD-62, NVD-106';

/** What a responsive drawer is at a window's width (NVD-53); the other presentations are what their variant says. */
type Kind = 'standard' | 'column' | 'modal';

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

/** What the page shows and where focus is, read in one task. */
interface Seen {
  open: boolean;
  expanded: boolean;
  standardHidden: boolean;
  value: string;
  /** A responsive drawer's `presentation`, else null. */
  presentation: string | null;
  /** The drawer is in its collapsed form (the `collapsed` state attribute). */
  collapsed: boolean;
  groupOpen: boolean;
  /** Its dialogs in the top layer (`:modal`). */
  modal: number;
  /** Everything in the top layer in any tree of the page, but a tooltip's (a collapsed cell's name, NVD-56). */
  topLayer: number;
  /** Elements the page marks inert outside the drawer (an app shell's regions under its scrim). */
  inert: number;
  host: Box;
  /** The drawer's surface: its dialog where it has one, else its panel. */
  surface: Box | null;
  /** The drawer (or what it slots) is what is drawn at its surface's centre. */
  topmost: boolean;
  /** The row that shows the selection (NVD-47) and its id: `#i-<value>`, or `#g` for the group's row. */
  shower: Box | null;
  showerId: string;
  /** The space the items scroll in, inside its borders; and whether they overflow it. */
  scroller: Box | null;
  scrolls: boolean;
  /** The drawer's panel is drawn. */
  drawn: boolean;
  /** Its container is shown. */
  containerShown: boolean;
  focus: string;
  focusInside: boolean;
  /** The element that has focus, as deep as the shadow roots go, is drawn (or focus is on the page itself). */
  focusDrawn: boolean;
  scrollY: number;
  vw: number;
  vh: number;
  dir: string;
}

const observe = (page: Page): Promise<Seen> =>
  page.evaluate(() => {
    const host = document.getElementById('s') as HTMLElement & { open: boolean; expanded: boolean; standardHidden: boolean; value: string; presentation: string | null };
    const box = (el: Element | null | undefined): Box | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const drawnEl = (el: Element | null | undefined) => !!el && el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions) && el.getBoundingClientRect().width > 0;
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) for (const el of roots[i]!.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const top = roots.flatMap((root) => [...root.querySelectorAll('[popover], dialog')].filter((el) => el.matches(':popover-open') || el.matches(':modal')));
    const tooltip = (el: Element) => (el.getRootNode() as ShadowRoot).host?.localName === 'tanrei-tooltip';
    const own = host.shadowRoot!;
    const dialog = own.querySelector('dialog');
    const panel = own.querySelector('.drawer');
    const surfaceEl = dialog && dialog.matches(':modal') ? dialog : panel;
    const surface = drawnEl(surfaceEl) ? box(surfaceEl) : null;
    let topmost = false;
    if (surface) {
      const hit = document.elementFromPoint(surface.left + surface.width / 2, surface.top + surface.height / 2);
      topmost = !!hit && (hit === host || host.contains(hit));
    }
    // NVD-47: the row that shows the selection — the outermost group that does not show its items (closed, or any group
    // while the drawer is collapsed), else the destination.
    const collapsed = host.hasAttribute('collapsed');
    const item = [...host.querySelectorAll('tanrei-navigation-drawer-item')].find((el) => (el as unknown as { value: string }).value === host.value) ?? null;
    let showerEl: Element | null = item;
    const chain: Element[] = [];
    for (let at = item?.parentElement; at && at !== host; at = at.parentElement) if (at.localName === 'tanrei-navigation-drawer-group') chain.unshift(at);
    for (const group of chain) {
      if (collapsed || !(group as unknown as { open: boolean }).open) {
        showerEl = group;
        break;
      }
    }
    const showerRow = showerEl?.shadowRoot?.querySelector('.container') ?? null;
    const items = own.querySelector<HTMLElement>('.items');
    let scroller: Box | null = null;
    if (items && drawnEl(items)) {
      const r = items.getBoundingClientRect();
      const t = r.top + items.clientTop;
      const l = r.left + items.clientLeft;
      scroller = { top: t, bottom: t + items.clientHeight, left: l, right: l + items.clientWidth, width: items.clientWidth, height: items.clientHeight };
    }
    let deep: Element | null = document.activeElement;
    while (deep?.shadowRoot?.activeElement) deep = deep.shadowRoot.activeElement;
    const active = document.activeElement as HTMLElement | null;
    const focus = !active || active === document.body ? 'body' : active.id ? `#${active.id}` : active.localName;
    const container = document.getElementById('w');
    const group = host.querySelector('tanrei-navigation-drawer-group') as unknown as { open: boolean };
    return {
      open: host.open,
      expanded: host.expanded,
      standardHidden: host.standardHidden,
      value: host.value,
      presentation: host.hasAttribute('responsive') ? host.presentation : null,
      collapsed,
      groupOpen: group.open,
      modal: [...own.querySelectorAll('dialog')].filter((el) => el.matches(':modal')).length,
      topLayer: top.filter((el) => !tooltip(el)).length,
      inert: [...document.querySelectorAll('[inert]')].filter((el) => el !== host && !host.contains(el)).length,
      host: box(host)!,
      surface,
      topmost,
      shower: drawnEl(showerRow) ? box(showerRow) : null,
      showerId: showerEl ? `#${showerEl.id}` : '',
      scroller,
      scrolls: !!items && items.scrollHeight > items.clientHeight + 1,
      drawn: drawnEl(panel) || drawnEl(dialog),
      containerShown: !container || drawnEl(container),
      focus,
      focusInside: !!active && (active === host || host.contains(active)),
      focusDrawn: !deep || deep === document.body || (deep.getClientRects().length > 0 && deep.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)),
      scrollY: Math.round(window.scrollY),
      vw: document.documentElement.clientWidth,
      vh: document.documentElement.clientHeight,
      dir: document.documentElement.dir || 'ltr',
    };
  });

const ICONS = ['home', 'inbox', 'send', 'draft', 'delete', 'star', 'label', 'settings', 'help', 'person', 'search', 'bookmark', 'palette', 'edit', 'schedule', 'public', 'menu_book', 'folder'];
const ITEM = (value: string, i: number) => `<tanrei-navigation-drawer-item id="i-${value}" value="${value}" label="Destination ${value}" icon="${ICONS[i % ICONS.length]}"></tanrei-navigation-drawer-item>`;

/** The drawer's markup: a menu button, eighteen destinations and a group of four after the ninth. */
function drawerMarkup(config: PageConfig) {
  const responsive = config.presentation === 'responsive' || config.presentation === 'held';
  const attributes = [
    'id="s"',
    'label="Navigation"',
    `value="${config.value}"`,
    responsive ? 'responsive' : `variant="${config.presentation === 'standard' ? 'standard' : 'modal'}"`,
    config.collapsible ? 'collapsible' : '',
    config.collapsed ? 'expanded="false"' : '',
    config.open ? 'open' : '',
    config.presentation === 'held' ? 'slot="navigation"' : '',
  ].filter(Boolean);
  const group = `<tanrei-navigation-drawer-group id="g" label="Archive" icon="archive"${config.groupOpen ? ' open' : ''}>${GROUPED.map((v, i) => ITEM(v, i + 3)).join('')}</tanrei-navigation-drawer-group>`;
  const items = TOP.map((v, i) => ITEM(v, i) + (i === GROUP_AFTER - 1 ? group : '')).join('');
  return `<tanrei-navigation-drawer ${attributes.join(' ')}>
    <tanrei-button id="menu" slot="header-button" variant="text" label="Menu"><span slot="icon">menu</span></tanrei-button>
    ${items}
  </tanrei-navigation-drawer>`;
}

/** The page's content beside the drawer: a product's button that opens it, another button, and a page taller than the window. */
const CONTENT = `<button id="opener" type="button">Navigation</button> <button id="after" type="button">After</button><div style="block-size: 2400px"></div>`;

/** The page of one sequence. */
async function mount(page: Page, config: PageConfig) {
  await page.setViewportSize({ width: config.width, height: config.height });
  if (config.presentation === 'held') {
    const content = `<header slot="header"><tanrei-app-bar headline="Product"><tanrei-button id="shell-menu" slot="navigation" data-app-shell-menu variant="text" label="Menu"><span slot="icon">menu</span></tanrei-button></tanrei-app-bar></header>
      ${drawerMarkup(config)}
      <main id="main" tabindex="-1">${CONTENT}</main>`;
    await mountFixtures(page, loadSpec('app-shell'), { icons: true, fixtures: [{ id: 'property', props: {}, content }], reducedMotion: config.reducedMotion });
  } else {
    await mountFixtures(page, loadSpec('navigation-drawer'), { icons: true, fixtures: [], reducedMotion: config.reducedMotion });
    const place = `${config.sticky ? 'position: sticky; inset-block-start: 0;' : 'position: relative;'} block-size: 100vh; flex: none;`;
    const container =
      config.container === 'dialog'
        ? `<dialog id="w" open style="${place} inset: auto; margin: 0; padding: 0; border: 0; max-block-size: none; max-inline-size: none; background: none; color: inherit;">${drawerMarkup(config)}</dialog>`
        : `<section id="w" style="${place}">${drawerMarkup(config)}</section>`;
    const html = `<style>#w > tanrei-navigation-drawer { block-size: 100%; }</style>
      <div id="stage" style="display: flex; align-items: flex-start;">${container}<div id="content" style="flex: 1; min-inline-size: 0; padding: 16px;">${CONTENT}</div></div>`;
    await rewrite(
      page.locator('main'),
      (main, markup) => {
        main.style.display = 'block';
        main.style.padding = '0';
        main.innerHTML = markup;
      },
      html,
    );
  }
  await page.evaluate(async ([dir, held]) => {
    document.documentElement.dir = dir;
    const el = document.getElementById('s')!;
    await customElements.whenDefined(el.localName);
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const detail = (event: Event) => ((event as CustomEvent).detail ?? {}) as Record<string, unknown>;
    for (const type of ['close', 'change', 'reselect', 'expandedchange', 'standardhiddenchange', 'presentationchange']) {
      el.addEventListener(type, (event) => {
        if (event.target !== el) return;
        const d = detail(event);
        log.push(type === 'close' ? 'close' : `${type}:${d.value ?? d.expanded ?? d.standardHidden ?? d.presentation}`);
      });
    }
    el.addEventListener('toggle', (event) => {
      if ((event.target as Element).localName === 'tanrei-navigation-drawer-group') log.push(`toggle:${detail(event).open}`);
    });
    // The product's button for a drawer that is not held: it opens and closes the drawer, as a product's page does.
    if (!held) document.getElementById('opener')!.addEventListener('click', () => ((el as unknown as { open: boolean }).open = !(el as unknown as { open: boolean }).open));
  }, [config.dir, config.presentation === 'held'] as const);
  await askForFrame(page);
  return { expanded: await resolveToken(page, '--tanrei-comp-navigation-drawer-breakpoint-expanded'), collapsed: await resolveToken(page, '--tanrei-comp-navigation-drawer-breakpoint-collapsed') };
}

const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log.slice());

/** Until what the step set off has played out: a frame, every motion in every tree of the page, two frames more. */
async function settle(page: Page) {
  await askForFrame(page);
  await motionEnded(page);
  await askForFrame(page);
  await askForFrame(page);
}

/** What the drawer is at a window `width` (NVD-53), for its configuration. */
function kindAt(config: PageConfig, width: number, breakpoints: { expanded: number; collapsed: number }): Kind {
  if (config.presentation === 'standard') return 'standard';
  if (config.presentation === 'modal') return 'modal';
  if (config.presentation === 'collapsible') return 'column';
  if (width >= breakpoints.expanded) return 'standard';
  return width >= breakpoints.collapsed && config.collapsible ? 'column' : 'modal';
}

/** What the sequence knows besides what the page shows. */
interface Model {
  config: PageConfig;
  engine: string;
  breakpoints: { expanded: number; collapsed: number };
  width: number;
  /**
   * Where focus was as the drawer last opened (NVD-22, NVD-28 give it back there): one of these — a pointer's press on
   * a control focuses it first in Chromium and Firefox, not in WebKit on macOS — or null where the drawer is over the
   * content because the window's width took it there open, which no opening did (NVD-54 says where focus goes then, not
   * where it goes back to).
   */
  focusBeforeOpen: string[] | null;
  /** The container is hidden. */
  hidden: boolean;
  /**
   * Focus was taken from the drawer, or never given to it, while its container was hidden and it was over the content
   * (or became so): nothing has given it back. The spec says nothing of a drawer whose container is hidden.
   */
  focusLost: boolean;
  /** The window's height changed while the drawer was open over the content as its column widened (see `problems`). */
  columnResized: boolean;
}

const over = (kind: Kind, open: boolean) => open && kind !== 'standard';
/** Whether the drawer is drawn: beside the content while open, or while a responsive one is not hidden there (NVD-53); its column always (NVD-40); over the content while open. */
const shownAs = (kind: Kind, seen: Pick<Seen, 'open' | 'standardHidden'>, responsive: boolean) => (kind === 'column' ? true : kind === 'modal' ? seen.open : seen.open || (responsive && !seen.standardHidden));

/** What a step must have emitted: one of these lists, exactly. */
type Heard = string[][];
/**
 * Where focus must be after it: an id (or one of several); `shower`, the row that shows the selection; `inside` or
 * `not-inside` the drawer; `kept` where it was; or nothing to check.
 */
type FocusRule = string | string[] | 'shower' | 'inside' | 'not-inside' | 'kept' | { anyOf: Exclude<FocusRule, null>[] } | null;

interface Expected {
  heard: Heard;
  /** The open state the step left where it is the product's script or button that set it. */
  open?: boolean;
  focus: FocusRule;
  /** The row that shows the selection must be in view (NVD-57). */
  inView?: boolean;
  /** The page behind must not have scrolled (NVD-19, NVD-61). */
  pageStill?: boolean;
}

/** The id of the control a step activated, if it was one. */
const pressedId = (action: Action) => (action.kind === 'menu' ? '#menu' : action.kind === 'shell-menu' ? '#shell-menu' : action.kind === 'opener' ? '#opener' : null);

/** Where focus goes when the drawer closes (NVD-22, NVD-28): back to where it was as the drawer opened, if it was inside. */
function returned(action: Action, before: Seen, model: Model, inside = before.focusInside): FocusRule {
  const pressed = pressedId(action);
  if (!inside) return pressed ? [before.focus, pressed] : 'kept';
  // Over the content because the width took it there: where focus goes back to is not said.
  if (!model.focusBeforeOpen) return null;
  // Held by an app shell, focus that would go back to nothing goes to the shell's menu button (the shell's close, for a
  // press that gave the button no focus in Safari) — also where the product's script opened the drawer, which APS-7
  // and NVD-22 do not say: it would stay on the page. Taken, and reported.
  if (model.config.presentation === 'held' && model.focusBeforeOpen.includes('body')) return [...model.focusBeforeOpen, '#shell-menu', ...(pressed ? [pressed] : [])];
  // The drawer takes the pressed menu button for the element that had focus where the press gave it none (NVD-22);
  // where nothing had it (`body`), focus goes where the platform puts it, which is the page itself.
  return [...model.focusBeforeOpen, ...(pressed ? [pressed] : [])];
}

/** What each step owes, from what the page showed before it and after it. */
function expected(action: Action, before: Seen, after: Seen, model: Model): Expected {
  const { config } = model;
  const responsive = config.presentation === 'responsive' || config.presentation === 'held';
  const held = config.presentation === 'held';
  const kind = kindAt(config, model.width, model.breakpoints);
  const wasOver = over(kind, before.open);
  const wasShown = shownAs(kind, before, responsive) && !model.hidden;
  /** An opening by the person or the product: focus goes to the row that shows the selection, which is then in view. */
  const opening = (open: boolean): Pick<Expected, 'focus' | 'inView'> => {
    if (model.hidden) return { focus: null };
    // Over the content where it was not (NVD-19, NVD-40: a column widens), or beside it where it was not drawn (NVD-28).
    const shows = kind === 'standard' ? !wasShown && shownAs(kind, { open, standardHidden: before.standardHidden }, responsive) : !wasOver && open;
    if (!shows) return { focus: 'kept' };
    // A responsive drawer's standard presentation that the product shows by setting open: NVD-53 has it behave as a
    // standard drawer, which moves focus in as it opens (NVD-28), while NVD-106 moves none where the product shows it by
    // standardHidden. The web moves none; either is taken.
    if (responsive && kind === 'standard') return { focus: { anyOf: ['kept', 'shower'] } };
    // Left out: a collapsible modal drawer that widens from its column while its group is open draws the group's rows
    // only once it is expanded, and the opening takes focus in the column's layout — to the drawer itself where the
    // selection is in the group (its row not drawn yet), and to a row the group's rows then push out of the items'
    // space where it comes after them (NVD-19, NVD-57: focus to the selected destination, which is then in view). Focus
    // is still checked to be inside it. Shortest sequence: a collapsible modal drawer, its group open, 600 × 480; open
    // it by script with value a0 (focus on the drawer, not a0) or d16 (d16 focused at 544–580, the items' space 48–480).
    if (kind === 'column' && !held && before.groupOpen) return { focus: 'inside' };
    return { focus: 'shower', inView: true };
  };
  switch (action.kind) {
    case 'menu': {
      const key = action.by !== 'pointer';
      const stays: FocusRule = key ? '#menu' : [before.focus, '#menu'];
      // NVD-37: an open modal drawer, collapsible, closes for its menu button.
      if (config.collapsible && wasOver) return { heard: [['close']], focus: returned(action, before, model) };
      if (config.collapsible && kind === 'standard') return { heard: [[`expandedchange:${!before.expanded}`]], focus: stays };
      if (config.collapsible && kind === 'column') return { heard: [['expandedchange:true']], ...opening(true) };
      // Not a menu button (not collapsible, or a responsive drawer in its modal presentation, which has no other form).
      return { heard: [[]], focus: stays };
    }
    case 'shell-menu': {
      const key = action.by !== 'pointer';
      const stays: FocusRule = key ? '#shell-menu' : [before.focus, '#shell-menu'];
      if (wasOver) return { heard: [['close']], focus: returned(action, before, model) };
      if (kind === 'standard') {
        // NVD-106: hidden where it is shown, shown again where it is hidden; focus in the drawer goes to the menu button.
        const hide = before.open || !before.standardHidden;
        const told = before.standardHidden !== hide ? [`standardhiddenchange:${hide}`] : [];
        return { heard: [told], open: !hide, focus: hide && before.focusInside ? '#shell-menu' : stays };
      }
      if (kind === 'column') return { heard: [['expandedchange:true']], ...opening(true) };
      // NVD-37 has an app shell's menu button do what the drawer's own does, whether or not it is collapsible — emit
      // expandedChange with true and open it — while the event's own description names a collapsible drawer, and a
      // drawer in the modal presentation is one that is not collapsible (NVD-53): either is taken.
      return { heard: [['expandedchange:true'], []], open: true, ...opening(true) };
    }
    case 'opener': {
      const then: Pick<Expected, 'focus' | 'inView'> = before.open ? { focus: wasShown ? returned(action, before, model) : 'kept' } : opening(true);
      // Where the drawer moves no focus, the press has focused the button in Chromium and Firefox (not in WebKit on macOS).
      const moves = then.focus === 'shower' || then.focus === 'inside' || then.focus === null;
      return { heard: [[]], open: !before.open, ...then, ...(moves ? {} : { focus: { anyOf: [then.focus!, '#opener'] } }) };
    }
    case 'script-open':
      return { heard: [[]], open: true, ...(before.open ? { focus: 'kept' } : opening(true)) };
    case 'script-close': {
      // NVD-53: a responsive drawer closed beside the content is still shown there unless standardHidden.
      const stillShown = shownAs(kind, { open: false, standardHidden: before.standardHidden }, responsive);
      // The web closes a modal drawer for its product too, and fires close as a native dialog does: the event's
      // description names only the person's reasons (NVD-20), so either is taken.
      const focus = model.hidden ? null : wasOver || (before.open && wasShown && !stillShown) ? returned(action, before, model) : 'kept';
      return { heard: wasOver ? [[], ['close']] : [[]], open: false, focus };
    }
    case 'escape':
      if (wasOver && model.hidden) return { heard: [[], ['close']], focus: null };
      // NVD-20: Escape closes a modal drawer; held below a header, while focus is in the drawer or on that menu button —
      // an Escape typed elsewhere in the header leaves it open, and the spec says nothing of one typed on the page itself.
      if (wasOver && held && !before.focusInside && before.focus !== '#shell-menu') return { heard: [[], ['close']], focus: null };
      if (wasOver) return { heard: [['close']], focus: returned(action, before, model) };
      // NVD-18: a standard drawer never closes.
      return { heard: [[]], focus: 'kept' };
    case 'press-outside':
      // NVD-20: a press on the scrim closes it; elsewhere, nothing.
      if (wasOver) return { heard: [['close']], focus: returned(action, before, model) };
      return { heard: [[]], focus: null };
    case 'select': {
      // NVD-1, NVD-21: change for another destination, reselect for the selected one; over the content it then closes.
      const value = action.chosen ?? '';
      const told = value === before.value ? `reselect:${value}` : `change:${value}`;
      if (wasOver) {
        // A pointer's press on the destination focuses it first in Chromium and Firefox (not in WebKit on macOS), so
        // focus is inside as the drawer closes, wherever it was before.
        const back = returned(action, before, model, true);
        return { heard: [[told, 'close']], focus: action.by === 'pointer' && Array.isArray(back) ? [...back, before.focus] : back };
      }
      return { heard: [[told]], focus: action.by === 'pointer' ? [`#i-${value}`, before.focus] : `#i-${value}`, inView: true };
    }
    case 'group': {
      const stays: FocusRule = action.by === 'pointer' ? ['#g', before.focus] : '#g';
      // NVD-45: expanded, its row opens or closes it.
      if (!before.collapsed) return { heard: [[`toggle:${!before.groupOpen}`]], focus: stays };
      // NVD-47: collapsed, its cell asks for the expanded form (which opens a column, NVD-37) and opens it where it is
      // closed, and focus goes to its row once the drawer is expanded.
      const told = before.groupOpen ? [['expandedchange:true']] : [['expandedchange:true', 'toggle:true'], ['toggle:true', 'expandedchange:true']];
      return { heard: told, focus: '#g', ...(kind === 'column' ? { open: true } : {}) };
    }
    case 'tab':
      // NVD-28: Tab leaves a standard drawer without closing it; NVD-19: a modal one keeps focus inside.
      return { heard: [[]], focus: wasOver && !held && !model.focusLost && !model.hidden ? 'inside' : null };
    case 'resize': {
      // NVD-54: a change of presentation keeps open, emits no close, and one presentationchange.
      const now = kindAt(config, action.width, model.breakpoints);
      return { heard: [responsive && now !== kind ? [`presentationchange:${now}`] : []], open: before.open, focus: null };
    }
    case 'dir':
      // NVD-50: drawn for the new direction at once, keeping its form, its open state, the selection and focus.
      return { heard: [[]], open: before.open, focus: 'kept' };
    case 'scroll-page':
      return { heard: [[]], open: before.open, focus: 'kept', pageStill: wasOver && !model.hidden };
    case 'scroll-drawer':
      return { heard: [[]], open: before.open, focus: 'kept', pageStill: true };
    case 'hide':
    case 'show':
      // Hiding what holds the drawer is no reason the spec names for closing it.
      return { heard: [[]], open: before.open, focus: null };
  }
}

/** A pointer's press: on a control, a destination, a group's row or the page. */
const byPointer = (action: Action) => action.kind === 'press-outside' || action.kind === 'opener' || ('by' in action && action.by === 'pointer');

/**
 * What a step owes in this engine. WebKit on macOS gives a pressed button no focus and takes focus from where it was,
 * so after a pointer's press focus may be on the page itself — inside an open modal drawer too, which the drawer does
 * not hold there, as a native modal `<dialog>` does not — and a press that opens it found focus there. Taken in WebKit
 * (the step loop also stops checking that focus is inside an open modal drawer until it next opens).
 */
function owed(action: Action, before: Seen, after: Seen, model: Model): Expected {
  const want = expected(action, before, after, model);
  if (model.engine === 'webkit' && byPointer(action) && want.focus !== null) want.focus = { anyOf: [want.focus, 'body'] };
  return want;
}

/** The problems with what the page shows now, or an empty list. */
function problems(after: Seen, before: Seen, want: Expected, expectOpen: boolean, model: Model, state: { expanded: boolean; standardHidden: boolean; value: string }): string[] {
  const { config } = model;
  const found: string[] = [];
  const responsive = config.presentation === 'responsive' || config.presentation === 'held';
  const held = config.presentation === 'held';
  const kind = kindAt(config, model.width, model.breakpoints);
  if (after.open !== expectOpen) found.push(`open is ${after.open}, expected ${expectOpen}`);
  // NVD-55: only the person's request and the product write expanded and standardHidden; the value follows a change.
  if (after.expanded !== state.expanded) found.push(`expanded is ${after.expanded}, expected ${state.expanded}`);
  if (after.standardHidden !== state.standardHidden) found.push(`standardHidden is ${after.standardHidden}, expected ${state.standardHidden}`);
  if (after.value !== state.value) found.push(`value is ${after.value}, expected ${state.value}`);
  if (responsive && after.presentation !== kind) found.push(`presentation is ${after.presentation}, expected ${kind} at ${model.width} wide`);
  const at = `surface ${fmt(after.surface)}, column ${fmt(after.host)}, window ${after.vw}×${after.vh}, ${after.dir}, ${kind}${held ? ' held' : ''}`;
  if (!model.hidden) {
    if (over(kind, after.open)) {
      if (!after.topmost) found.push(`open over the content and not the topmost thing drawn at its centre (${at})`);
      if (held && after.modal > 0) found.push(`held by an app shell, yet ${after.modal} dialog(s) of its own are modal`);
      if (!held && after.modal !== 1) found.push(`open over the content with ${after.modal} modal dialog(s) of its own, not one`);
      if (!held && !model.focusLost && !after.focusInside) found.push(`open over the content, and focus is outside it (${after.focus})`);
      // NVD-40: the dialog of a collapsible modal drawer stands over its column.
      if (kind === 'column' && after.surface) {
        const start = after.dir === 'rtl' ? after.surface.right - after.host.right : after.surface.left - after.host.left;
        // Left out: the column's height changed while the drawer was open (the window's height, for a column as tall as
        // the window), and its dialog (not a held drawer's panel) keeps the height it opened at — taller than the window or short of the column's
        // foot (NVD-40). Shortest sequence: a collapsible modal drawer at 600 × 480, opened by script, the window
        // resized to 600 × 560: the dialog 480 high over a column 560 high. Its top and start edge are still checked.
        const height = model.columnResized ? 0 : Math.abs(after.surface.height - after.host.height);
        if (Math.abs(after.surface.top - after.host.top) > 1 || Math.abs(start) > 1 || height > 1) found.push(`open, and not lined up with its column (${at})`);
      }
    } else {
      if (after.modal > 0) found.push(`not over the content, yet ${after.modal} dialog(s) of its own are modal`);
      if (after.topLayer > 0) found.push(`not over the content, yet ${after.topLayer} element(s) stand in the top layer`);
      if (after.inert > 0) found.push(`not over the content, yet ${after.inert} element(s) of the page are inert`);
    }
    if (!after.focusDrawn) found.push(`focus is on something that is not drawn (${after.focus})`);
    if (want.inView && shownAs(kind, after, responsive)) {
      const s = after.shower;
      const sc = after.scroller;
      if (!s || !sc) found.push(`the row that shows the selection (${after.showerId}) is not drawn`);
      else if (s.top < sc.top - 1 || s.bottom > sc.bottom + 1) found.push(`the row that shows the selection (${after.showerId}) ${fmt(s)} is not wholly inside the space its items scroll in ${fmt(sc)}`);
    }
  }
  if (want.pageStill && after.scrollY !== before.scrollY) found.push(`the page behind scrolled from ${before.scrollY} to ${after.scrollY}`);
  if (want.focus !== null && !focusMet(want.focus, after, before)) found.push(`focus is on ${after.focus}${after.focusInside ? ' (inside)' : ''}, expected ${focusSaid(want.focus, after, before)}`);
  return found;
}

/** Whether focus is where `rule` puts it. */
function focusMet(rule: Exclude<FocusRule, null>, after: Seen, before: Seen): boolean {
  if (typeof rule === 'object' && !Array.isArray(rule)) return rule.anyOf.some((one) => focusMet(one, after, before));
  if (rule === 'shower') return after.focus === after.showerId;
  if (rule === 'inside') return after.focusInside;
  if (rule === 'not-inside') return !after.focusInside;
  if (rule === 'kept') return after.focus === before.focus;
  return Array.isArray(rule) ? rule.includes(after.focus) : after.focus === rule;
}

function focusSaid(rule: Exclude<FocusRule, null>, after: Seen, before: Seen): string {
  if (typeof rule === 'object' && !Array.isArray(rule)) return rule.anyOf.map((one) => focusSaid(one, after, before)).join(', or ');
  if (rule === 'kept') return `kept on ${before.focus}`;
  if (rule === 'shower') return `the row that shows the selection, ${after.showerId}`;
  return Array.isArray(rule) ? rule.join(' or ') : rule;
}

const fmt = (b: Box | null) => (b ? `[${b.left.toFixed(1)}, ${b.top.toFixed(1)} → ${b.right.toFixed(1)}, ${b.bottom.toFixed(1)}]` : 'none');

/** The centre of `selector`'s element, where it is what is drawn there; else null. */
const hittable = (page: Page, selector: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || !el.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)) return null;
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (x < 0 || y < 0 || x > document.documentElement.clientWidth || y > document.documentElement.clientHeight) return null;
    const hit = document.elementFromPoint(x, y);
    return hit && (hit === el || el.contains(hit)) ? { x, y } : null;
  }, selector);

/** The destinations wholly in view in the space the items scroll in and drawn there, by value. */
const shownDestinations = (page: Page) =>
  page.evaluate(() => {
    const host = document.getElementById('s')!;
    const items = host.shadowRoot!.querySelector('.items');
    if (!items) return [];
    const space = items.getBoundingClientRect();
    return [...host.querySelectorAll('tanrei-navigation-drawer-item')]
      .filter((el) => {
        const row = el.shadowRoot?.querySelector('.container');
        if (!row) return false;
        const r = row.getBoundingClientRect();
        if (!r.width || r.top < space.top || r.bottom > space.bottom) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit === el;
      })
      .map((el) => (el as unknown as { value: string }).value);
  });

/** A point over nothing that takes focus or a press: the scrim of a drawer over the content, or the page's blank. */
const blankPoint = (page: Page) =>
  page.evaluate(() => {
    const host = document.getElementById('s')!;
    const [vw, vh] = [document.documentElement.clientWidth, document.documentElement.clientHeight];
    const own = host.shadowRoot!;
    const surface = (own.querySelector('dialog:modal') ?? own.querySelector('.drawer'))?.getBoundingClientRect();
    for (const fy of [0.6, 0.9, 0.4, 0.75]) {
      for (const fx of [0.85, 0.7, 0.95, 0.5, 0.15]) {
        const [x, y] = [Math.round(vw * fx), Math.round(vh * fy)];
        const hit = document.elementFromPoint(x, y);
        if (!hit) continue;
        const inside = !!surface && x >= surface.left && x <= surface.right && y >= surface.top && y <= surface.bottom;
        // The scrim: the drawer's own, outside its surface (a dialog's backdrop is hit as the dialog, so as the host).
        if (hit === host && !inside) return { x, y };
        if (['content', 'stage', 'main'].includes(hit.id) || hit === document.body || hit === document.documentElement || (hit.localName === 'div' && !hit.id && hit.parentElement?.id === 'content')) return { x, y };
      }
    }
    return null;
  });

/** Activates the control at `selector`: a pointer's press at its centre, or focus and a key. */
async function activate(page: Page, selector: string, by: By): Promise<boolean> {
  const point = await hittable(page, selector);
  if (!point) return false;
  if (by === 'pointer') {
    await page.mouse.click(point.x, point.y);
    await park(page);
  } else {
    await page.locator(selector).evaluate((el) => (el as HTMLElement).focus());
    await askForFrame(page);
    await page.keyboard.press(by);
  }
  return true;
}

/** The pointer rests where no control stands: the window's bottom corner at the end of the line. */
const park = async (page: Page) => {
  const { vw, vh, rtl } = await page.evaluate(() => ({ vw: document.documentElement.clientWidth, vh: document.documentElement.clientHeight, rtl: document.documentElement.dir === 'rtl' }));
  await page.mouse.move(rtl ? 2 : vw - 2, vh - 2);
};

/** Does what the action says, and returns false where there was nothing to do it on (a control not drawn). */
async function act(page: Page, action: Action): Promise<boolean> {
  switch (action.kind) {
    case 'menu':
      return activate(page, '#menu', action.by);
    case 'shell-menu':
      return activate(page, '#shell-menu', action.by);
    case 'opener':
      return activate(page, '#opener', 'pointer');
    case 'select': {
      const shown = await shownDestinations(page);
      if (!shown.length) return false;
      const value = shown[Math.min(shown.length - 1, Math.floor(action.at * shown.length))]!;
      action.chosen = value;
      return activate(page, `#i-${value}`, action.by);
    }
    case 'group': {
      const point = await page.locator('#g').evaluate((el) => {
        const row = el.shadowRoot!.querySelector('.cell');
        if (!row) return null;
        const r = row.getBoundingClientRect();
        const space = document.getElementById('s')!.shadowRoot!.querySelector('.items')?.getBoundingClientRect();
        if (!r.width || !space || r.top < space.top || r.bottom > space.bottom) return null;
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        return document.elementFromPoint(x, y) === el ? { x, y } : null;
      });
      if (!point) return false;
      if (action.by === 'pointer') {
        await page.mouse.click(point.x, point.y);
        await park(page);
      } else {
        // The row's own button: the group's focus() gives focus to the selected destination it holds, if any.
        await page.locator('#g').evaluate((el) => el.shadowRoot!.querySelector<HTMLElement>('.cell')!.focus());
        await askForFrame(page);
        await page.keyboard.press(action.by);
      }
      return true;
    }
    case 'script-open':
    case 'script-close':
      await rewrite(page.locator('#s'), (el, open) => ((el as HTMLElement & { open: boolean }).open = open), action.kind === 'script-open');
      return true;
    case 'escape':
      await page.keyboard.press('Escape');
      return true;
    case 'press-outside': {
      const point = await blankPoint(page);
      if (!point) return false;
      await page.mouse.click(point.x, point.y);
      await park(page);
      return true;
    }
    case 'tab':
      await tab(page, { back: action.back });
      return true;
    case 'resize':
      await page.setViewportSize({ width: action.width, height: action.height });
      await askForFrame(page);
      await park(page);
      return true;
    case 'dir':
      await rewrite(page.locator('html'), (el) => (el.dir = el.dir === 'rtl' ? 'ltr' : 'rtl'));
      return true;
    case 'scroll-page': {
      const point = await blankPoint(page);
      if (!point) return false;
      await page.mouse.move(point.x, point.y);
      await page.mouse.wheel(0, action.delta);
      // Until the scroll the wheel set off stands still: WebKit on Linux takes one turn of the wheel over some frames, and
      // the next step aims a press where a control stands now — a press aimed mid-scroll lands beside the control.
      await atRest(page);
      await park(page);
      return true;
    }
    case 'scroll-drawer': {
      const point = await page.evaluate(() => {
        const items = document.getElementById('s')!.shadowRoot!.querySelector('.items');
        if (!items || items.scrollHeight <= items.clientHeight + 1) return null;
        const r = items.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, Math.max(r.top, 0) + Math.min(r.height, document.documentElement.clientHeight - Math.max(r.top, 0)) / 2];
        const hit = document.elementFromPoint(x, y);
        const host = document.getElementById('s')!;
        return hit && (hit === host || host.contains(hit)) ? { x, y } : null;
      });
      if (!point) return false;
      await page.mouse.move(point.x, point.y);
      await page.mouse.wheel(0, action.delta);
      // Until the items, and the page they must not scroll (NVD-61), stand still, as after a wheel over the page.
      // The drawer's own space (its part `content`), not a group's list of the same class.
      await atRest(page.locator('#s').locator('.items[part~="content"]'));
      await atRest(page);
      await park(page);
      return true;
    }
    case 'hide':
      // A dialog's `open` attribute itself, not close(): close() moves focus, which is not what is tested here.
      await rewrite(page.locator('#w'), (el, how) => (how === 'close' ? el.removeAttribute('open') : how === 'visibility' ? (el.style.visibility = 'hidden') : (el.hidden = true)), action.how);
      return true;
    case 'show':
      await rewrite(page.locator('#w'), (el) => {
        if (el.localName === 'dialog') el.setAttribute('open', '');
        el.style.visibility = '';
        el.hidden = false;
      });
      return true;
  }
}

/** Whether `heard` is one of the lists `allowed` names. */
const oneOf = (heard: string[], allowed: Heard) => allowed.some((list) => list.length === heard.length && list.every((one, i) => one === heard[i]));

/** The open state after a step that emitted `heard`, from `before`. */
const openAfter = (before: boolean, heard: string[], kind: Kind): boolean => {
  let open = before;
  for (const one of heard) {
    if (one === 'close' || one === 'standardhiddenchange:true') open = false;
    else if (one === 'standardhiddenchange:false') open = true;
    else if (one === 'expandedchange:true' && kind !== 'standard') open = true;
  }
  return open;
};

interface Sequence {
  title: string;
  config: PageConfig;
  /** The steps, or null to draw them from `rng` as the sequence runs. */
  steps: Action[] | null;
  rng: () => number;
}

function sequences(): Sequence[] {
  if (REPLAY) return [{ title: `replay (${REPLAY.page.presentation})`, config: REPLAY.page, steps: REPLAY.steps, rng: random(0) }];
  return Array.from({ length: RUNS }, (_, index) => {
    const rng = random(sequenceSeed(BASE_SEED, index));
    const config = pageConfig(index, rng);
    return { title: `sequence ${index} (${config.presentation}, seed ${BASE_SEED}#${index})`, config, steps: null, rng };
  });
}

for (const run of sequences()) {
  const { config } = run;
  test(`${run.title}: ${IDS}: after every step of a seeded run of openings and closings by its menu button, a product's button, Escape, the scrim and script, destinations chosen by pointer and keyboard, window sizes across the breakpoints, its container hidden and shown, the direction switched and the page and the items scrolled, the drawer is on top and keeps focus while over the content, its dialog stands over its column, focus goes where the spec puts it, the selection is in view after an opening, it emits only what the spec names, and a closed drawer leaves nothing in the top layer`, async ({ page, browserName }) => {
    const breakpoints = await mount(page, config);
    await settle(page);
    const first = await observe(page);
    const model: Model = { config, engine: browserName, breakpoints, width: config.width, focusBeforeOpen: ['body'], hidden: false, focusLost: false, columnResized: false };
    const state = { expanded: first.expanded, standardHidden: first.standardHidden, value: first.value };
    const done: Action[] = [];
    let heardSoFar = (await log(page)).length;
    const trace: string[] = [];
    const count = run.steps ? run.steps.length : STEPS;
    for (let step = 0; step < count; step++) {
      const before = await observe(page);
      const action: Action = run.steps ? { ...run.steps[step]! } : nextAction(run.rng, config, { open: before.open, hidden: model.hidden });
      delete (action as { skipped?: boolean }).skipped;
      done.push(action);
      const fail = (what: string) => {
        const replay = JSON.stringify({ page: config, steps: done });
        throw new Error(
          `${what}\n  at step ${step} (${JSON.stringify(action)}) of ${run.title}\n  page: ${JSON.stringify(config)}\n  steps: ${JSON.stringify(done)}\n  replay: TANREI_PROPERTY_REPLAY='${replay}' pnpm exec playwright test src/property-navigation-drawer.test.ts${run.steps ? '' : `\n  or: TANREI_PROPERTY_SEED=${BASE_SEED} pnpm exec playwright test src/property-navigation-drawer.test.ts -g "sequence ${run.title.match(/sequence (\d+)/)?.[1]} "`}`,
        );
      };
      const focusAtStart = before.focus;
      if (!(await act(page, action))) {
        done[done.length - 1] = { ...action, skipped: true };
        trace.push(`${step} ${JSON.stringify(action)} skipped: nothing to do it on`);
        continue;
      }
      // Where focus was as the drawer opened: a key's step focused its control first, and a pointer's press focuses it
      // first in Chromium and Firefox (not in WebKit on macOS).
      const control = action.kind === 'group' ? '#g' : pressedId(action);
      const opener = control && 'by' in action && action.by !== 'pointer' ? [control] : control ? [focusAtStart, control, ...(browserName === 'webkit' ? ['body'] : [])] : [focusAtStart];
      if (browserName === 'webkit' && byPointer(action)) model.focusLost = true;
      if (action.kind === 'hide') model.hidden = true;
      if (action.kind === 'show') model.hidden = false;
      await settle(page);
      let after = await observe(page);
      const kindBefore = kindAt(config, model.width, breakpoints);
      let want = owed(action, before, after, model);
      const heardNow = async () => (await log(page)).slice(heardSoFar);
      if (!want.heard.some((list) => list.length === 0)) {
        await expect
          .poll(async () => (await heardNow()).length > 0, { message: 'the step emitted nothing' })
          .toBe(true)
          .catch(async () => fail(`emitted ${JSON.stringify(await heardNow())}, expected one of ${JSON.stringify(want.heard)}`));
        await settle(page);
      }
      const heard = await heardNow();
      heardSoFar += heard.length;
      if (!oneOf(heard, want.heard)) fail(`emitted ${JSON.stringify(heard)}, expected one of ${JSON.stringify(want.heard)}`);
      if (action.kind === 'resize') model.width = action.width;
      const expectOpen = want.open ?? openAfter(before.open, heard, kindBefore);
      // What the person asked for, and what the drawer emitted, is what it holds now (NVD-55).
      for (const one of heard) {
        const [name, value] = one.split(':');
        if (name === 'expandedchange' && kindBefore === 'standard') state.expanded = value === 'true';
        if (name === 'standardhiddenchange') state.standardHidden = value === 'true';
        if (name === 'change' || name === 'reselect') state.value = value!;
      }
      // An opening: focus was there as it opened (NVD-22, NVD-28 give it back there).
      if (!before.open && expectOpen) {
        model.focusBeforeOpen = opener;
        model.focusLost = model.hidden;
      }
      const kindNow = kindAt(config, model.width, breakpoints);
      // Over the content now, open, without an opening: the width took it there (NVD-54).
      if (before.open && expectOpen && !over(kindBefore, true) && over(kindNow, true)) model.focusBeforeOpen = null;
      if (model.hidden && over(kindNow, expectOpen)) model.focusLost = true;
      if (!over(kindNow, expectOpen)) model.columnResized = false;
      else if (action.kind === 'resize' && action.height !== before.vh && config.presentation !== 'held') model.columnResized = true;
      let found: string[] = [];
      await expect
        .poll(
          async () => {
            after = await observe(page);
            want = owed(action, before, after, model);
            found = problems(after, before, want, expectOpen, model, state);
            return found;
          },
          { message: 'what the page shows after the step' },
        )
        .toEqual([])
        .catch(() => fail(found.join('\n  ')));
      trace.push(`${step} ${JSON.stringify(action)} → ${JSON.stringify(heard)} open=${after.open} ${kindAt(config, model.width, breakpoints)}${after.collapsed ? ' collapsed' : ''} modal=${after.modal} focus=${after.focus} shower=${after.showerId} ${after.vw}×${after.vh} ${after.dir}${model.hidden ? ' hidden' : ''}`);
    }
    await test.info().attach('steps', { body: `${JSON.stringify(config)}\n${trace.join('\n')}`, contentType: 'text/plain' });
    if (TRACE) console.log(`${run.title}\n  ${JSON.stringify(config)}\n  ${trace.join('\n  ')}`);
  });
}
