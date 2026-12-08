import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DocumentPointerMoves } from './document-pointer-moves.js';

/**
 * Whether a `pointermove` is the pointer moving — what "WHEN a pointer moves onto an option" (SEL-32, CMB-26) and
 * "onto an item" (MNU-8) ask.
 *
 * WebKit sends a `pointermove` (and a `mousemove`) to whatever comes under a pointer at rest once the page, or a box
 * under it, has scrolled: at the very place of the last one, a moment later. Chromium and Firefox send none. A list
 * that took it for a move made the option the content carried under a resting mouse the active one, taking it from the
 * keys: in Safari, a Down Arrow that scrolled a long list, or a field brought into view, lost the active option to the
 * row under the pointer a moment later.
 *
 * Where each pointer last was in the viewport is noted from the document's pointer moves and the window's ends, as
 * `DocumentPointerMoves` hears them: in the capture phase, before any element hears the event, through the page's one
 * set of passive pointer listeners — never a set of its own beside it, whose adding and taking off WebKit on Linux pays
 * for with a restyle of the whole document. Each watcher follows them from its connection to its disconnection; an
 * event is noted once however many watchers are connected, and the places are forgotten when the last is
 * disconnected. `moved(event)` is false for an event at the place the same pointer last was, and true for any other,
 * and for one that was not noted (an event that does not reach the document).
 */
const places = new Map<number, { x: number; y: number }>();
let watchers = 0;
/** The last event noted, and whether it changed its pointer's place. */
let heard: Event | null = null;
let heardMoved = true;

function note(event: PointerEvent) {
  // Each connected watcher is handed the event: the first notes it, and the others find it noted.
  if (event === heard) return;
  const last = places.get(event.pointerId);
  heard = event;
  heardMoved = !last || last.x !== event.clientX || last.y !== event.clientY;
  places.set(event.pointerId, { x: event.clientX, y: event.clientY });
}

/** A pointer that went up or was cancelled — a touch that ended, a pen lifted — leaves no place behind; a mouse keeps its own. */
function forget(event: PointerEvent) {
  if (event.pointerType !== 'mouse') places.delete(event.pointerId);
}

export class PointerMovedController implements ReactiveController {
  // A follower of its own for each watcher, so that one watcher's disconnection leaves the others following.
  private readonly moves: DocumentPointerMoves;

  constructor(host: ReactiveControllerHost) {
    this.moves = new DocumentPointerMoves(
      host,
      (event) => note(event),
      (event) => forget(event),
    );
    host.addController(this);
  }

  hostConnected() {
    watchers++;
    this.moves.follow(true);
  }

  hostDisconnected() {
    // `DocumentPointerMoves` stops following on its own disconnection.
    if (watchers === 0 || --watchers > 0) return;
    places.clear();
    heard = null;
  }

  /** Whether `event`, a `pointermove`, moved its pointer: false where it is at the place that pointer last was. */
  moved(event: PointerEvent): boolean {
    return event === heard ? heardMoved : true;
  }
}
