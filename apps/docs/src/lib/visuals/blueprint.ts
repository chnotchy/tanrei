// What the docs' anatomy and measure figures lay over the live component (components/visuals/AnatomyDiagram.astro,
// MeasureDiagram.astro), run in the browser. Both stand on the web package's own stage of one fixture, in the overlay of
// the docs' one frame (components/visuals/Example.astro, `whenDrawn` in lib/visuals/frame.ts): nothing here moves what
// the stage draws, and nothing is drawn until the stage's elements are defined and the figure's time has come.
//
// - **The parts are found where the spec says the web draws them** (`platforms.web.parts`, lib/visuals/anatomy.ts):
//   the element, a CSS part of its shadow tree, what a slot holds, a child element, a class. Each is measured as the
//   browser drew it (`getBoundingClientRect`), so the figure follows the reader's system, the stage's direction, and
//   any change of the implementation. A part the fixture does not draw (an optional icon left out, a box of no size)
//   gets no number on the figure; its legend's row stays.
// - **The anatomy figure** numbers each part drawn, in two bands above and below the stage, each number over its part
//   where it fits and moved along its band where another is there, with a leader to the part's edge. A focus ring,
//   which is drawn only while the component has the keyboard's focus, is drawn as a dashed ring as far out as the
//   component draws it: the figure holds the component focused for a moment, on the docs' side
//   (lib/visuals/pseudo-states.ts), and reads its outline's offset and width.
// - **The measure figure** draws a dimension line for each length (lib/visuals/measure.ts): the inline lengths in rows
//   above the stage, the block lengths in columns at its end, each labelled with what it is and the value its token
//   resolves to in the system the stage is drawn under, read from the component's own custom property. A line is drawn
//   only where what the component draws is that length, to half a pixel: a figure never shows a length the component
//   does not have. Each line, and each row of the table under the figure, carries what was measured (`data-measured`)
//   and what the token says (`data-value`); a row whose length is not drawn says in words what was found instead. The
//   table is written again when the system changes.
// - **It is drawn once the stage is at rest**: its elements have drawn, the fonts have arrived, and the motions that
//   end (an entrance, a fade) have ended; a motion that never ends (a spinner's turn) is held at its start while the
//   parts are measured.
// - **It is drawn again** when the stage changes size or direction, when the fonts arrive, and when the page's look
//   changes (lib/visuals/frame.ts, `SYSTEM_EVENT`).
import type { PartTarget } from './anatomy';
import type { LineAxis } from './measure';
import { SYSTEM_EVENT, atStart, settled, shadowRootsIn, systemOf, whenDrawn } from './frame';
import { focusTargetOf, hold } from './pseudo-states';

/** Sent on a figure's frame each time its overlay has been drawn. */
export const DRAWN_EVENT = 'docs-blueprint-drawn';

/** The figure's data, written by the page as JSON on the figure's subject (`data-blueprint`). */
export interface BlueprintData {
  kind: 'anatomy' | 'measure';
  /** The web element the parts are found in. */
  tag: string;
  parts: { n: number; id: string; target: PartTarget | null }[];
  /** The measure figure's lines. */
  lines?: { token: string; cssVar: string; part: string; kind: string; axis: LineAxis }[];
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const width = (box: Box) => box.right - box.left;
const height = (box: Box) => box.bottom - box.top;
/** Within half a pixel: what a test of a drawn length allows. */
const NEAR = 0.5;

const SVG = 'http://www.w3.org/2000/svg';

// ── Finding a part ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The elements matching `selector` in `root`'s light tree, else in the nearest shadow tree under it that has any. */
function deepQueryAll(root: Element, selector: string): Element[] {
  const light = [...root.querySelectorAll(selector)];
  if (light.length) return light;
  for (const shadow of [...(root.shadowRoot ? [root.shadowRoot, ...shadowRootsIn(root.shadowRoot)] : []), ...shadowRootsIn(root)]) {
    const found = [...shadow.querySelectorAll(selector)];
    if (found.length) return found;
  }
  return [];
}

/**
 * The elements of a CSS part a shadow tree exports under another name: an element of it whose `exportparts` maps a
 * part of its own shadow tree to `part` (`exportparts="container: handle"`), followed down as far as it is exported.
 */
function exportedPart(shadow: ShadowRoot, part: string): Element[] {
  for (const holder of shadow.querySelectorAll('[exportparts]')) {
    if (!holder.shadowRoot) continue;
    for (const entry of (holder.getAttribute('exportparts') ?? '').split(',')) {
      const [inner, outer = inner] = entry.split(':').map((name) => name.trim());
      if (outer !== part || !inner) continue;
      const found = [...holder.shadowRoot.querySelectorAll(`[part~="${inner}"]`)];
      if (found.length) return found;
      const deeper = exportedPart(holder.shadowRoot, inner);
      if (deeper.length) return deeper;
    }
  }
  return [];
}

/**
 * The elements of an element's CSS part: in its shadow tree, where an element of it exports it under that name (a
 * sheet's `handle`, its `<tanrei-handle>`'s `container`), or in the nearest shadow tree under it that has a part of
 * that name. A part may be drawn in pieces (a slider's track, on each side of its active track): the part is all of
 * them.
 */
function partOf(element: Element, part: string): Element[] {
  if (element.shadowRoot) {
    const own = [...element.shadowRoot.querySelectorAll(`[part~="${part}"]`)];
    if (own.length) return own;
    const exported = exportedPart(element.shadowRoot, part);
    if (exported.length) return exported;
  }
  for (const shadow of element.shadowRoot ? [element.shadowRoot, ...shadowRootsIn(element.shadowRoot)] : []) {
    const found = [...shadow.querySelectorAll(`[part~="${part}"]`)];
    if (found.length) return found;
  }
  return [];
}

/** Whether an element or its box generated before or after its content (`::before`, `::after`) is visible. */
const generatesVisibly = (element: Element) =>
  ['::before', '::after'].some((pseudo) => {
    const style = getComputedStyle(element, pseudo);
    return style.content !== 'none' && style.content !== 'normal' && style.visibility === 'visible';
  });

/**
 * Whether a part hidden by `visibility` is drawn as no element: its box, or each of the pieces it is drawn in (a
 * notched outline's), draws by a visible `::before` or `::after` — a state layer or an edge that lies over a text, kept
 * out of what a contrast checker takes for an element covering it (the web package's `drawnAsNoElement`). A part
 * that is not displayed, or faded out, is not.
 */
function drawnAsNoElement(element: Element): boolean {
  if (!(element.checkVisibility?.({ opacityProperty: true }) ?? true)) return false;
  return generatesVisibly(element) || [...element.children].some(generatesVisibly);
}

/**
 * A length of a computed `clip-path` in pixels, its percentages of `whole`: `px` and `%` read as written, anything else
 * (a `calc()` of the two) resolved by the browser as a margin of a box `whole` wide, which may be negative.
 */
function lengthIn(text: string, whole: number): number {
  if (/^-?[\d.]+px$/.test(text)) return parseFloat(text);
  if (/^-?[\d.]+%$/.test(text)) return (parseFloat(text) / 100) * whole;
  const room = document.createElement('div');
  room.style.cssText = `position: absolute; visibility: hidden; inline-size: ${whole}px; block-size: 0; direction: ltr; writing-mode: horizontal-tb`;
  const probe = document.createElement('div');
  probe.style.marginLeft = text;
  room.append(probe);
  document.body.append(room);
  const length = parseFloat(getComputedStyle(probe).marginLeft);
  room.remove();
  return Number.isFinite(length) ? length : 0;
}

/** The words of a computed value, parted by spaces outside parentheses (`calc(100% + 2px)` is one). */
function wordsOf(text: string): string[] {
  const words: string[] = [];
  let depth = 0;
  let word = '';
  for (const char of text.trim()) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (/\s/.test(char) && depth === 0) {
      if (word) words.push(word);
      word = '';
    } else word += char;
  }
  if (word) words.push(word);
  return words;
}

let clipPen: CanvasRenderingContext2D | null = null;
/**
 * Whether a point is inside a computed `clip-path`, the point given from the top left of the clipped element's
 * border box, the shape's reference box (`inset()`, `polygon()`, `path()`); null for a shape this does not read, which
 * is taken to keep the point. An `inset()`'s rounded corners are taken square.
 */
function clipKeeps(clip: string, width: number, height: number): ((x: number, y: number) => boolean) | null {
  const shape = clip.match(/^(inset|polygon|path)\((.*)\)(?:\s+border-box)?$/s);
  if (!shape) return null;
  const [, kind, body] = shape;
  if (kind === 'inset') {
    const words = wordsOf(body);
    const values = words.includes('round') ? words.slice(0, words.indexOf('round')) : words;
    const [top, right = top, bottom = top, left = right] = values;
    const [t, r, b, l] = [lengthIn(top, height), lengthIn(right, width), lengthIn(bottom, height), lengthIn(left, width)];
    return (x, y) => x >= l && x <= width - r && y >= t && y <= height - b;
  }
  clipPen ??= document.createElement('canvas').getContext('2d');
  const pen = clipPen;
  if (!pen) return null;
  const [, rule = 'nonzero', rest] = body.match(/^\s*(?:(nonzero|evenodd)\s*,\s*)?(.*)$/s) ?? [];
  let path: Path2D;
  if (kind === 'path') {
    const data = rest?.match(/^"(.*)"$/s)?.[1];
    if (data === undefined) return null;
    path = new Path2D(data);
  } else {
    path = new Path2D();
    (rest ?? '').split(/,(?![^(]*\))/).forEach((pair, index) => {
      const [x, y] = wordsOf(pair);
      if (index === 0) path.moveTo(lengthIn(x, width), lengthIn(y, height));
      else path.lineTo(lengthIn(x, width), lengthIn(y, height));
    });
    path.closePath();
  }
  return (x, y) => pen.isPointInPath(path, x, y, rule as CanvasFillRule);
}

/**
 * Whether the clip paths of an element and of the boxes it is drawn in leave none of its box drawn — a tab's label
 * where the active indicator's shape is cut out of it whole, drawn by the covered copy instead. Read at points of a
 * grid across its box, an element's visibility (`checkVisibility()`) does not see a clip.
 */
function clippedWhole(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width <= NEAR || rect.height <= NEAR) return false;
  const steps = 6;
  let points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) points.push([rect.left + 0.5 + ((rect.width - 1) * i) / steps, rect.top + 0.5 + ((rect.height - 1) * j) / steps]);
  for (let at: Element | null = element; at && points.length; at = at.assignedSlot ?? at.parentElement ?? ((at.getRootNode() as ShadowRoot).host || null)) {
    const clip = getComputedStyle(at).clipPath;
    if (!clip || clip === 'none') continue;
    const box = at.getBoundingClientRect();
    const keeps = clipKeeps(clip, box.width, box.height);
    if (keeps) points = points.filter(([x, y]) => keeps(x - box.left, y - box.top));
  }
  return points.length === 0;
}

/**
 * Whether an element is shown: what is drawn invisibly (a checkbox's mark while it is unchecked, faded out) or clipped
 * away whole is not, and a box drawn as no element is.
 */
const isShown = (element: Element) => ((element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true) || drawnAsNoElement(element)) && !clippedWhole(element);

/** Whether an element is shown and has a size. */
const isDrawn = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return rect.width > NEAR && rect.height > NEAR && isShown(element);
};

/**
 * The box of what a part's target is, as drawn, in the viewport's coordinates; null where nothing of it is drawn.
 *
 * A part of a child is found on the first child the words name, in the document's order, that draws it: the anatomy
 * and the measure figures number and measure the part wherever the fixture draws it — on the first tab whose own label
 * is shown, where the selected tab hides its label under the indicator and draws its covered copy instead. Where a
 * word names several kinds of element (`tanrei-menu-item|tanrei-submenu`: a submenu's row draws a trailing text a
 * plain item may not), it is the first of any of them; where none draws it, the first element named.
 *
 * `firstOfOne` keeps a word that names one kind of element to the first of it: a color role figure shows one element
 * in one state (the first tab, selected), and a part another child draws is drawn in another state's color.
 */
export function targetBox(host: Element, target: PartTarget, { firstOfOne = false } = {}): { box: Box; element: Element | null; elements: Element[]; pieces: Box[] } | null {
  let elements: Element[] = [];
  let range: Range | null = null;
  if ('host' in target) elements = [host];
  else if ('part' in target && !('child' in target)) elements = partOf(host, target.part);
  else if ('child' in target) {
    let candidates: Element[] = [host];
    for (const word of target.child) {
      const tags = word.split('|');
      candidates = candidates.flatMap((at) => deepQueryAll(at, tags.join(', ')).slice(0, firstOfOne && tags.length === 1 ? 1 : undefined));
    }
    const of = (at: Element) => (target.part ? partOf(at, target.part) : [at]);
    const chosen = candidates.find((at) => of(at).some(isDrawn)) ?? candidates[0];
    elements = chosen ? of(chosen) : [];
  } else if ('slot' in target) {
    if (target.slot) elements = [...host.querySelectorAll(`:scope > [slot="${target.slot}"]`)];
    else {
      const nodes = [...host.childNodes].filter((node) => (node instanceof Element ? !node.hasAttribute('slot') : node.nodeType === Node.TEXT_NODE && node.textContent?.trim()));
      if (nodes.length) {
        range = document.createRange();
        range.setStartBefore(nodes[0]);
        range.setEndAfter(nodes.at(-1)!);
      }
    }
  } else if ('className' in target) elements = [host.closest('.stage')?.querySelector(`.${target.className}`) ?? host.querySelector(`.${target.className}`)].filter((element): element is Element => element !== null);
  elements = elements.filter(isShown);
  const rects = range ? [range.getBoundingClientRect()] : elements.map((element) => element.getBoundingClientRect());
  const drawn = rects.filter((rect) => rect.width > NEAR && rect.height > NEAR);
  if (!drawn.length) return null;
  const box = { left: Math.min(...drawn.map((r) => r.left)), top: Math.min(...drawn.map((r) => r.top)), right: Math.max(...drawn.map((r) => r.right)), bottom: Math.max(...drawn.map((r) => r.bottom)) };
  // What the part is drawn as, one box for each element of it: the items a slot holds, each where it stands (a toolbar's
  // Buttons), where the part's box is the whole run of them. A gap is measured between two of these (`drawMeasures`).
  const slotted = range ? [...host.children].filter((child) => !child.hasAttribute('slot') && isShown(child)) : elements;
  const pieces = slotted.map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > NEAR && rect.height > NEAR);
  return { box, element: elements[0] ?? null, elements, pieces: pieces.length ? pieces.map(({ left, top, right, bottom }) => ({ left, top, right, bottom })) : [box] };
}

/** Whether `inner` is `outer` or stands in it, through the shadow roots between them. */
function within(outer: Element, inner: Element): boolean {
  for (let at: Node | null = inner; at; at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)) if (at === outer) return true;
  return false;
}

/** The element whose shadow tree holds `element`'s rules: its shadow host, or itself where it is in the light tree. */
const ownerOf = (element: Element): HTMLElement => ((element.getRootNode() as ShadowRoot).host as HTMLElement | undefined) ?? (element as HTMLElement);

/**
 * How far outside a part's border box its focus indicator reaches (negative: inside it), and its corner radius there:
 * the part is held focused on the docs' side for the moment it takes to read its outline, then let go. Of a part
 * drawn as several elements (a pagination's items), the one the keyboard can focus, or that holds what it focuses (a
 * field's box, its input) is read: a disabled item takes no focus and draws no ring.
 */
function focusReach(elements: Element[]): { reach: number; radius: number } {
  const owner = ownerOf(elements[0]);
  const element = elements.find((each) => within(each, focusTargetOf(owner, each))) ?? elements[0];
  const release = hold(owner, ['focused'], { near: element });
  const style = getComputedStyle(element);
  const drawn = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  const read = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  // Where the component draws no outline (a ring of its own drawing), the system's: the offset, then both strokes.
  const reach = drawn ? parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth) : read('--tanrei-sys-focus-offset') + read('--tanrei-sys-focus-inner-width') + read('--tanrei-sys-focus-outer-width');
  const radius = parseFloat(style.borderStartStartRadius) || 0;
  release();
  return { reach, radius: Math.max(0, radius + reach) };
}

// ── Drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Empties the overlay and gives it the drawing's lines, as large as the overlay (which has no box while it is empty). */
function svgOf(overlay: HTMLElement): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'docs-blueprint-lines');
  overlay.replaceChildren(svg);
  svg.setAttribute('width', String(overlay.clientWidth));
  svg.setAttribute('height', String(overlay.clientHeight));
  return svg;
}

function line(svg: SVGSVGElement, x1: number, y1: number, x2: number, y2: number, kind: string) {
  const element = document.createElementNS(SVG, 'line');
  for (const [name, value] of Object.entries({ x1, y1, x2, y2 })) element.setAttribute(name, String(value));
  element.setAttribute('class', kind);
  svg.append(element);
}

function label(overlay: HTMLElement, text: string, className: string, attributes: Record<string, string> = {}): HTMLElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  overlay.append(element);
  return element;
}

/** Places an element of the overlay with its centre at (x, y), kept inside the overlay. */
function place(element: HTMLElement, x: number, y: number, room: { width: number; height: number }) {
  const w = element.offsetWidth;
  const h = element.offsetHeight;
  element.style.left = `${Math.min(Math.max(0, x - w / 2), Math.max(0, room.width - w))}px`;
  element.style.top = `${Math.min(Math.max(0, y - h / 2), Math.max(0, room.height - h))}px`;
}

interface Drawing {
  frame: HTMLElement;
  canvas: HTMLElement;
  overlay: HTMLElement;
  subject: HTMLElement;
  data: BlueprintData;
}

/** The figure's coordinates: boxes relative to the overlay, the stage's direction, and the stage's own box. */
function frameOf({ overlay, subject, data }: Drawing) {
  const origin = overlay.getBoundingClientRect();
  const relative = (box: Box): Box => ({ left: box.left - origin.left, top: box.top - origin.top, right: box.right - origin.left, bottom: box.bottom - origin.top });
  const host = subject.querySelector(data.tag);
  const stage = subject.querySelector('.stage') ?? subject;
  const rtl = host ? getComputedStyle(host).direction === 'rtl' : false;
  return { origin, relative, host, stage: relative(stage.getBoundingClientRect()), rtl, room: { width: origin.width, height: origin.height } };
}

/**
 * Each part's drawn box, relative to the overlay, by id; a focus ring as far out as it is drawn. `pieces` are the boxes
 * of the elements it is drawn as (`targetBox`), the whole box where it is one.
 */
function partBoxes(drawing: Drawing, host: Element, relative: (box: Box) => Box) {
  const boxes = new Map<string, { n: number; box: Box; pieces: Box[]; aspect?: PartTarget['aspect']; radius?: number; element: Element | null }>();
  for (const part of drawing.data.parts) {
    if (!part.target || part.target.aspect === 'backdrop') continue;
    const found = targetBox(host, part.target);
    if (!found) continue;
    let box = relative(found.box);
    let radius: number | undefined;
    if (part.target.aspect === 'focus-ring' && found.element) {
      const ring = focusReach(found.elements);
      box = { left: box.left - ring.reach, top: box.top - ring.reach, right: box.right + ring.reach, bottom: box.bottom + ring.reach };
      radius = ring.radius;
    }
    const pieces = part.target.aspect === 'focus-ring' ? [box] : found.pieces.map(relative);
    boxes.set(part.id, { n: part.n, box, pieces, aspect: part.target.aspect, radius, element: found.element });
  }
  return boxes;
}

function drawAnatomy(drawing: Drawing) {
  const { overlay, subject } = drawing;
  const svg = svgOf(overlay);
  const { relative, host, stage, rtl, room } = frameOf(drawing);
  if (!host) return;
  const boxes = partBoxes(drawing, host, relative);
  // The bands the numbers stand in: the room the subject keeps above and below the stage.
  const band = parseFloat(getComputedStyle(subject).paddingBlockStart) || 0;
  const bands = { top: stage.top - band / 2, bottom: stage.bottom + band / 2 };
  const taken: Record<'top' | 'bottom', number[]> = { top: [], bottom: [] };
  for (const [id, { n, box, aspect, radius }] of boxes) {
    if (aspect === 'focus-ring') {
      const ring = document.createElementNS(SVG, 'rect');
      for (const [name, value] of Object.entries({ x: box.left, y: box.top, width: width(box), height: height(box), rx: Math.min(radius ?? 0, height(box) / 2) })) ring.setAttribute(name, String(value));
      ring.setAttribute('class', 'ring');
      svg.append(ring);
    }
    // Where the leader meets the part: an edge's middle, a ring's or an outline's near one end, so that the leaders of
    // boxes that share a middle (a container, its outline, its ring) do not meet at one point.
    const start = rtl ? box.right : box.left;
    const end = rtl ? box.left : box.right;
    const along = aspect === 'outline' ? start + (end - start) * 0.2 : aspect === 'focus-ring' ? start + (end - start) * 0.85 : (box.left + box.right) / 2;
    const marker = label(overlay, String(n), 'docs-blueprint-marker', { 'data-part': id, 'data-n': String(n) });
    const size = marker.offsetWidth;
    const spacing = size + size / 4;
    const free = (side: 'top' | 'bottom', x: number) => taken[side].every((other) => Math.abs(other - x) >= spacing);
    // Over its part in the band nearer it where that is free, else the other band, else moved along the nearer band.
    // A ring is numbered from below: its leader does not cross the leaders of what it is drawn around.
    const nearer: 'top' | 'bottom' = aspect === 'focus-ring' || (box.top + box.bottom) / 2 > (stage.top + stage.bottom) / 2 ? 'bottom' : 'top';
    const other = nearer === 'top' ? 'bottom' : 'top';
    let side: 'top' | 'bottom' = free(nearer, along) ? nearer : free(other, along) ? other : nearer;
    let x = along;
    for (let step = 1; !free(side, x) && step < 64; step++) x = along + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * spacing * (rtl ? -1 : 1);
    if (!free(side, x)) side = other;
    taken[side].push(x);
    const y = bands[side];
    place(marker, x, y, room);
    marker.dataset.band = side;
    const edge = side === 'top' ? box.top : box.bottom;
    line(svg, x, side === 'top' ? y + marker.offsetHeight / 2 : y - marker.offsetHeight / 2, along, edge, 'leader');
    const dot = document.createElementNS(SVG, 'circle');
    for (const [name, value] of Object.entries({ cx: along, cy: edge, r: size / 8 })) dot.setAttribute(name, String(value));
    dot.setAttribute('class', 'end');
    svg.append(dot);
  }
}

/**
 * The resolved value of a length token, in pixels, as the system the stage is drawn under has it: a custom property
 * holds what it was written as (another's `var()`, a `rem`), so a probe in the overlay, under the same scope, is given
 * it as its width and the browser resolves it.
 */
function valueOf(overlay: HTMLElement, cssVar: string): number {
  const probe = document.createElement('span');
  probe.className = 'docs-blueprint-probe';
  probe.style.inlineSize = `var(${cssVar})`;
  overlay.append(probe);
  const value = probe.getBoundingClientRect().width;
  const written = getComputedStyle(probe).getPropertyValue(cssVar).trim();
  probe.remove();
  return written ? value : NaN;
}

/** A number as the figure writes it: whole where it is, else to a tenth. */
const shown = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

function drawMeasures(drawing: Drawing) {
  const { overlay, subject, frame, data } = drawing;
  const svg = svgOf(overlay);
  const { relative, host, stage, rtl, room } = frameOf(drawing);
  if (!host || !data.lines) return;
  const boxes = partBoxes(drawing, host, relative);
  // The parts this fixture does not draw, for the browser test to hold the record of them to (lib/visuals/measure.ts,
  // `partsNotDrawnOf`): none of their lengths is in the table.
  subject.dataset.partsNotDrawn = data.parts
    .filter((part) => part.target && part.target.aspect !== 'backdrop' && !boxes.has(part.id))
    .map((part) => part.id)
    .join(' ');
  const style = getComputedStyle(subject);
  const rowsRoom = parseFloat(style.paddingBlockStart) || 0;
  const columnsRoom = parseFloat(style.paddingInlineEnd) || 0;
  const inlineLines = data.lines.filter((l) => l.axis !== 'block');
  const blockLines = data.lines.filter((l) => l.axis === 'block');
  const row = inlineLines.length ? rowsRoom / inlineLines.length : 0;
  const column = blockLines.length ? columnsRoom / blockLines.length : 0;
  const tick = row / 6 || column / 12;
  /** The parts drawn inside a box, less those as large as it (its outline, the part it is). */
  const partsInside = (id: string, box: Box) =>
    [...boxes]
      .filter(([other, { box: b, aspect }]) => other !== id && aspect !== 'focus-ring' && b.left >= box.left - NEAR && b.right <= box.right + NEAR && b.top >= box.top - NEAR && b.bottom <= box.bottom + NEAR)
      .filter(([, { box: b }]) => !(Math.abs(b.left - box.left) < NEAR && Math.abs(b.right - box.right) < NEAR && Math.abs(b.top - box.top) < NEAR && Math.abs(b.bottom - box.bottom) < NEAR));
  const inside = (id: string, box: Box) => partsInside(id, box).map(([, { box: b }]) => b);
  /**
   * The parts a padding is measured to: those drawn inside the box, less those that draw its edge (an outline) and
   * those as wide as it (a header, a divider, a cell across it), which stand at its edges and not at its padding — the
   * spec places at the padding what such a region holds, or what stands beside it (an app bar's navigation and actions,
   * a drawer's item containers, a sheet's content and actions).
   */
  const outlines = new Set([...boxes.values()].filter(({ aspect }) => aspect === 'outline').map(({ box: b }) => b));
  const padded = (id: string, box: Box) => inside(id, box).filter((b) => !outlines.has(b) && !(Math.abs(b.left - box.left) < NEAR && Math.abs(b.right - box.right) < NEAR));
  const startOf = (b: Box) => (rtl ? b.right : b.left);
  const endOf = (b: Box) => (rtl ? b.left : b.right);
  const toward = rtl ? -1 : 1;
  let rowAt = 0;
  let columnAt = 0;
  /** The parts a line is drawn on, each outlined once: the box the lines measure, where the browser draws it. */
  const outlined = new Set<string>();
  for (const measure of data.lines) {
    const part = boxes.get(measure.part);
    const value = valueOf(overlay, measure.cssVar);
    // A line is drawn between two points along one axis: its ends, and what it measured.
    let from: number | null = null;
    let to: number | null = null;
    if (part) {
      const box = part.box;
      if (measure.axis === 'block') [from, to] = [box.top, box.bottom];
      else if (measure.axis === 'inline') [from, to] = [box.left, box.right];
      else if (measure.axis === 'padding-start' || measure.axis === 'padding-end') {
        // A padding is drawn one of two ways: as the padding of the part's element, inside its border, at the edge the
        // length names (a minimum, where the content is centred in a wider box); or as the room between that edge and
        // the nearest part drawn inside it (where an element inside the part holds the padding). The first that is the
        // token's length is drawn; where neither is, what the part's content stands at is said.
        const atStart = measure.axis === 'padding-start';
        const ways: [number, number][] = [];
        if (part.element) {
          const style = getComputedStyle(part.element);
          const border = parseFloat(atStart ? style.borderInlineStartWidth : style.borderInlineEndWidth) || 0;
          const padding = parseFloat(atStart ? style.paddingInlineStart : style.paddingInlineEnd) || 0;
          const edge = atStart ? startOf(box) + toward * border : endOf(box) - toward * border;
          ways.push(atStart ? [edge, edge + toward * padding] : [edge - toward * padding, edge]);
        }
        const held = padded(measure.part, box);
        if (held.length) {
          const nearest = atStart ? (rtl ? Math.max(...held.map(startOf)) : Math.min(...held.map(startOf))) : rtl ? Math.min(...held.map(endOf)) : Math.max(...held.map(endOf));
          ways.push(atStart ? [startOf(box), nearest] : [nearest, endOf(box)]);
        }
        const chosen = ways.find(([a, b]) => Math.abs(Math.abs(b - a) - value) <= NEAR) ?? ways.at(-1);
        if (chosen) [from, to] = chosen;
      } else {
        // Each part as the elements it is drawn as: a gap stands between two items a slot holds (a docked toolbar's
        // Buttons) as well as between two parts (a label and an icon).
        const held = partsInside(measure.part, box).flatMap(([, { pieces }]) => pieces);
        if (measure.axis === 'gap') {
          // The parts that hold no other drawn part, in the order they stand along the line; the first two side by side.
          const leaves = held.filter((b) => !held.some((c) => c !== b && c.left >= b.left - NEAR && c.right <= b.right + NEAR && c.top >= b.top - NEAR && c.bottom <= b.bottom + NEAR)).sort((a, b) => (rtl ? b.right - a.right : a.left - b.left));
          for (let i = 0; i + 1 < leaves.length && from === null; i++) {
            const [a, b] = [leaves[i], leaves[i + 1]];
            const between = rtl ? a.left - b.right : b.left - a.right;
            if (between >= -NEAR) [from, to] = [endOf(a), startOf(b)];
          }
        }
      }
    }
    const measured = from === null || to === null ? NaN : Math.abs(to - from);
    // A line is drawn only where the component draws the length its token says: the figure never shows a length the
    // component does not have. Where it does not, the table says what was found instead.
    const agrees = Number.isFinite(measured) && Number.isFinite(value) && Math.abs(measured - value) <= NEAR;
    const row_ = frame.querySelector<HTMLElement>(`[data-measure-row="${measure.token}"]`);
    if (row_) {
      const cell = row_.querySelector<HTMLElement>('[data-measure-value]');
      if (cell && Number.isFinite(value)) cell.textContent = shown(value);
      Object.assign(row_.dataset, { measured: String(measured), value: String(value), drawn: String(agrees) });
      // The note of the look the figure is drawn in, where the page wrote one for each look (`data-measure-for`,
      // MeasureDiagram.astro), else the row's one note, else one written now; the others are hidden.
      const notes = [...row_.querySelectorAll<HTMLElement>('[data-measure-note]')];
      const look = systemOf(frame);
      let note = notes.find((each) => each.dataset.measureFor?.split(' ').includes(look)) ?? notes.find((each) => !each.dataset.measureFor);
      const table = row_.closest<HTMLElement>('table');
      if (!note && notes.length) {
        note = notes[0].cloneNode() as HTMLElement;
        note.dataset.measureFor = look;
        notes.at(-1)!.after(note);
      }
      for (const other of notes) if (other !== note) other.hidden = true;
      if (note && table) {
        note.hidden = agrees;
        note.textContent = agrees ? '' : Number.isFinite(measured) ? (table.dataset.differs ?? '').replace('{measured}', shown(measured)) : (table.dataset.absent ?? '');
      }
    }
    const isBlock = measure.axis === 'block';
    const at = isBlock ? columnAt++ : rowAt++;
    if (!agrees || from === null || to === null || !part) continue;
    if (!outlined.has(measure.part)) {
      // The part's own box, dashed as the extension lines are, so that a reader sees which box is measured — one tab of
      // a row, not the row — and where its edges are.
      outlined.add(measure.part);
      const box = part.box;
      const outline = document.createElementNS(SVG, 'rect');
      for (const [name, value] of Object.entries({ x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top })) outline.setAttribute(name, String(value));
      outline.setAttribute('class', 'measured');
      outline.setAttribute('data-part', measure.part);
      svg.prepend(outline);
    }
    const text = `${measure.kind} · ${shown(value)}`;
    const attributes = { 'data-token': measure.token, 'data-part': measure.part, 'data-axis': measure.axis, 'data-value': String(value), 'data-measured': String(measured) };
    if (isBlock) {
      const x = rtl ? stage.left - (at + 0.5) * column : stage.right + (at + 0.5) * column;
      const tag = label(overlay, text, 'docs-blueprint-length', attributes);
      const edge = rtl ? part.box.left : part.box.right;
      line(svg, edge, from, x, from, 'extension');
      line(svg, edge, to, x, to, 'extension');
      line(svg, x, from, x, to, 'dimension');
      line(svg, x - tick, from, x + tick, from, 'tick');
      line(svg, x - tick, to, x + tick, to, 'tick');
      // Beside the line, toward the end of the column.
      const w = tag.offsetWidth;
      place(tag, x + (rtl ? -1 : 1) * (tick * 2 + w / 2), (from + to) / 2, room);
    } else {
      const y = stage.top - rowsRoom + (inlineLines.length - at - 0.5) * row;
      const tag = label(overlay, text, 'docs-blueprint-length', attributes);
      line(svg, from, y, from, part.box.top, 'extension');
      line(svg, to, y, to, part.box.top, 'extension');
      line(svg, from, y, to, y, 'dimension');
      line(svg, from, y - tick, from, y + tick, 'tick');
      line(svg, to, y - tick, to, y + tick, 'tick');
      place(tag, (from + to) / 2, y - tick - tag.offsetHeight / 2, room);
    }
  }
}

// ── Each figure of the page ──────────────────────────────────────────────────────────────────────────────────────────

for (const subject of document.querySelectorAll<HTMLElement>('[data-blueprint]')) {
  const frame = subject.closest<HTMLElement>('[data-example]');
  if (!frame) continue;
  const data = JSON.parse(subject.dataset.blueprint ?? '{}') as BlueprintData;
  whenDrawn(frame, (canvas, overlay) => {
    const drawing: Drawing = { frame, canvas, overlay, subject, data };
    let queued = false;
    // While a drawing is on its way the overlay says so (`data-drawing`); once one is done, `data-drawn`.
    let waiting = 0;
    const draw = () => {
      if (queued) return;
      queued = true;
      waiting++;
      overlay.dataset.drawing = '';
      requestAnimationFrame(() => {
        queued = false;
        void settled(subject)
          .then(() => {
            // Measured with a spinner's turn at its start: the box laid out, not the box turned (frame.ts, `atStart`).
            atStart(subject, () => (data.kind === 'anatomy' ? drawAnatomy(drawing) : drawMeasures(drawing)));
            overlay.dataset.drawn = '';
            frame.dispatchEvent(new CustomEvent(DRAWN_EVENT));
          })
          .finally(() => {
            if (--waiting === 0) delete overlay.dataset.drawing;
          });
      });
    };
    draw();
    const resized = new ResizeObserver(draw);
    resized.observe(canvas);
    const host = subject.querySelector(data.tag);
    if (host) resized.observe(host);
    frame.addEventListener(SYSTEM_EVENT, draw);
    const stage = frame.querySelector('[data-example-stage]');
    const turned = new MutationObserver(draw);
    if (stage) turned.observe(stage, { attributes: true, attributeFilter: ['dir'] });
    turned.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-tanrei-contrast', 'dir'] });
    void document.fonts.ready.then(draw);
  });
}
