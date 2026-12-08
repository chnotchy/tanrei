import { css, unsafeCSS } from 'lit';
import { appearStyles, conditionBlock, focusRing, minimumTarget, modalExitStyles, pressHold, rippleStyles, sheetScrimStyles, stateRules } from '../../primitives/index.js';
import { cornerRadius, shape } from '../../styles/shape.js';
import { scriptTracking } from '../../styles/script-tracking.js';
import { reducedMotion } from '../../styles/motion.js';
import { typefaceOf } from '../../styles/type.js';

// Every visual value is a token (tokens/comp/date-time-picker.tokens.json). The selectors have two conditions —
// unselected and selected — which are their state variants: each colors the container, the label and the
// outline in every state. A range field reads the same condition tokens (DTM-15): selected is the end being set, as it
// is the unit being set — and a wheel that a number is typed into reads the selected ones at rest (DTM-43). How a state looks is the design system's decision; the picker only says which
// state's tokens are drawn. The components it places — the calendar, the tabs, Cancel and OK — keep their own tokens.
const PREFIX = '--tanrei-comp-date-time-picker';
const T = (name: string) => `var(${PREFIX}-${name})`;
const t = (name: string) => unsafeCSS(T(name));

/** The window less the safe area and the margins on each side (DTM-1): what a modal picker is centred in. */
const INLINE_ROOM = `calc(100% - 2 * ${T('modal-container-margin')} - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))`;
const BLOCK_ROOM = `calc(100% - 2 * ${T('modal-container-margin')} - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))`;

/** What each condition colors in every state, as private properties (`--_c-h`: the container, hovered). */
const SELECTOR_PARTS = { c: 'selector-container-color', l: 'selector-label-color', o: 'selector-outline-color', w: 'selector-outline-width' } as const;

/** The focus condition of a control whose keyboard focus the picker tracks itself (`data-ring`): focus, however the browser reads it. */
const ownFocus = (focus: string) => focus.replaceAll(':focus-visible', ':focus');
/**
 * DTM-22, DTM-27, DTM-28: a selector's and a range field's keyboard focus — their focused state and their ring — is focus
 * on the control the picker marks `data-ring`, never the engine's `:focus-visible`.
 */
const keyboardFocus = (state: string) => state.replaceAll(':focus-visible', '[data-ring]:focus');

/**
 * DTM-27, DTM-30: each state sets, on the selector, the current value of every part from that state's tokens of its
 * condition, and the picker's opacity for that state; pressed > focused > hovered. Under ripple and dim everything but
 * the container color comes from the pressed tokens; under none nothing changes.
 */
function conditionRules(on: string, parts: Record<string, string>): string {
  const set = (suffix: string, skip?: string) =>
    Object.keys(parts)
      .filter((key) => key !== skip)
      .map((key) => `\n    --_${key}: var(--_${key}${suffix});`)
      .join('');
  const opacity = (state: string) => `\n    opacity: var(${PREFIX}-${state}-opacity);`;
  const where = (state: string) => `${on}:where(${keyboardFocus(state)})`;
  return `
  ${on} {${set('-r')}
  }
  ${stateRules(where, {
    hovered: `${set('-h')}${opacity('hovered')}`,
    focused: `${set('-f')}${opacity('focused')}`,
    pressed: `${set('-p')}${opacity('pressed')}`,
    pressedContent: `${set('-p', 'c')}${opacity('pressed')}`,
    disabled: '',
  })}`;
}

const WHEEL = `${T('motion-wheel-duration')} ${T('motion-wheel-easing')}`;
const STATE = `${T('motion-state-duration')} ${T('motion-state-easing')}`;

/** What is drawn from the selector's condition tokens: a selector of the time display, and a range field (DTM-15, DTM-27). */
const FIELD = ':is(.selector, .range-field)';

export const styles = css`
  :host {
    display: contents;
    /* DTM-32: the selectors sit side by side, and a wheel's rows one above the other, so each is at least the target. */
    --_target: var(--tanrei-sys-target-pointer);
  }
  @media (pointer: coarse) {
    :host {
      --_target: var(--tanrei-sys-target-touch);
    }
  }

  .surface {
    box-sizing: border-box;
    flex-direction: column;
    margin: 0;
    border: 0;
    padding: 0;
    overflow: hidden;
    color: ${t('separator-color')};
    text-align: start;
    outline: none;
  }

  /* DTM-1: a native modal <dialog> in the top layer, centred in the window above the keyboard, at least modal.margin
     from every edge; its color, elevation and corners (eased by the smoothing). */
  .surface.modal {
    position: fixed;
    inset: 0 0 var(--_keyboard, 0px) 0;
    margin: auto;
    inline-size: fit-content;
    max-inline-size: ${unsafeCSS(INLINE_ROOM)};
    block-size: fit-content;
    max-block-size: ${unsafeCSS(BLOCK_ROOM)};
    background: ${t('modal-container-color')};
    box-shadow: ${t('modal-container-elevation')};
    ${unsafeCSS(cornerRadius(`${PREFIX}-modal-container-shape`))}
  }
  .surface.modal[open] {
    display: flex;
  }
  /* DTM-35: it appears as every modal surface does (src/primitives/motion.ts, role modal): from sys.motion.appear.*,
     grown about its centre and risen into place, over the open motion; it leaves the same way back over the close
     motion, kept in the top layer and displayed until it has. Under reduced motion it only fades. */
  ${appearStyles({
    motion: '.surface.modal:not(.inline)',
    open: '[open]',
    role: 'modal',
    origin: 'center',
    enter: { duration: T('modal-motion-open-duration'), easing: T('modal-motion-open-easing') },
    exit: { duration: T('modal-motion-close-duration'), easing: T('modal-motion-close-easing') },
  })}
  /* DTM-1, DTM-35, MDL-1, MDL-7: the modal layer's scrim, over the whole window behind the picker (its color and blur),
     fading in with it — over sys.motion.role.reduced where motion is reduced, as the container then fades — and taken
     away at once as it begins to close (MOT-8, modalExitStyles below). */
  ${sheetScrimStyles({
    dialog: '.surface.modal',
    color: T('modal-scrim-color'),
    blur: T('modal-scrim-blur'),
    enter: { duration: T('modal-motion-open-duration'), easing: T('modal-motion-open-easing') },
  })}
  /* MDL-7, MOT-8: closed, it stays drawn in the top layer until its exit has played, its scrim gone from the first frame (src/primitives/modal-exit.ts). */
  ${modalExitStyles('.surface.modal')}

  /* DTM-2: a docked picker is a manual popover in the top layer, placed by script below its anchor; its color,
     elevation and corners. Its placement reads its two lengths through real properties. */
  /* DTM-2, DTM-36: never wider than the window less docked.viewport-margin on each side (100% is the window's width,
     the containing block of a fixed box in the top layer, without its scroll bar): capped at the whole window, a docked
     date picker in a window 320 px wide was 320 px wide and stood against both of its edges. Under that cap it is as
     wide as its content, wherever its edge is written: the width the placement measures is the width it draws once
     placed. As wide as the room beyond its edge (fit-content), it shrank into the room right of the edge each
     placement wrote, and grew a viewport margin wider each frame as the next placement moved it back by that margin:
     drawn first 388 px wide in a window 480 px wide, it crept to 464 px over a dozen frames. */
  .surface.docked {
    position: fixed;
    inset: auto;
    inline-size: max-content;
    max-inline-size: calc(100% - 2 * ${t('docked-viewport-margin')});
    background: ${t('docked-container-color')};
    box-shadow: ${t('docked-container-elevation')};
    ${unsafeCSS(cornerRadius(`${PREFIX}-docked-container-shape`))}
    scroll-margin-block-start: ${t('docked-offset')};
    scroll-margin-block-end: ${t('docked-viewport-margin')};
  }
  .surface.docked:popover-open,
  .surface.inline {
    display: flex;
  }
  /* In place (the inline test attribute): at its natural size where it stands, without the overlay. The room it may
     take is the box it stands in, not a window less the modal margins (DTM-1's room is the window's): measured against
     the box it stands in, those margins took 32 px from a stage that already had its own padding, and at a phone's
     width cut the dial's period selector off at the surface's edge. */
  .surface.inline {
    position: relative;
    inset: auto;
    opacity: 1;
    max-inline-size: 100%;
    max-block-size: none;
  }
  /* DTM-35: a docked picker fades in and grows from the edge that faces the anchor; it fades out. At once where motion is reduced. */
  .surface.docked.entering {
    transform-origin: top;
    animation: docked-open ${t('docked-motion-open-duration')} ${t('docked-motion-open-easing')} both;
  }
  .surface.docked.entering.side-top {
    transform-origin: bottom;
  }
  .surface.docked.leaving {
    animation: docked-close ${t('docked-motion-close-duration')} ${t('docked-motion-close-easing')} both;
  }
  /* MOT-7: leaving, it and everything in it take no pointer: a press reaches what lies under it, and the pointer on it
     is not hover. (Its motion is its own, not appearStyles(), whose closed state says the same of every surface.) */
  .surface.docked.leaving,
  .surface.docked.leaving * {
    pointer-events: none !important;
  }
  @keyframes docked-open {
    from {
      opacity: 0;
      transform: scaleY(0);
    }
  }
  @keyframes docked-close {
    to {
      opacity: 0;
    }
  }
  ${reducedMotion(css`
    .surface.docked.entering,
    .surface.docked.leaving {
      animation: none;
    }
  `)}

  /* DTM-10: the title row — the label at the start, the entry-mode tabs at the end — and, in a modal picker with a date,
     the pending value below it, header.gap apart, and the divider below the header. It grows with enlarged text; the
     value wraps. */
  .header {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: ${t('header-gap')};
    padding-block: ${t('header-padding-block')};
    padding-inline: ${t('header-padding-inline-start')} ${t('header-padding-inline-end')};
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: ${t('header-gap')};
  }
  .title {
    flex: 1 1 auto;
    min-inline-size: 0;
    ${typefaceOf(t, 'header-label-typescale')}
    letter-spacing: ${t('header-label-typescale-letter-spacing')};
    color: ${t('header-label-color')};
    overflow-wrap: break-word;
  }
  .entry-tabs {
    flex: none;
    max-inline-size: 100%;
  }
  /* (The header's value alone: a selector's and a range field's text carry the same class, in their own roles.) */
  .header > .value {
    ${typefaceOf(t, 'header-value-typescale')}
    letter-spacing: ${t('header-value-typescale-letter-spacing')};
    color: ${t('header-value-color')};
    overflow-wrap: break-word;
  }
  /* DTM-10: the header's value's letter-spacing follows its script (src/styles/script-tracking.ts). */
  ${unsafeCSS(scriptTracking('.header > .value', String(t('header-value-typescale-letter-spacing')), { shadow: true }))}
  .placeholder {
    color: ${t('header-placeholder-color')};
  }
  .divider {
    flex: none;
    block-size: ${t('divider-width')};
    background: ${t('divider-color')};
  }

  /* DTM-9: the body — the calendar above the time section (vertical) or beside it (horizontal), container.gap apart,
     inset by the padding. DTM-36: the header and the actions stay; the body scrolls between them; with no room left for
     them, everything scrolls together. */
  .body {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    align-items: center;
    gap: ${t('container-gap')};
    min-block-size: 0;
    padding-block: ${t('container-padding-block')};
    padding-inline: ${t('container-padding-inline')};
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* DTM-9: the horizontal layout is drawn only where its columns fit the surface (the script takes the vertical one
     where they do not), so the columns are centred in a body they never overflow. */
  .surface[data-layout='horizontal'] .body {
    flex-direction: row;
    align-items: flex-start;
    justify-content: center;
    /* WCAG 1.4.10: centred, yet never past the body's start. Plain centring of columns wider than the body put their
       start before the scroll range's, where no scroll reaches (128 px of a calendar at 320 px); safe centring aligns
       them to the start instead, should they ever overflow while the layout is decided again. Where a browser lacks
       \`safe\`, the declaration before stands. */
    justify-content: safe center;
  }
  /* DTM-36: a line of the body (a wheel's row, never less than the target): the least room the body scrolls in before
     everything scrolls together. Never drawn; its block-size is read as a length, so the token is never parsed. */
  .line {
    display: none;
    block-size: max(${t('wheel-row-height')}, var(--_target));
  }
  .surface.whole {
    overflow-y: auto;
  }
  .surface.whole .body {
    flex: none;
    overflow: visible;
  }
  .calendar {
    flex: none;
    max-inline-size: 100%;
  }

  /* DTM-12: the time section — the range display across its whole width, then the time display and the wheels or the
     dial, each centred, container.gap apart; the time display is the row next to the dial. No row of tabs. */
  .time {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    gap: ${t('container-gap')};
    max-inline-size: 100%;
    /* Never narrower than the dial (as wheel.height is the dial's diameter). */
    min-inline-size: ${t('dial-container-size')};
  }
  .surface.mode-date-time[data-layout='vertical'] .time {
    align-self: stretch;
  }
  /* DTM-12: what the other entry mode needs of the width — its rows, measured and never drawn (no height, nothing
     shown, no gap of its own) — so that the section is as wide in the one mode as in the other. */
  .other-mode {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    block-size: 0;
    margin-block-start: calc(-1 * ${t('container-gap')});
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }
  .other-mode .dial-room {
    flex: none;
    inline-size: ${t('dial-container-size')};
  }
  /* DTM-9: mode time, horizontal, the dial mode — the range display across both columns, and below it the time display
     in a start column and the dial in an end column, each centred on the other. The wheels mode has one row below the
     range display and is drawn as the vertical layout is — as wide as the dial mode's two columns (DTM-12). */
  .surface.mode-time[data-layout='horizontal'] .time.by-dial {
    display: grid;
    grid-template-columns: auto auto;
    column-gap: ${t('container-gap')};
    row-gap: ${t('container-gap')};
    align-items: center;
    justify-items: center;
    align-content: center;
  }
  .surface.mode-time[data-layout='horizontal'] .time.by-dial > .display {
    grid-column: 1;
  }
  .surface.mode-time[data-layout='horizontal'] .time.by-dial > .dial {
    grid-column: 2;
  }
  .surface.mode-time[data-layout='horizontal'] .time.by-dial > .other-mode {
    display: none;
  }
  .surface.mode-time[data-layout='horizontal'] .other-mode {
    flex-direction: row;
    gap: ${t('container-gap')};
  }

  /* DTM-15, DTM-36, DTM-39: the range display — the start's range field, an en dash and the end's, in reading order (the
     start at the right of the dash, right to left), range-field.gap apart, across the whole width of the time section
     (both columns of mode time's horizontal layout): it is the first branch. The two fields are equally wide — never
     less than the wider one needs — so the dash is at the middle; in a narrow section they narrow equally and their
     text wraps. */
  .range-display {
    display: grid;
    flex: none;
    align-self: stretch;
    justify-self: stretch;
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: ${t('range-field-gap')};
    max-inline-size: 100%;
  }
  /* DTM-15, DTM-32: a range field — at least its height (and the target in each dimension: the two sit side by side),
     padded at each end, its time centred in its role, on the selector's shape. Its colors are the selector's, below. */
  .range-field {
    all: unset;
    box-sizing: border-box;
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: center;
    justify-content: center;
    min-inline-size: var(--_target);
    min-block-size: max(${t('range-field-container-height')}, var(--_target));
    padding-inline: ${t('range-field-container-padding-inline')};
    ${typefaceOf(t, 'range-field-label-typescale')}
    letter-spacing: ${t('range-field-label-typescale-letter-spacing')};
    text-align: center;
    overflow-wrap: anywhere;
    ${unsafeCSS(cornerRadius(`${PREFIX}-selector-container-shape`))}
    cursor: pointer;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  /* DTM-15: the dash, in the range field's role and the separator's color; hidden from assistive technology. */
  .range-separator {
    ${typefaceOf(t, 'range-field-label-typescale')}
    letter-spacing: ${t('range-field-label-typescale-letter-spacing')};
    color: ${t('separator-color')};
    -webkit-user-select: none;
    user-select: none;
  }

  /* DTM-18, DTM-39: the wheels — the hour wheel, the separator and the minute wheel, wheel.gap apart, always left to
     right (.digits) — and, with the 12-hour clock, the period wheel period.gap from them, at the side the locale and
     the layout direction give (DTM-14, DTM-46). Each wheel's chosen value stands on a selection container of its own,
     behind its middle row (wheel.selection.span: each); where the span is joined, one band lies behind every middle
     row and the separator. */
  .wheels {
    --_row: max(${t('wheel-row-height')}, var(--_target));
    position: relative;
    isolation: isolate;
    display: flex;
    flex: none;
    align-items: center;
    gap: ${t('period-gap')};
  }
  .wheels > .digits {
    display: flex;
    flex: none;
    align-items: center;
    gap: ${t('wheel-gap')};
  }
  .wheels > .band,
  .wheel > .ground {
    position: absolute;
    z-index: -1;
    inset-inline: 0;
    inset-block-start: calc(50% - var(--_row) / 2);
    block-size: var(--_row);
    box-sizing: border-box;
    ${unsafeCSS(cornerRadius(`${PREFIX}-wheel-selection-container-shape`))}
  }
  .wheels[data-span='joined'] > .band,
  .wheels[data-span='each'] .wheel > .ground {
    background: ${t('wheel-selection-container-color')};
  }
  /* DTM-43, DTM-27: while a number is typed into a wheel, its selection container — its own part of a joined one — its
     value and its outline are the selected selector's, changing over the state motion. */
  .wheel > .ground {
    box-shadow: inset 0 0 0 ${t('selected-selector-outline-width')} transparent;
    transition:
      background-color ${unsafeCSS(STATE)},
      box-shadow ${unsafeCSS(STATE)};
  }
  .wheels .wheel.typing > .ground {
    background: ${t('selected-selector-container-color')};
    box-shadow: inset 0 0 0 ${t('selected-selector-outline-width')} ${t('selected-selector-outline-color')};
  }
  .wheel {
    position: relative;
    /* Its own stacking context: the selection container lies behind the rows, above what is behind the wheel. */
    isolation: isolate;
    flex: none;
    inline-size: ${t('wheel-width')};
    block-size: max(${t('wheel-height')}, var(--_row));
    overflow: hidden;
    ${typefaceOf(t, 'wheel-label-typescale')}
    letter-spacing: ${t('wheel-label-typescale-letter-spacing')};
    cursor: grab;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  .wheel.following {
    cursor: grabbing;
  }
  /* DTM-46: the period wheel — at least period.container.width (and the target) wide, growing with a longer name, as
     tall as the others, its two names in period.label.typescale. The names are measured in the flow (.measure, never
     drawn); the rows are placed as any wheel's. */
  .wheel.period {
    display: grid;
    inline-size: auto;
    min-inline-size: max(${t('period-container-width')}, var(--_target));
    ${typefaceOf(t, 'period-label-typescale')}
    letter-spacing: ${t('period-label-typescale-letter-spacing')};
  }
  .measure {
    display: grid;
    block-size: 0;
    overflow: hidden;
    visibility: hidden;
    white-space: nowrap;
  }
  /* DTM-14, DTM-46: the two names share one place, so the period is as wide as the wider needs whichever it shows. */
  .name {
    grid-area: 1 / 1;
    text-align: center;
  }
  .name[data-off] {
    visibility: hidden;
  }
  /* DTM-19: .rows carries the wheel motion's duration for the script (how far a fling carries on, when a settled value
     is taken) as an inert transition-delay: with no transition-property it moves nothing. The script reads it when a
     drag ends or a scroll stops, while .following still turns each .row's transition off — which is why the carrier is
     not a .row. Nothing else may set its transition-delay: a rule that turns transitions off where it reaches .rows
     names transition-property, never the transition shorthand, which resets the delay to 0s. */
  .rows {
    position: absolute;
    /* Above the wheel's control (.entry), which lies over the middle row: drawn as before — the control draws no fill,
       and only the digits typed, while the middle row hides — and now the rows' text is what a contrast checker (axe's
       color-contrast) finds at its place: the control covered the value and it went unchecked. A press passes through
       the rows to what lies under them, as it did. */
    z-index: 1;
    inset: 0;
    pointer-events: none;
    transition-property: none;
    transition-delay: ${t('motion-wheel-duration')};
  }
  /* DTM-19: each row at its place from the band; a settle, a key and a tab move them over the wheel motion. */
  .row {
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(50% - var(--_row) / 2);
    display: grid;
    place-items: center;
    block-size: var(--_row);
    translate: 0 calc(var(--_at) * var(--_row));
    color: ${t('wheel-label-color')};
    white-space: nowrap;
    transition:
      translate ${unsafeCSS(WHEEL)},
      color ${unsafeCSS(WHEEL)};
  }
  .row.on {
    color: ${t('wheel-selected-label-color')};
  }
  /* DTM-50: an hour, a minute or a period outside min and max keeps its place on the wheel, faded. */
  .row[data-unavailable] {
    opacity: ${t('time-unavailable-opacity')};
  }
  .wheel.typing .row.on {
    color: ${t('selected-selector-label-color')};
  }
  /* DTM-44: what has been typed stands on the middle row in place of the value. */
  .wheel.typed .row.on {
    visibility: hidden;
  }
  .wheel.following .row {
    transition: none;
  }
  /* DTM-20, DTM-43: the wheel's control is its middle row — a native input that is a spin button, read-only until a
     number is typed into it (so that a drag raises no on-screen keyboard), showing only the digits typed. No caret and
     no selection: an entry is two digits at most. */
  .entry {
    all: unset;
    box-sizing: border-box;
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(50% - var(--_row) / 2);
    inline-size: 100%;
    block-size: var(--_row);
    font: inherit;
    letter-spacing: inherit;
    color: ${t('selected-selector-label-color')};
    text-align: center;
    caret-color: transparent;
    cursor: inherit;
    /* Unprefixed on purpose: Safari reads only the prefixed property, and an input it applies to takes no text. */
    user-select: none;
    touch-action: none;
  }
  .entry::selection {
    background: transparent;
  }
  /* Until something is typed the control draws nothing, over the middle row's value: it is transparent then, which
     draws the same and is no element over the value, where a contrast checker would take it for one covering the value
     and check none. It still takes focus, the press and the keys. While a typed entry is shown it is drawn, over the
     value it hides (DTM-44). The period's control never draws anything. */
  .entry {
    opacity: 0;
  }
  .wheel.typed .entry {
    opacity: 1;
  }
  /* DTM-20: the keyboard focus is drawn around the wheel's selection container (its part of a joined one). */
  .wheel .ring {
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(50% - var(--_row) / 2);
    block-size: var(--_row);
    pointer-events: none;
    ${unsafeCSS(cornerRadius(`${PREFIX}-wheel-selection-container-shape`))}
  }
  /* The picker says which wheel's focus is keyboard focus (data-ring): the hour's and the minute's control is an input,
     which matches :focus-visible however it was focused, and the period's is not one, whose match after a press and a
     key is each browser's guess (DTM-47). So the condition is focus, and the ring is the picker's to show. */
  ${focusRing((focus) => `.wheel[data-ring]:has(> .entry${ownFocus(focus)}) .ring`, { inside: true })}

  /* DTM-21, DTM-39: the time display — the hour selector, the separator and the minute selector, always left to right
     (.digits) — and, with the 12-hour clock, the period selector period.gap from them, at the side the locale and the
     layout direction give (DTM-14). */
  .display {
    display: flex;
    flex: none;
    align-items: stretch;
    gap: ${t('period-gap')};
    max-inline-size: 100%;
  }
  /* DTM-36: the digits are what narrows where the time section is narrower than the display needs (a 320 px window
     leaves the section 264 px of the about 276 px the 12-hour display needs); the period keeps its width. */
  .display > .digits {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: ${t('selector-gap')};
  }
  .separator {
    flex: none;
    ${typefaceOf(t, 'separator-typescale')}
    letter-spacing: ${t('separator-typescale-letter-spacing')};
    color: ${t('separator-color')};
    -webkit-user-select: none;
    user-select: none;
  }
  .wheels .separator {
    ${typefaceOf(t, 'wheel-label-typescale')}
    letter-spacing: ${t('wheel-label-typescale-letter-spacing')};
  }

  /* DTM-21, DTM-27, DTM-32: a selector — at least its width and height (and the target), its corners eased by the
     smoothing, its condition's container, label and outline in each state, the value centred in its role. The outline is
     drawn inside its edge, so that its width never moves anything. */
  ${unsafeCSS(conditionBlock(PREFIX, 'unselected', SELECTOR_PARTS, FIELD))}
  ${unsafeCSS(conditionBlock(PREFIX, 'selected', SELECTOR_PARTS, `${FIELD}.selected`))}
  .selector {
    box-sizing: border-box;
    position: relative;
    /* Its own stacking context: the ripple sits above the container color and below the value. */
    isolation: isolate;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    min-inline-size: max(${t('selector-container-width')}, var(--_target));
    min-block-size: max(${t('selector-container-height')}, var(--_target));
    ${typefaceOf(t, 'selector-label-typescale')}
    letter-spacing: ${t('selector-label-typescale-letter-spacing')};
    ${unsafeCSS(cornerRadius(`${PREFIX}-selector-container-shape`))}
    cursor: pointer;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  /* DTM-21, DTM-36: the hour and the minute selector are selector.container.width (and the target) wide where the row
     has the room, and narrow equally where it has not — each never narrower than its value as drawn, nor than the target.
     One column: its widest is the width (or the value, where enlarged text needs more); its narrowest is the value, which
     is at least the target. The selector's own minimum is that column's, so it never cuts its value. */
  .selector:not(.period) {
    display: grid;
    flex: 0 1 auto;
    grid-template-columns: minmax(min-content, max(${t('selector-container-width')}, var(--_target)));
    place-items: center;
    min-inline-size: auto;
  }
  .selector:not(.period) > .value {
    min-inline-size: var(--_target);
    text-align: center;
  }
  /* DTM-14: the period selector — at least period.container.width (and the target) wide, as tall as the selectors, its
     name in period.label.typescale. It is a selector of the unselected condition in every state: nothing here colors it. */
  .selector.period {
    min-inline-size: max(${t('period-container-width')}, var(--_target));
    ${typefaceOf(t, 'period-label-typescale')}
    letter-spacing: ${t('period-label-typescale-letter-spacing')};
  }
  .selector.period > .value {
    display: grid;
    white-space: nowrap;
  }
  /* DTM-15, DTM-27: a selector and a range field paint their condition's container, label and outline. */
  ${unsafeCSS(FIELD)} {
    background: var(--_c);
    color: var(--_l);
    box-shadow: inset 0 0 0 var(--_w) var(--_o);
    /* DTM-27: the colors change over the state motion, between states and between conditions. */
    transition-property: background-color, color, box-shadow, opacity;
    transition-duration: ${t('motion-state-duration')};
    transition-timing-function: ${t('motion-state-easing')};
  }
  ${unsafeCSS(conditionRules(FIELD, SELECTOR_PARTS))}
  /* DTM-29, DTM-30: pressed is data-pressed (PressController), held for press-hold; its carrier is the value. */
  ${pressHold('.value')}
  .value {
    pointer-events: none;
  }
  .hold {
    display: none;
  }
  /* DTM-30 ripple: the pressed container color of the selector's condition, grown over motion.feedback-duration and
     faded over motion.state-duration, inside its outline, clipped to its corners. */
  ${rippleStyles({ color: '--_c-p', inset: '--_w', grow: `${PREFIX}-motion-feedback-duration`, fade: `${PREFIX}-motion-state-duration`, easing: `${PREFIX}-motion-state-easing` })}
  /* DTM-28, DTM-31: the ring (or the glow) around a selector or a range field for keyboard focus only, never animated.
     DTM-22, DTM-47: the ring is the picker's to show (data-ring), as the wheels' is — after a press and then a key,
     whether the control matches :focus-visible is each engine's guess, and Safari before 18.4 draws a modal dialog's
     first focus after a press with the indicator. */
  ${focusRing((focus) => `${FIELD}${keyboardFocus(focus)}`)}
  ${minimumTarget('.selector')}

  /* DTM-23, DTM-24: the dial — a circle of dial.container.size, running clockwise in every direction; its numbers on
     two rings; the handle over the pending value joined to the centre by the track; the part of a number under the handle
     in selected-label.color (a copy of the numbers inside the handle, turned back so that it lies over the dial). */
  .dial {
    --_size: ${t('dial-container-size')};
    --_handle: ${t('dial-handle-size')};
    --_outer: calc(var(--_size) / 2 - ${t('dial-padding')} - var(--_handle) / 2);
    /* DTM-23: the inner ring stands where two neighbouring numbers on it are as far apart as the two rings are: the
       outer radius over 1 + 2 sin 15° (half the 30° between two hours). The handle on any number then leaves its
       neighbours on its own ring and the numbers of the other ring beside it the same room. Smaller by the handle's
       size (48 of the outer 96), neighbours stood 24.8 apart and the handle on 19 lay over half of 20. */
    --_inner: calc(var(--_outer) / (1 + 2 * sin(15deg)));
    --_radius: var(--_outer);
    --_move: ${t('motion-dial-duration')} ${t('motion-dial-easing')};
    position: relative;
    flex: none;
    direction: ltr;
    inline-size: var(--_size);
    block-size: var(--_size);
    border-radius: 50%;
    overflow: clip;
    background: ${t('dial-container-color')};
    cursor: pointer;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .dial[data-ring='inner'] {
    --_radius: var(--_inner);
  }
  .numbers {
    position: absolute;
    inset: 0;
    transition: opacity var(--_move);
  }
  .numbers.faded {
    opacity: 0;
  }
  .number {
    position: absolute;
    left: calc(50% + var(--_r) * var(--_x));
    top: calc(50% + var(--_r) * var(--_y));
    translate: -50% -50%;
    ${typefaceOf(t, 'dial-label-typescale')}
    letter-spacing: ${t('dial-label-typescale-letter-spacing')};
    color: ${t('dial-label-color')};
    white-space: nowrap;
    pointer-events: none;
  }
  .number.outer {
    --_r: var(--_outer);
  }
  .number.inner {
    --_r: var(--_inner);
  }
  /* DTM-24: the pending value's number on the face lies wholly under the handle, which the copy inside it draws in
     selected-label.color: the face's own is not drawn, so that what a contrast check reads there is the copy on the
     handle. It is taken away as the handle arrives (after the dial motion) and given back at once as the handle leaves. */
  .face .number[data-covered] {
    visibility: hidden;
    transition: visibility 0s linear ${t('motion-dial-duration')};
  }
  .dial[data-instant] .face .number[data-covered] {
    transition: none;
  }
  /* DTM-50: a number outside min and max keeps its place on the dial, faded. */
  .number[data-unavailable] {
    opacity: ${t('time-unavailable-opacity')};
  }
  .center {
    position: absolute;
    left: 50%;
    top: 50%;
    inline-size: ${t('dial-center-size')};
    block-size: ${t('dial-center-size')};
    translate: -50% -50%;
    border-radius: 50%;
    background: ${t('dial-track-color')};
    pointer-events: none;
  }
  /* DTM-26: the arm turns to the value's angle (along the shorter arc: the element keeps the angle continuous) and the
     handle moves between the rings over the dial motion; the copy inside the handle turns back by as much.
     DTM-24: the arm and the copy are points (the dial's centre, no size) that their parts stand around, never boxes as
     large as the dial — and so are the copy's layers of numbers, which fill the copy: a box over the numbers, though it
     draws nothing, is what a contrast check takes for something drawn over them, and it could check none of them. */
  .arm {
    position: absolute;
    left: 50%;
    top: 50%;
    inline-size: 0;
    block-size: 0;
    rotate: var(--_angle, 0deg);
    transition: rotate var(--_move);
    pointer-events: none;
  }
  .track {
    --_length: var(--_radius);
    position: absolute;
    left: calc(${t('dial-track-width')} / -2);
    top: calc(-1 * var(--_length));
    inline-size: ${t('dial-track-width')};
    block-size: var(--_length);
    background: ${t('dial-track-color')};
    transition:
      top var(--_move),
      block-size var(--_move);
  }
  /* DTM-24: with the handle on the outer ring of the 24-hour dial, the inner ring's number at the same angle stands
     between the centre and the handle; the track ends half the handle's size short of that number's place, as long as it
     is on the inner ring, and never runs through it. */
  .dial[data-rings='2'][data-ring='outer'] .track {
    --_length: calc(var(--_inner) - var(--_handle) / 2);
  }
  /* DTM-24: the handle turns back by the arm's angle, so that it stands square to the dial: its box is the circle's
     own square, never the larger square around a turned one, which covered the centres of the numbers beside it and of
     two beyond it, so that a contrast check could not read them. The turn inside it takes the arm's angle again, so that
     the copy stands where it stood. */
  .handle {
    position: absolute;
    left: calc(var(--_handle) / -2);
    top: calc(-1 * var(--_radius) - var(--_handle) / 2);
    inline-size: var(--_handle);
    block-size: var(--_handle);
    border-radius: 50%;
    overflow: hidden;
    background: ${t('dial-handle-color')};
    rotate: calc(var(--_angle, 0deg) * -1);
    transition:
      top var(--_move),
      rotate var(--_move);
  }
  .turn {
    position: absolute;
    inset: 0;
    rotate: var(--_angle, 0deg);
    transition: rotate var(--_move);
  }
  .copy {
    position: absolute;
    left: calc(var(--_handle) / 2);
    top: calc(var(--_radius) + var(--_handle) / 2);
    inline-size: 0;
    block-size: 0;
    rotate: calc(var(--_angle, 0deg) * -1);
    transition:
      rotate var(--_move),
      top var(--_move);
  }
  .copy .number {
    color: ${t('dial-selected-label-color')};
  }
  .between {
    position: absolute;
    left: 50%;
    top: 50%;
    inline-size: ${t('dial-center-size')};
    block-size: ${t('dial-center-size')};
    translate: -50% -50%;
    border-radius: 50%;
    background: ${t('dial-selected-label-color')};
  }
  /* DTM-25: a press or a drag moves the handle without animation. */
  .dial[data-instant] :is(.arm, .track, .handle, .turn, .copy) {
    transition: none;
  }

  /* DTM-33: the error line, set as a field's supporting text. */
  .error {
    flex: none;
    padding-inline: ${t('container-padding-inline')};
    ${typefaceOf(t, 'error-typescale')}
    letter-spacing: ${t('error-typescale-letter-spacing')};
    color: ${t('error-color')};
    overflow-wrap: break-word;
  }

  /* DTM-34: Cancel and OK as a full-width Button group places them (fill): a row they share equally — each Button's
     container stretched across its share — or, when a label does not fit its share, a column (OK on top) as wide as the
     container; actions.gap apart, actions.padding-block above and below. end: at their own widths, aligned to the end. */
  .actions {
    display: flex;
    flex: none;
    gap: ${t('actions-gap')};
    padding-block: ${t('actions-padding-block')};
    padding-inline: ${t('container-padding-inline')};
  }
  .actions > * {
    display: grid;
    flex: 1 1 0;
    min-inline-size: 0;
  }
  .actions.stacked {
    flex-direction: column;
  }
  .actions.stacked > *,
  .actions.measuring > * {
    flex: none;
  }
  .surface[data-arrangement='end'] .actions {
    justify-content: flex-end;
  }
  .surface[data-arrangement='end'] .actions > * {
    flex: none;
  }
  .surface[data-arrangement='end'] .actions.stacked {
    align-items: flex-end;
  }

  /* DTM-33: the polite announcement of the error line, read and never drawn. */
  .announce {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* DTM-19, DTM-26, DTM-27, DTM-35: where motion is reduced every change is made at once (a modal surface still fades). */
  ${reducedMotion(css`
    .dial *,
    .selector,
    .range-field,
    .ground,
    .row {
      transition: none !important;
    }
  `)}

  /* DTM-31: corner smoothing on the surface, the selectors, the range fields and the wheels' selection containers (data-tanrei-shape). */
  ${shape}

  @media (forced-colors: active) {
    .surface {
      border: ${t('divider-width')} solid CanvasText;
    }
    .divider {
      background: CanvasText;
    }
    .selector,
    .range-field {
      border: ${t('divider-width')} solid CanvasText;
    }
    .selector.selected,
    .range-field.selected,
    .wheel.typing > .ground {
      border: ${t('divider-width')} solid Highlight;
    }
    .wheels[data-span='joined'] > .band,
    .wheels[data-span='each'] .wheel > .ground {
      border-block: ${t('divider-width')} solid Highlight;
    }
    .dial {
      border: ${t('divider-width')} solid CanvasText;
    }
    .handle,
    .track,
    .center {
      background: Highlight;
    }
    .copy .number {
      color: HighlightText;
    }
  }
`;
