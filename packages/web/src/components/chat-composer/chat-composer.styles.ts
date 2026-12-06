import { css, unsafeCSS } from 'lit';
import { heldFocusGlow } from '../../primitives/focus-ring.js';
import { TARGET_CAPS, rowTargets } from '../../primitives/target.js';
import { heldRadius, heldShape } from '../../styles/shape.js';
import { reducedMotion } from '../../styles/motion.js';
import { typefaceOf } from '../../styles/type.js';

// What the chat composer draws itself and how it arranges what it holds (tokens/comp/chat-composer.tokens.json): the
// capsule — its fill, its lift, its edge and its corners, in two conditions and four states, and while files are
// dragged over it — the places of its members, the strip of attachments, and the counter. The typing, every File item
// and every Button are drawn by their own elements from their own tokens.
//
// Nothing here writes a custom property or reads a token of a member: the capsule
// holds its members, and a custom property on it would be inherited by each of them. So every state is written out
// from its own tokens, and the one length the stylesheet cannot know — a line of the typing area's text, which is the
// member's — is measured by the element and written as rules (`measured()`), never as a property: one constructed
// stylesheet for each line measured, which every instance that measured that line shares (`measuredSheet()`).
// The one property written for the members is the cap of their hit areas (`rowTargets()`, src/primitives/target.ts),
// set on each Button, File picker and slotted control, and on the line and the row that hold them — never on the
// capsule: the channel by which a row tells what it lays out how far to reach, which nothing else reads.
const PREFIX = '--tanrei-comp-chat-composer';
const T = (name: string) => `var(${PREFIX}-${name})`;
const t = (name: string) => unsafeCSS(T(name));
const MOTION = `${T('motion-state-duration')} ${T('motion-state-easing')}`;

/** CCM-41: whether the capsule's shape token is the full step, which is drawn round whatever the smoothing. */
const PILL = `var(${PREFIX}-container-shape-pill, 0)`;

/** CCM-41: the height of a capsule laid out inline with one line of text and no attachment, where one line is `line` high. */
const oneLine = (line: string) => `max(${T('container-height')}, calc(${line} + 2 * ${T('input-padding-block')} + 2 * ${T('container-padding-block')}))`;

/** CCM-41: the capsule's one radius — its shape token, and never more than half the height it has with one line. */
const radius = (line: string) => `min(${T('container-shape')}, calc(${oneLine(line)} / 2))`;

/**
 * CCM-42: where the capsule's glow is read — while the typing area has focus, however it was given — as the focus
 * primitive asks for it: the condition of a style query, or `data-focus-style` where a browser has none.
 */
const focusedCapsule = (focus: string) => (focus === ':focus-visible' ? '.capsule[data-focused]:not([data-disabled])' : ".capsule[data-focus-style='glow'][data-focused]:not([data-disabled])");

/**
 * What depends on one line of the typing area's text (CCM-2, CCM-3, CCM-41), for a line of `line` (a CSS length):
 * the capsule's corners and its glow, which follow the one-line height, and the least height of each group of
 * Buttons, which is the typing area's with one line — so that a Button is centred on a single line and, as lines
 * grow, stays at the bottom edge at the distance it had. The stylesheet has it for a line of no height, which is
 * `container.height` alone; the element adopts it again, for the line it has read from the member, after its
 * stylesheet and in no cascade layer (`measuredSheet()`).
 */
const measured = (line: string): string => `
  ${heldShape('.capsule', radius(line), PILL)}
  ${heldFocusGlow(focusedCapsule, { plain: radius(line), eased: heldRadius(radius(line), PILL) }).cssText}
  .group {
    min-block-size: calc(${line} + 2 * ${T('input-padding-block')});
  }`;

/** One state of one condition: the capsule's fill and lift and the group's opacity, and its edge's color and width. */
const state = (on: string, condition: 'standard' | 'error', name: '' | 'hovered' | 'focused' | 'disabled') => {
  const part = (key: string) => T(`${condition}-${name ? `${name}-` : ''}${key}`);
  return `
  .capsule:where(${on}) {
    background-color: ${part('container-color')};
    box-shadow: ${part('container-elevation')};${name ? `\n    opacity: ${T(`${name}-opacity`)};` : ''}
  }
  .capsule:where(${on}) > .outline::before {
    border-color: ${part('outline-color')};
    border-width: ${T(`${name ? `${name}-` : ''}outline-width`)};
  }`;
};

/**
 * CCM-3: the stacked layout, wherever `on` (a selector of the capsule) holds: the typing area and the send button on the
 * first line, and a break that puts everything else on the lines beneath — the attach button and the leading Buttons
 * from the row's start, wrapping actions.gap apart, the end group at the end of the last line. One box holds both, and
 * each part is placed by its order, so the same rules draw it whatever order the parts stand in. The line and the row
 * stand container.row-gap apart: actions.gap above and below the break's empty line, less what the first line's parts
 * give back below them. The typing area stands container.padding-inline from the start edge, inside the row's padding.
 * The line's parts reach toward the row no further than the middle of container.row-gap, and the row's toward the line.
 */
const stackedRules = (on: string): string => {
  const half = `calc(${T('container-row-gap')} / 2)`;
  return `
  ${on} .line {
    flex-wrap: wrap;
    gap: ${T('actions-gap')};
    padding-inline-start: ${T('container-padding-inline-with-button')};
  }
  ${on} .line::after {
    content: '';
    order: 2;
    flex-basis: 100%;
  }
  ${on} .line > .typing {
    order: 0;
    margin-inline-start: calc(${T('container-padding-inline')} - ${T('container-padding-inline-with-button')});
    margin-block-end: calc(${T('input-padding-block')} + ${T('container-row-gap')} - 2 * ${T('actions-gap')});
  }
  ${on} .line > .send {
    order: 1;
    margin-block-end: calc(${T('container-row-gap')} - 2 * ${T('actions-gap')});
    margin-inline-start: calc(${T('container-gap')} - ${T('actions-gap')});
    ${TARGET_CAPS.bottom}: ${half};
  }
  ${on} .line > .start {
    display: contents;
    ${TARGET_CAPS.top}: ${half};
  }
  ${on} .line > .start > tanrei-file-picker,
  ${on} .line > .start ::slotted([slot='leading']) {
    order: 3;
    align-self: center;
  }
  ${on} .line > .end {
    order: 4;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-self: center;
    margin-inline-start: auto;
    ${TARGET_CAPS.top}: ${half};
  }`;
};

/** What is drawn nowhere and still read: the live region (CCM-30). It names its place, so it widens nothing (src/scroll-box.test.ts). */
const unseen = `
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 1px;
    block-size: 1px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;`;

export const styles = css`
  :host {
    min-inline-size: 0;
  }

  /* ── The capsule (CCM-1, CCM-41) ── one container behind everything it holds: as wide as its layout gives it, as tall
     as what it holds and never less than container.height; filled and lifted by its condition; its edge drawn inside
     its box (.outline::before), so that no state moves what it holds. It is the box of the text (CCM-5): the pointer over its
     own ground is a text pointer, and it answers no press. */
  .capsule {
    box-sizing: border-box;
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-inline-size: 0;
    min-block-size: ${t('container-height')};
    padding-block: ${t('container-padding-block')};
    background-color: ${t('standard-container-color')};
    box-shadow: ${t('standard-container-elevation')};
    cursor: text;
    transition:
      background-color ${unsafeCSS(MOTION)},
      box-shadow ${unsafeCSS(MOTION)},
      opacity ${unsafeCSS(MOTION)};
  }
  /* The edge's box stands over what the capsule holds and draws nothing itself: an element over a text is, to a contrast
     checker (axe's color-contrast, which builds its own paint order and ignores pointer-events), an element covering
     it, and it left the counter unchecked. Its ::before draws the edge, at the same place in the paint order, as no
     element. */
  .outline {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    corner-shape: inherit;
    pointer-events: none;
    visibility: hidden;
  }
  .outline::before {
    content: '';
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border: ${t('outline-width')} solid ${t('standard-outline-color')};
    border-radius: inherit;
    corner-shape: inherit;
    visibility: visible;
    pointer-events: none;
    transition:
      border-color ${unsafeCSS(MOTION)},
      border-width ${unsafeCSS(MOTION)};
  }

  /* CCM-27, CCM-42: each state paints from that state's tokens of the capsule's condition. Every rule has the resting
     rule's specificity, so their order is the precedence: hovered, then focused — the typing area's focus, which the
     element says (data-focused) — then receiving (CCM-23), then disabled over all; the error condition recolors each. */
  ${unsafeCSS(state('[data-error]', 'error', ''))}
  @media (hover: hover) {
    ${unsafeCSS(state(':hover', 'standard', 'hovered'))}
    ${unsafeCSS(state('[data-error]:hover', 'error', 'hovered'))}
  }
  ${unsafeCSS(state('[data-focused]', 'standard', 'focused'))}
  ${unsafeCSS(state('[data-error][data-focused]', 'error', 'focused'))}
  /* CCM-23: receiving — the capsule's own fill and edge, at its own shape and inside its own box: nothing moves. */
  .capsule:where([data-receiving]) {
    background-color: ${t('receiving-container-color')};
  }
  .capsule:where([data-receiving]) > .outline::before {
    border-color: ${t('receiving-outline-color')};
    border-width: ${t('receiving-outline-width')};
  }
  ${unsafeCSS(state('[data-disabled]', 'standard', 'disabled'))}
  ${unsafeCSS(state('[data-error][data-disabled]', 'error', 'disabled'))}
  .capsule:where([data-disabled]) {
    cursor: default;
  }

  /* CCM-41: the corners — one radius at every height — the glow of CCM-42 around them, and the groups' least height. */
  ${unsafeCSS(measured('0px'))}

  /* ── The strip (CCM-43) ── the attachments at the top of the capsule, from the start edge, strip.gap apart: a tile
     at its own size beside its neighbours, aligned to the top of its line; a row across a whole line. A full line wraps;
     nothing scrolls sideways, and no item is cut, shrunk or hidden. Only a File item is drawn in it.
     CCM-35, MOT-5: the strip stands in a box of its own whose height opens and closes when an item is added or removed
     (AnimatedSize, anchored at its start: the items that stay keep their place against the capsule's top edge, and the
     row of the typing area follows the box's end, so it keeps its place against the capsule's bottom edge). The box
     is 0 tall while the strip is not drawn, and clipped only while it moves. */
  .strip-box {
    min-inline-size: 0;
  }
  .strip {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: ${t('strip-gap')};
    min-inline-size: 0;
    padding-block-start: ${t('strip-padding-block-start')};
    padding-inline: ${t('container-padding-inline')};
    margin-block-end: ${t('strip-offset')};
  }
  .strip[hidden] {
    display: none;
  }
  .strip > tanrei-file-item,
  .strip ::slotted(tanrei-file-item) {
    flex: 1 0 100%;
    min-inline-size: 0;
    max-inline-size: 100%;
    cursor: default;
  }
  .strip > tanrei-file-item[form='tile'],
  .strip ::slotted(tanrei-file-item[form='tile']) {
    flex: none;
  }
  .strip ::slotted(:not(tanrei-file-item)) {
    display: none;
  }
  /* CCM-35: while it holds only items that are leaving, the strip is drawn for them and takes no room — they stand
     outside its flow, where they were drawn (the element places them), so the box closes to nothing. */
  .strip[data-empty] {
    padding-block-start: 0;
    margin-block-end: 0;
  }
  /* CCM-35: an item that leaves takes no press (it is inert as well). */
  .strip > tanrei-file-item[data-leaving],
  .strip ::slotted([data-leaving]) {
    pointer-events: none;
  }
  /* CCM-35: what the element measures in one task and never draws — the strip as it was drawn, without the items the
     product has just added. Important, so that no style of the page's lays them out in that task. */
  .strip ::slotted([data-tanrei-away]) {
    display: none !important;
  }

  /* CCM-4: the query container of the layout — the capsule's inline size, never the window's (stackedSheet()). A box
     inside the capsule, so that the strip is as wide as its items make it, and the capsule as wide as both (.extent). */
  .lines {
    container-type: inline-size;
  }
  /* CCM-1: as wide as the line's parts, where the capsule is as wide as what it holds (a box as wide as its content): a
     query container has no width of its own, so the element writes the line's least and most widths, as it measured
     them, as this grid's one track, which takes no room and draws nothing. */
  .extent {
    display: grid;
    block-size: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  /* ── The line being written (CCM-2, CCM-3) ── the typing area takes the room the others leave, with
     input.padding-block above its first line and below its last. Inline it stands between its two groups; stacked,
     before the send button alone, with the row beneath in the same box (stackedRules()). Everything beside it stays
     at the bottom edge of the line as the text grows. Each part is placed by its order, never by where it stands among
     the others: the layout is drawn from the capsule's width by the stylesheet, in the frame the width changes, and the
     element puts the parts in the order of what is drawn, for the focus order, after that frame's layout (CCM-4). */
  .line {
    display: flex;
    align-items: flex-end;
    min-inline-size: 0;
    padding-inline: ${t('container-padding-inline')} ${t('container-padding-inline-with-button')};
  }
  .line[data-start] {
    padding-inline-start: ${t('container-padding-inline-with-button')};
  }
  /* The typing area is the embedded text input itself, its input.padding-block a margin of its own here: a box round it
     would be one more box above it that settling reads (src/primitives/motion.ts) for each composer. */
  .typing {
    order: 1;
    flex: 1 1 0;
    min-inline-size: 0;
    margin-block: ${t('input-padding-block')};
  }
  /* A group of Buttons, and the counter among them: centred on one line, actions.gap apart. */
  .group {
    display: flex;
    flex: none;
    align-items: center;
    gap: ${t('actions-gap')};
    max-inline-size: 100%;
    cursor: default;
  }
  /* container.gap between a group and the typing area; the send button is the last of the group after it. */
  .line > .start {
    margin-inline-end: ${t('container-gap')};
  }
  .line > .end {
    order: 2;
    margin-inline-start: ${t('container-gap')};
  }
  .line > .send {
    order: 3;
    margin-inline-start: ${t('container-gap')};
  }
  .line[data-end] > .send {
    margin-inline-start: ${t('actions-gap')};
  }
  /* CCM-7, CCM-8: a Button keeps the size, the variant and the width the product gave it; none shrinks. */
  .group > tanrei-file-picker,
  ::slotted([slot='leading']),
  ::slotted([slot='trailing']),
  ::slotted([slot='send']),
  ::slotted([slot='stop']),
  ::slotted([slot='attach']) {
    flex: none;
  }
  /* BTN-5: each Button of a group, or of the row beneath, reaches its target toward the next no further than the middle
     of actions.gap. They stand in several slots and groups, so every one takes the half gap on both sides; toward the
     typing area and the capsule's edge that is less than the room there. */
  ${rowTargets('.group > :is(tanrei-file-picker, tanrei-button)', `${t('actions-gap')}`)}
  ${rowTargets('::slotted([slot])', `${t('actions-gap')}`)}
  /* CCM-3: stacked by layout="stacked" (data-turn), or by the capsule's width (the element's stylesheet of the width,
     stackedSheet()). */
  ${unsafeCSS(stackedRules(".capsule[data-turn='stacked']"))}
  /* CCM-35: the glyph that goes out while the send and the stop button change places, drawn in place over the one that
     comes in (the Button centres both in its icon box) until its fade has ended. */
  .send > tanrei-button > [data-leaving] {
    position: absolute;
    pointer-events: none;
  }

  /* ── The counter (CCM-19) ── on one line, as text of its own direction, in digits of equal width; and, measured and
     never drawn, the counter as wide as it is with maxLength characters (CCM-4). */
  .counter,
  .widest {
    flex: none;
    ${typefaceOf(t, 'counter-typescale')}
    letter-spacing: ${t('counter-typescale-letter-spacing')};
    font-variant-numeric: tabular-nums;
    color: ${t('counter-color')};
    white-space: nowrap;
    unicode-bidi: isolate;
    transition: color ${unsafeCSS(MOTION)};
  }
  .counter[data-over] {
    color: ${t('counter-error-color')};
  }

  /* CCM-4: the capsule's width as the element watches it — as wide as the capsule, no height whatever the layout, drawn
     nowhere and taking no room. */
  .capsule > .width {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    block-size: 0;
    visibility: hidden;
    pointer-events: none;
  }
  /* CCM-4: the width under which it is laid out stacked, as a length the element reads; it is drawn nowhere, takes
     no room and — inside a box that clips — widens nothing. */
  .measures {
    position: absolute;
    inset: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }
  .probe {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: ${t('layout-inline-min-width')};
    block-size: 0;
  }
  /* CCM-4: and what the inline layout needs beside the parts it puts on the typing area's line — the typing area's
     least width with the end padding and the gap before what follows it; the start padding and the gap after the
     group before it, or the start padding where no group is there; and the gap between two parts of a group. The
     counter is measured as wide as it is with maxLength characters (.widest, with the counter's text), so that no count changes the layout. */
  .probe[data-of='input'] {
    inline-size: calc(${t('layout-input-min-width')} + ${t('container-padding-inline-with-button')} + ${t('container-gap')});
  }
  .probe[data-of='start'] {
    inline-size: calc(${t('container-padding-inline-with-button')} + ${t('container-gap')});
  }
  .probe[data-of='padding'] {
    inline-size: ${t('container-padding-inline')};
  }
  .probe[data-of='gap'] {
    inline-size: ${t('actions-gap')};
  }
  .probe[data-of='edge'] {
    inline-size: ${t('container-padding-inline-with-button')};
  }
  .widest {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
  }
  /* CCM-35: the times and the curves of the motions the element runs itself — the items' fades and moves, then the
     glyph's cross-fade — as the cascade computes them (a duration token is an expression: it is computed through a
     real property, here one that moves nothing). */
  .timing {
    position: absolute;
    transition-property: none;
    transition-duration: ${t('motion-resize-duration')}, ${t('motion-glyph-fade-duration')};
    transition-timing-function: ${t('motion-resize-easing')}, ${t('motion-state-easing')};
  }

  /* CCM-30: the one live region is drawn nowhere and still read. */
  .announce {${unsafeCSS(unseen)}
  }

  /* CCM-35: where motion is reduced a change of state is made at once. */
  ${reducedMotion(css`
    .capsule,
    .outline::before,
    .counter {
      transition: none;
    }
  `)}

  /* CCM-33: with a person's own colors the capsule stands on the platform's background with an edge in its text color
     at rest and in error; in its highlight at the focused width while the typing area has focus, and at twice the
     receiving width while it is receiving; in its disabled text color while disabled. The counter is text. */
  @media (forced-colors: active) {
    .capsule,
    .capsule:where([data-error], :hover, [data-focused], [data-receiving], [data-disabled]) {
      background-color: Canvas;
      box-shadow: none;
    }
    .capsule > .outline::before,
    .capsule:where([data-error], :hover) > .outline::before {
      border-color: CanvasText;
      border-width: ${t('outline-width')};
    }
    .capsule:where([data-focused]) > .outline::before {
      border-color: Highlight;
      border-width: ${t('focused-outline-width')};
    }
    .capsule:where([data-receiving]) > .outline::before {
      border-color: Highlight;
      border-width: calc(2 * ${t('receiving-outline-width')});
    }
    .capsule:where([data-disabled]) > .outline::before {
      border-color: GrayText;
      border-width: ${t('outline-width')};
    }
    .counter,
    .counter[data-over] {
      color: CanvasText;
    }
  }
`;

/** The stylesheets constructed from what instances measured, by their text, each shared by every instance that measured the same. */
const sharedSheets = new Map<string, CSSStyleSheet>();

/** One constructed stylesheet of `text`, shared; null where a browser cannot construct one. */
const sharedSheet = (text: string): CSSStyleSheet | null => {
  if (typeof CSSStyleSheet === 'undefined') return null;
  let sheet = sharedSheets.get(text);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    sharedSheets.set(text, sheet);
  }
  return sheet;
};

/**
 * CCM-41: the rules of `measured()` for a line of `line` (a length in px), as one constructed stylesheet that every
 * composer whose typing area has that line adopts — so a page of a hundred composers holds the sheets one holds. Null
 * where a browser cannot construct a stylesheet: the line of no height then stands.
 */
export const measuredSheet = (line: string): CSSStyleSheet | null => sharedSheet(measured(line));

/**
 * CCM-4: the stacked layout while the capsule is narrower than `under` (a length in px: the larger of
 * `layout.inline-min-width` and what the inline layout needs beside the typing area, as the element measured them), for
 * a capsule whose layout its width decides (`data-turn="auto"`). A custom property cannot stand in a `@container`
 * condition, so the width is written in the rule as a number; and the layout turns in the layout of the frame the
 * capsule's width changes in, so that nothing is written in a resize observer's report for it. Shared as
 * `measuredSheet()` is; null where a browser cannot construct a stylesheet.
 */
export const stackedSheet = (under: string): CSSStyleSheet | null =>
  sharedSheet(`@container (inline-size < ${under}) {${stackedRules(".capsule[data-turn='auto']")}\n}`);
