// The gap an outlined field's floated label opens in the outline's top edge (TXI-13, SEL-15, CMB-8): the lengths that
// the floated label, the copy its lines are measured by and the outline's pieces must agree on, as CSS expressions.
// Each is resolved in the container (the box that names the shape, src/styles/shape.ts), which holds the label, its
// copies and the outline, and reads its private properties `--_pad` and `--_end` and its corner.
//
// The label starts at the padding, and the gap notch-padding before it, after the start piece. The gap's cap is the
// label's room and notch-padding past its end, counted from where the gap starts: given the label's own cap, from its
// earlier start, the gap would end notch-padding before a label as wide as its room, and the outline would cross the
// label's last letters. The label's room ends where the gap can still hold it with notch-padding to spare and leave
// the end piece its corner whole: an end padding narrower than the corner and notch-padding (a small field beside a
// glyph, a larger corner) gives the label less room, never the outline less corner.

/** The box's corner, as drawn (src/styles/shape.ts). */
const CORNER = 'calc(var(--tanrei-corner-radius) * var(--_corner-scale))';

/**
 * The lengths of an outlined field's gap, for the comp token family `box` (`--tanrei-comp-input-box`):
 *
 * - `start`: the outline's start piece — its corner whole, and at least the padding less notch-padding, where the gap
 *   opens notch-padding before the label;
 * - `labelMax`: the widest a floated label (and the copy it is measured by) is drawn — from the padding to the end
 *   padding, or to the end corner and notch-padding, whichever leaves the label less;
 * - `gapMax`: the widest the gap opens — from the start piece to notch-padding past the label's room, so that it holds
 *   the label's line whole with notch-padding to spare and stops at the end corner.
 */
export function outlineGap(box: string): { start: string; labelMax: string; gapMax: string } {
  const padding = `var(${box}-outline-notch-padding)`;
  const start = `max(${CORNER}, calc(var(--_pad) - ${padding}))`;
  const end = `max(var(--_end), calc(${CORNER} + ${padding}))`;
  return {
    start,
    labelMax: `calc(100% - var(--_pad) - ${end})`,
    gapMax: `calc(100% - ${start} - ${end} + ${padding})`,
  };
}
