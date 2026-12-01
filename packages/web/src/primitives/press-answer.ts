import { type PressedFeedback, pressedFeedback } from './behavior.js';
import { flatParent } from './flat-tree.js';

// What a press is answered with — `sys.behavior.pressed-feedback` and `sys.motion.duration.press-hold` — is the cascade's,
// and reading the cascade in the task of a pointerdown has the browser style the page for it there and then: the
// pointer has just come onto the control, and WebKit styles the whole document to answer the read (10 to 17 ms on a
// docs page in CI's WebKit, in every press, before the frame that styles it anyway). So what a press read is kept for
// the scope it was read in, and the next press there uses it while nothing that could have changed it has changed.
//
// A scope is the nearest element, from the pressed host up the flat tree, that carries a system or the product's own
// tokens — `data-tanrei-system`, or an inline style that names a `--tanrei-` token — else the document's root. What
// could change an answer is watched (one observer for the page, made at the first press): any attribute of the root
// and of the body, a system put on or taken off anywhere in the document, an inline style that names a token, and a
// stylesheet (`<style>`, `<link rel="stylesheet">`) put in, taken out or rewritten. Each of them sets every kept answer aside; what the task of the press itself changed is taken
// (`takeRecords()`) before the answer is chosen. A kept answer is read again in the read phase of the next frame, after
// its layout and before its paint, where reading costs nothing, and corrected there where the cascade says otherwise:
// what the cascade says is drawn in the first frame of the press, also where it changed in a way nothing watches (a
// linked stylesheet that has just loaded, a rule a class brings in, a constructed stylesheet adopted, a media query).

/** What a press is answered with: the system's pressed feedback, and press-hold in ms. */
export interface PressAnswer {
  feedback: PressedFeedback;
  hold: number;
}

/** What names a token: an inline style that holds none is the layout's (a surface's place), and scopes nothing. */
const TOKENS = '--tanrei-';

/** Counts what could have changed an answer: an answer kept at another count is set aside. */
let epoch = 0;
/** The page's watch, once made (null where there is nothing to watch with). */
let watcher: MutationObserver | null | undefined;
const kept = new WeakMap<Element, PressAnswer & { epoch: number }>();

/** A stylesheet: a `<style>`, or a `<link>` to one (not a module's preload, a prefetch or an icon). */
const isSheet = (node: Node) => node.nodeName === 'STYLE' || (node as HTMLLinkElement).rel === 'stylesheet';
/**
 * Whether a record can have changed an answer: any attribute of the root, any but the style of the body, a system put
 * on or taken off an element, an inline style that holds a token, a stylesheet put in, taken out or rewritten. (An
 * inline style that no longer holds a token scopes nothing any more: the answer of the scope around it is used.)
 */
const touches = (record: MutationRecord) =>
  record.type === 'attributes'
    ? record.attributeName !== 'style' || record.target === document.documentElement || !!(record.target as Element).getAttribute('style')?.includes(TOKENS)
    : isSheet(record.target) || [...record.addedNodes, ...record.removedNodes].some(isSheet);
/** Counts what `records` say could have changed an answer. */
const count = (records: MutationRecord[]) => {
  if (records.some(touches)) epoch++;
};

/** The count now, with what the task has changed so far; null where nothing can watch, and nothing is kept. */
function now(): number | null {
  if (watcher === undefined) {
    watcher = typeof MutationObserver === 'undefined' ? null : new MutationObserver(count);
    watcher?.observe(document, { subtree: true, childList: true, attributeFilter: ['data-tanrei-system', 'style'] });
    for (const element of [document.documentElement, document.body]) if (element) watcher?.observe(element, { attributes: true });
  }
  if (!watcher) return null;
  count(watcher.takeRecords());
  return epoch;
}

/** The scope of `host`: the nearest element from it up the flat tree with a system or a token of its own, else the root. */
function scopeOf(host: Element): Element {
  let at: Element | null = host;
  while (at && at !== document.documentElement && !at.hasAttribute('data-tanrei-system') && !at.getAttribute('style')?.includes(TOKENS)) at = flatParent(at);
  return at ?? host;
}

/** The answer kept for the scope of `host`, while nothing that could change it has changed; null otherwise. */
export function keptAnswer(host: Element): PressAnswer | null {
  const answer = kept.get(scopeOf(host));
  return answer && answer.epoch === now() ? answer : null;
}

/**
 * The answer the cascade gives a press on `host` now — press-hold from `carrier`, which holds it as a transition-delay
 * (`pressHold()`, src/primitives/press.ts): 0 without one — kept for its scope when there is a carrier to read it from.
 */
export function readAnswer(host: Element, carrier: Element | null): PressAnswer {
  const answer = { feedback: pressedFeedback(host), hold: carrier ? Number.parseFloat(getComputedStyle(carrier).transitionDelay) * 1000 : 0 };
  const at = now();
  if (carrier && at !== null) kept.set(scopeOf(host), { ...answer, epoch: at });
  return answer;
}
