import type { ReactiveController, ReactiveControllerHost } from 'lit';

/**
 * The document's pointer moves, for an element that follows them for a while and not for long: a popover while the
 * pointer is its own or it is open by hover or focus (POP-48), a tooltip while its anchor is hovered (TIP-1), a switch
 * from a press on its control to the release (SWT-19), a list from a press on an item to the release (LST-36), a menu
 * while a touch is held in its area (MNU-60), a drop zone while files are dragged within it (DRZ-7); and, from its
 * connection to its disconnection, a menu or a list of options that notes where each pointer last was, to tell a move
 * from what WebKit sends after a scroll (`PointerMovedController`: MNU-8, SEL-32, CMB-26). A press also hears how it
 * ends — the window's `pointerup` and `pointercancel` — where it gives `ended`. A menu's press that closed a covering
 * submenu (MNU-47), a select's mouse press (SEL-23), a number input's press on a stepper (NMI-27), a resizable frame's
 * on a handle (RSF-10), a press on a carousel, which holds its autoplay (CRL-33), and a touch long-press that opened
 * a tooltip (TIP-3) hear only that: they give no `moved`, so they are no follower of the moves, and no reason for the
 * document's `pointermove` listener.
 *
 * Playwright's WebKit on Linux keeps in every element's style whether the document listens for pointer moves, and
 * how: a `pointermove` listener added to the document or taken off it has the next read of a style restyle and lay out
 * the whole document, and the whole view is painted again. Measured in the image CI runs the browser tests in (2 CPUs)
 * on the Button's documentation page, add or take off one listener and read the layout: 450–500 ms for a listener that
 * may cancel, 8–10 ms for a passive one, nothing for a `mousemove` or a `click` listener; nothing in WebKit on macOS,
 * in Chromium or in Firefox. A popover that added its listener as the pointer came onto it had a press on one of its
 * rows land in that restyle's repaint. A `pointerup` or `pointercancel` listener added to the window or taken off it
 * cost 6–12 ms each there, on a page of 200 buttons, 200 switches and 3,000 rows. So the moves are heard by ONE
 * passive listener on the document and the ends by one passive listener of each type on the window, all in the capture
 * phase, from the first follower's connection to the last one's disconnection — never from one press or hover to the
 * next — and handed to the followers that follow them now (`follow(true)`). The ends are heard at the window, the first
 * place an event passes, so that a release a long press swallows there (`swallowRelease()`, whose listener is added
 * later than these) still ends the press. A follower only reads them: none cancels one (a list cancels the moves of the
 * pointer that carries an item in a listener on itself, which captures that pointer). As with a listener of its own, a
 * follower added while an event is handed out is not handed that event, and one taken off is handed nothing more.
 */
class Heard {
  readonly followers = new Set<(event: PointerEvent) => void>();
  private connected = 0;

  constructor(
    private readonly target: () => EventTarget,
    private readonly types: readonly string[],
  ) {}

  private readonly hear = (event: Event) => {
    const followers = this.followers;
    for (const follower of [...followers]) if (followers.has(follower)) follower(event as PointerEvent);
  };

  connect() {
    if (this.connected++ > 0) return;
    for (const type of this.types) this.target().addEventListener(type, this.hear, { capture: true, passive: true });
  }

  disconnect() {
    if (this.connected === 0 || --this.connected > 0) return;
    for (const type of this.types) this.target().removeEventListener(type, this.hear, { capture: true });
  }
}

const moves = new Heard(() => document, ['pointermove']);
const ends = new Heard(() => window, ['pointerup', 'pointercancel']);

export class DocumentPointerMoves implements ReactiveController {
  private readonly moved: ((event: PointerEvent) => void) | null;
  private readonly ended: ((event: PointerEvent) => void) | undefined;

  /**
   * `moved`, where given, is handed each `pointermove` the document hears while the host follows them; `ended`, where
   * given, each `pointerup` and `pointercancel` the window hears then. A host that hears only how a press ends gives
   * `null` for `moved`: the document's `pointermove` listener is kept only while a host that follows the moves is
   * connected.
   */
  constructor(host: ReactiveControllerHost, moved: ((event: PointerEvent) => void) | null, ended?: (event: PointerEvent) => void) {
    this.moved = moved;
    this.ended = ended;
    host.addController(this);
  }

  hostConnected() {
    if (typeof document === 'undefined') return;
    if (this.moved) moves.connect();
    if (this.ended) ends.connect();
  }

  hostDisconnected() {
    this.follow(false);
    if (typeof document === 'undefined') return;
    if (this.moved) moves.disconnect();
    if (this.ended) ends.disconnect();
  }

  /** Whether the host follows the document's pointer moves and the window's ends, each where it hears them, from now on. */
  follow(on: boolean) {
    const method = on ? 'add' : 'delete';
    if (this.moved) moves.followers[method](this.moved);
    if (this.ended) ends.followers[method](this.ended);
  }

  /** Whether the host follows them now. */
  get following(): boolean {
    return this.moved ? moves.followers.has(this.moved) : !!this.ended && ends.followers.has(this.ended);
  }
}
