import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DocumentPointerMoves } from './document-pointer-moves.js';

/**
 * A press the host has answered as it came down, held from its `pointerdown` until its `click` — or, where no click comes
 * (the press ended somewhere else, or was cancelled), until the task after the press ends. The click of a press follows
 * its `pointerup` at once, in the same task; a click that comes later is another one (assistive technology's, a key's),
 * which the host answers as it would any other. A menu's press that closed a covering submenu swallows its click
 * (MNU-47); a select's mouse press, which opened or closed the list as it came down, does not answer it again (SEL-23).
 *
 * The press's end is heard by the listeners `DocumentPointerMoves` keeps from the host's connection, never a pair added
 * for each press (the one the press did not end with would stay behind, and WebKit on Linux restyles the whole document
 * for each). The press is over at the next press `begin()` is told of, at `end()`, and when the host is disconnected:
 * nothing of it is left to swallow the first click of a host connected again.
 */
export class PressUntilClick implements ReactiveController {
  private held = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly ends: DocumentPointerMoves;

  constructor(host: ReactiveControllerHost) {
    host.addController(this);
    this.ends = new DocumentPointerMoves(
      host,
      () => {},
      () => {
        this.ends.follow(false);
        // The click of this press, if it comes, comes in this task: the press is over in the next one.
        this.timer = setTimeout(() => this.end());
      },
    );
  }

  /** The press coming down now is held, from its `pointerdown`; one held before is over. */
  begin() {
    this.end();
    this.held = true;
    this.ends.follow(true);
  }

  /** Whether `click` is the held press's own — the first one while it is held —, which ends it. Call it at each click. */
  take(): boolean {
    if (!this.held) return false;
    this.end();
    return true;
  }

  /** The press is over: no click is its own from now on. */
  end() {
    this.held = false;
    this.ends.follow(false);
    clearTimeout(this.timer);
  }

  hostDisconnected() {
    this.end();
  }
}
