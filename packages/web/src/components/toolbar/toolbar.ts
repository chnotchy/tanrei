import { LitElement, type PropertyDeclarations, type PropertyValues, html, nothing } from 'lit';
import {
  AvailabilityController,
  DIRECTION_PROBE,
  DirectionController,
  GROUP_AVAILABILITY,
  GROUP_ITEM,
  GROUP_PLACE,
  type GroupItem,
  type GroupPlace,
  OpenAxesController,
  type PlacingGroup,
  RovingKeys,
  SEPARATION_VALUES,
  type SeparationProp,
  SizeProviderController,
  TARGET_CAPS,
  containedWheel,
  cssZoom,
  deepActive,
  flatParent,
  hostAria,
  isDisabledControl,
  report,
  syncSeparation,
} from '../../primitives/index.js';
import { WordsController } from '../../primitives/words.js';
import { laidOut } from '../../primitives/laid-out.js';
import { TanreiElement } from '../../primitives/element.js';
import { holdsProductName, nameHost, namedByProduct } from '../../primitives/delegated-aria.js';
import '../button/button.js';
import type { TanreiButtonSize } from '../button/button.js';
import '../menu/menu.js';
import type { TanreiMenu } from '../menu/menu.js';
import { TOOLBAR_CHILDREN, TOOLBAR_GROUP, type ToolbarGroupChannel } from './toolbar-group.js';
// The group is the toolbar's own element, defined and exported with it (`@tanrei/web/components/toolbar`).
export { TanreiToolbarGroup } from './toolbar-group.js';
export type { TanreiToolbarGroupChangeDetail, TanreiToolbarGroupSelection } from './toolbar-group.js';
import { AXES, styles } from './toolbar.styles.js';
import { DEBUG } from '../../primitives/debug.js';
import { observeInNextFrame } from '../../primitives/observe-in-next-frame.js';

/**
 * Where the toolbar stands: in place in the content (`inline`, the default), across the bottom edge (`docked`) or over
 * the content (`floating`), plus any variant a design system adds, which is drawn with the inline structure and its own
 * values (TBR-13).
 */
export type TanreiToolbarVariant = 'inline' | 'docked' | 'floating' | (string & {});
/** The direction the items run. A docked toolbar is always horizontal (TBR-6). */
export type TanreiToolbarOrientation = 'horizontal' | 'vertical';
/** What happens when the items do not fit: `menu` hides items from the end into an overflow menu, `scroll` scrolls them. */
export type TanreiToolbarOverflow = 'menu' | 'scroll';
/** How two groups, or a separator item, set items apart: `auto` takes `comp.toolbar.separation`. */
export type TanreiToolbarSeparation = SeparationProp;

const ORIENTATIONS: readonly string[] = ['horizontal', 'vertical'];
const OVERFLOWS: readonly string[] = ['menu', 'scroll'];
/** The item kinds' elements (`action`, `button`, `menu-button`: a Tanrei Button; `button-with-menu`). */
const BUTTON = 'tanrei-button';
const BUTTON_WITH_MENU = 'tanrei-button-with-menu';
const GROUP = 'tanrei-toolbar-group';
const SEPARATOR = 'tanrei-divider';
const MENU = 'tanrei-menu';
/** TBR-29: the fields a horizontal toolbar takes anywhere in its line — they keep Up and Down Arrow — and the select. */
const SELECT = 'tanrei-select';
const FIELDS: readonly string[] = [SELECT, 'tanrei-number-input'];
/** TBR-29: the fields a horizontal toolbar takes as its last item only, a Tab stop of their own: every key is theirs. */
const TAILS: readonly string[] = ['tanrei-text-input', 'tanrei-slider'];
/** The menu's item kinds, which an item's Menu holds and the overflow menu repeats (TBR-20). */
const MENU_ROWS = 'tanrei-menu-item, tanrei-menu-checkbox-item, tanrei-menu-radio-item, tanrei-submenu, tanrei-menu-group';

/**
 * SPB-33: how a Button with menu is told which half is the Tab stop (src/components/button-with-menu/button-with-menu.ts),
 * under a registered key, so that the toolbar does not load the Button with menu to place one.
 */
const ROVING_HALVES = Symbol.for('tanrei.roving-halves');
interface RovingHalves {
  halves(): HTMLElement[];
  setStop(stop: 0 | 1 | null | undefined): void;
}

type Item = HTMLElement & { disabled?: boolean; label?: string; toggle?: boolean; selected?: boolean; destructive?: boolean; menuLabel?: string } & Partial<GroupItem> & Partial<{ [ROVING_HALVES]: RovingHalves }>;

/**
 * What an item is to the toolbar: a Button or a Button with menu; a Select or a Number input, which keeps its own Up and
 * Down Arrow (TBR-29); or the last Text input or Slider, a Tab stop of its own that the arrow keys do not reach (TBR-29).
 */
type Role = 'button' | 'field' | 'tail';

/** One element of the toolbar's line, in order, a group's units in place of the group (TBR-22). */
interface Unit {
  kind: 'item' | 'other' | 'space' | 'sep' | 'overflow';
  /** What an item is (none for anything else). */
  role?: Role;
  /** What is shown or not: the slot an item is assigned to, a space, a line, the overflow button. */
  node: HTMLElement;
  /** The product's element, for an item or for content that is not an item. */
  item?: Element;
  /** The space before the overflow button. */
  last?: boolean;
}

/** A stop of the arrow keys (TBR-10): an item, a half of a Button with menu (TBR-25), or the overflow button (TBR-21). */
interface Stop {
  element: HTMLElement;
  owner: Element;
  half?: 0 | 1;
  /** TBR-29: a Select or a Number input, whose own control takes focus and keeps its own keys. */
  field?: boolean;
}

/** What the toolbar watches anew and has not given to its resize observer yet (`watch`): the container, items, holders. */
interface Joining {
  container: Element | null;
  items: Element[];
  holders: Element[];
}

/** Rounded to a hundredth of a pixel, so that a measurement that did not change does not re-render an item. */
const hundredths = (value: number) => Math.round(value * 100) / 100;
const isItem = (element: Element) => element.localName === BUTTON || element.localName === BUTTON_WITH_MENU;

/** Writes an attribute only where it differs: a string, present (`true`) or absent (`false`, `null`). */
function mark(element: Element, name: string, value: string | boolean | null) {
  if (value === false || value === null) {
    if (element.hasAttribute(name)) element.removeAttribute(name);
  } else {
    const text = value === true ? '' : value;
    if (element.getAttribute(name) !== text) element.setAttribute(name, text);
  }
}

/**
 * TBR-20: what a copy of a product's Menu row takes from the row it repeats — every attribute but where it is placed
 * (`slot`, `id`) and what the overflow menu writes on its own rows (focus, a submenu's open state, roles and ARIA).
 */
const OWN_ATTRIBUTES: ReadonlySet<string> = new Set(['slot', 'id', 'tabindex', 'open', 'role', 'style']);
const mirrored = (name: string) => !OWN_ATTRIBUTES.has(name) && !name.startsWith('aria-') && !name.startsWith('data-');

/** TBR-20: a paint that keeps `copy` drawing what `original` has, taking off what the original has lost since. */
function mirror(original: Element, copy: Element): () => void {
  let names = new Set(original.getAttributeNames().filter(mirrored));
  return () => {
    const now = new Set(original.getAttributeNames().filter(mirrored));
    for (const name of names) if (!now.has(name)) mark(copy, name, false);
    for (const name of now) mark(copy, name, original.getAttribute(name));
    names = now;
  };
}

/**
 * Holds a set of related controls — actions, toggles, a menu — as one Tab stop: inline where its content needs it, docked
 * across the bottom edge, or floating over the content.
 *
 * Contract: specs/toolbar.spec.json. Every value it reads is a `--tanrei-comp-toolbar-*` token: per variant the container's
 * color, elevation, corners, cross-axis size, end padding and minimum gap and the edge's color, the edge's width, and the
 * space, the line and the choice between them that set groups apart. It draws no text, glyph or state of its own. Its
 * items are the product's `<tanrei-button>` and `<tanrei-button-with-menu>` children, alone or in `<tanrei-toolbar-group>`s,
 * drawn from their own tokens with their own states, events and semantics (TBR-9); the toolbar lays them out, draws the
 * separation between groups and where a `<tanrei-divider>` separator stands (TBR-23), hides from the end what does not fit
 * into an overflow menu (TBR-18 … TBR-21) — or scrolls (`overflow="scroll"`, TBR-8) — and makes them one Tab stop moved
 * through with the arrow keys (TBR-10, TBR-25). A `size` set on it is the size of the Buttons, Buttons with menu,
 * Selects, Number inputs and Text inputs in it that set none of their own (TBR-31).
 *
 * Each child is assigned to a slot of its own (and a group's items each to one of the group's), so that the toolbar draws
 * the space and the lines between them as elements of its own, never as a margin on the product's element, and leaves a
 * hidden item out of the line while it stays in the page with its listeners and its state. What is hidden is decided
 * before a frame is drawn — when the toolbar is first laid out, and in the frame its length or its items change
 * (TBR-19) — from the lengths measured then, with no motion.
 *
 * The roving Tab stop is the items' `tabindex` (0 on the stop, -1 on the other enabled items; none on a disabled one); a
 * Button with menu is told which half is the stop (SPB-33). Between two items each item's hit area stops at the middle of
 * the gap, which the toolbar measures and gives its items through an internal channel (src/primitives/group-item.ts) — not
 * a styling API.
 *
 * @tag tanrei-toolbar
 * @slot - The items, in reading order: `<tanrei-button>` elements — an icon-only one for an action (a toggle such as Bold
 * is one with `toggle`), a labelled one, one with a `<tanrei-menu anchor="<its id>">` beside it for a menu button —
 * `<tanrei-button-with-menu>` elements, `<tanrei-toolbar-group>`s holding them (a group with `selection` makes its
 * toggles one choice or a set of choices, TBR-28) and `<tanrei-divider>` separators; in a horizontal toolbar,
 * `<tanrei-select>` and `<tanrei-number-input>` elements, which keep Up and Down Arrow, and one `<tanrei-text-input>` or
 * `<tanrei-slider>` as the last child, a Tab stop of its own (TBR-29). An item with `toolbar-overflow="never"` is never
 * hidden, and while the items scroll the run of them that ends the line stays at the end (TBR-30). Any other element
 * is still laid out, and reported in debug builds; text written directly in the toolbar or in a group is not drawn,
 * and is reported (TBR-12).
 * @csspart container - The surface: the variant's fill, elevation, corners and edge, holding the items.
 * @csspart separator - A line between two groups or where a separator stands (TBR-23); empty space under a gap separation.
 * @csspart overflow-button - The icon-only Button at the end that opens the menu of the hidden items (TBR-18).
 * @csspart overflow-menu - The Tanrei Menu of the hidden items (TBR-20).
 */
export class TanreiToolbar extends TanreiElement implements PlacingGroup {
  private readonly availability = new AvailabilityController(this, 'toolbar');
  static override styles = styles;
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' };

  static override properties: PropertyDeclarations = {
    variant: { type: String, reflect: true },
    orientation: { type: String, reflect: true },
    label: { type: String },
    overflow: { type: String, reflect: true },
    overflowLabel: { type: String, attribute: 'overflow-label' },
    separation: { type: String, reflect: true },
    size: { type: String, reflect: true },
    laid: { state: true },
    held: { state: true },
    overflowWanted: { state: true },
  };

  /**
   * `inline` (the default) stands in place where the layout puts it, as long as its items need and never longer than the
   * layout allows, with no surface, shadow or edge of its own in the default system; `docked` spans the bottom edge of the
   * screen, flush with it, its color reaching under the bottom inset; `floating` is a rounded, raised surface over the
   * content, as long as its items, placed by the layout that holds it. A value a design system adds is drawn with the
   * inline structure and its own values; a value the active system does not have is drawn as `inline` (reported in debug
   * builds, TBR-13).
   */
  variant: TanreiToolbarVariant = 'inline';

  /**
   * The direction the items run. `vertical` is for an inline or a floating toolbar beside the content; a docked toolbar
   * is always horizontal (reported in debug builds, TBR-6). Anything else is horizontal (TBR-13).
   */
  orientation: TanreiToolbarOrientation = 'horizontal';

  /** The toolbar's accessible name ("Formatting", "Message actions"). Never drawn. Required (TBR-12). */
  label = '';

  /**
   * When the items do not fit: `menu` (the default) hides items from the end, one at a time, into a menu opened from an
   * overflow button at the end (TBR-18); `scroll` keeps every item and scrolls them (TBR-8). Anything else is `menu`.
   */
  overflow: TanreiToolbarOverflow = 'menu';

  /** The overflow button's accessible name ("More actions"). Never drawn. Empty takes the product's word `toolbarOverflowLabel`. */
  overflowLabel = '';

  /**
   * How two groups, or a separator item, set items apart: `divider` draws a line with space on each side, `gap` leaves
   * empty space and no line. `auto` takes `comp.toolbar.separation`, the design system's answer (divider in the default
   * system). Anything else is `auto` (reported in debug builds).
   */
  separation: TanreiToolbarSeparation = 'auto';

  /**
   * The size of the Buttons and Buttons with menu it holds, as the Button's `size`: set on the toolbar, it is the size of
   * every one of them that sets none of its own, in a group or not, and of the overflow button (TBR-31), and the size of
   * the box of every Select, Number input and Text input that sets none, so that it stands as tall as the Buttons beside
   * it (a Slider takes none: its size is its track's weight). Only a size set
   * on the toolbar is passed: a toolbar that sets none (`null`, the default) leaves each item at its own default,
   * `medium`, or at the size a container around the toolbar sets. An item's own size always wins. It draws nothing of
   * the toolbar's own: its container size, paddings and gaps stay its variant's. A size a design system added to the
   * Button may be named.
   */
  size: TanreiButtonSize | null = null;

  /** TBR-31: the size set on the toolbar is passed to its items and its overflow button (src/primitives/size-cascade.ts). */
  private readonly sizes = new SizeProviderController(this, () => this.size);

  /** The children laid out in the line, in order (the anchored menus are not). */
  private laid: Element[] = [];
  /** The menus anchored to an item, held out of the line (TBR-24). */
  private held: Element[] = [];
  /** TBR-18: the overflow button is drawn from the first time an item had to be hidden. */
  private overflowWanted = false;

  /** TBR-13: variants a design system adds, and a value the active system does not have (src/primitives/axes.ts). */
  private readonly axes = new OpenAxesController(this, { component: 'toolbar', behavior: 'TBR-13', axes: AXES });
  /** TBR-18: the product's words, read where the instance gives no overflow label. */
  private readonly words = new WordsController(this);
  /**
   * TBR-30: a change of the layout direction while the items scroll. The fade's ends are logical, but how far the items
   * lie beyond each end is measured: the change moves the scroll position back to the start, and Firefox fires no scroll
   * event for that, so the fade stayed at the end the items had lain beyond and a cut piece of an item stood against the
   * kept run. Measured again once the change is laid out, before it is painted.
   */
  private readonly direction = new DirectionController(this, () => this.edgeTrack());

  /** TBR-10: the next and previous enabled stop, wrapping, and the first and last (no typeahead is passed to it). */
  private readonly keys = new RovingKeys({ wrap: true });
  /** TBR-10: the Tab stop: the stop that had focus last, or the one the stop moved to when that one left (`rove`). */
  private last: HTMLElement | null = null;
  /** The items whose `tabindex` the toolbar set, so that it can take it back when one leaves or is hidden. */
  private readonly roved = new Set<HTMLElement>();
  /** The Buttons with menu the toolbar made each half of a stop (SPB-33). */
  private readonly halved = new Set<Item>();
  /** TBR-9: where each item was placed last, with its reach toward its neighbours. */
  private readonly places = new Map<Element, GroupPlace>();
  /** TBR-18: the items hidden into the overflow menu now. */
  private folded = new Set<Element>();
  /** TBR-20: how each row of the overflow menu is drawn from what it stands for — run as it opens and while it is open. */
  private overflowPaints: Array<() => void> = [];
  /** TBR-20: what changes in the hidden items while the overflow menu is open (see `watchOverflowRows`). */
  private overflowWatch?: MutationObserver;
  private overflowRepainting = false;
  /** A change seen while the rows waited for the items to draw: they wait again, for what it made the items draw. */
  private overflowRepaintAgain = false;
  /** TBR-8: the items need more length than the toolbar has, and it scrolls them. */
  private scrolls = false;
  /** The items observed for their length (shown ones only: a hidden item is drawn as nothing). */
  private readonly watched = new Set<Element>();
  /** The boxes that hold the toolbar, up to the root, each with its length along the axis when last reported (see `watch`). */
  private readonly watchedAncestors = new Map<Element, number | null>();
  private watchedContainer: Element | null = null;
  /** Between a change made in the observer's callback and the next frame, nothing is observed (see `observed`). */
  private resting = false;
  /**
   * What `watch` found to watch that the observer is not given yet: given by `observeJoined`, outside the observer's
   * reports (see `watch`).
   */
  private joining: Joining | null = null;
  /** Whether the next frame callback decides what is shown again before it observes (`observed`). */
  private refit = false;
  /**
   * What `watch` found is given to the observer in the next frame callback (`observeJoined`), never in the turn that
   * found it: that may be a report, or the microtasks after one (a product's own report that changed the toolbar's
   * content, then `settle`).
   */
  private readonly observeSoon = observeInNextFrame(() => {
    const refit = this.refit;
    this.refit = false;
    this.resting = false;
    if (!this.isConnected) return;
    if (refit) this.fit();
    this.observeJoined();
  });

  private resize: ResizeObserver | null = null;
  private mutations: MutationObserver | null = null;

  constructor() {
    super();
    this.addEventListener('keydown', this.onKeyDown);
  }

  // ── Structure ──

  /** The structure it draws: docked and floating by name; every other value is inline (TBR-13). */
  private get docked() {
    return this.variant === 'docked';
  }

  /** The axis its items run along: a column for a vertical toolbar that is not docked (TBR-6). */
  private get axis(): 'inline' | 'block' {
    return !this.docked && this.orientation === 'vertical' ? 'block' : 'inline';
  }

  private get container(): HTMLElement | null {
    return this.renderRoot?.querySelector('.container') ?? null;
  }

  /** TBR-30: the box that scrolls the items before the run kept at the end, while there is one. */
  private get track(): HTMLElement | null {
    return this.renderRoot?.querySelector('.track') ?? null;
  }

  private get overflowButton(): Item | null {
    return this.renderRoot?.querySelector<Item>('.overflow') ?? null;
  }

  private get overflowMenu(): TanreiMenu | null {
    return this.renderRoot?.querySelector<TanreiMenu>('.overflow-menu') ?? null;
  }

  /** The element whose id `id` is, among the toolbar's descendants. */
  private byId(id: string): Element | null {
    return this.querySelector(`[id="${CSS.escape(id)}"]`);
  }

  /** TBR-24: a Menu anchored to one of the toolbar's elements, which is held out of the line. */
  private isAnchoredMenu(element: Element) {
    if (element.localName !== MENU) return false;
    const anchor = element.getAttribute('anchor');
    const target = anchor ? this.byId(anchor) : null;
    return !!target && target !== element;
  }

  /** TBR-24, TBR-20: the Menu anchored to an item, if any. */
  private menuOf(item: Element): TanreiMenu | null {
    if (!item.id) return null;
    const scope = item.parentElement ?? this;
    for (const child of [...scope.children, ...this.children]) {
      if (child.localName === MENU && child.getAttribute('anchor') === item.id) return child as TanreiMenu;
    }
    return null;
  }

  /** The groups among the toolbar's children. */
  private groups(): (HTMLElement & { [TOOLBAR_GROUP]?: ToolbarGroupChannel })[] {
    return this.laid.filter((child) => child.localName === GROUP) as (HTMLElement & { [TOOLBAR_GROUP]?: ToolbarGroupChannel })[];
  }

  /** TBR-29: the last Text input or Slider of a horizontal toolbar — its last child — or null. */
  private get tail(): Element | null {
    if (this.axis === 'block') return null;
    const last = this.laid[this.laid.length - 1];
    return last && TAILS.includes(last.localName) ? last : null;
  }

  /** What one of its elements is as an item (TBR-29): a field only in a horizontal toolbar, a tail only as the last child. */
  private roleOf(element: Element): Role | null {
    if (isItem(element)) return 'button';
    if (this.axis === 'block') return null;
    if (FIELDS.includes(element.localName)) return 'field';
    return element === this.tail ? 'tail' : null;
  }

  /** TBR-28, BTN-47: whether an item is one choice of its group's single selection. */
  private isChoice(element: Element) {
    const parent = element.parentElement as (HTMLElement & { [TOOLBAR_GROUP]?: ToolbarGroupChannel }) | null;
    return parent?.localName === GROUP && !!parent[TOOLBAR_GROUP]?.choice(element);
  }

  /**
   * TBR-30: where the run of items kept at the end begins while the items scroll — the index in `laid` of the first of
   * the items that end the line and whose overflow is never, with the tail — or null where there is none, or nothing
   * before it to scroll.
   */
  private pinnedFrom(): number | null {
    if (this.overflow !== 'scroll') return null;
    let from = this.laid.length;
    while (from > 0) {
      const child = this.laid[from - 1];
      const kept = child === this.tail || (isItem(child) && child.getAttribute('toolbar-overflow') === 'never');
      if (!kept) break;
      from--;
    }
    return from > 0 && from < this.laid.length ? from : null;
  }

  /** @internal A group's children changed: what the toolbar lays out is read again (TBR-22). */
  [TOOLBAR_CHILDREN] = () => {
    if (this.hasUpdated) void this.settle();
  };

  private readChildren() {
    const children = [...this.children];
    const held = children.filter((child) => this.isAnchoredMenu(child));
    const laid = children.filter((child) => !held.includes(child));
    const same = (a: Element[], b: Element[]) => a.length === b.length && a.every((element, i) => element === b[i]);
    if (!same(laid, this.laid)) this.laid = laid;
    if (!same(held, this.held)) this.held = held;
    if (this.hasUpdated) void this.settle();
  }

  // ── The group channel (src/primitives/group-item.ts) ──

  /** An item of this toolbar: a child, or a child of one of its groups. */
  private owns(child: Element) {
    const parent = child.parentElement;
    return isItem(child) && (parent === this || (parent?.localName === GROUP && parent.parentElement === this));
  }

  /** @internal TBR-10: the platform disabled or enabled one of its items (a fieldset around it): the Tab stop is read again. */
  [GROUP_AVAILABILITY](child: Element) {
    if (this.owns(child)) this.rove();
  }

  /** @internal TBR-9: where the toolbar places one of its items (src/primitives/group-item.ts); null for anything else. */
  [GROUP_PLACE](child: Element): GroupPlace | null {
    if (!this.owns(child) || child.localName !== BUTTON) return null;
    return this.places.get(child) ?? this.unplaced(child);
  }

  // ── Lifecycle ──

  override connectedCallback() {
    super.connectedCallback();
    this.resize ??= new ResizeObserver(this.observed);
    // TBR-10: an item that becomes disabled leaves the arrow keys' order. TBR-18: an item's own length, its kind and
    // whether it may be hidden decide what is shown — and the room it has: the product that gives the toolbar to another
    // slot of its own (`slot`) moves it under other boxes, of which a resize of a box it watches does not tell it where
    // those boxes keep their size.
    this.mutations ??= new MutationObserver((records) => this.mutated(records));
    this.mutations.observe(this, { childList: true, attributes: true, attributeFilter: ['disabled', 'toolbar-overflow', 'anchor', 'id', 'hidden', 'toggle', 'label', 'slot'], subtree: true });
    this.readChildren();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.resize?.disconnect();
    this.watched.clear();
    this.watchedAncestors.clear();
    this.watchedContainer = null;
    this.joining = null;
    this.mutations?.disconnect();
    this.overflowWatch?.disconnect();
  }

  private mutated(records: MutationRecord[]) {
    // What changes inside a product's Menu (its items) is the Menu's; the open overflow menu follows it on its own
    // (`watchOverflowRows`).
    const relevant = records.filter((record) => !(record.target instanceof Element && record.target.closest(MENU) && record.target.localName !== MENU));
    if (!relevant.length) return;
    if (relevant.some((record) => record.type === 'childList' && record.target === this) || relevant.some((record) => record.attributeName === 'anchor' || record.attributeName === 'id')) this.readChildren();
    else if (this.hasUpdated) void this.settle();
    // TBR-30: which items are kept at the end while the items scroll is drawn by the template.
    if (relevant.some((record) => record.attributeName === 'toolbar-overflow')) this.requestUpdate();
    if (relevant.some((record) => record.attributeName === 'disabled')) this.rove();
  }

  protected override firstUpdated() {
    void this.settle();
    // An empty toolbar has nothing to settle: a debug build checks the content once the element's children had a frame
    // to arrive.
    if (DEBUG) {
      requestAnimationFrame(() => {
        if (this.isConnected) this.checkContent();
      });
    }
  }

  protected override updated(changed: PropertyValues<this>) {
    // TBR-11: a toolbar named by its label, with its orientation; its items keep their own name, role and state.
    // TBR-26: its label is its whole name over the product's, which names it while the label is empty.
    nameHost(this, this.label);
    hostAria(this, { role: 'toolbar', 'aria-orientation': this.axis === 'block' ? 'vertical' : 'horizontal' });
    if (DEBUG && changed.has('label') && !this.label && !namedByProduct(this)) report(this, 'TBR-12', 'label is empty, so the toolbar has no accessible name; give it a label ("Formatting", "Message actions")');
    if (changed.has('orientation') || changed.has('variant')) {
      // TBR-13: an orientation the component does not define is horizontal. TBR-6: a docked toolbar is horizontal.
      if (!ORIENTATIONS.includes(this.orientation)) DEBUG && report(this, 'TBR-13', `orientation "${this.orientation}" is not a value of the toolbar; it is drawn as "horizontal"`);
      else if (DEBUG && this.orientation === 'vertical' && this.docked) report(this, 'TBR-6', 'a docked toolbar is horizontal; orientation "vertical" is for an inline or a floating toolbar');
    }
    if (DEBUG && changed.has('overflow') && !OVERFLOWS.includes(this.overflow)) report(this, 'TBR-13', `overflow "${this.overflow}" is not a value of the toolbar; it is drawn as "menu"`);
    if (DEBUG && changed.has('separation') && !(SEPARATION_VALUES as readonly string[]).includes(this.separation)) report(this, 'TBR-13', `separation "${this.separation}" is not a value of the toolbar; it is drawn as "auto"`);
    // TBR-23: without style queries, the name the cascade gives now is written for the styles to match.
    syncSeparation(this, this.container);
    // TBR-30: the container holds a box that scrolls the items before the run kept at the end, and does not scroll.
    this.container?.classList.toggle('pins', !!this.track);
    // Each child in a slot of its own; the anchored menus out of the line (TBR-24).
    const slots = [...(this.renderRoot.querySelectorAll<HTMLSlotElement>('.container slot.unit') ?? [])];
    const placed = this.laid.filter((child) => child.localName !== SEPARATOR);
    slots.forEach((slot, i) => {
      const child = placed[i];
      const nodes = slot.assignedNodes();
      if (child && (nodes.length !== 1 || nodes[0] !== child)) slot.assign(child);
    });
    this.renderRoot.querySelector<HTMLSlotElement>('slot.menus-slot')?.assign(...this.held);
    if (this.hasUpdated) void this.settle();
  }

  /**
   * TBR-19: what is shown is decided once every item the toolbar lays out has drawn itself — still before the frame,
   * since every element renders in a microtask — and again whenever a length changes (the observer, before the frame).
   */
  private settling = false;
  private async settle() {
    if (this.settling) return;
    this.settling = true;
    try {
      await this.updateComplete;
      const pending = [...this.groups(), ...this.querySelectorAll(`${BUTTON}, ${BUTTON_WITH_MENU}`), this.overflowButton].map((element) => (element as Partial<LitElement> | null)?.updateComplete);
      await Promise.all(pending);
      // A group draws its slots after its own update: its items are read from what it drew.
      await Promise.all(this.groups().map((group) => (group as Partial<LitElement>).updateComplete));
    } finally {
      this.settling = false;
    }
    if (this.isConnected) {
      this.fit();
      this.observeSoon.ask();
      if (DEBUG) this.checkContent();
    }
  }

  // ── The line (TBR-17, TBR-18, TBR-22, TBR-23) ──

  /** The toolbar's line in order: its own spaces, lines and slots, a group's units in place of the group, the overflow button. */
  private units(): Unit[] {
    const container = this.container;
    if (!container) return [];
    const units: Unit[] = [];
    const item = (node: HTMLElement, element: Element): Unit => {
      const role = this.roleOf(element);
      return role ? { kind: 'item', role, node, item: element } : { kind: 'other', node, item: element };
    };
    const read = (nodes: HTMLCollection) => {
      for (const node of nodes) {
        if (!(node instanceof HTMLElement)) continue;
        // TBR-30: the items before the run kept at the end, in the box that scrolls them.
        if (node.classList.contains('track')) read(node.children);
        else if (node.classList.contains('space')) units.push({ kind: 'space', node, last: node.classList.contains('before-overflow') });
        else if (node.classList.contains('sep')) units.push({ kind: 'sep', node });
        else if (node.classList.contains('overflow')) units.push({ kind: 'overflow', node });
        else if (node instanceof HTMLSlotElement) {
          const child = node.assignedElements()[0];
          if (!child) continue;
          const channel = (child as HTMLElement & { [TOOLBAR_GROUP]?: ToolbarGroupChannel })[TOOLBAR_GROUP];
          if (child.localName === GROUP && channel) {
            for (const unit of channel.units()) {
              if (unit.kind === 'space') units.push({ kind: 'space', node: unit.node });
              // A tail is the toolbar's own last child: in a group a Text input or a Slider is none of its kinds.
              else if (unit.item) units.push(item(unit.node, unit.item));
            }
          } else units.push(item(node, child));
        }
      }
    };
    read(container.children);
    return units;
  }

  /**
   * Shows the line with `hidden` left out: an item's slot is off while it is hidden; between two neighbouring things that
   * are shown, one line where a line stands between them (TBR-23: never two side by side, none at either end), else one
   * space; before the overflow button, a space only. Returns the units in order with what is shown.
   */
  private show(units: Unit[], hidden: ReadonlySet<Element>, overflowing: boolean): Unit[] {
    const content = (unit: Unit) => unit.kind === 'item' || unit.kind === 'other' || unit.kind === 'overflow';
    const present = (unit: Unit) => {
      if (unit.kind === 'overflow') return overflowing;
      return !!unit.item && !hidden.has(unit.item) && !(unit.item as HTMLElement).hidden;
    };
    const on = new Set<Unit>();
    for (const unit of units) if (content(unit) && present(unit)) on.add(unit);
    let previous = -1;
    units.forEach((unit, i) => {
      if (!on.has(unit)) return;
      if (previous >= 0) {
        const between = units.slice(previous + 1, i);
        const toOverflow = unit.kind === 'overflow';
        const line = toOverflow ? undefined : between.find((u) => u.kind === 'sep');
        const space = toOverflow ? between.find((u) => u.last) : [...between].reverse().find((u) => u.kind === 'space');
        if (line) on.add(line);
        else if (space) on.add(space);
      }
      previous = i;
    });
    for (const unit of units) {
      const off = !on.has(unit);
      if (unit.node.hasAttribute('data-off') !== off) unit.node.toggleAttribute('data-off', off);
    }
    return units.filter((unit) => on.has(unit));
  }

  /**
   * TBR-18, TBR-19: the CSS zoom the container is drawn at, read as `fit` starts (`cssZoom()`): what the toolbar measures
   * on the page is divided by it, so that what is hidden is decided in the toolbar's own pixels, as its container's
   * length, its padding and the lengths written on its spaces are. Measured on the page through a zoom of 1.5, the items
   * were found half as long again as the room they have: every item was hidden, and since a zoom changes no length in
   * the toolbar's own pixels, nothing reported its end and they stayed hidden after it.
   */
  private drawnPerOwn = 1;

  /** The length of an element's box along the toolbar's axis, in the toolbar's own pixels. */
  private lengthOf(element: Element) {
    const box = element.getBoundingClientRect();
    return (this.axis === 'block' ? box.height : box.width) / this.drawnPerOwn;
  }

  /**
   * TBR-16, TBR-17: each space shown is told the lengths of its two neighbours, from which its rule keeps their targets
   * apart (docked spaces ignore them: they share the free length).
   */
  private tellSpaces(shown: Unit[]) {
    shown.forEach((unit, i) => {
      if (unit.kind !== 'space') return;
      const before = shown[i - 1];
      const after = shown[i + 1];
      const put = (name: string, element: Element | undefined) => {
        const value = element ? `${hundredths(this.lengthOf(element))}px` : '';
        if (unit.node.style.getPropertyValue(name) !== value) {
          if (value) unit.node.style.setProperty(name, value);
          else unit.node.style.removeProperty(name);
        }
      };
      put('--_b', before && (before.item ?? before.node));
      put('--_a', after && (after.item ?? after.node));
    });
  }

  /** Whether what is shown needs more length along the axis than the toolbar has (TBR-8, TBR-18), half a pixel spared. */
  private overflows(shown: Unit[]) {
    const container = this.container;
    if (!container || !shown.length) return false;
    const block = this.axis === 'block';
    // TBR-30: while a box scrolls the items before the run kept at the end, their extent on screen depends on how far
    // it has scrolled; the line's length is the sum of what it shows, which stand side by side.
    if (this.track) {
      const style = getComputedStyle(container);
      const padding = block ? Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom) : Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
      const sum = shown.reduce((total, unit) => total + this.lengthOf(unit.item && unit.kind !== 'space' && unit.kind !== 'sep' ? unit.item : unit.node), 0);
      const has = block ? container.clientHeight : container.clientWidth;
      return has > 0 && sum + padding > has + 0.5;
    }
    const boxes = shown.map((unit) => (unit.item && unit.kind !== 'space' && unit.kind !== 'sep' ? unit.item : unit.node).getBoundingClientRect());
    const start = Math.min(...boxes.map((box) => (block ? box.top : box.left)));
    const end = Math.max(...boxes.map((box) => (block ? box.bottom : box.right)));
    const style = getComputedStyle(container);
    const padding = block ? Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom) : Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
    const has = block ? container.clientHeight : container.clientWidth;
    return has > 0 && (end - start) / this.drawnPerOwn + padding > has + 0.5;
  }

  /**
   * TBR-18, TBR-19: decides what is shown, at once — every item shown; then, while they need more length than the toolbar
   * has and the overflow is a menu, the overflow button, and items hidden from the end one at a time, skipping those whose
   * overflow is never. TBR-8: what still does not fit scrolls. Then the hit areas (TBR-9), the Tab stop (TBR-21) and the
   * observed lengths follow.
   */
  private fitting = false;
  private fit() {
    const container = this.container;
    if (!container || this.fitting || !this.isConnected) return;
    this.fitting = true;
    try {
      this.drawnPerOwn = cssZoom(container);
      const units = this.units();
      let shown = this.show(units, new Set(), false);
      this.tellSpaces(shown);
      const hidden = new Set<Element>();
      let over = this.overflows(shown);
      if (over && this.overflow !== 'scroll') {
        // The first time: the button is drawn, and this is decided again once it is (before the frame: TBR-19).
        if (!this.overflowButton) this.overflowWanted = true;
        shown = this.show(units, hidden, true);
        this.tellSpaces(shown);
        // TBR-29: a field is never hidden: it cannot be a row of the menu.
        const candidates = units
          .filter((unit) => unit.kind === 'item' && unit.role === 'button' && unit.item && !(unit.item as HTMLElement).hidden && unit.item.getAttribute('toolbar-overflow') !== 'never')
          .map((unit) => unit.item!)
          .reverse();
        over = this.overflows(shown);
        for (const item of candidates) {
          if (!over) break;
          hidden.add(item);
          shown = this.show(units, hidden, true);
          this.tellSpaces(shown);
          over = this.overflows(shown);
        }
      }
      // TBR-2: a docked toolbar with one thing in it centres it.
      container.classList.toggle('only', shown.length === 1);
      // TBR-8: what does not fit scrolls — with overflow scroll, or what remains of a menu's (items that are never hidden).
      this.scrolls = over;
      container.classList.toggle('scrolls', over);
      this.edgeTrack();
      const before = this.folded;
      this.folded = hidden;
      this.watch([
        ...units.filter((unit) => unit.item && !hidden.has(unit.item)).map((unit) => unit.item!),
        ...units.filter((unit) => unit.kind === 'space' || unit.kind === 'sep').map((unit) => unit.node),
      ]);
      this.placeItems(shown);
      const changed = before.size !== hidden.size || [...hidden].some((item) => !before.has(item));
      if (changed) this.hiddenChanged(before);
      // TBR-18: without a name the overflow button is drawn and works, is exposed unnamed, and the missing word is reported once.
      if (hidden.size && !this.words.get('toolbarOverflowLabel', this.overflowLabel)) {
        this.words.missing('toolbarOverflowLabel', DEBUG && { prop: 'overflowLabel', id: 'TBR-18', effect: 'the overflow button is drawn and works, and has no accessible name' });
      }
      this.rove();
    } finally {
      this.fitting = false;
    }
  }

  /** What the toolbar shows now: what is hidden, which spaces and lines are drawn and how long, its container's form. */
  private state() {
    return `${this.container?.className}|${this.units()
      .map((unit) => `${unit.node.hasAttribute('data-off') ? 0 : 1}${unit.node.getAttribute('style') ?? ''}`)
      .join(',')}`;
  }

  /**
   * A length changed: what is shown is decided again, before the frame (TBR-19). What that changes may resize an element
   * the observer watches at a depth it has already reported in this frame — the container — which it would report only
   * in the next frame, with a loop error. So after a change the observation is laid down, and taken up again in the next
   * frame callback, where what is shown is decided once more and everything watched is observed again; its first report
   * then decides once more and finds nothing to change. Without a change, what is watched may still have changed — the
   * boxes that hold the toolbar, when a product has given a box that holds it to another slot of its own, which nothing
   * but this report tells it of (a move of the toolbar itself is heard as its `slot` attribute changes): what it no longer watches is let go of at once, and what it watches anew is given to the observer in
   * the next frame callback (`watch`), never here. A box that holds the toolbar matters by its length along the axis; a
   * report of its other length alone decides nothing, unless the boxes that hold the toolbar are no longer those it
   * watches: a box the toolbar left — given by the product, or a box of the product's that holds it, to another slot of
   * its own — is often reported by its other length alone (it no longer holds the toolbar's height), while the boxes
   * that hold it now are not watched yet, and its container keeps its length where it shows the same items.
   */
  private readonly observed = (entries: ResizeObserverEntry[]) => {
    let moved = false;
    let across = false;
    for (const entry of entries) {
      if (!this.watchedAncestors.has(entry.target)) {
        moved = true;
        continue;
      }
      const length = this.axis === 'block' ? entry.contentRect.height : entry.contentRect.width;
      if (this.watchedAncestors.get(entry.target) !== length) moved = true;
      else across = true;
      this.watchedAncestors.set(entry.target, length);
    }
    if (!moved && !(across && this.holdersMoved())) return;
    const before = this.state();
    this.fit();
    const changed = this.state() !== before;
    if (!this.resize || (!changed && !this.joining)) return;
    if (changed) {
      this.resize.disconnect();
      this.watched.clear();
      this.watchedAncestors.clear();
      this.watchedContainer = null;
      this.joining = null;
      this.resting = true;
      this.refit = true;
    }
    this.observeSoon.ask();
  };

  /**
   * The lengths the toolbar watches: its container (whose length follows the spaces, which follow the tokens), each item
   * shown — a hidden one is drawn as nothing and is not watched —, each space and line between them (TBR-9: the reach it
   * measured follows the gaps, and a change of the tokens can change the gaps and leave the container's length as it
   * was — wider spaces between the items of a group and a narrower line between two groups — so the container alone
   * would leave the reach measured for the old gaps), and every box that holds it, up to the root, whose
   * lengths are the room an inline or a floating toolbar may take (TBR-18). The parent alone is not enough: a parent as
   * long as its content (an inline-block, a flex item, a float, an absolutely placed box) is as long as the items still
   * shown, and stays so when a box further up is given more room — the toolbar would never show its items again. Which
   * box first has a length of its own cannot be read from the styles (a flex or grid item, `fit-content`, a table cell
   * all depend on the layout around them), so each one is watched: a box whose length follows the toolbar's is reported
   * only with it, and its other length is ignored (`observed`). The boxes are those of the flat tree — the slot a
   * toolbar is assigned to, then the boxes of that shadow root — since those are what lay it out.
   *
   * What is no longer watched is let go of at once; what is watched anew is only noted, and given to the observer by
   * `observeJoined` in the next frame callback (`observeSoon`), outside every observer's reports — the toolbar's own,
   * and a product's, in whose microtasks `settle` may run. A frame delivers in a report only the boxes deeper than every
   * box it has reported before: a box that holds the toolbar, given to the observer in a report, would be left
   * undelivered, and the browser would raise "ResizeObserver loop completed with undelivered notifications". Given in a frame callback,
   * each is reported in that frame, after its layout, at its first size — the size it has then, whatever changed it
   * since the report that found it — so no frame is drawn from a length the toolbar was not told of.
   */
  private watch(items: Element[]) {
    const resize = this.resize;
    if (!resize || this.resting) return;
    const container = this.container;
    if (this.watchedContainer && container !== this.watchedContainer) {
      resize.unobserve(this.watchedContainer);
      this.watchedContainer = null;
    }
    for (const element of [...this.watched]) {
      if (items.includes(element)) continue;
      resize.unobserve(element);
      this.watched.delete(element);
    }
    const holders = new Set<Element>();
    for (let box = flatParent(this); box; box = flatParent(box)) holders.add(box);
    for (const box of [...this.watchedAncestors.keys()]) {
      if (holders.has(box)) continue;
      resize.unobserve(box);
      this.watchedAncestors.delete(box);
    }
    const joining: Joining = {
      container: container && container !== this.watchedContainer ? container : null,
      items: items.filter((element) => !this.watched.has(element)),
      holders: [...holders].filter((box) => !this.watchedAncestors.has(box)),
    };
    this.joining = joining.container || joining.items.length || joining.holders.length ? joining : null;
  }

  /**
   * Whether the boxes that hold the toolbar in the flat tree now are not those it watches, or is about to watch: one it
   * watches holds it no longer, or one that holds it now is neither watched nor noted to be (`observed`).
   */
  private holdersMoved() {
    const holders = new Set<Element>();
    for (let box = flatParent(this); box; box = flatParent(box)) {
      if (!this.watchedAncestors.has(box) && !this.joining?.holders.includes(box)) return true;
      holders.add(box);
    }
    return [...this.watchedAncestors.keys()].some((box) => !holders.has(box));
  }

  /** Gives the observer what `watch` found to watch anew. Never called from the observer's report (see `watch`). */
  private observeJoined() {
    const resize = this.resize;
    const joining = this.joining;
    this.joining = null;
    if (!resize || !joining || this.resting) return;
    if (joining.container && joining.container !== this.watchedContainer) {
      if (this.watchedContainer) resize.unobserve(this.watchedContainer);
      resize.observe(joining.container);
      this.watchedContainer = joining.container;
    }
    for (const element of joining.items) {
      if (this.watched.has(element)) continue;
      // The border box: a line's length is its padding (group.gap on each side), which the content box leaves out.
      resize.observe(element, { box: 'border-box' });
      this.watched.add(element);
    }
    for (const box of joining.holders) {
      if (this.watchedAncestors.has(box)) continue;
      resize.observe(box);
      this.watchedAncestors.set(box, null);
    }
  }

  /**
   * TBR-9: each item's hit area reaches toward a neighbour no further than the middle of the gap between their visible
   * bounds (measured: a docked toolbar spreads its items), and as far as its target where it has none. An item that is
   * not in the line — hidden into the overflow menu (TBR-18), or by the product — holds no place in it: neither first
   * nor last, reaching nowhere, until it is shown again.
   */
  private placeItems(shown: Unit[]) {
    const block = this.axis === 'block';
    const rtl = getComputedStyle(this).direction === 'rtl';
    const laid = shown
      .filter((unit) => unit.kind === 'item' || unit.kind === 'other' || unit.kind === 'overflow')
      .map((unit) => ({ element: (unit.item ?? unit.node) as Element, box: (unit.item ?? unit.node).getBoundingClientRect(), overflow: unit.kind === 'overflow' }));
    // In the toolbar's own pixels, as the reach is drawn (`drawnPerOwn`).
    const gaps = laid.slice(1).map(({ box: b }, n) => {
      const a = laid[n].box;
      return Math.max(0, block ? b.top - a.bottom : rtl ? a.left - b.right : b.left - a.right) / this.drawnPerOwn;
    });
    const placed = new Set<Element>();
    const put = (element: Element, place: GroupPlace) => {
      placed.add(element);
      const was = this.places.get(element);
      if (was && JSON.stringify(was) === JSON.stringify(place)) return;
      this.places.set(element, place);
      (element as Item)[GROUP_ITEM]?.set(place);
    };
    laid.forEach(({ element, overflow }, n) => {
      // The overflow button is the toolbar's own Button, no item of the product's: its caps are written on it here.
      if (overflow) return this.capOverflow(element as HTMLElement, n > 0 ? hundredths(gaps[n - 1] / 2) : null, n < laid.length - 1 ? hundredths(gaps[n] / 2) : null);
      if (element.localName !== BUTTON || !this.owns(element)) return;
      put(element, {
        variant: 'row',
        first: n === 0,
        last: n === laid.length - 1,
        axis: this.axis,
        reachStart: n > 0 ? hundredths(gaps[n - 1] / 2) : null,
        reachEnd: n < laid.length - 1 ? hundredths(gaps[n] / 2) : null,
        choice: this.isChoice(element),
      });
    });
    for (const element of [...this.places.keys()]) {
      if (!this.owns(element)) this.places.delete(element);
      // Placed in a line that has since left it out: the place it had there is taken back.
      else if (!placed.has(element)) put(element, this.unplaced(element));
    }
  }

  /** The place of an item that is not in the line: a row's item, neither first nor last, reaching nowhere. */
  private unplaced(child: Element): GroupPlace {
    return { variant: 'row', first: false, last: false, axis: this.axis, reachStart: null, reachEnd: null, choice: this.isChoice(child) };
  }

  /**
   * TBR-9, TBR-19: the overflow button's hit area reaches toward the item before it no further than the middle of the
   * gap between them, as an item's does — the caps `neighbourTarget()` reads, along the toolbar's axis, written on the
   * Button and inherited by its target; a side with no neighbour reaches its whole target.
   */
  private capOverflow(button: HTMLElement, start: number | null, end: number | null) {
    const block = this.axis === 'block';
    const [before, after] = block ? [TARGET_CAPS.top, TARGET_CAPS.bottom] : [TARGET_CAPS.start, TARGET_CAPS.end];
    for (const name of block ? [TARGET_CAPS.start, TARGET_CAPS.end] : [TARGET_CAPS.top, TARGET_CAPS.bottom]) button.style.removeProperty(name);
    for (const [name, value] of [[before, start], [after, end]] as const) {
      if (value == null) button.style.removeProperty(name);
      else if (button.style.getPropertyValue(name) !== `${value}px`) button.style.setProperty(name, `${value}px`);
    }
  }

  /**
   * TBR-21: an item that was the Tab stop, or had focus, and is now hidden hands both to the overflow button. TBR-20:
   * the overflow menu that is open while what it holds changes is closed.
   */
  private hiddenChanged(before: ReadonlySet<Element>) {
    const overflow = this.overflowButton;
    const active = deepActive();
    const focusedHidden = [...this.folded].some((item) => !before.has(item) && active instanceof Node && (item === active || item.contains(active) || item.shadowRoot?.contains(active)));
    const lastHidden = !!this.last && this.hidesInMenu(this.last);
    if ((focusedHidden || lastHidden) && overflow) this.last = overflow;
    if (focusedHidden && overflow) {
      this.rove();
      overflow.focus({ preventScroll: true });
    }
    const menu = this.overflowMenu;
    if (menu?.open) menu.open = false;
  }

  // ── Keyboard (TBR-10, TBR-21, TBR-24, TBR-25) ──

  /** The stops of the arrow keys in order: each item shown, both halves of a Button with menu, the overflow button last. */
  private stops(): Stop[] {
    const stops: Stop[] = [];
    for (const unit of this.units()) {
      if (unit.kind === 'overflow') {
        if (this.folded.size && unit.node.hasAttribute('data-off') === false) stops.push({ element: unit.node, owner: unit.node });
        continue;
      }
      // TBR-29: the tail is a Tab stop of its own, which the arrow keys neither reach nor leave.
      if (unit.kind !== 'item' || unit.role === 'tail' || !unit.item || this.folded.has(unit.item) || (unit.item as HTMLElement).hidden) continue;
      const item = unit.item as Item;
      if (item.localName === BUTTON_WITH_MENU) {
        const halves = item[ROVING_HALVES]?.halves() ?? [];
        halves.forEach((half, i) => stops.push({ element: half, owner: item, half: i as 0 | 1 }));
      } else stops.push({ element: item, owner: item, field: unit.role === 'field' });
    }
    return stops;
  }

  /** TBR-10: a stop a key can reach — not disabled by itself, nor by a disabled fieldset around it (BTN-32). */
  private enabled(stop: Stop) {
    if (stop.half !== undefined) return !isDisabledControl(stop.owner as Item) && !(stop.element as HTMLButtonElement).disabled;
    return !isDisabledControl(stop.element as Item);
  }

  /**
   * TBR-10: one Tab stop — the stop focused last while it is here and enabled, else the first enabled one, where it then
   * stays — at tabindex 0, every other enabled stop at -1, a disabled one untouched (it takes no focus, BTN-2). An item
   * that left the toolbar, or is hidden, gets its tabindex back; a Button with menu that left is given both halves back
   * (SPB-33).
   */
  private rove() {
    const stops = this.stops();
    const overflow = stops.find((stop) => stop.element === this.overflowButton);
    const lastHidden = !!this.last && this.hidesInMenu(this.last);
    const current =
      stops.find((stop) => stop.element === this.last && this.enabled(stop)) ??
      // TBR-21: the stop hidden into the overflow menu is the overflow button's.
      (lastHidden ? overflow : undefined) ??
      stops.find((stop) => this.enabled(stop)) ??
      null;
    // TBR-10: the stop that moved off the item focused last — removed, disabled, hidden, or the overflow button gone
    // because no item is hidden any more — stays where it moved, and the item does not take it back when it returns.
    // Not while the toolbar is not laid out: it shows nothing hidden then (no length is offered, TBR-18), and the stop
    // it had is the one it shows again. Nor while an item hidden waits for the overflow button to be drawn (TBR-21).
    if (this.last && current && current.element !== this.last && !(lastHidden && !overflow) && this.container && laidOut(this.container)) this.last = current.element;
    const halves = new Map<Item, 0 | 1 | null>();
    const seen = new Set<HTMLElement>();
    for (const stop of stops) {
      if (stop.half !== undefined) {
        const owner = stop.owner as Item;
        if (!halves.has(owner)) halves.set(owner, null);
        if (stop === current) halves.set(owner, stop.half);
        continue;
      }
      const element = stop.element;
      if (!this.enabled(stop)) {
        if (this.roved.delete(element)) element.removeAttribute('tabindex');
        continue;
      }
      // TBR-29: a field's host takes no focus of its own (its control inside does): the stop has no tabindex, and -1 on
      // the host of any other takes its control out of the Tab order.
      const value = stop === current ? (stop.field ? null : '0') : '-1';
      if (value === null) element.removeAttribute('tabindex');
      else if (element.getAttribute('tabindex') !== value) element.setAttribute('tabindex', value);
      this.roved.add(element);
      seen.add(element);
    }
    for (const element of [...this.roved]) {
      if (seen.has(element)) continue;
      element.removeAttribute('tabindex');
      this.roved.delete(element);
    }
    for (const [owner, half] of halves) {
      owner[ROVING_HALVES]?.setStop(half);
      this.halved.add(owner);
    }
    for (const owner of [...this.halved]) {
      if (halves.has(owner)) continue;
      owner[ROVING_HALVES]?.setStop(undefined);
      this.halved.delete(owner);
    }
  }

  /** TBR-21: whether `element` is an item hidden into the overflow menu, or inside one (a half of a Button with menu). */
  private hidesInMenu(element: HTMLElement) {
    return [...this.folded].some((item) => item === element || item.contains(element) || !!item.shadowRoot?.contains(element));
  }

  /** The stop an event came from (an item, a half, the overflow button), or null — never from inside a Menu. */
  private stopOf(event: Event): Stop | null {
    const path = event.composedPath();
    return this.stops().find((stop) => path.includes(stop.element)) ?? null;
  }

  /**
   * TBR-10, TBR-24: the stop focus reached becomes the Tab stop. Heard on the container, inside the shadow root, not on
   * the host: a focus event whose target and related target are both inside the shadow root (focus given back from the
   * overflow menu to the overflow button, MNU-1) is retargeted to the host on both sides there, and so never reaches it.
   */
  private readonly onFocusIn = (event: FocusEvent) => {
    const stop = this.stopOf(event);
    if (!stop) return;
    this.last = stop.element;
    this.rove();
    this.reveal(stop.owner);
  };

  /**
   * TBR-10: Right / Left Arrow (mirrored in right-to-left) in a row, Down / Up Arrow in a column, move to the next and
   * previous enabled stop, wrapping; Home and End to the first and last. Moving focus never activates: Enter and Space
   * are the focused item's own. Other keys, keys with a modifier, and keys inside a Menu (TBR-24) are left alone.
   */
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const stop = this.stopOf(event);
    if (!stop) return;
    if (stop.field && this.fieldKeeps(stop.owner, event)) return;
    let key: string | null = null;
    if (event.key === 'Home' || event.key === 'End') key = event.key;
    else if (this.axis === 'block') key = event.key === 'ArrowDown' || event.key === 'ArrowUp' ? event.key : null;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const forward = (event.key === 'ArrowRight') !== (getComputedStyle(this).direction === 'rtl');
      key = forward ? 'ArrowDown' : 'ArrowUp';
    }
    if (!key) return;
    const stops = this.stops();
    const index = this.keys.target(
      key,
      stops.findIndex((s) => s.element === stop.element),
      stops.map((s) => ({ focusable: this.enabled(s), label: '' })),
    );
    if (index === null) return;
    event.preventDefault();
    const next = stops[index];
    this.last = next.element;
    this.rove();
    next.element.focus({ preventScroll: true });
    this.reveal(next.owner);
  };

  /**
   * TBR-29: the keys a Select or a Number input keeps. Up and Down Arrow are never a row's. A Select keeps every key
   * while its list is open (as a Menu does, TBR-24). A Number input keeps Home and End, and keeps Left and Right Arrow
   * while they move its caret: only from the edge of its text they move toward, with nothing selected, do they move focus.
   */
  private fieldKeeps(field: Element, event: KeyboardEvent) {
    if (field.localName === SELECT) return !!(field as HTMLElement & { open?: boolean }).open;
    if (event.key === 'Home' || event.key === 'End') return true;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
    const input = event.composedPath()[0];
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return false;
    const [start, end] = [input.selectionStart, input.selectionEnd];
    if (start === null || end === null) return false;
    if (start !== end) return true;
    // The key moves the caret toward the end of the text where it points that way in the input's own direction.
    const towardEnd = (event.key === 'ArrowRight') !== (getComputedStyle(input).direction === 'rtl');
    return towardEnd ? end < input.value.length : start > 0;
  }

  /**
   * TBR-30: how far the items lie beyond each end of the box that scrolls them, for its fade — lengths only, so that the
   * fade's depth is the token's, read by the cascade. Less than a pixel is none: a scroll position is a fraction of one.
   */
  private readonly edgeTrack = () => {
    const track = this.track;
    if (!track) return;
    const block = this.axis === 'block';
    const lead = Math.abs(block ? track.scrollTop : track.scrollLeft);
    const trail = (block ? track.scrollHeight - track.clientHeight : track.scrollWidth - track.clientWidth) - lead;
    track.style.setProperty('--_lead', `${lead < 1 ? 0 : lead}px`);
    track.style.setProperty('--_trail', `${trail < 1 ? 0 : trail}px`);
  };

  /**
   * TBR-8: an item that takes focus is brought fully into view, inside the container's padding, at once (no motion).
   * TBR-30: in the box that scrolls the items before the run kept at the end, clear of the fade too (its scroll padding).
   */
  private reveal(item: Element) {
    // TBR-30: while a run of items is kept at the end, the box before it is what scrolls, and an item kept is in view.
    const track = this.track;
    const child = item.parentElement === this ? item : item.parentElement;
    if (track && !(child?.assignedSlot && track.contains(child.assignedSlot))) return;
    const container = track ?? this.container;
    if (!container || !this.scrolls) return;
    const box = item.getBoundingClientRect();
    const port = container.getBoundingClientRect();
    const style = getComputedStyle(container);
    if (this.axis === 'block') {
      const start = port.top + container.clientTop + Number.parseFloat(style.paddingTop) + (track ? Number.parseFloat(style.scrollPaddingTop) || 0 : 0);
      const end = port.top + container.clientTop + container.clientHeight - Number.parseFloat(style.paddingBottom) - (track ? Number.parseFloat(style.scrollPaddingBottom) || 0 : 0);
      const delta = box.top < start ? box.top - start : box.bottom > end ? box.bottom - end : 0;
      if (delta) container.scrollBy({ top: delta, behavior: 'instant' });
    } else {
      const start = port.left + container.clientLeft + Number.parseFloat(style.paddingLeft) + (track ? Number.parseFloat(style.scrollPaddingLeft) || 0 : 0);
      const end = port.left + container.clientLeft + container.clientWidth - Number.parseFloat(style.paddingRight) - (track ? Number.parseFloat(style.scrollPaddingRight) || 0 : 0);
      const delta = box.left < start ? box.left - start : box.right > end ? box.right - end : 0;
      if (delta) container.scrollBy({ left: delta, behavior: 'instant' });
    }
  }

  // ── The overflow menu (TBR-20) ──

  private readonly onOverflowClick = () => {
    const menu = this.overflowMenu;
    if (!menu) return;
    if (menu.open) {
      menu.open = false;
      return;
    }
    this.buildOverflowMenu(menu);
    menu.open = true;
    this.watchOverflowRows();
  };

  private readonly onOverflowMenuClose = () => {
    const menu = this.overflowMenu;
    if (menu) menu.open = false;
  };

  /** What the overflow menu's rows fire stays in the toolbar: what a row does is the hidden item's own event (TBR-20). */
  private readonly onOverflowMenuEvent = (event: Event) => {
    event.stopPropagation();
  };

  /**
   * TBR-20: the hidden items in reading order, each run between two lines (a group, the items between two separators) a
   * group of the menu, which the menu sets apart as its separation says.
   */
  private buildOverflowMenu(menu: TanreiMenu) {
    menu.replaceChildren();
    this.overflowPaints = [];
    const runs: Element[][] = [[]];
    for (const unit of this.units()) {
      if (unit.kind === 'sep') {
        if (runs[runs.length - 1].length) runs.push([]);
        continue;
      }
      if (unit.kind === 'item' && unit.item && this.folded.has(unit.item)) {
        const group = unit.item.parentElement?.localName === GROUP ? unit.item.parentElement : null;
        const run = runs[runs.length - 1];
        const runGroup = run.length ? (run[0].parentElement?.localName === GROUP ? run[0].parentElement : null) : group;
        if (run.length && runGroup !== group) runs.push([]);
        runs[runs.length - 1].push(unit.item);
      }
    }
    for (const run of runs.filter((r) => r.length)) {
      const group = document.createElement('tanrei-menu-group');
      for (const item of run) group.append(...this.rowsFor(item as Item));
      menu.append(group);
    }
    for (const paint of this.overflowPaints) paint();
  }

  /**
   * TBR-20: while the overflow menu is open, each row follows the hidden item it stands for — the product disables it,
   * enables it, selects it (a group's value or values), names it or gives it another glyph — in place: the rows stay the
   * same elements, so the menu stays open and focus stays on its row. Read once the items have drawn what changed (a
   * Button reflects `selected` and draws a link in its update), and never past the menu's closing.
   */
  private watchOverflowRows() {
    this.overflowWatch ??= new MutationObserver(() => void this.repaintOverflowRows());
    this.overflowWatch.disconnect();
    this.overflowWatch.observe(this, { attributes: true, characterData: true, childList: true, subtree: true });
  }

  private async repaintOverflowRows() {
    if (this.overflowRepainting) {
      this.overflowRepaintAgain = true;
      return;
    }
    this.overflowRepainting = true;
    try {
      do {
        this.overflowRepaintAgain = false;
        await Promise.all([...this.folded].map((item) => (item as Partial<LitElement>).updateComplete));
      } while (this.overflowRepaintAgain);
    } finally {
      this.overflowRepainting = false;
    }
    if (!this.isConnected || !this.overflowMenu?.open) {
      this.overflowWatch?.disconnect();
      return;
    }
    for (const paint of this.overflowPaints) paint();
  }

  /** The glyph an item shows in its icon slot, by the icon set's name; empty for a drawing of the product's own. */
  private glyphOf(item: Element) {
    const icon = item.querySelector(':scope > [slot="icon"]');
    if (!icon || icon.children.length) return '';
    return (icon.textContent ?? '').trim();
  }

  /** An item's label: its `label`, else its text without its icon. */
  private labelOf(item: Item) {
    if (item.label) return item.label;
    return [...item.childNodes]
      .filter((node) => !(node instanceof Element && node.hasAttribute('slot')))
      .map((node) => node.textContent ?? '')
      .join('')
      .trim();
  }

  /** TBR-20: the rows of the overflow menu that stand for one hidden item; what they draw of it is in `overflowPaints`. */
  private rowsFor(item: Item): Element[] {
    if (item.localName === BUTTON_WITH_MENU) {
      const main = document.createElement('tanrei-menu-item');
      main.addEventListener('click', () => (item[ROVING_HALVES]?.halves()[0] as HTMLElement | undefined)?.click());
      const sub = document.createElement('tanrei-submenu');
      sub.append(...this.copies([...item.querySelectorAll(':scope > [slot="menu"]')]));
      this.overflowPaints.push(() => {
        const disabled = isDisabledControl(item);
        mark(main, 'label', item.label ?? '');
        mark(main, 'leading-icon', this.glyphOf(item) || null);
        mark(main, 'disabled', disabled);
        mark(sub, 'label', item.menuLabel ?? '');
        mark(sub, 'disabled', disabled);
      });
      return [main, sub];
    }
    const own = this.menuOf(item);
    if (own) {
      const sub = document.createElement('tanrei-submenu');
      sub.append(...this.copies([...own.children].filter((child) => child.matches(MENU_ROWS))));
      this.overflowPaints.push(() => {
        mark(sub, 'label', this.labelOf(item));
        mark(sub, 'leading-icon', this.glyphOf(item) || null);
        mark(sub, 'disabled', isDisabledControl(item));
      });
      return [sub];
    }
    const toggle = !!item.toggle;
    const row = document.createElement(toggle ? 'tanrei-menu-checkbox-item' : 'tanrei-menu-item');
    // The hidden item is activated as a person would: its own button, so that it fires its own click (and change).
    row.addEventListener('click', () => (item.shadowRoot?.querySelector('[part~="container"]') as HTMLElement | null)?.click());
    this.overflowPaints.push(() => {
      mark(row, 'label', this.labelOf(item));
      mark(row, 'leading-icon', this.glyphOf(item) || null);
      if (toggle) mark(row, 'checked', !!item.selected);
      mark(row, 'disabled', isDisabledControl(item));
      // A Button that draws destructive is a destructive row (MNU-18). A toggle draws none (BTN-41), and neither does a
      // link (BTN-43): the Button is a link exactly when its shadow root holds an anchor for its container.
      const link = !!item.shadowRoot?.querySelector('a[part~="container"]');
      if (!toggle) mark(row, 'destructive', item.localName === BUTTON && !!item.destructive && !link);
    });
    return [row];
  }

  /** TBR-20: a Menu's rows repeated in the overflow menu; activating a copy activates the row it repeats. */
  private copies(rows: Element[]): Element[] {
    return rows.map((row) => {
      const copy = row.cloneNode(true) as Element;
      const originals = [row, ...row.querySelectorAll(MENU_ROWS)];
      const copied = [copy, ...copy.querySelectorAll(MENU_ROWS)];
      copied.forEach((element, i) => {
        element.removeAttribute('slot');
        element.removeAttribute('id');
        const original = originals[i] as HTMLElement;
        this.overflowPaints.push(mirror(original, element));
        if (element.localName === 'tanrei-submenu' || element.localName === 'tanrei-menu-group') return;
        element.addEventListener('click', (event) => {
          if (event.target === element) original.click();
        });
      });
      return copy;
    });
  }

  // ── Content ──

  /**
   * TBR-12: a toolbar with no item, or with an element that is none of its kinds, still lays it out, and a debug build
   * says so; it says so of text of its own too, which is not drawn. The check only reports, so the whole of it is
   * guarded: a production bundle keeps none of its reads or its messages.
   */
  private checkContent() {
    if (DEBUG) {
      const children = [...this.children];
      const kinds = (child: Element) => !!this.roleOf(child) || child.localName === GROUP || child.localName === SEPARATOR || this.isAnchoredMenu(child);
      const items = [...children, ...this.groups().flatMap((group) => [...group.children])].filter((child) => this.roleOf(child));
      if (!items.length) report(this, 'TBR-12', 'it holds no item; a toolbar holds <tanrei-button> and <tanrei-button-with-menu> elements, alone or in <tanrei-toolbar-group>s');
      // TBR-29: why a field is none of its kinds here.
      const why = (child: Element) =>
        this.axis === 'block' && [...FIELDS, ...TAILS].includes(child.localName)
          ? 'a vertical toolbar takes no field, because Up and Down Arrow are the keys it moves focus with'
          : TAILS.includes(child.localName)
            ? 'a Text input or a Slider is its last item only, and one at most, because it keeps every arrow key'
            : 'a control that uses the arrow keys would take the keys the toolbar moves focus with';
      for (const child of children.filter((c) => !kinds(c))) {
        report(this, 'TBR-12', `it holds <${child.localName}>, which is none of its item kinds here; it is laid out, but ${why(child)}`);
      }
      for (const group of this.groups()) {
        for (const child of [...group.children].filter((c) => !this.roleOf(c) && !this.isAnchoredMenu(c))) {
          report(this, 'TBR-12', `a group holds <${child.localName}>, which is none of its item kinds here; it is laid out, but ${why(child)}`);
        }
      }
      // Text written directly in the toolbar or a group is assigned to no slot (each slot takes one element), so it is
      // not drawn; the white space between the items is not text of its own. Each text is reported once, by what it says.
      const words = (parent: Element) => [...parent.childNodes].flatMap((node) => (node.nodeType === Node.TEXT_NODE && node.textContent?.trim() ? [node.textContent.trim()] : []));
      for (const text of words(this)) report(this, 'TBR-12', `it holds the text "${text}", which is none of its item kinds; it is not drawn: a word belongs in an item's label`);
      for (const group of this.groups()) {
        for (const text of words(group)) report(this, 'TBR-12', `a group holds the text "${text}", which is none of its item kinds; it is not drawn: a word belongs in an item's label`);
      }
    }
  }

  protected override render() {
    const vertical = this.axis === 'block';
    // TBR-23: a separator stands across the axis.
    const line = html`<span part="separator" class="sep" role="separator" aria-orientation=${vertical ? 'horizontal' : 'vertical'}></span>`;
    const parts = this.laid.map((child, i) => {
      if (child.localName === SEPARATOR) return line;
      const previous = this.laid[i - 1];
      // Between two neighbours: a line where a group or a separator meets them (the separator draws its own), else a space.
      const before = !previous || previous.localName === SEPARATOR ? nothing : previous.localName === GROUP || child.localName === GROUP ? line : html`<span class="space" aria-hidden="true"></span>`;
      return html`${before}<slot class="unit"></slot>`;
    });
    // TBR-29: the overflow button stands before the tail, which is a Tab stop of its own after the toolbar's.
    const tail = this.tail ? parts.pop() : nothing;
    // TBR-30: while the items scroll, the run kept at the end stands after the box that scrolls the items before it.
    const from = this.pinnedFrom();
    const line$ = from === null ? parts : html`<div class="track" @wheel=${containedWheel} @scroll=${this.edgeTrack}>${DIRECTION_PROBE}${parts.slice(0, from)}</div>${parts.slice(from)}`;
    const name = this.words.get('toolbarOverflowLabel', this.overflowLabel);
    // TBR-18: the overflow button, and the menu it opens (TBR-20), from the first time an item had to be hidden.
    const overflow = this.overflowWanted
      ? html`<span class="space before-overflow" aria-hidden="true" data-off></span
          ><tanrei-button part="overflow-button" class="overflow" id="overflow" variant="text" label=${name} data-off @click=${this.onOverflowClick}
            ><span slot="icon">${vertical ? 'more_vert' : 'more_horiz'}</span></tanrei-button
          >`
      : nothing;
    const menu = this.overflowWanted
      ? html`<tanrei-menu
          part="overflow-menu"
          class="overflow-menu"
          anchor="overflow"
          placement="bottom-end"
          @close=${this.onOverflowMenuClose}
          @click=${this.onOverflowMenuEvent}
          @change=${this.onOverflowMenuEvent}
          @toggle=${this.onOverflowMenuEvent}
        ></tanrei-menu>`
      : nothing;
    return html`<div part="container" class="container" data-tanrei-shape @wheel=${containedWheel} @focusin=${this.onFocusIn}>${line$}${overflow}${tail}</div>
      <span class="menus"><slot class="menus-slot"></slot>${menu}</span>`;
  }

}

// TBR-26: the host carries the role, and holds the product's name while its label names it.
holdsProductName(TanreiToolbar);
if (!customElements.get('tanrei-toolbar')) customElements.define('tanrei-toolbar', TanreiToolbar);

declare global {
  interface HTMLElementTagNameMap {
    'tanrei-toolbar': TanreiToolbar;
  }
}
