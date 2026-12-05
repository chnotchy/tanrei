import { type CSSResult, unsafeCSS } from 'lit';
import { cssZoom, layoutScale } from './layout-scale.js';
import { GROUP_ITEM, type GroupItem } from './group-item.js';
import { report } from './report.js';
import { TARGET_CAPS } from './target.js';
import { DEBUG } from './debug.js';
import { readInPhase } from './read-phase.js';

// The actions at the foot of a host that places them as a full-width Button group places its items (BGR-12…19): a
// dialog's (DLG-10, DLG-20) and a side sheet's (SSH-11, SSH-17). The host assigns its children to its slots by hand
// (`slotAssignment: 'manual'`), the actions to three slots — `actions-first`, `actions-between`, `actions-last` — in the
// order the orientation places the runs, so that focus and the accessibility tree follow the placed order (BGR-15)
// without CSS `order`. It measures them at their own widths to decide a row or a column, and gives every action the
// Button variant its token names, which a Button draws while it has no `variant` attribute of its own (BTN-10).

/** Where a flagged action goes (BGR-13, BGR-14): the dismissive run, the unflagged one, the confirming one. */
export type ActionRun = 'dismissive' | 'neutral' | 'confirming';
/** The three runs in the order of a row (start to end) and of a column (top to bottom). */
export const ACTION_ROW: readonly ActionRun[] = ['dismissive', 'neutral', 'confirming'];
export const ACTION_COLUMN: readonly ActionRun[] = ['confirming', 'neutral', 'dismissive'];
/** The core Button variants, in the order of a `dev.tanrei.enum` choice of them: the first is the fallback. */
export const BUTTON_VARIANTS = ['filled', 'tonal', 'elevated', 'outlined', 'text'] as const;
/** The core Button sizes, in the order of a `dev.tanrei.enum` choice of them: the first is the fallback. */
export const BUTTON_SIZES = ['small', 'medium', 'large'] as const;
export type ButtonSize = (typeof BUTTON_SIZES)[number];

/**
 * Gives a Button the host draws itself the size its host's token names: its `size` attribute, as a product would write
 * it, so it is read before the element is upgraded as well as after. Written only when it changes.
 */
export function giveSize(element: Element | null | undefined, size: ButtonSize) {
  if (element && element.getAttribute('size') !== size) element.setAttribute('size', size);
}

/**
 * CSS that sets `--_close-height` on `scope` to the height of the Button its `button` selector (inside it) is drawn at:
 * the size it was given, else small. What lays out around a host's own Button (a headline centred on it) reads it.
 */
export function closeHeights(scope: string, button = 'tanrei-button.close'): string {
  const height = (size: string) => `var(--tanrei-comp-button-container-height-${size})`;
  return [`${scope} { --_close-height: ${height('small')}; }`, ...BUTTON_SIZES.filter((size) => size !== 'small').map((size) => `${scope}:has(${button}[size='${size}']) { --_close-height: ${height(size)}; }`)].join('\n');
}

const sameNodes = (a: readonly Node[], b: readonly Node[]) => a.length === b.length && a.every((node, i) => node === b[i]);

/** Assigns `nodes` to a manually assigned `slot`, unless it already holds exactly them. */
export function assignSlot(slot: HTMLSlotElement | null, nodes: readonly Node[]) {
  if (slot && !sameNodes(slot.assignedNodes(), nodes)) slot.assign(...(nodes as (Element | Text)[]));
}

/**
 * A choice of kind that a comp token names, read from the cascade on `host` now — never cached, so a system
 * switch is seen; an unknown name is the first value.
 */
export function compChoice<T extends string>(host: Element, property: string, values: readonly T[]): T {
  return chosenIn(getComputedStyle(host), property, values);
}

/** Several choices of kind, each a comp token's property and its values: what `compChoice` names. */
export type CompChoices = Record<string, readonly [property: string, values: readonly string[]]>;

/**
 * Several choices of kind that comp tokens name, read from the cascade on `host` now with one computed style — never
 * cached; each unknown name is its first value. `compChoices(this, { arrangement: [property, ARRANGEMENTS], … })`.
 */
export function compChoices<C extends CompChoices>(host: Element, choices: C): { [K in keyof C]: C[K][1][number] } {
  const style = getComputedStyle(host);
  const chosen: Record<string, string> = {};
  for (const [key, [property, values]] of Object.entries(choices)) chosen[key] = chosenIn(style, property, values);
  return chosen as { [K in keyof C]: C[K][1][number] };
}

function chosenIn<T extends string>(style: CSSStyleDeclaration, property: string, values: readonly T[]): T {
  const named = style.getPropertyValue(property).trim() as T;
  return values.includes(named) ? named : values[0];
}

/** Gives `element` the variant its host chose for it (null: none), through the Button's group-item channel (BTN-10). */
export function giveVariant(element: Element | null | undefined, variant: string | null) {
  (element as (Element & Partial<GroupItem>) | null | undefined)?.[GROUP_ITEM]?.give(variant);
}

/** How the actions share the row: `fill` (equal shares of the inner width) or packed at their own widths. */
export type ActionArrangement = 'fill' | 'packed';

/** One layout of the actions: whether they stack, and the row's width at the widths it would draw them. */
export interface ActionMeasure {
  stacked: boolean;
  /** Packed: the sum of their own widths; fill: equal shares, each as wide as the widest action. Gaps included. */
  row: number;
  /** The row at their own widths, whatever the arrangement: the sum of them, gaps included (POP-7). */
  natural: number;
  /** The widest action at its own width: a packed column's width (POP-15). */
  widest: number;
}

/**
 * A host's actions: which runs they fall into, whether they are a column, and the variant it gave them. The host calls
 * `read()` when its children change, `measure()` when it lays out, `assign()` after either, and `give()` when it reads
 * its variant token.
 */
export class ActionPlacement {
  actions: Element[] = [];
  runs: Record<ActionRun, Element[]> = { dismissive: [], neutral: [], confirming: [] };
  /** The actions are a column. */
  stacked = false;
  /** The actions it gave its variant to. */
  private given = new Set<Element>();

  constructor(
    private readonly host: Element,
    /** Called with each action as it is read: what changes the row's fit (a label drawn or changed) is observed. */
    private readonly observe?: (action: Element) => void,
  ) {}

  /** BGR-13, BGR-14, BGR-18: the actions by run, in the order given within each run; both flags are unflagged, reported. */
  read(actions: Element[]) {
    this.actions = actions;
    const runs: Record<ActionRun, Element[]> = { dismissive: [], neutral: [], confirming: [] };
    for (const action of actions) {
      const confirming = action.hasAttribute('confirming');
      const dismissive = action.hasAttribute('dismissive');
      if (DEBUG && confirming && dismissive) {
        report(this.host, 'BGR-18', `the action "${action.textContent?.trim() ?? ''}" is both confirming and dismissive; it is placed among the actions with neither`);
      }
      runs[confirming === dismissive ? 'neutral' : confirming ? 'confirming' : 'dismissive'].push(action);
      this.observe?.(action);
    }
    this.runs = runs;
  }

  /** Every action is told the host's variant, which it draws while its own is not set; a former action, none. */
  give(variant: string | null) {
    const now = new Set(this.actions);
    for (const element of this.given) if (!now.has(element)) giveVariant(element, null);
    for (const action of this.actions) giveVariant(action, variant);
    this.given = now;
  }

  /** The three slots, first to last, get the runs in the order of the orientation (BGR-15). */
  assign(slots: ArrayLike<HTMLSlotElement>) {
    const order = this.stacked ? ACTION_COLUMN : ACTION_ROW;
    for (let i = 0; i < slots.length && i < order.length; i++) assignSlot(slots[i], this.runs[order[i]]);
  }

  /**
   * BGR-16, BGR-17: measured as a row at their own widths, one line each (the `measuring` class on `box`, whose CSS
   * gives the actions their own widths), then drawn as they fit: `fill` stays a row while every label fits its equal
   * share of the box's inner width, `packed` while the row at their own widths fits it. Sets `stacked` on the box.
   * Returns whether the orientation changed (the host then assigns the slots again) and the measure.
   */
  measure(box: HTMLElement, arrangement: ActionArrangement): ActionMeasure & { changed: boolean } {
    this.startMeasure(box);
    return this.endMeasure(box, this.readMeasure(box, arrangement));
  }

  /**
   * `measure()` in three steps, for a host that reads with others (src/primitives/read-phase.ts): the box set to
   * measure (a write), what it measures (a read, with every other host's), and the orientation drawn from it (a write).
   */
  startMeasure(box: HTMLElement) {
    box.classList.remove('stacked');
    box.classList.add('measuring');
  }

  /** What `measure()` reads, once the box is set to measure (`startMeasure()`); it writes nothing. */
  readMeasure(box: HTMLElement, arrangement: ActionArrangement): ActionMeasure & { fits: boolean } {
    const drawn = this.actions.filter((action) => action.getClientRects().length > 0);
    const style = getComputedStyle(box);
    // In the box's own pixels, as its gap and its inner width are: a drawn width is larger by an ancestor's zoom and by
    // the scale of a motion under way (a dialog's or a popover's entrance grows it from 0.96, and a root token written
    // while it is open has WebKit play it again), which a laid-out width is not (`layoutScale()`). Measured through the
    // scale, the actions would be found narrower than they rest, and the row would be decided, and the container sized,
    // anew in every frame of the motion. Drawn flat (an axis scaled to nothing), only the zoom is known.
    const scale = layoutScale(box, box.getBoundingClientRect(), style).x;
    const drawnPerOwn = scale > 0 ? scale : cssZoom(box);
    const widths = drawn.map((action) => action.getBoundingClientRect().width / drawnPerOwn);
    const gap = Number.parseFloat(style.columnGap) || 0;
    const gaps = gap * Math.max(0, widths.length - 1);
    const packed = arrangement === 'packed';
    const natural = widths.reduce((sum, width) => sum + width, 0) + gaps;
    const widest = Math.max(0, ...widths);
    const row = packed ? natural : widest * widths.length + gaps;
    const inner = box.clientWidth - (Number.parseFloat(style.paddingInlineStart) || 0) - (Number.parseFloat(style.paddingInlineEnd) || 0);
    const share = widths.length ? (inner - gaps) / widths.length : inner;
    const fits = packed ? row <= inner + 0.5 : widths.every((width) => width <= share + 0.5);
    return { stacked: widths.length > 0 && !fits, row, natural, widest, fits };
  }

  /** The orientation `readMeasure()` found, drawn on the box; returns the measure and whether it changed. */
  endMeasure(box: HTMLElement, { stacked, row, natural, widest }: ActionMeasure): ActionMeasure & { changed: boolean } {
    box.classList.remove('measuring');
    box.classList.toggle('stacked', stacked);
    const changed = stacked !== this.stacked;
    this.stacked = stacked;
    return { stacked, row, natural, widest, changed };
  }
}

/** The box of an action's label inside a Button: its `label` part, a name of the Button's styling API. */
const LABEL_PART = '[part~="label"]';

/**
 * The resize watch a host lays its actions out from, as `ActionWatch` uses it (`ResizeWatch` is one): `watch` makes an
 * element the host's and observes it, `unwatch` stops and forgets it, `watches` says whether it is the host's now;
 * `hold` stops observing an element that stays the host's, and `resume` observes it again.
 */
export interface HeldWatch {
  watch(element: Element): void;
  unwatch(element: Element): void;
  watches(element: Element): boolean;
  hold(element: Element): void;
  resume(element: Element): void;
}

/**
 * What a host that lays its actions out in a resize observer's report watches of them beside its own parts (a popover's,
 * a dialog's, a side sheet's, a date-time picker's), so that whether they are a row or a column is drawn in the frame
 * that changes them.
 *
 * Each action's label box (a Button's `label` part, `watchLabels`): its own width follows its text and the face it is
 * drawn in whatever the arrangement — an action that shares the row equally keeps its share while its label outgrows
 * it, so nothing the host draws changes size for it. A face that arrives is drawn in the next layout (Firefox draws it
 * a frame before its `loadingdone` and `document.fonts.ready`), and the report of the labels is what hears it there.
 *
 * And the host lays the actions out in that report, so that the frame of the change draws them (`hold`). A box that
 * changes size in a report is reported again in that frame only if it lies deeper than every box reported before it;
 * else the browser raises "ResizeObserver loop completed with undelivered notifications". In a report in which a label
 * or an action is the shallowest box reported, turning the actions to a column changes the size of boxes above it. So
 * the host first lets go of what that layout changes the size of, so that the frame leaves no report of theirs
 * undelivered, and watches them again in the next frame's read phase (src/primitives/read-phase.ts), whose observer
 * watches the root, and so reports each of them in that frame once, as it is — a layout that finds nothing to change
 * (src/primitives/follow.ts lets go of what it sizes in the same way).
 */
export class ActionWatch {
  /** Each action's label box, by action. */
  private readonly labels = new Map<Element, Element>();
  /** What `hold` let go of, watched again in the next frame. */
  private readonly held = new Set<Element>();

  constructor(private readonly sizes: HeldWatch) {}

  /** The label boxes watched now. */
  get labelBoxes(): IterableIterator<Element> {
    return this.labels.values();
  }

  /**
   * Watches each action's label box, and only the current one: a label part another render drew in its place (a Button
   * turned into a link) is watched instead, and an action no longer the host's is let go of. An action that is not a
   * Button, or one not drawn yet, has none; it is looked for again at the next call — the host's next layout.
   */
  watchLabels(actions: readonly Element[]) {
    const now = new Set(actions);
    for (const [action, label] of this.labels) {
      if (now.has(action) && label.isConnected && action.shadowRoot?.querySelector(LABEL_PART) === label) continue;
      this.labels.delete(action);
      this.held.delete(label);
      this.sizes.unwatch(label);
    }
    for (const action of now) {
      if (this.labels.has(action)) continue;
      const label = action.shadowRoot?.querySelector(LABEL_PART);
      if (!label) continue;
      this.labels.set(action, label);
      this.sizes.watch(label);
    }
  }

  /**
   * Lets go of `elements` — what the layout about to be written changes the size of, of what the host watches — and
   * watches them again in the next frame's read phase. Called before the layout's writes are laid out: in the write of
   * a read the host asked for with `readTogether` in the report, before the report's microtasks end.
   */
  hold(elements: Iterable<Element>) {
    for (const element of elements) {
      if (!this.sizes.watches(element) || this.held.has(element)) continue;
      this.held.add(element);
      this.sizes.hold(element);
    }
    readInPhase(this, () => {
      for (const element of this.held) if (this.sizes.watches(element)) this.sizes.resume(element);
      this.held.clear();
    });
  }

  /** The host stopped watching all it watched: nothing is held, and every label is looked for again. */
  clear() {
    this.labels.clear();
    this.held.clear();
  }
}

/**
 * The actions' box `box` (a flex container of the three slots) as a full-width Button group (BGR-17): a row the actions
 * share equally — each Button's container stretched across its share, its label centred — or, `stacked`, a column of
 * actions as wide as the box; `measuring`, a row at their own widths. `gap` is the host's gap token. A packed
 * arrangement is the host's own rules on top (each action `flex: none`). Each action's hit area reaches toward the
 * next no further than the middle of the gap (BTN-5, `TARGET_CAPS`): along the row, or down the column when stacked.
 * The actions stand in three slots, so their order among the host's children is not the row's: every one takes the half
 * gap on all four sides, which at the box's ends, and across the row, is less than the room there.
 */
export function actionBoxStyles(box: string, gap: string): CSSResult {
  return unsafeCSS(`
  ${box} {
    display: flex;
    flex: none;
    gap: var(${gap});
  }
  ${box} ::slotted(*) {
    display: grid;
    flex: 1 1 0;
    min-inline-size: 0;
  }
  ${box}.stacked {
    flex-direction: column;
  }
  ${box}.stacked ::slotted(*),
  ${box}.measuring ::slotted(*) {
    flex: none;
  }
  ${box} ::slotted(*) {
    ${Object.values(TARGET_CAPS)
      .map((cap) => `${cap}: calc(var(${gap}) / 2);`)
      .join('\n    ')}
  }`);
}

/**
 * A choice of kind that a comp token names (its value is the choice's name), drawn by CSS: a style query
 * where the browser has them, and the name the script read into `data-<attribute>` on `element` where it does not.
 * `rules` gets `element`'s selector; the query is answered by the element's own style, so only its descendants are
 * styled by it.
 */
export function whenChosen(property: string, element: string, attribute: string, value: string, rules: (element: string) => string): CSSResult {
  return unsafeCSS(`@container style(${property}: ${value}) {
${rules(element)}
}
${rules(`${element}[data-${attribute}='${value}']`)}`);
}
