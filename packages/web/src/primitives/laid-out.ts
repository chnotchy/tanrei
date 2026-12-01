// Where an element is and how large, read only once it is laid out.
//
// An element that is not laid out — in a dialog or a sheet not shown yet, under `display: none` on it or an ancestor —
// has no box: its sizes read 0 and its box is one of nothing at the window's corner. A size or a position read from it
// and placed by (a list scrolled by its rows' height, a dialog stood over a column, a surface beside an anchor) is
// wrong once it is shown, and nothing tells its element to place it again.
//
// What is read here is read from an element that is laid out, and from no other: `readLayout()` gives nothing for one
// that is not. `LaidOut` waits for it: it watches the element with the shared resize observer (`ResizeWatch`) until
// it has a size, and then calls its host back to read and place again — before that frame is painted, so the first
// frame shown has it placed.
//
// Components read sizes and positions only through this, or through a primitive that reads for them (`anchored.ts`
// and `follow.ts` for a surface beside an anchor): the lint rule `tanrei/layout-reads` (packages/web/lint/) refuses
// a component's own read.
//
// The limit: an element laid out with no size at all (an empty box, 0 × 0) is laid out, and `readLayout()` gives its
// layout; but one that is shown with no size is not reported by the resize observer until it has one, so a wait for it
// goes on until then.

import { ResizeWatch } from './resize-watch.js';

/**
 * What an element that is laid out reads for its size and position: each read when it is asked for, from the page as
 * it is laid out then. Named apart from the element's own properties, which a component does not read (the lint rule).
 */
export interface Layout {
  /** Its border box in the window, transforms included (`getBoundingClientRect()`). */
  readonly box: DOMRectReadOnly;
  /** The boxes of its fragments, one for each line an inline element is broken over (`getClientRects()`). */
  readonly rects: DOMRectList;
  /** Its border box, untransformed and rounded (`offsetWidth`, `offsetHeight`); 0 for an element that is not HTML. */
  readonly width: number;
  readonly height: number;
  /** Its padding box, without scroll bars (`clientWidth`, `clientHeight`). */
  readonly innerWidth: number;
  readonly innerHeight: number;
  /** What it holds, scrolled out of sight or not (`scrollWidth`, `scrollHeight`). */
  readonly overflowWidth: number;
  readonly overflowHeight: number;
}

/**
 * Whether `element` is laid out: in the page, with a box — not under `display: none`, not `display: contents`, not
 * in a subtree `content-visibility: hidden` skips. Hidden (`visibility: hidden`) it is laid out, and so is an empty box.
 */
export function laidOut(element: Element): boolean {
  if (!element.isConnected) return false;
  if (typeof element.checkVisibility === 'function') return element.checkVisibility();
  return element.getClientRects().length > 0;
}

class ElementLayout implements Layout {
  constructor(private readonly element: Element) {}
  get box() {
    return this.element.getBoundingClientRect();
  }
  get rects() {
    return this.element.getClientRects();
  }
  get width() {
    return this.element instanceof HTMLElement ? this.element.offsetWidth : 0;
  }
  get height() {
    return this.element instanceof HTMLElement ? this.element.offsetHeight : 0;
  }
  get innerWidth() {
    return this.element.clientWidth;
  }
  get innerHeight() {
    return this.element.clientHeight;
  }
  get overflowWidth() {
    return this.element.scrollWidth;
  }
  get overflowHeight() {
    return this.element.scrollHeight;
  }
}

/**
 * `element`'s layout where it is laid out (`laidOut()`); where it is not, nothing. For a read that nothing is placed by
 * once the element is laid out — a press measures what was pressed, and an element not laid out is not pressed. Where
 * something is placed by it, `LaidOut` reads it, and waits.
 */
export function readLayout(element: Element): Layout | null {
  return laidOut(element) ? new ElementLayout(element) : null;
}

/**
 * Reads an element's layout for its host, and waits for an element not laid out: the host is called back (`place`)
 * once it is, to read again and place by what it reads. One wait at a time: a host that places two things by two
 * elements has one of these for each. It watches with a `ResizeWatch` of its own, and an element is watched for the
 * last that asked (src/primitives/resize-watch.ts): wait on an element the host does not also watch for its resizes.
 */
export class LaidOut {
  private readonly sizes = new ResizeWatch(() => this.sized());
  /** The element read and not laid out, waited for; the element watched for it. */
  private awaited: { element: Element; watched: Element } | null = null;

  /** `place`: called once, in the frame the element waited for is laid out, before it is painted. */
  constructor(private readonly place: () => void) {}

  /**
   * `element`'s layout where it is laid out, and any wait ends. Where it is not, nothing, and it is waited for:
   * `watched` (the element itself unless given — an ancestor laid out with it, such as the list that holds the row
   * read) is watched until it has a size, and then `place` is called if `element` is laid out by then.
   */
  read(element: Element, watched: Element = element): Layout | null {
    if (laidOut(element)) {
      this.stop();
      return new ElementLayout(element);
    }
    if (this.awaited?.element !== element || this.awaited.watched !== watched) {
      this.stop();
      this.awaited = { element, watched };
      this.sizes.watch(watched, { box: 'border-box' });
    }
    return null;
  }

  /** Whether an element read is waited for. */
  get waiting(): boolean {
    return this.awaited !== null;
  }

  /** Waits no more (the host is disconnected, or places nothing by it now): `place` is not called for it. */
  stop() {
    this.awaited = null;
    this.sizes.stop();
  }

  private sized() {
    const awaited = this.awaited;
    if (!awaited) return;
    // Taken out of the page, it is laid out nowhere: the host reads again when it is drawn again.
    if (!awaited.element.isConnected) {
      this.stop();
      return;
    }
    if (!laidOut(awaited.element)) return;
    this.stop();
    this.place();
  }
}
