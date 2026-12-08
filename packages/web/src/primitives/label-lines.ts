/** The copies' own widths, unrounded, as their resize observer last reported them (`noteCopySizes`). */
const reported = new WeakMap<Element, number>();

/**
 * How far a computed width read as a string may be from the width laid out: Chromium serializes it to six significant
 * digits ("127.453px" for 127.453125 px), a relative error of at most 5e-6.
 */
const SERIALIZED = 1e-5;

/**
 * Keeps the widths a resize observer of the copies reports: the element that observes them hands its report here
 * before it asks for the read. A report's sizes are the layout's own, never rounded; it writes nothing.
 */
export function noteCopySizes(entries: readonly ResizeObserverEntry[]) {
  for (const entry of entries) reported.set(entry.target, entry.contentRect.width);
}

/**
 * How much an ancestor scales the copy (a dialog opening): the box drawn over the copy's own width. The own width is
 * the one its observer last reported where that is the width laid out now (the computed width agrees within its
 * serialization), and the computed width otherwise (not reported yet, or changed since). A box that agrees with the
 * computed width within its serialization is not scaled: divided by a width rounded to six digits, an unscaled line
 * would be written a hair narrower than it is laid out, and laid out a whole layout unit short of its own width.
 *
 * Under a scale the widest line is still not exact: the line's rects are read transformed, which carries the engine's
 * own error (up to about 1e-5 px in Chromium and WebKit, and up to 0.02 px in Firefox at a scale of 0.37, where text is
 * placed in sixtieths of a scaled pixel), and a scale that ends (a dialog that has opened) reports no resize, so what
 * was measured under it is kept. TODO: measure the copies again once an ancestor's scale has ended, so that a field
 * shown by a scaling entrance has its gap to the unit too.
 */
function scaleOf(copy: HTMLElement, drawn: number): number {
  const computed = Number.parseFloat(getComputedStyle(copy).width);
  if (!(drawn > 0 && computed > 0)) return 1;
  if (Math.abs(drawn - computed) <= computed * SERIALIZED) return 1;
  const own = reported.get(copy);
  return drawn / (own !== undefined && Math.abs(own - computed) <= computed * SERIALIZED ? own : computed);
}

/**
 * The lines a copy of a floating label is laid out in, and the width of the widest, in the copy's own (untransformed)
 * pixels (TXF-13, SEL-15: a label that does not fit on one line wraps, and the field gives its lines their room). Each
 * line is the run of text fragments that share a vertical band; a copy that is not laid out has one line, and says so
 * (`laidOut`: no box to count them in, so the count is no measure).
 *
 * The copy is an element the component never draws, laid out as the label is in one of its two positions (resting in
 * the value's line, or floated): the component counts both, and writes the counts where its styles read them.
 */
export function labelLines(copy: HTMLElement | null): { count: number; widest: number; laidOut: boolean } {
  if (!copy) return { count: 1, widest: 0, laidOut: true };
  const range = document.createRange();
  range.selectNodeContents(copy);
  const lines: { top: number; bottom: number; left: number; right: number }[] = [];
  const rects = Array.from(range.getClientRects())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .sort((a, b) => a.top - b.top);
  for (const rect of rects) {
    const middle = (rect.top + rect.bottom) / 2;
    const line = lines.find((l) => middle >= l.top && middle <= l.bottom);
    if (line) {
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
    } else lines.push({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right });
  }
  // The copy's box (one: it is positioned, so a block), which a copy that is not rendered (itself or an ancestor
  // `display: none`) does not have: its lines are then laid out nowhere, and say nothing (`laidOut`). Read as the copy's
  // rects, the one read that also says whether there is a box: a rendered copy costs no read more.
  const [box] = copy.getClientRects();
  const scale = box ? scaleOf(copy, box.width) : 1;
  return { count: Math.max(1, lines.length), widest: Math.max(0, ...lines.map((l) => (l.right - l.left) / scale)), laidOut: !!box };
}
