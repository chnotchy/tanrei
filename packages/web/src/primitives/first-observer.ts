// The page's first resize observer, which the frame's read phase (src/primitives/read-phase.ts) and settling
// (`Settle`, src/primitives/motion.ts) share: each element it watches says what to read as it is reported, and every read
// of a report is made before any write that follows from them (`readThenWrite`).
//
// A frame tells its observers of sizes one after another, in the order they started to observe, after its layout: the
// first is told with nothing written since, and what it reads costs nothing. What one observer writes makes the next
// one's read style and lay out the page there and then. So whatever reads in a report reads here, in one report: the
// phase's reads (the root element's report, which it asked for) and settling's question of an element first drawn
// (whether a transition the showing began runs in it), and only then the writes — the phase's, and the hold of an
// element first drawn, which a component's own observer, told after, finds written.
//
// It is made with the module, before the elements that observe make their observers, and kept observing an element in
// no document, whose one report (its first, at no size: every engine makes it) asks for nothing: WebKit forgets an
// observer that observes nothing, and counts it from its next `observe()`. Never `observe()` with it from an
// observer's report: an element given to an observer in the middle of the reports of a frame, no deeper in the tree
// than the last one reported, is left for the next frame, and the browser reports an error ("ResizeObserver loop
// completed with undelivered notifications").
import { type PhaseRead, readThenWrite } from './read-together.js';

/**
 * By each element the observer watches, what its report asks to read, given the element: the reads, each returning its
 * write. Weak: an element no longer watched is never reported, and what it asked goes with it; one that has no entry (the
 * element in no document) asks for nothing.
 */
export const reports = new WeakMap<Element, (target: Element) => PhaseRead[]>();

/** The observer, where the engine has one. */
export const firstObserver: ResizeObserver | null =
  typeof ResizeObserver == 'function' ? new ResizeObserver((entries) => readThenWrite(entries.flatMap(({ target }) => reports.get(target)?.(target) ?? []))) : null;
firstObserver?.observe(new Image());
