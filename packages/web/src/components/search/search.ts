import { type ComplexAttributeConverter, LitElement, type PropertyDeclarations, type PropertyValues, type TemplateResult, html, nothing } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import {
  AvailabilityController,
  BOUND_CHORDS,
  type Binding,
  FollowController,
  cssZoom,
  GlyphDrawnController,
  KeptLengths,
  type LaidOut,
  GlyphMirrorController,
  MirrorWordController,
  hearsMirrorWord,
  type KeyboardConvention,
  LinkController,
  type LinkForm,
  NativeTextController,
  OpenAxesController,
  PressController,
  SHORTCUT_UPDATE,
  SystemWatchController,
  type TanreiLinkTarget,
  ambientConvention,
  assignSlot,
  afterTwoFrames,
  atOnce,
  holdStillPointer,
  chordsConverter,
  chordsOf,
  containedWheel,
  deepActive,
  documentPainted,
  focusWithin,
  fromViewportRight,
  holdPageScroll,
  hostAria,
  markGlyph,
  mirrorWordOf,
  naturalHeight,
  notifyItemUpdate,
  placeMenu,
  platformConvention,
  report,
  syncFocusStyle,
  trapFocus,
  viewportKey,
  visibleViewport,
  WAITING_FOR_CHORDS,
  WordsController,
  chordPressed,
  readBinding,
  takesText,
  delegatedAria, namedByProduct,
  delegatesAria,
  closeModal,
  isLeaving,
  modalLayer,
  openInOrder,
  openModal,
} from '../../primitives/index.js';
import '../button/button.js';
// SRC-37: the shortcut hint is drawn by the keyboard shortcut; SRC-47: the status row's indicator is the loading indicator.
import '../keyboard-shortcut/keyboard-shortcut.js';
import type { TanreiKeyboardShortcut } from '../keyboard-shortcut/keyboard-shortcut.js';
import '../loading-indicator/loading-indicator.js';
import { pressDefaultButton } from '../../primitives/default-button.js';
import { FormDisabledController } from '../../primitives/form-disabled.js';
import { FormDefault } from '../../primitives/form-default.js';
import { AXES, FIRST_ACTION_CAP, FIRST_FRAMES, groupStyles, rowStyles, styles, suggestionStyles } from './search.styles.js';
import type { TanreiSearchSizeRegistry } from '../../registry.js';
import { ownDirection } from '../../styles/product-text.js';
import { disabledWaitsWhileFocused } from '../../primitives/disabled-while-focused.js';
import { focusedAtFirst } from '../../primitives/autofocus.js';
import { TanreiElement } from '../../primitives/element.js';
import { PausedAnnouncement } from '../../primitives/paused-announcement.js';
import { completionOf } from '../../primitives/filter.js';
import { ambientLocale } from '../../primitives/locale-date.js';
import { DEBUG } from '../../primitives/debug.js';

/**
 * The glyphs of the system's icon set the search draws — the spec's names, not values; it draws no mark of
 * its own: the leading magnifier (SRC-2, not mirrored), the clear button's close (SRC-10, not mirrored) and the back
 * button's arrow (SRC-11, mirrored in right-to-left by the styles).
 */
const SEARCH_GLYPH = 'search';
const CLOSE_GLYPH = 'close';
const BACK_GLYPH = 'arrow_back';

/** Where the view opens: under the bar, in a modal dialog near the top of the window, or over the whole window; the last two have their own header. */
export type TanreiSearchPresentation = 'docked' | 'dialog' | 'full-screen';
const PRESENTATIONS: readonly TanreiSearchPresentation[] = ['docked', 'dialog', 'full-screen'];

/** What stands where the search is placed: the bar with its input, a trigger shaped like the bar, or an icon-only Button. */
export type TanreiSearchBar = 'field' | 'button' | 'icon';
const BARS: readonly TanreiSearchBar[] = ['field', 'button', 'icon'];

/** What the product's search is doing: nothing awaited, a query running, or a query failed. */
export type TanreiSearchStatus = 'idle' | 'loading' | 'error';
const STATUSES: readonly TanreiSearchStatus[] = ['idle', 'loading', 'error'];
/** Whether a row of the view keeps the leading icon column where it has no icon (SRC-52). A closed set: the menu's values. */
export type TanreiSearchIconSpace = 'auto' | 'always' | 'never';
/** How much room a row of the view takes (SRC-53): `small`, `medium`, or a size a design system added. */
export type TanreiSearchSize = keyof TanreiSearchSizeRegistry;
const ICON_SPACES: readonly TanreiSearchIconSpace[] = ['auto', 'always', 'never'];
/**
 * Where the query as typed stands among the suggestions (SRC-14, SRC-57): a row of its own, first and active (`first`),
 * or the input itself, the place before the first suggestion, with nothing active (`none`).
 */
export type TanreiSearchQueryRow = 'first' | 'none';
const QUERY_ROWS: readonly TanreiSearchQueryRow[] = ['first', 'none'];
/** SRC-57: the query row's option, the search's own row in its shadow root. */
const QUERY_ROW_ID = 'query-row';
/** SRC-55: the edits after which the query may be completed in the input: the person inserted text, by typing or an input method's commit. */
const COMPLETING_INPUTS: ReadonlySet<string> = new Set(['insertText', 'insertCompositionText', 'insertFromComposition']);
/** SRC-55: the keys that move the caret, which accept a completion. */
const CARET_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

/**
 * Why the search closes its view (SRC-6), by the spec's names. `back` is the full-screen view's back button, or the
 * browser's own close request without a key (Android's back gesture); Escape is `escape`.
 */
export type TanreiSearchCloseReason = 'escape' | 'back' | 'select' | 'submit' | 'outside' | 'tab' | 'focus-out' | 'shortcut';

/**
 * SRC-23: what the suggestions' listbox draws — what the search holds while its view is open, or, while the view leaves,
 * what it held as it closed.
 */
interface Listing {
  suggestions: readonly TanreiSearchSuggestion[];
  /** SRC-57: the query row is drawn first. */
  queryRow: boolean;
  /** The active option's index, or -1 (SRC-14). */
  active: number;
  value: string;
  /** SRC-55: the completion the query row shows after the value, or empty. */
  completion: string;
  queryRowText: string;
  /** SRC-52: every row keeps the leading icon column. */
  icons: boolean;
}

/** What `toggle` carries: the new `expanded`, and when closing, why. */
export interface TanreiSearchToggleDetail {
  expanded: boolean;
  reason: TanreiSearchCloseReason | null;
}
/** What `submit` carries: the value when the action key was pressed. */
export interface TanreiSearchSubmitDetail {
  value: string;
}
/** What `select` carries: the `value` of the chosen suggestion, or of the result activated in place. */
export interface TanreiSearchSelectDetail {
  value: string;
}

/**
 * A suggestion the search offers while the person types — the spec's item kind `suggestion`: a query they searched
 * before, or a completion. Choosing it fires `select` and the product sets the value; a thing the product opens is a
 * `<tanrei-search-result>`. It is data, as an `<option>` in a `<datalist>`: the search draws the row, names it and
 * answers it; the element itself draws nothing.
 *
 * @tag tanrei-search-suggestion
 */
export class TanreiSearchSuggestion extends TanreiElement {
  static override styles = suggestionStyles;

  static override properties: PropertyDeclarations = {
    value: { type: String },
    headline: { type: String },
    supportingText: { type: String, attribute: 'supporting-text' },
    leadingIcon: { type: String, attribute: 'leading-icon' },
  };

  /** Identifies the suggestion; `select` carries it. Unique among the suggestions. */
  value = '';

  /** The suggestion's text, and its accessible name. */
  headline = '';

  /** A second line under the headline ("Folder · 24 messages"), and its description (`supporting-text`). */
  supportingText = '';

  /** The name of a glyph of the system's icon set at the row's start (history, folder); empty draws none (`leading-icon`). A glyph the icon set flags as showing a direction (`arrow_forward`, `send`) is drawn mirrored in a right-to-left layout; `data-mirror="auto | always | never"` on the suggestion decides for this use. */
  leadingIcon = '';

  /** SRC-32: the product's word on mirroring the leading icon, `data-mirror` on the suggestion; a change renders it again, which tells the search. */
  private readonly mirrorWord = new MirrorWordController(this);

  protected override updated() {
    // The search re-reads its suggestions whenever one changes; an internal event, kept out of the suggestion's public API.
    notifyItemUpdate(this, 'tanrei-search-suggestion-update');
  }

  protected override render() {
    return nothing;
  }
}

const SUGGESTION = 'tanrei-search-suggestion';

/**
 * SRC-24: each suggestion element's own id for its option — not its place in the list — so that the option the input
 * names as its active descendant is a new one, and is read as one, when the product replaces the suggestions, and an
 * option keeps its id when the product moves its element.
 */
const OPTION_IDS = new WeakMap<TanreiSearchSuggestion, string>();
let optionCount = 0;
function optionId(suggestion: TanreiSearchSuggestion): string {
  let id = OPTION_IDS.get(suggestion);
  if (!id) OPTION_IDS.set(suggestion, (id = `option-${++optionCount}`));
  return id;
}
const RESULT = 'tanrei-search-result';
const RESULT_GROUP = 'tanrei-search-result-group';
/** The search's slot for its results and result groups: the search puts them there itself (SRC-46). */
const RESULT_SLOT = 'result';
/** A result tells its search that a prop the search reads changed; an internal event, kept out of the public API. */
const RESULT_UPDATE = 'tanrei-search-result-update';
/** A result's slot for its own control (SRC-50). */
const CONTROL_SLOT = 'control';

/**
 * SRC-43: an excerpt as runs of text in order — the second, fourth and every further even run is a match. An array is
 * the runs; a string is the attribute: a JSON array of them, or one run (a passage without marks).
 */
function runsOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((run) => String(run ?? ''));
  if (typeof value !== 'string' || value === '') return [];
  if (value.trimStart().startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((run) => String(run ?? ''));
    } catch {
      // Not JSON: a passage that begins with a bracket.
    }
  }
  return [value];
}
const runsConverter: ComplexAttributeConverter<string[]> = {
  fromAttribute: (value) => runsOf(value),
  toAttribute: (value) => JSON.stringify(runsOf(value)),
};

/** The child nodes of `host` that hold something: an element, or text that is not white space alone. */
const contentNodes = (host: Element): (Element | Text)[] =>
  [...host.childNodes].filter((node): node is Element | Text => node instanceof Element || (node instanceof Text && !!node.data.trim()));

/**
 * SRC-45, SRC-50: how a row's own control — the `<a>` or `<button>` the element keeps as its child — is laid: an empty
 * box across the whole row that draws nothing, so that what the person presses, focuses and opens is the browser's own
 * link while the row in the shadow root draws everything (SRC-42). Set through the CSSOM, which a content security
 * policy that refuses style attributes allows, and important, so that a page's rules for anchors and buttons (a reset,
 * a link color, a focus outline) neither move it nor paint it. It lies under the row's icon and text (`z-index: -1` in
 * the row, its own stacking context), which take no pointer, so every press still reaches it: an element over a text
 * is, to a contrast checker (axe's color-contrast, which builds its own paint order and ignores pointer-events), an
 * element covering it, and the headline and the excerpt were left unchecked.
 */
const CONTROL_STYLE: readonly (readonly [string, string])[] = [
  ['all', 'unset'],
  ['position', 'absolute'],
  ['z-index', '-1'],
  ['inset', '0'],
  ['display', 'block'],
  ['box-sizing', 'border-box'],
  ['-webkit-tap-highlight-color', 'transparent'],
];

/**
 * What a result and a linked group heading share (SRC-42 … SRC-45): the destination props of a link, the row — a
 * suggestion's row, drawn by the element in its shadow root — its control, and the excerpt with its marks. The control
 * is the element's own `<a>` (a `<button>` without a destination) in its light DOM, slotted across the row, so that the
 * search's input can name it as its active descendant (SRC-50): an element in a shadow root of its own is out of reach
 * of the input's `aria-activedescendant`, and of the element reflection that crosses into the document. It holds no
 * listener of its own: the search it is in answers its press, its keys and its activation.
 */
export abstract class TanreiSearchRow extends TanreiElement {
  static override properties: PropertyDeclarations = {
    value: { type: String },
    headline: { type: String },
    excerpt: { converter: runsConverter },
    leadingIcon: { type: String, attribute: 'leading-icon' },
    href: { type: String },
    target: { type: String },
    targetLabel: { type: String, attribute: 'target-label' },
    rel: { type: String },
    download: { type: String },
    iconColumn: { attribute: false },
    current: { attribute: false },
    focusShown: { attribute: false },
  };

  /** Identifies it; `select` carries it. Unique among the search's suggestions, results and result groups. */
  value = '';

  /** Its title, and its accessible name. */
  headline = '';

  /**
   * A passage of the thing found, as runs of text in order: the first, third, fifth… run is plain text and the second,
   * fourth… is a match, drawn marked (`["Tokens are ", "design", " decisions"]` marks "design"; a passage that begins
   * with a match begins with an empty run). The attribute holds a JSON array of the runs, or one run as plain text. It is
   * used only while the element has no excerpt as child content. The search never looks for the query in the text.
   */
  excerpt: string[] = [];

  /** The name of a glyph of the system's icon set at the row's start (article, tag); empty draws none (`leading-icon`). A glyph the icon set flags as showing a direction is drawn mirrored in a right-to-left layout; `data-mirror="auto | always | never"` on the element decides for this use. */
  leadingIcon = '';

  /** SRC-32: the product's word on mirroring the leading icon, `data-mirror` on the element, given to the icon's box. */
  private readonly mirrorWord = new MirrorWordController(this);

  /**
   * Where it goes: a URL, a path or a fragment. Not empty, it makes the row an `<a>`, which the browser
   * opens as it opens any link — a new tab by a modifier key or the middle button, the context menu, the address shown
   * before it is followed. Empty, or naming a script, the row is a `<button>` and `select` is all that happens.
   */
  href = '';

  /** Where the destination opens: `same` — where the person is — or `new`, a new tab or window, which `targetLabel` says. Ignored without `href`. */
  target: TanreiLinkTarget = 'same';

  /** What assistive technology reads after the excerpt while `target` is `new` ("opens in a new tab"; `target-label`). */
  targetLabel = '';

  /** Web only: forwarded to the anchor's `rel`; `noopener` is added for a new context. */
  rel: string | null = null;

  /** Web only: forwarded to the anchor's `download`. */
  download: string | null = null;

  /** @internal SRC-42, SRC-52: the row keeps the leading icon column — the search's iconSpace keeps it, or the row has an icon. */
  iconColumn = false;

  /**
   * @internal SRC-49: the row is the one the action key in the search's input takes — the first result while the view
   * holds no suggestion — and is drawn as a focused one (SRC-42) while focus stays in the input.
   */
  current = false;

  /**
   * @internal SRC-42: the row's control has focus that the browser shows (`:focus-visible`), so the row draws the focused
   * state and the ring inside it. The search tells it, from the focus it already listens to.
   */
  focusShown = false;

  /** SRC-45: the link the row is while it has a destination, and what a debug build is told (src/primitives/link.ts). */
  protected readonly link = new LinkController(this, { ids: { refused: 'SRC-45', newContext: 'SRC-45' }, disabled: () => false });

  #control: HTMLAnchorElement | HTMLButtonElement | null = null;

  /** The element's own child nodes that are its excerpt (text, with `<mark>` elements for the matches). */
  protected abstract excerptNodes(): (Element | Text)[];

  /** Whether the element draws its row now: a result always, a group only while its heading is a link. */
  protected abstract get drawsRow(): boolean;

  /** The control's place in the shadow root: a named slot, or (for a group, which assigns its slots by hand) the slot it is assigned to. */
  protected abstract placeControl(control: HTMLAnchorElement | HTMLButtonElement | null): void;

  /** @internal The row as it is drawn — its box, its states and its press — in the shadow root; null where none is drawn. */
  get row(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.row') ?? null;
  }

  /**
   * @internal SRC-45, SRC-50: the row's control — the `<a>` of a row with a destination, the `<button>` of one without —
   * the element's own child, which takes focus and activation and is what assistive technology reads; null where no row
   * is drawn.
   */
  get control(): HTMLAnchorElement | HTMLButtonElement | null {
    return this.drawsRow ? this.#control : null;
  }

  /** Whether `node` is the element's own control (it is never part of the excerpt). */
  protected isControl(node: Node): boolean {
    return node === this.#control;
  }

  /**
   * SRC-45, SRC-50: the control, kept as the element's first child — made again where the product's own content
   * replaced it — the anchor of the link form (`linkForm`'s attributes) or a button, named by the headline and described
   * by the excerpt and, for a new context, `targetLabel`; taken out while no row is drawn. Focus stays on it when it
   * changes form.
   */
  private keepControl() {
    let control = this.#control;
    if (!this.drawsRow) {
      control?.remove();
      this.placeControl(null);
      return;
    }
    const link = this.link.form;
    const tag = link ? 'a' : 'button';
    if (control?.localName !== tag) {
      const next = document.createElement(tag);
      for (const [name, value] of CONTROL_STYLE) next.style.setProperty(name, value, 'important');
      const focused = !!control && control.matches(':focus');
      control?.remove();
      this.#control = control = next;
      if (focused) queueMicrotask(() => next.focus());
    }
    if (control.parentNode !== this) this.prepend(control);
    this.placeControl(control);
    const attributes: Record<string, string | null> = link
      ? { ...link.attributes, type: null }
      : { href: null, target: null, rel: null, download: null, role: null, 'aria-disabled': null, type: 'button' };
    attributes['aria-label'] = this.headline || null;
    attributes['aria-description'] = this.link.describe(this.excerptText);
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null) {
        if (control.hasAttribute(name)) control.removeAttribute(name);
      } else if (control.getAttribute(name) !== value) control.setAttribute(name, value);
    }
  }

  /** @internal SRC-45: the link the row is now, or null: it is a button. */
  get destination(): LinkForm | null {
    return this.link.form;
  }

  /** SRC-43: the excerpt as one text — the result's description, with no word about the marks. */
  private get excerptText(): string {
    const nodes = this.excerptNodes();
    const text = nodes.length ? nodes.map((node) => node.textContent ?? '').join('') : runsOf(this.excerpt).join('');
    return text.replace(/\s+/g, ' ').trim();
  }

  /** `element.focus()` focuses the row's control. */
  protected override delegateFocus(options?: FocusOptions) {
    this.control?.focus(options);
  }

  /** @internal SRC-32: marks the leading glyph for mirroring, by its name and the active icon set. */
  markIcon() {
    const icon = this.renderRoot?.querySelector('.icon');
    if (icon) markGlyph(icon);
  }

  protected override updated(changed: PropertyValues<this>) {
    this.keepControl();
    this.markIcon();
    // The search re-reads its results when a prop it depends on changes.
    if ((['value', 'headline', 'leadingIcon', 'href'] as const).some((key) => changed.has(key))) notifyItemUpdate(this, RESULT_UPDATE);
  }

  /**
   * SRC-42, SRC-43, SRC-50: the row as it is drawn — the place of its control (`control`, a slot), the leading icon, the
   * headline and the excerpt. What it draws is hidden from assistive technology: the control is the one node that says
   * it, named by the headline and described by the excerpt. `slot` is where the product's own excerpt (child content)
   * goes; null draws the `excerpt` runs.
   */
  protected renderRow(control: TemplateResult, slot: TemplateResult | null) {
    const runs = runsOf(this.excerpt);
    const excerpt = slot ?? (runs.some(Boolean) ? runs.map((run, index) => (index % 2 ? html`<mark>${run}</mark>` : run)) : null);
    return html`<div part="row" class="row" data-tanrei-shape ?data-current=${this.current} ?data-focused=${this.focusShown}
      >${control}${this.iconColumn ? html`<span class=${this.leadingIcon ? 'icon' : 'icon empty'} aria-hidden="true" data-mirror=${this.mirrorWord.word}>${this.leadingIcon}</span>` : nothing}<span class="text" aria-hidden="true"
        ><span part="headline" class="headline">${this.headline}</span>${excerpt === null ? nothing : html`<span part="excerpt" class="excerpt">${excerpt}</span>`}</span
      ></div
    >`;
  }
}

/**
 * A thing the search found that the person can go to — the spec's item kind `result`: a page, a section of a page, a
 * message, a file. It is a link, never an option: with `href` its row is an `<a>` in its shadow root, which the browser
 * follows as it follows any link; without one it is a `<button>`, and `select` is all that happens.
 *
 * The excerpt is its child content — text with `<mark>` elements around the matches, which is what search engines hand
 * back (`<tanrei-search-result headline="Layers" href="/tokens/#layers">A layer changes a <mark>token</mark>.</tanrei-search-result>`)
 * — or, while it has no child content, the `excerpt` runs. Putting an engine's HTML there is the product's act: the
 * element never parses a string as markup.
 *
 * Place it in a `<tanrei-search>` or a `<tanrei-search-result-group>`: the search answers its press and its keys (Down
 * and Up Arrow move through the results; typing returns to the input) and fires `select` when it is activated in place.
 *
 * @tag tanrei-search-result
 * @slot - The excerpt: text, with `<mark>` elements for the matches.
 * @csspart row - The row: the `<a>` (or `<button>`), its container color, corners and every state.
 * @csspart headline - The title.
 * @csspart excerpt - The passage under it.
 */
export class TanreiSearchResult extends TanreiSearchRow {
  static override styles = rowStyles;

  override connectedCallback() {
    super.connectedCallback();
    // SRC-50: a result is an item of the results' list.
    hostAria(this, { role: 'listitem' });
  }

  protected excerptNodes() {
    return contentNodes(this).filter((node) => !this.isControl(node));
  }

  protected get drawsRow() {
    return true;
  }

  protected placeControl(control: HTMLAnchorElement | HTMLButtonElement | null) {
    if (control && control.slot !== CONTROL_SLOT) control.slot = CONTROL_SLOT;
  }

  protected override render() {
    return this.renderRow(html`<slot name=${CONTROL_SLOT}></slot>`, this.excerptNodes().length ? html`<slot></slot>` : null);
  }
}

/**
 * Results that belong together, under one heading — the spec's item kind `result-group`: the sections found in one
 * page, or the results of one kind. With `href` its heading is itself a result (the page), drawn as a result's row, and
 * its `<tanrei-search-result>` children are inset under it as its parts; without one its heading is a quiet title.
 *
 * A linked heading's excerpt is the group's own child content besides its results — text with `<mark>` elements — or the
 * `excerpt` runs while it has none. A group holds results only, and no group.
 *
 * @tag tanrei-search-result-group
 * @slot - The group's `<tanrei-search-result>` children and, while `href` is set, the heading's excerpt (text with `<mark>`).
 * @csspart title - The heading of a group without a destination.
 * @csspart row - The heading of a group with a destination: a result's row.
 * @csspart headline - The linked heading's title.
 * @csspart excerpt - The linked heading's passage.
 */
export class TanreiSearchResultGroup extends TanreiSearchRow {
  static override styles = [rowStyles, groupStyles];

  // The results and the heading's excerpt are both child content: each is assigned to its own slot by hand.
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' };

  static override properties: PropertyDeclarations = {
    ...TanreiSearchRow.properties,
    gapBefore: { attribute: false },
    gapAfter: { attribute: false },
  };

  /** @internal SRC-44: something stands above the group in the view, so it stands group.gap below it. */
  gapBefore = false;

  /** @internal SRC-44: something that is not a group follows it, so it stands group.gap above it. */
  gapAfter = false;

  override connectedCallback() {
    super.connectedCallback();
    hostAria(this, { role: 'listitem' });
  }

  /** @internal The group's results, in order. */
  get results(): TanreiSearchResult[] {
    return [...this.children].filter((child): child is TanreiSearchResult => child instanceof TanreiSearchResult);
  }

  /** @internal SRC-44: the heading is a result's row — the group has a destination. */
  get linked(): boolean {
    return this.link.form !== null;
  }

  protected excerptNodes() {
    return contentNodes(this).filter((node) => !this.isControl(node) && !(node instanceof Element && node.localName.includes('-')));
  }

  protected get drawsRow() {
    return this.linked;
  }

  protected placeControl(control: HTMLAnchorElement | HTMLButtonElement | null) {
    assignSlot(this.renderRoot?.querySelector<HTMLSlotElement>('slot.control-slot') ?? null, control ? [control] : []);
  }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const root = this.renderRoot;
    assignSlot(root.querySelector<HTMLSlotElement>('slot.excerpt-slot'), this.linked ? this.excerptNodes() : []);
    assignSlot(root.querySelector<HTMLSlotElement>('slot.results-slot'), this.results);
  }

  protected override render() {
    const linked = this.linked;
    const results = this.results.length > 0;
    // SRC-50: a group named by its headline, holding the linked heading and then its own list of its results.
    return html`<div
      class="group${linked ? ' linked' : ''}${this.gapBefore ? ' before' : ''}${this.gapAfter ? ' after' : ''}"
      role="group"
      aria-label=${this.headline || nothing}
    >
      ${linked
        ? this.renderRow(html`<slot class="control-slot"></slot>`, this.excerptNodes().length ? html`<slot class="excerpt-slot"></slot>` : null)
        : this.headline
          ? html`<div part="title" class="title" aria-hidden="true">${this.headline}</div>`
          : nothing}
      <div class="list" role=${results ? 'list' : nothing}><slot class="results-slot"></slot></div>
    </div>`;
  }
}

/**
 * SRC-14: a press by this pointer type brings up an on-screen keyboard when it focuses a text field — a finger or a pen.
 * What the press was is the one thing all three engines tell for certain: `(pointer: coarse)` describes the primary
 * pointer only (a laptop with a touch screen has a fine one), and the VirtualKeyboard API is Chromium's alone.
 */
const brings = (pointerType: string) => pointerType === 'touch' || pointerType === 'pen';

/** A result or a linked group heading in `event`'s path whose own row the event came from, or null. */
function rowOf(event: Event, within: Element): TanreiSearchRow | null {
  const path = event.composedPath();
  for (const node of path) {
    if (node === within) return null;
    if (node instanceof TanreiSearchRow) {
      const row = node.row;
      return row && path.includes(row) ? node : null;
    }
  }
  return null;
}

// The shortcut the search binds (SRC-38, SRC-39): read, matched and owned as src/primitives/keyboard-convention.ts says,
// in the one registry of bound chords that the navigation drawer shares (NVD-87).

/**
 * Lets people search the product from a bar or a compact trigger, and offers suggestions and results while they type in
 * a view under the bar, in a dialog or over the whole screen.
 *
 * Contract: specs/search.spec.json. The value is edited in a native `<input type="search" enterkeyhint="search">` in the
 * shadow root, as the text field's, with the browser's own cancel button hidden: the search draws its own
 * clear button. Every visual value comes from `--tanrei-comp-search-*` tokens, its one condition's parts by state.
 *
 * Opening and closing: a press on the bar, typing or Down Arrow opens the view (focus alone never does); Escape, a
 * chosen suggestion, submitting, the back button, and — docked — a press outside, Tab and focus leaving close it. The
 * element sets its own `expanded` and then fires `toggle`, whose `detail` holds `expanded` and, when closing, `reason`.
 * Set `expanded` yourself to open or close it without an event.
 *
 * `docked` (the default) opens a view under the bar: a manual popover in the top layer, placed by script (flipped above
 * the bar when there is more room there), following the bar. Focus stays in the input — the WAI-ARIA combobox pattern:
 * the input controls the suggestions' listbox and names the active option as its active descendant — one an arrow key
 * moves to at once, one the search made active once typing has paused for half a second. A press outside
 * closes it AND reaches the element under it. `full-screen` opens a modal `<dialog>` over the whole window with its own
 * header (a back button, the input, the clear button); it takes focus, keeps it, and gives it back to the bar's input.
 *
 * A site search. `bar="button"` draws a trigger shaped like the bar — the search glyph, the placeholder
 * and the shortcut hint — and `bar="icon"` an icon-only Button; a trigger opens a modal view, where the input is
 * (`presentation="dialog"`: a `<dialog>` hung from the top of the window over a scrim, a press on which closes it,
 * its header starting with the same back button as the full-screen view's, so it can be left by Tab and Enter alone;
 * `docked` with a trigger opens as `dialog`). `shortcut` (chords separated by spaces, as the keyboard shortcut's `keys`)
 * is written as a hint — a line of text, no keycaps — and exposed as `aria-keyshortcuts`; it makes the keys work only with `bind-shortcut`, which adds one
 * `keydown` listener on the window while the element is connected and enabled. The results are
 * `<tanrei-search-result>` and `<tanrei-search-result-group>` children: links, never options, reached from the input
 * with Down Arrow (real focus), left with Up Arrow or by typing.
 *
 * Suggestions are queries. With `query-row="first"` (the default) the view's first row is the query row — the search
 * glyph, the value as typed and `query-row-text` — active as soon as suggestions show, so that Enter always searches for
 * what was typed; with `query-row="none"` nothing is active and the input itself is the place before the first
 * suggestion. The arrow keys go through the query row (or the input's place), the suggestions — each shown in the input
 * without changing `value` or firing `input` — and the results, and round at the ends unless `no-wrap`. A suggestion's
 * completion (what it adds to the value) is drawn heavier. `inline-completion` completes the value in the input from the
 * first suggestion that begins with it. With no suggestion the first result is current — drawn as focused while focus
 * stays in the input, its link the input's active descendant once typing pauses — so that one Enter opens it.
 * `status` and `status-text` draw the status row — a
 * `role="status"` element that exists from the first render (`role="alert"` while `status="error"`). The search never
 * runs a query: listen to `input`, then set the results, `status` and `status-text`.
 *
 * Form-associated: with a `name` it submits `value`, and Enter (on the query row, or with no row active) requests its form's
 * submission after `submit`, unless `submit` was cancelled. The `inline` attribute, for tests and documentation, draws
 * the open view in place: the docked view under the bar, the full-screen view filling the element.
 *
 * @tag tanrei-search
 * @slot leading - An icon button at the bar's start (a menu or back button), drawn in place of the search glyph.
 * @slot trailing - Up to two icon buttons at the bar's end, after the clear button (voice input, account). The bar's action buttons — the clear button and these — stand `container.button-gap` apart (0 in the default system), each keeping a touch target's length along the row: two medium Buttons stand 8 apart, the small clear button and a medium one 12 (SRC-34).
 * @slot - The product's own content in the view, after the suggestions, the status row and the results (a button that loads more results, a link to the full results page, richer content for an empty query); and the item children: `<tanrei-search-suggestion>`, which the search draws as rows, and `<tanrei-search-result>` and `<tanrei-search-result-group>`, which it places after the status row.
 * @csspart container - The bar, or the button trigger: its color, corners, elevation and every state.
 * @csspart input - The native `<input>` (the bar's, and a modal view's header's).
 * @csspart view - The docked view's surface.
 * @csspart dialog - The dialog view's container, or the full-screen view.
 * @csspart listbox - The suggestions, the query row first.
 * @csspart completion - A query suggestion's completion, drawn heavier, and the query row's inline completion.
 * @csspart status - The status row.
 * @csspart results - The list of the results and result groups.
 * @attr {string} form - The id of the form the search belongs to, where it stands outside it: the platform's own attribute, which then wins over a form around it. The `form` property is read-only and returns the form element.
 * @fires input - The person changed the value (typing, deleting, pasting, dictating, the clear button, Escape, accepting an inline completion); `value` is already the new one. Never fired when the product sets `value`, nor for a suggestion an arrow key shows in the input or a completion that is shown and not accepted.
 * @fires {CustomEvent<TanreiSearchSubmitDetail>} submit - The action key (Enter, Search) was pressed on the query row, or with no row active and no result current, or the query row was pressed: `detail.value` (an inline completion shown is accepted first, with its own `input`). Cancelable: cancelling it keeps an enclosing form from being submitted.
 * @fires {CustomEvent<TanreiSearchSelectDetail>} select - The person chose a suggestion, or activated a result in place (without a modifier key, in the same window): `detail.value` is its value. The search does not change `value`; set the value you want. For a result it is fired before the browser follows the link and is cancelable: cancelling it keeps the link from being followed, so that a router can take it. A result opened in a new tab (a modifier key, the middle button, `target="new"`) fires nothing.
 * @fires {CustomEvent<TanreiSearchToggleDetail>} toggle - The search opened or closed its view: `detail.expanded` (and the element's `expanded`) is the new value, and `detail.reason` says why it closed (`escape`, `back`, `select`, `submit`, `outside`, `tab`, `focus-out`, `shortcut`), or `null` when it opened.
 */
export class TanreiSearch extends TanreiElement {
  private readonly availability = new AvailabilityController(this, 'search');
  /** The product's words, read where the instance gives none (src/primitives/words.ts). */
  private readonly words = new WordsController(this);
  /** SRC-30: each of the search's glyphs is drawn only while the icon set can draw it (src/primitives/glyph.ts). */
  private readonly glyphs = new GlyphDrawnController(this, () => this.renderRoot.querySelectorAll<HTMLElement>('.glyph, .button-glyph, .query-glyph'));

  /**
   * SRC-34: the bar's action buttons — the clear button while it is shown, then the trailing slot's — each keep a touch
   * target's length along the row; their lengths are measured for the styles (src/primitives/kept-length.ts). The space
   * before each of the trailing slot's buttons is a spacer in the trailing box, never a margin on the product's button;
   * the box reads its buttons itself, as it lays them out (forwarded by a product's slot, or held by an element of
   * display: contents), and the first of them takes the cap toward the input where no clear button stands before it
   * (BTN-5, SRC-25). What it lays out is what SRC-27 reports (`reportTrailing()`).
   */
  private readonly kept = new KeptLengths(
    undefined,
    () => this.renderRoot?.querySelector<HTMLElement>('.bar .trailing') ?? null,
    FIRST_ACTION_CAP,
    (laidOut) => this.reportTrailing(laidOut),
  );
  /**
   * SRC-32: a suggestion's leading glyph is marked when the icon set mirrors its name in right-to-left
   * (src/primitives/glyph-mirror.ts); `iconGlyph()` draws the mark. The search glyph (SRC-2) is not named here, and the
   * back and clear Buttons mark their own glyphs (BTN-19: `arrow_back` is flagged, `close` is not).
   */
  private readonly mirror = new GlyphMirrorController(this, { drawn: '.option-icon' });
  /** SRC-32: a switch of the design system changes the icon set; the results' glyphs are marked again (`updated()`). */
  private readonly system = new SystemWatchController(this);
  static override styles = styles;

  static formAssociated = true;

  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, delegatesFocus: true };

  static override properties: PropertyDeclarations = {
    presentation: { type: String, reflect: true },
    bar: { type: String, reflect: true },
    value: { type: String },
    label: { type: String },
    placeholder: { type: String },
    expanded: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    clearLabel: { type: String, attribute: 'clear-label' },
    backLabel: { type: String, attribute: 'back-label' },
    shortcut: { converter: chordsConverter },
    bindShortcut: { type: Boolean, attribute: 'bind-shortcut' },
    status: { type: String, reflect: true },
    statusText: { type: String, attribute: 'status-text' },
    queryRow: { type: String, attribute: 'query-row', reflect: true },
    queryRowText: { type: String, attribute: 'query-row-text' },
    inlineCompletion: { type: Boolean, attribute: 'inline-completion', reflect: true },
    // SRC-14: the spec's `wrap`, which defaults to true, is its inverse here, `noWrap`: an HTML boolean attribute cannot
    // default to true, and the property has the attribute's name.
    noWrap: { type: Boolean, attribute: 'no-wrap', reflect: true },
    iconSpace: { type: String, attribute: 'icon-space', reflect: true },
    size: { type: String, reflect: true, useDefault: true },
    inline: { type: Boolean, reflect: true },
    name: { type: String, reflect: true },
    suggestions: { state: true },
    entries: { state: true },
    iconColumn: { state: true },
    active: { state: true },
    completion: { state: true },
    resultCurrent: { state: true },
    typing: { state: true },
    hasLeading: { state: true },
    trailingCount: { state: true },
    hasContent: { state: true },
  };

  /**
   * Where the view opens: `docked` under the bar, without taking focus from it; `dialog`, a modal surface near the top
   * of the window with its own header (a large screen, opened from a trigger); or `full-screen`, over the whole window
   * with its own header (a small screen).
   */
  presentation: TanreiSearchPresentation = 'docked';

  /**
   * What stands where the search is placed. `field`: the bar with its input. `button`: a trigger shaped like the bar
   * that holds no input — the search glyph, the placeholder and the shortcut hint — for an app bar with room. `icon`: an
   * icon-only Button showing the search glyph, for an app bar without. A trigger opens a modal view (`dialog` or
   * `full-screen`), where the input is; `docked` with a trigger opens as `dialog`.
   */
  bar: TanreiSearchBar = 'field';

  /** The query. Setting it shows it and fires nothing. The value it is first given — by the `value` attribute or as the property — is what a form reset returns to. */
  value = '';

  /** Names the search field, the trigger, the view, the suggestions and the results for assistive technology ("Search mail"). Drawn only as a button trigger's text while `placeholder` is empty. Required. */
  label = '';

  /** A hint shown while the value is empty, and the text of a button trigger. Never a replacement for `label`. */
  placeholder = '';

  /** Whether the view is open. The search sets it itself (and fires `toggle`); set it to open or close the view yourself. */
  expanded = false;

  /** Prevents focus, editing and opening the view. */
  disabled = false;

  /** The clear button's accessible name, in the product's language ("Clear search"; `clear-label`). */
  clearLabel = '';

  /** The accessible name of the back button in a modal view's header — dialog or full-screen ("Back"; `back-label`). */
  backLabel = '';

  /**
   * The keyboard shortcut that opens the search, in the keyboard shortcut component's key names: one chord per string
   * (`["mod+k"]`, `["/"]`; the attribute holds the chords separated by spaces, `shortcut="mod+k"`). The search writes it
   * as a hint, a line of text with no keycaps — at the end of a button trigger, and in the bar while the value is empty and the input is not focused —
   * and exposes it as `aria-keyshortcuts` of its trigger or its input. It makes the keys work only with `bindShortcut`;
   * otherwise the product binds them and sets `expanded`.
   */
  shortcut: string[] = [];

  /**
   * Makes the search itself listen for `shortcut`, anywhere in the window, while it is connected and enabled: the keys
   * open it, and close it again while it is open (`bind-shortcut`). One chord; a press something else cancelled, a key
   * repeating while held, an input-method composition and — for a chord without mod, ctrl or alt — a press while focus
   * is in an element that takes text are left alone. Off by default.
   */
  bindShortcut = false;

  /**
   * What the product's search is doing, which the product sets: `idle` (results, or none, are final), `loading` (a
   * query is running: the status row shows a loading indicator after its delay, and the results are marked busy) or
   * `error` (the query failed: `statusText` is drawn as an error and announced at once). The search never runs a query.
   */
  status: TanreiSearchStatus = 'idle';

  /**
   * The status row's text, in the product's language, announced to assistive technology when it changes
   * (`status-text`): the count ("12 results for tokens"), that nothing was found, the failure; while loading, the
   * loading indicator's name ("Searching"). Empty draws no status row unless `status` is `loading`.
   */
  statusText = '';

  /**
   * Where the query as typed stands among the suggestions, which are queries (`query-row`). `first` (the default): a row
   * of its own above them — the search glyph and the value, with `queryRowText` under it — drawn while the view shows
   * suggestions and the value is not empty, and active from the moment they show, so that Enter always searches for what
   * was typed, as the first row of a browser's address bar does (SRC-57). `none`: no such row and nothing active until
   * the person moves, as on a web search page; the input itself is the place before the first suggestion (SRC-14).
   */
  queryRow: TanreiSearchQueryRow = 'first';

  /**
   * What the query row says beside the query, in the product's language (`query-row-text`): its supporting text and its
   * description ("Search all mail"). Empty draws the search glyph and the query alone: the row needs no words.
   */
  queryRowText = '';

  /**
   * Completes the query in the input while the person types, from the first suggestion whose headline begins with it:
   * the rest is written after the caret, selected, and the query row shows the completed query (SRC-55,
   * `inline-completion`). Never after a deletion or a paste, during a composition or on an on-screen keyboard; a caret
   * move accepts it (`input` fires with the completed value), Backspace takes it away. Ignored with `query-row="none"`.
   */
  inlineCompletion = false;

  /**
   * Stops the arrow keys at the ends of the view's rows. False (the default): they go round — Down Arrow on the last to
   * the first, Up Arrow on the first to the last — with `query-row="none"`, through the input's own place (SRC-14, SRC-49).
   */
  noWrap = false;

  /**
   * Whether a row of the view — a suggestion, a result, a linked group heading — keeps the room of the leading icon
   * column where it has no icon, so that the headlines start on one line (SRC-52): `auto` while any suggestion or
   * result of the view has a `leading-icon`, `always` in every row, `never` only in a row that has one (`icon-space`).
   */
  iconSpace: TanreiSearchIconSpace = 'auto';

  /**
   * How much room a row of the view takes (SRC-53) — a suggestion, a result, a result group's linked heading —: its least
   * height, paddings, the gap after its icon column and the size of its glyph, never its text style; the bar is not
   * changed. `medium` (the default) is for a product used by touch as well as by pointer; `small` for a tool used with
   * a pointer. A row is never lower than the target at either size (SRC-16). The search takes no size from a container
   * around it: its view stands in the top layer. A design system may add values.
   */
  size: TanreiSearchSize = 'medium';

  /** SRC-53: a size a design system added is drawn from its tokens; one the active system lacks is reported. */
  private readonly sizes = new OpenAxesController(this, { component: 'search', behavior: 'SRC-53', axes: AXES });

  /** For tests and documentation: draws the open view in place, without the overlay's behaviour. */
  inline = false;

  /** Web only: the name it is submitted under. */
  name = '';

  protected suggestions: TanreiSearchSuggestion[] = [];
  /** The results and result groups (children), in the product's order. */
  protected entries: (TanreiSearchResult | TanreiSearchResultGroup)[] = [];
  /** SRC-16, SRC-42, SRC-52: every row of the view keeps the leading icon column, as iconSpace says. */
  protected iconColumn = false;
  /**
   * The active option's index in the suggestions' listbox — the query row first while it is drawn (SRC-57), then the
   * suggestions — or -1: none, the input's own place (SRC-14).
   */
  protected active = -1;
  /**
   * SRC-55: the inline completion shown after the value in the input, selected — the rest of the first suggestion that
   * begins with the value — or empty. It is not part of `value` until it is accepted.
   */
  protected completion = '';
  /** SRC-55: the person's last edit inserted text at the end of the value, so the query may be completed (as suggestions arrive, too). */
  private completable = false;
  /**
   * SRC-55 (TXI-4): the text the input held — the value and its completion, selected — when an input method began to
   * compose over a completion shown; empty once the composition's first `input` replaced the completion, and otherwise.
   */
  private composedOver = '';
  /** SRC-5 (TXI-4): the view was open as the last composition ended. */
  private expandedAtEnd = false;
  /** SRC-4, TXI-4: the value the search took or wrote itself last; another is the product's. */
  private ownValue = '';
  /** TXI-4: the product set `value` since the last render: shown in the input, during a composition too (where it waits for the end). */
  private productValue = false;
  /** SRC-14: an arrow key moved to a row since the last render: the caret goes to the end of what the input shows. */
  private caretToEnd = false;
  /** SRC-49: the first result is the one the action key takes (the view holds no suggestion), focus staying in the input. */
  protected resultCurrent = false;
  /**
   * SRC-24, SRC-50: whether the current row is announced now — at once when an arrow key moved to it; when the search
   * made it current by itself, once it has stayed current for ANNOUNCE_PAUSE with nothing typed.
   */
  private readonly announcement = new PausedAnnouncement(this);
  /** SRC-14, SRC-49: focus is in an input of the search (the bar's or the header's), where its keys are answered. */
  protected typing = false;
  /**
   * SRC-14, SRC-49: the person types on an on-screen keyboard — the input took focus from a touch or a pen — so nothing is
   * made current by itself and the keyboard's Search key submits the text as typed. An arrow or caret key (a hardware
   * keyboard's) or a mouse press on the input ends it.
   */
  private onScreenKeyboard = false;
  /** SRC-14: the pointer type of the last press inside the search, until focus takes it, the next frame, or focus leaves the search. */
  private pressPointer = '';
  protected hasLeading = false;
  protected trailingCount = 0;
  /** The default slot holds the product's own content (anything but the suggestions). */
  protected hasContent = false;
  private readonly fieldset = new FormDisabledController(this);
  /** What a form's reset returns `value` to: what it was first given, as a native control's `defaultValue`. */
  private readonly valueDefault = new FormDefault(this, () => this.value, 'value', (text) => text ?? '');
  /** A disabled `<fieldset>` around the element, as the platform says it (src/primitives/form-disabled.ts). */
  protected get formDisabled(): boolean {
    return this.fieldset.byFieldset;
  }

  private readonly internals: ElementInternals;
  private readonly children$ = new MutationObserver((records) => this.readChildren(records));

  /**
   * SRC-4: the bar's input and the header's, each kept in step with `value` around an input method (TXF-1, TXF-4) —
   * showing, in the input the person types in, the suggestion an arrow key reached or the inline completion (SRC-14,
   * SRC-55). During a composition the element's text is the input method's and the value follows it.
   */
  private readonly barText = this.nativeText(() => this.barInput);
  private readonly headerText = this.nativeText(() => this.headerInput);

  /**
   * SRC-19, SRC-20: the bar's press — by pointer or touch only: Enter and Space in the input type and submit. SRC-36: a
   * button trigger is pressed as the bar is, and by Enter and Space as a button.
   */
  private readonly barPress = new PressController(this, {
    container: () => this.triggerButton ?? this.barElement,
    holdCarrier: () => this.renderRoot.querySelector('.hold'),
    disabled: () => this.inert_,
    keys: () => (this.triggerButton ? undefined : []),
  });

  /** SRC-19, SRC-20, SRC-42: a suggestion's or a result's press — by pointer, touch or Enter; the row being pressed is `pressedRow`. */
  private pressedRow: HTMLElement | null = null;
  private readonly rowPress = new PressController(this, {
    container: () => this.pressedRow,
    holdCarrier: () => this.renderRoot.querySelector('.hold'),
    disabled: () => false,
    keys: [],
  });

  private viewShown = false;
  private fullShown = false;
  /** SRC-23, MOT-3: the view and the results marked as a view opened (`firstFrames()`), and the last opening's number. */
  private readonly firstFramesMarked = new Set<HTMLElement>();
  private firstFramesRun = 0;
  /** MOT-3: what the shown view listed when it last held a pointer at rest (`holdNewRows()`). */
  private heldRows: unknown[] = [];
  /** SRC-9, SRC-40: the modal view is to open with the reads of the turn (`presentFull()`), and has not yet. */
  private presenting = false;
  /**
   * SRC-9, SRC-40: where focus goes back from the modal view when the bar's input (or the trigger) cannot take it —
   * the view opened above a modal surface that holds the search inert, as one opened in the same task before it does:
   * where focus was as the view opened, or where that surface gives it (`modalLayer.opener()`), as a native `<dialog>`
   * gives focus back as it closes.
   */
  private fullOpener: Element | null = null;
  /** SRC-23: what the listbox was drawn with in the last render while the view was open, or null. */
  private drawnListing: Listing | null = null;
  /** SRC-23: what the listbox held as the view closed, drawn until the view has left (`letGo`), or null. */
  private leavingListing: Listing | null = null;
  private lastLayout = '';
  private listening = false;
  /** SRC-42: the result whose row is pressed by a pointer now. */
  private pressedResult: TanreiSearchRow | null = null;
  /** SRC-51: the result that took focus last, for the moment the product removes it. */
  private focusedResult: TanreiSearchRow | null = null;
  /** SRC-51: the control of that result that held the focus, for the moment content the product puts in the result takes it out. */
  private focusedControl: HTMLElement | null = null;
  /** SRC-40: a press began on the dialog view's scrim. */
  private scrimPressed = false;
  /** SRC-38: the chord this search listens for now, or null. */
  private binding: Binding | null = null;
  private readQueued = false;
  /** SRC-49: the results in view order when they were last read, to tell when the product replaced them. */
  private lastRows: TanreiSearchRow[] = [];
  /** SRC-49: the result drawn as current now, or null. */
  private currentRow: TanreiSearchRow | null = null;

  constructor() {
    super();
    this.internals = this.attachInternals();
    this.addEventListener('keydown', this.onHostKeyDown);
    this.addEventListener('focusout', this.onFocusOut);
    this.addEventListener('focusin', this.onFocusIn);
    // SRC-14: what pressed last, read when that press gives the input focus — at once (the bar, the input) or as the
    // view it opened renders (a trigger), which is before the next frame; a press that gave no focus is forgotten then.
    this.addEventListener('pointerdown', (event: PointerEvent) => (this.pressPointer = event.pointerType), { capture: true });
    for (const type of ['click', 'pointercancel']) this.addEventListener(type, () => requestAnimationFrame(() => (this.pressPointer = '')));
    this.addEventListener('tanrei-search-suggestion-update', () => this.readChildren());
    // The results draw themselves and hold no listener: the search answers every one of them from here, however many.
    this.addEventListener('click', this.onResultClick);
    this.addEventListener('pointerdown', this.onResultPointerDown);
    this.addEventListener('pointerup', this.onResultPointerEnd);
    this.addEventListener('pointercancel', this.onResultPointerEnd);
    this.addEventListener('pointerout', this.onResultPointerOut);
    // A page of results tells the search about each of its rows; they are read once.
    this.addEventListener(RESULT_UPDATE, () => {
      if (this.readQueued) return;
      this.readQueued = true;
      queueMicrotask(() => {
        this.readQueued = false;
        if (this.isConnected) this.readChildren();
      });
    });
  }

  override connectedCallback() {
    super.connectedCallback();
    this.children$.observe(this, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['slot'] });
    this.readChildren();
    // SRC-34: back in the page, the action buttons are measured again.
    if (this.hasUpdated) this.keepActions();
    // SRC-38: shown again, it listens again.
    if (this.hasUpdated) this.syncShortcut();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.kept.clear();
    this.children$.disconnect();
    this.stopFollowing();
    this.listen(false);
    if (this.fullShown) this.withdrawFull(false);
    // SRC-38: removed, it stops listening.
    this.syncShortcut();
  }

  protected override createRenderRoot() {
    const root = super.createRenderRoot();
    // KBS-12: the hint's keys changed without the search (an ancestor's keyboard convention): expose them again.
    root.addEventListener(SHORTCUT_UPDATE, () => this.requestUpdate());
    return root;
  }

  // ── What the element holds ───────────────────────────────────────────────────────────────────────────────

  private get barElement() {
    return this.renderRoot?.querySelector<HTMLElement>('.bar') ?? null;
  }

  private get barInput() {
    return this.renderRoot?.querySelector<HTMLInputElement>('.bar .input') ?? null;
  }

  private get headerInput() {
    return this.renderRoot?.querySelector<HTMLInputElement>('.header .input') ?? null;
  }

  private get view() {
    return this.renderRoot?.querySelector<HTMLElement>('.view') ?? null;
  }

  private get dialog() {
    return this.renderRoot?.querySelector<HTMLDialogElement>('.full') ?? null;
  }

  private get inert_() {
    return this.disabled || this.formDisabled;
  }

  /** SRC-27: a bar the search does not define is drawn as the field. */
  private get barForm(): TanreiSearchBar {
    return BARS.includes(this.bar) ? this.bar : 'field';
  }

  /** SRC-35: a trigger stands in the bar's place. */
  private get triggered() {
    return this.barForm !== 'field';
  }

  /** SRC-35: the trigger — the native button of a button trigger, the Button of an icon one — or null. */
  private get trigger() {
    return this.renderRoot?.querySelector<HTMLElement>('.trigger, .trigger-icon') ?? null;
  }

  private get triggerButton() {
    return this.renderRoot?.querySelector<HTMLButtonElement>('.trigger') ?? null;
  }

  /**
   * Where the view opens now. SRC-27: a presentation the search does not define is drawn as docked. SRC-36: a trigger
   * opens a modal view — a docked view has no input of its own — so docked with a trigger is the dialog.
   */
  private get mode(): TanreiSearchPresentation {
    if (this.presentation === 'full-screen') return 'full-screen';
    return this.presentation === 'dialog' || this.triggered ? 'dialog' : 'docked';
  }

  /** SRC-9, SRC-40: the view is a modal one, with a header of its own. */
  private get modal() {
    return this.mode !== 'docked';
  }

  /** SRC-27: a status the search does not define is idle. */
  private get statusNow(): TanreiSearchStatus {
    return STATUSES.includes(this.status) ? this.status : 'idle';
  }

  /** SRC-47: the status row is drawn. */
  private get statusShown() {
    return this.statusNow === 'loading' || this.statusText !== '';
  }

  /** The view has content: a suggestion, a status row, a result, a result group, or something in the default slot (SRC-7). */
  private get viewHasContent() {
    return this.suggestions.length > 0 || this.statusShown || this.entries.length > 0 || this.hasContent;
  }

  /** SRC-49: the results in view order, across groups — a linked group heading counts as one, a title does not. */
  private get rows(): TanreiSearchRow[] {
    return this.entries.flatMap((entry) => (entry instanceof TanreiSearchResultGroup ? [...(entry.linked ? [entry] : []), ...entry.results] : [entry]));
  }

  /** SRC-57: a queryRow the search does not define is drawn as first (and reported, `willUpdate`). */
  private get queryRowMode(): TanreiSearchQueryRow {
    return this.queryRow === 'none' ? 'none' : 'first';
  }

  /** SRC-57: the query row is drawn — queryRow first, the view showing suggestions, and a value that is not empty. */
  private get queryRowShown(): boolean {
    return this.queryRowMode === 'first' && this.suggestions.length > 0 && this.value !== '';
  }

  /** The index of the first suggestion among the listbox's options: after the query row while it is drawn. */
  private get offset(): number {
    return this.queryRowShown ? 1 : 0;
  }

  /** SRC-14: the suggestion an arrow key made active — shown in the input in place of the value — or null. */
  private get activeSuggestion(): TanreiSearchSuggestion | null {
    return this.active >= this.offset ? (this.suggestions[this.active - this.offset] ?? null) : null;
  }

  /** SRC-57: the query row is the active option. */
  private get queryActive(): boolean {
    return this.active === 0 && this.queryRowShown;
  }

  /** SRC-24, SRC-57: the id of the listbox's option at `index`: the query row's own, or its suggestion element's. */
  private optionIdAt(index: number): string | undefined {
    if (index < 0) return undefined;
    if (index === 0 && this.queryRowShown) return QUERY_ROW_ID;
    const suggestion = this.suggestions[index - this.offset];
    return suggestion ? optionId(suggestion) : undefined;
  }

  /** The drawn row of the listbox's option at `index`, or null. */
  private optionRow(index: number): HTMLElement | null {
    const id = this.optionIdAt(index);
    return id ? this.renderRoot.querySelector<HTMLElement>(`#${id}`) : null;
  }

  /**
   * SRC-14, SRC-55: the text `input` shows. The input the person types in shows the suggestion an arrow key reached, in
   * place of the value, or the value with its inline completion while the query row is active; every other input, and
   * that one otherwise, the value as typed.
   */
  private shownText(input: HTMLInputElement | null): string {
    if (!input || input !== this.currentInput || !this.typing) return this.value;
    const suggestion = this.activeSuggestion;
    if (suggestion) return suggestion.headline;
    return this.completion && this.queryActive ? this.value + this.completion : this.value;
  }

  /**
   * SRC-4: an input of the search kept in step with `value` (`barText`, `headerText`). A composition is compared with
   * `value` as the search's `input` reports it, not with what the input shows: one that leaves the value as it began —
   * over a suggestion or a completion as well — changed nothing, and no `input` closes it (TXI-4). What the end of a
   * composition makes current comes with the `input` that closes it (`onInput`), or here where none does (SRC-14,
   * SRC-49).
   */
  private nativeText(input: () => HTMLInputElement | null) {
    return new NativeTextController({
      input,
      value: () => this.shownText(input()),
      reported: () => this.value,
      setValue: (value) => this.takeValue(value),
      settled: (closed) => closed || this.firstCurrent(),
    });
  }

  /**
   * SRC-4: the value the person gave the element, which the search takes as its own — no event of its own: the
   * element's `input` is it. During a composition (TXI-4) the element's text is the input method's: an inline completion
   * it replaced is gone (SRC-55).
   */
  private takeValue(value: string) {
    this.value = value;
    this.ownValue = value;
    if (this.composing) {
      this.completion = '';
      this.completable = false;
      this.composedOver = '';
    }
  }

  /** The input focus belongs to now: the header's while a modal view is open, else the bar's. */
  private get currentInput() {
    return this.modal && this.expanded && !this.inert_ ? (this.headerInput ?? this.barInput) : this.barInput;
  }

  /**
   * Sends focus to the input it belongs to now: the header's while a modal view (dialog or full-screen) is open, the
   * bar's while the view is docked or closed — and, while the bar is a button or an icon and the view is closed, to
   * that trigger, as the platform's own delegation does. It opens and closes nothing (SRC-5), and a disabled search
   * takes no focus (SRC-25). This is how the product's own content in the view (SRC-46) gives focus back when it
   * removes the element that held it, as the search's own clear button does (SRC-10): behind an open modal view the
   * platform's delegation alone would land on the dialog, where nothing can be typed.
   */
  protected override delegateFocus(options?: FocusOptions) {
    const input = this.inert_ ? null : this.currentInput;
    if (input) input.focus(options);
    else super.delegateFocus(options);
  }

  /** The form it belongs to, if any. */
  get form(): HTMLFormElement | null {
    return this.internals.form;
  }

  formResetCallback() {
    this.value = this.valueDefault.value;
  }

  formStateRestoreCallback(state: string | null) {
    this.value = state ?? '';
  }

  formDisabledCallback() {
    this.fieldset.formDisabledCallback();
  }

  /** The suggestions, the results and the result groups (children), and whether anything else is the view's content. */
  /**
   * SRC-16, SRC-42, SRC-52: the leading icon column, decided for the view as a whole — every row while iconSpace keeps it
   * (auto: while any suggestion or result has an icon; always), and otherwise a row that has an icon of its own.
   */
  private decideIconColumn(suggestions: readonly TanreiSearchSuggestion[] = this.suggestions) {
    const space: TanreiSearchIconSpace = ICON_SPACES.includes(this.iconSpace) ? this.iconSpace : 'auto';
    const rows = this.entries.flatMap((entry) => (entry instanceof TanreiSearchResultGroup ? [entry, ...entry.results] : [entry]));
    // The query row, while it is drawn, is a row with the search glyph in its leading icon column (SRC-57).
    const queryRow = this.queryRowMode === 'first' && suggestions.length > 0 && this.value !== '';
    const any = queryRow || suggestions.some((s) => !!s.leadingIcon) || rows.some((row) => !!row.leadingIcon && (!(row instanceof TanreiSearchResultGroup) || row.linked));
    const every = space === 'always' || (space === 'auto' && any);
    if (every !== this.iconColumn) this.iconColumn = every;
    for (const row of rows) {
      const kept = every || !!row.leadingIcon;
      if (row.iconColumn !== kept) row.iconColumn = kept;
    }
  }

  private readChildren(records?: MutationRecord[]) {
    // SRC-43: a result's excerpt is its child content; the one observer tells each result whose content changed.
    if (records) {
      const touched = new Set<TanreiSearchRow>();
      for (const record of records) {
        const element = record.target instanceof Element ? record.target : record.target.parentElement;
        const row = element?.closest(`${RESULT}, ${RESULT_GROUP}`);
        // A row that put its own control in place (SRC-50) changed nothing of its excerpt.
        const own =
          row instanceof TanreiSearchRow &&
          (record.target === row.control || (record.target === row && (record.type === 'attributes' || (record.removedNodes.length === 0 && [...record.addedNodes].every((node) => node === row.control)))));
        if (row instanceof TanreiSearchRow && !own) touched.add(row);
      }
      for (const row of touched) row.requestUpdate();
    }
    const suggestions = [...this.children].filter((child): child is TanreiSearchSuggestion => child instanceof TanreiSearchSuggestion);
    const changed = suggestions.length !== this.suggestions.length || suggestions.some((s, i) => s !== this.suggestions[i]);
    if (changed) this.suggestions = suggestions;
    const entries = [...this.children].filter(
      (child): child is TanreiSearchResult | TanreiSearchResultGroup => child instanceof TanreiSearchResult || child instanceof TanreiSearchResultGroup,
    );
    if (entries.length !== this.entries.length || entries.some((entry, i) => entry !== this.entries[i])) this.entries = entries;
    // SRC-14, SRC-49: suggestions or results the product gives or replaces make the first place the one Enter takes —
    // and, after an insertion, may complete the query (SRC-55).
    const rows = this.rows;
    if (changed || rows.length !== this.lastRows.length || rows.some((row, i) => row !== this.lastRows[i])) {
      this.lastRows = rows;
      this.firstCurrent();
    }
    this.complete();
    // SRC-46: the results stand after the status row and before the product's own content, whatever the children's order.
    for (const entry of entries) if (entry.slot !== RESULT_SLOT) entry.slot = RESULT_SLOT;
    const content = [...this.childNodes].some((node) =>
      node instanceof Element
        ? node.localName !== SUGGESTION && node.localName !== RESULT && node.localName !== RESULT_GROUP && !node.getAttribute('slot')
        : node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim(),
    );
    if (content !== this.hasContent) this.hasContent = content;
    this.decideIconColumn(suggestions);
    this.holdNewRows();
    this.checkSuggestions();
    this.checkResults();
    // SRC-51: the result that had focus was removed or replaced — or its control was, by content the product put in the
    // result (its text set whole), which the result then puts back without the focus: focus goes to the input rather
    // than out of the view. A control the row itself changed for another (a link becoming a button) keeps the focus.
    const focused = this.focusedResult;
    const control = this.focusedControl;
    const controlRemoved =
      !!focused && !!control && !!records?.some((record) => [...record.removedNodes].includes(control)) && (focused.control === control || focused.control === null);
    if (focused && (!this.contains(focused) || controlRemoved)) {
      this.focusedResult = null;
      this.focusedControl = null;
      const active = deepActive();
      if (this.expanded && !this.inert_ && (!active || active === document.body || active === this.dialog)) this.currentInput?.focus();
    }
    this.requestUpdate();
  }

  /** SRC-27: what a debug build reports about the results and the result groups. */
  private checkResults() {
    const seen = new Set(this.suggestions.map((suggestion) => suggestion.value).filter(Boolean));
    const check = (row: TanreiSearchRow, what: string) => {
      if (!row.value) DEBUG && report(row, 'SRC-27', `the ${what} "${row.headline}" has an empty value; select cannot tell it apart`);
      else if (DEBUG && seen.has(row.value)) report(row, 'SRC-27', `the value "${row.value}" of the ${what} "${row.headline}" repeats that of another suggestion, result or group; give each its own`);
      seen.add(row.value);
    };
    for (const entry of this.entries) {
      if (entry instanceof TanreiSearchResultGroup) {
        if (entry.linked) check(entry, 'linked group heading');
        const strangers = [...entry.children].filter((child) => child.localName.includes('-') && !(child instanceof TanreiSearchResult));
        if (DEBUG && strangers.length) report(entry, 'SRC-27', `the result group "${entry.headline}" holds <${strangers[0].localName}>; a group holds results only, and no group`);
      }
      for (const result of entry instanceof TanreiSearchResultGroup ? entry.results : [entry]) {
        if (DEBUG && !result.headline?.trim()) report(result, 'SRC-27', `the result "${result.value}" has an empty headline, so it has no text and no accessible name`);
        check(result, 'result');
      }
    }
  }

  /** SRC-27: what a debug build reports about the suggestions. */
  private checkSuggestions() {
    const seen = new Set<string>();
    for (const suggestion of this.suggestions) {
      if (!suggestion.value) DEBUG && report(this, 'SRC-27', `the suggestion "${suggestion.headline}" has an empty value; select cannot tell it apart`);
      else if (DEBUG && seen.has(suggestion.value)) report(this, 'SRC-27', `two suggestions share the value "${suggestion.value}"; give each its own`);
      seen.add(suggestion.value);
      if (DEBUG && !suggestion.headline?.trim()) report(this, 'SRC-27', `the suggestion "${suggestion.value}" has an empty headline, so it has no text and no accessible name`);
    }
  }

  #onSlotChange(event: Event) {
    // The slot of the search's own: a slot of the product's that forwards its children to it changes too, and its
    // event reaches this one.
    const slot = event.currentTarget as HTMLSlotElement;
    const elements = slot.assignedElements({ flatten: true });
    if (slot.name === 'leading') this.hasLeading = elements.length > 0;
    else if (slot.name === 'trailing') {
      this.trailingCount = elements.length;
      // SRC-34: another button in the same place is measured too, though nothing renders again; SRC-27: the trailing
      // box reports what it lays out as it reads it.
      this.keepActions();
    }
  }

  /**
   * SRC-27: what the trailing box lays out, as it has just read it — after a slotchange, and after a change only the
   * box watches (a run's text, what an element of display: contents holds) — so whatever brought it is reported alike.
   * More than two elements are still laid out, and reported: the elements the box lays out, so an element of display:
   * contents counts as the Buttons it holds. So is text, forwarded by a slot of the product's or held by an element of
   * display: contents; the Buttons keep their spaces around it (SRC-34).
   */
  private reportTrailing({ elements, texts }: LaidOut) {
    if (DEBUG && elements.length > 2) report(this, 'SRC-27', `the trailing slot holds ${elements.length} elements; a search bar has room for two icon buttons`);
    if (DEBUG && texts.length) report(this, 'SRC-27', `the trailing slot holds text (${texts.map((node) => JSON.stringify(node.data.trim())).join(', ')}); it is laid out among the buttons, but the slot holds icon-only Buttons`);
  }

  // ── Opening and closing (SRC-5, SRC-6) ─────────────────────────────────────────────────────────────────

  /** SRC-5: the search opens its view — its own `expanded`, then `toggle` — once. */
  private expand() {
    if (this.expanded || this.inert_) return;
    this.expanded = true;
    // SRC-14, SRC-49: the view opens with its first place current: the query row, or the first result.
    this.firstCurrent();
    this.dispatchEvent(new CustomEvent<TanreiSearchToggleDetail>('toggle', { detail: { expanded: true, reason: null } }));
  }

  /**
   * SRC-6: the search closes its view with a reason, once; the value stays as it is, and the input shows it again —
   * not a suggestion an arrow key reached (SRC-14), nor a completion that was not accepted (SRC-55).
   */
  private collapse(reason: TanreiSearchCloseReason) {
    if (!this.expanded || this.inert_) return;
    // SRC-6, SRC-49: the docked view closes under a focused result: focus goes back to the input it belongs to (which
    // does not reopen it), and Tab moves on from there as it would have.
    if (!this.modal && this.resultFocused) this.barInput?.focus();
    this.expanded = false;
    this.noneCurrent();
    this.dropCompletion();
    this.dispatchEvent(new CustomEvent<TanreiSearchToggleDetail>('toggle', { detail: { expanded: false, reason } }));
  }

  /** SRC-15: a suggestion was chosen: `select` with its value, then the view closes. The value is the product's to set. */
  private choose(index: number) {
    const suggestion = this.suggestions[index];
    if (!suggestion || this.inert_) return;
    this.dispatchEvent(new CustomEvent<TanreiSearchSelectDetail>('select', { detail: { value: suggestion.value } }));
    this.collapse('select');
  }

  /**
   * SRC-13: the action key: `submit`, then the view closes — unless it shows a result, a result group or a status row:
   * what the person asked for is already in front of them — then, in a form, unless cancelled, the form is submitted.
   */
  private submit() {
    // SRC-13, SRC-55: a completion shown is accepted first: the completed query is what is searched for.
    this.acceptCompletion();
    const proceed = this.dispatchEvent(new CustomEvent<TanreiSearchSubmitDetail>('submit', { cancelable: true, detail: { value: this.value } }));
    if (this.entries.length === 0 && !this.statusShown) this.collapse('submit');
    if (proceed && this.form) pressDefaultButton(this.form);
  }

  /** SRC-10, SRC-12: the value emptied by the person (the clear button, Escape): `input` once, never a toggle. */
  private clearValue() {
    this.value = '';
    this.ownValue = '';
    this.dropCompletion();
    this.firstCurrent();
    for (const input of [this.barInput, this.headerInput]) if (input && !(input === this.barInput ? this.barText : this.headerText).composing) input.value = '';
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'deleteContentBackward' }));
  }

  /**
   * SRC-14: the option at `index` of the listbox — the query row or a suggestion — is the active one, scrolled into view
   * inside the view's scrolling box, with its ring's focus style (SRC-21). `moved`: an arrow key moved to it, so it is
   * announced at once (SRC-24); made active by the search, it waits for the pause (`firstCurrent()`).
   */
  private setActive(index: number, moved: boolean) {
    this.active = index;
    this.resultCurrent = false;
    if (moved) {
      if (index >= 0) this.announcement.now();
      else this.announcement.none();
    }
    if (index >= 0) this.revealActive();
  }

  /** SRC-14, SRC-21: the active option in view, and its ring's focus style, once it is drawn. */
  private revealActive() {
    const index = this.active;
    void this.updateComplete.then(() => {
      if (this.active !== index) return;
      const row = this.optionRow(index);
      if (!row) return;
      syncFocusStyle(this, row);
      this.scrollIntoRoom(row);
    });
  }

  /**
   * SRC-14, SRC-49: `row` — a suggestion's, or a result's in the result's own shadow root — scrolled into view inside
   * the view's scrolling box, its paddings kept clear. The box is the open view's: the docked one's, or the modal one's.
   */
  private scrollIntoRoom(row: HTMLElement) {
    const scroll = this.renderRoot.querySelector<HTMLElement>(this.modal ? '.full .scroll' : '.view .scroll');
    if (!scroll) return;
    const [box, room] = [row.getBoundingClientRect(), scroll.getBoundingClientRect()];
    const style = getComputedStyle(scroll);
    const top = room.top + (Number.parseFloat(style.paddingTop) || 0);
    const bottom = room.bottom - (Number.parseFloat(style.paddingBottom) || 0);
    if (box.top < top) scroll.scrollTop -= top - box.top;
    else if (box.bottom > bottom) scroll.scrollTop += box.bottom - bottom;
  }

  /** An input method is composing in one of the search's inputs (TXI-4). */
  private get composing() {
    return this.barText.composing || this.headerText.composing;
  }

  /**
   * SRC-14, SRC-49: the first place of the arrow keys' cycle becomes current by itself, while the view is open, focus is
   * in the input, no input method composes and no on-screen keyboard is in use: with suggestions, the query row (active)
   * or the input's own place (none active); with results and no suggestion, the first result. Otherwise nothing is.
   * SRC-24, SRC-50: a row made current so is announced once it has stayed current for the pause; `restart` (an edit,
   * new rows, focus coming back) starts the pause again, and without it a row that stays current keeps its state.
   */
  private firstCurrent(restart = true) {
    const before = `${this.active}:${this.resultCurrent}`;
    const now = this.expanded && !this.inert_ && this.typing && !this.composing && !this.onScreenKeyboard;
    if (now && this.suggestions.length > 0) {
      this.resultCurrent = false;
      this.active = this.queryRowShown ? 0 : -1;
    } else {
      this.active = -1;
      this.resultCurrent = now && this.rows.length > 0;
    }
    if (this.active < 0 && !this.resultCurrent) this.announcement.none();
    else if (restart || before !== `${this.active}:${this.resultCurrent}` || (!this.announcement.announced && !this.announcement.waiting)) this.announcement.later();
    if (this.active >= 0) this.revealActive();
  }

  /**
   * SRC-49, SRC-42: the current result is told so — its row is drawn as a focused one while focus stays in the input —
   * with its ring's focus style (SRC-21), scrolled into view as it becomes current. Called from `updated()`.
   */
  private syncCurrentResult() {
    const next = this.expanded && !this.inert_ && this.resultCurrent && this.typing ? (this.rows[0] ?? null) : null;
    if (next !== this.currentRow) {
      if (this.currentRow) this.currentRow.current = false;
      this.currentRow = next;
      if (next) {
        next.current = true;
        void next.updateComplete.then(() => {
          const row = next.row;
          if (!row || this.currentRow !== next) return;
          syncFocusStyle(next, row);
          this.scrollIntoRoom(row);
          this.exposeCurrentResult();
        });
      }
    }
    this.exposeCurrentResult();
  }

  /**
   * SRC-50, SRC-24: the current result's own link — the one node assistive technology has for it — is the active
   * descendant of the input that has focus once it has stayed current for the pause, while no option is active (the
   * template names an active option by its id). The link is the result's child in the document, outside every shadow
   * root, so the input's element reflection reaches it: an id cannot cross out of the search's shadow root, and nothing
   * reaches into a result's own. Called whenever the search or the current result has rendered.
   */
  private exposeCurrentResult() {
    const control = this.announcement.announced ? (this.currentRow?.control ?? null) : null;
    for (const input of [this.barInput, this.headerInput]) {
      if (!input || input.getAttribute('aria-activedescendant')) continue;
      const wanted = input === this.currentInput && this.active < 0 ? control : null;
      if (input.ariaActiveDescendantElement !== wanted) input.ariaActiveDescendantElement = wanted;
    }
  }

  /** SRC-13, SRC-14, SRC-49: nothing in the view is the one the action key takes: it submits the value as typed. */
  private noneCurrent() {
    this.active = -1;
    this.resultCurrent = false;
    this.announcement.none();
  }

  // ── The arrow keys' cycle (SRC-14, SRC-49) ─────────────────────────────────────────────────────────────

  /**
   * SRC-14, SRC-49: the places of the arrow keys' cycle, counted in order: with suggestions, the first place — the
   * query row, or the input's own place — then each suggestion; then each result, in view order across groups.
   */
  private get cycle(): { first: number; suggestions: number; results: number; length: number } {
    const suggestions = this.suggestions.length;
    const first = suggestions > 0 ? 1 : 0;
    const results = this.rows.length;
    return { first, suggestions, results, length: first + suggestions + results };
  }

  /**
   * The place of the cycle that is current now, or null where none is (an on-screen keyboard, a composition, focus
   * elsewhere). `focused`: the index of the result that has focus, where one has. The input's own place (queryRow none)
   * is the first place while no option is active.
   */
  private placeNow(focused = -1): number | null {
    const { first, suggestions } = this.cycle;
    if (focused >= 0) return first + suggestions + focused;
    if (this.active >= 0) return this.queryActive ? 0 : first + this.active - this.offset;
    if (this.resultCurrent) return first + suggestions;
    if (suggestions > 0 && !this.queryRowShown && this.typing) return 0;
    return null;
  }

  /**
   * SRC-14, SRC-49: Down Arrow (`step` 1) or Up Arrow (-1): the next or the previous place of the cycle, going round at
   * the ends while `noWrap` is false and doing nothing there otherwise. With none current, Down Arrow goes to the first
   * place's row and Up Arrow, going round, to the last. `focused`: the result the key was pressed on, if any.
   */
  private move(step: 1 | -1, focused = -1) {
    const { length } = this.cycle;
    if (length === 0) return;
    const at = this.placeNow(focused);
    let next: number | null;
    if (at === null) next = step > 0 ? 0 : !this.noWrap ? length - 1 : null;
    else if (at + step >= length) next = !this.noWrap ? 0 : null;
    else if (at + step < 0) next = !this.noWrap ? length - 1 : null;
    else next = at + step;
    // With no suggestion a current first result stays where it is on Up Arrow at the end: there is no input's place.
    if (next === null) return;
    this.goTo(next);
  }

  /**
   * SRC-14, SRC-49: the place `index` of the cycle becomes current, by an arrow key, so it is announced at once: the
   * query row or the input's place and the suggestions with focus in the input — a suggestion shown in the input in place
   * of the value — and a result by real focus.
   */
  private goTo(index: number) {
    const { first, suggestions } = this.cycle;
    if (index < first + suggestions) {
      if (this.resultFocused) this.currentInput?.focus();
      // SRC-14: what the input shows now — a suggestion, or the value as typed — has the caret at its end.
      this.caretToEnd = true;
      if (index < first) {
        if (this.queryRowShown) this.setActive(0, true);
        else this.setActive(-1, true);
      } else this.setActive(this.offset + index - first, true);
      return;
    }
    this.focusResult(index - first - suggestions);
  }

  // ── The inline completion (SRC-55) ─────────────────────────────────────────────────────────────────────

  /**
   * SRC-55: the query completed in the input — after an insertion at the end of the value, while the query row is drawn
   * and active, no input method composes and no on-screen keyboard is in use — from the first suggestion, in the
   * product's order, whose headline begins with the value and is longer than it. The completion is never part of the
   * value until it is accepted.
   */
  private complete() {
    const can = this.inlineCompletion && this.completable && this.queryActive && this.typing && !this.composing && !this.onScreenKeyboard;
    let completion = '';
    if (can) {
      for (const suggestion of this.suggestions) {
        const pieces = completionOf(suggestion.headline, this.value, ambientLocale(suggestion));
        if (pieces && pieces[1]) {
          completion = pieces[1];
          break;
        }
      }
    }
    if (completion !== this.completion) this.completion = completion;
  }

  /** SRC-55: the completion shown is accepted — the completed text is the value, and `input` is fired once. Returns whether there was one. */
  private acceptCompletion(): boolean {
    if (!this.completion || !this.queryActive) return false;
    const value = this.value + this.completion;
    this.completion = '';
    this.completable = false;
    this.value = value;
    this.ownValue = value;
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText', data: value }));
    // An edit: the query row, with the value it now holds, is announced once the pause has passed (SRC-24).
    this.firstCurrent();
    return true;
  }

  /** SRC-55: the completion is taken away, and nothing is completed until the person inserts text again. */
  private dropCompletion() {
    this.completable = false;
    if (this.completion) this.completion = '';
  }

  // ── The inputs ─────────────────────────────────────────────────────────────────────────────────────────

  /**
   * SRC-4 (TXF-1): the person changed the value — the text the input shows, a suggestion an arrow key put there
   * included (SRC-14), becomes the value. The native `input` is composed, so it leaves the shadow root by itself —
   * after the element has taken the new value. SRC-5: typing opens the view; SRC-14, SRC-49: it makes the first place
   * current — and, while an input method composes, nothing. SRC-55: an insertion at the end may be completed; an edit
   * that only took the completion away (a cut of the selected completion) changed no value, and fires nothing.
   * SRC-5 (TXI-4): the `input` that closes a composition does not open a view that closed after the composition ended.
   */
  private readonly onInput = (event: Event) => {
    const input = event.target as HTMLInputElement;
    const text = input === this.headerInput ? this.headerText : this.barText;
    const composing = text.composingInput(event);
    // TXI-4: the engine's own `input` closing a composition that changed no value, stopped by the controller.
    if (composing && !text.composing && !(event as InputEvent).isComposing) return;
    // Closed — by the person or the product — between the composition's end and this input.
    const keptClosed = !composing && text.ending && this.expandedAtEnd && !this.expanded;
    if (!composing) {
      if (this.completion && input.value === this.value) {
        event.stopPropagation();
        this.dropCompletion();
        return;
      }
      this.takeValue(input.value);
      const type = (event as InputEvent).inputType ?? '';
      const end = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
      this.completable = COMPLETING_INPUTS.has(type) && end;
      this.completion = '';
    }
    if (keptClosed) return;
    if (!this.expanded) {
      input.focus();
      this.expand();
    }
    this.firstCurrent();
    this.complete();
  };

  /**
   * SRC-5, SRC-12, SRC-13, SRC-14, SRC-49, SRC-55: the keys the input answers. Escape while open and Tab are the host's
   * (below). While an input method composes every key is its own (TXI-4): the Enter that confirms a conversion takes
   * nothing — in WebKit that keydown comes after `compositionend`, with the key code 229.
   */
  private readonly onInputKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || event.keyCode === 229 || this.composing) return;
    // SRC-55: a key that moves the caret or the selection, with any modifier, accepts the completion; its own move follows.
    if (CARET_KEYS.has(event.key)) this.acceptCompletion();
    if (event.key === 'Enter' && this.openElsewhere(event)) return;
    if (this.inert_ || event.altKey || event.ctrlKey || event.metaKey) return;
    // SRC-14: only a hardware keyboard has the arrow and caret keys: what the search makes current by itself is back —
    // after a caret key at once, and after an arrow key as the arrow key goes on from none (`move()`).
    if (['ArrowDown', 'ArrowUp', ...CARET_KEYS].includes(event.key) && this.onScreenKeyboard) {
      this.onScreenKeyboard = false;
      if (CARET_KEYS.has(event.key)) this.firstCurrent();
    }
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (event.shiftKey) return;
        if (!this.expanded) {
          // SRC-5, SRC-24: the Down Arrow that opens the view only opens it; what is current then is an arrow key's, read at once.
          if (event.key === 'ArrowUp') return;
          event.preventDefault();
          this.expand();
          if (this.active >= 0 || this.resultCurrent) this.announcement.now();
          return;
        }
        if (this.cycle.length === 0) return;
        event.preventDefault();
        this.move(event.key === 'ArrowDown' ? 1 : -1);
        return;
      case 'Enter': {
        if (event.shiftKey) return;
        event.preventDefault();
        if (event.repeat) return;
        const suggestion = this.expanded ? this.activeSuggestion : null;
        const result = this.expanded && this.resultCurrent ? this.rows[0] : undefined;
        if (suggestion) {
          // SRC-19: the chosen row shows its press.
          this.showPress(this.optionRow(this.active));
          this.choose(this.suggestions.indexOf(suggestion));
        } else if (result?.row && result.control) {
          // SRC-49, SRC-45: the current result is activated as Enter on it would be: its row shows the press (SRC-19),
          // and its own activation — select, then the link followed unless select was cancelled — is its control's click.
          this.showPress(result.row);
          result.control.click();
        } else {
          // SRC-13, SRC-57: the query row — or no row — takes the value as typed (completed first, SRC-55).
          if (this.expanded && this.queryActive) this.showPress(this.optionRow(0));
          this.submit();
        }
        return;
      }
      case 'Backspace':
      case 'Delete':
        // SRC-55: with a completion shown, the key takes it away and nothing else.
        if (this.completion && this.queryActive && !event.shiftKey) {
          event.preventDefault();
          this.dropCompletion();
        }
        return;
      case 'Escape':
        // SRC-12: collapsed, Escape empties a value, as a native search input does; with none it passes on.
        if (!this.expanded && this.value !== '') {
          event.preventDefault();
          this.clearValue();
        }
        return;
      default:
    }
  };

  /** SRC-19: `row` shows the press of a key — from its centre, held for press-hold. */
  private showPress(row: HTMLElement | null) {
    if (!row) return;
    this.pressRow(row);
    this.rowPress.press(null);
    this.rowPress.release();
  }

  /**
   * SRC-49, SRC-45: Enter in the input with the modifier that opens a link elsewhere — Command (Apple convention) or Control
   * for a new tab, Shift for a new window — opens the current result's destination there, emitting nothing and keeping
   * the view, as that press on the link does. Opened by `window.open`, not by a click dispatched with the modifiers:
   * WebKit follows such a click in place whatever its modifiers (measured), so Command+Enter would leave the page. A new
   * tab opens in front, as DocSearch's does; a new window is a `popup`, the only window a page can ask for. The opened
   * page has no opener, and no referrer where the result's `rel` says `noreferrer`. Returns whether the key was taken.
   */
  private openElsewhere(event: KeyboardEvent): boolean {
    if (this.inert_ || !this.expanded || !this.resultCurrent || event.altKey || event.isComposing || event.keyCode === 229 || this.composing) return false;
    const apple = this.convention === 'apple';
    const tab = apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    const window_ = event.shiftKey && !event.metaKey && !event.ctrlKey;
    const result = this.rows[0];
    const href = result?.destination?.href;
    if ((!tab && !window_) || !result || !href) return false;
    event.preventDefault();
    if (event.repeat) return true;
    const row = result.row;
    if (row) {
      // SRC-19: the row shows its press, as for Enter without a modifier.
      this.pressRow(row);
      this.rowPress.press(null);
      this.rowPress.release();
    }
    const rel = (result.rel ?? '').toLowerCase().split(/\s+/);
    window.open(href, '_blank', ['noopener', ...(rel.includes('noreferrer') ? ['noreferrer'] : []), ...(window_ ? ['popup'] : [])].join(','));
    return true;
  }

  /** SRC-6, SRC-9: Escape anywhere in the search closes an open view; Tab closes the docked one and stays in the full-screen one. */
  private readonly onHostKeyDown = (event: KeyboardEvent) => {
    if (!this.expanded || this.inert_ || event.defaultPrevented) return;
    // SRC-14 (TXI-4): Escape while an input method composes is the input method's — it cancels the composition — and
    // closes nothing.
    if (event.isComposing || event.keyCode === 229 || this.composing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.collapse('escape');
      return;
    }
    const row = rowOf(event, this);
    if (row && this.#onResultKeyDown(event, row)) return;
    if (event.key !== 'Tab' || this.inline) return;
    const dialog = this.dialog;
    if (this.modal && dialog && this.fullShown) {
      // SRC-49: in a modal view Tab goes through the header's controls, the results and the product's content.
      trapFocus(event, dialog);
      return;
    }
    // Docked: the Tab's own move goes on from where it was, as it would have (from the input, for a result: `collapse()`).
    if (!this.modal) this.collapse('tab');
  };

  /**
   * SRC-49: the keys a focused result answers. Down and Up Arrow move through the arrow keys' cycle — real focus through
   * the results in view order, across groups, from the first back to the input (the last suggestion active, where there
   * is one), and round at the ends unless `noWrap`. Typing, deleting or pasting moves focus to the input, so that the key edits the value there. Enter is
   * the browser's own activation of the link; the row only shows its press (SRC-19). Returns whether the key was taken.
   */
  #onResultKeyDown(event: KeyboardEvent, row: TanreiSearchRow): boolean {
    const plain = !event.altKey && !event.ctrlKey && !event.metaKey;
    if (plain && !event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      // SRC-49: the cycle goes on from the result that has focus: to the next or the previous result, from the first
      // back to the input with the last suggestion active, and round at the ends unless `noWrap`.
      this.move(event.key === 'ArrowDown' ? 1 : -1, this.rows.indexOf(row));
      return true;
    }
    if (event.key === 'Enter') {
      const target = row.row;
      if (!event.repeat && target) {
        this.pressRow(target);
        this.rowPress.press(null);
        this.rowPress.release();
      }
      return true;
    }
    const types = plain && [...event.key].length === 1 && event.key !== ' ';
    const deletes = plain && (event.key === 'Backspace' || event.key === 'Delete');
    const pastes = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'v';
    if (types || deletes || pastes) {
      this.currentInput?.focus();
      return true;
    }
    return false;
  }

  /** SRC-49: real focus on the result at `index` in view order (the browser scrolls it into view); none is active meanwhile. */
  private focusResult(index: number) {
    const row = this.rows[index];
    if (!row) return;
    this.noneCurrent();
    row.focus();
  }

  /** Whether focus is in a result's row now. */
  private get resultFocused() {
    const active = deepActive();
    const row = active?.parentElement;
    return row instanceof TanreiSearchRow && row.control === active && this.contains(row);
  }

  /** SRC-42, SRC-51: the result that takes focus — its ring's focus style (SRC-21), and which one to miss when it is removed. */
  private readonly onFocusIn = (event: FocusEvent) => {
    const row = rowOf(event, this);
    this.focusedResult = row;
    this.focusedControl = row?.control ?? null;
    if (!row) return;
    syncFocusStyle(row, row.row);
    // SRC-42: the row draws the focus its control shows — by the keyboard, not by a press (`:focus-visible`).
    row.focusShown = !!row.control?.matches(':focus-visible');
  };

  /**
   * SRC-45: a result was activated. In place — a primary press, a touch or Enter, without a modifier key, in the same
   * window — `select` with its value, then the browser follows the link unless `select` was cancelled (a router took
   * it), then the view closes. Any other way (a modifier key, `target: new`; the middle button fires no click) nothing
   * is emitted and the view stays, so that a person can open several results from one search. Never Space on a link.
   */
  private readonly onResultClick = (event: MouseEvent) => {
    const row = rowOf(event, this);
    if (!row || this.inert_) return;
    const link = row.destination;
    if (link && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.opensNew)) return;
    const proceed = this.dispatchEvent(new CustomEvent<TanreiSearchSelectDetail>('select', { cancelable: true, detail: { value: row.value } }));
    if (!proceed) event.preventDefault();
    this.collapse('select');
  };

  /** SRC-42, SRC-19: a result's row shows its press, from the point of contact. */
  private readonly onResultPointerDown = (event: PointerEvent) => {
    const row = rowOf(event, this);
    const target = row?.row;
    if (!row || !target || this.inert_) return;
    this.pressedResult = row;
    this.pressRow(target);
    this.rowPress.onPointerDown(event);
  };

  private readonly onResultPointerEnd = (event: PointerEvent) => {
    if (!this.pressedResult) return;
    this.pressedResult = null;
    this.rowPress.release(event);
  };

  /** The pointer left the pressed result (its row fills it), as a row's own `pointerleave`. */
  private readonly onResultPointerOut = (event: PointerEvent) => {
    if (this.pressedResult && event.relatedTarget !== this.pressedResult) this.onResultPointerEnd(event);
  };

  /** SRC-6: focus moving out of the search closes the docked view. SRC-42: a result that loses focus draws none. */
  private readonly onFocusOut = (event: FocusEvent) => {
    const row = rowOf(event, this);
    if (row) row.focusShown = false;
    const to = event.relatedTarget as Node | null;
    // SRC-14: focus that leaves the search ends what its last press was: focus coming back by Tab is the keyboard's.
    if (to && to !== this && !this.contains(to) && !this.renderRoot.contains(to)) this.pressPointer = '';
    if (!this.expanded || this.inline || this.modal) return;
    // Focus that goes nowhere (a press on the page) is the press's to answer; a window switch keeps the view.
    if (!to || to === this || this.contains(to) || this.renderRoot.contains(to)) return;
    this.collapse('focus-out');
  };

  /** SRC-6: a press outside the bar and the view closes the docked view; the press also reaches what is under it. */
  private readonly onOutsidePress = (event: PointerEvent) => {
    if (event.composedPath().includes(this)) return;
    this.collapse('outside');
  };

  private listen(on: boolean) {
    if (on === this.listening) return;
    this.listening = on;
    if (on) document.addEventListener('pointerdown', this.onOutsidePress, true);
    else document.removeEventListener('pointerdown', this.onOutsidePress, true);
  }

  private readonly onInputFocus = (event: FocusEvent) => {
    // SRC-18: where style queries are missing, the focus style is read when focus arrives (the glow).
    if (event.target === this.barInput) syncFocusStyle(this, this.barElement);
    // SRC-14, SRC-49: focus coming back to the input makes the first suggestion active, or the first result current —
    // unless a touch or a pen gave it focus, which brings up an on-screen keyboard.
    this.typing = true;
    this.onScreenKeyboard = brings(this.pressPointer);
    this.pressPointer = '';
    this.firstCurrent();
  };

  /**
   * SRC-14, SRC-49: while the input does not have focus nothing in the view is the one its action key takes, and the
   * input shows the value as typed again — not a suggestion an arrow key reached, nor a completion (SRC-55).
   */
  private readonly onInputBlur = () => {
    this.typing = false;
    this.noneCurrent();
    this.dropCompletion();
  };

  /**
   * SRC-14: a press in the input moves the caret, which leaves the current row as it is and accepts a completion
   * (SRC-55). A touch or a pen brings up the on-screen keyboard, where nothing is current by itself; a mouse ends it, and
   * what the search makes current by itself is back.
   */
  private readonly onInputPointerDown = (event: PointerEvent) => {
    this.acceptCompletion();
    const was = this.onScreenKeyboard;
    this.onScreenKeyboard = brings(event.pointerType);
    if (this.onScreenKeyboard !== was) this.firstCurrent();
  };

  /**
   * SRC-14, SRC-49 (TXI-4): while an input method composes nothing is current. Its end makes the first current again
   * through the `input` that a committed composition always produces (`onInput`), not at `compositionend` itself: a
   * render between the two would write the value back into the element before the controller has taken the committed
   * text (src/primitives/native-text.ts).
   */
  private readonly onBarCompositionStart = () => {
    this.barText.onCompositionStart();
    this.startComposition(this.barInput);
  };

  private readonly onHeaderCompositionStart = () => {
    this.headerText.onCompositionStart();
    this.startComposition(this.headerInput);
  };

  /**
   * SRC-14, SRC-55 (TXI-4): a composition begins. A suggestion an arrow key put in the input is the text it edits, so it
   * becomes the value; a completion is not completed further — the input method replaces the selected completion in the
   * element itself, with its first `input`, and the search leaves the element alone until the composition ends.
   */
  private startComposition(input: HTMLInputElement | null) {
    if (input && this.activeSuggestion && input === this.currentInput) this.takeValue(input.value);
    const over = !!input && input === this.currentInput && !!this.completion && this.queryActive && input.value === this.value + this.completion;
    this.composedOver = over ? input.value : '';
    this.dropCompletion();
    this.firstCurrent();
  }

  private readonly onBarCompositionEnd = (event: CompositionEvent) => {
    this.endComposition(this.barInput);
    this.barText.onCompositionEnd(event);
  };

  private readonly onHeaderCompositionEnd = (event: CompositionEvent) => {
    this.endComposition(this.headerInput);
    this.headerText.onCompositionEnd(event);
  };

  /**
   * SRC-55 (TXI-4): a composition ends. One that began over a completion and ends before its first `input` — cancelled,
   * having inserted nothing — leaves the completion in the element, selected, where the value would take it as typed:
   * the completion goes instead, and the input shows the value as typed: as it began, so no `input` closes the
   * composition (`nativeText()`). SRC-5: whether the view is open now tells whether it closed before that input.
   */
  private endComposition(input: HTMLInputElement | null) {
    this.expandedAtEnd = this.expanded;
    const over = this.composedOver;
    this.composedOver = '';
    if (!over || !input || input.value !== over) return;
    input.value = this.value;
    input.setSelectionRange(this.value.length, this.value.length);
  }

  // ── The bar (SRC-5, SRC-19) ────────────────────────────────────────────────────────────────────────────

  /** Whether an event came from the bar's own elements rather than a slot's icon button or the clear button. */
  private fromBar(event: Event) {
    for (const node of event.composedPath()) {
      if (node === this.barElement) return true;
      if (node instanceof HTMLElement && (node.classList.contains('leading') || node.classList.contains('trailing') || node.classList.contains('clear'))) return false;
    }
    return false;
  }

  private readonly onBarPointerDown = (event: PointerEvent) => {
    if (this.inert_ || !this.fromBar(event)) return;
    this.barPress.onPointerDown(event);
  };

  /** A press on the bar outside the input focuses the input without leaving it first (as the text field's TXF-8). */
  private readonly onBarMouseDown = (event: MouseEvent) => {
    const input = this.barInput;
    if (this.inert_ || !input || event.button !== 0 || !this.fromBar(event) || event.composedPath().includes(input)) return;
    event.preventDefault();
    input.focus();
  };

  /** SRC-5: a press on the bar — outside its slots and the clear button — focuses the input and opens the view. */
  private readonly onBarClick = (event: MouseEvent) => {
    if (this.inert_ || !this.fromBar(event)) return;
    const input = this.barInput;
    if (input && (this.renderRoot as ShadowRoot).activeElement !== input) input.focus();
    this.expand();
  };

  /** SRC-10: the clear button empties the value and gives focus back to the input it belongs to; nothing opens or closes. */
  private readonly onClear = (event: MouseEvent) => {
    const header = (event.currentTarget as Element).closest('.header');
    this.clearValue();
    (header ? this.headerInput : this.barInput)?.focus();
  };

  /** SRC-11, SRC-40: the back button closes the modal view it stands in — full-screen or dialog. */
  private readonly onBack = () => this.collapse('back');

  /** SRC-36: the trigger was activated (by pointer, touch, Enter or Space — a button's own click): the modal view opens. */
  private readonly onTriggerClick = () => {
    if (!this.inert_) this.expand();
  };

  /** SRC-36: where style queries are missing, the trigger's focus style is read when focus arrives (the glow). */
  private readonly onTriggerFocus = () => syncFocusStyle(this, this.triggerButton);

  /** SRC-40, SRC-6: a press on the dialog view's scrim — outside its container, begun and ended there — closes it. */
  private outsideDialog(event: MouseEvent) {
    const dialog = this.dialog;
    if (!dialog || event.target !== dialog || this.mode !== 'dialog') return false;
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  }

  private readonly onDialogPointerDown = (event: PointerEvent) => {
    this.scrimPressed = this.outsideDialog(event);
  };

  private readonly onDialogClick = (event: MouseEvent) => {
    const pressed = this.scrimPressed;
    this.scrimPressed = false;
    if (pressed && this.outsideDialog(event)) this.collapse('outside');
  };

  /** The scrim of a dialog view drawn in place (tests and documentation) answers as the backdrop does. */
  private readonly onScrimClick = () => this.collapse('outside');

  /** SRC-6: the browser's own close request without a key (Android's back) arrives as the dialog's cancel. */
  private readonly onNativeCancel = (event: Event) => {
    event.preventDefault();
    this.collapse('back');
  };

  // ── The suggestions (SRC-14 … SRC-17) ──────────────────────────────────────────────────────────────────

  /** The row that is pressed now; a new press ends the last one's at once. */
  private pressRow(row: HTMLElement) {
    if (this.pressedRow && this.pressedRow !== row) delete this.pressedRow.dataset.pressed;
    this.pressedRow = row;
  }

  private readonly onRowPointerDown = (event: PointerEvent) => {
    this.pressRow(event.currentTarget as HTMLElement);
    this.rowPress.onPointerDown(event);
  };

  /**
   * SRC-8: a press on a suggestion, on the status row or on the docked view's surface never takes focus from the input.
   * SRC-9, SRC-40: in a modal view a press on anything that takes no focus of its own keeps focus inside (on the header,
   * it goes to the input).
   */
  private readonly onViewMouseDown = (event: MouseEvent) => {
    if (!this.modal) {
      // SRC-8: a result is a link and takes focus when the person presses it, which is still focus inside the search.
      if (!rowOf(event, this)) event.preventDefault();
      return;
    }
    const path = event.composedPath();
    const focusable = path.some((node) => node instanceof HTMLElement && node.matches('input, textarea, select, button, a[href], [contenteditable], [tabindex]:not([tabindex="-1"])'));
    if (focusable) return;
    event.preventDefault();
    if (path.some((node) => node instanceof HTMLElement && node.classList.contains('header'))) this.headerInput?.focus();
  };

  private readonly onRowClick = (event: MouseEvent) => {
    const index = Number((event.currentTarget as HTMLElement).dataset.index);
    this.choose(index);
  };

  /** SRC-57, SRC-13: a press on the query row submits the value as typed, the input keeping focus. */
  private readonly onQueryRowClick = () => {
    if (!this.inert_) this.submit();
  };

  // ── Presenting the views (SRC-7, SRC-9, SRC-23) ────────────────────────────────────────────────────────

  /** SRC-7: the docked view, placed under the bar (or above it when there is more room there), as wide as it. */
  private place() {
    const view = this.view;
    const bar = this.barElement;
    if (!view || !bar || !this.viewShown) return;
    const style = getComputedStyle(view);
    // Placed in the window's pixels: under an ancestor's zoom, which reaches the top layer, what is read from the
    // view's style and layout is turned into them and what is written on it back into its own (`cssZoom()`).
    const zoom = cssZoom(view);
    const offset = (Number.parseFloat(style.scrollMarginBlockStart) || 0) * zoom;
    const margin = (Number.parseFloat(style.scrollMarginBlockEnd) || 0) * zoom;
    const box = bar.getBoundingClientRect();
    const rtl = getComputedStyle(this).direction === 'rtl';
    view.style.inlineSize = `${box.width / zoom}px`;
    const at = placeMenu({
      anchor: box,
      // SRC-14: measured capped, so following the bar never loses the active suggestion.
      surface: { width: box.width, height: naturalHeight(view, view.querySelector<HTMLElement>('.scroll')) * zoom },
      // The visible part of the window: above the on-screen keyboard.
      viewport: visibleViewport(),
      placement: 'bottom-start',
      offset,
      margin,
      rtl,
    });
    view.style.top = `${at.top / zoom}px`;
    // SRC-7, SRC-31: its start edge on the bar's, and the start edge is the one written — the left one, or right to left
    // the right one (`fromViewportRight`) — so that the view keeps it whatever its width: the page's rule on its part
    // (a `max-inline-size`) narrows it with nothing placing it again, and right to left a `left` written from the bar's
    // left edge then left its start edge short of the bar's.
    view.style.left = rtl ? '' : `${box.left / zoom}px`;
    view.style.right = rtl ? `${fromViewportRight(box.right) / zoom}px` : '';
    view.style.maxBlockSize = `${at.maxHeight / zoom}px`;
    view.classList.toggle('side-top', at.side === 'top');
  }

  /**
   * SRC-7: a view drawn in place (`inline`) stands in the search's own layout, so none of the docked placement stays on
   * it: its top, start edge, width and height limit were written in the window's pixels for the top layer, and its side
   * names which way its entrance grows. Taken off when it stops being docked, it is placed anew when it is docked again.
   */
  private unplace() {
    const view = this.view;
    if (!view) return;
    for (const name of ['top', 'left', 'right', 'inline-size', 'max-block-size']) view.style.removeProperty(name);
    view.classList.remove('side-top');
  }

  /** SRC-7: follows the bar while it moves (scrolling, layout, the viewport, the keyboard) — asked by FollowController, frame by frame only while something moves. */
  private readonly follow = (): boolean => {
    const layout = this.readLayout();
    if (layout === this.lastLayout) return false;
    this.lastLayout = layout;
    this.place();
    return true;
  };

  /**
   * What the placement was made for, as one comparable string, read and nothing written: FollowController reads it in
   * the frame's read phase, after the frame's own style and layout (src/primitives/follow.ts says why).
   */
  private readLayout(): string {
    const box = this.barElement?.getBoundingClientRect();
    const scroll = this.view?.querySelector<HTMLElement>('.scroll');
    // SRC-31: the layout direction too — it names the edge the view is placed by, so a change of it places the view
    // again, where the bar stays (a bar as wide as its holder less the same margin on either side).
    return `${box?.x},${box?.y},${box?.width},${box?.height},${viewportKey()},${scroll?.scrollHeight},${getComputedStyle(this).direction}`;
  }

  private readonly following = new FollowController(this, {
    followed: () => [this.barElement],
    sized: () => [this.view, this.view?.querySelector('.scroll')],
    check: this.follow,
    changed: () => this.readLayout() !== this.lastLayout,
  });

  private stopFollowing() {
    this.following.stop();
    this.lastLayout = '';
  }

  /** SRC-7, SRC-23: the docked view is drawn while expanded, docked and holding content; it grows in and fades out. */
  private syncView() {
    const view = this.view;
    if (!view) return;
    const wanted = this.expanded && !this.inert_ && !this.modal && this.viewHasContent;
    view.classList.toggle('inline', wanted && this.inline);
    // SRC-6: a view that is fading out holds nothing Tab could stop at.
    view.inert = !wanted && !this.inline;
    if (this.inline) {
      this.stopFollowing();
      this.viewShown = false;
      if (view.matches(':popover-open')) view.hidePopover();
      this.unplace();
      return;
    }
    if (wanted && !this.viewShown) {
      view.classList.remove('leaving');
      this.firstFrames(view);
      if (!view.matches(':popover-open')) view.showPopover();
      this.viewShown = true;
      this.place();
      this.following.start();
      view.classList.remove('entering');
      // SRC-23: it grows in as it opens — but not before the document's first paint, where a view written open in the
      // page's markup is there in its first frame (MOT-4).
      if (documentPainted()) {
        void view.offsetWidth; // restart the animation
        view.classList.add('entering');
      }
    } else if (!wanted && this.viewShown) {
      this.viewShown = false;
      this.stopFollowing();
      view.classList.remove('entering');
      view.classList.add('leaving');
      const finish = () => {
        if (this.viewShown || !view.classList.contains('leaving')) return;
        view.classList.remove('leaving');
        if (view.matches(':popover-open')) view.hidePopover();
        this.letGo();
      };
      const running = view.getAnimations();
      if (running.length === 0) finish();
      else void Promise.allSettled(running.map((animation) => animation.finished)).then(finish);
    }
  }

  /** SRC-9: the full-screen view above the on-screen keyboard. */
  private readonly onViewport = () => this.takeCover(this.readCover());

  /** SRC-9: how much of the window's bottom the on-screen keyboard covers, or null where the window cannot say. */
  private readCover(): number | null {
    const visual = window.visualViewport;
    return visual ? Math.max(0, document.documentElement.clientHeight - (visual.offsetTop + visual.height)) : null;
  }

  /** SRC-9: the view sits on the keyboard's cover, as read. */
  private takeCover(cover: number | null) {
    const dialog = this.dialog;
    if (cover !== null && dialog) dialog.style.setProperty('--_keyboard', `${cover}px`);
  }

  /**
   * SRC-23, MOT-3: `view` opens, and is the first frame of what it holds: nothing in it starts a transition until
   * settling ends, so its rows are drawn in the state the opening gives them. The row the search makes current as it
   * opens (SRC-14, SRC-57: the query row; SRC-49: the first result) is decided once focus is in the input — in a modal
   * view, after the view is shown — and a result draws it in its own update: unmarked, it faded into the focused state
   * after the view was first styled. A row the person makes current later (an arrow key) still moves. What a pointer at
   * rest is over in it as it opens (a back button, a result, one of the search's own rows) is drawn hovered at once,
   * however late the engine hovers it (`holdStillPointer()`, until the person acts).
   */
  private firstFrames(view: HTMLElement) {
    holdStillPointer(view);
    this.heldRows = this.listedRows();
    const run = ++this.firstFramesRun;
    const results = this.entries.flatMap((entry) => (entry instanceof TanreiSearchResultGroup ? [entry, ...entry.results] : [entry]));
    for (const element of [view, ...results]) {
      element.setAttribute(FIRST_FRAMES, '');
      this.firstFramesMarked.add(element);
    }
    afterTwoFrames(() => {
      if (run !== this.firstFramesRun) return;
      for (const element of this.firstFramesMarked) element.removeAttribute(FIRST_FRAMES);
      this.firstFramesMarked.clear();
    });
  }

  /** MOT-3: what the view lists, as a pointer at rest is over it: the query row, the suggestions, the status row, the results. */
  private listedRows(): unknown[] {
    return [this.queryRowShown, this.statusShown, ...this.suggestions, ...this.entries, ...this.rows];
  }

  /**
   * MOT-3: the shown view comes to list other rows — the product answered what the person typed, or its search ended —
   * and a new row the pointer rests over is drawn hovered at once, as in a view that opens: the key that asked for them
   * ended the hold of the opening, and the engines hover the new row as late (WebKit after its two frames of settling;
   * the search's own rows do not settle at all). So the view holds a pointer at rest again, until the person next acts.
   */
  private holdNewRows() {
    const view = this.fullShown ? this.dialog : this.viewShown ? this.view : null;
    if (!view) return;
    const rows = this.listedRows();
    if (rows.length === this.heldRows.length && rows.every((row, i) => row === this.heldRows[i])) return;
    this.heldRows = rows;
    holdStillPointer(view);
  }

  /**
   * SRC-9, SRC-40: modal over the whole window (or hung from its top), the page held, focus to the header's input with
   * the caret at the end.
   *
   * It opens in the write that follows the turn's reads (src/primitives/modal-order.ts), as every modal surface does (a
   * dialog, a modal layer, a modal sheet, a picker, an image preview, a modal drawer, a popover's sheet): surfaces whose
   * `open` is set in one task open in the order of their updates, the later on top. Opened in its own update, it went
   * under a dialog set open before it, which opens in that write. What it reads to open — the keyboard's cover — is read
   * with those reads.
   */
  private presentFull() {
    if (!this.dialog || this.fullShown || this.presenting || !this.isConnected) return;
    this.presenting = true;
    openInOrder(this, () => {
      this.presenting = false;
      const cover = this.readCover();
      return () => {
        // Still to open: expanded, modal, not drawn in place, in the page.
        if (this.expanded && !this.inert_ && this.modal && !this.inline && !this.fullShown && this.dialog?.isConnected) this.showFull(cover);
      };
    });
  }

  /** `presentFull()`'s write: the view opens with what was read. */
  private showFull(cover: number | null) {
    const dialog = this.dialog!;
    // SRC-9, SRC-40: where focus is — or, opened above a surface of the same turn that has not given focus in yet, where
    // that surface gives it — for a bar's input that cannot take focus back.
    this.fullOpener = modalLayer.opener();
    // SRC-23, MOT-3: what it holds appears in the state this opening gives it — the first row current once focus is in
    // the header's input, below — with no transition into it.
    this.firstFrames(dialog);
    // MOT-4: opened before the document's first paint (written `expanded` in the page's markup), the view and its scrim
    // are drawn open at once; opened later, their fade begins in the first frame drawn after this task. Still leaving,
    // it is taken back from where its fade has got to (MOT-2). Drawn in place until now (`inline` taken off while
    // expanded), it is open as a plain dialog, which `openModal()` leaves as it is: it is closed at once, and opened modal.
    if (dialog.open && !dialog.matches(':modal')) atOnce(dialog, () => dialog.close());
    if (!dialog.open) openModal(dialog);
    this.fullShown = true;
    holdPageScroll(this, true);
    window.visualViewport?.addEventListener('resize', this.onViewport);
    this.takeCover(cover);
    const input = this.headerInput;
    if (input) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
  }

  /**
   * SRC-9, SRC-23, SRC-41: out of the top layer (fading, its scrim gone at once), the page given back, focus back to the bar's
   * input — which does not reopen it. `instant`: gone at once (drawn in place from now).
   */
  private withdrawFull(restoreFocus = true, instant = false) {
    const dialog = this.dialog;
    if (!this.fullShown) return;
    this.fullShown = false;
    holdPageScroll(this, false);
    window.visualViewport?.removeEventListener('resize', this.onViewport);
    const active = deepActive();
    const inside = !!active && (dialog?.contains(active) || focusWithin(this) || active === document.body);
    const fallback = this.fullOpener as HTMLElement | null;
    this.fullOpener = null;
    // SRC-23, SRC-41: no longer modal at once — the page is given back and focus moves now, not when the motion ends —
    // and drawn in the top layer until its fade has played, its scrim gone at once (closeModal, MOT-8), in every engine. What it
    // listed is drawn until then (`letGo`); opened again first, it lists what it holds now.
    if (dialog) void closeModal(dialog, { instant }).then((left) => left && this.letGo());
    // SRC-9, SRC-40: focus back to the bar's input — which does not reopen it — or to the trigger; where a modal surface
    // under the view holds the search inert, it takes nothing, and focus goes back where it was as the view opened.
    if (restoreFocus && inside && !this.inert_) {
      const back = this.triggered ? this.trigger : this.barInput;
      back?.focus();
      if (back && !focusWithin(back)) fallback?.focus();
    }
  }

  private syncFull() {
    const dialog = this.dialog;
    if (!dialog) return;
    const wanted = this.expanded && !this.inert_ && this.modal;
    dialog.classList.toggle('inline', this.inline);
    if (this.inline) {
      // Drawn in place from now: a view still leaving the top layer leaves it at once.
      if (this.fullShown) this.withdrawFull(false, true);
      else if (isLeaving(dialog)) void closeModal(dialog, { instant: true });
      // SRC-9, SRC-40: the on-screen keyboard's room is the top layer's — drawn in place, the view stands in the page's
      // layout, whose height the keyboard does not take — so none of it stays on the view; shown over the window again,
      // it is read again as it opens (`presentFull()`).
      dialog.style.removeProperty('--_keyboard');
      // Drawn in place, the view is marked open and takes no focus of its own (`show()` would run the dialog's
      // focusing steps, in a view the page drew and nobody opened): the input keeps it where the person's act put it.
      // MOT-4: marked open before the document's first paint (written `expanded` in the page's markup), it is there in
      // its first frame, not faded in from its starting style; later, it fades in as it opens.
      if (wanted && !dialog.open) {
        if (documentPainted()) dialog.open = true;
        else atOnce(dialog, () => (dialog.open = true));
      }
      else if (!wanted && dialog.open) dialog.open = false;
      return;
    }
    if (wanted) this.presentFull();
    else this.withdrawFull();
  }

  /** SRC-23: a view is fading out: the docked view, or the dialog view still in the top layer (closeModal). */
  private get viewLeaving(): boolean {
    const dialog = this.dialog;
    return !!this.view?.classList.contains('leaving') || (!!dialog && isLeaving(dialog));
  }

  /**
   * SRC-23: once no view is leaving, the listbox lists what the search holds now — which, closed, is nothing. Until then
   * it draws what it held as the view closed: only the drawing lingers, for what the search exposes and what its keys
   * do changed when it closed, and the leaving view is inert.
   */
  private letGo() {
    if (!this.leavingListing || this.viewLeaving) return;
    this.leavingListing = null;
    this.requestUpdate();
  }

  // ── Updates ────────────────────────────────────────────────────────────────────────────────────────────

  protected override willUpdate(changed: PropertyValues<this>) {
    // SRC-27: an unknown presentation is drawn as docked, an unknown bar as the field and an unknown status as idle, and reported.
    if (DEBUG && changed.has('presentation') && !PRESENTATIONS.includes(this.presentation)) {
      report(this, 'SRC-27', `presentation "${this.presentation}" is not a value the search defines; it is drawn as "docked"`);
    }
    if (DEBUG && changed.has('bar') && !BARS.includes(this.bar)) report(this, 'SRC-27', `bar "${this.bar}" is not a value the search defines; it is drawn as "field"`);
    if (DEBUG && changed.has('status') && !STATUSES.includes(this.status)) report(this, 'SRC-27', `status "${this.status}" is not a value the search defines; it is read as "idle"`);
    // SRC-52: an iconSpace the search does not define is auto, reported; a change decides the column again.
    if (changed.has('iconSpace')) {
      if (DEBUG && !ICON_SPACES.includes(this.iconSpace)) report(this, 'SRC-52', `iconSpace "${this.iconSpace}" is not a value the search defines; it is drawn as "auto"`);
      this.decideIconColumn();
    }
    // SRC-57: a queryRow the search does not define is drawn as first, and reported.
    if (DEBUG && changed.has('queryRow') && !QUERY_ROWS.includes(this.queryRow)) report(this, 'SRC-57', `queryRow "${this.queryRow}" is not a value the search defines; it is drawn as "first"`);
    // TXI-4: a value the product set is shown in the input, and ends what the person was doing with the one before: a
    // suggestion an arrow key put in the input, a completion (SRC-14, SRC-55).
    if (changed.has('value') && this.value !== this.ownValue) {
      this.ownValue = this.value;
      this.productValue = true;
      this.dropCompletion();
      this.firstCurrent();
    }
    // SRC-14, SRC-49: the view the product opens or closes, the query row drawn or taken away, or a search that becomes
    // disabled, decides again what the action key takes: the first place while the view is open and the input has focus,
    // else nothing. A row that stays current keeps its announcement.
    if (changed.has('expanded') || changed.has('disabled') || changed.has('queryRow') || (changed as Map<PropertyKey, unknown>).has('formDisabled')) this.firstCurrent(false);
    if (this.active >= this.offset + this.suggestions.length || !this.expanded) this.active = -1;
    if (changed.has('inlineCompletion') && !this.inlineCompletion) this.dropCompletion();
    // SRC-23: open, the listbox lists what the search holds; closed, the view goes on drawing what it listed as it
    // closed while it fades out (`letGo` ends that).
    if (this.expanded && !this.inert_) this.leavingListing = null;
    else if (this.drawnListing) this.leavingListing = this.drawnListing;
    // SRC-44: a group stands group.gap below whatever stands above it in the view and above whatever follows it; two
    // groups that follow each other stand one gap apart.
    let above = (this.expanded && !this.inert_ && this.suggestions.length > 0) || !!this.leavingListing || this.statusShown;
    // SRC-52: the query row, drawn with the search glyph, keeps the leading icon column for the view while it is drawn.
    this.decideIconColumn();
    this.entries.forEach((entry, index) => {
      if (entry instanceof TanreiSearchResultGroup) {
        const next = this.entries[index + 1];
        const [before, after] = [above, next ? !(next instanceof TanreiSearchResultGroup) : this.hasContent];
        if (entry.gapBefore !== before) entry.gapBefore = before;
        if (entry.gapAfter !== after) entry.gapAfter = after;
      }
      above = true;
    });
  }

  /**
   * SRC-38, SRC-39: the one `keydown` listener on the window, held only while the search is connected, enabled and told
   * to bind exactly one chord that no search shown before it has bound.
   * @internal
   */
  syncShortcut() {
    const chords = chordsOf(this.shortcut);
    let next: Binding | null = null;
    WAITING_FOR_CHORDS.delete(this);
    if (this.isConnected && this.bindShortcut && !this.inert_) {
      if (chords.length !== 1) {
        if (DEBUG) report(this, 'SRC-39', chords.length ? `bindShortcut is set and shortcut holds ${chords.length} chords; a sequence is not bound, so the search listens for nothing` : 'bindShortcut is set and shortcut is empty, so the search listens for nothing');
      } else {
        next = readBinding(chords[0]);
        const owner = next ? BOUND_CHORDS.get(next.id) : undefined;
        if (!next) DEBUG && report(this, 'SRC-39', `the chord "${chords[0]}" is not modifiers and one key; the search listens for nothing`);
        else if (owner && owner !== this) {
          if (DEBUG) report(this, 'SRC-39', `another search or navigation drawer shown before this one binds the chord "${chords[0]}"; this one binds nothing`);
          WAITING_FOR_CHORDS.add(this);
          next = null;
        }
      }
    }
    if ((next?.id ?? null) === (this.binding?.id ?? null)) return;
    if (this.binding) {
      BOUND_CHORDS.delete(this.binding.id);
      window.removeEventListener('keydown', this.onWindowKeyDown);
      this.binding = null;
      // The chord is free: a search that waited for it takes it.
      for (const waiting of [...WAITING_FOR_CHORDS]) waiting.syncShortcut();
    }
    if (next) {
      BOUND_CHORDS.set(next.id, this);
      window.addEventListener('keydown', this.onWindowKeyDown);
      this.binding = next;
    }
  }

  /**
   * SRC-38, KBS-2: whose keyboard the chord is read for — the one the hint is written for: the nearest ancestor's
   * `data-tanrei-keyboard-convention` (the search's own included), else the platform's.
   */
  private get convention(): KeyboardConvention {
    return ambientConvention(this.renderRoot.firstElementChild ?? this) ?? platformConvention();
  }

  /**
   * SRC-38: the bound chord, pressed anywhere in the window, opens the search — as its trigger does, or by focusing its
   * input — and closes it again with the reason shortcut, and does nothing else. Left alone: a press something else has
   * taken, a key repeating while held, an input-method composition, and a chord without mod, ctrl or alt while focus is
   * in an element that takes text (the search's own input included), so that such a key types there.
   */
  private readonly onWindowKeyDown = (event: KeyboardEvent) => {
    const binding = this.binding;
    if (!binding || this.inert_ || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
    if (!chordPressed(event, binding, this.convention)) return;
    if (!binding.mod && !binding.ctrl && !binding.alt && takesText(deepActive())) return;
    event.preventDefault();
    if (this.expanded) {
      this.collapse('shortcut');
      return;
    }
    if (!this.triggered) this.barInput?.focus();
    this.expand();
  };

  /**
   * SRC-36, SRC-37: what the trigger or the bar's input carries for assistive technology besides its name — the
   * shortcut as `aria-keyshortcuts`, in the form the keyboard shortcut it draws gives (KBS-12), and for a trigger that
   * it opens a dialog and whether that is open. An icon trigger is a Tanrei Button: they go on its host, as a product
   * writes them, and the Button moves them to data-aria-* and exposes them on its native button
   * (src/primitives/delegated-aria.ts).
   */
  private expose() {
    const drawn = this.renderRoot.querySelector<TanreiKeyboardShortcut>('tanrei-keyboard-shortcut');
    const keys = drawn?.ariaKeyShortcuts ?? null;
    const form = this.barForm;
    if (form !== 'icon') {
      const target = form === 'button' ? this.triggerButton : this.barInput;
      if (target) hostAria(target, { 'aria-keyshortcuts': keys });
      return;
    }
    const button = this.trigger;
    if (button) hostAria(button, { 'aria-haspopup': 'dialog', 'aria-expanded': String(this.expanded && !this.inert_), 'aria-keyshortcuts': keys });
  }

  protected override updated(changed: PropertyValues<this>) {
    // TXF-4: never written into a composition — what the element holds then is the input method's, and the value
    // follows it — but a value the product set meanwhile waits for its end.
    for (const text of [this.barText, this.headerText]) if (!text.composing || this.productValue) text.show();
    this.productValue = false;
    this.selectCompletion();
    // Disabled, it submits nothing: said here too, since its attribute waits a frame where it holds focus.
    this.internals.setFormValue(this.disabled ? null : this.value, this.value);
    this.syncView();
    this.syncFull();
    this.holdNewRows();
    // SRC-23: closed with no exit to play (motion reduced, drawn in place, no view shown), it lists nothing at once.
    this.letGo();
    this.listen(this.expanded && !this.inert_ && !this.modal && !this.inline);
    this.keepActions();
    this.syncShortcut();
    this.expose();
    // SRC-32: the results' leading glyphs are marked for the icon set that is active now (a design system was switched).
    if (changed.size === 0) for (const row of this.rows) row.markIcon();
    this.syncCurrentResult();
    // SRC-36: a docked view has no input of its own, so a trigger opens the dialog view instead.
    if (DEBUG && this.expanded && this.triggered && this.presentation !== 'dialog' && this.presentation !== 'full-screen') {
      report(this, 'SRC-36', `presentation "${this.presentation}" with a trigger (bar "${this.barForm}") has no input to type in; the view opens as "dialog"`);
    }
    // SRC-27, SRC-10, SRC-11: what a debug build reports.
    if (DEBUG && changed.has('label') && !this.label.trim() && !namedByProduct(this)) report(this, 'SRC-27', 'label is empty, so the search field has no accessible name; give it a label');
    // The words are recorded as lacking in every build (`missingWords()`); only the reports are a debug build's.
    const lacksClear = this.clearShown && this.words.lacks('clearLabel', this.clearLabel);
    if (DEBUG && lacksClear) report(this, 'SRC-10', 'clearLabel is empty, so the clear button has no accessible name; give it one in the product’s language');
    const lacksBack = this.modal && this.expanded && !this.inert_ && this.words.lacks('backLabel', this.backLabel);
    if (DEBUG && lacksBack) report(this, 'SRC-11', 'backLabel is empty, so the back button has no accessible name; give it one in the product’s language');
  }

  private get clearShown() {
    return this.value !== '' && !this.inert_;
  }

  /**
   * SRC-34: the bar's action buttons in reading order — the clear button while it is shown, then the trailing slot's
   * elements, which the trailing box gives as it lays them out (read again here, as the slot's content changed).
   */
  private keepActions() {
    const clear = this.renderRoot.querySelector<HTMLElement>('.bar > .clear');
    this.kept.set(clear ? [clear] : []);
  }

  /**
   * SRC-4, TXF-24: typed text is laid out by its own direction (`dir="auto"`) once it has a letter to tell it by; an
   * empty or letterless value keeps the layout's direction, so the caret and the placeholder stand at the bar's start
   * edge (an empty `dir="auto"` input is left to right in every layout).
   */
  /**
   * SRC-55: the completion shown in the input that has focus is its selection, the caret before it — set again
   * whenever the element was written, as typing or new suggestions complete the value.
   */
  private selectCompletion() {
    const input = this.currentInput;
    const toEnd = this.caretToEnd;
    this.caretToEnd = false;
    if (!input || !this.typing || this.composing) return;
    if (!this.completion || !this.queryActive) {
      // SRC-14: an arrow key moved to a row: the caret at the end of what the input shows.
      if (toEnd && (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length)) input.setSelectionRange(input.value.length, input.value.length);
      return;
    }
    const [start, end] = [this.value.length, this.value.length + this.completion.length];
    if (input.value !== this.value + this.completion) return;
    if (input.selectionStart !== start || input.selectionEnd !== end) input.setSelectionRange(start, end, 'backward');
  }

  /**
   * SRC-24: the input's semantics — a search field named by label; a combobox while its view shows the suggestions,
   * whose active descendant is the active option: the one an arrow key moved to at once, the one the search made active
   * once the pause has passed (SRC-14, `announcement`). With an inline completion it says both (SRC-55).
   */
  private renderInput(place: 'bar' | 'header', listed: boolean) {
    const activeId = listed && this.announcement.announced ? this.optionIdAt(this.active) : undefined;
    const shown = this.shownText(place === 'bar' ? this.barInput : this.headerInput);
    const both = this.inlineCompletion && this.queryRowMode === 'first';
    return html`<input
      part="input"
      class="input"
      type="search"
      enterkeyhint="search"
      dir=${/\p{L}/u.test(shown) ? 'auto' : nothing}
      autocomplete="off"
      role=${listed ? 'combobox' : nothing}
      aria-autocomplete=${listed ? (both ? 'both' : 'list') : nothing}
      aria-expanded=${listed ? 'true' : nothing}
      aria-controls=${listed ? 'listbox' : nothing}
      aria-activedescendant=${ifDefined(activeId)}
      ${delegatedAria(this, { 'aria-label': this.label })}
      .placeholder=${this.placeholder}
      ?disabled=${this.inert_}
      @input=${this.onInput}
      @keydown=${this.onInputKeyDown}
      @focus=${this.onInputFocus}
      @blur=${this.onInputBlur}
      @pointerdown=${this.onInputPointerDown}
      @compositionstart=${place === 'bar' ? this.onBarCompositionStart : this.onHeaderCompositionStart}
      @compositionend=${place === 'bar' ? this.onBarCompositionEnd : this.onHeaderCompositionEnd}
    />`;
  }

  /** SRC-10: an icon-only text Button showing close, small in the bar and medium in the header. */
  private renderClear(size: 'small' | 'medium') {
    return this.clearShown ? html`<tanrei-button class="clear" variant="text" size=${size} label=${this.words.get('clearLabel', this.clearLabel)} @click=${this.onClear}><span slot="icon" class="button-glyph"><span class="ink">${CLOSE_GLYPH}</span></span></tanrei-button>` : nothing;
  }

  /**
   * SRC-7, SRC-9, SRC-16, SRC-24, SRC-29, SRC-46: what a view holds, from top to bottom — the suggestions' listbox, the
   * status row, the results and result groups, then the product's content; a part that is absent takes no room.
   *
   * SRC-47, SRC-48: the status row's two live regions exist from the moment the view opens — the polite one holds
   * statusText while idle, the assertive one while the query failed; while loading both are empty, so nothing is
   * announced, and the loading indicator, named by statusText, stands in the text's place. SRC-50: the results are links
   * in one list named by label, outside the listbox, marked busy while loading.
   *
   * SRC-23: `listing` is what the listbox draws — null, no listbox.
   */
  private renderBody(listing: Listing | null) {
    const status = this.statusNow;
    const label = this.label || undefined;
    return html`<div class=${this.viewHasContent ? 'scroll' : 'scroll empty'} @wheel=${containedWheel}>
      ${listing
        ? html`<div part="listbox" class="listbox" id="listbox" role="listbox" aria-label=${ifDefined(this.label || undefined)}>
            ${listing.queryRow ? this.renderQueryRow(listing) : nothing}
            ${repeat(
              listing.suggestions,
              (s) => s,
              (s, i) => {
                const at = (listing.queryRow ? 1 : 0) + i;
                return html`<div
                  class="option"
                  id=${optionId(s)}
                  role="option"
                  aria-selected=${at === listing.active ? 'true' : 'false'}
                  aria-labelledby="${optionId(s)}-headline"
                  aria-describedby=${ifDefined(s.supportingText ? `${optionId(s)}-supporting` : undefined)}
                  data-index=${i}
                  ?data-active=${at === listing.active}
                  data-tanrei-shape
                  @pointerdown=${this.onRowPointerDown}
                  @pointerup=${this.rowPress.release}
                  @pointercancel=${this.rowPress.release}
                  @pointerleave=${this.rowPress.release}
                  @click=${this.onRowClick}
                >
                  ${listing.icons || s.leadingIcon ? html`<span class="option-icon ${s.leadingIcon ? '' : 'empty'}" aria-hidden="true" data-mirror=${mirrorWordOf(s)}>${s.leadingIcon}</span>` : nothing}
                  <span class="text">
                    <span class="headline" id="${optionId(s)}-headline">${this.renderCompletion(s, listing.value)}</span>
                    ${s.supportingText ? html`<span class="supporting" id="${optionId(s)}-supporting">${s.supportingText}</span>` : nothing}
                  </span>
                </div>`;
              },
            )}
          </div>`
        : nothing}
      <div part="status" class=${status === 'error' ? 'status error' : 'status'} ?data-shown=${this.statusShown}>
        ${status === 'loading' ? html`<tanrei-loading-indicator class="spinner" size="small" label=${this.statusText}></tanrei-loading-indicator>` : nothing}<span class="said" role="status"
          >${status === 'idle' ? this.statusText : ''}</span
        ><span class="said" role="alert">${status === 'error' ? this.statusText : ''}</span>
      </div>
      <div part="results" class="results" role="list" aria-label=${ifDefined(label)} aria-busy=${status === 'loading' ? 'true' : nothing} ?hidden=${this.entries.length === 0}>
        <slot name=${RESULT_SLOT}></slot>
      </div>
      <div class="content" ?hidden=${!this.hasContent}><slot></slot></div>
    </div>`;
  }

  /**
   * SRC-56: a query suggestion's headline, the completion — the rest after the value, where the headline begins with it —
   * drawn heavier, in one text with the rest, so that it is read as the headline alone. A headline that does not begin
   * with the value is drawn as it is.
   */
  private renderCompletion(suggestion: TanreiSearchSuggestion, value: string) {
    const { headline } = suggestion;
    const pieces = completionOf(headline, value, ambientLocale(suggestion));
    if (!pieces || !pieces[1]) return headline;
    return html`${pieces[0]}<span part="completion" class="completion">${pieces[1]}</span>`;
  }

  /**
   * SRC-57: the query row — a suggestion's row of the search's own, first in the listbox: the search glyph, the value as
   * typed with the inline completion after it while one is shown (SRC-55, emphasised as SRC-56 says), and queryRowText
   * under it. A press on it submits the value (SRC-13); it is never a suggestion to choose.
   */
  private renderQueryRow(listing: Listing) {
    const active = listing.active === 0;
    const supporting = listing.queryRowText;
    const completion = listing.completion;
    return html`<div
      class="option query"
      id=${QUERY_ROW_ID}
      role="option"
      aria-selected=${active ? 'true' : 'false'}
      aria-labelledby="${QUERY_ROW_ID}-headline"
      aria-describedby=${ifDefined(supporting ? `${QUERY_ROW_ID}-supporting` : undefined)}
      ?data-active=${active}
      data-tanrei-shape
      @pointerdown=${this.onRowPointerDown}
      @pointerup=${this.rowPress.release}
      @pointercancel=${this.rowPress.release}
      @pointerleave=${this.rowPress.release}
      @click=${this.onQueryRowClick}
    >
      <span class="option-icon query-glyph" aria-hidden="true"><span class="ink">${SEARCH_GLYPH}</span></span>
      <span class="text">
        <span class="headline" id="${QUERY_ROW_ID}-headline">${listing.value}${completion ? html`<span part="completion" class="completion">${completion}</span>` : nothing}</span>
        ${supporting ? html`<span class="supporting" id="${QUERY_ROW_ID}-supporting">${supporting}</span>` : nothing}
      </span>
    </div>`;
  }

  /** SRC-37: the hint — the keyboard shortcut, hosted (KBS-13): its plain form (a line of text, no cap), small, the ambient convention, faded with the search. */
  private renderHint(hidden: boolean) {
    const keys = chordsOf(this.shortcut);
    return keys.length
      ? html`<tanrei-keyboard-shortcut class="hint" .keys=${keys} .hosted=${true} variant="plain" size="small" ?disabled=${this.inert_} ?hidden=${hidden}></tanrei-keyboard-shortcut>`
      : nothing;
  }

  /**
   * SRC-35, SRC-36: what stands in the bar's place while bar is button or icon — one button that opens a modal view.
   * As a button: the bar's container at the trigger's height, holding the search glyph, the placeholder (or the label)
   * and the hint. As an icon: an icon-only text Button showing the search glyph, from the Button's own tokens, and no
   * drawn hint (its keys are still exposed).
   */
  private renderTrigger(open: boolean, hidden: boolean) {
    const label = this.label || undefined;
    if (this.barForm === 'icon') {
      return html`<tanrei-button class="trigger-icon" variant="text" label=${ifDefined(label)} ${delegatedAria(this, {})} ?disabled=${this.inert_} ?hidden=${hidden} @click=${this.onTriggerClick}
          ><span slot="icon" class="button-glyph"><span class="ink">${SEARCH_GLYPH}</span></span></tanrei-button
        >${this.renderHint(true)}`;
    }
    return html`<button
      part="container"
      class="trigger"
      type="button"
      data-tanrei-shape
      ${delegatedAria(this, { 'aria-label': label })}
      aria-haspopup="dialog"
      aria-expanded=${open ? 'true' : 'false'}
      ?disabled=${this.inert_}
      ?hidden=${hidden}
      @click=${this.onTriggerClick}
      @focus=${this.onTriggerFocus}
      @pointerdown=${this.barPress.onPointerDown}
      @pointerup=${this.barPress.release}
      @pointercancel=${this.barPress.release}
      @pointerleave=${this.barPress.release}
      @keydown=${this.barPress.onKeyDown}
      @keyup=${this.barPress.onKeyUp}
      @blur=${this.barPress.onBlur}
    >
      <span class="outline" aria-hidden="true"></span>
      <span class="hold" aria-hidden="true"></span>
      <span class="glyph" aria-hidden="true"><span class="ink">${SEARCH_GLYPH}</span></span>
      <span class="trigger-text" dir=${ownDirection(this.placeholder || this.label)} aria-hidden="true">${this.placeholder || this.label}</span>
      ${this.renderHint(false)}
    </button>`;
  }

  protected override render() {
    const open = this.expanded && !this.inert_;
    const mode = this.mode;
    const modal = mode !== 'docked';
    const hung = mode === 'dialog';
    const listed = open && this.suggestions.length > 0;
    const endButton = this.clearShown || this.trailingCount > 0;
    // SRC-23: what the listbox draws: what the search holds while the view is open; while it fades out, what it held
    // as it closed (the input's semantics, from `listed`, are already a closed search's: SRC-24).
    const listing: Listing | null = listed
      ? {
          suggestions: this.suggestions,
          queryRow: this.queryRowShown,
          active: this.active,
          value: this.value,
          completion: this.completion && this.queryActive && this.typing ? this.completion : '',
          queryRowText: this.queryRowText,
          icons: this.iconColumn,
        }
      : this.leavingListing;
    this.drawnListing = listed ? listing : null;
    const body = this.renderBody(listing);
    // The <dialog> is never a Tab stop of its own view: Firefox reports `tabIndex` 0 for it, so the focus trap would
    // count it as the first one (SRC-9, SRC-49). `tabindex="-1"` says what every other engine assumes.
    // For tests and documentation, a modal view drawn in place stands for the window: what opened it is not drawn.
    const covered = this.inline && modal && open;
    const glyph = html`<span class="glyph" aria-hidden="true"><span class="ink">${SEARCH_GLYPH}</span></span>`;
    return html`
      ${this.triggered
        ? this.renderTrigger(open, covered)
        : html`<div
            part="container"
            class="bar"
            data-tanrei-shape
            ?data-leading=${this.hasLeading}
            ?data-end-button=${endButton}
            ?hidden=${covered}
            @pointerdown=${this.onBarPointerDown}
            @pointerup=${this.barPress.release}
            @pointercancel=${this.barPress.release}
            @pointerleave=${this.barPress.release}
            @mousedown=${this.onBarMouseDown}
            @click=${this.onBarClick}
          >
            <span class="outline" aria-hidden="true"></span>
            <span class="hold" aria-hidden="true"></span>
            <span class="leading" ?hidden=${!this.hasLeading}><slot name="leading" @slotchange=${this.#onSlotChange}></slot></span>
            ${this.hasLeading ? nothing : glyph} ${this.renderInput('bar', listed && !modal)} ${this.renderHint(this.value !== '')} ${this.renderClear('small')}
            <span class="trailing" ?hidden=${this.trailingCount === 0}><slot name="trailing" @slotchange=${this.#onSlotChange}></slot></span>
          </div>`}
      <div part="view" class="view" data-tanrei-shape popover=${this.inline ? nothing : 'manual'} role="none" @mousedown=${this.onViewMouseDown}>${modal ? nothing : body}</div>
      ${hung && covered ? html`<div class="scrim" @click=${this.onScrimClick}></div>` : nothing}
      <dialog
        part="dialog"
        class=${hung ? 'full hung' : 'full'}
        data-tanrei-appear
        ?data-tanrei-shape=${hung}
        tabindex="-1"
        aria-label=${ifDefined(this.label || undefined)}
        @cancel=${this.onNativeCancel}
        @mousedown=${this.onViewMouseDown}
        @pointerdown=${this.onDialogPointerDown}
        @click=${this.onDialogClick}
      >
        ${modal
          ? html`<div class="header" ?data-end-button=${this.clearShown}>
                <tanrei-button
                  class="back"
                  variant="text"
                  size="medium"
                  label=${this.words.get('backLabel', this.backLabel)}
                  aria-hidden=${
                    // SRC-11: in a view that is not open the button is in no one's reach, and a name it lacks is not
                    // missed yet — the search reports it when the view opens, as its own (the Button reports none for a
                    // button its host keeps from assistive technology, BTN-16).
                    ifDefined(this.expanded ? undefined : 'true')
                  }
                  @click=${this.onBack}
                  ><span slot="icon" class="button-glyph"><span class="ink">${BACK_GLYPH}</span></span></tanrei-button
                >
                ${this.renderInput('header', listed)} ${this.renderClear('medium')}
              </div>
              ${hung && !this.viewHasContent ? nothing : html`<div class="divider" aria-hidden="true"></div>`} ${body}`
          : nothing}
      </dialog>
    `;
  }
}

hearsMirrorWord(TanreiSearchRow);
hearsMirrorWord(TanreiSearchSuggestion);
if (!customElements.get(RESULT)) customElements.define(RESULT, TanreiSearchResult);
if (!customElements.get(RESULT_GROUP)) customElements.define(RESULT_GROUP, TanreiSearchResultGroup);
if (!customElements.get('tanrei-search-suggestion')) customElements.define('tanrei-search-suggestion', TanreiSearchSuggestion);
// Its `disabled` attribute, written while it holds focus, waits until focus has left: a frame at most.
disabledWaitsWhileFocused(TanreiSearch);
// `autofocus` on it gives it focus when the page first loads too (src/primitives/autofocus.ts).
focusedAtFirst(TanreiSearch);
// The product's ARIA on the host is the input's, or the trigger's while the bar is a button; the view it opens, the
// shortcut its hint draws (SRC-37) and the disabled state are its own.
delegatesAria(TanreiSearch, { owns: ['aria-haspopup', 'aria-expanded', 'aria-controls', 'aria-keyshortcuts', 'aria-disabled'], sentence: 'SRC-54' });
if (!customElements.get('tanrei-search')) customElements.define('tanrei-search', TanreiSearch);

declare global {
  interface HTMLElementTagNameMap {
    'tanrei-search': TanreiSearch;
    'tanrei-search-suggestion': TanreiSearchSuggestion;
    'tanrei-search-result': TanreiSearchResult;
    'tanrei-search-result-group': TanreiSearchResultGroup;
  }
  interface HTMLElementEventMap {
    'tanrei-search-suggestion-update': Event;
    'tanrei-search-result-update': Event;
  }
}
