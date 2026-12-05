import { type CSSResult, unsafeCSS } from 'lit';
import { deepActive, tabbables } from './modal.js';

// Where focus goes for an operated overlay that is not modal (a popover, POP-19, POP-20, POP-22, and every
// surface that cites its rules): into it when it opens, through it and out of it by Tab as if it stood directly after
// its opener in the document, and back to the opener when it closes. The surface is in the top layer, which changes
// where it is drawn and not where it is in the tab order, and its element need not follow its opener in the document —
// so the order is kept here, at the surface's two ends, and left to the browser between them.

type Maybe = Element | null | undefined;

/** What the person last acted with, once `watchInput()` has been called: a key, or a pointer. */
let lastInput: 'key' | 'pointer' | null = null;
let watching = false;

/**
 * Starts noting whether the person's last act was a key or a press (once per window), for an overlay that shows its
 * own focus indicator only when it was opened from the keyboard (POP-19). An overlay calls it when it connects, so
 * that the act that opens it has been seen.
 */
export function watchInput() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  window.addEventListener('keydown', () => (lastInput = 'key'), { capture: true, passive: true });
  window.addEventListener('pointerdown', () => (lastInput = 'pointer'), { capture: true, passive: true });
}

/** A press of the person's: the path it came along, from its target out, and what waits for it to be over. */
interface Press {
  readonly path: readonly EventTarget[];
  /** Whether a mouse makes it: its release, and its click where it has one, come in one task. */
  readonly mouse: boolean;
  /**
   * Its last event so far that ends it once dispatched — its lift, its click — or null while it has had none, or since
   * the engine went on with it (the mouse events a touch is followed by): the press is over once that event has been
   * dispatched, until another event of the press's comes.
   */
  last: Event | null;
  /**
   * The control of a label the press's click went to, until focus arrives somewhere: what the label gives focus to as
   * its click is handled, once that click has been dispatched.
   */
  gives: Element | null;
  readonly then: (() => void)[];
}

/** The person's last press, once `watchPress()` has been called: going on while `going()` says so. */
let press: Press | null = null;
let watchingPress = false;

/**
 * Whether `which` is going on: it has had none of the events that may end it, or one of them is being dispatched now —
 * read in a listener of that event, or in what the listeners leave to microtasks, which run before its dispatch is over.
 */
function going(which: Press | null): which is Press {
  return !!which && !over(which);
}

/** Whether `which` is over: the last of its events that ends it has been dispatched. */
function over(which: Press): boolean {
  return !!which.last && which.last.eventPhase === Event.NONE;
}

/** `which` is done with, if it is still the last press: what waited for it runs now. */
function endPress(which: Press | null) {
  if (!which || press !== which) return;
  press = null;
  for (const then of which.then) then();
}

/**
 * `event`, a release or a click, ends `which` once it has been dispatched; with `done`, what waits for the press runs
 * once this task is over — nothing of the press's follows a click or a mouse's release in a later task.
 */
function endsWith(which: Press, event: Event, done: boolean) {
  which.last = event;
  if (event.type === 'click') {
    const path = event.composedPath();
    const label = path.find((node): node is HTMLLabelElement => node instanceof HTMLLabelElement);
    const control = label?.control;
    if (control && !path.includes(control)) which.gives = control;
  }
  if (done) setTimeout(() => endPress(which), 0);
}

/** Whether `to` is `element` as an event outside its shadow roots names it: the element, or a host it is inside. */
function isOrHolds(to: EventTarget | null, element: Element): boolean {
  for (let at: Element | null = element; at; at = (at.getRootNode() as Partial<ShadowRoot>).host ?? null) if (at === to) return true;
  return false;
}

/**
 * Focus moving after `which`'s click has been dispatched, to `to`: where it is the control of the label the click went
 * to, it is the label's answer to that click — what follows the click's dispatch in the same task — and the press goes
 * on while `event` is dispatched. Focus that arrives anywhere else first leaves the press over.
 */
function focusMoving(which: Press | null, event: FocusEvent, to: EventTarget | null) {
  if (!which?.gives || !over(which)) return;
  if (!isOrHolds(to, which.gives)) which.gives = null;
  else {
    which.last = event;
    if (event.type === 'focusin') which.gives = null;
  }
}

/**
 * Starts noting the person's press (once per window), for `focusedByAnchorPress()`, `keepOverlayFocusAfterPress()` and
 * `pressGoingOn()`.
 * A press lasts from its pointer going down until it has been handled: a mouse moves focus as it goes down, and its
 * click follows its release in the same task. A touch moves focus after it is lifted, as the mouse events and the click
 * that follow it are dispatched — in the task of its lift, or in a later one (Chromium) — or has none of them (WebKit
 * on Linux, for a touch on nothing that takes a click). The overlay it closed gives focus back after both. So a press is
 * over once its lift has been dispatched (a touch's `touchend`, where the engine dispatches one), and again once its
 * click has been, from the mouse events that follow a touch on; with everything the listeners of those events do and
 * leave to microtasks, and the focus a label the click went to gives its control once that click's dispatch is over
 * (`focusMoving()`). It is done with once the task of its click is over, or of a mouse's release (a release on another
 * element has no click in some engines); at once if it is cancelled; and, failing those (a touch with no click), at
 * the next press or key, before that act moves anything. Never at a timer of its own: a timer runs after the tasks
 * queued before it — a frame's callbacks, a script's own task, in whatever order the engine takes them — so focus a
 * script moved once the press was handled would be the press's or not by how soon it ran. It is not the press's, and a
 * press that comes later is the person's own. Only events the browser dispatches are a press's (not a script's
 * `click()`). An overlay calls it when it connects, so that the press is seen.
 */
export function watchPress() {
  if (watchingPress || typeof window === 'undefined') return;
  watchingPress = true;
  const options = { capture: true, passive: true };
  // Each heard as it starts to be dispatched, before anything else in the window hears it.
  const on = <K extends keyof WindowEventMap>(type: K, listener: (event: WindowEventMap[K], which: Press) => void) =>
    window.addEventListener(type, (event) => press && event.isTrusted && listener(event, press), options);
  window.addEventListener(
    'pointerdown',
    (event) => {
      endPress(press);
      press = { path: event.composedPath(), mouse: event.pointerType === 'mouse', last: null, gives: null, then: [] };
    },
    options,
  );
  on('pointerup', (event, which) => endsWith(which, event, which.mouse));
  on('touchend', (event, which) => !which.mouse && endsWith(which, event, false));
  // The mouse events that follow a touch: the engine goes on with the press, which goes on until its click.
  on('mousedown', (_, which) => !which.mouse && (which.last = null));
  on('mouseup', (event, which) => which.mouse && endsWith(which, event, true));
  on('click', (event, which) => endsWith(which, event, true));
  window.addEventListener('focusout', (event) => focusMoving(press, event, event.relatedTarget), options);
  window.addEventListener('focusin', (event) => focusMoving(press, event, event.composedPath()[0] ?? null), options);
  window.addEventListener('pointercancel', () => endPress(press), options);
  window.addEventListener('keydown', () => endPress(press), options);
}

/**
 * The person's press going on now (`watchPress()`), as a token that stays the same until that press is over, or null:
 * a press is still going on while this returns what it returned during that press.
 */
export function pressGoingOn(): object | null {
  return going(press) ? press : null;
}

/**
 * POP-21, MNU-5, DTM-5: whether focus arriving on `to` is where the browser put the person's press on one of `anchors`
 * (an overlay's anchor or opener), not focus leaving the overlay for elsewhere. WebKit on macOS gives a pressed button
 * no focus: it gives it to the nearest element that holds the button and takes focus (a non-modal `<dialog>`), or to
 * none. The press on the anchor decides what becomes of the overlay — its own toggle — so that one press never closes
 * it and opens it again; focus that went to such an element is lost from the overlay (POP-22, MNU-1, DTM-4), as focus
 * that went to none is. `to` must be an element the press passed on its way out from the anchor.
 */
export function focusedByAnchorPress(to: Node | null | undefined, anchors: Iterable<Maybe>): boolean {
  if (!to || !going(press)) return false;
  const { path } = press;
  const at = path.indexOf(to);
  if (at < 0) return false;
  for (const anchor of anchors) {
    const from = anchor ? path.indexOf(anchor) : -1;
    if (from >= 0 && from < at) return true;
  }
  return false;
}

/**
 * POP-22, MNU-1, DTM-4: whether focus, now on `active`, is lost from an overlay rather than put somewhere by the person:
 * on nothing (the page), or where the browser put a press on one of `anchors` (`focusedByAnchorPress()`).
 */
export function focusLostFrom(active: Element | null | undefined, anchors: Iterable<Maybe>): boolean {
  return !active || active === document.body || active === document.documentElement || focusedByAnchorPress(active, anchors);
}

/** Whether `element` is the focused element, or holds it in its own tree or in a shadow root inside it. */
function holdsFocus(element: Maybe, active: Element | null): boolean {
  if (!element || !active) return false;
  for (let node: Node | null = active; node; ) {
    if (node === element) return true;
    const parent: Node | null = node.parentNode;
    node = parent instanceof ShadowRoot ? parent.host : parent;
  }
  return false;
}

/**
 * POP-19: focus into an overlay that has just opened — to the element the product marked (`autofocus`, on an element
 * slotted into `host`), or to `surface` itself (which has `tabindex="-1"`), so that assistive technology reads its
 * name first and the next Tab reaches its first focusable element.
 */
export function focusOverlay(host: Element, surface: HTMLElement) {
  const marked = host.querySelector<HTMLElement>('[autofocus]');
  if (marked && !marked.closest('[inert]') && typeof marked.focus === 'function') {
    marked.focus({ preventScroll: true });
    if (holdsFocus(marked, deepActive())) return;
  }
  // Opened by a press, it takes focus without an indicator of its own — `data-focus-quiet`, which the component's
  // styles answer (`quietFocus()`): a browser decides `:focus-visible` for a focus a script moves by where focus was,
  // which says nothing of how the overlay was opened.
  surface.toggleAttribute('data-focus-quiet', lastInput === 'pointer');
  surface.focus({ preventScroll: true });
}

/**
 * The rules that keep an overlay's own focus indicator from showing when it took focus as it was opened by a press
 * (POP-19): `on` is the selector of the element `focusOverlay()` focuses, which carries a `focusRing()`.
 */
export function quietFocus(on: string): CSSResult {
  return unsafeCSS(`
  ${on}[data-focus-quiet]:focus-visible {
    outline: none;
  }
  ${on}[data-focus-quiet]:focus-visible::after {
    display: none;
  }
`);
}

export interface OverlayTabOptions {
  /** The focusable box of the overlay, which holds everything Tab stops at in it. */
  surface: HTMLElement;
  /** The overlay's element: skipped by the browser's own Tab while focus leaves past its end. */
  host: HTMLElement;
  /** The element the overlay stands after in the focus order. */
  opener: HTMLElement | null;
}

/**
 * POP-20: Tab at an overlay's two ends, as if it stood directly after its opener. Tab on the opener moves to the
 * overlay's first focusable element; Shift+Tab from that element (or from the overlay itself) moves back to the
 * opener; Tab from its last focusable element moves on to what follows the opener in the page's order — focus goes to
 * the opener first and the key's own move goes on from there, with the overlay skipped. Between its ends the browser
 * moves focus, in the order the overlay's parts are placed, and nothing wraps. Call it for a Tab pressed on the opener
 * or inside the overlay, once everything inside has heard the key.
 */
export function tabThroughOverlay(event: KeyboardEvent, { surface, host, opener }: OverlayTabOptions) {
  // With Control or Command the key is the browser's (its own tabs); Option is Safari's Tab to every control.
  if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
  const active = deepActive();
  const order = tabbables(surface);
  const first = order[0];
  const last = order[order.length - 1];
  if (holdsFocus(opener, active) && !holdsFocus(host, active)) {
    // Shift+Tab on the opener leaves both, as it would with the overlay closed.
    if (event.shiftKey || !first) return;
    event.preventDefault();
    first.focus();
    return;
  }
  if (!holdsFocus(host, active) || !opener) return;
  const onSurface = active === surface;
  if (event.shiftKey) {
    if (!onSurface && !holdsFocus(first, active)) return;
    event.preventDefault();
    opener.focus();
    return;
  }
  if (onSurface && first) {
    event.preventDefault();
    first.focus();
    return;
  }
  if (!onSurface && !holdsFocus(last, active)) return;
  // Past its end: from the opener, on to what follows it — the browser's own move, which must not come back in here
  // where the overlay's element happens to follow its opener in the document.
  opener.focus({ preventScroll: true });
  skipDuringMove(host, opener, event);
}

/**
 * POP-20: `host` is left out (`inert`) of the move that `key`, a Tab, makes from `opener`, and only of that move. It is
 * over when focus leaves the opener — on to the next element, or out of the window — or, for a Tab that something
 * cancelled and that moves nothing, when the key comes up; a press or another key is a new act, and ends it too. Never
 * a timer: the browser may run one after later tasks, and the overlay would stay out of reach of focus the product
 * moves into it right away.
 */
function skipDuringMove(host: HTMLElement, opener: HTMLElement, key: KeyboardEvent) {
  const was = host.inert;
  host.inert = true;
  const over = (event: Event) => {
    // The key's own keydown, heard further along its way: the move has not been made yet.
    if (event === key) return;
    if (event.type === 'keyup' && (event as KeyboardEvent).key !== 'Tab') return;
    opener.removeEventListener('focusout', over, true);
    window.removeEventListener('keyup', over, true);
    window.removeEventListener('keydown', over, true);
    window.removeEventListener('pointerdown', over, true);
    host.inert = was;
  };
  opener.addEventListener('focusout', over, true);
  window.addEventListener('keyup', over, true);
  window.addEventListener('keydown', over, true);
  window.addEventListener('pointerdown', over, true);
}

/**
 * POP-22: focus when an overlay closes. Back to `opener` if it was inside the overlay (`inside` says so of the focused
 * element: the overlay, and every overlay opened from inside it) or was lost with it; left where the person put it if
 * they moved it to another element. Where the opener is gone or cannot take focus, focus goes to `fallback` — a modal
 * overlay's, where focus was as it opened (POP-40: a sheet opened above a modal surface that holds its opener inert) —
 * or else is dropped from inside (the platform's default for a closed overlay). Call it as the overlay closes, before
 * anything is hidden.
 */
export function returnOverlayFocus(opener: HTMLElement | null, inside: (node: Element) => boolean, fallback: Element | null = null) {
  const active = deepActive();
  const lost = focusLostFrom(active, [opener]);
  if (!lost && !(active && inside(active))) return;
  if (takesFocus(opener)) {
    if (!holdsFocus(opener, active)) opener.focus({ preventScroll: true });
    // Blocked by a modal surface (not `[inert]`, yet inert all the same), it took nothing.
    if (!fallback || holdsFocus(opener, deepActive())) return;
  }
  if (takesFocus(fallback)) fallback.focus({ preventScroll: true });
  else if (!lost) (active as HTMLElement).blur?.();
}

/** Whether `element` may be given focus: in the page, focusable by script, outside an inert subtree. */
function takesFocus(element: Element | null): element is HTMLElement {
  return !!element && element.isConnected && typeof (element as HTMLElement).focus === 'function' && !element.closest('[inert]');
}

/**
 * POP-22: a press outside that landed on nothing focusable takes focus away from the page, after the overlay it closed
 * has already given focus back: when that press has moved focus and left it lost, the opener takes it again. Call it
 * when the overlay closes for a press outside (with `watchPress()` called before the press, so that it is seen).
 */
export function keepOverlayFocusAfterPress(opener: HTMLElement | null) {
  if (!opener) return;
  const check = () => {
    const active = deepActive();
    if ((!active || active === document.body || active === document.documentElement) && opener.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
  };
  // A mouse moves focus as it goes down: looked at once this task is over. A touch moves it after it is lifted, as the
  // mouse events that follow it are dispatched, in a later task in some engines: looked at again when the press is done
  // with (`watchPress()`), which waits for those. Closed after that — a product that closes later — nothing waits: a
  // press that comes after is the person's own, and where it puts focus is theirs.
  setTimeout(check, 0);
  press?.then.push(check);
}
