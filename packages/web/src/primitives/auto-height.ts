// The height of a native text area that follows its lines (ETI-7 to ETI-10).
//
// A `<textarea>` has the height it is given, never the height of its text. This routine gives it one: it measures the
// lines the text needs in the width the element has, holds them between a fewest and a most, and — where the change
// follows the value — moves the height there from the one shown, as ONE motion however many lines came or went.
//
// What moves is a box around the native element, never the element and never its text:
//
//   <div class="box">            ← `box`: its block size is the animated one. It is what the host is as tall as, so the
//     <textarea class="input">     height the element takes IN ITS LAYOUT changes at every frame (ETI-10) and a holder
//   </div>                         that sizes itself to its content follows with no script of its own.
//
// The native element is given its end height at once (`--_rows`, which the component's stylesheet multiplies by one
// line of its text style). A box as tall as its text has nothing to scroll, so the browser never scrolls the first line
// away to show a caret on a line the box does not hold yet; the first line stays at the top edge at every frame, and
// the box, which clips while it moves, uncovers the new lines as its bottom edge passes them. The box clips without
// being a scroll container (`overflow: clip` in the component's stylesheet): one that only hides what overflows it can
// still be scrolled, and the browser would scroll it to reveal the caret on the new line. Going down, the element is
// the smaller height at once and the box still holds the room that leaves.
//
// It holds no token and writes no duration: the component's stylesheet says how `[data-resizing]` moves
// (`transition: block-size <its duration> <its curve>`), and a stylesheet that says none — reduced motion — is a change
// made at once. It asks for no frame and no layout at rest: it runs when it is called, and reads the layout only then.
// While the box moves, it reads in each frame's read phase whether a change made at once has arrived (`follow()`).
//
// A change made at once (`fit(false)`: a first drawing, a new width, a face that arrived) is read with every other
// host's of the turn (src/primitives/read-phase.ts), in two steps: the line and the width first; then, every text area
// of the turn given no height at once — its box held at the height it has, so nothing around it moves — the lines each
// needs, and the heights written from them. A text area that measured in its own update had the browser lay the page
// out for it three times, once per instance. A change that follows the value moves from the height shown, and is
// measured there and then: it is one element's, at a keystroke.

import { motionReduced } from './motion.js';
import { readInPhase, readTogether } from './read-phase.js';

/** What the routine reads and writes; each is asked for when it runs, so an element drawn again is found again. */
export interface AutoHeightOptions {
  /** The box whose block size is the animated one. */
  box: () => HTMLElement | null;
  /** The native text area; none while the component shows one line (`<input>`), which needs no routine. */
  input: () => HTMLTextAreaElement | null;
  /**
   * A copy of the placeholder, laid out in the element's own width and text style and drawn nowhere, whose
   * `scrollHeight` is the height the placeholder's lines need (ETI-22): a browser does not count a placeholder among
   * what a text area scrolls. Read only while the value is empty. While the placeholder shows, the component's
   * stylesheet makes the text area as tall as the copy's lines by the layout alone (bounded by the fewest and the
   * most), so a text style that changes them changes the text area's size, and its report only reads it.
   */
  placeholder?: () => HTMLElement | null;
  /** The fewest lines it shows; anything below one is one. */
  min: () => number;
  /** The most lines it shows before the text scrolls inside it; 0 is no limit, and one below `min` is `min`. */
  max: () => number;
  /** A change is made at once while this answers true: a pointer held down in the text (ETI-9). */
  still?: () => boolean;
  /** The number of lines shown is about to change, or is first known: called once, before any motion of that change begins. */
  rows?: (rows: number, scrolling: boolean) => void;
  /**
   * The text area is about to change size in the report of the resize observer that watches it (`relaid()`, where the
   * browser does not size it by its text): stop observing it now and observe it again in the next frame's read phase
   * (src/primitives/resize-watch.ts, `hold()` and `resume()`). A box that changes size in a report is reported again
   * in that frame only if it lies deeper than every box reported before it, and the text area was one of them: written
   * while it is observed, it was left undelivered, and the browser raised "ResizeObserver loop completed with
   * undelivered notifications". Observed again, it is reported at the size the write gave it, which it was fitted for.
   */
  hold?: () => void;
}

/**
 * Whether the browser sizes the text area by its text (`field-sizing: content`, which the component's stylesheet gives
 * it where the browser has it), as the cascade decides it.
 */
const sizedByContent = (style: CSSStyleDeclaration) => style.getPropertyValue('field-sizing') === 'content';

/** The lines a measured height is: a whole number, a hair's breadth forgiven (a line of 24.5 px reported as 24). */
const wholeLines = (lines: number) => Math.max(1, Math.ceil(lines - 0.05));

/**
 * Whether a transition of a property `property` matches still runs on `element` (or is held, paused): the motion a
 * `transitionend` or `transitioncancel` would end is not over while one does.
 *
 * A change that arrives while a height moves replaces that motion with one from the height then shown, and the replaced
 * transition is cancelled. Its `transitioncancel` is dispatched with the next frame's events — after the new motion has
 * begun — so a handler that takes every such event for the end of the motion would end the new one, and the height
 * would jump to its end. An event of the motion that has ended finds none still running: a finished transition is no
 * longer one of the element's animations.
 */
export const stillMoving = (element: Element, property: RegExp): boolean =>
  element.getAnimations().some((animation) => property.test((animation as CSSTransition).transitionProperty ?? '') && animation.playState !== 'finished');

export class AutoHeight {
  /** The lines the element shows, or is on its way to show; 0 until it was first fitted. */
  rows = 0;
  /** Whether the text has more lines than it shows, and scrolls inside it. */
  scrolling = false;
  /** The width and the line the last fit was made for: a different one is a change that is made at once (ETI-9). */
  private laid: { width: number; line: number; copy: number } | null = null;
  /** The height of the placeholder's copy the last measure read: 0 while the value is not empty (`needed()`). */
  private copied = 0;
  /** A change made at once has been asked for and not read yet: a second request of the turn is the same one. */
  private asked = false;
  /** The change made at once was asked for by a report of the observer that watches the text area (`relaid()`). */
  private reported = false;

  constructor(private readonly options: AutoHeightOptions) {}

  /** `min` and `max` as the sentence reads them (ETI-7). */
  private bounds(): { min: number; max: number } {
    const least = Number(this.options.min());
    const min = Number.isFinite(least) && least >= 1 ? Math.floor(least) : 1;
    const most = Number(this.options.max());
    const max = Number.isFinite(most) && most > 0 ? Math.max(min, Math.floor(most)) : Number.POSITIVE_INFINITY;
    return { min, max };
  }

  private lineOf(input: HTMLElement): number {
    return Number.parseFloat(getComputedStyle(input).lineHeight) || 0;
  }

  /** The number of lines is `rows`: said once for each change, before anything moves. */
  private tell(rows: number, scrolling: boolean) {
    const changed = rows !== this.rows;
    this.rows = rows;
    this.scrolling = scrolling;
    if (changed) this.options.rows?.(rows, scrolling);
  }

  /** The component shows one line and has no text area: one line, nothing scrolling up or down, no box that moves. */
  single() {
    this.asked = false;
    this.reported = false;
    const box = this.options.box();
    if (box) this.settle(box);
    this.laid = null;
    this.tell(1, false);
  }

  /**
   * Fits the height to the lines of the text. With `animate` — a change that follows the value — the height moves from
   * the one shown to the new one; a change that arrives while it moves goes on from the height then shown, and nothing
   * is queued. Without it, and where the element is not laid out, a pointer is held down in the text or motion is
   * reduced, the change is made at once.
   *
   * A change made at once is read with every other host's of the turn (see the top of this file); one that follows the
   * value is made here. One that follows the value while a change made at once waits is made at once, here: what was
   * asked first is not undone by a motion.
   */
  fit(animate: boolean) {
    if (animate && !this.asked) {
      this.fitNow(true);
      return;
    }
    if (animate) {
      this.asked = false;
      this.fitNow(false);
      return;
    }
    if (this.asked) return;
    this.asked = true;
    readTogether(() => {
      if (!this.asked) return;
      this.asked = false;
      return this.readAtOnce();
    });
  }

  /** The first step of a change made at once: the line, the width and the box's height, read before any write. */
  private readAtOnce(): (() => void) | void {
    const box = this.options.box();
    const input = this.options.input();
    if (!box || !input) {
      this.reported = false;
      return;
    }
    const line = this.lineOf(input);
    const width = input.clientWidth;
    if (!line || !width) return () => this.unlaid(box, input);
    const held = box.getBoundingClientRect().height;
    return () => {
      if (this.asked) return;
      // The box keeps the height it has while its text area has none, so that nothing around it is laid out anew.
      this.settle(box);
      box.style.blockSize = `${held}px`;
      const { blockSize } = input.style;
      input.style.blockSize = '0px';
      // The second step: every text area of the turn has no height, and the page is laid out once for all of them.
      readTogether(() => {
        const needed = this.needed(input, line);
        return () => {
          input.style.blockSize = blockSize;
          this.write(box, input, needed, { width, line });
        };
      });
    };
  }

  /** The lines the text needs: what the element scrolls while it is given no height, and its placeholder's (ETI-22). */
  private needed(input: HTMLTextAreaElement, line: number): number {
    let needed = wholeLines(input.scrollHeight / line);
    this.copied = this.copyHeight(input);
    if (this.copied) needed = Math.max(needed, wholeLines(this.copied / line));
    return needed;
  }

  /** The height the placeholder's lines need while the value is empty, and 0 otherwise (ETI-22). */
  private copyHeight(input: HTMLTextAreaElement): number {
    return input.value ? 0 : (this.options.placeholder?.()?.scrollHeight ?? 0);
  }

  /** An element that is not shown has no lines to measure: it stands at its fewest until it is laid out. */
  private unlaid(box: HTMLElement, input: HTMLTextAreaElement) {
    const { min, max } = this.bounds();
    this.settle(box);
    this.writeRows(input, Math.max(min, Math.min(this.rows || min, max)), input.hasAttribute('data-overflows'));
    this.laid = null;
    if (!this.rows) this.tell(min, false);
  }

  /** The lines shown, from the lines needed, and the box as tall as they are. */
  private write(box: HTMLElement, input: HTMLTextAreaElement, needed: number, laid: { width: number; line: number }) {
    const { min, max } = this.bounds();
    const rows = Math.max(min, Math.min(needed, max));
    const scrolling = needed > rows;
    this.tell(rows, scrolling);
    this.laid = { ...laid, copy: this.copied };
    this.writeRows(input, rows, scrolling);
    this.settle(box);
  }

  /**
   * The lines the text area is tall (`--_rows`, which the component's stylesheet multiplies by one line) and whether it
   * scrolls. Asked by a report of the observer that watches it, a write that changes either — its height, or its scroll
   * bar and so its width — is made while it is held (`hold`).
   */
  private writeRows(input: HTMLTextAreaElement, rows: number, scrolling: boolean) {
    const value = String(rows);
    const reported = this.reported;
    this.reported = false;
    if (reported && (input.style.getPropertyValue('--_rows') !== value || input.hasAttribute('data-overflows') !== scrolling)) this.options.hold?.();
    input.style.setProperty('--_rows', value);
    input.toggleAttribute('data-overflows', scrolling);
  }

  /** `fit()` there and then: what it reads, and what it writes. */
  private fitNow(animate: boolean) {
    const box = this.options.box();
    const input = this.options.input();
    if (!box || !input) return;
    const line = this.lineOf(input);
    const width = input.clientWidth;
    if (!line || !width) {
      this.unlaid(box, input);
      return;
    }
    // The height shown: a running motion's, or at rest the lines last fitted, which the box was as tall as in the frame
    // drawn last. Its height now is not the one shown wherever the layout follows the value by itself: where the
    // browser sizes the text area by its text, and wherever the value has just emptied and the placeholder's copy makes
    // the box as tall as its lines (ETI-22) — both have already given the box the new height in the layout the read
    // would flush, and the motion would start where it ends.
    const shown = !animate ? 0 : this.rows && !box.hasAttribute('data-resizing') ? this.rows * line : box.getBoundingClientRect().height;
    const { blockSize } = input.style;
    input.style.blockSize = '0px';
    const needed = this.needed(input, line);
    input.style.blockSize = blockSize;
    // ETI-10: the number of lines is said while the height is still the one shown — which, where the layout follows the
    // value by itself (above), the box must hold until it is said.
    if (animate) box.style.blockSize = `${shown}px`;
    this.write(box, input, needed, { width, line });
    if (!animate || this.options.still?.() || motionReduced()) return;
    const end = box.getBoundingClientRect().height;
    if (Math.abs(end - shown) < 0.5) return;
    // From the height shown, drawn without a transition…
    box.style.blockSize = `${shown}px`;
    void box.offsetHeight;
    // …to the end height, as the stylesheet says `[data-resizing]` moves.
    box.setAttribute('data-resizing', '');
    box.style.blockSize = `${end}px`;
    // A stylesheet that gives the motion no time (a layer's duration of zero) starts none, and none will end.
    const style = getComputedStyle(box);
    if (!style.transitionDuration.split(',').some((time) => Number.parseFloat(time) > 0)) this.settle(box);
    else this.follow(box, input);
  }

  /**
   * ETI-9: while the box moves, each frame's read phase (src/primitives/read-phase.ts) — after the frame's layout, and
   * before any other resize observer's report — reads whether the width, the line or the placeholder's lines changed
   * (as `relaid()` reads them), and if they did, ends the motion there, in the frame of the change. Ended in the text
   * area's own report, the box changed size after the frame had reported every box above it — a holder that a
   * product's own observer watches — which was left undelivered, and the browser raised "ResizeObserver loop completed
   * with undelivered notifications". The report then finds the box at rest, and only reads the lines.
   */
  private follow(box: HTMLElement, input: HTMLTextAreaElement) {
    readInPhase(this, () => {
      if (!box.hasAttribute('data-resizing') || !box.isConnected) return;
      this.follow(box, input);
      if (!this.relaid(input, true)) return () => this.settle(box);
    });
  }

  /** The box is as tall as what it holds again: a motion has ended, or the next change is made at once. */
  private settle(box: HTMLElement) {
    if (box.hasAttribute('data-resizing')) box.removeAttribute('data-resizing');
    if (box.style.blockSize) box.style.blockSize = '';
  }

  /**
   * The box's own transition of its height ended or was cancelled: bind it to `transitionend` and `transitioncancel` on
   * the box. The event of a motion that a later change replaced arrives while that change's motion runs, and ends
   * nothing (`stillMoving`).
   */
  readonly ended = (event: TransitionEvent) => {
    const box = this.options.box();
    if (!box || event.target !== box || !/^(block-size|height|width)$/.test(event.propertyName)) return;
    if (stillMoving(box, /^(block-size|height)$/)) return;
    this.settle(box);
  };

  /**
   * The element was laid out again: where its width or the line of its text changed — a narrower column, enlarged
   * text, another text style — or, while the value is empty, the lines of its placeholder, the lines are counted again
   * and the height changes at once (ETI-9, ETI-22). A layout that changed none of them (the element's own height, which
   * it wrote itself) is left alone. Call it from a `ResizeObserver` of the native element.
   *
   * Where the browser sizes the text area by its text (`field-sizing: content`, which the component's stylesheet gives
   * it where the browser has it), and wherever its placeholder shows (the copy's lines, by the component's
   * stylesheet), the layout has already made the height follow, in the frame of the change: the lines are only read
   * and said here, and no size is written. A box that changes size in an observer's report is reported again in that
   * frame only if it lies deeper than every box reported before it: a height written here left the text area
   * undelivered whenever nothing above it changed size (a box of fixed size), and every box above it that a product's
   * own observer watches, and the browser raised "ResizeObserver loop completed with undelivered notifications".
   * Elsewhere the height is still fitted here, in the frame of the change, as it must be for that frame to show it.
   *
   * A motion under way was ended in the frame's read phase, before this report (`follow()`). With `peek`, it only
   * answers whether the width, the line and the placeholder's lines are still those of the last fit.
   */
  relaid(input = this.options.input(), peek?: boolean): boolean | void {
    if (!input?.isConnected) return true;
    const style = getComputedStyle(input);
    const width = input.clientWidth;
    const line = Number.parseFloat(style.lineHeight) || 0;
    const copy = this.copyHeight(input);
    if (this.laid && this.laid.width === width && this.laid.line === line && this.laid.copy === copy) return true;
    if (peek) return false;
    // While the placeholder shows (its copy has a height), the layout has made the height follow too.
    if (!sizedByContent(style) && !copy) {
      // The height is written in this report, while the text area is held (`hold`).
      this.reported = true;
      this.fit(false);
      return;
    }
    const box = this.options.box();
    if (!box || !line || !width) return;
    // ETI-9: a motion under way ends where the lines now are, at once — already in this frame's read phase (`follow()`),
    // so this finds the box at rest, unless that phase has not looked at it yet.
    this.settle(box);
    const { min, max } = this.bounds();
    const rows = Math.max(min, Math.min(wholeLines((Number.parseFloat(style.height) || 0) / line), max));
    const scrolling = Math.max(input.scrollHeight, copy) > input.clientHeight + 1;
    this.tell(rows, scrolling);
    this.laid = { width, line, copy };
    input.style.setProperty('--_rows', String(rows));
    input.toggleAttribute('data-overflows', scrolling);
  }
}
