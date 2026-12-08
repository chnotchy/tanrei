import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { observeInNextFrame } from './observe-in-next-frame.js';
import { cancelPhaseRead, readInPhase } from './read-phase.js';

// An overlay in the top layer is placed by script against its anchor (a tooltip, a menu and its submenus, a FAB menu's
// items, a search view, a docked picker), so it has to be placed again whenever the anchor moves — and nothing tells a
// script that an element moved. Asking in every frame does (it is what these five did, each with its own copy of the
// loop), and costs a page a share of a core for as long as an overlay is open, moving or not.
//
// FollowController asks only when something can have moved, and asks in every frame only while something is moving:
//
//   scroll                  — any scroll in the window, or in a shadow root an anchor is inside (captured, passive)
//   resize                  — the window and the visual viewport (and its scroll: a pinch-zoomed page panned, the keyboard)
//   a size                  — a ResizeObserver on what is followed, on what is sized and on the root element
//   a place, with no event  — an IntersectionObserver per followed element whose root is cut down to the element's own
//                             box: it reports the moment the element is no longer exactly there (a sibling's layout, a
//                             transform, a script), and is set again at the new box
//   a motion beginning      — `transitionrun` / `transitionstart` / `animationstart` / `animationiteration` on an
//                             ancestor of what is followed or sized (or on it)
//   the cascade             — an attribute changed on an ancestor (`dir`, a theme, a style), the colour scheme, and the
//                             host rendered again
//
// Any of them starts a run of frames that lasts for as long as `check` keeps finding a change, and for QUIET frames
// after the last one. At rest no frame is asked for. A size, a place and an attribute the component did not write are
// also checked at once, in their observer's report: a report of a size or of an attribute can come after the frame's
// callbacks have begun, and the frame asked for then is the next one (`onMutation`).
//
// The component keeps what it compares and how it places: `check()` reads what the placement depends on, places again
// if that differs from what it placed for, and says whether it did. A component that can say whether it differs with
// reads alone (`changed()`) has the frames' checks made in the frame's read phase (src/primitives/read-phase.ts): read
// after the frame has styled and laid the page out for its paint, which costs nothing, and placed again — before that
// paint — only where something changed. Read in a frame callback instead, before the frame's own style, the check had the
// browser style and lay out the whole page for it there and then, whatever the frame was about to style (an anchored
// surface opened by a click: three styles of the page in the frames after it, 8 ms in Chromium on a docs page).
//
// An overlay with nothing drawn beside it no longer says what it belongs to (Floating UI's `hide` middleware,
// `referenceHidden`; CSS anchor positioning's `position-visibility: anchors-visible`). Given its `anchor`, the
// controller tells the component (`undrawn()`, once each time) when that anchor is no longer drawn: taken out of the
// page, `display: none` (on it or on an ancestor), `visibility: hidden`, or skipped by `content-visibility`. Each of
// these is seen by the observers above: the anchor's size becomes 0 × 0 (a ResizeObserver report), or an attribute
// changed on an ancestor (a class, a style).
//
// An anchor that has not been drawn since the overlay was shown — in a dialog or a sheet not shown yet — has not gone
// (POP-5, MNU-65, DTM-51): an overlay opened by script, or written open, inside a dialog that is closed waits for it.
// `start(true)` starts following such an anchor: until it is drawn the component is told nothing and nothing is placed
// against it, and once it is the component is told (`drawn()`) and the following goes on as above. The same observers
// see it drawn: its size becomes more than 0 × 0, or the dialog's `open` (an attribute on an ancestor) is set.
//
// What this cannot see (the frame loop could): an element followed that moves by less than a pixel with no event, one
// that moves while it is wholly outside the viewport or has no area, a style sheet replaced so that an inherited value
// changes with no attribute changed on an ancestor, and an anchor moved to another parent while the overlay is open.
// Each is seen at the next thing that is.

/** Frames without a change that end a run: a transition's first frames may not have moved anything yet. */
const QUIET = 3;

const MOTION_EVENTS = ['transitionrun', 'transitionstart', 'animationstart', 'animationiteration'] as const;

type Host = ReactiveControllerHost & HTMLElement;
type Maybe = Element | null | undefined;
/** Whether the anchor is not drawn (`readGone()`), or not drawn yet and waited for. */
type Gone = boolean | 'waiting';

export interface FollowOptions {
  /** The elements whose place decides the placement (the anchor; a submenu's item), read again after every check. */
  followed: () => Iterable<Maybe>;
  /** The elements whose size alone decides it (the overlay's surface, what scrolls in it). */
  sized?: () => Iterable<Maybe>;
  /** Places again if what the placement depends on changed; returns whether it did. */
  check: () => boolean;
  /**
   * Whether what the placement depends on changed, read without a write: given, a frame's check reads it in the frame's
   * read phase, and calls `check` there, after every read of the phase, only where it says so.
   */
  changed?: () => boolean;
  /** The element the overlay stands beside, whose being drawn `undrawn()` is about (the anchor; a context menu's area). */
  anchor?: () => Element | null | undefined;
  /** The anchor is no longer drawn (`anchorUndrawn()`): called once each time it goes, with no placement for it. */
  undrawn?: () => void;
  /**
   * The anchor waited for (`start(true)`) is drawn at last: called once, in a check, before anything is placed against
   * it. One that leaves the page, or is drawn out of sight (skipped by `content-visibility`), has gone instead
   * (`undrawn()`).
   */
  drawn?: () => void;
}

/**
 * Whether an anchor in the page is drawn: it has a box (`display: none` on it or an ancestor — a dialog or a sheet not
 * shown yet — leaves it none) and is not hidden (`visibility: hidden`, a closed `<details>`). Only an empty box is asked
 * whether it is drawn at all: an anchor of some size reads nothing more for its box. What an overlay shown while its
 * anchor is not drawn waits for (POP-5, MNU-65, DTM-51).
 */
export function anchorDrawn(element: Element, box: DOMRectReadOnly = element.getBoundingClientRect()): boolean {
  if (!element.isConnected) return false;
  if (!box.width && !box.height && !element.getClientRects().length) return false;
  return typeof element.checkVisibility !== 'function' || element.checkVisibility({ visibilityProperty: true });
}

/**
 * Whether an anchor is no longer drawn: out of the page, without a box (`display: none` on it or an ancestor),
 * `visibility: hidden`, or in a subtree `content-visibility` skips (hidden, or auto off screen). An engine without
 * `checkVisibility()` sees a box only.
 */
export function anchorUndrawn(element: Element): boolean {
  if (!element.isConnected) return true;
  if (typeof element.checkVisibility === 'function') return !element.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true });
  return !element.getClientRects().length;
}

/** The size a ResizeObserver last reported, as one comparable string. */
const sizeOf = (entry: ResizeObserverEntry) => {
  const box = entry.borderBoxSize?.[0];
  return box ? `${box.inlineSize},${box.blockSize}` : `${entry.contentRect.width},${entry.contentRect.height}`;
};

/** A box `getBoundingClientRect()` gave, as one comparable string: compared only with another such, never with a report. */
const boxOf = (box: DOMRectReadOnly) => `${box.left},${box.top},${box.width},${box.height}`;

/**
 * Follows what an overlay is placed against by events, frame by frame only while it moves (TIP-9, MNU-2, MNU-46,
 * FBM-13, SRC-7, DTM-2), and tells it when its anchor is no longer drawn (MNU-65, DTM-51). `start()` when the overlay is
 * shown and placed — `start(true)` when it is shown and waits for its anchor to be drawn — `stop()` when it is hidden.
 */
export class FollowController implements ReactiveController {
  private active = false;
  private frame = 0;
  /** With `changed`: a frame's check is asked of the read phase, and not made yet. */
  private phased = false;
  private quiet = 0;
  /** What the next frame callback gives to the resize observer (`observeLater`). */
  private readonly toObserve = new Set<Element>();
  /** The root element and each element still watched, of `toObserve`, given to the resize observer. */
  private readonly reobserve = observeInNextFrame(() => {
    const watched = new Set([document.documentElement, ...this.followed, ...this.sized]);
    const due = [...this.toObserve];
    this.toObserve.clear();
    if (!this.active) return;
    for (const element of due) if (watched.has(element)) this.resizes?.observe(element);
  });
  private followed: Element[] = [];
  private sized: Element[] = [];
  /** Every flat-tree ancestor of what is watched, and the watched elements themselves. */
  private readonly chain = new Set<Element>();
  private readonly roots = new Set<ShadowRoot>();
  private readonly sizes = new WeakMap<Element, string>();
  private resizes: ResizeObserver | null = null;
  private attributes: MutationObserver | null = null;
  private readonly places = new Map<Element, IntersectionObserver>();
  /** The box each followed element's place observer was set at (`boxOf`). */
  private readonly armedAt = new WeakMap<Element, string>();
  private scheme: MediaQueryList | null = null;
  /** The anchor was found not drawn, and the component told; until it is drawn again. */
  private undrawn = false;
  /** The anchor last found, from `start()` on: one taken out of the page is no longer found by its id, and is still the one that went. */
  private lastAnchor: Element | null = null;
  /** Started with `start(true)`, and the anchor not drawn since: it has not gone (`drawn()`). */
  private awaiting = false;

  constructor(
    private readonly host: Host,
    private readonly options: FollowOptions,
  ) {
    host.addController(this);
  }

  /** Whether the overlay is being followed now. */
  get following(): boolean {
    return this.active;
  }

  hostUpdated() {
    // What the host drew may be what the placement depends on (its content, a prop, the choices of the design system).
    if (this.active) this.request();
  }

  hostDisconnected() {
    this.stop();
  }

  /**
   * `waiting`: the overlay is shown while its anchor is in the page and not drawn (`anchorDrawn()`), and waits for it:
   * nothing is checked and nothing told of it as gone until it is drawn, and then `drawn()` is called.
   */
  start(waiting = false) {
    if (this.active || typeof window === 'undefined') return;
    this.active = true;
    this.undrawn = false;
    this.awaiting = waiting;
    // The anchor it is shown against now: one taken out of the page before the first check is still the one that went
    // (found by its id no longer, and remembered by no check yet).
    this.lastAnchor = this.options.anchor?.() ?? null;
    window.addEventListener('scroll', this.request, { capture: true, passive: true });
    window.addEventListener('resize', this.request, { passive: true });
    window.visualViewport?.addEventListener('resize', this.request, { passive: true });
    window.visualViewport?.addEventListener('scroll', this.request, { passive: true });
    for (const type of MOTION_EVENTS) window.addEventListener(type, this.onMotion, { capture: true, passive: true });
    this.scheme = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    this.scheme?.addEventListener('change', this.request);
    if (typeof ResizeObserver !== 'undefined') this.resizes = new ResizeObserver(this.onResize);
    if (typeof MutationObserver !== 'undefined') this.attributes = new MutationObserver(this.onMutation);
    this.watch();
    // Not here: `start()` may run in a report — a product's own, that opened the overlay, or the microtasks after it
    // (the host's update) — where an element given to the observer no deeper than the last one reported, the root
    // element above all, is left undelivered (src/primitives/observe-in-next-frame.ts).
    this.observeLater([document.documentElement, ...this.followed, ...this.sized]);
    this.request();
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    cancelAnimationFrame(this.frame);
    this.reobserve.cancel();
    this.frame = 0;
    this.toObserve.clear();
    cancelPhaseRead(this);
    this.phased = false;
    window.removeEventListener('scroll', this.request, { capture: true });
    window.removeEventListener('resize', this.request);
    window.visualViewport?.removeEventListener('resize', this.request);
    window.visualViewport?.removeEventListener('scroll', this.request);
    for (const type of MOTION_EVENTS) window.removeEventListener(type, this.onMotion, { capture: true });
    this.scheme?.removeEventListener('change', this.request);
    this.scheme = null;
    this.unwatch();
    this.resizes = this.attributes = null;
    this.followed = [];
    this.sized = [];
    this.lastAnchor = null;
    this.awaiting = false;
  }

  /** Something this cannot see may have changed the placement: checked in the next frame, and for as long as it changes. */
  readonly request = () => {
    if (!this.active) return;
    this.quiet = 0;
    this.next();
  };

  /** Asks for the next frame's check: in a frame callback, or in the frame's read phase where `changed` is given. */
  private next() {
    if (!this.options.changed) {
      if (!this.frame) this.frame = requestAnimationFrame(this.step);
      return;
    }
    if (this.phased) return;
    this.phased = true;
    readInPhase(this, this.phaseStep);
  }

  private readonly step = () => {
    this.frame = 0;
    if (!this.active) return;
    this.counted(this.run());
  };

  /**
   * A frame's check in its read phase: whether the anchor is drawn and whether the placement's reads changed are read
   * with every other read of the phase; what follows from them — telling the component, placing again — is written
   * after them.
   */
  private readonly phaseStep = () => {
    this.phased = false;
    if (!this.active) return;
    const gone = this.readGone();
    const changed = !gone && this.options.changed!();
    return () => {
      if (this.active) this.counted(this.run({ gone, changed }));
    };
  };

  /** A frame's check was made: the frames go on while it changes something, and for `QUIET` frames after that. */
  private counted(changed: boolean) {
    if (changed) this.quiet = 0;
    else this.quiet++;
    if (this.active && this.quiet < QUIET) this.next();
  }

  /**
   * Whether the anchor is not drawn: the component is told the first time, and nothing is placed against it while it
   * is not (its box is 0 × 0 at the window's corner, or the last one it had).
   */
  private anchorGone(): boolean {
    return this.tellGone(this.readGone());
  }

  /**
   * Whether the anchor is not drawn, read and nothing written: `'waiting'` while one waited for (`start(true)`) is in the
   * page and has not been drawn yet.
   */
  private readGone(): Gone {
    if (!this.options.undrawn) return false;
    // The one found now, else the last one found: one taken out of the page is no longer found by its id.
    const anchor = (this.lastAnchor = this.options.anchor?.() ?? this.lastAnchor);
    if (this.awaiting && anchor?.isConnected && !anchorDrawn(anchor)) return 'waiting';
    return !!anchor && anchorUndrawn(anchor);
  }

  /**
   * Tells the component the first time the anchor is found not drawn (`readGone`), or that the anchor waited for is
   * drawn; returns whether nothing is to be placed against it (gone, or still waited for).
   */
  private tellGone(gone: Gone): boolean {
    if (!this.options.undrawn) return false;
    if (gone === 'waiting') return true;
    if (this.awaiting) {
      this.awaiting = false;
      if (!gone) this.options.drawn?.();
    }
    if (gone && !this.undrawn) {
      this.undrawn = true;
      this.options.undrawn?.();
    } else if (!gone) this.undrawn = false;
    return gone;
  }

  /**
   * One check; what is watched is read again after it, and each followed element's box is taken as its place. `read`:
   * what the read phase read of the anchor and of the placement (`phaseStep`) — the check is made only where that
   * changed.
   */
  private run(read?: { gone: Gone; changed: boolean }): boolean {
    if (read ? this.tellGone(read.gone) : this.anchorGone()) return false;
    // Told its anchor is drawn at last (`drawn()`), the component may have stopped following.
    if (!this.active) return false;
    const changed = read ? read.changed && this.options.check() : this.options.check();
    // What the check wrote on what is watched (the surface's place, its cap read and put back) is the component's own,
    // not a move: an attribute record it left would ask for the next frame, and that frame's check for the one after.
    this.attributes?.takeRecords();
    if (!this.active) return changed;
    const followed = [...this.options.followed()].filter((element): element is Element => !!element);
    const sized = [...(this.options.sized?.() ?? [])].filter((element): element is Element => !!element);
    const same = (a: Element[], b: Element[]) => a.length === b.length && a.every((element, index) => element === b[index]);
    if (!same(followed, this.followed) || !same(sized, this.sized)) this.rewatch(followed, sized);
    else if (changed) {
      // Set again at its new box, each one that moved: one that has not (the anchor, while a submenu's item moves with
      // its surface) is still watched where it is.
      for (const element of this.followed) if (!this.places.has(element) || boxOf(element.getBoundingClientRect()) !== this.armedAt.get(element)) this.arm(element);
    }
    return changed;
  }

  /** A check outside a frame (an observer's callback): a change starts the frames that follow a motion. */
  private now() {
    if (!this.active) return;
    if (this.run()) this.request();
  }

  /**
   * What is followed or sized changed while the overlay is shown (a menu's submenu opened or closed): watched anew, with
   * the resize observer's own observations kept — the root element and every element still watched stay observed, one
   * no longer watched is let go of at once, and one newly watched is given to the observer in the next frame callback
   * (`observeLater`). A check runs in a report (the read phase's, of the root element; this observer's own), and a frame
   * delivers in a report only the boxes deeper than every box reported before it: the root element given again, or a
   * surface no deeper than the boxes this observer just reported, would be left undelivered there, and the browser would
   * raise "ResizeObserver loop completed with undelivered notifications" (src/primitives/first-observer.ts). Given in a
   * frame callback, each is reported after that frame's layout, at its first size, which no report has told yet — a
   * change, checked like any other.
   */
  private rewatch(followed: Element[], sized: Element[]) {
    const now = new Set([...followed, ...sized]);
    const before = new Set([...this.followed, ...this.sized]);
    this.unwatch(false);
    for (const element of before) if (!now.has(element)) this.resizes?.unobserve(element);
    this.watch(followed, sized);
    this.observeLater([...now].filter((element) => !before.has(element)));
  }

  /** Gives `elements` to the resize observer in the next frame callback, each one still watched then. */
  private observeLater(elements: Iterable<Element>) {
    for (const element of elements) this.toObserve.add(element);
    if (this.toObserve.size) this.reobserve.ask();
  }

  /** What is followed and sized, watched by events and attributes now; given to the resize observer by `observeLater`. */
  private watch(
    followed = [...this.options.followed()].filter((element): element is Element => !!element),
    sized = [...(this.options.sized?.() ?? [])].filter((element): element is Element => !!element),
  ) {
    this.followed = followed;
    this.sized = sized;
    const hostRoot = this.host.shadowRoot;
    if (hostRoot) this.roots.add(hostRoot);
    for (const element of [...followed, ...sized]) {
      let node: Element | null = element;
      while (node && !this.chain.has(node)) {
        this.chain.add(node);
        const parent: Node | null = node.assignedSlot ?? node.parentNode;
        if (parent instanceof ShadowRoot) {
          this.roots.add(parent);
          node = parent.host;
        } else node = parent instanceof Element ? parent : null;
      }
    }
    for (const root of this.roots) {
      root.addEventListener('scroll', this.request, { capture: true, passive: true });
      for (const type of MOTION_EVENTS) root.addEventListener(type, this.onMotion, { capture: true, passive: true });
    }
    for (const element of this.chain) this.attributes?.observe(element, { attributes: true });
    for (const element of followed) this.arm(element);
  }

  /** `sizes`: the resize observer lets go of everything too; without it, its observations are kept (`rewatch`). */
  private unwatch(sizes = true) {
    for (const root of this.roots) {
      root.removeEventListener('scroll', this.request, { capture: true });
      for (const type of MOTION_EVENTS) root.removeEventListener(type, this.onMotion, { capture: true });
    }
    this.roots.clear();
    this.chain.clear();
    this.attributes?.disconnect();
    if (sizes) this.resizes?.disconnect();
    for (const observer of this.places.values()) observer.disconnect();
    this.places.clear();
  }

  /**
   * An attribute changed on what is watched or on an ancestor of it. The frames' checks are asked for (`request`), and
   * one that is not the component's own — anywhere but on the host and in its shadow root — is also checked at once,
   * here, before the frame it was written for is drawn. A product writes one in a frame callback as often as in a task
   * (a framework's batched render, a direction switched before the next paint): the record comes after that frame's
   * callbacks have begun, and a check asked for in a frame callback, or in the read phase one starts, is the next
   * frame's. The anchor moved in the frame of the change, and the surface stayed where it was for that frame (a docked
   * picker's holder turned right-to-left: its anchor at x 1156, its surface at x 8). Nor can the root element be given
   * to an observer here to be told after this frame's layout, as the read phase is: a record written in another
   * observer's report (a toolbar's, on what holds its items) comes in the middle of a frame's reports, where an element
   * given to an observer no deeper than the last one reported is left for the next frame with the error
   * "ResizeObserver loop completed with undelivered notifications" (src/primitives/first-observer.ts). Checked here, it
   * styles and lays the page out for its read — once, after every write the change made, and what the frame then lays
   * out is only what was written after it — with the sized elements let go of as in a report of a size (`holdSized`).
   * The component's own records (its render) are left to the frames: its update already asked for them
   * (`hostUpdated`).
   */
  private readonly onMutation = (records: MutationRecord[]) => {
    this.request();
    if (records.some(({ target }) => target !== this.host && !this.host.shadowRoot?.contains(target))) this.holdSized(() => this.now());
  };

  /** A transition or an animation beginning on what is watched or on an ancestor of it: it may move it. */
  private readonly onMotion = (event: Event) => {
    const target = event.composedPath()[0];
    if (target instanceof Element && this.chain.has(target)) this.request();
  };

  /**
   * A size changed. Checked at once, in the same frame — with the sized elements (which the placement itself resizes: a
   * capped height) out of the observer until the next frame, so that placing inside the callback is not a resize loop.
   * Observing again reports each once more; a report of the size already seen is not a change.
   *
   * A size is only ever compared with one the observer reported, never with one read from the page: the observer gives
   * the box before any transform, at its own precision, while `getBoundingClientRect()` gives it after (a surface
   * scaled by its entrance, or at rest) and, in Firefox, at another precision (101.01666… against 101.01667… for one
   * width). Either made every report after observing again a change, and so a check and another observing in every
   * frame for as long as the overlay was open. A placement that resized what is sized is seen in that report: one
   * check more, which finds nothing to place.
   */
  private readonly onResize = (entries: ResizeObserverEntry[]) => {
    let changed = false;
    for (const entry of entries) {
      const size = sizeOf(entry);
      if (this.sizes.get(entry.target) !== size) changed = true;
      this.sizes.set(entry.target, size);
    }
    if (changed) this.holdSized(() => this.now());
  };

  /**
   * Lets go of the sized elements until the next frame, and runs `during` meanwhile: a report of this observer's own
   * (`onResize`) checks in it, and a component calls it alone for a write it makes in ANOTHER observer's report that
   * changes their size (a popover that turns its actions to a column in the report of their labels,
   * src/primitives/actions.ts `ActionWatch.hold`). A frame reports a box that changed size only if it lies deeper than
   * every box reported before it in that frame, by any observer of the page: the surface lies above what that report
   * heard, so a change of its size there would be left undelivered, and the browser would raise "ResizeObserver loop
   * completed with undelivered notifications". Observed again in the next frame callback, each is reported there once,
   * as it is, and checked like any other change of size. Called in the report, before its microtasks end.
   */
  holdSized(during?: () => void) {
    if (!this.active) return;
    for (const element of this.sized) this.resizes?.unobserve(element);
    during?.();
    if (this.active) this.observeLater(this.sized);
  }

  /**
   * Watches one followed element's place: an IntersectionObserver whose root is the viewport cut down to the element's
   * box reports when the element is no longer where it was. Its first report is where it is (and the ratio a clipped
   * element is seen at, which the observer is then set to — once: a ratio the browser reports differently a second time
   * is watched as it is, not chased); the next one is a move.
   */
  private arm(element: Element, threshold = 1, adjusted = false) {
    this.places.get(element)?.disconnect();
    this.places.delete(element);
    if (typeof IntersectionObserver === 'undefined' || !element.isConnected) return;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.armedAt.set(element, boxOf(box));
    const root = element.ownerDocument.documentElement;
    const inset = (value: number) => `${-Math.floor(value)}px`;
    const rootMargin = `${inset(box.top)} ${inset(root.clientWidth - box.right)} ${inset(root.clientHeight - box.bottom)} ${inset(box.left)}`;
    let first = true;
    const report: IntersectionObserverCallback = (entries) => {
      const ratio = entries[entries.length - 1]!.intersectionRatio;
      if (first) {
        first = false;
        // Clipped (by the viewport, by a scroll container): watched at the ratio it is seen at; out of sight, for coming in.
        if (ratio !== threshold && !adjusted) this.arm(element, ratio || Number.MIN_VALUE, true);
        return;
      }
      if (!this.active) return;
      this.arm(element);
      this.now();
    };
    // The element's document as the root (every engine of the package's floor takes one): its viewport, framed or not.
    const observer = new IntersectionObserver(report, { root: element.ownerDocument, rootMargin, threshold: Math.min(1, Math.max(0, threshold)) });
    observer.observe(element);
    this.places.set(element, observer);
  }
}
