import { LitElement, type PropertyDeclarations, type PropertyValues, html, nothing } from 'lit';
import { delegatedAria, delegatesAria, namedByProduct } from '../../primitives/delegated-aria.js';
import { classMap } from 'lit/directives/class-map.js';
import { hiddenHost } from '../../primitives/hidden.js';
import {
  ANCHORED_PLACEMENTS,
  ActionPlacement,
  type AnchoredPlacement,
  AnchoredSurfaceController,
  AvailabilityController,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  type ButtonSize,
  CompactWindow,
  DIRECTION_PROBE,
  cancelPhaseRead,
  DismissController,
  type DismissReason,
  type DividerVisibilityProp,
  GROUP_ITEM,
  GROUP_PLACE,
  type GroupItem,
  type GroupPlace,
  HOST_VARIANT,
  type PlacingGroup,
  type VariantHost,
  assignSlot,
  choiceAttribute,
  closeModal,
  closeRequestReason,
  compChoice,
  compChoices,
  containedWheel,
  crossOffsetAttribute,
  deepActive,
  documentPainted,
  FacesWatch,
  focusOverlay,
  focusWithin,
  giveSize,
  giveVariant,
  holdPageScroll,
  hostAria,
  isDividerVisibility,
  keepOverlayFocusAfterPress,
  keyboardCover,
  logicalAncestors,
  modalLayer,
  modalSheetKeys,
  numericAttribute,
  onBackdrop,
  openInOrder,
  openModal,
  overlayDepth,
  readInPhase,
  readTogether,
  registerOverlay,
  report,
  returnOverlayFocus,
  shadeFilter,
  syncDividerVisibility,
  syncFocusStyle,
  SystemWatchController,
  tabThroughOverlay,
  usableLength,
  watchEscape,
  watchInput,
  WordsController,
} from '../../primitives/index.js';
import '../button/button.js';
import { statesFromNextFrame } from '../../primitives/motion.js';
import { ARRANGEMENTS, ARROW_PROPERTY, CHOICE, PREFIX, styles } from './popover.styles.js';
import { TanreiElement } from '../../primitives/element.js';
import { DEBUG } from '../../primitives/debug.js';
import { DocumentPointerMoves } from '../../primitives/document-pointer-moves.js';

/**
 * Where the popover prefers to stand (POP-2): a side of the anchor (`top`, `bottom`, `start`, `end`), alone to centre it
 * there or with the edge it lines up with (`bottom-start`, `end-top`), or `auto` for the first side with room (POP-3).
 * The tooltip's thirteen values, read the same way.
 */
export type TanreiPopoverPlacement = AnchoredPlacement;
/** What decides the container's width: its content, or its anchor (POP-7). */
export type TanreiPopoverWidth = 'content' | 'anchor';
/** When the dividers are drawn while the content scrolls (POP-38): `auto` takes `comp.popover.divider.visibility`. */
export type TanreiPopoverDividerVisibility = DividerVisibilityProp;
/** Where focus is when the popover has opened: in it, or left where it is (POP-19). */
export type TanreiPopoverInitialFocus = 'popover' | 'anchor';
/** How it is presented in a compact window: with the bottom sheet's appearance, or as a popover still (POP-39, POP-43). */
export type TanreiPopoverCompactPresentation = 'sheet' | 'own';
/** Why the popover asks to be closed (POP-21). The web has no back of its own, so it never sends `back`. */
export type TanreiPopoverCloseReason = 'escape' | 'back' | 'outside' | 'focus-out' | 'close' | 'anchor-hidden';
/** What opens the popover (`trigger`): its opener pressed, a fine pointer resting on its anchor, keyboard focus resting on it. */
export type TanreiPopoverTrigger = 'press' | 'hover' | 'focus';
/** `toggle`'s detail: the value of `open` asked for, and the trigger that asks — or `leave` (POP-18, POP-45, POP-46, POP-48). */
export interface TanreiPopoverToggleDetail {
  open: boolean;
  reason: TanreiPopoverTrigger | 'leave';
}
/** `close`'s detail: why the popover asks to be closed. */
export interface TanreiPopoverCloseDetail {
  reason: TanreiPopoverCloseReason;
}

const PLACEMENTS: readonly TanreiPopoverPlacement[] = ANCHORED_PLACEMENTS;
const DEFAULT_PLACEMENT: TanreiPopoverPlacement = 'bottom-start';
const WIDTHS: readonly TanreiPopoverWidth[] = ['content', 'anchor'];
const INITIAL_FOCUS: readonly TanreiPopoverInitialFocus[] = ['popover', 'anchor'];
const COMPACT_PRESENTATIONS: readonly TanreiPopoverCompactPresentation[] = ['sheet', 'own'];
const TRIGGERS: readonly TanreiPopoverTrigger[] = ['press', 'hover', 'focus'];
/** `trigger`'s attribute: the values separated by spaces; absent is the default, press alone. */
const triggerAttribute = {
  fromAttribute: (value: string | null): string[] => (value === null ? ['press'] : value.split(/\s+/).filter(Boolean)),
  toAttribute: (value: unknown): string | null => (Array.isArray(value) ? value.join(' ') : null),
};
/** POP-45: the pointers that hover — a mouse, a trackpad, a pen. Touch, and what a platform synthesises from it, never do. */
const hovers = (event: PointerEvent) => event.pointerType === 'mouse' || event.pointerType === 'pen';
/** POP-24: a popover in a popover is the most a product should need; a third level is reported. */
const DEEP = 3;
/** POP-7, POP-15: the box of an action's label inside a Button: its `label` part, a name of the Button's styling API. */
const LABEL_PART = '[part~="label"]';
/**
 * POP-30: what an action is told through the Button's internal channel (src/primitives/group-item.ts) — the one thing a
 * button group's standard item has that a Button alone has not: its label may wrap when its share of the row, or the
 * column, gives it less than one line needs. First and last, so its hit area reaches as far as it would alone.
 */
const ACTION_PLACE: GroupPlace = { variant: 'standard', first: true, last: true };

let ids = 0;

/**
 * Shows content a person can read and operate on a small surface that opens beside the control they pressed and stays
 * with it, without dimming or blocking the rest of the page.
 *
 * Contract: specs/popover.spec.json. The product owns the control: `anchor` is the id of the element the popover stands
 * beside, in the popover's own tree (`anchorElement` for an element an id cannot reach), and that element is also the
 * opener — the one that carries `aria-haspopup="dialog"`, `aria-expanded` and `aria-controls` and takes focus back —
 * unless `opener` / `openerElement` names another (a field that anchors the surface, with a button inside it that
 * opens it). The popover asks to be opened or closed by its triggers with `toggle`, and to be closed with `close`; the
 * product sets `open` from them. `trigger` says what asks to open it, one or more of: `press` (the default) — the
 * opener's click, which asks to close it again while it is open; `hover` — a mouse or a pen resting on the anchor for `show-delay` ms, never touch;
 * `focus` — keyboard focus resting on the anchor for `show-delay` ms. A popover opened by hover or focus takes no focus,
 * stays beside its anchor in every window, stays while the pointer is on the anchor, the gap or the popover or focus is
 * in it (or keyboard focus on the anchor, with `focus`), and asks to close (`toggle`, reason `leave`) once neither has
 * held for `hide-delay` ms; Escape closes it wherever focus is, and a press on the opener (with `press`) keeps it open
 * as if the press had opened it. The waits default to `comp.popover.motion.show-delay` and `.hide-delay`.
 *
 * The drawn popover is a `popover="manual"` element in the shadow root, in the top layer (above an open modal
 * `<dialog>` the element stands in), holding a `role="dialog"` container that is not modal: no scrim, no focus trap,
 * nothing behind it inert. It is placed against the anchor by script — the side and the alignment `placement` names,
 * `offset` away and moved along the side by `crossOffset`; flipped to the opposite side, limited to the room where
 * neither side has enough (its content then scrolls between the header and the actions), shifted along the side and,
 * in a window smaller than its least size, moved back over the anchor — and follows the anchor while open. When
 * nothing of the anchor can be seen it fires `close` with the reason `anchor-hidden`.
 *
 * Focus: opening moves focus to the slotted element marked `autofocus`, else to the container (`initialFocus="anchor"`
 * leaves it where it is). The popover stands in the focus order directly after its opener wherever it is in the
 * document: Tab on the opener enters it, Shift+Tab from its first element returns to the opener, Tab from its last
 * element moves on to what follows the opener. Escape, a press outside, focus leaving, the close button and the
 * anchor going out of sight each fire `close` once, with the reason; an action never does. An overlay opened from an
 * element inside it (a menu, a tooltip, another popover, a dialog) is its own: a press or focus in it is not outside,
 * Escape closes it first, and it closes with the popover. Closing returns focus to the opener if it was inside.
 *
 * The actions are `<tanrei-button slot="actions">` children, each marked `confirming` or `dismissive` where it is one,
 * placed as a Button group places them; a Button without a `variant` attribute takes the popover's
 * (`comp.popover.actions.variant`). `arrow` draws a triangle that points at the anchor, one shape with the container
 * (unset, the system's `comp.popover.arrow.visible` decides).
 *
 * Content taller than the room scrolls between the header and the actions, with a divider below the header and one above
 * the actions (POP-8): for as long as it scrolls while `divider-visibility` is `always` (the default system's), only
 * while content lies beyond each line while it is `scroll`; `auto` takes `comp.popover.divider.visibility` (POP-38).
 *
 * In a window narrower than `comp.popover.compact.window-width` (600 in the default system) it takes the bottom
 * sheet's appearance instead (POP-39 to POP-42): a native `<dialog>` opened with `showModal()`, docked to the window's
 * bottom edge in the bottom sheet's color, elevation and top corners, sliding up over the bottom sheet's scrim — a modal
 * dialog, with everything behind it inert and focus kept in; Escape, a press on the scrim and the close button fire
 * `close`. `compact-presentation="own"` keeps it beside its anchor in every window, as `initial-focus="anchor"` always
 * does. Crossing the width while open changes the presentation at once, focus kept.
 *
 * Every visual value comes from `--tanrei-comp-popover-*` tokens, and as a sheet from `--tanrei-comp-bottom-sheet-*`.
 *
 * @tag tanrei-popover
 * @slot - The content: it gets `content.color` as its color, and plain text the body role; it scrolls between the header and the actions.
 * @slot actions - Tanrei Buttons, each marked `confirming` or `dismissive` where it is one. The popover places them and gives those without a `variant` its own; it never restyles them.
 * @csspart container - The raised surface: its color, corners and elevation. It is the dialog (a native `<dialog>` while it is a sheet).
 * @csspart arrow - The triangle that points at the anchor, while one is drawn.
 * @csspart header - The row that holds the headline and the close button.
 * @csspart headline - The headline (a heading).
 * @csspart close-button - The close button, an icon-only `<tanrei-button>`.
 * @csspart content - The scrolling box that holds the content.
 * @csspart divider - A hairline below the header and above the actions, while the content scrolls, as `divider-visibility` says (hidden from assistive technology).
 * @csspart actions - The row (or column) of actions.
 * @fires {CustomEvent<TanreiPopoverCloseDetail>} close - The popover asks to be closed: `detail.reason` is `escape`, `outside` (as a sheet, a press on its scrim), `focus-out`, `close` (its close button) or `anchor-hidden`. Set `open` to false.
 * @fires {CustomEvent<TanreiPopoverToggleDetail>} toggle - The popover asks to be opened or closed by its triggers: `detail.open` is the value asked for, and `detail.reason` is `press` (its opener, open or closed), `hover`, `focus` or `leave` (opened by hover or focus, the pointer and focus left). Set `open` to `detail.open`.
 */
export class TanreiPopover extends TanreiElement implements VariantHost, PlacingGroup {
  private readonly availability = new AvailabilityController(this, 'popover');
  /** The product's words, read where the instance gives none (src/primitives/words.ts). */
  private readonly words = new WordsController(this);
  static override styles = [styles, hiddenHost];

  // The children are assigned by hand: the content to the default slot, the actions to three slots in the order the
  // orientation places them (BGR-15), so that focus and the accessibility tree follow the placed order without CSS `order`.
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' };

  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true },
    trigger: { converter: triggerAttribute },
    showDelay: { attribute: 'show-delay', converter: numericAttribute },
    hideDelay: { attribute: 'hide-delay', converter: numericAttribute },
    placement: { type: String, reflect: true },
    offset: { converter: numericAttribute },
    crossOffset: { attribute: 'cross-offset', converter: crossOffsetAttribute },
    arrow: { reflect: true, converter: choiceAttribute },
    width: { type: String, reflect: true },
    compactPresentation: { type: String, attribute: 'compact-presentation', reflect: true },
    // The spec's `inset`, which defaults to true, is its inverse here, `noInset`: an HTML boolean attribute cannot default
    // to true, and the property has the attribute's name (the spec's web notes).
    noInset: { type: Boolean, attribute: 'no-inset', reflect: true },
    initialFocus: { type: String, attribute: 'initial-focus' },
    headline: { type: String },
    label: { type: String },
    closable: { type: Boolean, reflect: true },
    closeLabel: { type: String, attribute: 'close-label' },
    dividerVisibility: { type: String, attribute: 'divider-visibility', reflect: true },
    anchor: { type: String },
    anchorElement: { attribute: false },
    opener: { type: String },
    openerElement: { attribute: false },
    inline: { type: Boolean, reflect: true },
    hasActions: { state: true },
    hasContent: { state: true },
    sheet: { state: true },
  };

  /** Whether the popover is shown. Controlled: set it to what `toggle` asks for, and to false in answer to `close`. Reflected. */
  open = false;

  /**
   * What asks to open it: one or more of `press` (its opener pressed), `hover` (a mouse or a pen resting on its anchor)
   * and `focus` (keyboard focus resting on its anchor). The attribute is the values separated by spaces
   * (`trigger="hover focus"`). A value it does not define is ignored, and a list with none is `press` (POP-37).
   */
  trigger: TanreiPopoverTrigger[] = ['press'];

  /** How long, in ms, the pointer or keyboard focus rests on the anchor before it asks to open on hover or focus. Null takes `motion.show-delay`. The attribute is `show-delay`. */
  showDelay: number | null = null;

  /** How long, in ms, a popover opened by hover or focus waits once the pointer and focus have left it before it asks to close. Null takes `motion.hide-delay`. The attribute is `hide-delay`. */
  hideDelay: number | null = null;

  /**
   * Where it prefers to stand: a side of the anchor and how it lines up along it, or `auto`. It flips to the opposite
   * side when that one has no room, keeping the alignment. Anything else is placed as `bottom-start` (POP-37). Reflected.
   */
  placement: TanreiPopoverPlacement = DEFAULT_PLACEMENT;

  /** The distance from the anchor's edge, in CSS pixels; 0 lets them touch. Null takes `offset`, the token. */
  offset: number | null = null;

  /**
   * How far it moves along the side it stands on, in CSS pixels: positive towards the end above or below the anchor,
   * towards the bottom beside it. It never moves the popover off the anchor's side. The attribute is `cross-offset`.
   */
  crossOffset = 0;

  /**
   * Whether it draws an arrow that points at the anchor. Null, the default, takes the system's choice
   * (`arrow.visible`, off in the default system). The attribute: absent is null, `arrow` is true, `arrow="false"` is false.
   */
  arrow: boolean | null = null;

  /** `content`: as wide as its content, between its least and greatest width. `anchor`: as wide as the anchor. Anything else is `content` (POP-37). Reflected. */
  width: TanreiPopoverWidth = 'content';

  /**
   * How it is presented in a window narrower than `comp.popover.compact.window-width`: `sheet` (the default) with the
   * bottom sheet's appearance at the window's bottom edge, as a modal dialog; `own` beside its anchor, as in every other
   * window. `initial-focus="anchor"` always keeps it beside its anchor. Anything else is `sheet` (POP-43). The attribute
   * is `compact-presentation`; reflected.
   */
  compactPresentation: TanreiPopoverCompactPresentation = 'sheet';

  /** Lets content that pads itself reach the edges (the attribute `no-inset`). False (the default) insets the content by the container's paddings. */
  noInset = false;

  /**
   * `popover`: focus moves into it when it opens. `anchor`: focus stays where it is (a surface under a field the person
   * is typing in). Anything else is `popover` (POP-37). The attribute is `initial-focus`.
   */
  initialFocus: TanreiPopoverInitialFocus = 'popover';

  /** What the popover is about, drawn in its header and used as its accessible name. Empty draws none; the popover is then named by `label`. */
  headline = '';

  /** Names the popover for assistive technology where it draws no headline. Never drawn; ignored while `headline` is given. */
  label = '';

  /** Draws the close button at the end of the header. Reflected. */
  closable = false;

  /** The close button's accessible name ("Close filters"). Required while `closable` (POP-13). The attribute is `close-label`. */
  closeLabel = '';

  /**
   * When the dividers are drawn while the content scrolls: `always` for as long as it scrolls, `scroll` only while
   * content lies beyond each line; `auto` takes `comp.popover.divider.visibility`, the design system's answer (always in
   * the default system). Reflected as `divider-visibility`.
   */
  dividerVisibility: TanreiPopoverDividerVisibility = 'auto';

  /** The id of the anchor — the element the popover stands beside — in the popover's own tree (its document or shadow root). */
  anchor = '';

  /** The anchor as an element, for one an id cannot reach (another shadow root). It wins over `anchor`. */
  anchorElement: HTMLElement | null = null;

  /** The id of the opener, where it is not the anchor: the element that is pressed, carries the open state and takes focus back. */
  opener = '';

  /** The opener as an element, for one an id cannot reach. It wins over `opener`. */
  openerElement: HTMLElement | null = null;

  /** For tests: draws the open container in place — inside its positioned ancestor, which stands for the window — not in the top layer; it then answers no dismissal and moves no focus. */
  inline = false;

  /** POP-39: whether it is drawn as a sheet — decided when it opens and when the window crosses the width, kept while it closes. */
  private sheet = false;
  /** How it is presented now: beside its anchor, as a sheet, or not at all. */
  private presentedAs: 'anchored' | 'sheet' | null = null;
  /** POP-42: the element in it that had focus before it was drawn in the other presentation. */
  private heldFocus: Element | null = null;
  /** POP-39: the window, matched against the resolved `compact.window-width`. */
  private readonly compact = new CompactWindow(() => this.requestUpdate());
  /** POP-40: a press that started on the scrim. */
  private pressedScrim = false;
  /** POP-42: how far the content was scrolled before it was drawn in the other presentation. */
  private heldScroll = 0;

  /** POP-9: whether the popover has at least one action, and any content. */
  private hasActions = false;
  /** POP-13: the close button's size, as `comp.popover.close-button.size` named it at the last arrangement. */
  private closeSize: ButtonSize = BUTTON_SIZES[0];
  private hasContent = false;

  /** POP-14: the content children, assigned to the default slot. */
  private content: Node[] = [];
  /** POP-15, POP-16: the actions, by run, placed and given the popover's variant. */
  private readonly placement$ = new ActionPlacement(this, (action) => this.watchSize(action));
  /** POP-30: the actions that were told their place. */
  private placed = new Set<Element>();
  private readonly mutation$ = new MutationObserver(() => this.readSlots());
  /** What the shared resize watch observes for this popover. */
  private readonly watched = new Set<Element>();
  /**
   * POP-7, POP-15: each action's label box (a Button's `label` part), watched beside the action: its own width follows
   * its text and the face it is drawn in whatever the arrangement — an action that shares the row equally keeps its
   * share while its label outgrows it, so nothing the popover draws itself changes size for it.
   */
  private readonly labels = new Map<Element, Element>();
  /** The actions and labels let go of in a report that laid the actions out (`holdActionWatch`), watched again in the next frame. */
  private readonly letGo = new Set<Element>();
  /** A layout of the parts is asked for and not made yet: the turn's later requests are the same one. */
  private laying = false;
  /**
   * The layout asked for may change the actions' orientation and a packed column's width: it was asked by a render,
   * a slot, or a report of the container's width (`.width`). A report of the parts alone may not (`#onResize`).
   */
  private mayArrange = false;
  /**
   * POP-13, POP-15: a token or a system switched on the document's root renders the popover again, which lays its parts
   * out (`updated`) in the microtask after the write, before the frame that draws it; the choices of kind it lays them
   * out by are read again there too.
   */
  private readonly system = new SystemWatchController(this);
  /**
   * A face's load ended, or the faces are ready after a layout measured while one loaded: the parts are laid out again.
   * This is not what decides the actions in the frame that draws a face that arrived — Firefox draws it before it says
   * so (`loadingdone`, `ready`), and an engine may draw it in a layout a script forces before then — but the report of
   * the labels it changed (`labels`, `arrangeAs`); it lays out what no watched box reports.
   */
  private readonly faces = new FacesWatch(() => this.#onResize());

  /**
   * One resize watch for every popover: a frame reports all the popovers whose parts changed size in one callback, and
   * each lays its parts out with every other's of the turn (`readTogether`), all reads before any write. A watch of each
   * popover's own would have each read after the writes of the one before, and the browser lay the page out again for
   * each.
   *
   * The parts are laid out in the report, so that the frame of the change draws them. A box that changes size in a
   * report is reported again in that frame only if it lies deeper than every box reported before it; else the browser
   * raises "ResizeObserver loop completed with undelivered notifications". So what is watched is what the layout reads,
   * never what it changes: the container's width on `.width`, a child of the container that takes no room and is as
   * wide as it and never taller — turning the actions to a column or back changes the container's height, not its
   * width — the header and the content's own height (`.inner`), which no layout of the parts changes, and the actions,
   * which lie deeper than all of them. (Watched itself, the container was left undelivered whenever a change of its width
   * turned the actions from a row to a column in a box that changes the size of nothing above it.)
   */
  private static sizes: ResizeObserver | null = null;
  /**
   * The popover each watched element belongs to. Not `parts`: a class's static `parts` is the list of the CSS parts it
   * exports (src/primitives/composed.ts), which the composed elements read.
   */
  private static readonly owners = new WeakMap<Element, TanreiPopover>();

  private watchSize(element: Element) {
    if (typeof ResizeObserver === 'undefined') return;
    // Observed again, an element is reported again in the next frame, as it was when the popover had a watch of its own.
    this.watched.add(element);
    TanreiPopover.owners.set(element, this);
    (TanreiPopover.sizes ??= new ResizeObserver((entries) => {
      // Each popover reported, and whether its container's width was: a report of its parts alone may change no size
      // that is watched above them.
      const changed = new Map<TanreiPopover, boolean>();
      for (const entry of entries) {
        const popover = TanreiPopover.owners.get(entry.target);
        if (popover) changed.set(popover, changed.get(popover) === true || entry.target.classList.contains('width'));
      }
      for (const [popover, width] of changed) popover.#onResize(width);
    })).observe(element);
  }

  private unwatchSize(element: Element) {
    TanreiPopover.sizes?.unobserve(element);
    TanreiPopover.owners.delete(element);
    this.watched.delete(element);
    this.letGo.delete(element);
  }

  private unwatchSizes() {
    for (const element of this.watched) {
      TanreiPopover.sizes?.unobserve(element);
      TanreiPopover.owners.delete(element);
    }
    this.watched.clear();
    this.labels.clear();
    this.letGo.clear();
  }

  /**
   * POP-7, POP-15: each action's label box is watched, and only the current one: a label part another render drew in
   * its place (a Button turned into a link) is watched instead, and an action no longer the popover's is let go of. An
   * action that is not a Button, or one not drawn yet, has none; it is looked for again at the next layout.
   */
  private watchLabels() {
    const actions = new Set(this.placement$.actions);
    for (const [action, label] of this.labels) {
      if (actions.has(action) && label.isConnected && action.shadowRoot?.querySelector(LABEL_PART) === label) continue;
      this.labels.delete(action);
      this.unwatchSize(label);
    }
    for (const action of actions) {
      if (this.labels.has(action)) continue;
      const label = action.shadowRoot?.querySelector(LABEL_PART);
      if (!label) continue;
      this.labels.set(action, label);
      this.watchSize(label);
    }
  }

  /**
   * POP-7, POP-15: a report in which the actions or their labels are the shallowest boxes reported lays the actions out
   * all the same, so that the frame of the change draws them: the popover first lets go of its actions and their labels,
   * which that layout changes the size of, so that the frame leaves no report of theirs undelivered; it watches them
   * again in the next frame's read phase, whose observer watches the root, and so reports each of them in that frame once,
   * as it is — a layout that finds nothing to change (src/primitives/follow.ts lets go of what it sizes in the same way).
   */
  private holdActionWatch() {
    for (const element of [...this.placement$.actions, ...this.labels.values()]) {
      if (!this.watched.has(element) || this.letGo.has(element)) continue;
      this.letGo.add(element);
      TanreiPopover.sizes?.unobserve(element);
    }
    readInPhase(this, () => {
      for (const element of this.letGo) if (this.watched.has(element)) TanreiPopover.sizes?.observe(element);
      this.letGo.clear();
    });
  }
  /** Whether the surface is presented: open, with an anchor and something to show. */
  private presented = false;
  /** POP-40: it is to open as a sheet with the reads of the turn (`presentSheet()`), and has not yet. */
  private presenting = false;
  /**
   * POP-22, POP-40: where focus goes back from the sheet when its opener cannot take it — opened above a modal surface
   * that holds the opener inert, as one opened in the same task before it does: where focus was as the sheet opened, or
   * where that surface gives it (`modalLayer.opener()`), as a native `<dialog>` gives focus back as it closes.
   */
  private sheetOpener: Element | null = null;
  /**
   * POP-19, POP-5: an opening that moves focus in, while the surface may yet wait for an anchor not drawn (`waiting`):
   * the element that had focus as it opened, which keeps it while the surface waits — nothing of it is drawn to take
   * focus then — until focus moves in as the surface is shown beside its anchor.
   */
  private focusOnShow: { before: Element | null } | null = null;
  private first = true;
  /** The reason of the last `close` it fired (POP-22: a press outside may leave focus nowhere). */
  private lastReason: TanreiPopoverCloseReason | null = null;
  /** POP-18: the element it wrote the opener's ARIA states on. */
  private stated: HTMLElement | null = null;
  private unregister: (() => void) | null = null;

  /** POP-47: open by hover or focus — presented without taking focus, beside its anchor, closed when they leave (POP-48). */
  private byHover = false;
  /** POP-47: the hover or focus `toggle` it sent, while `open` has not become true since. */
  private asked: 'hover' | 'focus' | null = null;
  /** POP-45, POP-48: a fine pointer is on the anchor, the opener, the gap, the popover or an overlay opened from it. */
  private hovering = false;
  /** POP-45: a fine pointer is on the anchor or the opener themselves. */
  private onAnchor = false;
  /** POP-46, POP-48: keyboard focus is on the anchor or the opener. */
  private keyboardOn = false;
  /** POP-45, POP-46: the wait before asking to open, and what it waits for; POP-48: the wait before asking to close. */
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private showFor: 'hover' | 'focus' | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;
  /** The anchor and the opener whose press, pointer and focus it hears. */
  private heard: HTMLElement[] = [];
  /** POP-48: the document's pointer moves, followed while the pointer is the popover's or it is open by hover or focus. */
  private readonly moves = new DocumentPointerMoves(this, (event) => this.onPointerMove(event));

  private get surface(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.surface') ?? null;
  }

  /** The dialog: the painted box, which takes focus when the popover opens. */
  private get container(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.container') ?? null;
  }

  private find<T extends HTMLElement = HTMLElement>(selector: string): T | null {
    return this.renderRoot?.querySelector<T>(selector) ?? null;
  }

  private byId(id: string): HTMLElement | null {
    if (!id) return null;
    const root = this.getRootNode() as Document | ShadowRoot;
    return (root.getElementById?.(id) as HTMLElement | null) ?? null;
  }

  /** The element the popover stands beside. */
  private get anchorNode(): HTMLElement | null {
    return this.anchorElement ?? this.byId(this.anchor);
  }

  /** POP-18: the element that opens it — the anchor, unless the product names another. */
  private get openerNode(): HTMLElement | null {
    return this.openerElement ?? this.byId(this.opener) ?? this.anchorNode;
  }

  /** Where the opener's ARIA states go: the opener, or the button a custom element draws in its open shadow root. */
  private get openerTarget(): HTMLElement | null {
    const opener = this.openerNode;
    return opener?.shadowRoot?.querySelector<HTMLElement>('button, [role="button"]') ?? opener;
  }

  /** A choice of kind, by name, as the cascade gives it now — never cached, so a system switch is seen; unknown is the first. */
  private choice<T extends string>(token: string, values: readonly T[]): T {
    return compChoice(this, `${PREFIX}-${token}`, values);
  }

  /** POP-10: whether an arrow is asked for right now: `arrow` when it is true or false, else the system's choice. */
  private get wantsArrow(): boolean {
    return compChoice(this, ARROW_PROPERTY, CHOICE) === 'on';
  }

  /** @internal POP-30: where an action stands, for the Button that asks when it connects (src/primitives/group-item.ts); null for anything else. */
  [GROUP_PLACE](child: Element): GroupPlace | null {
    return child.parentElement === this && child.getAttribute('slot') === 'actions' ? ACTION_PLACE : null;
  }

  /** POP-30: every action is told its place, and one that is an action no more is told it has none. */
  private place() {
    const actions = new Set(this.placement$.actions);
    for (const gone of this.placed) if (!actions.has(gone) && gone.parentElement === this) (gone as Element & Partial<GroupItem>)[GROUP_ITEM]?.set(null);
    for (const action of actions) (action as Element & Partial<GroupItem>)[GROUP_ITEM]?.set(ACTION_PLACE);
    this.placed = actions;
  }

  /** @internal POP-16: the variant it gives one of its actions whose own is not set (src/primitives/group-item.ts). */
  [HOST_VARIANT](child: Element): string | null {
    return child.parentElement === this && child.getAttribute('slot') === 'actions' ? this.choice('actions-variant', BUTTON_VARIANTS) : null;
  }

  /** POP-1 to POP-5, POP-7, POP-8, POP-10, POP-26, POP-27, POP-36: where the surface is (src/primitives/anchored.ts). */
  private readonly anchored = new AnchoredSurfaceController(this, {
    surface: () => this.surface,
    motion: () => this.find('.motion'),
    box: () => this.container,
    anchor: () => this.anchorNode,
    placement: () => this.placement,
    fallback: DEFAULT_PLACEMENT,
    // POP-3: bottom, top, end, start, with start edges (top edges, beside the anchor) together.
    auto: ['bottom', 'top', 'end', 'start'],
    autoAlign: 'start',
    offset: () => this.offset,
    crossOffset: () => this.crossOffset,
    arrow: () => this.wantsArrow,
    matchWidth: () => this.width === 'anchor',
    inline: () => this.inline,
    // POP-5: its least size — the least width, and the parts that do not scroll.
    least: () => ({
      width: Number.parseFloat(getComputedStyle(this.find('.shade') ?? this).scrollMarginBlockStart) || 0,
      height: (this.find('.header')?.offsetHeight ?? 0) + (this.hasActions ? (this.find('.footer')?.offsetHeight ?? 0) : 0),
    }),
    scroller: () => this.find('.content'),
    shade: () => this.find('.shade'),
    gone: () => this.requestClose('anchor-hidden'),
    // POP-5: shown while its anchor has not been drawn (in a dialog not shown yet), it waits for it, and nothing closes
    // it then; beside its anchor at last, it hears the person. POP-19: focus moves in as it is shown, not before.
    waiting: (waiting) => this.waitForAnchor(waiting),
    arrange: () => this.readArrangement(),
    placed: () => this.readScroll(),
    depends: () => getComputedStyle(this).getPropertyValue(ARROW_PROPERTY).trim(),
    // POP-2: the start and end placements, and the anchor's place, follow the direction in the frame that draws it.
    direction: () => this.find('.surface > .direction-probe'),
  });

  /** POP-21, POP-23, POP-24: Escape, a press outside and focus leaving (src/primitives/dismiss.ts); POP-20: Tab at its ends. */
  private readonly dismiss = new DismissController(this, {
    related: () => [this.anchorNode, this.openerNode],
    request: (reason: DismissReason) => this.answerDismiss(reason),
    tab: (event) => {
      const surface = this.container;
      if (surface) tabThroughOverlay(event, { surface, host: this, opener: this.openerNode });
    },
  });

  override connectedCallback() {
    super.connectedCallback();
    // POP-19: whether it is opened by a key or by a press is seen from now on.
    watchInput();
    this.faces.connect();
    this.mutation$.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['slot', 'confirming', 'dismissive'],
    });
    // POP-24: what opened it, for the surface it was opened from; when that surface closes, this one asks to be closed
    // with it — its anchor is going out of sight — and the product closes it, as for every other reason.
    this.unregister = registerOverlay(this, {
      openers: () => [this.anchorNode, this.openerNode],
      open: () => this.presented,
      // POP-40: as a sheet it is modal, and stays open when the surface it was opened from closes.
      modal: () => this.presentedAs === 'sheet',
      close: () => this.requestClose('anchor-hidden'),
      kind: 'popover',
    });
    // POP-48: the pointer on the popover itself (its surface, its content) keeps one opened by hover or focus open.
    this.addEventListener('pointerenter', this.onPointerEnter);
    this.addEventListener('pointerleave', this.onPointerLeave);
    if (this.hasUpdated) {
      this.readSlots();
      this.observe();
      // Put back in the page while open: presented again, as mounted.
      this.requestUpdate();
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    cancelPhaseRead(this);
    this.faces.disconnect();
    this.mutation$.disconnect();
    this.unwatchSizes();
    this.unregister?.();
    this.unregister = null;
    // The controllers take the surface out of the top layer and stop listening; POP-40: a sheet gives the page back.
    // POP-18: what it wrote on the opener goes.
    if (this.presentedAs === 'sheet') this.releaseSheet();
    this.compact.stop();
    this.presented = false;
    this.presentedAs = null;
    this.first = true;
    this.state(null);
    this.hear([]);
    this.track(false);
    this.endTriggers();
    this.removeEventListener('pointerenter', this.onPointerEnter);
    this.removeEventListener('pointerleave', this.onPointerLeave);
  }

  // ---- POP-21: asking to close ----

  /** POP-21: `close` with the reason, while it is shown. The product sets `open` to false. */
  private requestClose(reason: TanreiPopoverCloseReason) {
    if (!this.open || !this.presented) return;
    this.lastReason = reason;
    this.dispatchEvent(new CustomEvent<TanreiPopoverCloseDetail>('close', { detail: { reason } }));
  }

  /** POP-13: the close button asks once for each activation. */
  private readonly onCloseClick = () => this.requestClose('close');

  /** POP-21, POP-48, POP-50: what the dismissal asks, as the popover is open now. */
  private answerDismiss(reason: DismissReason) {
    // POP-48: open by hover or focus, focus leaving is one of the things that held it; another may hold it still.
    if (this.byHover && reason === 'focus-out') this.settle();
    else this.requestClose(reason);
  }

  // ---- POP-18, POP-45 to POP-51: what opens it ----

  /** The triggers it answers: those of `trigger` it defines, or press where it names none (POP-37). */
  private get triggers(): Set<TanreiPopoverTrigger> {
    const list: unknown[] = Array.isArray(this.trigger) ? this.trigger : [];
    const known = new Set(list.filter((each): each is TanreiPopoverTrigger => TRIGGERS.includes(each as TanreiPopoverTrigger)));
    return known.size > 0 ? known : new Set<TanreiPopoverTrigger>(['press']);
  }

  /** POP-18, POP-45, POP-46: `toggle` asking to open, with the trigger, while it is closed. The product sets `open`. */
  private requestOpen(reason: TanreiPopoverTrigger) {
    if (this.open) return;
    this.clearShow();
    this.asked = reason === 'press' ? null : reason;
    this.dispatchEvent(new CustomEvent<TanreiPopoverToggleDetail>('toggle', { detail: { open: true, reason } }));
  }

  /** POP-18, POP-48: `toggle` asking to close — its opener pressed again, or the pointer and focus gone — while it is open. */
  private requestShut(reason: 'press' | 'leave') {
    if (!this.open) return;
    this.dispatchEvent(new CustomEvent<TanreiPopoverToggleDetail>('toggle', { detail: { open: false, reason } }));
  }

  /** POP-45, POP-46, POP-48, POP-51: the waits in ms, read as each starts — a usable prop as given, the token otherwise. */
  private timing() {
    const probe = this.find('.timing');
    const style = probe ? getComputedStyle(probe) : null;
    const ms = (value: string | undefined) => (Number.parseFloat(value ?? '') || 0) * 1000;
    return {
      show: usableLength(this.showDelay) ? this.showDelay : ms(style?.transitionDelay),
      hide: usableLength(this.hideDelay) ? this.hideDelay : ms(style?.transitionDuration),
    };
  }

  /** POP-45, POP-46: what rests on the anchor and may open it — the pointer under hover, keyboard focus under focus. */
  private get resting(): 'hover' | 'focus' | null {
    const triggers = this.triggers;
    if (this.onAnchor && triggers.has('hover')) return 'hover';
    if (this.keyboardOn && triggers.has('focus')) return 'focus';
    return null;
  }

  /** POP-45, POP-46: the wait before asking to open; it asks only if something still rests on the anchor. */
  private startShow(reason: 'hover' | 'focus') {
    if (this.open || this.showTimer !== undefined) return;
    this.showFor = reason;
    const ask = () => {
      const was = this.showFor;
      this.showTimer = undefined;
      this.showFor = null;
      const resting = this.resting;
      if (!resting || this.open || !this.isConnected) return;
      this.requestOpen(was === 'focus' && this.keyboardOn ? 'focus' : was === 'hover' && this.onAnchor ? 'hover' : resting);
    };
    const { show } = this.timing();
    if (show === 0) ask();
    else this.showTimer = setTimeout(ask, show);
  }

  private clearShow() {
    clearTimeout(this.showTimer);
    this.showTimer = undefined;
    this.showFor = null;
  }

  private clearHide() {
    clearTimeout(this.hideTimer);
    this.hideTimer = undefined;
  }

  /** Whether `node` is the anchor or the opener, or inside either. */
  private inAnchor(node: Node): boolean {
    const anchors = [this.anchorNode, this.openerNode];
    for (const ancestor of logicalAncestors(node)) if (anchors.includes(ancestor as HTMLElement)) return true;
    return false;
  }

  /**
   * POP-48: whether something holds a popover open by hover or focus — the pointer on the anchor, the opener, the gap,
   * the popover or an overlay opened from it; focus in the popover or such an overlay; keyboard focus on the anchor or
   * the opener under the focus trigger.
   */
  private get held(): boolean {
    if (this.hovering) return true;
    const active = deepActive();
    if (active && active !== document.body && this.dismiss.owns(active) && !this.inAnchor(active)) return true;
    return this.keyboardOn && this.triggers.has('focus');
  }

  /** POP-48: held, the wait to close stops; held no more, it starts, and asks once it has run out and nothing holds again. */
  private settle() {
    if (!this.byHover || !this.open || this.held) {
      this.clearHide();
      return;
    }
    if (this.hideTimer !== undefined) return;
    const ask = () => {
      this.hideTimer = undefined;
      if (this.byHover && this.open && !this.held) this.requestShut('leave');
    };
    const { hide } = this.timing();
    if (hide === 0) ask();
    else this.hideTimer = setTimeout(ask, hide);
  }

  /** POP-49: a press on the opener of a popover open by hover or focus keeps it open, as if the press had opened it. */
  private adopt() {
    this.byHover = false;
    this.clearHide();
    this.track(this.hovering);
    // POP-39, POP-42: a compact window now draws it as a sheet, which takes focus as it changes presentation.
    if (this.wantsSheet() !== this.sheet) {
      this.requestUpdate();
      return;
    }
    // POP-19: focus moves in.
    const container = this.container;
    if (this.presentedAs === 'anchored' && this.initialFocus !== 'anchor' && !this.inline && container) focusOverlay(this, container);
  }

  /**
   * POP-48: whether a point is the popover's for hover — on the gap between the anchor and the container: as deep as the
   * space between them (the offset, and the arrow's height while one is drawn), as wide as the container along that side.
   * Measured, not drawn, so it takes no press.
   */
  private inGap(x: number, y: number): boolean {
    const surface = this.surface;
    const anchor = this.anchorNode;
    if (!surface || !anchor || this.presentedAs !== 'anchored') return false;
    const a = anchor.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    const across = (from: number, to: number, at: number) => at >= from && at <= to;
    switch (surface.dataset.side) {
      case 'top':
        return across(s.left, s.right, x) && across(s.bottom, a.top, y);
      case 'bottom':
        return across(s.left, s.right, x) && across(a.bottom, s.top, y);
      case 'left':
        return across(s.top, s.bottom, y) && across(s.right, a.left, x);
      case 'right':
        return across(s.top, s.bottom, y) && across(a.right, s.left, x);
      default:
        return false;
    }
  }

  /** POP-45, POP-48: where a fine pointer is now (`target`, at x and y), and what follows from it. Touch is never heard. */
  private point(event: PointerEvent, target: EventTarget | null) {
    if (!hovers(event)) return;
    const node = target instanceof Node ? target : null;
    const anchor = !!node && this.inAnchor(node);
    const was = this.onAnchor;
    this.onAnchor = anchor;
    this.hovering = anchor || (!!node && this.dismiss.owns(node)) || this.inGap(event.clientX, event.clientY);
    // POP-45: entering the anchor starts the wait; staying on it after the popover was dismissed starts none (POP-50).
    if (anchor && !was && !this.open && this.triggers.has('hover')) this.startShow('hover');
    if (!anchor && was && this.asked === 'hover' && !this.open) this.asked = null;
    if (!this.open && !this.resting) this.clearShow();
    this.track(this.hovering || this.byHover);
    this.settle();
  }

  private readonly onPointerEnter = (event: PointerEvent) => this.point(event, event.composedPath()[0] ?? null);
  private readonly onPointerLeave = (event: PointerEvent) => this.point(event, event.relatedTarget);
  private readonly onPointerMove = (event: PointerEvent) => this.point(event, event.composedPath()[0] ?? null);

  /**
   * POP-48: the document's pointer moves are heard while the pointer is the popover's or it is open by hover or focus —
   * by the one listener `DocumentPointerMoves` keeps, never one added and taken off from one hover to the next (WebKit
   * on Linux restyles the whole document for that).
   */
  private track(on: boolean) {
    this.moves.follow(on);
  }

  /** POP-22, POP-50: focus the popover gives back to its opener is no new focus, and opens nothing. */
  private returning = false;

  /** POP-46: keyboard focus arriving on the anchor or the opener starts the wait; focus by pointer or touch does not. */
  private readonly onFocusIn = (event: FocusEvent) => {
    const target = event.composedPath()[0];
    if (this.keyboardOn || !(target instanceof Element) || !target.matches(':focus-visible')) return;
    this.keyboardOn = true;
    if (!this.returning && !this.open && this.triggers.has('focus')) this.startShow('focus');
    this.settle();
  };

  private readonly onFocusOut = (event: FocusEvent) => {
    const to = event.relatedTarget;
    if (to instanceof Node && this.inAnchor(to)) return;
    this.keyboardOn = false;
    if (this.asked === 'focus' && !this.open) this.asked = null;
    if (!this.open && !this.resting) this.clearShow();
    this.settle();
  };

  /** POP-45: a press on the anchor or the opener ends the wait to open by hover; the pointer must leave and come back. */
  private readonly onPress = () => {
    if (this.open) return;
    this.clearShow();
    this.asked = null;
  };

  /** POP-18: the opener activated — by a pointer, a touch, Enter or Space — while trigger has press; POP-49: adopted. */
  private readonly onOpenerClick = (event: MouseEvent) => {
    if (!this.triggers.has('press') || !this.isConnected) return;
    // A click that comes from inside the popover (one drawn inside its opener) is no press on the opener.
    if (event.composedPath().includes(this)) return;
    if (!this.open) this.requestOpen('press');
    else if (this.byHover) this.adopt();
    else this.requestShut('press');
  };

  /** The anchor and the opener: their pointer and focus are heard, and the opener's press. */
  private hear(nodes: HTMLElement[]) {
    const want = [...new Set(nodes)];
    const opener = this.openerNode;
    for (const node of this.heard) {
      if (want.includes(node)) continue;
      node.removeEventListener('pointerenter', this.onPointerEnter);
      node.removeEventListener('pointerleave', this.onPointerLeave);
      node.removeEventListener('focusin', this.onFocusIn);
      node.removeEventListener('focusout', this.onFocusOut);
      node.removeEventListener('pointerdown', this.onPress);
      node.removeEventListener('click', this.onOpenerClick);
    }
    for (const node of want) {
      if (!this.heard.includes(node)) {
        node.addEventListener('pointerenter', this.onPointerEnter);
        node.addEventListener('pointerleave', this.onPointerLeave);
        node.addEventListener('focusin', this.onFocusIn);
        node.addEventListener('focusout', this.onFocusOut);
        node.addEventListener('pointerdown', this.onPress);
      }
      // Only the opener's press: the anchor's would be heard a second time where the opener stands inside it.
      if (node === opener) node.addEventListener('click', this.onOpenerClick);
      else node.removeEventListener('click', this.onOpenerClick);
    }
    this.heard = want;
  }

  /** Everything the triggers were waiting for or holding ends (the element left the page). */
  private endTriggers() {
    this.clearShow();
    this.clearHide();
    this.hovering = false;
    this.onAnchor = false;
    this.keyboardOn = false;
    this.asked = null;
    this.byHover = false;
  }

  // ---- POP-18: the opener ----

  /**
   * POP-18: the opener says that it opens a dialog, whether that dialog is open, and — while it is — which it is: not
   * presented, the popover is a box whose surface is not displayed, so the opener names nothing then. What was written
   * is taken back.
   */
  private state(target: HTMLElement | null) {
    const was = this.stated;
    if (was && was !== target) hostAria(was, { 'aria-haspopup': null, 'aria-expanded': null, 'aria-controls': null });
    this.stated = target;
    if (!target) return;
    if (!this.id) this.id = `tanrei-popover-${++ids}`;
    hostAria(target, {
      'aria-haspopup': 'dialog',
      'aria-expanded': String(this.presented),
      'aria-controls': this.presented && target.getRootNode() === this.getRootNode() ? this.id : null,
    });
  }

  // ---- POP-8, POP-9, POP-15, POP-16: the parts and their layout ----

  /** POP-9, POP-15: which child goes to which slot, and the actions' runs (BGR-13, BGR-14, BGR-18). */
  private readSlots() {
    const nodes = [...this.childNodes];
    this.content = nodes.filter((node) => (node instanceof Element && !node.hasAttribute('slot')) || (node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim()));
    this.placement$.read(nodes.filter((node) => node instanceof Element && node.getAttribute('slot') === 'actions') as Element[]);
    // POP-15: the actions are given the popover's variant as it arranges them — whenever it is presented — and an action
    // asks for it itself as it connects (HOST_VARIANT): a closed popover reads nothing here.
    this.place();
    const [actions, content] = [this.placement$.actions.length > 0, this.content.length > 0];
    if (actions !== this.hasActions || content !== this.hasContent) {
      this.hasActions = actions;
      this.hasContent = content;
    } else {
      this.assign();
      this.#onResize();
    }
  }

  /** The slots assigned by hand: the content, and the actions in the order of the orientation (BGR-15). */
  private assign() {
    const root = this.renderRoot as ShadowRoot | undefined;
    if (!root) return;
    assignSlot(root.querySelector<HTMLSlotElement>('slot:not([name])'), this.content);
    this.placement$.assign(root.querySelectorAll<HTMLSlotElement>('.actions slot'));
  }

  /**
   * POP-13, POP-15, POP-16: the variants the popover's tokens name, read now (a system switched on the root renders it
   * again, and is read then: `system`), and the actions as the system's arrangement places them — `fill` a row while
   * every label fits its equal share, `end` while the row at their own widths fits the inner width, and a column
   * otherwise.
   */
  private arrange() {
    this.readArrangement()();
  }

  /**
   * What `arrange` reads of the cascade, returning what lays the parts out: a placement reads it with its own reads,
   * and lays them out once the surface's limits are written (src/primitives/anchored.ts).
   */
  private readArrangement(mayArrange = true): () => void {
    const container = this.container;
    if (!container) return () => {};
    const { close, closeSize, actions: variant, arrangement } = compChoices(this, {
      close: [`${PREFIX}-close-button-variant`, BUTTON_VARIANTS],
      closeSize: [`${PREFIX}-close-button-size`, BUTTON_SIZES],
      actions: [`${PREFIX}-actions-variant`, BUTTON_VARIANTS],
      arrangement: [`${PREFIX}-actions-arrangement`, ARRANGEMENTS],
    });
    return () => this.arrangeAs(container, close, closeSize, variant, arrangement, mayArrange);
  }

  /**
   * `mayArrange` false: asked by a report of the parts alone — an action, its label (its text, a face that arrived, a
   * style or a token written on it or on an ancestor) — in which an action or a label may be the shallowest box
   * reported, so turning the actions to a column or back, or changing the width of a packed column, would change its
   * size and leave its report undelivered. The popover then lets go of its actions and their labels before it lays them
   * out (`holdActionWatch`), and the frame of the change draws them laid out. The container's width is never written: it
   * counts the actions in one row by layout alone (`.actions.stacked`, popover.styles.ts), so a change of an action's
   * own width that keeps the orientation is drawn in the frame of the change, and what is decided in a report of the
   * container's width (`.width`) changes no width that was reported.
   */
  private arrangeAs(container: HTMLElement, close: string, closeSize: ButtonSize, variant: string, arrangement: (typeof ARRANGEMENTS)[number], mayArrange = true) {
    // POP-13: the close button's size, as its token names it; kept for the next render, which writes the same.
    this.closeSize = closeSize;
    giveSize(this.find('tanrei-button.close'), closeSize);
    giveVariant(this.find('tanrei-button.close'), close);
    this.placement$.give(variant);
    if (container.dataset.arrangement !== arrangement) container.dataset.arrangement = arrangement;
    const actions = this.find('.actions');
    // With actions only: whether they fit a row is measured at the container's width — which is the same whether they
    // are a row or a column (POP-7), so the width the decision is made for does not depend on what was decided before.
    if (actions && this.hasActions && actions.getClientRects().length) {
      this.watchLabels();
      const measured = this.placement$.measure(actions, arrangement === 'end' ? 'packed' : 'fill');
      // Measured in a face that is still loading, they are laid out again once the faces are ready.
      this.faces.measured();
      // POP-15, end: a column is as wide as its widest action.
      const widest = arrangement === 'end' && measured.stacked ? `${measured.widest}px` : '';
      const drawn = actions.style.getPropertyValue('--_widest');
      if (!mayArrange && (measured.changed || widest !== drawn)) this.holdActionWatch();
      // Turned to a column or back to a row, the actions are assigned again — which WebKit draws the surface anew for.
      if (measured.changed) this.anchored.keep(() => this.assign());
      if (widest) actions.style.setProperty('--_widest', widest);
      else if (drawn) actions.style.removeProperty('--_widest');
    }
  }

  /**
   * POP-8, POP-38: what scrolls, and the dividers. The content scrolls between the header and the actions — a Tab stop
   * while it does, so the keyboard can scroll it — with a divider below the header and one above the actions: for as
   * long as it scrolls under always (`data-scrolls`), and under scroll the first while it is scrolled away from its top
   * (`data-scrolled`) and the second while more of it lies below (`data-more`); where the header and the actions alone
   * leave no room for it, everything scrolls together and no divider is drawn. At once, without motion.
   */
  private syncScroll() {
    this.readScroll()?.();
  }

  /**
   * What `syncScroll` reads, returning what it writes: a placement reads it with every other surface's of the turn
   * (src/primitives/anchored.ts). Only a change of whether everything scrolls together is written before the rest is
   * read, since it lays the parts out anew.
   */
  private readScroll(): (() => void) | void {
    const clip = this.find('.clip');
    const content = this.find('.content');
    if (!clip || !content) return;
    const header = this.find('.header');
    const footer = this.hasActions ? this.find('.footer') : null;
    const fixed = (header?.offsetHeight ?? 0) + (footer?.offsetHeight ?? 0);
    const room = clip.clientHeight;
    const crowded = this.hasContent && fixed > 0 && fixed + content.scrollHeight > room + 0.5 && fixed >= room - 0.5;
    if (clip.classList.contains('crowded') !== crowded) clip.classList.toggle('crowded', crowded);
    const scrolls = (element: HTMLElement) => element.scrollHeight > element.clientHeight + 0.5;
    const contentStop = !crowded && scrolls(content);
    const clipStop = crowded && scrolls(clip);
    const ruled = !crowded && (!!header || !!footer) && scrolls(content);
    const scrolled = !crowded && !!header && content.scrollTop > 0.5;
    const more = !crowded && !!footer && content.scrollTop + content.clientHeight < content.scrollHeight - 0.5;
    return () => {
      const stop = (element: HTMLElement, on: boolean) => {
        if (on && element.getAttribute('tabindex') !== '0') element.setAttribute('tabindex', '0');
        else if (!on && element.hasAttribute('tabindex')) element.removeAttribute('tabindex');
      };
      stop(content, contentStop);
      stop(clip, clipStop);
      if (clip.hasAttribute('data-scrolls') !== ruled) clip.toggleAttribute('data-scrolls', ruled);
      syncDividerVisibility(this, clip);
      if (clip.hasAttribute('data-scrolled') !== scrolled) clip.toggleAttribute('data-scrolled', scrolled);
      if (clip.hasAttribute('data-more') !== more) clip.toggleAttribute('data-more', more);
    };
  }

  private readonly onScroll = () => this.syncScroll();

  /** A part changed size (its text, the text size, the window): the actions are placed again, and the surface with them. */
  #onResize(mayArrange = true) {
    if (!this.presented) return;
    this.mayArrange = this.laying ? this.mayArrange || mayArrange : mayArrange;
    if (this.laying) return;
    this.laying = true;
    // With every other host's of the turn (src/primitives/read-phase.ts): the cascade read, the parts laid out, then
    // what scrolls read and written.
    readTogether(() => {
      this.laying = false;
      if (!this.presented) return;
      return this.readParts(this.mayArrange);
    });
  }

  /** What `#onResize` reads, returning what lays the parts out, then reads and writes what scrolls, then places the surface. */
  private readParts(mayArrange = true): (() => void) | void {
    const arranging = this.readArrangement(mayArrange);
    return () => {
      if (!this.presented) return;
      arranging();
      readTogether(() => this.readScroll());
      this.anchored.request();
    };
  }

  /** What changes whether the actions fit and whether the content scrolls: the container's width, the header and the content. */
  private observe() {
    for (const selector of ['.container > .width', '.header', '.inner']) {
      const element = this.find(selector);
      if (element) this.watchSize(element);
    }
  }

  // ---- POP-1, POP-19, POP-22, POP-24: presenting and focus ----

  /** POP-29: whether it has anything to draw. */
  private get empty(): boolean {
    return !this.hasContent && !this.hasActions && !this.headline.trim();
  }

  /**
   * POP-1, POP-19: into the top layer beside the anchor, and focus in — to the slotted element marked `autofocus`, else
   * to the container — unless it is mounted open, drawn in place, or `initialFocus` is `anchor`. `instant`: drawn whole
   * at once, with no entrance (POP-42).
   */
  private present(moveFocus: boolean, instant = false) {
    this.focusOnShow = null;
    if (this.sheet) {
      // MOT-4: before the document's first paint a sheet mounted open is there at once.
      this.presentSheet(instant || !documentPainted(), () => {
        // POP-40: a sheet takes focus even mounted open, because everything behind it is inert — mounted, with no
        // indicator of its own (POP-19: only a popover opened from the keyboard shows one).
        if (!this.inline) this.focusIn(!moveFocus);
        this.observe();
      });
      return;
    }
    const before = deepActive();
    // Placed with every other surface of the turn, after the renders; what scrolls in it is read with the placement.
    if (!this.anchored.show(instant, { together: true })) return;
    this.presented = true;
    this.presentedAs = 'anchored';
    this.lastReason = null;
    if (this.inline) return;
    this.dismiss.start();
    const container = this.container;
    // POP-5: an anchor not drawn yet is waited for, as the placement finds with every other surface of the turn — after
    // this: until then the element that has focus keeps it, and focus moves in when the surface is shown (`waitForAnchor()`).
    this.focusOnShow = moveFocus && this.initialFocus !== 'anchor' && container ? { before } : null;
    if (this.focusOnShow && container) focusOverlay(this, container);
    else if (deepActive() !== before) {
      // The browser's own popover steps focus an `autofocus` element: focus stays where it was.
      if (before instanceof HTMLElement && before !== document.body) before.focus({ preventScroll: true });
      else (deepActive() as HTMLElement | null)?.blur?.();
    }
    // POP-24: nesting works at any depth; a third level is reported.
    const depth = overlayDepth(this, 'popover');
    if (DEBUG && depth >= DEEP) report(this, 'POP-24', `it is the popover at depth ${depth} of popovers opened from inside popovers; one popover inside a popover is the most a product should need`, { once: false });
  }

  /**
   * POP-5, POP-19, POP-21: shown while its anchor has not been drawn (in a dialog or a section not shown yet), it waits
   * for it out of the top layer and nothing closes it; beside its anchor at last, it hears the person. An opening that
   * moves focus moves it as the surface is shown: focus moved in as it opened — where the popover itself was drawn — is
   * given back to the element that had it (the surface, leaving the top layer, left it nowhere), and moves in again once
   * it is shown beside its anchor.
   */
  private waitForAnchor(waiting: boolean) {
    const moving = this.focusOnShow;
    if (waiting) {
      this.dismiss.stop();
      const active = deepActive();
      const lost = !active || active === document.body || focusWithin(this);
      const before = moving?.before;
      if (lost && before instanceof HTMLElement && before !== document.body && before.isConnected && !before.closest('[inert]')) before.focus({ preventScroll: true });
      return;
    }
    if (this.presentedAs !== 'anchored' || this.inline) return;
    this.dismiss.start();
    this.focusOnShow = null;
    const container = this.container;
    if (moving && this.initialFocus !== 'anchor' && container) focusOverlay(this, container);
  }

  /**
   * POP-1, POP-22, POP-24, POP-27: every overlay opened from inside closes with it; focus goes back to the opener if it
   * was inside or lost, and stays where the person put it otherwise; the surface fades out, taking no pointer and no
   * focus, and leaves the top layer.
   */
  private withdraw() {
    if (!this.presented) return;
    this.focusOnShow = null;
    if (this.presentedAs === 'sheet') {
      // POP-22, POP-24, POP-41: what was opened from inside closes; it slides out; focus goes back to the opener.
      const opener = this.openerNode;
      const fallback = this.sheetOpener;
      this.dismiss.closeOwned();
      // Whether focus is in it (or lost), asked before it closes: closed above another modal surface, it can be moved
      // into that one by the engine (Firefox gives it to that `<dialog>`), and that is no place the person chose.
      const active = deepActive();
      const inside = !active || active === document.body || this.dismiss.owns(active);
      this.withdrawSheet(true);
      this.giveBack(opener, { inside, fallback });
      this.lastReason = null;
      // POP-22, POP-41: what closing began — the colors of the element focus left and of the opener it went back to —
      // begins in the first frame drawn after this task, as the sheet's slide does (statesFromNextFrame).
      statesFromNextFrame([this, opener]);
      return;
    }
    this.presented = false;
    this.presentedAs = null;
    if (!this.inline && this.dismiss.active) {
      const opener = this.openerNode;
      this.dismiss.closeOwned();
      this.giveBack(opener);
      if (this.lastReason === 'outside') keepOverlayFocusAfterPress(opener);
      this.dismiss.stop();
    }
    this.lastReason = null;
    this.anchored.hide();
    // POP-22, POP-24: what closing began — the colors of the element focus left and of the opener it went back to —
    // begins in the first frame drawn after this task, as its exit does (statesFromNextFrame). WebKit dated it from the
    // frame drawn before the task, and where closing took longer than it lasts drew it over at once.
    statesFromNextFrame([this, this.openerNode]);
  }

  /**
   * POP-22: focus goes back to the opener if it was inside — a sheet's, as it was before it closed, and to `fallback`
   * where the opener cannot take it (POP-40) —; POP-50: given back, it opens nothing by focus.
   */
  private giveBack(opener: HTMLElement | null, sheet?: { inside: boolean; fallback: Element | null }) {
    this.returning = true;
    try {
      returnOverlayFocus(opener, sheet ? () => sheet.inside : (node) => this.dismiss.owns(node), sheet?.fallback);
    } finally {
      this.returning = false;
    }
  }

  // ---- POP-39 to POP-43: a compact window ----

  /** POP-39, POP-43: whether it is drawn as a sheet now, were it open: a compact window, unless it keeps its own presentation. */
  private wantsSheet(): boolean {
    // POP-43, POP-47: open by hover or focus, it stays beside its anchor.
    if (this.inline || this.byHover || this.initialFocus === 'anchor' || this.compactPresentation === 'own') return false;
    return this.compact.read(this.find('.probe'));
  }

  /** The dialog of the sheet form, while it is drawn. */
  private get sheetDialog(): HTMLDialogElement | null {
    return this.find<HTMLDialogElement>('dialog.sheet');
  }

  /** POP-19, POP-40: focus in — to the slotted element marked `autofocus`, else to the container (`quiet`: without its indicator). */
  private focusIn(quiet = false) {
    const container = this.container;
    if (!container) return;
    focusOverlay(this, container);
    if (quiet) container.setAttribute('data-focus-quiet', '');
  }

  /**
   * POP-39, POP-40, POP-41: as a sheet — a modal `<dialog>` in the top layer over the bottom sheet's scrim, the page inert
   * and held from scrolling — sliding up, or at once (`instant`, POP-42); `then` once it is.
   *
   * POP-40: it opens in the write that follows the turn's reads (src/primitives/modal-order.ts), as every modal surface
   * does (a dialog, a modal layer, a modal sheet, a picker, an image preview, a modal drawer, a search's view): surfaces
   * whose `open` is set in one task open in the order of their updates, the later on top. Opened in its own update, it
   * went under a dialog set open before it, which opens in that write. What it reads to open — its choices of kind, the
   * keyboard's cover — is read with those reads.
   */
  private presentSheet(instant: boolean, then: () => void) {
    if (!this.sheetDialog || this.presenting || !this.isConnected || !this.anchorNode?.isConnected) return;
    this.presenting = true;
    openInOrder(this, () => {
      this.presenting = false;
      const arranging = this.readArrangement();
      const cover = keyboardCover();
      return () => {
        // Still to open as a sheet: open, with something to show, its anchor in the page.
        if (!this.open || !this.sheet || this.presented || this.empty || !this.sheetDialog?.isConnected || !this.anchorNode?.isConnected) return;
        this.showSheet(instant, arranging, cover);
        then();
      };
    });
  }

  /** `presentSheet()`'s write: the sheet opens with what was read. */
  private showSheet(instant: boolean, arranging: () => void, cover: number) {
    const dialog = this.sheetDialog!;
    // POP-40: an Escape the sheet did not see itself still reads as escape, not back.
    watchEscape();
    this.presented = true;
    this.presentedAs = 'sheet';
    this.lastReason = null;
    // POP-18: the opener says it is open now — the update that asked for the sheet wrote that it was not yet.
    if (this.stated) this.state(this.stated);
    arranging();
    dialog.classList.toggle('instant', instant);
    // POP-22, POP-40: where focus is — or, opened above a surface of the same turn that has not given focus in yet,
    // where that surface gives it — for an opener that cannot take focus back.
    this.sheetOpener = modalLayer.opener();
    openModal(dialog);
    holdPageScroll(this, true);
    window.visualViewport?.addEventListener('resize', this.onViewport);
    window.visualViewport?.addEventListener('scroll', this.onViewport);
    this.takeCover(cover);
    this.syncScroll();
    if (instant) {
      // The first style is drawn without a transition; the motions come back for the next change.
      void getComputedStyle(dialog).translate;
      requestAnimationFrame(() => dialog.classList.remove('instant'));
    }
  }

  /** POP-40: the modal layer, the page's scroll and the keyboard are given back (the sheet left the page or closed). */
  private releaseSheet() {
    this.sheetOpener = null;
    holdPageScroll(this, false);
    window.visualViewport?.removeEventListener('resize', this.onViewport);
    window.visualViewport?.removeEventListener('scroll', this.onViewport);
  }

  /** POP-41: out of the top layer, sliding down (or at once). */
  private withdrawSheet(slide: boolean) {
    this.presented = false;
    this.presentedAs = null;
    this.releaseSheet();
    const dialog = this.sheetDialog;
    if (!dialog) return;
    dialog.classList.toggle('instant', !slide);
    void closeModal(dialog, { instant: !slide });
    if (!slide) requestAnimationFrame(() => dialog.classList.remove('instant'));
  }

  /**
   * POP-42: the window crossed the width, or a prop changed the presentation, while it is open — the other one at once,
   * with no motion and no event; the element that had focus in it has it again, and focus outside it (on the opener) is
   * moved into a sheet, whose opener is inert.
   */
  private switchPresentation() {
    const held = this.heldFocus as HTMLElement | null;
    const scrolled = this.heldScroll;
    this.heldFocus = null;
    this.heldScroll = 0;
    const restore = () => {
      if (!this.presented) return;
      const content = this.find('.content');
      if (content && scrolled) content.scrollTop = scrolled;
      if (held && held.isConnected && !held.closest('[inert]') && typeof held.focus === 'function') held.focus({ preventScroll: true });
      else if (held || this.presentedAs === 'sheet') this.focusIn();
      this.syncScroll();
    };
    if (this.presentedAs === 'sheet') {
      // The dialog went with the old presentation; the page is given back, and the popover stands beside its anchor.
      this.presented = false;
      this.presentedAs = null;
      this.releaseSheet();
      this.present(false, true);
      restore();
    } else {
      this.dismiss.stop();
      this.anchored.hide(false);
      this.presented = false;
      this.presentedAs = null;
      // As a sheet, in the write that follows the turn's reads (`presentSheet()`), where what it held is given back.
      this.presentSheet(true, restore);
    }
  }

  /** POP-39: above the on-screen keyboard (the part of the layout viewport the visual viewport no longer covers). */
  private readonly onViewport = () => this.takeCover(keyboardCover());

  /** POP-39: the sheet sits on the keyboard's cover, as read. */
  private takeCover(cover: number) {
    const dialog = this.sheetDialog;
    if (!dialog) return;
    dialog.style.setProperty('--_keyboard', `${cover}px`);
    dialog.classList.toggle('keyboard', cover > 0);
  }

  /** POP-40, POP-23: Escape asks once (unless something inside took it), and Tab stays inside. */
  private readonly onSheetKeyDown = (event: KeyboardEvent) => {
    const dialog = this.sheetDialog;
    if (dialog) modalSheetKeys(event, dialog, () => this.requestClose('escape'));
  };

  /** POP-40: the platform's back (a close request without a key) arrives as the native cancel; the browser never closes it. */
  private readonly onSheetCancel = (event: Event) => {
    event.preventDefault();
    this.requestClose(closeRequestReason(event));
  };

  /** POP-40: a press that starts and ends on the scrim asks to close, with the reason outside. */
  private readonly onSheetPointerDown = (event: PointerEvent) => {
    this.pressedScrim = onBackdrop(event, this.sheetDialog);
  };

  private readonly onSheetClick = (event: MouseEvent) => {
    const scrim = this.pressedScrim && onBackdrop(event, this.sheetDialog);
    this.pressedScrim = false;
    if (scrim) this.requestClose('outside');
  };

  protected override willUpdate(changed: PropertyValues<this>) {
    // POP-47: open by hover or focus when it opens after asking for that, and nothing else since; the waits end.
    if (changed.has('open')) {
      if (this.open) {
        this.byHover = this.asked !== null;
        this.clearShow();
      } else {
        this.byHover = false;
        this.clearHide();
      }
      this.asked = null;
    }
    // POP-39, POP-42: the presentation is decided while it is open, and kept while it closes (its exit is drawn in it).
    if (!this.open || !this.hasUpdated) return;
    const sheet = this.wantsSheet();
    if (sheet === this.sheet) return;
    // POP-42: the element in it that has focus, and how far its content is scrolled, for the other presentation.
    this.heldFocus = this.presented && focusWithin(this) ? deepActive() : null;
    this.heldScroll = this.presented ? (this.find('.content')?.scrollTop ?? 0) : 0;
    this.sheet = sheet;
  }

  protected override firstUpdated() {
    this.readSlots();
    this.observe();
    // POP-39: the probe is drawn now; a popover mounted open in a compact window is drawn as a sheet (in the next update).
    if (this.open && this.wantsSheet()) this.sheet = true;
  }

  protected override updated(changed: PropertyValues<this>) {
    // Before it is presented or measured: the slots of the element just rendered hold their children.
    this.assign();
    this.reportProps(changed);

    const opening = changed.has('open') && this.open;
    const anchor = this.anchorNode;
    const want = this.open && this.isConnected && !!anchor && !this.empty;
    if (opening && !anchor && this.first && document.readyState === 'loading') {
      // Its anchor may stand after it in a document that is still being read: looked for again once it has been.
      document.addEventListener('DOMContentLoaded', () => this.requestUpdate(), { once: true });
    } else if (opening && !want) {
      // POP-29: it stays closed, emits nothing, and says why.
      if (!anchor) DEBUG && report(this, 'POP-29', this.anchor || this.anchorElement ? `no element with the id "${this.anchor}" was found in its tree, so it stays closed; give it the id of its anchor` : 'it has no anchor, so it stays closed; set anchor to the id of the element it stands beside', { once: false });
      else if (DEBUG && this.empty) report(this, 'POP-29', 'it opened with no content, no headline and no action, so it draws nothing; give it content', { once: false });
    }
    const mode = changed.has('inline') && this.presented;
    if (mode) {
      // Another presentation: taken out at once, and presented again below as mounted.
      this.dismiss.stop();
      if (this.presentedAs === 'sheet') this.withdrawSheet(false);
      else this.anchored.hide(false);
      this.presented = false;
      this.presentedAs = null;
    } else if (want && this.presented && this.presentedAs !== (this.sheet ? 'sheet' : 'anchored')) {
      // POP-42: drawn in the other presentation since it was presented.
      this.switchPresentation();
    }
    if (want && !this.presented) {
      // POP-19: a popover mounted with open true (or shown again by anything but `open`) moves no focus; POP-47: nor
      // one opened by hover or focus.
      this.present(opening && !this.first && !mode && !this.byHover);
      if (this.presented) this.observe();
    } else if (!want && this.presented) this.withdraw();
    else if (this.presentedAs === 'anchored') {
      // POP-2, POP-33: a prop that decides the place takes effect at once; the parts are laid out for what was drawn —
      // with every other surface placed in the turn, after the renders, still before any frame.
      this.anchored.placeTogether(true);
    } else if (this.presented) {
      this.arrange();
      this.syncScroll();
    }
    // POP-18: the opener says it opens a dialog only where a press opens it.
    this.state(this.triggers.has('press') ? this.openerTarget : null);
    this.hear([this.anchorNode, this.openerNode].filter((node): node is HTMLElement => !!node));
    // POP-48: open by hover or focus, what holds it is watched from now on (the pointer may have left already).
    this.track(this.hovering || this.byHover);
    if (changed.has('open')) this.settle();
    this.first = false;
  }

  /** What a debug build reports (POP-4, POP-13, POP-29, POP-37, POP-38). */
  private reportProps(changed: PropertyValues<this>) {
    if (DEBUG && changed.has('dividerVisibility') && !isDividerVisibility(this.dividerVisibility)) {
      report(this, 'POP-38', `divider-visibility "${String(this.dividerVisibility)}" is not a value of the popover; it is drawn as "auto"`);
    }
    if (DEBUG && changed.has('placement') && !PLACEMENTS.includes(this.placement)) {
      report(this, 'POP-37', `placement "${String(this.placement)}" is not one of ${PLACEMENTS.join(', ')}; the popover is placed as "${DEFAULT_PLACEMENT}"`);
    }
    if (DEBUG && changed.has('compactPresentation') && !COMPACT_PRESENTATIONS.includes(this.compactPresentation)) {
      report(this, 'POP-43', `compact-presentation "${String(this.compactPresentation)}" is not one of ${COMPACT_PRESENTATIONS.join(', ')}; the popover is a sheet in a compact window`);
    }
    if (DEBUG && changed.has('width') && !WIDTHS.includes(this.width)) report(this, 'POP-37', `width "${String(this.width)}" is not one of ${WIDTHS.join(', ')}; the popover is as wide as its content`);
    if (DEBUG && changed.has('initialFocus') && !INITIAL_FOCUS.includes(this.initialFocus)) {
      report(this, 'POP-37', `initial-focus "${String(this.initialFocus)}" is not one of ${INITIAL_FOCUS.join(', ')}; focus moves into the popover`);
    }
    if (changed.has('trigger')) {
      const list: unknown[] = Array.isArray(this.trigger) ? this.trigger : [];
      const unknown = list.filter((each) => !TRIGGERS.includes(each as TanreiPopoverTrigger));
      if (DEBUG && unknown.length) report(this, 'POP-37', `trigger ${unknown.map((each) => JSON.stringify(String(each))).join(', ')} is not one of ${TRIGGERS.join(', ')}; it is ignored`);
      if (DEBUG && !list.some((each) => TRIGGERS.includes(each as TanreiPopoverTrigger))) report(this, 'POP-37', `trigger names none of ${TRIGGERS.join(', ')}; the popover opens on a press`);
    }
    for (const [prop, attribute, token] of [
      ['showDelay', 'show-delay', 'comp.popover.motion.show-delay'],
      ['hideDelay', 'hide-delay', 'comp.popover.motion.hide-delay'],
    ] as const) {
      const value: unknown = this[prop];
      if (DEBUG && changed.has(prop) && value !== null && value !== undefined && !usableLength(value)) {
        report(this, 'POP-51', `${attribute} ${JSON.stringify(String(value))} is not a number of milliseconds of 0 or more; ${token} is waited instead`);
      }
    }
    const offset: unknown = this.offset;
    if (changed.has('offset') && offset !== null && offset !== undefined && !usableLength(offset)) {
      const why = typeof offset === 'number' && Number.isFinite(offset) ? 'is negative' : 'is not a finite number';
      if (DEBUG) report(this, 'POP-4', `offset ${JSON.stringify(String(offset))} ${why}; comp.popover.offset is used in its place`);
    }
    const cross: unknown = this.crossOffset;
    if (DEBUG && changed.has('crossOffset') && cross !== null && cross !== undefined && !Number.isFinite(cross)) {
      report(this, 'POP-4', `cross-offset ${JSON.stringify(String(cross))} is not a finite number; 0 is used in its place`);
    }
    if ((changed.has('closable') || changed.has('closeLabel')) && this.closable && !this.words.get('closeLabel', this.closeLabel)) {
      this.words.missing('closeLabel', DEBUG && { id: 'POP-13', effect: 'the close button has no accessible name' });
    }
    if (DEBUG && changed.has('open') && this.open && !this.headline.trim() && !this.label.trim() && !this.empty && !namedByProduct(this)) {
      report(this, 'POP-29', 'headline and label are both empty, so the dialog has no accessible name; give it a headline, or a label where it draws none');
    }
  }

  protected override render() {
    const headline = this.headline.trim() ? this.headline : '';
    const header = !!headline || this.closable;
    // POP-28: a dialog named by the headline, or by label where it draws none — not modal beside its anchor, modal as a
    // sheet (POP-40).
    const name = headline || this.label.trim();
    const focus = (event: FocusEvent) => syncFocusStyle(this, event.currentTarget as HTMLElement);
    const parts = html`
      <div class="clip" data-tanrei-shape @focus=${focus} @wheel=${containedWheel}>
        ${header
          ? html`<div part="header" class=${classMap({ header: true, closable: this.closable, last: !this.hasContent && !this.hasActions })}>
              ${headline ? html`<h2 part="headline" class="headline">${headline}</h2>` : nothing}
              ${this.closable
                ? html`<span class="close-box"
                    ><tanrei-button part="close-button" class="close" size=${this.closeSize} label=${this.words.get('closeLabel', this.closeLabel)} @click=${this.onCloseClick}><span slot="icon">close</span></tanrei-button></span
                  >`
                : nothing}
              <div part="divider" class="divider below-header" aria-hidden="true"></div>
            </div>`
          : nothing}
        <div class=${classMap({ middle: true, empty: !this.hasContent })}>
          <div
            part="content"
            class=${classMap({ content: true, top: !header, bottom: !this.hasActions, empty: !this.hasContent })}
            data-tanrei-shape
            @scroll=${this.onScroll}
            @focus=${focus}
            @wheel=${containedWheel}
          >
            <div class="inner"><slot @slotchange=${() => this.#onResize()}></slot></div>
          </div>
          <span class="focus" data-tanrei-shape></span>
        </div>
        <div class="footer" ?hidden=${!this.hasActions}>
          <div part="divider" class="divider above-actions" aria-hidden="true"></div>
          <div part="actions" class="actions"><slot name="actions-first"></slot><slot name="actions-between"></slot><slot name="actions-last"></slot></div>
        </div>
      </div>
      <span class="focus whole" data-tanrei-shape></span>
    `;
    // POP-39: the resolved compact.window-width, which the script matches the window against.
    // POP-45, POP-48: the show and hide delays the tokens resolve to, read by the script.
    const probe = html`<span class="probe" aria-hidden="true"></span><span class="timing" aria-hidden="true"></span>`;
    if (this.sheet) {
      // POP-39, POP-40: the bottom sheet's appearance — a native modal <dialog> over the bottom sheet's scrim. It is the
      // surface that appears (POP-41, MOT-4): settling leaves its slide alone, as a dialog's and a bottom sheet's.
      return html`${probe}
        <dialog
          part="container"
          class="container sheet"
          data-tanrei-appear
          role="dialog"
          aria-modal="true"
          ${delegatedAria(this, { 'aria-label': name })}
          tabindex="-1"
          data-tanrei-shape
          @focus=${focus}
          @keydown=${this.onSheetKeyDown}
          @cancel=${this.onSheetCancel}
          @pointerdown=${this.onSheetPointerDown}
          @click=${this.onSheetClick}
        >
          ${parts}<span class="width" aria-hidden="true"></span>
        </dialog>`;
    }
    // POP-19: a value the popover does not define moves focus in (POP-37).
    return html`${probe}
      <div class="surface" popover=${this.inline ? nothing : 'manual'} role="none">
        <div class="motion" data-tanrei-appear>
          <span part="arrow" class="arrow" aria-hidden="true"></span>
          <div part="container" class="container" role="dialog" ${delegatedAria(this, { 'aria-label': name })} tabindex="-1" data-tanrei-shape @focus=${focus}>${parts}<span class="width" aria-hidden="true"></span></div>
        </div>
        <span class="shade" aria-hidden="true"></span>
        ${DIRECTION_PROBE}
        ${shadeFilter(this.anchored.layers)}
      </div>
    `;
  }
}

// POP-44: the product's ARIA on the host is its dialog's (src/primitives/delegated-aria.ts).
delegatesAria(TanreiPopover, { sentence: 'POP-44' });
if (!customElements.get('tanrei-popover')) customElements.define('tanrei-popover', TanreiPopover);

declare global {
  interface HTMLElementTagNameMap {
    'tanrei-popover': TanreiPopover;
  }
}
