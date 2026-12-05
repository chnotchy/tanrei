import type { ReactiveController, ReactiveControllerHost } from 'lit';

/**
 * The document's pointer moves, for an element that follows them for a while and not for long: a popover while the
 * pointer is its own or it is open by hover or focus (POP-48), a tooltip while its anchor is hovered (TIP-1), a switch
 * from a press on its control to the release (SWT-19), a list from a press on an item to the release (LST-36), a menu
 * while a touch is held in its area (MNU-60), a drop zone while files are dragged within it (DRZ-7).
 *
 * Playwright's WebKit on Linux keeps in every element's style whether the document listens for pointer moves, and
 * how: a `pointermove` listener added to the document or taken off it has the next read of a style restyle and lay out
 * the whole document, and the whole view is painted again. Measured in the image CI runs the browser tests in (2 CPUs)
 * on the Button's documentation page, add or take off one listener and read the layout: 450–500 ms for a listener that
 * may cancel, 8–10 ms for a passive one, nothing for a `mousemove` or a `click` listener; nothing in WebKit on macOS,
 * in Chromium or in Firefox. A popover that added its listener as the pointer came onto it had a press on one of its
 * rows land in that restyle's repaint. So the moves are heard by ONE passive listener on the document, in the capture
 * phase, from the first follower's connection to the last one's disconnection — never from one hover to the next —
 * and handed to the followers that follow them now (`follow(true)`). A follower only reads the moves: none cancels one
 * (a list cancels the moves of the pointer that carries an item in a listener on itself, which captures that pointer).
 */
const followers = new Set<(event: PointerEvent) => void>();
let connected = 0;

function hear(event: PointerEvent) {
  for (const follower of followers) follower(event);
}

export class DocumentPointerMoves implements ReactiveController {
  private readonly listener: (event: PointerEvent) => void;

  /** `listener` is handed each `pointermove` the document hears while the host follows them. */
  constructor(host: ReactiveControllerHost, listener: (event: PointerEvent) => void) {
    this.listener = listener;
    host.addController(this);
  }

  hostConnected() {
    if (typeof document === 'undefined') return;
    if (connected++ > 0) return;
    document.addEventListener('pointermove', hear, { capture: true, passive: true });
  }

  hostDisconnected() {
    followers.delete(this.listener);
    if (typeof document === 'undefined' || connected === 0) return;
    if (--connected > 0) return;
    document.removeEventListener('pointermove', hear, { capture: true });
  }

  /** Whether the host follows the document's pointer moves from now on. */
  follow(on: boolean) {
    if (on) followers.add(this.listener);
    else followers.delete(this.listener);
  }

  /** Whether the host follows them now. */
  get following(): boolean {
    return followers.has(this.listener);
  }
}
