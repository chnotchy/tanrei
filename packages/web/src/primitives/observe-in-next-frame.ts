// What gives an element to a resize observer gives it in the next frame callback, never where it decides to.
//
// A frame reports the sizes its observers watch one report after another, after its layout, and in each report only the
// boxes deeper than every box reported before it in that frame. An element given to an observer in a report, or in the
// microtasks that follow one — a render, an `await`, a callback of a product's own resize observer that opens an
// overlay — is a new box at its first size: one no deeper than the last box reported is left for the next frame, and
// the browser raises "ResizeObserver loop completed with undelivered notifications" (src/primitives/first-observer.ts).
// Nothing tells a component that it runs in a report: a product's report looks like any other turn.
//
// Given in a frame callback, before that frame's layout, each element is reported after it, at its first size, which no
// report has told yet. From a frame callback the next one is the next frame's: an element is then reported a frame
// later, at the size it has by then, and what changed meanwhile is told there — the component draws in the frame of the
// change from what it reads itself (a check, a fit), not from the report.

/** Asks for `observe` in the next frame callback: once, however often it is asked before then (`ask`), or not (`cancel`). */
export const observeInNextFrame = (observe: () => void) => {
  let frame = 0;
  return {
    ask() {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        observe();
      });
    },
    cancel() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
};
