// Two moments to read the layout or the cascade in, with every other element that asks: the frame's read phase
// (`readInPhase`), and the end of the turn of a render (`readTogether`, src/primitives/read-together.ts, re-exported
// here).
//
// The frame's read phase: one moment of each frame, after its layout and before it is painted, in which every element
// that asked reads the layout or the cascade — all of them first, then each writes what follows from what it read.
//
// A read of a box or of a computed style in an element's own turn (its connection, its update, a microtask of its own)
// has the browser style and lay out the page for that read, there and then. While a page is still loading, each module
// that defines its elements upgrades them in a task of its own, and a page that draws ten kinds of component pays for
// ten styles of the whole page before its first frame — on a long page, a tenth of a second each. A read here costs
// nothing: the frame has just been laid out for its paint, and the reads all come before the first write. What the
// writes change is styled and laid out again in the same frame, before it is painted, so the first frame painted shows
// it: nothing is drawn wrong and then corrected.
//
// The moment is a resize observer's: a frame delivers the first report of an element just observed after its layout,
// and the page's first observer (src/primitives/first-observer.ts, which says why it is first) is given the document's
// root element in a frame callback of its own each time the phase is asked for, and lets it go when it reports
// (`src/primitives/read-phase.test.ts` holds the order in every engine). A request that arrives while the phase runs
// waits for the next frame's. A root element with no box (a document that is not rendered) is reported never: its
// reads are made in a task after the frame instead. Where there is no resize observer they are made in the frame
// callback, before its layout — one style and layout for all of them, still.
//
// What is read here is read a frame later than in the element's own turn. Do not use it for what a script that waits
// for the element (`updateComplete`) must find in place, nor for a read whose answer the element's first style must
// have (a presentation that motion is drawn from: what is styled once is drawn from, MOT-3 aside).

import { firstObserver, reports } from './first-observer.js';
import { type PhaseRead, readThenWrite } from './read-together.js';

export { type PhaseRead, readTogether } from './read-together.js';

/** What has asked to read in the next phase, by who asked: a second request of the same owner replaces the first. */
const queued = new Map<object, PhaseRead>();
let frame = 0;
let observing = false;

/**
 * The reads queued, in the order they were asked for, taken off the queue: the root element's report asks for them
 * (with every other read of that report, before any write), or the task after the frame where it is not reported.
 */
function due(): PhaseRead[] {
  if (observing) {
    observing = false;
    firstObserver?.unobserve(document.documentElement);
  }
  const reads = [...queued.values()];
  queued.clear();
  return reads;
}

// The first report the observer makes after the module is run — of an element in no document, which every engine
// reports once — reads what was asked by then, without a frame callback: where frame callbacks are held (a test's
// page clock holds `requestAnimationFrame` with its timers) the elements that asked as the page was built are read all
// the same, as the frame's layout leaves them.
if (firstObserver) {
  const nothing = document.createElement('div');
  reports.set(nothing, due);
  firstObserver.observe(nothing);
}

function schedule() {
  if (frame || observing || typeof requestAnimationFrame !== 'function') return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!queued.size) return;
    // One element's failure is not another's: every read and write runs, and the first failure is the phase's.
    if (!firstObserver) return readThenWrite(due());
    observing = true;
    reports.set(document.documentElement, due);
    firstObserver.observe(document.documentElement);
    // Reported in this frame, after its layout, unless the root element has no box: then after the frame.
    setTimeout(() => {
      if (observing) readThenWrite(due());
    });
  });
}

/**
 * Asks for `read` in the next frame's read phase, after its layout: every read of the phase runs before any write it
 * returns. `owner` asks once per phase: a later request replaces the read it asked for, in its place in the order.
 * Returns a function that withdraws the request.
 */
export function readInPhase(owner: object, read: PhaseRead): () => void {
  queued.set(owner, read);
  schedule();
  return () => {
    if (queued.get(owner) === read) queued.delete(owner);
  };
}

/** Withdraws what `owner` asked to read in the next phase. */
export function cancelPhaseRead(owner: object): void {
  queued.delete(owner);
}

// Reading together in the task of the render (`readTogether`): src/primitives/read-together.ts, re-exported here.
