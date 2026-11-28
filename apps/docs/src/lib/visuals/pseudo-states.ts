// The script side of a state matrix (components/visuals/StateMatrix.astro), run in the browser: an element of the
// figure held in a pointer or focus state it is not in.
//
// A component draws its hovered, focused and pressed states from the browser's own conditions — `:hover`,
// `:focus-visible` and `:focus-within`, the `data-pressed` its press controller writes on the element it presses, and
// the `data-hovered` a hover controller writes on the part a press would move (the slider's handle) — which nothing of
// its public surface can set, and no attribute of its own is added to the component for the docs' sake. So the docs
// restyle them on their side, as a state-forcing addon of a component workshop does, and hold the state where the
// browser would have it. Each condition of each style rule of the shadow roots involved is written again as itself or
// a mark of the docs' (`:hover` as `:is(:hover, [data-docs-held~="hover"])`), and the figure writes that mark on the
// elements that would be in the condition live:
//
// - the state is on one part, the one the keyboard would focus first (or the part asked for), not on every part the
//   component draws alike: a range slider held focused has one handle focused, as Tab gives it, not both;
// - the pointer is on that part: it and every element it stands in are hovered (`:hover` holds up the flat tree, so a
//   drawer whose item is hovered is hovered too, and draws its guides), and so is what it holds; the keyboard's focus
//   is on it (`:focus-visible`), and in it and every element it stands in (`:focus-within`);
// - what a controller writes — the press on the element it presses, the hover on the part a press would move — is on
//   the element of that kind nearest the part (the handle's own container, not the other handle's).
//
// Taken out of the selector, a condition could only add to what a rule matches: one in `:not()` (a connected button's
// divider, drawn while it has no keyboard focus) would draw what the state removes. Written as itself or the mark, it
// is true wherever either is, in `:not()` (which is then false), `:is()`, `:where()`, `:has()` and the host's own
// `:host()` alike, and weighs what it weighed: the mark, one attribute, weighs no more than the condition. So the order
// in which states win over each other (pressed over focused over hovered, disabled over all) is the component's own,
// and an element no figure marks draws exactly what it draws with its own sheets. Elements are marked only inside the
// figure's element and the ancestors it stands in up to the figure's own box (`within`), so nothing else on the page
// changes. A rule that holds only where the primary pointer hovers (`@media (hover: hover)`) is written once more,
// with the mark alone, for a screen where it does not (`@media not (hover: hover)`), so that a figure read on a touch
// screen shows the hovered state too.
//
// A press is drawn the way the system the figure is drawn under answers one (`sys.behavior.pressed-feedback`): the
// pressed tokens on the whole container (`overlay`) or the content's pressed tokens with the control dimmed (`dim`);
// a ripple, which grows from the point of contact and has no still frame, is drawn as the overlay it covers the
// container with; and where a system answers a press with nothing, what the component draws for any press (a bare
// `[data-pressed]`) is drawn, and nothing else.
//
// Copies are made once per stylesheet, shared by every element that adopts it, and the original sheets are left as
// they are.

/** The conditions a figure holds, each with the mark the figure writes on an element that is in it. */
const CONDITIONS: { mark: string; pattern: RegExp }[] = [
  { mark: 'hover', pattern: /^:hover(?![\w-])/ },
  // What a hover controller writes where the hover is the part a press would move, not the box under the pointer (the
  // slider's handle, the rating's item).
  { mark: 'data-hovered', pattern: /^\[data-hovered\]/ },
  { mark: 'focus-visible', pattern: /^:focus-visible(?![\w-])/ },
  { mark: 'focus-within', pattern: /^:focus-within(?![\w-])/ },
  // "Pressed, with any feedback but none" (what holds the transitions still as the press begins), then each feedback,
  // then any press at all (the last, so that it does not take the first one's start).
  { mark: 'pressed', pattern: /^\[data-pressed\]:not\(\[data-pressed=(['"])none\1\]\)/ },
  { mark: 'pressed-overlay', pattern: /^\[data-pressed=(['"])overlay\1\]/ },
  { mark: 'pressed-ripple', pattern: /^\[data-pressed=(['"])ripple\1\]/ },
  { mark: 'pressed-dim', pattern: /^\[data-pressed=(['"])dim\1\]/ },
  { mark: 'pressed-any', pattern: /^\[data-pressed\]/ },
];

/** The marks a controller writes on one element of a kind (the press, the hover a press would move): each is put on the nearest such element. */
const WRITTEN = new Set(['data-hovered', 'pressed', 'pressed-overlay', 'pressed-ripple', 'pressed-dim', 'pressed-any']);

/** The attribute a figure sets on the element it holds: the states it holds it in, a list of words, as `class` is. */
export const STATE_ATTRIBUTE = 'data-docs-state';
/** The attribute a figure sets on each element that is in a condition it holds: the conditions' marks. */
export const MARK_ATTRIBUTE = 'data-docs-held';
const markOf = (word: string) => `[${MARK_ATTRIBUTE}~="${word}"]`;

/** What a figure's cell holds for a state it shows: the words of `STATE_ATTRIBUTE`, given the press feedback the system names. */
export function wordsOf(state: string, feedback: string): string[] {
  if (state !== 'pressed') return state === 'hovered' || state === 'focused' ? [state] : [];
  // A ripple has no still frame: the overlay it ends as stands for it.
  const shown = feedback === 'ripple' ? 'overlay' : feedback;
  return shown === 'overlay' || shown === 'dim' ? ['pressed', `pressed-${shown}`] : ['pressed'];
}

/** The index of the bracket that closes the one opened at `open`. */
function closing(text: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let at = open; at < text.length; at++) {
    const char = text[at];
    if (quote) {
      if (char === '\\') at++;
      else if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') {
      depth--;
      if (depth === 0) return at;
    }
  }
  return -1;
}

/** The index after the comment, string or escape that starts at `at`; `at` itself where none starts there. */
function skipped(text: string, at: number): number {
  const char = text[at];
  if (char === '\\') return at + 2;
  if (char === '/' && text[at + 1] === '*') {
    const end = text.indexOf('*/', at + 2);
    return end < 0 ? text.length : end + 2;
  }
  if (char === '"' || char === "'") {
    for (let next = at + 1; next < text.length; next++) {
      if (text[next] === '\\') next++;
      else if (text[next] === char) return next + 1;
      // A string that meets the end of its line ends there (a bad string, CSS Syntax 3).
      else if (text[next] === '\n') return next;
    }
    return text.length;
  }
  return at;
}

/** A combinator, white space or a list's comma: where a compound selector ends. */
const BETWEEN = /[\s>+~,]/;
/** The pseudo-elements CSS 2 wrote with one colon. */
const LEGACY_ELEMENTS = /^:(?:before|after|first-line|first-letter)(?![\w-])/;

/** A condition found in a selector list. */
interface Found {
  start: number;
  end: number;
  mark: string;
  /** The compound selector it is written on, without its conditions (`*` where nothing else is left); null for the host's own (`:host(…)`). */
  compound: string | null;
}

/** Where the compound selector that goes on at `from` ends: a combinator, a comma, an argument's end or a pseudo-element. */
function compoundEnd(list: string, from: number): number {
  for (let at = from; at < list.length; ) {
    const past = skipped(list, at);
    if (past !== at) {
      at = past;
      continue;
    }
    const char = list[at];
    if (char === '[' || char === '(') {
      const close = closing(list, at);
      at = close < 0 ? list.length : close + 1;
    } else if (BETWEEN.test(char) || char === ')' || list.startsWith('::', at) || LEGACY_ELEMENTS.test(list.slice(at))) return at;
    else at++;
  }
  return list.length;
}

/**
 * Each condition of a selector list a figure can hold, in the order written, wherever it stands: at the top level, in
 * the host's own `:host(…)`, in `:is()`, `:where()`, `:has()` or `:not()`. Brackets, strings and comments are read
 * past; a condition is what one of `CONDITIONS` matches where it starts.
 */
function conditionsOf(list: string): Found[] {
  const found: { start: number; end: number; mark: string; levels: Level[] }[] = [];
  const levels: Level[] = [{ from: 0, kind: 'other', name: 0, open: -1 }];
  for (let at = 0; at < list.length; ) {
    const rest = list.slice(at);
    const condition = CONDITIONS.find(({ pattern }) => pattern.test(rest));
    if (condition) {
      const length = condition.pattern.exec(rest)![0].length;
      found.push({ start: at, end: at + length, mark: condition.mark, levels: levels.map((level) => ({ ...level })) });
      at += length;
      continue;
    }
    const past = skipped(list, at);
    if (past !== at) {
      at = past;
      continue;
    }
    const char = list[at];
    if (char === '[') {
      const close = closing(list, at);
      at = close < 0 ? list.length : close + 1;
      continue;
    }
    if (char === '(') {
      const name = /::?[\w-]+$/.exec(list.slice(0, at))?.[0] ?? '';
      levels.push({ from: at + 1, kind: /^:host(?:-context)?$/.test(name) ? 'host' : SAME.test(name) ? 'same' : 'other', name: at - name.length, open: at });
    } else if (char === ')') {
      if (levels.length > 1) levels.pop();
    } else if (BETWEEN.test(char)) levels.at(-1)!.from = at + 1;
    at++;
  }
  /** A stretch of the list without the conditions in it. */
  const without = (from: number, to: number) => {
    let text = '';
    let at = from;
    for (const other of found.filter((each) => each.start >= from && each.end <= to)) {
      text += list.slice(at, other.start);
      at = other.end;
    }
    return text + list.slice(at, to);
  };
  return found.map(({ start, end, mark, levels }) => {
    // What the element it marks is, as `querySelectorAll` reads it: its compound without its conditions, and, where that
    // is the subject of an argument of `:is()`, `:where()` or `:not()` (whose element is the compound's own), what
    // stands before the argument in the compound around it.
    let level = levels.length - 1;
    let until = compoundEnd(list, end);
    let compound = without(levels[level].from, until).trim();
    const subject = (at: number) => at >= list.length || /^\s*[,)]/.test(list.slice(at));
    while (level > 0 && levels[level].kind === 'same' && subject(until)) {
      const close = closing(list, levels[level].open);
      const after = close < 0 ? list.length : compoundEnd(list, close + 1);
      compound = `${without(levels[level - 1].from, levels[level].name)}${compound}${close < 0 ? '' : without(close + 1, after)}`.trim();
      level--;
      until = after;
    }
    if (levels[level].kind === 'host') return { start, end, mark, compound: null };
    return { start, end, mark, compound: compound.trim() || '*' };
  });
}

/** An argument the scan is in: where its current compound began, what takes it, and where that pseudo-class begins. */
interface Level {
  from: number;
  /** `same`: its selectors match the element the compound around it does (`:is()`, `:where()`, `:not()`); `host`: the host's own. */
  kind: 'same' | 'host' | 'other';
  /** Where the pseudo-class that takes it begins, and its opening parenthesis. */
  name: number;
  open: number;
}
const SAME = /^:(?:is|where|not|matches|-webkit-any)$/;

/**
 * A selector list, held: each condition a figure can hold written as itself or its mark, `:is(:hover,
 * [data-docs-held~="hover"])`, which weighs what the condition does (the mark is one attribute, and every condition
 * weighs one at least). With `live` false, as its mark alone, at the condition's weight still (`:is(<mark>,
 * <condition>:not(*))`: the condition's arm matches nothing): what a rule that holds only where the pointer hovers is
 * written as for a screen where it does not. Null where the list names no condition.
 */
export function holdSelector(list: string, live = true): string | null {
  const found = conditionsOf(list);
  if (!found.length) return null;
  let text = list;
  for (const { start, end, mark } of [...found].reverse()) {
    const condition = text.slice(start, end);
    text = `${text.slice(0, start)}${live ? `:is(${condition}, ${markOf(mark)})` : `:is(${markOf(mark)}, ${condition}:not(*))`}${text.slice(end)}`;
  }
  return text;
}

// ── Writing the copies ────────────────────────────────────────────────────────────────────────────────────────────────
//
// The copies are written from the text a sheet was made from, never from the browser's serialization of its rules:
// `cssText` does not give back what was written. A shorthand whose value has `var()` in it, which a later longhand of
// the same rule overrides (the `font` every role's text is set with, then `font-variant-numeric`; the slider handle's
// `background: var(--_h)`, then `background-clip`), is serialized as its longhands with empty values, which a sheet
// made from that text drops: the copy drew a drawer item's trailing text in the page's 16px and the slider's handle
// without its fill. `all` comes back as every longhand it sets, and the custom properties beside it with other values.
// So a sheet is copied by its text: every rule as it was written, its selector with the conditions written as
// themselves or their marks and its block the rule's own, character for character.

/** The index after the brace that closes the block opened at `open` (the text's end where nothing closes it). */
function blockEnd(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; ) {
    const past = skipped(text, at);
    if (past !== at) {
      at = past;
      continue;
    }
    if (text[at] === '{') depth++;
    else if (text[at] === '}' && --depth === 0) return at + 1;
    at++;
  }
  return text.length;
}

/** What a rule's block holds, without its braces. */
const insideOf = (block: string) => block.slice(1, block.endsWith('}') ? -1 : undefined);

/** A rule as written: its prelude, the white space and comments before it included, and its block, braces included (null for a statement, `@layer a, b;`, or what ends the list). */
interface Written {
  prelude: string;
  block: string | null;
}

/** A list of rules as written: joined, the parts give back the text exactly. */
function rulesOf(text: string): Written[] {
  const rules: Written[] = [];
  let start = 0;
  let depth = 0;
  for (let at = 0; at < text.length; ) {
    const past = skipped(text, at);
    if (past !== at) {
      at = past;
      continue;
    }
    const char = text[at];
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    else if (char === ';' && depth === 0) {
      rules.push({ prelude: text.slice(start, at + 1), block: null });
      start = at + 1;
    } else if (char === '{') {
      const end = blockEnd(text, at);
      rules.push({ prelude: text.slice(start, at), block: text.slice(at, end) });
      start = at = end;
      depth = 0;
      continue;
    }
    at++;
  }
  if (start < text.length) rules.push({ prelude: text.slice(start), block: null });
  return rules;
}

/** A prelude without its comments and the white space around it: a selector list, or an at-rule's name and condition. */
function bare(prelude: string): string {
  let text = '';
  for (let at = 0; at < prelude.length; ) {
    const past = skipped(prelude, at);
    if (prelude.startsWith('/*', at)) text += ' ';
    else text += prelude.slice(at, Math.max(past, at + 1));
    at = Math.max(past, at + 1);
  }
  return text.trim();
}

/** An at-rule whose block is a list of rules, each of which may be held. */
const GROUP = /^@(?:media|supports|container|layer|scope|starting-style|document)(?![\w-])/i;
/** A rule that holds only where the primary pointer hovers: its rules are written once more, with the marks alone, for a screen where it does not. */
const HOVER_ONLY = /^@media\s*\(\s*hover\s*:\s*hover\s*\)$/i;
/** Where those are written: right after the rule they come from. */
export const NOT_HOVER_ONLY = '@media not (hover: hover)';

/** The compound selectors each mark a controller writes is written on in a sheet: the kinds of element it goes on. */
type Compounds = Map<string, Set<string | null>>;

/** A style rule's prelude, held (the white space and comments before its selector kept), and the compounds its marks are on. */
function heldPrelude(prelude: string, compounds: Compounds): string {
  for (const { mark, compound } of conditionsOf(prelude)) if (WRITTEN.has(mark)) (compounds.get(mark) ?? compounds.set(mark, new Set()).get(mark)!).add(compound);
  return holdSelector(prelude) ?? prelude;
}

/** A list of rules, held: each style rule's selector held where it names a condition, each group's rules in turn. */
function heldRules(text: string, compounds: Compounds): string {
  return rulesOf(text)
    .map(({ prelude, block }) => {
      if (block === null) return prelude;
      const name = bare(prelude);
      if (!name.startsWith('@')) return `${heldPrelude(prelude, compounds)}${block}`;
      const close = block.endsWith('}') ? '}' : '';
      if (!GROUP.test(name)) return `${prelude}${block}`;
      const inside = `${prelude}{${heldRules(insideOf(block), compounds)}${close}`;
      if (!HOVER_ONLY.test(name)) return inside;
      const touch = rulesOf(insideOf(block))
        .filter((inner) => inner.block !== null && !bare(inner.prelude).startsWith('@'))
        .map((inner) => {
          const held = holdSelector(inner.prelude, false);
          return held === null ? '' : `${held}${inner.block}`;
        })
        .join('');
      return touch ? `${inside}\n${NOT_HOVER_ONLY} {${touch}\n}` : inside;
    })
    .join('');
}

/**
 * A sheet's text, held: the text itself, character for character, but for the conditions of its selectors, each
 * written as itself or its mark (in every grouping rule, `@media`, `@supports`, `@container`, `@layer` …), and after a
 * rule that holds only where the pointer hovers, its rules with the marks alone for a screen where it does not.
 */
export function heldText(text: string): string {
  return heldRules(text, new Map());
}

/** Whether a list of rules names a condition a figure can hold: read from the sheet, only to say what is not copied. */
const holdable = (rules: CSSRuleList): boolean =>
  [...rules].some((rule) => ('selectorText' in rule && holdSelector((rule as CSSStyleRule).selectorText) !== null) || ('cssRules' in rule && holdable((rule as CSSGroupingRule).cssRules)));

/**
 * A figure is still: an element it holds in a state, and what it marks, is drawn in that state at once, without the
 * transition a state change takes in a product.
 */
const HELD = `:host(:is([${STATE_ATTRIBUTE}], [${MARK_ATTRIBUTE}]))`;
const STILL = `\n${HELD}, ${HELD} *, ${HELD} ::before, ${HELD} ::after { transition: none !important; }\n`;

/** The text each sheet was made from: the style an element declares (Lit's `elementStyles`, each a `CSSResult` that keeps its text and makes its sheet). */
const texts = new WeakMap<CSSStyleSheet, string>();
const copies = new WeakMap<CSSStyleSheet, CSSStyleSheet>();
/** Each copy's compounds, by the mark a controller writes. */
const compoundsOf = new WeakMap<CSSStyleSheet, Compounds>();

/** Learns the text of each sheet an element's class declares. */
function learn(element: Element): void {
  const styles = (element.constructor as { elementStyles?: unknown[] }).elementStyles ?? [];
  for (const style of styles) {
    if (typeof style !== 'object' || style === null || !('cssText' in style) || !('styleSheet' in style)) continue;
    const sheet = (style as { styleSheet?: CSSStyleSheet }).styleSheet;
    if (sheet) texts.set(sheet, String((style as { cssText: unknown }).cssText));
  }
}

/**
 * A stylesheet with every condition a figure can hold written as itself or its mark, made once per sheet from the
 * text it was made from. A sheet with no condition to hold is its own copy. One an element made at run time, whose
 * text is not kept, is left as it is, and said so: no element adopts one that names a condition today.
 */
export function heldSheet(sheet: CSSStyleSheet): CSSStyleSheet {
  if (compoundsOf.has(sheet)) return sheet;
  let copy = copies.get(sheet);
  if (!copy) {
    const text = texts.get(sheet);
    const compounds: Compounds = new Map();
    if (text === undefined || !holdable(sheet.cssRules)) {
      if (text === undefined && holdable(sheet.cssRules)) console.error('A figure cannot hold the states of a stylesheet whose text it does not have: its rules are drawn at rest.', sheet);
      copy = sheet;
    } else {
      copy = new CSSStyleSheet();
      copy.replaceSync(heldRules(text, compounds) + STILL);
    }
    copies.set(sheet, copy);
    compoundsOf.set(copy, compounds);
  }
  return copy;
}

/** A shadow root's sheets replaced by their copies (once; a sheet the element adopts later is copied when it is held again). */
function holdRoot(root: ShadowRoot): void {
  learn(root.host);
  const sheets = root.adoptedStyleSheets;
  const held = sheets.map(heldSheet);
  if (held.some((sheet, at) => sheet !== sheets[at])) root.adoptedStyleSheets = held;
}

// ── Where a state is ──────────────────────────────────────────────────────────────────────────────────────────────────

/** An element the keyboard stops on: what Tab would focus. */
const TABBABLE = ':is(a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable]:not([contenteditable="false"]), [tabindex]):not([tabindex^="-"])';

/** An element's parent in the flat tree: the slot it is drawn in, its parent, or the host of the shadow root it is in. */
const parentOf = (element: Element): Element | null => element.assignedSlot ?? element.parentElement ?? (element.parentNode instanceof ShadowRoot ? element.parentNode.host : null);

/** An element's children in the flat tree: its shadow root's, the elements a slot draws (else its own), or its own. */
function childrenOf(element: Element): Element[] {
  if (element.shadowRoot) return [...element.shadowRoot.children];
  if (element instanceof HTMLSlotElement) {
    const assigned = element.assignedElements({ flatten: true });
    return assigned.length ? assigned : [...element.children];
  }
  return [...element.children];
}

/** An element's descendants in the flat tree, in its order. */
const descendantsOf = (element: Element): Element[] => childrenOf(element).flatMap((child) => [child, ...descendantsOf(child)]);

/** The first element of an element's flat tree (itself first) that the keyboard stops on. */
const firstTabbable = (element: Element): Element | undefined => [element, ...descendantsOf(element)].find((each) => each.matches(TABBABLE));

/**
 * The one element a controller writes on, of the kinds `compounds` names (null: the host), nearest an element of the
 * flat tree: the element itself or the first of its ancestors that is of one of those kinds, else the first such
 * inside the nearest of them that holds one; the host, or else the root's first, where none does. A controller writes
 * on one element: the slider's hover is on the thumb of the handle the pointer is on, which rules name as any thumb
 * and as the thumb of one end. Null where the root has none.
 */
function nearest(root: ShadowRoot, compounds: Iterable<string | null>, from: Element): Element | null {
  const candidates = new Set<Element>();
  for (const compound of compounds) {
    if (compound === null) candidates.add(root.host);
    else
      try {
        for (const each of root.querySelectorAll(compound)) candidates.add(each);
      } catch {
        // A compound `querySelectorAll` does not read (none today): no element of its kind.
      }
  }
  const inRoot = [...candidates].filter((each) => each !== root.host).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  for (let at: Element | null = from; at && at !== root.host; at = parentOf(at)) {
    if (at.getRootNode() !== root) continue;
    if (candidates.has(at)) return at;
    const inside = inRoot.find((candidate) => at!.contains(candidate));
    if (inside) return inside;
  }
  return candidates.has(root.host) ? root.host : (inRoot[0] ?? null);
}

/** How an element is held: what it is held in, where, and the marks the hold wrote, by element. */
interface Held {
  words: string[];
  options: HoldOptions;
  marks: Map<Element, string[]>;
}
const holds = new WeakMap<Element, Held>();

export interface HoldOptions {
  /** The box the figure draws the element in: the ancestors it stands in are held up to it (not it), as the pointer and the focus would be in them. None: the element alone. */
  within?: Element | null;
  /** The part the state is on, or a part near it: the part the keyboard would focus nearest it. None: the first the keyboard would focus in the element. */
  near?: Element | null;
}

/**
 * The part of an element a held state is on: the one the keyboard would focus first in the part asked for (`near`),
 * else nearest it, else in the element; the element itself where nothing in it takes the focus.
 */
export function focusTargetOf(element: Element, near: Element | null = null): Element {
  for (let at: Element | null = near; at; at = at === element ? null : parentOf(at)) {
    const found = firstTabbable(at);
    if (found) return found;
  }
  return firstTabbable(element) ?? element;
}

/** The marks a hold wrote taken away again, but those another wrote. */
function unmark(held: Held): void {
  for (const [element, words] of held.marks) {
    const left = (element.getAttribute(MARK_ATTRIBUTE) ?? '').split(/\s+/).filter((word) => word && !words.includes(word));
    if (left.length) element.setAttribute(MARK_ATTRIBUTE, left.join(' '));
    else element.removeAttribute(MARK_ATTRIBUTE);
  }
  held.marks.clear();
}

function apply(element: HTMLElement, words: string[], options: HoldOptions): void {
  const previous = holds.get(element);
  if (previous) unmark(previous);
  const { within = null, near = null } = options;
  const target = focusTargetOf(element, near);
  // It and the elements it stands in: up to the element, and on up to the figure's box where there is one.
  const path: Element[] = [];
  for (let at: Element | null = target; at && at !== within; at = parentOf(at)) {
    path.push(at);
    if (!within && at === element) break;
  }
  const marks = new Map<Element, Set<string>>();
  const mark = (at: Element, word: string) => (marks.get(at) ?? marks.set(at, new Set()).get(at)!).add(word);
  if (words.includes('hovered')) for (const at of [...path, ...descendantsOf(target)]) mark(at, 'hover');
  if (words.includes('focused')) {
    mark(target, 'focus-visible');
    for (const at of path) mark(at, 'focus-within');
  }
  // What a controller writes, in each shadow root between the part and the element (the element's own included), on
  // the element of its kind nearest the part.
  const written = [
    ...(words.includes('hovered') ? ['data-hovered'] : []),
    ...(words.includes('pressed') ? ['pressed-any'] : []),
    ...(['overlay', 'dim'].flatMap((feedback) => (words.includes(`pressed-${feedback}`) ? ['pressed', `pressed-${feedback}`] : []))),
  ];
  const roots = new Set<ShadowRoot>();
  for (const at of path.slice(0, path.indexOf(element) + 1 || path.length)) if (at.getRootNode() instanceof ShadowRoot) roots.add(at.getRootNode() as ShadowRoot);
  if (element.shadowRoot) roots.add(element.shadowRoot);
  for (const root of roots) {
    holdRoot(root);
    for (const word of written) {
      const at = nearest(root, root.adoptedStyleSheets.flatMap((sheet) => [...(compoundsOf.get(sheet)?.get(word) ?? [])]), target);
      if (at) mark(at, word);
    }
  }
  // Every shadow root a marked element is in, or is the host of, is drawn from its copies.
  for (const at of marks.keys()) {
    if (at.getRootNode() instanceof ShadowRoot) holdRoot(at.getRootNode() as ShadowRoot);
    if (at.shadowRoot) holdRoot(at.shadowRoot);
  }
  const added = new Map<Element, string[]>();
  for (const [at, set] of marks) {
    const had = (at.getAttribute(MARK_ATTRIBUTE) ?? '').split(/\s+/).filter(Boolean);
    const more = [...set].filter((word) => !had.includes(word));
    if (!more.length) continue;
    at.setAttribute(MARK_ATTRIBUTE, [...had, ...more].join(' '));
    added.set(at, more);
  }
  holds.set(element, { words, options, marks: added });
  element.setAttribute(STATE_ATTRIBUTE, words.join(' '));
}

/**
 * Holds an element in the states given (`hovered`, `focused`, `pressed` and the feedback's word; none for one at
 * rest, which is held still): the shadow roots involved draw from their copies, the element carries the words, and
 * each element that would be in a condition of those states live carries its mark. Returns what lets it go: the hold
 * it was in before, or none, its marks taken away. A copy draws exactly what its sheet draws where nothing is marked,
 * so an element let go keeps its copies.
 */
export function hold(element: HTMLElement, words: string[], options: HoldOptions = {}): () => void {
  const previous = holds.get(element);
  const before = previous ? { words: previous.words, options: previous.options } : null;
  const state = element.getAttribute(STATE_ATTRIBUTE);
  apply(element, words, options);
  return () => {
    if (before) return apply(element, before.words, before.options);
    const held = holds.get(element);
    if (held) unmark(held);
    holds.delete(element);
    if (state === null) element.removeAttribute(STATE_ATTRIBUTE);
    else element.setAttribute(STATE_ATTRIBUTE, state);
  };
}
