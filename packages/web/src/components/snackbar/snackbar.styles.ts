import { css, unsafeCSS } from 'lit';
import { TARGET_CAPS, appearStyles, focusRing, focusRingBox, iconGlyph, neighbourTarget, pressHold, rippleStyles, SCROLL_HOLD_INSET, stateRules, type Tone, whenChosen } from '../../primitives/index.js';
import { productText } from '../../styles/product-text.js';
import { cornerRadius, shape } from '../../styles/shape.js';
import { scriptTracking } from '../../styles/script-tracking.js';
import { reducedMotion } from '../../styles/motion.js';
import { typefaceOf } from '../../styles/type.js';

// Every visual value is a token (tokens/comp/snackbar.tokens.json). The action is the snackbar's one control of its own:
// it has its container and content colors per state, and its geometry under `controls.*`. The expand and close buttons
// are small Tanrei Buttons (SNK-34), drawn from Button's own tokens in the tone the snackbar gives them. The bar itself
// answers no state.
//
// A snackbar has ten forms (SNK-21, SNK-30): its status (default, info, warning, error, success), on a surface of the
// scheme or drawn inverse. A form is a condition written as a one-word prefix — none, `<status>`, `inverse`,
// `inverse-<status>` — inside each control value (`action-hovered-inverse-info-container-color`) and before the bar's
// own parts (`inverse-info-container-color`, `inverse-info-focus-ring-color`). Each form's block hands its tokens to the
// same private properties, so being drawn inverse changes colors and nothing else.
const PREFIX = '--tanrei-comp-snackbar';
const T = (name: string) => `var(${PREFIX}-${name})`;
const t = (name: string) => unsafeCSS(T(name));
/**
 * MDL-2: the room the window gains on a side while a modal overlay holds the page's scroll, which the host's box adds to
 * its inset on that side, so that it stays where it was.
 */
const held = (side: keyof typeof SCROLL_HOLD_INSET) => unsafeCSS(`var(${SCROLL_HOLD_INSET[side]}, 0px)`);
/**
 * A part's color drawn at one of the component's opacities (SNK-21, SNK-31, SNK-32, SNK-33): the color mixed with
 * transparent, never the element's `opacity`, so nothing else in or around that part fades with it — the focus
 * indicator, a ripple, a child, the bar. At 1 it is the color; at 0 it draws nothing.
 */
const faded = (color: string, opacity: string) => unsafeCSS(`color-mix(in srgb, ${color} calc(${T(opacity)} * 100%), transparent)`);

/** SNK-17: the bar's entrance and exit, on the snackbar's own tokens (each aliases the toast role, or a curve's role). */
const ENTER = { duration: T('motion-enter-duration'), easing: T('motion-enter-easing') };
const EXIT = { duration: T('motion-exit-duration'), easing: T('motion-exit-easing') };

export const STATUSES = ['info', 'warning', 'error', 'success'] as const;
const STATES = { '': '-r', hovered: '-h', focused: '-f', pressed: '-p' } as const;
/** `comp.snackbar.container.inverse`, the system's choice (SNK-30). The first value is the default, and what an unknown name is. */
export const INVERSE = ['off', 'on'] as const;
/** The choice as the host carries it: its `inverse` attribute's, or — unset — the component token's (the choice's NAME). */
export const INVERSE_PROPERTY = '--_inverse';
/** The component token itself: the system's choice as the cascade gives it to the host, whatever its attribute says. */
export const INVERSE_TOKEN = `${PREFIX}-container-inverse`;
/** The action's colors in every state, as `--_c-h` (container, hovered), `--_o-p` (content, pressed)… in one form. */
const controlBlock = (control: 'action', selector: string, form = '') =>
  `${selector} {\n${Object.entries(STATES)
    .flatMap(([state, suffix]) => {
      const name = [control, state, form].filter(Boolean).join('-');
      return [`  --_c${suffix}: var(${PREFIX}-${name}-container-color);`, `  --_o${suffix}: var(${PREFIX}-${name}-content-color);`];
    })
    .join('\n')}\n}`;
/**
 * The bar's own colors in one form, as `--_bar`, `--_title`, `--_text`, `--_icon` (a status form's glyph), `--_edge` (a
 * status form's edge, SNK-31) and `--_focus` (the outer stroke of the focus indicator drawn on this bar, SNK-3); and the
 * tone of the expand and close Buttons (SNK-34): the form's message color and its focus color, as `--_button-tone` and
 * `--_button-tone-focus`, which the Buttons inherit.
 */
const barBlock = (selector: string, form: string, glyph: boolean) => {
  const part = (name: string) => `var(${PREFIX}-${form ? `${form}-` : ''}${name})`;
  return `${selector} {
  --_bar: ${part('container-color')};
  --_title: ${part('title-color')};
  --_text: ${part('supporting-text-color')};${glyph ? `\n  --_icon: ${part('icon-color')};\n  --_edge: ${part('outline-color')};` : ''}
  --_focus: ${part('focus-ring-color')};
  --_button-tone: ${part('supporting-text-color')};
  --_button-tone-focus: ${part('focus-ring-color')};
}`;
};
/**
 * SNK-34, BTN-45: the tone the snackbar gives its expand and close Buttons, the same words in every form: each form's
 * block above sets the two custom properties on the bar, and a Button reads them where it is drawn, so a change of form
 * (SNK-30) recolors it at once. The names are the snackbar's own and no Button's.
 */
export const BUTTON_TONE: Tone = { color: 'var(--_button-tone)', focus: 'var(--_button-tone-focus)' };
/** The five forms of `bar` on a surface (`inverse` false) or drawn inverse: each status's block, the default's first. */
const formBlocks = (bar: string, inverse: boolean) =>
  (['default', ...STATUSES] as const)
    .map((status) => {
      const form = [inverse ? 'inverse' : '', status === 'default' ? '' : status].filter(Boolean).join('-');
      const of = `${bar}[data-status='${status}']`;
      return `${barBlock(of, form, status !== 'default')}
${controlBlock('action', `${of} .action`, form)}`;
    })
    .join('\n');

/** Where each state is read (SNK-2): on the control (a native button). */
const on = (state: string) => `.control${state}`;
const paint = (suffix: string, container = true) => `${container ? `\n    background: var(--_c${suffix});` : ''}
    color: var(--_o${suffix});`;
/** A line of the message, and of the title: the controls and the glyph are centred on the text's first line (SNK-29). */
const lineOf = (text: string) => `calc(${T(`${text}-typescale-line-height`)} * ${T(`${text}-typescale-font-size`)})`;

export const styles = css`
  :host {
    /* One row that shrinks to the height it is given (SNK-19, SNK-25), so the bar's own height is definite. */
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    /* The bar is as wide as its content between its bounds, never wider than the space it has (SNK-14); in place, the
       height it is given stands for its host's area (SNK-19). */
    max-inline-size: 100%;
    max-block-size: 100%;
    /* SNK-30: whether it is drawn inverse — the system's choice (its NAME, as the cascade gives it here)… */
    ${unsafeCSS(INVERSE_PROPERTY)}: ${t('container-inverse')};
  }
  /* …unless the snackbar says so itself: the inverse attribute (true), or inverse="false". */
  :host([inverse]) {
    ${unsafeCSS(INVERSE_PROPERTY)}: on;
  }
  :host([inverse='false' i]) {
    ${unsafeCSS(INVERSE_PROPERTY)}: off;
  }
  /* SNK-13: shown by its host as a manual popover — in the top layer and, at the bottom (the default, and what an
     unknown placement is), at the bottom of the window, centred between the side insets and the margin inside them, the
     margin above the higher of the safe area's bottom inset and what the frame keeps over the bottom of the window (the
     navigation bar of <tanrei-app-shell>, APS-17, or a product's own bar that sets the same property), and above the
     keyboard by as much again, so it never covers a bottom navigation bar. None of the browser's popover box. Each side
     inset is the safe area's on that side with the room the window gains there while a modal overlay holds the page's
     scroll (MDL-2), so that it does not move then. */
  :host([popover]) {
    --_inset-left: calc(env(safe-area-inset-left, 0px) + ${held('left')});
    --_inset-right: calc(env(safe-area-inset-right, 0px) + ${held('right')});
    /* What the frame keeps over the top of the window (its header, APS-17) and over its bottom, whatever scrolls, or the
       safe area's inset where that is more. */
    --_inset-top: max(env(safe-area-inset-top, 0px), var(--tanrei-app-shell-window-inset-top, 0px));
    --_inset-bottom: max(env(safe-area-inset-bottom, 0px), var(--tanrei-app-shell-window-inset-bottom, 0px));
    box-sizing: border-box;
    position: fixed;
    inset: auto var(--_inset-right) calc(${t('container-margin')} + var(--_inset-bottom) + var(--tanrei-snackbar-keyboard, 0px)) var(--_inset-left);
    inline-size: fit-content;
    max-inline-size: calc(100% - 2 * ${t('container-margin')} - var(--_inset-left) - var(--_inset-right));
    /* SNK-25: the host's area — the window less the margin above and below, inside the safe area, clear of what the
       frame keeps over its top and its bottom, above the keyboard. */
    max-block-size: calc(100dvh - 2 * ${t('container-margin')} - var(--_inset-top) - var(--_inset-bottom) - var(--tanrei-snackbar-keyboard, 0px));
    margin: 0 auto;
    border: 0;
    padding: 0;
    overflow: visible;
    background: transparent;
    color: inherit;
  }
  /* In the window, "the space it has" is the window less the margin on each side, inside the safe area's side insets. */
  :host([popover]) :is(.bar, .room) {
    --_room: calc(100vw - 2 * ${t('container-margin')} - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
    min-inline-size: min(${t('container-min-width')}, var(--_room));
    max-inline-size: min(${t('container-max-width')}, var(--_room));
  }
  :host([popover]:not(:popover-open)) {
    display: none;
  }
  /* MOT-7: shown, the host is a box round the bar that draws nothing, and would take a press where the bar takes none
     (appearStyles(), while the bar is closed or leaving): it takes no pointer itself, and the bar takes it while open. */
  :host([popover]) {
    pointer-events: none;
  }
  :host([popover]) .bar.open {
    pointer-events: auto;
  }
  /* SNK-35: at the top end — the margin below the top edge and from the end edge, inside the safe area and below what
     the frame keeps over the top of the window (the header of <tanrei-app-shell>, APS-17, or a product's own frame
     that sets the same property), so it never covers a top app bar. The end side is the direction's, and so is the
     safe-area inset on that side, with the room the window gains on that side while the page's scroll is held (MDL-2).
     Its area (SNK-25, SNK-37) is the one every placement has: below what the frame keeps over the top of the window. */
  :host([popover][placement='top-end']) {
    --_inset-start: var(--_inset-left);
    --_inset-end: var(--_inset-right);
    inset: calc(${t('container-margin')} + var(--_inset-top)) auto auto auto;
    inset-inline-end: calc(${t('container-margin')} + var(--_inset-end));
    margin: 0;
    max-inline-size: calc(100% - 2 * ${t('container-margin')} - var(--_inset-start) - var(--_inset-end));
    /* In a compact window (narrower than breakpoint.medium) it stands across the top, the margin from each side: its
       least width is then the window's less the margins, and otherwise none. (B - 100vw) is positive only below the
       breakpoint, and × 100000 turns any such amount into more than a window is wide — a step, without a media query,
       which cannot read a custom property. */
    min-inline-size: min(100% - 2 * ${t('container-margin')} - var(--_inset-start) - var(--_inset-end), (${t('breakpoint-medium')} - 100vw) * 100000);
  }
  :host([popover][placement='top-end']:dir(rtl)) {
    --_inset-start: var(--_inset-right);
    --_inset-end: var(--_inset-left);
  }
  /* SNK-35: shown, the bar fills its host's box, which is as wide as the bar's content within its bounds and, in a compact
     window, as wide as the window less the margins (above), and stands at its end where max-width holds it narrower.
     The host's least width resolves against the window; a percentage in the bar's own least width would not count
     toward the host's width in every engine, and its width of 100% counts as its content's. */
  :host([popover][placement='top-end']) .bar {
    inline-size: 100%;
    justify-self: end;
    margin-inline: 0;
  }
  /* SNK-19, SNK-35: drawn in place at the top end, the bar stands at the end of the width it is given, and across the
     whole of it where that width — which stands for the host's area — is narrower than breakpoint.medium (the same step
     as the host's). */
  :host([placement='top-end']:not([popover])) .bar {
    margin-inline: auto 0;
  }
  :host([placement='top-end']:not([popover])) :is(.bar, .room) {
    min-inline-size: max(min(${t('container-min-width')}, 100%), min(100%, (${t('breakpoint-medium')} - 100%) * 100000));
  }

  /* SNK-16, SNK-23: the room the layout is decided for, which the script watches (snackbar.ts, TanreiSnackbar.sizes): as
     wide as the bar is with text longer than it may be — between the bar's own least and greatest width — whatever the
     layout decides, and no height. In place, a row of its own below the bar, of no height, across the width the host
     is given; shown by a host, out of the flow, across the window as the host may be at most (its side insets and the
     margin inside them), so that the host, as wide as the bar, takes no width from it. Nothing is drawn. */
  .room {
    block-size: 0;
    visibility: hidden;
    pointer-events: none;
  }
  :host([popover]) .room {
    position: fixed;
    left: calc(${t('container-margin')} + var(--_inset-left));
    right: calc(${t('container-margin')} + var(--_inset-right));
  }

  /* SNK-15: the action — its label at least controls.height tall, on its corners. */
  /* SNK-21, SNK-30: the five forms on a surface, then the five drawn inverse — by a style query on the host's choice,
     which follows the attribute, a layer and a system switched on any ancestor with no script, and by data-inverse
     (written by the element) in a browser without style queries. */
  ${unsafeCSS(formBlocks('.bar', false))}
  ${whenChosen(INVERSE_PROPERTY, '.bar', 'inverse', 'on', (bar) => formBlocks(bar, true))}
  .control {
    all: unset;
    box-sizing: border-box;
    position: relative;
    /* Its own stacking context, so the ripple sits above the container color and below the content. */
    isolation: isolate;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: ${t('controls-height')};
    ${unsafeCSS(cornerRadius('--tanrei-comp-snackbar-controls-shape'))}
    ${unsafeCSS(paint('-r'))}
    cursor: pointer;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition-property: background-color, color, opacity;
    transition-duration: ${t('motion-state-duration')};
    transition-timing-function: ${t('motion-state-easing')};
  }
  /* SNK-14, SNK-15, SNK-21: the bar — a grid of the status glyph, the text and the controls — at least its minimum
     height, as wide as its content between its bounds, on its form's color, elevation and corners.
     SNK-29: its content is aligned to the top. The first line of the text is centred half of the minimum height below
     the top edge — or lower where the padding plus half that line is more (enlarged text) — by the padding above it;
     the glyph and the first row's controls are centred on that line; every height the bar has beyond its content lies
     below it. Nothing here depends on the bar's height, so nothing of the first row moves while the bar grows or
     shrinks (SNK-24). */
  .bar {
    --_line: ${unsafeCSS(lineOf('supporting-text'))};
    box-sizing: border-box;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto auto;
    grid-template-areas: 'icon text action expand close';
    align-content: start;
    inline-size: fit-content;
    /* SNK-19: outside a host it is centred across the width it is given, as SNK-13 centres it in a host (where the
       host's box is as wide as the bar, so this does nothing). */
    margin-inline: auto;
    min-block-size: ${t('container-min-height')};
    max-block-size: 100%;
    padding-block: max(${t('container-padding-block')}, calc((${t('container-min-height')} - var(--_line)) / 2)) ${t('container-padding-block')};
    padding-inline: ${t('container-padding-inline-start')} ${t('container-padding-inline-end')};
    background: var(--_bar);
    box-shadow: ${t('container-elevation')};
    ${unsafeCSS(cornerRadius('--tanrei-comp-snackbar-container-shape'))}
    text-align: start;
  }
  /* The bar's least and greatest width, which the room it is laid out for has too. */
  :is(.bar, .room) {
    min-inline-size: min(${t('container-min-width')}, 100%);
    max-inline-size: min(${t('container-max-width')}, 100%);
  }
  /* SNK-31: a status form's edge — a layer of its own before the elevation's (so over its ring and above its shadows),
     outline.width wide outside the bar's bounds and on its corners, where that ring lies: a shadow takes no room, so the
     bar's box and everything in and around it stay where they are, and a control's focus indicator, a child's, is drawn
     above it. The form's outline color at outline.opacity, which is an opacity of that color alone. The default and the
     inverse form have no rule here: the ring of their elevation shows alone. */
  .bar:not([data-status='default']) {
    box-shadow:
      0 0 0 ${t('outline-width')} ${faded('var(--_edge)', 'outline-opacity')},
      ${t('container-elevation')};
  }
  /* The text's first line is the title's when there is one. */
  .bar.titled {
    --_line: ${unsafeCSS(lineOf('title'))};
  }
  .bar.controls {
    padding-inline-end: ${t('container-padding-inline-end-with-controls')};
  }

  /* SNK-21: the status glyph, icon.gap before the text, centred on its first line, never mirrored (the glyph box is
     left-to-right whatever the direction); hidden from assistive technology. */
  .status {
    grid-area: icon;
    align-self: start;
    margin-block: calc((var(--_line) - ${t('icon-size')}) / 2);
    /* The form's icon color at icon.opacity: of the glyph alone. */
    color: ${faded('var(--_icon)', 'icon-opacity')};
  }
  /* SNK-18: the gap is the text's, on the glyph's side: the glyph box is left-to-right in every direction, so a logical
     margin of its own would stay on its right in a right-to-left layout — away from the text. */
  .status + .text {
    margin-inline-start: ${t('icon-gap')};
  }
  ${iconGlyph('.status', { size: `${PREFIX}-icon-size`, selected: ':not(*)', duration: `${PREFIX}-motion-state-duration`, easing: `${PREFIX}-motion-state-easing` })}

  /* The text: the status in words for assistive technology, the title, then the message (SNK-21, SNK-22). */
  .text {
    grid-area: text;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: ${t('title-gap')};
    align-self: start;
    min-inline-size: 0;
    min-block-size: 0;
    ${unsafeCSS(cornerRadius('--tanrei-sys-shape-corner-none'))}
  }
  .status-label {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
  .title {
    ${typefaceOf(t, 'title-typescale')}
    letter-spacing: ${t('title-typescale-letter-spacing')};
    color: var(--_title);
    overflow-wrap: break-word;
  }
  /* SNK-22: the title's letter-spacing follows its script (src/styles/script-tracking.ts). */
  ${unsafeCSS(scriptTracking('.title', String(t('title-typescale-letter-spacing')), { shadow: true }))}
  .message {
    ${typefaceOf(t, 'supporting-text-typescale')}
    letter-spacing: ${t('supporting-text-typescale-letter-spacing')};
    color: var(--_text);
    overflow-wrap: break-word;
  }
  /* SNK-32: under a title the message is the description, drawn at supporting-text.under-title.opacity of its form's
     message color — the text alone, collapsed and expanded; the title, and a message without one, are drawn whole. */
  .bar.titled .message {
    color: ${faded('var(--_text)', 'supporting-text-under-title-opacity')};
  }
  /* SNK-23: collapsed, the title and the message each end with an ellipsis at their line limit; the whole of both is
     still in the accessibility tree. */
  .title {
    --_max-lines: ${t('title-max-lines')};
  }
  .message {
    --_max-lines: ${t('supporting-text-max-lines')};
  }
  .bar:not(.expanded) :is(.title, .message) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--_max-lines);
    overflow: hidden;
  }
  .title,
  .message {
    flex: none;
  }
  /* SNK-28: the title and the message are each a run of their own, in the direction of their first strong character — a
     left-to-right name or a number with its unit keeps its order in a right-to-left snackbar, and a text cut at its line
     limit (SNK-23) loses the end of its own direction — and their lines are still aligned to the layout's start edge.
     The action's label is isolated the same way, centred in its button (src/styles/product-text.ts). */
  ${productText(':is(.title, .message)', { align: 'start' })}
  /* A text that IS cut at its line limit is aligned by its own direction instead: Chromium draws a line clamp's ellipsis
     past the box (and clips it, with the last letter) on a left-to-right line that is aligned to the right, so a cut
     left-to-right text in a right-to-left snackbar keeps its ellipsis and starts at its own left. */
  .bar.cut :is(.title, .message) {
    text-align: start;
  }
  ${productText('.action .hold')}
  /* SNK-25: expanded and taller than it may be (the host's area, or the height it is given in place), the bar takes that
     height and the text scrolls inside it; the glyph, the controls and an action on its own row stay. */
  .bar.expanded {
    grid-template-rows: minmax(0, 1fr);
  }
  .bar.expanded.stacked {
    grid-template-rows: minmax(0, 1fr) auto;
  }
  .bar.expanded .text {
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* SNK-3: the indicator inside the scrolling text, its outer stroke in the form's focus color — drawn by a box over
     the text, in its place in the bar, that does not scroll with it (a box of the text's own would move away with what
     scrolls). */
  .text:focus-visible {
    outline: none;
  }
  .focus {
    grid-area: text;
    position: relative;
    align-self: stretch;
    min-inline-size: 0;
    min-block-size: 0;
    ${unsafeCSS(cornerRadius('--tanrei-sys-shape-corner-none'))}
    pointer-events: none;
  }
  .status + .text + .focus {
    margin-inline-start: ${t('icon-gap')};
  }
  ${focusRing((focus) => `.text${focus} ~ .focus`, { inside: true, color: 'var(--_focus)' })}
  /* The box lies over the text: it draws the indicator by its ::before, as no element, so that a contrast checker still
     sees the text under it (focusRingBox). */
  ${focusRingBox('.focus')}

  /* The first control is container.gap after the text, the next ones controls.gap after the one before; each is
     centred on the text's first line, overlapping the padding rather than growing the row. The action is
     controls.height tall, or as tall as its label's line where enlarged text makes that taller; the expand and close
     buttons are Buttons of the size close-button.size names (SNK-34), as tall as that size. */
  :is(.control, .expand, .close) {
    align-self: start;
    margin-block: calc((var(--_line) - max(${t('controls-height')}, ${unsafeCSS(lineOf('controls-label'))})) / 2);
    margin-inline-start: ${t('container-gap')};
  }
  :is(.expand, .close) {
    --_close-height: var(--tanrei-comp-button-container-height-small);
    margin-block: calc((var(--_line) - var(--_close-height)) / 2);
  }
  :is(.expand, .close)[size='medium'] {
    --_close-height: var(--tanrei-comp-button-container-height-medium);
  }
  :is(.expand, .close)[size='large'] {
    --_close-height: var(--tanrei-comp-button-container-height-large);
  }
  :is(.control, .expand, .close) + :is(.expand, .close) {
    margin-inline-start: ${t('controls-gap')};
  }
  .action {
    grid-area: action;
  }
  .expand {
    grid-area: expand;
  }
  .close {
    grid-area: close;
  }
  /* SNK-16: the action on its own row below the text, end-aligned, container.gap below the text, with the controls' end
     inset below it; the expand and close buttons stay at the end of the first row.
     SNK-29: the text's row takes whatever height the bar has beyond the action's row — none at rest, where the bar is as
     tall as its content — so that while the bar grows or shrinks the action keeps its distance from the bottom edge. */
  .bar.stacked {
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas:
      'icon text expand close'
      'action action action action';
    padding-block-end: ${t('container-padding-inline-end-with-controls')};
  }
  /* SNK-14: with the action on its own row and no control after the text on the first, the text ends
     container.padding-inline-end from the end edge, as a bar without controls does: the bar's padding is the controls'
     inset, which is the action row's alone. */
  .bar.stacked:not(:has(> .expand, > .close)) :is(.text, .focus) {
    margin-inline-end: calc(${t('container-padding-inline-end')} - ${t('container-padding-inline-end-with-controls')});
  }
  .bar.stacked .action {
    justify-self: end;
    margin-block: ${t('container-gap')} 0;
    margin-inline-start: 0;
  }
  .bar.stacked .action + :is(.expand, .close) {
    margin-inline-start: ${t('container-gap')};
  }
  /* Expanded, the text fills its row, which holds it to the height the bar may take (SNK-25). */
  .bar.expanded .text {
    align-self: stretch;
  }

  .action {
    padding-inline: ${t('controls-padding-inline')};
    ${typefaceOf(t, 'controls-label-typescale')}
    letter-spacing: ${t('controls-label-typescale-letter-spacing')};
    /* SNK-16: the label never wraps or is cut. */
    white-space: nowrap;
  }
  /* SNK-33: the action's tonal layer — its content color of the form and the state it is in (the color the label is
     drawn in, so it follows every state and its transition) at action.tonal-layer.opacity, filling the container to its
     corners, in every state. It is the label's own layer under the label: above the container color of the state and,
     later in the same stacking order, above a ripple (the control's first child); it takes no press and no room. The
     action's alone. At 0 it is transparent: the action is its container alone. */
  .action .hold {
    corner-shape: inherit;
  }
  .action .hold::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: calc(var(--tanrei-corner-radius) * var(--_corner-scale));
    corner-shape: inherit;
    background: ${faded('currentColor', 'action-tonal-layer-opacity')};
    pointer-events: none;
  }
  /* SNK-34: the glyph the snackbar gives an expand or close Button, in the Button's icon slot, which sizes and draws it;
     its box clips the name a text face would spell while the icon set cannot draw it yet. */
  .glyph {
    display: inline-block;
    overflow: hidden;
    vertical-align: top;
  }
  /* SNK-26: nothing in a glyph's place until the icon set can draw it (GlyphDrawnController sets data-drawn); the box keeps
     its size. */
  .status:not([data-drawn]),
  .glyph:not([data-drawn]) {
    visibility: hidden;
  }
  /* The ligature's own width, which GlyphDrawnController compares with the glyph box. */
  .ink {
    display: inline-block;
    vertical-align: top;
  }

  /* SNK-4: the action's hit area meets the minimum target without changing its visual size (a Button keeps its own),
     and, as each control's, reaches toward the control beside it no further than the middle of controls.gap. In a
     stacked bar the action stands on a row of its own, beside no other control. */
  ${neighbourTarget('.control')}
  .bar:not(.stacked) .action:has(+ :is(.expand, .close)),
  .expand:has(+ .close) {
    ${unsafeCSS(TARGET_CAPS.end)}: calc(${t('controls-gap')} / 2);
  }
  .bar:not(.stacked) .action + :is(.expand, .close),
  .expand + .close {
    ${unsafeCSS(TARGET_CAPS.start)}: calc(${t('controls-gap')} / 2);
  }

  /* SNK-2, SNK-5, SNK-6: each state paints the action from that state's tokens; pressed > focused > hovered. */
  ${stateRules(on, {
    hovered: `${paint('-h')}
    opacity: ${T('hovered-opacity')};`,
    focused: `${paint('-f')}
    opacity: ${T('focused-opacity')};`,
    pressed: `${paint('-p')}
    opacity: ${T('pressed-opacity')};`,
    pressedContent: `${paint('-p', false)}
    opacity: ${T('pressed-opacity')};`,
    disabled: '',
  })}

  /* SNK-6 ripple: grows over comp.snackbar.motion.feedback-duration and fades over motion.state-duration. */
  ${rippleStyles({
    color: '--_c-p',
    grow: `${PREFIX}-motion-feedback-duration`,
    fade: `${PREFIX}-motion-state-duration`,
    easing: `${PREFIX}-motion-state-easing`,
  })}

  /* SNK-3, SNK-7: the ring (or the glow) around the focused action, never animated, its outer stroke in the form's
     focus color: the indicator is drawn on the bar, so the bar decides what shows on it. (The expand and close Buttons
     draw their own, in the same color through their tone.) */
  ${focusRing(on, { color: 'var(--_focus)' })}

  /* SNK-7: corner smoothing on the bar and the action (data-tanrei-shape). */
  ${shape}

  /* SNK-5: the action's label carries press-hold for PressController. */
  ${pressHold('.hold')}

  /* SNK-24: while the bar grows or shrinks, what is outside its new height is clipped — and the text, held to a row
     shorter than itself for the length of the motion, is cut there rather than given a scrollbar. */
  .bar.resizing {
    overflow: clip;
  }
  .bar.resizing .text {
    overflow-y: hidden;
  }

  /* SNK-17, SNK-36: shown by its host, the bar appears as every surface does (src/primitives/motion.ts, role toast).
     Closed it stands where sys.motion.appear.* start it — grown from the middle of the window's edge it stands at (the
     bottom one, or the top one at the top end) and that far toward it — and open it is whole. It moves between the two
     over the snackbar's own enter and exit times and curves, turned round from where it is, and cross-fades over
     sys.motion.role.reduced where motion is reduced. Under unfold it unfolds from that edge at its full width. A bar
     drawn in place (SNK-19) carries no edge, so none of this applies to it: it is at rest and takes no transition. */
  ${appearStyles({ motion: ".bar[data-edge='block-end']", open: '.bar.open', role: 'toast', origin: 'block-end', enter: ENTER, exit: EXIT })}
  ${appearStyles({ motion: ".bar[data-edge='block-start']", open: '.bar.open', role: 'toast', origin: 'block-start', enter: ENTER, exit: EXIT })}
  ${reducedMotion(css`
    .control {
      transition: none;
    }
  `)}

  /* SNK-8, SNK-24: the timeouts and the expand motion, read through real properties by script; these draw nothing. */
  .timing {
    display: none;
    transition-property: none;
    transition-delay: ${t('timeout-short')};
    transition-duration: ${t('timeout-long')};
  }
  .expand-timing {
    display: none;
    transition-property: none;
    transition-duration: ${t('motion-expand-duration')};
    transition-timing-function: ${t('motion-expand-easing')};
  }

  @media (forced-colors: active) {
    .bar {
      border: 1px solid CanvasText;
    }
    .control {
      border: 1px solid ButtonText;
    }
    /* The system's colors, whole: no layer of the component's own over them. */
    .action .hold::before {
      display: none;
    }
  }
`;

/** A live region (SNK-10), drawn nowhere and still read. */
const announce = css`
  .announce {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
`;

/** The host: the two live regions (SNK-10), drawn nowhere; its snackbars are in the top layer. */
export const hostStyles = css`
  :host {
    display: block;
  }
  ${announce}
`;

/**
 * SNK-38: the box the host puts in the topmost modal surface's `<dialog>` while one is open — two live regions of its
 * own and the snackbar, which is in the top layer. Out of the surface's flow, so that its layout (a gap, a grid track) is
 * as it was, and a box all the same: a focus trap that counts the surface's tab stops looks inside what has one.
 */
export const mouthStyles = css`
  :host {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 0;
    block-size: 0;
    overflow: visible;
  }
  ${announce}
`;
