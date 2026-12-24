import { type PropertyDeclarations, type PropertyValues, html, nothing } from 'lit';
import { hiddenHost } from '../../primitives/hidden.js';
import {
  AppearController,
  AvailabilityController,
  FollowController,
  SHORTCUT_UPDATE,
  type ShadowLayer,
  SystemWatchController,
  anchorGone,
  cssZoom,
  choiceAttribute as choiceConverter,
  chordsConverter,
  chordsOf,
  compChoice,
  crossOffsetAttribute as crossNumeric,
  findInteractive,
  numericAttribute as numeric,
  registerOverlay,
  report,
  shadeFilter,
  shadeOn,
  shadowLayers,
  styleQueries,
  swallowRelease,
  readTogether,
  usableLength as usable,
  ariaAttribute,
  asComponent,
} from '../../primitives/index.js';
// TIP-27: a plain tooltip draws its shortcut with the keyboard shortcut, which the tooltip defines wherever it is imported.
import '../keyboard-shortcut/keyboard-shortcut.js';
import type { TanreiKeyboardShortcut } from '../keyboard-shortcut/keyboard-shortcut.js';
import { ARROW_PROPERTY, CHOICE, INVERSE_PROPERTY, styles } from './tooltip.styles.js';
import { PLACEMENTS, type TanreiTooltipPlacement, type TooltipArrow, type TooltipSide, placeTooltip } from './tooltip-placement.js';
import { TanreiElement } from '../../primitives/element.js';
import { DEBUG } from '../../primitives/debug.js';
import { DocumentPointerMoves } from '../../primitives/document-pointer-moves.js';

export { type TanreiTooltipPlacement, type TooltipArrow, type TooltipBox, type TooltipPlace, type TooltipSide, placeTooltip } from './tooltip-placement.js';

/** Plain: one short phrase, by default on the inverse surface. Rich: an optional title and a few sentences, by default on a raised surface. */
export type TanreiTooltipVariant = 'plain' | 'rich';
/** What `toggle` carries: the new value of `open`. */
export interface TanreiTooltipToggleDetail {
  open: boolean;
}

/**
 * TIP-9, TIP-20, TIP-22: the edges of the container that hold its place, as the window has them. Along the side it
 * stands on, the edge it is aligned by: above or below the anchor its start or end edge (right to left, its right or left
 * one), beside it its top or bottom edge. Across that side, the edge that faces the anchor. Centred along the side, no
 * edge holds its place: its left or top edge. `side` is the side it was given, flipped or not; its alignment never flips.
 */
function heldEdges(side: TooltipSide, placement: TanreiTooltipPlacement, rtl: boolean): { x: 'left' | 'right'; y: 'top' | 'bottom' } {
  const aligned = placement.split('-')[1];
  if (side === 'top' || side === 'bottom') {
    // Its start edge is its left one left to right; centred, its left one in either direction.
    const left = aligned === 'start' || aligned === 'end' ? (aligned === 'start') !== rtl : true;
    return { x: left ? 'left' : 'right', y: side === 'top' ? 'bottom' : 'top' };
  }
  return { x: side === 'left' ? 'right' : 'left', y: aligned === 'bottom' ? 'bottom' : 'top' };
}

/** TIP-17: each prop, its attribute and the token it falls back to. */
const WAITS = [
  { prop: 'showDelay', attribute: 'show-delay', token: 'comp.tooltip.motion.show-delay' },
  { prop: 'hideDelay', attribute: 'hide-delay', token: 'comp.tooltip.motion.hide-delay' },
  { prop: 'touchTimeout', attribute: 'touch-timeout', token: 'comp.tooltip.timeout.touch' },
] as const;

/**
 * TIP-22, TIP-24, TIP-25, TIP-26: the props a shown tooltip is placed again for at once, in the task of the update that
 * changed them (TIP-22: "at once, without a motion") — what the placement is made from: its side and alignment and the
 * offsets, which the follow loop does not compare, and whether an arrow is drawn, the form and the look the arrow's
 * elevation is drawn in, which it compares only in a frame's check after the update.
 */
const PLACED_AT_ONCE = ['placement', 'offset', 'crossOffset', 'arrow', 'inverse', 'variant'] as const;

/** TIP-27: the element that takes focus inside `element`: itself, or the native control a component draws in its shadow root. */
function focusableOf(element: Element): Element {
  for (let current = element; ; ) {
    const inner = [...(current.shadowRoot?.children ?? [])].map((child) => findInteractive(child)).find((found) => found !== null);
    if (!inner) return current;
    current = inner;
  }
}

/**
 * TIP-27: the element on the way from `element` to the control `focusableOf` finds that has not drawn its shadow tree
 * yet — a Tanrei element before its first update, which draws its native control — or null when the way is drawn.
 * Markup inserted whole (`innerHTML`) upgrades the tooltip and runs its first update before its anchor has drawn: the
 * control is not there to be found until then.
 */
function undrawnOn(element: Element): (Element & { updateComplete: Promise<unknown> }) | null {
  for (let current: Element | undefined = element; current; ) {
    const drawn = current as Element & { hasUpdated?: boolean; updateComplete?: Promise<unknown> };
    if (drawn.updateComplete && drawn.hasUpdated === false) return drawn as Element & { updateComplete: Promise<unknown> };
    current = [...(current.shadowRoot?.children ?? [])].map((child) => findInteractive(child)).find((found) => found !== null) ?? undefined;
  }
  return null;
}

/** TIP-8: the tooltip showing in this window, if any — at most one. */
let showing: TanreiTooltip | null = null;
/** TIP-28: the tooltip still fading out after the pointer or the focus left its anchor, if any. */
let fading: TanreiTooltip | null = null;
/** TIP-28: whether tooltips are warm in this window — one closed, a moment ago, because the pointer or the focus left its anchor. */
let warm = false;
let warmTimer: ReturnType<typeof setTimeout> | undefined;

/** TIP-28: the next tooltip of this window, for `duration` ms, appears at once and whole. */
function warmFor(duration: number) {
  clearTimeout(warmTimer);
  warm = duration > 0;
  if (warm) warmTimer = setTimeout(() => (warm = false), duration);
}

/**
 * Describes an element in a few words when a person points at it, focuses it with the keyboard or long-presses it,
 * without taking focus or blocking anything.
 *
 * Contract: specs/tooltip.spec.json. Wraps its anchor (the default slot). The drawn tooltip is a `popover="manual"`
 * element in the shadow root, in the top layer — above an open modal `<dialog>` — placed against the anchor by script:
 * on the side and with the alignment `placement` names, `offset` away and moved along the side by `crossOffset`, flipped
 * to the opposite side, shifted along it and, in a window smaller than itself, held inside it; it keeps the side it is on
 * while that side has room, follows the anchor while open and closes when nothing of the anchor can be seen. It is a
 * read overlay: it never takes focus and holds nothing focusable.
 *
 * It opens after a fine pointer rests on the anchor for the show delay (at once while tooltips are warm: another is open
 * or fading, or one closed a moment ago), at once on keyboard focus, and on a touch long-press; it stays while the pointer
 * is over the anchor, the gap between the anchor and the tooltip, or the tooltip, or the anchor has keyboard focus, and
 * closes on Escape, an activation of the anchor, a press on it, the hide delay after the pointer left, or the touch
 * timeout after the finger lifted. The show delay, hide delay and touch timeout are `showDelay`, `hideDelay` and
 * `touchTimeout` in milliseconds (0 is at once), or the tokens `motion.show-delay`, `motion.hide-delay` and
 * `timeout.touch` while unset. Opening and closing by itself fires `toggle`; setting `open` does not.
 *
 * It comes out of the anchor's side as every surface appears (`sys.motion.appear.*`: a fade and a growth from 0.96
 * under the default system), grown from the middle of the edge that faces the anchor, over `motion.enter-duration` and
 * `-easing`, and goes back the same way over `motion.exit-duration` and `-easing`; a motion that is interrupted turns
 * round from where it is, a warm tooltip appears whole at once, one mounted open before the page's first paint is there
 * without its motion, and where motion is reduced it cross-fades over `sys.motion.role.reduced`. Its place is never
 * animated.
 *
 * `arrow` draws a triangle that points at the anchor, one shape with the container; `inverse` draws it in the opposite
 * scheme's colors (true) or on a surface of the scheme (false). Left unset, each takes the system's choice:
 * `--tanrei-comp-tooltip-arrow-visible` (off in the default system) and its form's `-plain-container-inverse` (on) or
 * `-rich-container-inverse` (off). `shortcut` writes the keys of the anchor's command after a plain tooltip's text and
 * gives them to the anchor as `aria-keyshortcuts`.
 *
 * Unless `noDescribe` (the attribute `no-describe`), the text — after the title, for a
 * rich tooltip — is the anchor's `aria-description`, set on the first focusable element slotted in (a Tanrei component
 * forwards it from its host to its native element), whether or not the tooltip is open.
 *
 * Every visual value comes from `--tanrei-comp-tooltip-*` tokens.
 *
 * @tag tanrei-tooltip
 * @slot - The anchor: the element the tooltip describes.
 * @csspart container - The drawn tooltip: its color, corners, elevation and padding.
 * @csspart arrow - The triangle that points at the anchor, while one is drawn.
 * @csspart title - The heading of a rich tooltip.
 * @csspart supporting-text - The description.
 * @csspart shortcut - The `<tanrei-keyboard-shortcut>` that writes a plain tooltip's shortcut after its text.
 * @fires {CustomEvent<TanreiTooltipToggleDetail>} toggle - The tooltip opened or closed by itself (hover, focus, long-press, Escape, the touch timeout, another tooltip opening): `detail.open` (and the element's `open`) is the new value.
 */
export class TanreiTooltip extends TanreiElement {
  private readonly availability = new AvailabilityController(this, 'tooltip');
  static override styles = [styles, hiddenHost];

  static override properties: PropertyDeclarations = {
    variant: { type: String, reflect: true },
    text: { type: String },
    headline: { type: String },
    shortcut: { converter: chordsConverter },
    placement: { type: String, reflect: true },
    offset: { converter: numeric },
    crossOffset: { attribute: 'cross-offset', converter: crossNumeric },
    arrow: { reflect: true, converter: choiceConverter },
    inverse: { reflect: true, converter: choiceConverter },
    // The spec's `describes`, which defaults to true, is its inverse here, `noDescribe`: an HTML boolean attribute cannot
    // default to true, and the property has the attribute's name (the spec's web notes).
    noDescribe: { type: Boolean, attribute: 'no-describe', reflect: true },
    open: { type: Boolean, reflect: true },
    showDelay: { attribute: 'show-delay', converter: numeric },
    hideDelay: { attribute: 'hide-delay', converter: numeric },
    touchTimeout: { attribute: 'touch-timeout', converter: numeric },
    inline: { type: Boolean, reflect: true },
    layers: { state: true },
    confirming: { attribute: false },
  };

  /** Plain is one short phrase, by default on the inverse surface; rich an optional title and a few sentences, by default on a raised surface. */
  variant: TanreiTooltipVariant = 'plain';

  /** The description. Required. */
  text = '';

  /** A heading for a rich tooltip (the spec's `title`); a plain one ignores it. */
  headline = '';

  /**
   * The keyboard shortcut of the anchor's command, in the keyboard shortcut's key names: one chord per string, pressed
   * in order (`["mod+b"]`); the attribute holds the chords separated by spaces. A plain tooltip writes it after its text
   * for the keyboard the person uses and gives it to the anchor as `aria-keyshortcuts`; a rich one ignores it. It does
   * not make the keys work.
   */
  shortcut: string[] = [];

  /**
   * Where it prefers to stand: a side of the anchor (`top`, `bottom`, `start`, `end`), alone to centre it there or with
   * the edge it lines up with (`top-start`, `end-bottom`), or `auto` for the first side with room. It flips to the
   * opposite side when that one has no room, keeping the alignment.
   */
  placement: TanreiTooltipPlacement = 'top';

  /** The distance from the anchor's edge, in CSS pixels; 0 lets them touch. Null takes `offset`, the token. */
  offset: number | null = null;

  /**
   * How far it moves along the side it stands on, in CSS pixels: positive towards the end above or below the anchor,
   * towards the bottom beside it. It never moves the tooltip off the anchor's side. The attribute is `cross-offset`.
   */
  crossOffset = 0;

  /**
   * Whether it draws an arrow that points at the anchor. Null, the default, takes the system's choice
   * (`arrow.visible`, off in the default system). The attribute: absent is null, `arrow` is true, `arrow="false"` is false.
   */
  arrow: boolean | null = null;

  /**
   * Whether it is drawn inverse — in the opposite scheme's colors. False draws it on a surface of the scheme; null, the
   * default, takes its form's choice (`plain.container.inverse`, on in the default system, or `rich.container.inverse`,
   * off). The attribute: absent is null, `inverse` is true, `inverse="false"` is false. Colors and elevation only.
   */
  inverse: boolean | null = null;

  /** Keeps the text from being the anchor's accessible description: set it when the text repeats the anchor's name. False (the default): the text describes the anchor. */
  noDescribe = false;

  /** Whether the tooltip is showing. It opens and closes itself and fires `toggle`; set it to show a tooltip on your own. */
  open = false;

  /**
   * A confirmation its host shows for a moment (a copy button's "Copied", CPY-18): opened and closed by `open` alone —
   * hover, focus, a long press, an activation and leaving the anchor neither open it nor close it — still closed by
   * Escape and by another tooltip that opens, and kept from assistive technology, because the host announces the same
   * words itself. Internal between Tanrei elements.
   * @internal
   */
  confirming = false;

  /**
   * How long, in ms, a fine pointer rests on the anchor before it opens; 0 opens it at once. Null takes
   * `motion.show-delay`. Hover alone: keyboard focus still opens it at once. Not scaled by the motion dial.
   */
  showDelay: number | null = null;

  /**
   * How long, in ms, it waits after the pointer has left the anchor, the gap and the tooltip; 0 closes it at once. Null
   * takes `motion.hide-delay`. It stays hoverable at 0, because the gap counts as hover.
   */
  hideDelay: number | null = null;

  /**
   * How long, in ms, a tooltip opened by a long-press stays after the finger lifts; 0 closes it as the finger lifts. Null
   * takes `timeout.touch`.
   */
  touchTimeout: number | null = null;

  /**
   * For tests and documentation: draws the open container in place — inside its positioned ancestor, which stands for
   * the window — not in the top layer. It then answers no Escape and no press elsewhere, closes only when its anchor is
   * removed or hidden, and, in a window of its own, neither closes another tooltip nor is closed by one (TIP-8): a page
   * can show several open as pictures.
   */
  inline = false;

  private hovering = false;
  /**
   * TIP-1: the document's pointer moves, followed while the anchor is hovered, to see the pointer leave where the
   * browser sends no pointerleave — by the one listener `DocumentPointerMoves` keeps, never one added and taken off
   * from one hover to the next (WebKit on Linux restyles the whole document for that).
   */
  private readonly moves = new DocumentPointerMoves(this, (event) => this.onPointerMove(event));
  /**
   * TIP-3: how a touch long-press ends — the window's `pointerup` or `pointercancel` — heard from the long-press until it
   * ends by the one pair of listeners `DocumentPointerMoves` keeps from the first connection, never a pair added at each
   * long-press and taken off as it ends (a `pointerup` or `pointercancel` listener added to the window or the document
   * or taken off it cost 6–12 ms each in WebKit on Linux). It follows no move. Heard at the window, in the capture
   * phase, the end comes sooner than it did at the document, and nothing it is read with has changed by then: the
   * touch timeout starts from the finger's lift, whatever handles the release after it.
   */
  private readonly touchEnd = new DocumentPointerMoves(this, null, (event) => this.onTouchEnd(event));
  private keyboard = false;
  /** TIP-4, TIP-6: closed by Escape, an activation or a press on it: it stays closed until the pointer comes back or focus does. */
  private dismissed = false;
  /** TIP-28: it is closing because the pointer or the focus left its anchor, which keeps tooltips warm. */
  private left = false;
  /** TIP-28: it opened by itself while tooltips were warm, so it appears whole — noted as it opens, before the other one goes. */
  private tookOver = false;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;
  private touchTimer: ReturnType<typeof setTimeout> | undefined;
  private touchShown = false;
  private shown = false;
  /** Counts the times it was told to show or hide: a presentation asked for by one is not made after the next. */
  private presenting = 0;
  private lastLayout = '';
  /** TIP-9: the side it stands on, kept while that side has room; and the placement and direction it was taken for. */
  private side: TooltipSide | null = null;
  private placedFor = '';
  /** TIP-25: the elevation's layers, drawn round the container and its arrow as one shape; and what they were read from. */
  private layers: ShadowLayer[] = [];
  private shade = '';
  private systemWatch: SystemWatchController | undefined;
  /** The element this tooltip put `aria-description` on, and what it wrote. */
  private described: { element: Element; text: string } | null = null;
  /** TIP-27: the anchor's element whose first update the tooltip waits for before it reads the anchor (`undrawnOn`). */
  private awaitedAnchor: Element | null = null;
  /** TIP-27: the element this tooltip put `aria-keyshortcuts` on, and what it wrote. */
  private keyed: { element: Element; keys: string } | null = null;
  private unregister: (() => void) | null = null;
  /** TIP-15, TIP-28, TIP-29: its appearance — opened and closed, turned round, made at once (src/primitives/motion.ts). */
  private readonly appear = new AppearController(this, { motion: () => this.motion });

  constructor() {
    super();
    this.addEventListener('pointerenter', this.onPointerEnter);
    this.addEventListener('pointerleave', this.onPointerLeave);
    this.addEventListener('focusin', this.onFocusIn);
    this.addEventListener('focusout', this.onFocusOut);
    this.addEventListener('click', this.onActivate);
    this.addEventListener('keydown', this.onKeyDown);
    this.addEventListener('contextmenu', this.onContextMenu);
  }

  protected override createRenderRoot() {
    const root = super.createRenderRoot();
    // TIP-27: the keys it writes changed without it (the keyboard convention of an ancestor): the anchor's shortcut follows.
    root.addEventListener(SHORTCUT_UPDATE, () => this.sync());
    return root;
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.unregister?.();
    this.unregister = null;
    this.hovering = false;
    this.left = false;
    this.clearTimers();
    this.stopFollowing();
    if (showing === this) showing = null;
    if (fading === this) fading = null;
    this.shown = false;
    this.side = null;
    this.surface?.classList.remove('open', 'in-place');
    this.describe(null);
    this.key(null, null);
  }

  override connectedCallback() {
    super.connectedCallback();
    // POP-24: what it describes is what opened it; a popover that closes takes the tooltips of its controls with it, at
    // once — each closing by itself, as when another tooltip opens (src/primitives/dismiss.ts).
    this.unregister = registerOverlay(this, { openers: () => [this.anchor], open: () => this.open, close: () => this.giveWay() });
    if (this.hasUpdated) this.sync();
  }

  /** The placed box: the popover in the top layer. It is never transformed, so its box is the tooltip's at rest (TIP-15). */
  private get surface(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.surface') ?? null;
  }

  /** TIP-15: what fades, grows and travels: the container and its arrow, inside the placed box. */
  private get motion(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.motion') ?? null;
  }

  /** The anchor: the first element slotted in. */
  private get anchor(): Element | null {
    const slot = this.renderRoot?.querySelector('slot');
    return slot?.assignedElements({ flatten: true })[0] ?? null;
  }

  private get hasText(): boolean {
    return this.text.trim() !== '';
  }

  /** TIP-27: the chords a plain tooltip draws; a rich one draws none. */
  private get keys(): string[] {
    return this.variant === 'rich' ? [] : chordsOf(this.shortcut).filter((chord) => chord.trim() !== '');
  }

  /**
   * @internal Whether it is drawn inverse right now (TIP-26): `inverse` when it is true or false, else its form's choice
   * as the cascade gives it at this moment — never cached, and an unknown name is the first value (off).
   */
  get drawnInverse(): boolean {
    return compChoice(this, INVERSE_PROPERTY, CHOICE) === 'on';
  }

  /** TIP-25: whether an arrow is asked for right now: `arrow` when it is true or false, else the system's choice. */
  private get wantsArrow(): boolean {
    return compChoice(this, ARROW_PROPERTY, CHOICE) === 'on';
  }

  /** TIP-1, TIP-3, TIP-28: the show and hide delays, the touch timeout and the warm time, in ms, as the tokens resolve now. */
  private tokenTiming() {
    const probe = this.renderRoot?.querySelector('.timing');
    if (!probe) return { show: 0, hide: 0, touch: 0, warm: 0 };
    const style = getComputedStyle(probe);
    const ms = (value: string) => (Number.parseFloat(value) || 0) * 1000;
    return { show: ms(style.transitionDelay), hide: ms(style.transitionDuration), touch: ms(style.animationDuration), warm: ms(style.animationDelay) };
  }

  /**
   * TIP-17, TIP-18: the waits, in ms, read as each one starts (a change mid-wait applies the next time): a usable prop as
   * given, the token otherwise.
   */
  private timing() {
    const tokens = this.tokenTiming();
    return {
      show: usable(this.showDelay) ? this.showDelay : tokens.show,
      hide: usable(this.hideDelay) ? this.hideDelay : tokens.hide,
      touch: usable(this.touchTimeout) ? this.touchTimeout : tokens.touch,
    };
  }

  private clearTimers() {
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    clearTimeout(this.touchTimer);
  }

  /** TIP-7: opens or closes by itself, and says so. */
  private setBySelf(open: boolean) {
    if (open && (!this.hasText || this.confirming)) return;
    if (this.open === open) return;
    if (open) this.tookOver = this.takesOver;
    // TIP-8: the other tooltip closes first, at once — one in its window: drawn in place, it is in a window of its own.
    if (open && !this.inline && showing && showing !== this) showing.giveWay();
    this.open = open;
    this.dispatchEvent(new CustomEvent<TanreiTooltipToggleDetail>('toggle', { detail: { open } }));
  }

  /** TIP-28: closes because the pointer or the keyboard focus left the anchor: the next tooltip finds this window warm. */
  private leave() {
    if (!this.open || this.confirming) return;
    this.left = true;
    this.setBySelf(false);
  }

  /** @internal TIP-8, TIP-28: another tooltip opened; this one disappears at once, without its motion. */
  giveWay() {
    this.clearTimers();
    this.left = false;
    this.setBySelf(false);
    this.hide(false);
  }

  /**
   * TIP-8, TIP-28: whether this tooltip takes over from another — one is open, one is still fading out after its anchor
   * was left, or one closed that way within the warm time. It then waits for no show delay and makes no motion.
   */
  private get takesOver(): boolean {
    if (this.inline) return false;
    return (showing !== null && showing !== this) || (fading !== null && fading !== this) || warm;
  }

  // ── Pointer (TIP-1, TIP-5, TIP-6) ─────────────────────────────────────────────────────────────────────────────────

  private readonly onPointerEnter = (event: PointerEvent) => {
    // A second enter without a leave (a browser re-sending boundary events) is the same hover (TIP-6).
    if (event.pointerType === 'touch' || this.hovering) return;
    this.hovering = true;
    this.dismissed = false;
    this.moves.follow(true);
    clearTimeout(this.hideTimer);
    if (this.open) return;
    // TIP-8, TIP-28: a person already reading tooltips gets this one at once.
    if (this.takesOver) {
      this.setBySelf(true);
      return;
    }
    clearTimeout(this.showTimer);
    const { show } = this.timing();
    if (show === 0) {
      this.setBySelf(true);
      return;
    }
    this.showTimer = setTimeout(() => {
      if (this.hovering && !this.dismissed) this.setBySelf(true);
    }, show);
  };

  /**
   * TIP-1: whether a point (viewport coordinates) is in the gap between the anchor and the shown container — as deep as
   * the space between them (the offset, and the arrow's height while one is drawn), as wide as the container along that
   * side. Measured, not drawn, so it takes no press. A tooltip that is closed or leaving has none (TIP-29).
   */
  private inGap(x: number, y: number): boolean {
    const surface = this.surface;
    if (!surface || !this.shown) return false;
    const a = (this.anchor ?? this).getBoundingClientRect();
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

  /**
   * The pointer moved somewhere that is not the anchor, the gap or the tooltip: it left, even if the browser sent no
   * pointerleave.
   */
  private readonly onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' && !event.composedPath().includes(this)) this.onPointerLeave(event);
  };

  private readonly onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    // TIP-1: in the gap it is still hovering; the pointer-move listener stays to see it leave the gap.
    if (this.hovering && this.inGap(event.clientX, event.clientY)) return;
    this.moves.follow(false);
    if (!this.hovering) return;
    this.hovering = false;
    clearTimeout(this.showTimer);
    if (!this.open || this.keyboard || this.touchShown) return;
    clearTimeout(this.hideTimer);
    const { hide } = this.timing();
    if (hide === 0) {
      this.leave();
      return;
    }
    this.hideTimer = setTimeout(() => {
      if (!this.hovering && !this.keyboard) this.leave();
    }, hide);
  };

  /** TIP-6: an activation of the anchor closes the tooltip, which stays closed until the pointer comes back. */
  private readonly onActivate = (event: MouseEvent) => {
    if (this.confirming || (this.surface && event.composedPath().includes(this.surface))) return;
    this.dismiss();
  };

  /** TIP-4, TIP-6, TIP-13: closed on purpose. TIP-28: the person is done with tooltips, so the next one waits and moves as a first one does. */
  private dismiss() {
    this.dismissed = true;
    this.clearTimers();
    if (this.open) warmFor(0);
    this.setBySelf(false);
  }

  // ── Keyboard (TIP-2, TIP-4) ───────────────────────────────────────────────────────────────────────────────────────

  private readonly onFocusIn = (event: FocusEvent) => {
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
    this.keyboard = true;
    this.dismissed = false;
    this.clearTimers();
    this.setBySelf(true);
  };

  private readonly onFocusOut = (event: FocusEvent) => {
    const to = event.relatedTarget as Node | null;
    if (to && (this.contains(to) || this.renderRoot.contains(to))) return;
    this.keyboard = false;
    if (!this.hovering && !this.touchShown) {
      clearTimeout(this.showTimer);
      this.leave();
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if ((event.key === 'Enter' || event.key === ' ') && !this.confirming) this.dismiss();
  };

  /** TIP-4: Escape closes an open tooltip without moving focus, and goes no further (an enclosing dialog stays open). */
  private readonly onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.dismiss();
  };

  // ── Touch (TIP-3) ─────────────────────────────────────────────────────────────────────────────────────────────────

  /** A touch long-press is the platform's `contextmenu`: the tooltip opens instead of a menu, and the anchor is not activated. */
  private readonly onContextMenu = (event: MouseEvent) => {
    if ((event as PointerEvent).pointerType !== 'touch' || !this.hasText || this.confirming) return;
    event.preventDefault();
    this.clearTimers();
    this.dismissed = false;
    this.touchShown = true;
    this.setBySelf(true);
    this.touchEnd.follow(true);
  };

  /** The finger lifted: it stays for the touch timeout (TIP-17: 0 closes it now, having shown for the whole press). */
  private readonly onTouchEnd = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return;
    this.touchEnd.follow(false);
    clearTimeout(this.touchTimer);
    const close = () => {
      this.touchShown = false;
      if (!this.keyboard && !this.hovering) this.setBySelf(false);
    };
    const { touch } = this.timing();
    if (touch === 0) close();
    else this.touchTimer = setTimeout(close, touch);
  };

  /** TIP-3, TIP-13: a touch anywhere else closes it sooner; a press on the tooltip closes it and goes no further. */
  private readonly onDocumentPress = (event: PointerEvent) => {
    const path = event.composedPath();
    if (this.surface && path.includes(this.surface)) {
      event.preventDefault();
      event.stopPropagation();
      this.touchShown = false;
      // TIP-13, TIP-29: a leaving tooltip takes no pointer, so the rest of this press would end on what lies under it.
      swallowRelease();
      this.dismiss();
      return;
    }
    if (event.pointerType === 'touch' && this.touchShown && !path.includes(this)) {
      this.touchShown = false;
      this.dismiss();
    }
  };


  /** TIP-13: nothing of a press on the tooltip reaches what lies under it, nor the tooltip's ancestors. */
  private readonly swallow = (event: Event) => {
    event.stopPropagation();
    if (event.type === 'click' || event.type === 'mousedown') event.preventDefault();
  };

  // ── Presentation (TIP-9, TIP-13, TIP-15, TIP-22 to TIP-29) ────────────────────────────────────────────────────────

  /**
   * TIP-9: the window the container is kept in, in the window's pixels: the browser's, or, in place (`inline`), the
   * padding box of the positioned ancestor that stands for it, where the container's `top` and `left` are counted from.
   */
  private frame(surface: HTMLElement): { x: number; y: number; width: number; height: number } {
    const root = document.documentElement;
    if (!this.inline) return { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight };
    const parent = (surface.offsetParent as HTMLElement | null) ?? root;
    const box = parent.getBoundingClientRect();
    // Its client lengths are in its own pixels (`cssZoom()`).
    const zoom = cssZoom(parent);
    return { x: box.x + parent.clientLeft * zoom, y: box.y + parent.clientTop * zoom, width: parent.clientWidth * zoom, height: parent.clientHeight * zoom };
  }

  /**
   * TIP-9: the box the container's edges are counted from, in the window's pixels. It is the window's (`frame()`), but in
   * place with no positioned ancestor: `offsetParent` then says `body`, whose box keeps the container, while the browser
   * counts its edges from the initial containing block — as large as the browser's window, at the start of the page.
   */
  private origin(surface: HTMLElement, frame: { x: number; y: number; width: number; height: number }) {
    const parent = surface.offsetParent;
    if (!this.inline || (parent && parent !== document.body)) return frame;
    if (parent) {
      const { position, transform } = getComputedStyle(parent);
      if (position !== 'static' || transform !== 'none') return frame;
    }
    const root = document.documentElement;
    return { x: -window.scrollX, y: -window.scrollY, width: root.clientWidth, height: root.clientHeight };
  }

  /** TIP-9: places the container against the anchor, in the coordinates of its window; closes when the anchor has gone. */
  private place() {
    const surface = this.surface;
    const motion = this.motion;
    const container = this.renderRoot?.querySelector<HTMLElement>('.bubble');
    if (!surface || !motion || !container || !this.shown) return;
    const element = this.anchor ?? this;
    const box = element.getBoundingClientRect();
    const frame = this.frame(surface);
    const viewport = { width: frame.width, height: frame.height };
    // In the window's coordinates, or in place in those of the box that stands for it.
    const anchor = { x: box.x - frame.x, y: box.y - frame.y, width: box.width, height: box.height };
    // Removed, hidden (display: none, visibility: hidden, a closed <details>) or out of sight (src/primitives/placement.ts);
    // in place, removed or hidden only: it is in a window of its own, which the browser's window does not scroll away.
    const hidden = typeof element.checkVisibility === 'function' && !element.checkVisibility({ visibilityProperty: true });
    const gone = !this.isConnected || (this.inline ? !element.isConnected || hidden : anchorGone(element, box, viewport));
    if (gone) {
      this.clearTimers();
      this.setBySelf(false);
      return;
    }
    const style = getComputedStyle(surface);
    // In the window's pixels: under an ancestor's zoom, which reaches the top layer, what is read from the surface's
    // style is turned into them and what is written on it back into its own (`cssZoom()`, src/primitives/layout-scale.ts).
    const zoom = cssZoom(surface);
    const own = (value: number) => `${value / zoom}px`;
    const px = (value: string) => (Number.parseFloat(value) || 0) * zoom;
    const margin = px(style.scrollMarginBlockEnd);
    // Its drawn size, not `offsetWidth` / `offsetHeight`: those are rounded to whole pixels, which puts the centre up to
    // half a pixel off the anchor's (the surface is never transformed, so this is its layout box, whatever its motion).
    const drawn = surface.getBoundingClientRect();
    const size = { width: drawn.width, height: drawn.height };
    const rtl = getComputedStyle(this).direction === 'rtl';
    const placement = PLACEMENTS.includes(this.placement) ? this.placement : 'top';
    // TIP-19, TIP-22: another placement or direction is another place, taken at once: the side it was on says nothing.
    if (this.placedFor !== `${placement} ${rtl}`) this.side = null;
    this.placedFor = `${placement} ${rtl}`;
    const arrow: TooltipArrow = {
      width: px(style.scrollMarginInlineStart),
      height: px(style.scrollMarginInlineEnd),
      inset: px(style.scrollPaddingBlockStart),
      radius: Math.min(px(getComputedStyle(container).borderTopLeftRadius), size.width / 2, size.height / 2),
      drawn: this.wantsArrow,
    };
    const at = placeTooltip({
      anchor,
      surface: size,
      viewport,
      placement,
      // TIP-24: the prop as given, or the token.
      offset: usable(this.offset) ? this.offset * zoom : px(style.scrollMarginBlockStart),
      crossOffset: this.crossOffset * zoom,
      margin,
      rtl,
      arrow,
      keep: this.side,
    });
    this.side = at.side;
    // TIP-9, TIP-20, TIP-22: the edges written are the ones that hold its place — along the side it stands on, the edge
    // it is aligned by (its start or end edge above or below the anchor, its top or bottom edge beside it), and across
    // that side, the edge that faces the anchor — each counted from the matching edge of the box it is placed in
    // (`origin()`; a right edge as `fromViewportRight` counts it for the browser's window), so that the layout keeps them where they are when the
    // container's size changes (its text, the page's rule on it), placed again or not. A `left` and a `top` written moved
    // an end edge, a bottom edge or a right edge with every change of the size, and it stood where it belongs only once
    // the follow loop had placed it again. Centred on the anchor, no edge holds its place: the left or top one is written.
    const { x, y } = heldEdges(at.side, placement, rtl);
    const origin = this.origin(surface, frame);
    const left = at.left + frame.x - origin.x;
    const top = at.top + frame.y - origin.y;
    surface.style.left = x === 'left' ? own(left) : '';
    surface.style.right = x === 'right' ? own(origin.width - left - size.width) : '';
    surface.style.top = y === 'top' ? own(top) : '';
    surface.style.bottom = y === 'bottom' ? own(origin.height - top - size.height) : '';
    // TIP-15: the side it grows from, and whether it covers its anchor (then from its middle): read by its appearance.
    surface.dataset.side = at.side;
    surface.toggleAttribute('data-held', at.held);
    // TIP-25: the arrow on the edge that faces the anchor, and the elevation round the container and the arrow together.
    if (at.arrow) {
      surface.style.setProperty('--_arrow-at', own(at.point));
      const shade = getComputedStyle(this.renderRoot.querySelector('.shade')!).boxShadow;
      if (shade !== this.shade) {
        this.shade = shade;
        this.layers = shadowLayers(shade);
      }
      surface.dataset.arrow = this.layers.length ? 'shaded' : 'flat';
    } else delete surface.dataset.arrow;
    // On the placed box: what moves inside it keeps `filter` for the appearance's blur.
    shadeOn(surface);
  }

  /** What a frame can change besides the boxes: the direction, whether an arrow is asked for, and the look. */
  private get drawnAs(): string {
    const style = getComputedStyle(this);
    // TIP-25: and the elevation the filter round an arrow was made from (a theme switched while it shows).
    const shade = this.surface?.dataset.arrow ? getComputedStyle(this.renderRoot.querySelector('.shade')!).boxShadow : '';
    return `${style.direction},${style.getPropertyValue(ARROW_PROPERTY).trim()},${style.getPropertyValue(INVERSE_PROPERTY).trim()},${shade}`;
  }

  /**
   * TIP-9: follows the anchor while it moves (scrolling, layout, the viewport) for as long as it is shown — asked by
   * FollowController when something can have moved, frame by frame only while something does.
   */
  private readonly follow = (): boolean => {
    const layout = this.readLayout();
    if (layout === this.lastLayout) return false;
    this.lastLayout = layout;
    this.place();
    return true;
  };

  /**
   * What the placement was made for, as one comparable string, read and nothing written: FollowController reads it in
   * the frame's read phase, after the frame's own style and layout (src/primitives/follow.ts says why).
   */
  private readLayout(): string {
    const box = (this.anchor ?? this).getBoundingClientRect();
    const surface = this.surface;
    // The surface's own size too, unrounded: its text reflowing (a web font arriving after it opened) moves the centre.
    const size = surface?.getBoundingClientRect();
    // TIP-19: the layout direction too — `start` and `end` are sides of it (TIP-20), so a change of it places the container again.
    // In place, the box that stands for the window, which moves and changes size as the page lays out.
    const frame = surface && this.inline ? Object.values(this.frame(surface)).join(',') : '';
    return `${box.x},${box.y},${box.width},${box.height},${document.documentElement.clientWidth},${document.documentElement.clientHeight},${size?.width},${size?.height},${frame},${this.drawnAs}`;
  }

  private readonly following = new FollowController(this, {
    followed: () => [this.anchor ?? this],
    sized: () => [this.surface],
    check: this.follow,
    changed: () => this.readLayout() !== this.lastLayout,
    // TIP-9: no longer drawn with its box where it was — Firefox keeps the last box of an anchor `content-visibility`
    // skips, so the check found nothing moved and the tooltip stayed open — it closes (`place()` finds it gone).
    anchor: () => this.anchor ?? this,
    undrawn: () => this.place(),
  });

  private stopFollowing() {
    this.following.stop();
    this.lastLayout = '';
    document.removeEventListener('pointerdown', this.onDocumentPress, true);
    window.removeEventListener('keydown', this.onEscape, true);
    this.touchEnd.follow(false);
  }

  /**
   * Into the top layer (above an open dialog, which is there already), placed, and coming out of the anchor's side
   * (TIP-15) — from where it had got to if it was still leaving (TIP-29), or whole at once if it takes over from another
   * tooltip (TIP-28).
   */
  private show() {
    const surface = this.surface;
    const motion = this.motion;
    if (!surface || !motion || !this.isConnected) return;
    const whole = !(!this.shown && this.presented(surface)) && (this.tookOver || this.takesOver);
    this.tookOver = false;
    // TIP-8, TIP-28: at most one tooltip in a window, and the one before disappears at once. In place, it is in a window
    // of its own (the box that stands for it): it takes no part in the browser window's one.
    if (!this.inline) {
      if (showing && showing !== this) showing.giveWay();
      if (fading && fading !== this) fading.hide(false);
      if (fading === this) fading = null;
      showing = this;
    }
    // Into the top layer and placed with every other host's reads of the turn, after the renders
    // (src/primitives/read-phase.ts), and only if it is still the one showing then: of a hundred tooltips opened at
    // once, the ninety-nine that gave way never enter the top layer, nor have the page laid out to be placed.
    const presenting = ++this.presenting;
    readTogether(() => () => {
      if (presenting === this.presenting && (this.inline || showing === this) && this.open && this.isConnected) this.present(whole);
    });
  }

  /** Whether the placed box is presented: in the top layer, or, in place, drawn where it stands. */
  private presented(surface: HTMLElement): boolean {
    return this.inline ? surface.classList.contains('in-place') : surface.matches(':popover-open');
  }

  /** Takes the placed box out of the top layer, or, in place, stops drawing it. */
  private withdraw(surface: HTMLElement) {
    surface.classList.remove('in-place');
    if (surface.matches(':popover-open')) surface.hidePopover();
  }

  /** What `show` does once it is still the tooltip showing after the renders of the turn. */
  private present(whole: boolean) {
    const surface = this.surface;
    const motion = this.motion;
    if (!surface || !motion) return;
    const leaving = !this.shown && this.presented(surface);
    // Shown again even when still open, so it is the newest in the top layer: above a dialog opened since — and, still
    // leaving, put back where its exit has got to (TIP-29). In place, it is drawn where it stands.
    if (this.inline) surface.classList.add('in-place');
    else if (surface.matches(':popover-open'))
      this.appear.keep(() => {
        surface.hidePopover();
        surface.showPopover();
      });
    else surface.showPopover();
    this.shown = true;
    if (!leaving) this.side = null;
    // Following starts with placing's reads, before its writes: it reads where the anchor is, which placing reads too,
    // so the page is laid out once for both — started after the writes, it laid the page out again.
    this.following.start();
    this.place();
    if (!this.open) {
      // Its anchor is out of sight: it closes again, never having been drawn.
      this.following.stop();
      return;
    }
    // In place, it answers no Escape and no press elsewhere: it is a picture of an open tooltip.
    if (!this.inline) {
      document.addEventListener('pointerdown', this.onDocumentPress, true);
      window.addEventListener('keydown', this.onEscape, true);
    }
    // Placed, it starts from the side it was placed on (its style was read for its size before it had one); a tooltip
    // still leaving goes on from where it is; one that takes over is whole at once (TIP-28), drawn so by its entrance —
    // drawn first where it was placed as well, its style was read once more for nothing.
    if (!leaving && !whole) this.appear.drawAtOnce();
    surface.classList.add('open');
    this.appear.enter(whole);
  }

  /**
   * Going back the way it came (TIP-15) — from where it had got to if it was still entering (TIP-29) — or at once, then
   * out of the top layer. Leaving, it is already closed for the pointer (TIP-29).
   */
  private hide(fade = true) {
    const surface = this.surface;
    const motion = this.motion;
    const left = this.left;
    this.left = false;
    this.stopFollowing();
    this.presenting++;
    if (showing === this) showing = null;
    // Never presented (it gave way in the turn it was opened in), or gone already: there is nothing drawn to take away.
    if (!surface || !motion || (!this.shown && !this.presented(surface))) return;
    const finish = () => {
      if (this.shown) return;
      if (fading === this) fading = null;
      this.side = null;
      this.withdraw(surface);
    };
    if (!this.shown) {
      // Already leaving: told to go at once, it goes (TIP-28).
      if (!fade) {
        void this.appear.exit(true);
        finish();
      }
      return;
    }
    this.shown = false;
    if (!fade) {
      surface.classList.remove('open');
      void this.appear.exit(true);
      finish();
      return;
    }
    // TIP-28: tooltips stay warm from now, for the warm time — in the browser's window: one in place has a window of its own.
    if (left && !this.inline) {
      warmFor(this.tokenTiming().warm);
      fading = this;
    }
    surface.classList.remove('open');
    // Out of the top layer once its exit has played; told to open again before that, it stays.
    void this.appear.exit().then((gone) => gone && finish());
  }

  /** TIP-14: the text (after the title, for a rich tooltip) as the anchor's description, or nothing. */
  private describe(text: string | null) {
    const target = text ? this.describedElement() : null;
    const now = this.described;
    if (now && (now.element !== target || now.text !== text)) {
      if (ariaAttribute(now.element, 'aria-description') === now.text) now.element.removeAttribute('aria-description');
      this.described = null;
    }
    if (target && text && !this.described) {
      // A component's own write: never reported as the product's on an anchor that owns it (src/primitives/delegated-aria.ts).
      asComponent(() => target.setAttribute('aria-description', text));
      this.described = { element: target, text };
    }
  }

  /** TIP-27: the shortcut as `aria-keyshortcuts` on the anchor's focusable element, or nothing. What it wrote, it takes back. */
  private key(target: Element | null, keys: string | null) {
    const now = this.keyed;
    if (now && (now.element !== target || now.keys !== keys)) {
      if (ariaAttribute(now.element, 'aria-keyshortcuts') === now.keys) now.element.removeAttribute('aria-keyshortcuts');
      this.keyed = null;
    }
    if (target && keys && !this.keyed) {
      asComponent(() => target.setAttribute('aria-keyshortcuts', keys));
      this.keyed = { element: target, keys };
    }
  }

  /** The anchor's focusable element: the first slotted element that is (or holds, or draws in its shadow root) one. */
  private describedElement(): Element | null {
    const slot = this.renderRoot?.querySelector('slot');
    const assigned = slot?.assignedElements({ flatten: true }) ?? [];
    for (const element of assigned) {
      const found = findInteractive(element);
      if (found) return found;
    }
    return assigned[0] ?? null;
  }

  private description(): string {
    const title = this.variant === 'rich' ? this.headline.trim() : '';
    return [title, this.text.trim()].filter(Boolean).join(', ');
  }

  /**
   * TIP-14, TIP-27: what the anchor carries for assistive technology. The shortcut is its `aria-keyshortcuts`, on the
   * element that takes focus; where the anchor states one itself, the text KBS-10 gives — the label, else that notation — ends its description
   * instead.
   */
  private sync() {
    const drawn = this.hasText ? this.renderRoot?.querySelector<TanreiKeyboardShortcut>('tanrei-keyboard-shortcut') : null;
    const keys = drawn?.ariaKeyShortcuts ?? null;
    const element = keys ? this.describedElement() : null;
    // An anchor that has not drawn its control yet is read once it has: the keys written on its host before then would
    // be taken, once the host had moved them onto its control, for a shortcut the anchor states itself.
    const undrawn = element ? undrawnOn(element) : null;
    if (undrawn) {
      if (this.awaitedAnchor !== undrawn) {
        this.awaitedAnchor = undrawn;
        void undrawn.updateComplete.then(() => {
          if (this.awaitedAnchor !== undrawn) return;
          this.awaitedAnchor = null;
          if (this.isConnected) this.sync();
        });
      }
      return;
    }
    this.awaitedAnchor = null;
    const target = element ? focusableOf(element) : null;
    // An anchor that moves the product's ARIA holds it in data-aria-* (src/primitives/delegated-aria.ts).
    const ours = (each: Element) => this.keyed?.element === each && ariaAttribute(each, 'aria-keyshortcuts') === this.keyed.keys;
    const stated = [element, target].some((each) => !!each && ariaAttribute(each, 'aria-keyshortcuts') !== null && !ours(each));
    this.key(stated ? null : target, stated ? null : keys);
    const spoken = stated && drawn ? drawn.spokenKeys : '';
    this.describe(!this.noDescribe && this.hasText ? [this.description(), spoken].filter(Boolean).join(', ') : null);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    // TIP-16: without text it never opens.
    if (changed.has('open') && this.open && !this.hasText) this.open = false;
    // Drawn in place or in the top layer from now: what it showed the other way is taken away, and shown again (`updated`).
    const surface = this.surface;
    if (changed.has('inline') && changed.get('inline') !== undefined && surface) {
      this.stopFollowing();
      this.presenting++;
      if (showing === this) showing = null;
      if (fading === this) fading = null;
      this.shown = false;
      surface.classList.remove('open');
      this.withdraw(surface);
    }
  }

  protected override updated(changed: PropertyValues<this>) {
    this.sync();
    if (DEBUG && changed.has('text') && !this.hasText) report(this, 'TIP-16', 'text is empty, so the tooltip never opens and describes nothing; give it text');
    if (DEBUG && (changed.has('headline') || changed.has('variant')) && this.variant !== 'rich' && this.headline.trim()) {
      report(this, 'TIP-16', `a plain tooltip ignores its headline "${this.headline}"; use variant="rich" to draw it`);
    }
    // TIP-17: a wait the tooltip does not take is reported, and its token used in its place. The check only reports, so
    // the whole of it is guarded: a production bundle keeps none of it.
    if (DEBUG) {
      for (const { prop, attribute, token } of WAITS) {
        const value: unknown = this[prop];
        if (!changed.has(prop) || value === null || value === undefined || usable(value)) continue;
        const why = typeof value === 'number' && Number.isFinite(value) ? 'is negative' : 'is not a finite number';
        report(this, 'TIP-17', `${attribute} ${JSON.stringify(String(value))} ${why}; ${token} is used in its place`);
      }
    }
    if (DEBUG && changed.has('placement') && !PLACEMENTS.includes(this.placement)) {
      report(this, 'TIP-22', `placement "${String(this.placement)}" is not one of ${PLACEMENTS.join(', ')}; the tooltip is placed as "top"`);
    }
    // TIP-24: an offset the tooltip does not take is reported, and its token (or 0) used in its place; guarded whole too.
    if (DEBUG) {
      const offset: unknown = this.offset;
      if (changed.has('offset') && offset !== null && offset !== undefined && !usable(offset)) {
        const why = typeof offset === 'number' && Number.isFinite(offset) ? 'is negative' : 'is not a finite number';
        report(this, 'TIP-24', `offset ${JSON.stringify(String(offset))} ${why}; comp.tooltip.offset is used in its place`);
      }
      const cross: unknown = this.crossOffset;
      if (changed.has('crossOffset') && cross !== null && cross !== undefined && !Number.isFinite(cross)) {
        report(this, 'TIP-24', `cross-offset ${JSON.stringify(String(cross))} is not a finite number; 0 is used in its place`);
      }
    }
    if (DEBUG && (changed.has('shortcut') || changed.has('variant')) && this.variant === 'rich' && chordsOf(this.shortcut).length) {
      report(this, 'TIP-27', `a rich tooltip ignores its shortcut "${chordsOf(this.shortcut).join(' ')}"; a plain tooltip draws it`);
    }
    // TIP-26: where a browser has no style queries, the look the cascade names now is written for the same rules.
    const surface = this.surface;
    if (surface && !styleQueries()) {
      surface.dataset.inverse = this.drawnInverse ? 'on' : 'off';
      // A style query follows a system switched on the root by itself; here the choice is read again when it is.
      this.systemWatch ??= new SystemWatchController(this);
    }
    if (changed.has('open') || (changed.has('inline') && changed.get('inline') !== undefined)) {
      if (this.open) this.show();
      else {
        this.touchShown = false;
        this.hide();
      }
    } else if (this.open && this.shown && PLACED_AT_ONCE.some((prop) => changed.has(prop))) this.place();
    // What the container holds (its text, its title, its shortcut) is placed by the follow loop, which watches the
    // container's size and places it again in the report of that size, before the frame of the change is painted
    // (TIP-9). Placed here as well, it would be placed twice, and the page laid out for it in the update's own task.
  }

  protected override render() {
    const rich = this.variant === 'rich';
    const title = rich && this.headline.trim() ? this.headline : '';
    const keys = this.keys;
    // TIP-13, TIP-14: role tooltip; hidden from assistive technology while the anchor carries its text as a description.
    // TIP-15: the popover is the placed box; what moves is the wrapper inside it, which holds the container and its arrow.
    return html`
      <slot @slotchange=${() => this.sync()}></slot>
      <div
        class="surface"
        popover=${this.inline ? nothing : 'manual'}
        role="tooltip"
        aria-hidden=${(!this.noDescribe && this.hasText) || this.confirming ? 'true' : nothing}
        @pointerenter=${() => clearTimeout(this.hideTimer)}
        @click=${this.swallow}
        @mousedown=${this.swallow}
        @pointerup=${this.swallow}
      >
        <div class="motion" data-tanrei-appear>
          <span part="arrow" class="arrow" aria-hidden="true"></span>
          <div part="container" class=${keys.length ? 'bubble keyed' : 'bubble'} data-tanrei-shape>
            ${title ? html`<span part="title" class="title">${title}</span>` : nothing}
            <span part="supporting-text" class="text">${this.text}</span>
            ${keys.length
              ? html`<tanrei-keyboard-shortcut part="shortcut" class="shortcut" .keys=${keys} .hosted=${true} size="small" variant="plain"></tanrei-keyboard-shortcut>`
              : nothing}
          </div>
        </div>
        <span class="shade" aria-hidden="true"></span>
        ${shadeFilter(this.layers)}
      </div>
      <span class="timing" aria-hidden="true"></span>
    `;
  }
}

if (!customElements.get('tanrei-tooltip')) customElements.define('tanrei-tooltip', TanreiTooltip);

declare global {
  interface HTMLElementTagNameMap {
    'tanrei-tooltip': TanreiTooltip;
  }
}
