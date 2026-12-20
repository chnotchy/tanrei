// No component that measures with a resize observer writes a size inside that observer's report.
//
// A frame reports a box that changed size in an observer's callback only if it lies deeper than every box reported
// before it in that frame; a write in the report that changes the size of a box already reported, or of one above it,
// leaves that box undelivered, and the browser raises "ResizeObserver loop completed with undelivered notifications"
// (WebKit as a page error, once a page) and reports it in the next frame. It shows wherever nothing above the element
// changes size — a box of fixed size — because a page that observes its root element hides it
// (src/primitives/read-phase.ts).
//
// Each subject here measures with an observer of its own or a shared one (the snackbar, the chat composer, the dialog,
// the side sheet and the date-time picker through src/primitives/resize-watch.ts, the popover, the embedded text input
// and the size transition; the menu and the select's list through the follow loop's, src/primitives/follow.ts, which
// places a surface again in the report of its size). Each is put in a box of fixed size and changed in every way that
// has its observer report: the box's width (or the window's, for a surface in the top layer), the text it holds, the
// direction, a CSS zoom.
// A change the element hears before the frame (a property; a token written on the root, which its system watch hears)
// is laid out in a turn of its own, not in the report, so a subject also makes changes that nothing but the report
// hears: the page's rule on a part or on what the element holds (`sheet`), of a size that changes no box above what it
// changes (a label's letter spacing, not its height, where the surface around it is watched too). A subject that
// writes nothing under reduced motion is also run with its motion played (`motion`), and a change that ends a motion is
// also made while one runs (`during`). The surface a placed subject draws is an overlay, which plays its entrance as it
// is mounted with its motion played (MOT-4) and turns round when it is opened again while it leaves (MOT-2): no count of
// frames holds that motion, so what such a subject draws is read once it has ended (`enters`, `plays`), the changes
// made while it ran included, and from then on nothing it draws may change.
// Each change is made in a frame callback of its own, before that frame's layout. The probe counts the loop errors —
// none is allowed — and the frames in which anything the element draws (its host, what it holds, and what their shadow
// roots hold) changed size or place, each read in a task after the frame that drew it, at the window size that frame was
// drawn at (a reading made after the window resized, before a frame drew that size, is not one): one as it is first drawn (MOT-3),
// and at most one after each change — what the change makes is drawn whole in the frame of the change, and never put
// off to a later frame to keep the observer quiet (IMPLEMENTATION.md "Write nothing in a resize observer's report").
// A subject that places a surface against an anchor (`PLACED`, by its tag) has the surface's edges read too, in the
// same task as the boxes: its start edge from the anchor's, the room from its end edge to the window's edge and its top,
// in each frame. The edges drawn in the frame of a change must be where they settle: a frame count misses an edge a
// frame late when the frame of the change draws nothing new and the next draws it all. And the start edge must settle
// where the subject says its placement puts it (`placedStart`), or, where its placement aligns its end edge with the
// anchor's instead (a FAB menu's items), the end edge (`placedEnd`): a surface drawn at the wrong edge in the frame of a
// change, and left there, passes the comparison with where it settles. Each anchor stands away from the window's
// edges, in either direction, so that the window's margin moves no surface off the edge it is placed at. A subject that
// places a further surface against another anchor (`surfaces`: a submenu, against the menu's surface) has its edges read
// and compared the same way, and states where it settles after each change (`Settles`): beside its anchor, on which
// side and how far, or laid over it. A subject that fits its items to its room (`fit`: a toolbar) states what it settles
// at after each change (`Fitted`): its length, and how many items it shows; a frame count misses one that does not fit
// its new room at all.
// A subject that still fails is marked `known`, with what it does, and expected to fail until it is fixed.
// affected: each component — each test names in its title the components it draws.
import { type Page, expect, test } from '@playwright/test';
import { loadSpec, mountFixtures, writeRootTokens } from '../test/harness.js';
import { motionEnded } from '../test/motions.js';

/** One change, made in a frame callback before that frame's layout (`window` is the window's size, set by the test). */
interface Step {
  width?: number;
  /** The element's properties, set together. */
  props?: Record<string, unknown>;
  /** The text of the element marked `data-probe-text`, in the element or its holder. */
  text?: string;
  /**
   * The style attributes of elements in the element, by selector: what changes their size with no change of the DOM
   * that a mutation observer hears (a text size set on one of them, a token written on it).
   */
  styles?: Record<string, string>;
  /** The properties of elements in the element, by selector, set together: a submenu the product opens or closes. */
  set?: Record<string, Record<string, unknown>>;
  /**
   * Tokens written on the document's root, an empty value taking one off: what changes the size of every element that
   * reads them with no change of the DOM below the root.
   */
  root?: Record<string, string>;
  /**
   * The text of a stylesheet of the document's own (the page's rules, '' for none): what a product gives a part of the
   * element through `::part()`, which changes the part's size with no change of the element or the root.
   */
  sheet?: string;
  dir?: 'ltr' | 'rtl';
  zoom?: number;
  /**
   * The slot of the product's shadow root the element is given to (`slotted`): what changes the boxes that hold it,
   * with no change the element hears (its attributes, its children, its connection).
   */
  slot?: string;
  window?: { width: number; height: number };
  /**
   * Where each further surface of the subject (`Subject.surfaces`, by name) settles after this change and the changes
   * after it, until a step says otherwise: not a change, what the change is expected to do.
   */
  settles?: Record<string, Settles>;
  /**
   * What a subject that fits its items to its room (`Subject.fit`) settles at after this change and the changes after
   * it, until a step says otherwise: not a change, what the change is expected to do.
   */
  fits?: Fitted;
  /**
   * A change made while the motion this step starts still runs (a subject whose motion is played): in the frame
   * callback two frames after the step's, and the frames are counted from it. What it changes — the motion it cuts
   * short included — is drawn whole in its own frame.
   */
  during?: Omit<Step, 'during' | 'window' | 'settles' | 'fits'>;
  /**
   * The change plays the entrance or the exit of the surface a placed subject draws (its motion played), and its
   * `during` change, if any, the motion that turns it round: what it draws is read once the motion has ended
   * (`motionEnded()`), its frames counted and its edges compared from there, and nothing it draws then changes. The loop
   * errors are counted throughout.
   */
  plays?: boolean;
  /**
   * A change the product makes in the report of a resize observer of its own, which watches the holder from the step's
   * frame callback on: made after that frame's layout, among the frame's reports, where an element a component gives to
   * an observer no deeper than the holder is left undelivered (a menu the product opens there, which starts to follow its
   * anchor).
   */
  reported?: Omit<Step, 'during' | 'window' | 'settles' | 'fits' | 'reported'>;
}

interface Subject {
  /** What it is, and the behaviour ids of what it measures. */
  name: string;
  tag: string;
  props: Record<string, unknown>;
  /** The element's children. */
  html?: string;
  /** Further surfaces it places, each against an anchor of its own, and where each settles (`Surface`). */
  surfaces?: Surface[];
  /** What it fits to its room, and what it settles at (`Fit`). */
  fit?: Fit;
  /**
   * Known to fail in every engine, and why: the test then expects the failure (`test.fail`), and fails once the
   * subject passes, to be taken off.
   */
  known?: string;
  /** The spec it is drawn from, where the tag is not its own. */
  spec?: string;
  /** What a host is asked to show (`show()`) in the task it is connected in, and the element it draws it in. */
  show?: Record<string, unknown>;
  shown?: string;
  /** The element's own style attribute. */
  style?: string;
  /** Its motion played: the page is mounted without reduced motion. */
  motion?: boolean;
  /**
   * The surface it places enters as it is first drawn (an overlay mounted open after the document's first paint, its
   * motion played: MOT-4): what it draws as it is first drawn is read once that entrance has ended, as a step that
   * `plays` is, and nothing it draws then changes.
   */
  enters?: boolean;
  /** Markup of the holder's own, before the element (an anchor). */
  before?: string;
  /**
   * For a subject that places a surface (`PLACED`), where the surface's start edge settles as it is first drawn and
   * after each change: in drawn CSS pixels from the anchor's start edge toward the end (`Edges.start`), 0 where their
   * start edges align. The edge each change settles at is compared with it, within half a pixel.
   */
  placedStart?: number;
  /**
   * For a subject whose placement aligns the surface's end edge with the anchor's instead (a FAB menu's items, FBM-13,
   * FBM-22), where that end edge settles: in drawn CSS pixels from the anchor's end edge toward the end
   * (`Edges.toEnd`), 0 where their end edges align. Its start edge then moves with the surface's width, as its
   * placement says. A placed subject states one of the two.
   */
  placedEnd?: number;
  /**
   * The page's own resize observer watches a box of the page's around the element, as tall as the element: a product
   * that lays out by the size of what holds the element. A size the element writes in its report changes that box after
   * the frame has reported it, or after a deeper box was reported, and leaves it undelivered.
   */
  watchedAround?: boolean;
  /**
   * A product's element around the element, whose shadow root (`shadow`, its markup) lays out what it is given in
   * slots of its own, and the slot it is given to first: a step's `slot` moves it to another, which changes every box
   * that holds it below the product's element and nothing the element hears.
   */
  slotted?: { shadow: string; slot: string };
  /** The holder's direction as the element is first drawn: left to right unless it says otherwise. */
  dir?: 'ltr' | 'rtl';
  /**
   * The window's edge the holder stands at: its left unless it says otherwise. At the right, a right-to-left anchor
   * leaves its surface the window's width toward the inline end, as a left-to-right one at the left does.
   */
  edge?: 'left' | 'right';
  /** The holder's size; the element fills its width unless `fill` is false. */
  width: number;
  height: number;
  fill?: boolean;
  steps: Step[];
}

const LONG = 'Your photos were moved to the shared album, and everyone in the family can now see and comment on them.';
const SHORT = 'Moved.';
/** One line of a snackbar at its greatest width, two in a larger text. */
const MEDIUM = 'Your photos were moved to the shared album.';
/** The label size of a medium Button (the default size): written on one action, it changes that action's size alone. */
const LABEL = '--tanrei-comp-button-label-typescale-medium-font-size';
/** The label size of a Button of every size: given to Buttons whose size their host chooses. */
const labels = (size: string) => ['small', 'medium', 'large'].map((each) => `--tanrei-comp-button-label-typescale-${each}-font-size: ${size}`).join('; ');
/**
 * The label letter spacing of a Button of every size: wider labels of the same height, so that the actions turn while
 * nothing round them changes height (a surface whose height changes is reported above them, and hides a write).
 */
const tracking = (size: string) => ['small', 'medium', 'large'].map((each) => `--tanrei-comp-button-label-typescale-${each}-letter-spacing: ${size}`).join('; ');
/** The dialog's container padding, and its headline's size and line height. */
const PADDING = '--tanrei-comp-dialog-container-padding';
const HEADLINE_SIZE = '--tanrei-comp-dialog-headline-typescale-font-size';
const HEADLINE_LINE = '--tanrei-comp-dialog-headline-typescale-line-height';
/** The size and line height of the date-time picker's header value (the date or time chosen, drawn large). */
const HEADER_SIZE = '--tanrei-comp-date-time-picker-header-value-typescale-font-size';
const HEADER_LINE = '--tanrei-comp-date-time-picker-header-value-typescale-line-height';
/** The embedded text input's letter spacing: it changes the lines of its placeholder and no size of its text area. */
const ETI_TRACKING = '--tanrei-comp-embedded-text-input-input-typescale-letter-spacing';
/** Six actions of a toolbar, each a text Button with its icon. */
const TOOLBAR_ITEMS = [
  ['Archive', 'archive'],
  ['Delete', 'delete'],
  ['Mark as unread', 'mark_email_unread'],
  ['Move', 'drive_file_move'],
  ['Label', 'label'],
  ['Print', 'print'],
]
  .map(([label, glyph]) => `<tanrei-button variant="text" label="${label}"><span slot="icon">${glyph}</span></tanrei-button>`)
  .join('');
/** A product's two places for a toolbar, one above the other: a box at the start, half as wide as the other. */
const TOOLBAR_SLOTS = '<div style="display: flex; flex-direction: column; align-items: flex-start"><div style="inline-size: 50%"><slot name="start"></slot></div><div style="inline-size: 100%"><slot name="end"></slot></div></div>';
const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty';
/** Changes every subject in a box goes through: narrower and wider, its text, the direction and a zoom. */
const boxSteps = (wide: number, narrow: number, text: (long: boolean) => Step): Step[] => [
  { width: narrow },
  { width: wide },
  { width: Math.round((wide + narrow) / 2) },
  { width: narrow },
  text(false),
  { width: wide },
  text(true),
  { width: narrow },
  { dir: 'rtl' },
  { width: wide },
  { width: narrow },
  { dir: 'ltr' },
  { zoom: 1.5 },
  { width: wide },
  { zoom: 1 },
  { width: narrow },
  { width: wide },
];

/**
 * A surface placed against an anchor, each found from the holder by selectors joined by ` >>> `: every selector after
 * the first is looked up in the shadow root of the element the one before it found.
 */
interface Placed {
  anchor: string;
  surface: string;
  /** Whether a subject of the tag places its surface at all (a date-time picker inline or modal has no anchor). */
  when?: (subject: Subject) => boolean;
}

/**
 * The subjects that place a surface against an anchor, by their tag: every subject of the tag, the ones to come
 * included, has the edges of its surface read in each frame (`Edges`), and those drawn in the frame of a change must be
 * where they settle. A frame count misses an edge a frame late when the frame of the change draws nothing new and the
 * next one draws it all, or when the edge is the only thing late. Every such subject states where the start edge
 * settles (`placedStart`), or the end edge where its placement aligns that one (`placedEnd`), which that comparison
 * cannot see: an edge drawn wrong from the frame of a change on.
 */
const PLACED: Record<string, Placed> = {
  // MNU-2, MNU-32.
  'tanrei-menu': { anchor: '#probe-anchor', surface: 'tanrei-menu >>> .surface' },
  // POP-30, POP-34.
  'tanrei-popover': { anchor: '#probe-anchor', surface: 'tanrei-popover >>> [part~="container"]' },
  // SEL-24, SEL-55, SEL-56: the list, against the field's container.
  'tanrei-select': { anchor: 'tanrei-select >>> [part~="container"]', surface: 'tanrei-select >>> .list' },
  // TIP-9, TIP-20, TIP-22: the bubble, against the element it wraps.
  'tanrei-tooltip': { anchor: 'tanrei-tooltip > *', surface: 'tanrei-tooltip >>> [part~="container"]' },
  // SRC-7, SRC-31: the view, under the bar.
  'tanrei-search': { anchor: 'tanrei-search >>> .bar', surface: 'tanrei-search >>> .view' },
  // FBM-13, FBM-22: the list, against the toggle.
  'tanrei-fab-menu': { anchor: 'tanrei-fab-menu >>> #toggle', surface: 'tanrei-fab-menu >>> #list' },
  // DTM-2, DTM-41: docked, below its anchor.
  'tanrei-date-time-picker': {
    anchor: '#probe-anchor',
    surface: 'tanrei-date-time-picker >>> [part~="container"]',
    when: ({ props }) => props.presentation === 'docked' && !props.inline,
  },
};

/**
 * A further surface a placed subject (`PLACED`) draws against an anchor of its own (a submenu's, against the surface it
 * opened from), each found from the holder as `Placed`'s are. Its edges and its anchor's are read in the same frames as
 * the placed surface's (`Span`): those drawn in the frame of a change must be where they settle, and they must settle
 * where `first` says as it is first drawn, and after each change where the last step that states it (`Step.settles`,
 * by `name`) says.
 */
interface Surface extends Omit<Placed, 'when'> {
  name: string;
  first: Settles;
}

/**
 * Where a further surface settles against its anchor, along the inline axis in its own direction, each length in drawn
 * CSS pixels within half a pixel, and `block` from the anchor's top to its top:
 * - `beside`: wholly past the anchor's end edge (`end`) or before its start edge (`start`), `gap` between the two;
 * - `over`: laid over the anchor toward that side of it, as far as the window's `margin` on that side allows, the part
 *   of the anchor it leaves `uncovered` on the other;
 * - `null`: not drawn (a surface not yet opened);
 * - `leaving`: closed by the change, and from then until a step opens it again: on its way out it is still drawn, for
 *   a time no count of frames holds (under reduced motion its exit is a cross-fade, which outlasts the frames of one
 *   change in Chromium, and of two in harsh mode, which plays Chromium's motion slower), so it is neither compared nor
 *   held to its first frame.
 */
type Settles =
  | { beside: 'start' | 'end'; gap: number; block: number }
  | { over: 'start' | 'end'; uncovered: number; margin: number; block: number }
  | null
  | 'leaving';

/**
 * A subject that fits its items to the room it is given (a toolbar: TBR-18, TBR-19), and what it settles at as it is
 * first drawn (`first`) and after each change (`Step.fits`). Read in each frame with the boxes, in the same task: what
 * is drawn in the last frame of a change must be what the subject says. A frame count misses a toolbar that does not
 * fit its new room at all — drawn whole in the frame of the change, as it was before it.
 */
interface Fit {
  /** The box whose length is read, found from the holder as `Placed`'s are. */
  box: string;
  first: Fitted;
}

/**
 * What a `Fit` settles at: the box's width in drawn CSS pixels, within half a pixel, and how many of the element's
 * children are drawn — the others hidden in its overflow menu.
 */
interface Fitted {
  length: number;
  shown: number;
}

const placedOf = (subject: Subject): Placed | undefined => {
  const placed = PLACED[subject.tag];
  return placed && (placed.when?.(subject) ?? true) ? placed : undefined;
};

/**
 * A menu's submenu, against the menu's surface (`Surface`), and where it settles as measured in every engine
 * (`Settles`): beside the menu, `comp.menu.submenu.offset` (4) from it, with its first row level with its item's, the
 * menu's second row — its top 36 below the menu's (MNU-46); under a zoom of 1.5, both 1.5 times as long. Laid over it where
 * neither side has the room, as far toward the side with more as the window's margin (`comp.menu.surface.viewport-margin`,
 * 8) allows, `sys.target.touch` (36) of the menu left uncovered on the other side (MNU-47).
 */
const SUBMENU = {
  anchor: 'tanrei-menu >>> .surface',
  surface: 'tanrei-menu > tanrei-submenu >>> .surface',
  end: { beside: 'end', gap: 4, block: 36 } satisfies Settles,
  start: { beside: 'start', gap: 4, block: 36 } satisfies Settles,
  zoomed: { end: { beside: 'end', gap: 6, block: 54 } satisfies Settles, start: { beside: 'start', gap: 6, block: 54 } satisfies Settles },
  overEnd: { over: 'end', uncovered: 36, margin: 8, block: 36 } satisfies Settles,
  overStart: { over: 'start', uncovered: 36, margin: 8, block: 36 } satisfies Settles,
};

const SUBJECTS: Subject[] = [
  {
    name: 'snackbar, with its button controls (SNK-16, SNK-23, SNK-25)',
    tag: 'tanrei-snackbar',
    props: { message: LONG, title: 'Album updated', action: 'Undo', closable: true, closeLabel: 'Close', expandLabel: 'Show more' },
    width: 600,
    height: 400,
    steps: [
      ...boxSteps(600, 220, (long) => ({ props: { message: long ? LONG : SHORT } })),
      // The page's rule on the message's part changes the text alone, with nothing to hear it but the report of the
      // text, which turns the action onto its own row and makes the message expandable.
      { props: { message: MEDIUM } },
      { sheet: 'tanrei-snackbar::part(supporting-text) { font-size: 28px; line-height: 36px }' },
      { sheet: '' },
      { sheet: 'tanrei-snackbar::part(supporting-text) { letter-spacing: 6px }' },
      { sheet: 'tanrei-snackbar::part(supporting-text) { font-size: 40px; line-height: 48px }' },
      { sheet: '' },
    ],
  },
  {
    name: 'snackbar, shown by a snackbar-host, with its button controls (SNK-13, SNK-16, SNK-23, SNK-25)',
    tag: 'tanrei-snackbar-host',
    spec: 'snackbar',
    props: {},
    show: { message: LONG, title: 'Album updated', action: 'Undo', closable: true, closeLabel: 'Close', expandLabel: 'Show more', duration: 'indefinite' },
    shown: 'tanrei-snackbar',
    width: 400,
    height: 100,
    steps: [
      { window: { width: 600, height: 720 } },
      { window: { width: 360, height: 640 } },
      { window: { width: 1280, height: 720 } },
      { window: { width: 420, height: 300 } },
      { dir: 'rtl' },
      { window: { width: 900, height: 500 } },
      { window: { width: 320, height: 640 } },
      { dir: 'ltr' },
      { window: { width: 1280, height: 720 } },
      { zoom: 1.5 },
      { window: { width: 360, height: 640 } },
      { zoom: 1 },
      // The page's rule on the message's part, heard by the report of the text alone (as above).
      { window: { width: 1280, height: 720 } },
      { sheet: 'tanrei-snackbar::part(supporting-text) { font-size: 32px; line-height: 40px }' },
      { sheet: '' },
      { sheet: 'tanrei-snackbar::part(supporting-text) { letter-spacing: 12px }' },
      { sheet: '' },
    ],
  },
  {
    name: 'chat-composer, with its embedded-text-input, file-picker and button parts (CCM-4, CCM-41, ETI-22)',
    tag: 'tanrei-chat-composer',
    props: { label: 'Message', sendLabel: 'Send', attachments: 'own', attachLabel: 'Attach', value: 'Hello' },
    html: '<tanrei-button slot="leading" variant="text">Ask a question about the photos</tanrei-button>',
    // Drawn first too narrow for the inline layout: the first frame is already stacked.
    width: 200,
    height: 400,
    steps: [
      ...boxSteps(640, 200, (long) => ({ props: { value: long ? WORDS : 'Hi' } })),
      // Empty, the typing area is as tall as its placeholder's lines (ETI-22), which the embedded text input measures
      // and writes in its own reports; the width turns the layout too (CCM-4).
      { props: { value: '', placeholder: LONG } },
      { width: 200 },
      { width: 640 },
      { width: 420 },
      { width: 200 },
      { dir: 'rtl' },
      { width: 640 },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { width: 200 },
      { zoom: 1 },
      { width: 640 },
      // A letter spacing of the typing area's tokens, on this instance or on the root, changes the placeholder's lines
      // and no other size: the embedded text input writes its height in the report of its placeholder's copy, below the
      // typing area the chat composer watches, inline (640) and stacked (420).
      { sheet: 'tanrei-chat-composer { --tanrei-comp-embedded-text-input-input-typescale-letter-spacing: 4px }' },
      { width: 420 },
      { sheet: '' },
      { root: { '--tanrei-comp-embedded-text-input-input-typescale-letter-spacing': '4px' } },
      { width: 640 },
      { root: { '--tanrei-comp-embedded-text-input-input-typescale-letter-spacing': '' } },
      // The product's rule on the input part it exports.
      { sheet: 'tanrei-chat-composer::part(input-input) { letter-spacing: 4px }' },
      { width: 420 },
      { sheet: '' },
      { props: { value: WORDS } },
      { width: 640 },
    ],
  },
  {
    // A box of the page's around it, as tall as it, is watched by the page: the layout turns between inline (640) and
    // stacked (300, and 420 for the leading action beside the typing area) in both directions, in either direction
    // of the text, and the capsule's height that the turn changes must not change that box after the frame has
    // reported it (CCM-4: the turn is drawn in the frame of the width's change).
    name: 'chat-composer, whose layout turns between inline and stacked, in a box the page watches (CCM-3, CCM-4)',
    tag: 'tanrei-chat-composer',
    props: { label: 'Message', sendLabel: 'Send', attachments: 'own', attachLabel: 'Attach', value: 'Hello' },
    html: '<tanrei-button slot="leading" variant="text">Ask a question about the photos</tanrei-button>',
    watchedAround: true,
    width: 640,
    height: 400,
    steps: [
      { width: 300 },
      { width: 420 },
      { width: 640 },
      { width: 300 },
      { width: 640 },
      { width: 420 },
      { dir: 'rtl' },
      { width: 640 },
      { width: 300 },
      { width: 640 },
      { width: 420 },
      { width: 640 },
      { dir: 'ltr' },
      { props: { value: WORDS } },
      { width: 300 },
      { width: 640 },
    ],
  },
  {
    // As wide as its content, in a box the page watches: the line's widths it writes (CCM-1) set the composer's own
    // width, which changes when its placeholder, its parts or its layout do, and the box's width then turns its layout.
    // The changes of the box's width, the direction and the placeholder are drawn with no loop error; the others are
    // not yet.
    name: 'chat-composer, as wide as its parts, whose placeholder, parts and layout change, in a box the page watches (CCM-1, CCM-3, CCM-4)',
    tag: 'tanrei-chat-composer',
    known:
      'the line is the query container of its layout and has no width of its own, so the element writes the widths of the line\'s parts as it measures them (`extentOf()`), in the report of the sizes that changed them where it cannot know them before: as the composer is first drawn, when a part is drawn anew (the counter shown, the attach button moved by a layout given) and when a zoom changes their widths. Where the composer is as wide as its content that write changes its width, and the box round it, after the frame has reported them (a placeholder changed is measured in the turn of the change, and passes). Drawn from widths it knows before the frame, it would pass',
    props: { label: 'Message', sendLabel: 'Send', attachments: 'own', attachLabel: 'Attach', placeholder: 'Write a message' },
    html: '<tanrei-button slot="leading" variant="text">Ask a question about the photos</tanrei-button>',
    watchedAround: true,
    width: 900,
    height: 400,
    fill: false,
    steps: [
      { props: { placeholder: 'Write what you want every member of the planning group to read' } },
      { width: 400 },
      { width: 900 },
      { props: { placeholder: 'Write' } },
      { props: { layout: 'stacked' } },
      { props: { placeholder: 'Write what you want every member of the planning group to read' } },
      { props: { layout: 'inline' } },
      { dir: 'rtl' },
      { props: { counter: true, maxLength: 2000, value: 'Hello' } },
      { width: 300 },
      { props: { placeholder: '' } },
      { width: 900 },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { zoom: 1 },
    ],
  },
  {
    name: 'dialog, with button actions, through the shared resize watch (DLG-7, DLG-10, DLG-12)',
    tag: 'tanrei-dialog',
    props: { open: true, headline: 'Empty the trash?' },
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Empty the trash now</tanrei-button>`,
    width: 640,
    height: 480,
    steps: [
      { props: { width: 'small' } },
      { props: { width: 'large' } },
      { text: SHORT },
      { props: { width: 'small' } },
      { text: `${LONG} ${LONG} ${LONG} ${LONG}` },
      { window: { width: 360, height: 640 } },
      { window: { width: 1280, height: 720 } },
      { window: { width: 600, height: 300 } },
      { props: { width: 'content' } },
      { window: { width: 700, height: 400 } },
      { window: { width: 460, height: 260 } },
      { window: { width: 640, height: 200 } },
      { window: { width: 420, height: 720 } },
      { dir: 'rtl' },
      { props: { width: 'medium' } },
      { dir: 'ltr' },
      { window: { width: 1280, height: 720 } },
      { props: { width: 'content' } },
      // The page's rule on the actions changes their labels alone, with nothing to hear it but the report of the labels:
      // as wide as its actions, the dialog grows with them (DLG-7); at a width of its own, they turn to a column (DLG-10).
      { sheet: `tanrei-dialog > tanrei-button { ${labels('24px')} }` },
      { sheet: '' },
      { props: { width: 'small' } },
      { sheet: `tanrei-dialog > tanrei-button { ${labels('24px')} }` },
      { sheet: `tanrei-dialog > tanrei-button { ${labels('12px')} }` },
      { sheet: `tanrei-dialog > tanrei-button { ${labels('32px')} }` },
      { sheet: '' },
    ],
  },
  {
    // As wide as its actions' row with the container's padding (DLG-7), which the dialog measures by two probes and
    // writes as `--_container-padding-*`, read by its min-width: a padding the product gives the container moves from
    // one side to the other (only the probes change size), and changes on one side or both (the probes and the dialog).
    name: 'dialog, as wide as its button actions, whose container padding the product changes (DLG-7, DLG-10)',
    tag: 'tanrei-dialog',
    props: { open: true, headline: 'Empty the trash?' },
    html: `<p data-probe-text>${SHORT}</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Empty the trash now</tanrei-button>`,
    width: 640,
    height: 480,
    steps: [
      { sheet: 'tanrei-dialog::part(container) { padding-inline: 16px 32px }' },
      { sheet: 'tanrei-dialog::part(container) { padding-inline: 40px 8px }' },
      { sheet: '' },
      { sheet: 'tanrei-dialog::part(container) { padding-inline-start: 12px }' },
      { sheet: 'tanrei-dialog::part(container) { padding-inline-start: 40px }' },
      { sheet: '' },
      { root: { [PADDING]: '12px' } },
      { root: { [PADDING]: '40px' } },
      { root: { [PADDING]: '' } },
    ],
  },
  {
    // At the window's height, the supporting text scrolled (DLG-11): a headline drawn larger leaves the scrolled part
    // less room than a line, and everything scrolls together (DLG-12, `whole`), and back.
    name: 'dialog, at the window’s height, whose headline grows until its scrolled part has no room (DLG-11, DLG-12)',
    tag: 'tanrei-dialog',
    props: { open: true, headline: 'Empty the trash?' },
    html: `<p data-probe-text>${LONG} ${LONG} ${LONG} ${LONG}</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Empty</tanrei-button>`,
    width: 640,
    height: 480,
    steps: [
      { window: { width: 800, height: 320 } },
      { root: { [HEADLINE_SIZE]: '48px', [HEADLINE_LINE]: '56px' } },
      { root: { [HEADLINE_SIZE]: '', [HEADLINE_LINE]: '' } },
      { root: { [HEADLINE_SIZE]: '72px', [HEADLINE_LINE]: '80px' } },
      { root: { [HEADLINE_SIZE]: '28px', [HEADLINE_LINE]: '36px' } },
      { root: { [HEADLINE_SIZE]: '', [HEADLINE_LINE]: '' } },
    ],
  },
  {
    name: 'side-sheet, standard, with button actions, through the shared resize watch (SSH-1, SSH-11, SSH-14)',
    tag: 'tanrei-side-sheet',
    props: { open: true, headline: 'Filters for the photos in the shared album', closeLabel: 'Close' },
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" confirming>Apply the filters</tanrei-button><tanrei-button slot="actions">Reset</tanrei-button>`,
    width: 640,
    height: 400,
    fill: false,
    steps: [
      { text: SHORT },
      { text: `${LONG} ${LONG} ${LONG} ${LONG} ${LONG}` },
      { width: 300 },
      { width: 640 },
      { dir: 'rtl' },
      { text: SHORT },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { text: LONG },
      { zoom: 1 },
      // The page's rule on the actions changes their labels alone, heard by the report of the labels: they turn to a
      // column and back (SSH-11).
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('24px')} }` },
      { sheet: '' },
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('32px')} }` },
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('12px')} }` },
      { sheet: '' },
    ],
  },
  {
    name: 'side-sheet, modal, with button actions, through the shared resize watch (SSH-11, SSH-14)',
    tag: 'tanrei-side-sheet',
    props: { variant: 'modal', open: true, headline: 'Filters for the photos in the shared album', closeLabel: 'Close' },
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" confirming>Apply the filters</tanrei-button><tanrei-button slot="actions">Reset</tanrei-button>`,
    width: 640,
    height: 400,
    steps: [
      { window: { width: 800, height: 300 } },
      { text: `${LONG} ${LONG} ${LONG} ${LONG} ${LONG}` },
      { window: { width: 1280, height: 720 } },
      { window: { width: 360, height: 640 } },
      { window: { width: 300, height: 200 } },
      { text: SHORT },
      { dir: 'rtl' },
      { window: { width: 1280, height: 720 } },
      { dir: 'ltr' },
      // The page's rule on the actions, heard by the report of the labels alone (as above).
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('24px')} }` },
      { sheet: '' },
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('32px')} }` },
      { sheet: `tanrei-side-sheet > tanrei-button { ${labels('12px')} }` },
      { sheet: '' },
    ],
  },
  {
    // As wide as its anchor (POP-7), which is as wide as the holder less 40px on each side: the anchor's edges stand away
    // from the window's, so the window's margin holds neither edge of the container, in either direction.
    name: 'popover, with a button anchor and button actions, whose labels the page restyles, in either direction (POP-7, POP-15, POP-30, POP-33, POP-34)',
    tag: 'tanrei-popover',
    props: { open: true, headline: 'Storage', anchor: 'probe-anchor', width: 'anchor', closable: true, closeLabel: 'Close' },
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Manage the storage</tanrei-button>`,
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 40px; inline-size: calc(100% - 80px)">Storage</tanrei-button>',
    placedStart: 0,
    width: 560,
    height: 120,
    steps: [
      { width: 320 },
      { width: 560 },
      { text: SHORT },
      { width: 280 },
      { text: LONG },
      { width: 440 },
      { dir: 'rtl' },
      { width: 300 },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { width: 560 },
      { zoom: 1 },
      { window: { width: 900, height: 500 } },
      { window: { width: 1280, height: 720 } },
      // The page's rule on the actions changes their labels alone, heard by the report of the labels: at the anchor's
      // width, they turn to a column and back (POP-15).
      { sheet: `tanrei-popover > tanrei-button { ${tracking('4px')} }` },
      { sheet: '' },
      { width: 380 },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('2px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('6px')} }` },
      { sheet: '' },
      // Right to left, the container's start edge stands at the anchor's right edge (POP-34): the actions turn in the
      // report of the labels, and the direction flips while the popover is shown (POP-33).
      { dir: 'rtl' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('6px')} }` },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { sheet: '' },
      { dir: 'ltr' },
    ],
  },
  {
    // Its actions a column (fill: the longer label does not fit half the row), the container as wide as the actions in
    // one row: the content and an action wider in the same frame — the container's width and the actions' own.
    name: 'popover, as wide as its content, whose content and one button action change size in the same frame, in either direction (POP-7, POP-15, POP-30, POP-34)',
    tag: 'tanrei-popover',
    props: { open: true, headline: 'Storage', anchor: 'probe-anchor' },
    html: `<p data-probe-text>Moved to the shared album.</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming data-probe-action>Manage</tanrei-button>`,
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 200px">Storage</tanrei-button>',
    placedStart: 0,
    width: 720,
    height: 120,
    steps: [
      { styles: { '[data-probe-text]': 'font-size: 15px', '[data-probe-action]': `${LABEL}: 22px` } },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      { styles: { '[data-probe-text]': 'font-size: 16px', '[data-probe-action]': `${LABEL}: 24px` } },
      { styles: { '[data-probe-text]': 'font-size: 15px', '[data-probe-action]': `${LABEL}: 18px` } },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      { styles: { '[data-probe-text]': 'font-size: 15px', '[data-probe-action]': 'min-inline-size: 140px' } },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      { styles: { '[data-probe-text]': 'font-size: 16px', '[data-probe-action]': 'min-inline-size: 180px' } },
      { styles: { '[data-probe-text]': 'letter-spacing: 1px', '[data-probe-action]': 'letter-spacing: 2px' } },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      // Right to left, the container's start edge stands at the anchor's right edge (POP-34): the container's width
      // changes, and its start edge stays where the anchor's is.
      { dir: 'rtl' },
      { styles: { '[data-probe-text]': 'font-size: 15px', '[data-probe-action]': `${LABEL}: 22px` } },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      { styles: { '[data-probe-text]': 'font-size: 16px', '[data-probe-action]': 'min-inline-size: 180px' } },
      { styles: { '[data-probe-text]': 'letter-spacing: 1px', '[data-probe-action]': 'letter-spacing: 2px' } },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { styles: { '[data-probe-text]': '', '[data-probe-action]': '' } },
      { dir: 'ltr' },
    ],
  },
  {
    // Its actions a column: one action's own width changes, and nothing else — the container follows it (POP-7) in the
    // frame of the change, as is a change that turns the actions (popover.ts, `arrangeAs`).
    name: 'popover, as wide as its content, one of whose button actions changes size alone, in either direction (POP-7, POP-15, POP-34)',
    tag: 'tanrei-popover',
    props: { open: true, headline: 'Storage', anchor: 'probe-anchor' },
    html: `<p data-probe-text>Moved.</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming data-probe-action>Manage</tanrei-button>`,
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 200px">Storage</tanrei-button>',
    placedStart: 0,
    width: 720,
    height: 120,
    steps: [
      { styles: { '[data-probe-action]': `${LABEL}: 22px` } },
      { styles: { '[data-probe-action]': '' } },
      { styles: { '[data-probe-action]': `${LABEL}: 28px` } },
      { styles: { '[data-probe-action]': `${LABEL}: 18px` } },
      { styles: { '[data-probe-action]': '' } },
      // Right to left (POP-34): the container's width follows the action's, and the page's rule on the actions changes
      // their labels alone, heard by the report of the labels — its start edge stays where the anchor's is.
      { dir: 'rtl' },
      { styles: { '[data-probe-action]': `${LABEL}: 22px` } },
      { styles: { '[data-probe-action]': '' } },
      { styles: { '[data-probe-action]': `${LABEL}: 28px` } },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { styles: { '[data-probe-action]': '' } },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('8px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('2px')} }` },
      { sheet: '' },
      { dir: 'ltr' },
    ],
  },
  {
    // Its content holds the container at its greatest width, so a change of the actions alone changes no width above
    // them: written on the root, the label size turns the actions (fill: the longer label outgrows its half of the row)
    // to a column and back, and nothing but the actions reports it. The anchor reads no Button token.
    name: 'popover, as wide as it may be, whose button actions change size alone for a token written on the root or a rule of the page, in either direction (POP-7, POP-15, POP-34)',
    tag: 'tanrei-popover',
    props: { open: true, headline: 'Storage', anchor: 'probe-anchor' },
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Manage the storage</tanrei-button>`,
    before: '<button id="probe-anchor" style="margin-inline-start: 200px">Storage</button>',
    placedStart: 0,
    width: 720,
    height: 120,
    steps: [
      { root: { [LABEL]: '20px' } },
      { root: { [LABEL]: '' } },
      { root: { [LABEL]: '24px' } },
      { root: { [LABEL]: '15px' } },
      { root: { [LABEL]: '' } },
      // A token written on the root re-renders the popover (the system watch hears the root's style), so it turns the
      // actions in a turn of its own; the page's rule on the actions changes their labels alone, with nothing to hear it
      // but the report of the labels, so it turns them in that report.
      { sheet: `tanrei-popover > tanrei-button { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('8px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('1px')} }` },
      { sheet: '' },
      // Right to left, the same (POP-34).
      { dir: 'rtl' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${tracking('8px')} }` },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { sheet: '' },
      { dir: 'ltr' },
    ],
  },
  {
    // The same, its actions at their own widths (end, a system's choice): a column is as wide as its widest action, so
    // the label size written on the root changes the column's width, and turns the actions to a row and back.
    name: 'popover, as wide as it may be, whose button actions at their own widths change size alone for a token written on the root or a rule of the page, in either direction (POP-7, POP-15, POP-34)',
    tag: 'tanrei-popover',
    props: { open: true, headline: 'Storage', anchor: 'probe-anchor' },
    style: '--tanrei-comp-popover-actions-arrangement: end',
    html: `<p data-probe-text>${LONG}</p><tanrei-button slot="actions" dismissive>Keep them where they are</tanrei-button><tanrei-button slot="actions" confirming>Manage the storage</tanrei-button>`,
    before: '<button id="probe-anchor" style="margin-inline-start: 200px">Storage</button>',
    placedStart: 0,
    width: 720,
    height: 120,
    steps: [
      { root: { [LABEL]: '16px' } },
      { root: { [LABEL]: '18px' } },
      { root: { [LABEL]: '' } },
      { root: { [LABEL]: '12px' } },
      { root: { [LABEL]: '17px' } },
      { root: { [LABEL]: '' } },
      // The page's rule on the actions, heard by the report of the labels alone (as above).
      { sheet: `tanrei-popover > tanrei-button { ${labels('16px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${labels('18px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${labels('12px')} }` },
      // Straight back to a column from 12px: the widest action is read in Gecko a rounding error short of its width
      // (layout-scale.ts, `writtenWidth`), and the column written as read would wrap its label for a frame.
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${labels('12px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${labels('17px')} }` },
      { sheet: '' },
      // Right to left, the same (POP-34).
      { dir: 'rtl' },
      { sheet: `tanrei-popover > tanrei-button { ${labels('16px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${labels('18px')} }` },
      { sheet: '' },
      { sheet: `tanrei-popover > tanrei-button { ${labels('12px')} }` },
      { sheet: `tanrei-popover > tanrei-button { ${labels('17px')} }` },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { sheet: '' },
      { dir: 'ltr' },
    ],
  },
  {
    // Below an anchor away from the window's edges, as wide as its items: the page's rule on the items' labels changes
    // their width alone, and the surface's with them. Right to left, the surface's start edge stands at the anchor's
    // right edge (MNU-2) and stays there as its width changes; the direction also flips while it is shown (MNU-32).
    name: 'menu, below its anchor, whose items the page restyles, in either direction (MNU-2, MNU-32)',
    tag: 'tanrei-menu',
    props: { open: true, anchor: 'probe-anchor', label: 'Edit' },
    html: '<tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-menu-item label="Copy"></tanrei-menu-item><tanrei-menu-item label="Paste without formatting"></tanrei-menu-item>',
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 200px">Edit</tanrei-button>',
    placedStart: 0,
    width: 640,
    height: 120,
    fill: false,
    steps: [
      { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { dir: 'rtl' },
      { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 6px }' },
      { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 1px }' },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { sheet: '' },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { dir: 'rtl' },
      { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { dir: 'ltr' },
      { zoom: 1 },
    ],
  },
  {
    // A menu the product opens in the report of its own resize observer (MNU-1, MNU-2): it starts to follow its anchor
    // there, and gives the root element and what it follows to its observer in the next frame callback, never in the
    // report. In a product's element, which the subject is, so that the menu is closed as it is first drawn.
    name: 'menu, below its anchor, which the product opens in its own resize observer’s report (MNU-1, MNU-2, MNU-32)',
    tag: 'div',
    spec: 'menu',
    props: {},
    html: '<tanrei-menu anchor="probe-anchor" label="Edit"><tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-menu-item label="Copy"></tanrei-menu-item><tanrei-menu-item label="Paste without formatting"></tanrei-menu-item></tanrei-menu>',
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 25%">Edit</tanrei-button>',
    width: 640,
    height: 120,
    fill: false,
    steps: [{ reported: { set: { 'tanrei-menu': { open: true } } } }, { width: 480 }, { dir: 'rtl' }, { sheet: 'tanrei-menu-item::part(label) { letter-spacing: 2px }' }, { dir: 'ltr' }],
  },
  {
    // Its list, placed through the same anchored surface as a popover (SEL-24), wider than the field for the page's rule
    // on the options' labels: right to left, its start edge stands at the field's right edge and stays there (SEL-55,
    // SEL-56).
    name: 'select, open, whose options the page restyles, in either direction (SEL-24, SEL-55, SEL-56)',
    tag: 'tanrei-select',
    props: { open: true, label: 'Country', value: 'jp' },
    html: '<tanrei-option label="Canada" value="ca"></tanrei-option><tanrei-option label="Japan" value="jp"></tanrei-option><tanrei-option label="New Zealand" value="nz"></tanrei-option>',
    style: 'margin-inline-start: 200px; inline-size: 160px',
    placedStart: 0,
    width: 640,
    height: 120,
    fill: false,
    steps: [
      { sheet: 'tanrei-select::part(option-label) { letter-spacing: 4px }' },
      { sheet: '' },
      { dir: 'rtl' },
      { sheet: 'tanrei-select::part(option-label) { letter-spacing: 4px }' },
      { sheet: '' },
      { sheet: 'tanrei-select::part(option-label) { letter-spacing: 10px }' },
      { sheet: 'tanrei-select::part(option-label) { letter-spacing: 2px }' },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { sheet: '' },
      { dir: 'ltr' },
    ],
  },
  {
    // Below the start of the element it wraps (TIP-22), away from the window's edges. The tooltip writes its container's
    // `left`, so right to left — its start edge at the element's right edge (TIP-20) — a container that changes width
    // must be placed again in the frame of the change: its text, a property, and the page's rule on its text, heard by
    // nothing but the report of the container, change its width; the box's width moves the element, right to left, and
    // the container with it (TIP-9). The direction also flips while it is shown (TIP-19).
    name: 'tooltip, below the start of the element it wraps, whose text changes width, in either direction (TIP-9, TIP-19, TIP-20, TIP-22)',
    tag: 'tanrei-tooltip',
    props: { text: 'Move to trash', placement: 'bottom-start', open: true },
    html: '<tanrei-button variant="outlined" style="margin-inline-start: 200px">Delete</tanrei-button>',
    placedStart: 0,
    width: 640,
    height: 120,
    fill: false,
    steps: [
      { props: { text: 'Move the selected files to the trash' } },
      { props: { text: 'Move to trash' } },
      { dir: 'rtl' },
      { props: { text: 'Move the selected files to the trash' } },
      { props: { text: 'Move to trash' } },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 2px }' },
      { sheet: '' },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 6px }' },
      { width: 520 },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 1px }' },
      { width: 640 },
      { sheet: '' },
      { dir: 'ltr' },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 2px }' },
      { sheet: '' },
      { zoom: 1.5 },
      { dir: 'rtl' },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 2px }' },
      { width: 560 },
      { sheet: '' },
      { dir: 'ltr' },
      { zoom: 1 },
      { width: 640 },
    ],
  },
  {
    // Its view under the bar, as wide as the bar and aligned with it (SRC-7), away from the window's edges. The search
    // writes the view's width from the bar's box and its start edge from the bar's — its `left`, or right to left its
    // `right` — so the bar's edges moving with the box's width have the view placed and sized again in the frame of the
    // change. The direction also flips while the view is shown (SRC-31). The page's rule on the view's part narrows it
    // (`max-inline-size`), heard by nothing but the report of the view: its start edge stays on the bar's, right to left
    // its right edge, which a `left` written for a view as wide as the bar would not keep.
    name: 'search, docked, its view under a bar whose width changes, narrowed by the page, in either direction (SRC-7, SRC-31)',
    tag: 'tanrei-search',
    props: { label: 'Search mail', placeholder: 'Search mail', value: 'inv', expanded: true, clearLabel: 'Clear search' },
    html: '<tanrei-search-suggestion value="invoices" headline="invoices"></tanrei-search-suggestion><tanrei-search-suggestion value="invoice template" headline="invoice template"></tanrei-search-suggestion>',
    style: 'margin-inline-start: 40px; inline-size: calc(100% - 80px)',
    placedStart: 0,
    width: 560,
    height: 120,
    steps: [
      { width: 400 },
      { width: 560 },
      { dir: 'rtl' },
      { width: 400 },
      { width: 640 },
      { width: 480 },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { zoom: 1.5 },
      { width: 400 },
      { width: 560 },
      { dir: 'ltr' },
      { zoom: 1 },
      { window: { width: 900, height: 500 } },
      { dir: 'rtl' },
      { width: 400 },
      { window: { width: 1280, height: 720 } },
      { width: 560 },
      { dir: 'ltr' },
      { sheet: 'tanrei-search::part(view) { max-inline-size: 280px }' },
      { dir: 'rtl' },
      { width: 640 },
      { sheet: 'tanrei-search::part(view) { max-inline-size: 320px }' },
      { zoom: 1.5 },
      { width: 400 },
      { sheet: '' },
      { sheet: 'tanrei-search::part(view) { max-inline-size: 280px }' },
      { zoom: 1 },
      { dir: 'ltr' },
      { sheet: '' },
    ],
  },
  {
    // Its items above the toggle, every item's end edge on the toggle's (FBM-13): right to left, its left edge
    // (FBM-22), which is the edge the FAB menu writes (`left`), so its start edge moves with the list's width, as its
    // placement says, and its end edge stays. The page's rule on the items' labels changes their width alone, heard by
    // nothing but the report of the list; the box's width moves the toggle, right to left, and the list with it.
    name: 'FAB menu, open, its items above the toggle, whose labels the page restyles, in either direction (FBM-13, FBM-22)',
    tag: 'tanrei-fab-menu',
    props: { open: true, label: 'Create' },
    html: '<span slot="icon">add</span><tanrei-fab-menu-item label="Document" icon="description"></tanrei-fab-menu-item><tanrei-fab-menu-item label="Folder" icon="create_new_folder"></tanrei-fab-menu-item><tanrei-fab-menu-item label="Upload" icon="upload"></tanrei-fab-menu-item>',
    style: 'margin-block-start: 280px; margin-inline-start: 240px',
    placedEnd: 0,
    width: 640,
    height: 360,
    fill: false,
    steps: [
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { dir: 'rtl' },
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 6px }' },
      { width: 520 },
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 1px }' },
      { width: 640 },
      { sheet: '' },
      { dir: 'ltr' },
      { dir: 'rtl' },
      { zoom: 1.5 },
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 2px }' },
      { width: 560 },
      { sheet: '' },
      { dir: 'ltr' },
      { zoom: 1 },
      { width: 640 },
    ],
  },
  {
    // The same tooltip, its motion played: it enters as it is mounted (TIP-15, MOT-4). Shown, a change of its text, of
    // the page's rule on its text, of the box's width or of the direction is drawn whole in the frame of the change, with
    // no motion of its own (TIP-19). Closed by the product, it is opened again while it leaves and turns round from where
    // it got to (TIP-29) — with its text, the box's width, the direction or the zoom changed in the same frame — and
    // settles placed for them.
    name: 'tooltip, its motion played, below the start of the element it wraps, whose text changes width, opened again while it leaves, in either direction (TIP-9, TIP-15, TIP-19, TIP-20, TIP-29)',
    tag: 'tanrei-tooltip',
    props: { text: 'Move to trash', placement: 'bottom-start', open: true },
    html: '<tanrei-button variant="outlined" style="margin-inline-start: 200px">Delete</tanrei-button>',
    motion: true,
    enters: true,
    placedStart: 0,
    width: 640,
    height: 120,
    fill: false,
    steps: [
      { props: { text: 'Move the selected files to the trash' } },
      { dir: 'rtl' },
      { props: { text: 'Move to trash' } },
      { sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 2px }' },
      { width: 520 },
      { sheet: '' },
      { props: { open: false }, plays: true, during: { props: { open: true } } },
      { props: { open: false }, plays: true, during: { props: { open: true, text: 'Move the selected files to the trash' } } },
      { props: { open: false }, plays: true, during: { props: { open: true }, width: 640 } },
      { props: { open: false }, plays: true, during: { props: { open: true }, sheet: 'tanrei-tooltip::part(supporting-text) { letter-spacing: 2px }' } },
      { props: { open: false }, plays: true, during: { props: { open: true }, dir: 'ltr' } },
      { props: { open: false }, plays: true, during: { props: { open: true, text: 'Move to trash' }, zoom: 1.5 } },
      { dir: 'rtl' },
      { props: { open: false }, plays: true, during: { props: { open: true }, sheet: '', zoom: 1 } },
      { dir: 'ltr' },
    ],
  },
  {
    // The same docked search, its motion played: its view grows in as it is mounted (SRC-23, MOT-4). Expanded, a change
    // of the box's width, of the direction or of the page's rule on the view is drawn whole in the frame of the change,
    // with no motion of its own (SRC-31). Collapsed by the product, it is expanded again while its view fades out —
    // with the box's width, the direction, the page's rule or the zoom changed in the same frame — and its view settles
    // under the bar.
    name: 'search, docked, its motion played, its view under a bar whose width changes, expanded again while its view fades out, in either direction (SRC-7, SRC-23, SRC-31)',
    tag: 'tanrei-search',
    props: { label: 'Search mail', placeholder: 'Search mail', value: 'inv', expanded: true, clearLabel: 'Clear search' },
    html: '<tanrei-search-suggestion value="invoices" headline="invoices"></tanrei-search-suggestion><tanrei-search-suggestion value="invoice template" headline="invoice template"></tanrei-search-suggestion>',
    style: 'margin-inline-start: 40px; inline-size: calc(100% - 80px)',
    motion: true,
    enters: true,
    placedStart: 0,
    width: 560,
    height: 120,
    steps: [
      { width: 400 },
      { dir: 'rtl' },
      { width: 560 },
      { sheet: 'tanrei-search::part(view) { max-inline-size: 280px }' },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true } } },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true }, width: 640 } },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true }, sheet: '' } },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true }, dir: 'ltr' } },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true }, zoom: 1.5 } },
      { dir: 'rtl' },
      { props: { expanded: false }, plays: true, during: { props: { expanded: true }, zoom: 1, width: 400 } },
      { dir: 'ltr' },
    ],
  },
  {
    // The same FAB menu, its motion played: its items appear as it is mounted (FBM-19, MOT-4). Open, the page's rule on
    // the items' labels, the box's width or the direction is drawn whole in the frame of the change, with no motion of
    // its own (FBM-25). Closed by the product, it is opened again while its items leave — with the page's rule, the
    // box's width, the direction or the zoom changed in the same frame — and its items settle on the toggle's end edge.
    name: 'FAB menu, its motion played, its items above the toggle, whose labels the page restyles, opened again while they leave, in either direction (FBM-13, FBM-19, FBM-22, FBM-25)',
    tag: 'tanrei-fab-menu',
    props: { open: true, label: 'Create' },
    html: '<span slot="icon">add</span><tanrei-fab-menu-item label="Document" icon="description"></tanrei-fab-menu-item><tanrei-fab-menu-item label="Folder" icon="create_new_folder"></tanrei-fab-menu-item><tanrei-fab-menu-item label="Upload" icon="upload"></tanrei-fab-menu-item>',
    style: 'margin-block-start: 280px; margin-inline-start: 240px',
    motion: true,
    enters: true,
    placedEnd: 0,
    width: 640,
    height: 360,
    fill: false,
    steps: [
      { sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 2px }' },
      { dir: 'rtl' },
      { sheet: '' },
      { width: 520 },
      { props: { open: false }, plays: true, during: { props: { open: true } } },
      { props: { open: false }, plays: true, during: { props: { open: true }, sheet: 'tanrei-fab-menu-item::part(label) { letter-spacing: 6px }' } },
      { props: { open: false }, plays: true, during: { props: { open: true }, width: 640 } },
      { props: { open: false }, plays: true, during: { props: { open: true }, dir: 'ltr', sheet: '' } },
      { props: { open: false }, plays: true, during: { props: { open: true }, zoom: 1.5 } },
      { dir: 'rtl' },
      { props: { open: false }, plays: true, during: { props: { open: true }, zoom: 1, width: 560 } },
      { dir: 'ltr' },
    ],
  },
  {
    name: 'date-time-picker, inline (DTM-10, DTM-34)',
    tag: 'tanrei-date-time-picker',
    props: { open: true, inline: true, presentation: 'docked', mode: 'date-time', value: '2026-08-17T07:30', today: '2026-09-24', locale: 'en-US', label: 'Select date and time', dateLabel: 'Date', hourLabel: 'Hour', minuteLabel: 'Minute', periodLabel: 'Period', confirmLabel: 'OK', cancelLabel: 'Cancel', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month', yearViewLabel: 'Choose a year', todayLabel: 'Today', wheelsLabel: 'Wheels', dialLabel: 'Dial', entryModeLabel: 'Time input' },
    width: 720,
    height: 700,
    fill: false,
    steps: [
      // August 2026 takes six weeks, September five.
      { props: { value: '2026-09-17T07:30' } },
      { props: { value: '2026-08-17T07:30' } },
      { props: { layout: 'horizontal' } },
      { props: { layout: 'vertical' } },
      { props: { confirmLabel: 'Confirm the date and the time', cancelLabel: 'Keep the one chosen before' } },
      { props: { confirmLabel: 'OK', cancelLabel: 'Cancel' } },
      { dir: 'rtl' },
      { props: { value: '2026-09-17T07:30' } },
      { dir: 'ltr' },
      { zoom: 1.25 },
      { props: { value: '2026-08-17T07:30' } },
      { zoom: 1 },
      // The page's rule on the actions' part changes their labels alone, with nothing to hear it but the report of the
      // labels: labels that just fit a row turn to a column and back (DTM-34).
      { props: { confirmLabel: 'Confirm the date', cancelLabel: 'Keep the date' } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('8px')} }` },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('16px')} }` },
      { sheet: '' },
    ],
  },
  {
    // Docked below its anchor, the surface is placed by a follow loop that watches its size and its body's with an
    // observer of its own (src/primitives/follow.ts), beside the shared watch that hears the actions' labels: the
    // page's rule on the actions' part changes their labels alone, so it turns them to a column and back in the report
    // of the labels, and the surface or its body (the surface held at the room below the anchor) changes height in that
    // report, above the labels it heard (DTM-2, DTM-34). Its anchor stands 200px in from the holder's start edge, in a
    // holder 880px wide: the horizontal surface, some 650px wide, fits between the anchor's start edge and the window's
    // margin in either direction, in a window 900px wide too.
    name: 'date-time-picker, docked below its anchor, whose actions the page restyles, in either direction (DTM-2, DTM-10, DTM-34, DTM-41)',
    tag: 'tanrei-date-time-picker',
    props: { open: true, presentation: 'docked', anchor: 'probe-anchor', mode: 'date-time', value: '2026-08-17T07:30', today: '2026-09-24', locale: 'en-US', label: 'Select date and time', dateLabel: 'Date', hourLabel: 'Hour', minuteLabel: 'Minute', periodLabel: 'Period', confirmLabel: 'Confirm the date', cancelLabel: 'Keep the date', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month', yearViewLabel: 'Choose a year', todayLabel: 'Today', wheelsLabel: 'Wheels', dialLabel: 'Dial', entryModeLabel: 'Time input' },
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 200px">Date and time</tanrei-button>',
    placedStart: 0,
    width: 880,
    height: 120,
    fill: false,
    steps: [
      // Horizontal (the window is wide enough), the surface as tall as it holds: the actions turn to a column and back,
      // and the surface grows and shrinks with them.
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('12px')} }` },
      { sheet: '' },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('24px')} }` },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('10px')} }` },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('40px')} }` },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('28px')} }` },
      { sheet: '' },
      // Right to left, the surface's start edge stands at the anchor's right edge (DTM-41): the actions' labels, wider in
      // a row, widen the surface for the report in which the follow loop places it, and turned to a column in the report
      // of the labels, narrow it again — its start edge stays where the anchor's is.
      { dir: 'rtl' },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('12px')} }` },
      { sheet: '' },
      { dir: 'ltr' },
      // Vertical, the surface held at the room below the anchor: the body changes height instead.
      { props: { layout: 'vertical' } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('4px')} }` },
      { sheet: '' },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('20px')} }` },
      { sheet: '' },
      { dir: 'rtl' },
      { dir: 'ltr' },
      // A shorter window holds the horizontal surface too.
      { window: { width: 900, height: 500 } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('8px')} }` },
      { sheet: '' },
      { props: { layout: 'auto' } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('12px')} }` },
      { sheet: '' },
      // Right to left, from the vertical layout to the horizontal one, which the surface has the room to take.
      { dir: 'rtl' },
      { props: { layout: 'vertical' } },
      { props: { layout: 'auto' } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${tracking('12px')} }` },
      { sheet: '' },
      { dir: 'ltr' },
      { window: { width: 1280, height: 720 } },
    ],
  },
  {
    name: 'date-time-picker, modal, its layout chosen by the window (DTM-10, DTM-34)',
    tag: 'tanrei-date-time-picker',
    props: { open: true, presentation: 'modal', mode: 'date-time', value: '2026-08-17T07:30', today: '2026-09-24', locale: 'en-US', label: 'Select date and time', dateLabel: 'Date', hourLabel: 'Hour', minuteLabel: 'Minute', periodLabel: 'Period', confirmLabel: 'OK', cancelLabel: 'Cancel', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month', yearViewLabel: 'Choose a year', todayLabel: 'Today', wheelsLabel: 'Wheels', dialLabel: 'Dial', entryModeLabel: 'Time input' },
    width: 400,
    height: 100,
    steps: [
      { window: { width: 900, height: 500 } },
      { window: { width: 480, height: 900 } },
      { window: { width: 900, height: 520 } },
      { window: { width: 900, height: 900 } },
      { props: { value: '2026-09-17T07:30' } },
      { window: { width: 800, height: 600 } },
      { window: { width: 360, height: 640 } },
      { window: { width: 1280, height: 480 } },
      { props: { confirmLabel: 'Confirm the date and the time', cancelLabel: 'Keep the one chosen before' } },
      { window: { width: 600, height: 900 } },
      { window: { width: 1280, height: 720 } },
      // The page's rule on the actions' part, heard by the report of the labels alone (as above).
      { props: { confirmLabel: 'OK', cancelLabel: 'Cancel' } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('28px')} }` },
      { sheet: '' },
      { window: { width: 360, height: 640 } },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('40px')} }` },
      { sheet: `tanrei-date-time-picker::part(actions) { ${labels('12px')} }` },
      { sheet: '' },
    ],
  },
  {
    // At the window's height: the header drawn larger leaves the body less room than a line, and the whole surface
    // scrolls as one (DTM-36, `whole`), and back. A token written on the root re-renders the picker (the system watch
    // hears the root's style), so it turns `whole` in a turn of its own; the page's rule on the header's part changes
    // the header's height alone, with nothing else to hear it, so it turns `whole` in a report of the body alone.
    name: 'date-time-picker, modal, at the window’s height, whose header grows until its body has no room (DTM-36)',
    tag: 'tanrei-date-time-picker',
    props: { open: true, presentation: 'modal', mode: 'date-time', value: '2026-08-17T07:30', today: '2026-09-24', locale: 'en-US', label: 'Select date and time', dateLabel: 'Date', hourLabel: 'Hour', minuteLabel: 'Minute', periodLabel: 'Period', confirmLabel: 'OK', cancelLabel: 'Cancel', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month', yearViewLabel: 'Choose a year', todayLabel: 'Today', wheelsLabel: 'Wheels', dialLabel: 'Dial', entryModeLabel: 'Time input' },
    width: 400,
    height: 100,
    steps: [
      { window: { width: 480, height: 360 } },
      { root: { [HEADER_SIZE]: '64px', [HEADER_LINE]: '72px' } },
      { root: { [HEADER_SIZE]: '', [HEADER_LINE]: '' } },
      { root: { [HEADER_SIZE]: '96px', [HEADER_LINE]: '104px' } },
      { root: { [HEADER_SIZE]: '40px', [HEADER_LINE]: '48px' } },
      { root: { [HEADER_SIZE]: '', [HEADER_LINE]: '' } },
      { sheet: 'tanrei-date-time-picker::part(header) { padding-block-end: 160px }' },
      { sheet: '' },
      { sheet: 'tanrei-date-time-picker::part(header) { padding-block-end: 240px }' },
      { sheet: 'tanrei-date-time-picker::part(header) { padding-block-end: 8px }' },
      { sheet: '' },
    ],
  },
  {
    name: 'embedded-text-input (ETI-9)',
    tag: 'tanrei-embedded-text-input',
    props: { label: 'Notes', multiline: true, value: WORDS },
    width: 400,
    height: 400,
    steps: [
      ...boxSteps(400, 120, (long) => ({ props: { value: long ? WORDS : 'a' } })),
      // Empty, it is as tall as its placeholder's lines (ETI-22), by the layout of its placeholder's copy.
      { props: { value: '', placeholder: WORDS } },
      { width: 400 },
      { width: 120 },
      { width: 260 },
      { sheet: 'tanrei-embedded-text-input::part(input) { letter-spacing: 4px }' },
      { sheet: '' },
      // Its letter spacing, which changes the placeholder's lines: the copy's, which the text area is as tall as.
      { root: { '--tanrei-comp-embedded-text-input-input-typescale-letter-spacing': '4px' } },
      { width: 120 },
      { root: { '--tanrei-comp-embedded-text-input-input-typescale-letter-spacing': '' } },
      { props: { value: WORDS } },
      { sheet: 'tanrei-embedded-text-input::part(input) { letter-spacing: 4px }' },
      { sheet: '' },
    ],
  },
  {
    // Empty, it is as tall as its placeholder's lines (ETI-22), and a box of the page's around it is watched by the
    // page: a change of its height must not change that box after the frame has reported it, or a box below it. Its
    // letter spacing, on the root or on the instance, changes the placeholder's lines and no size of the text area.
    name: 'embedded-text-input, empty, showing its placeholder, in a box the page watches (ETI-9, ETI-22)',
    tag: 'tanrei-embedded-text-input',
    props: { label: 'Notes', multiline: true, value: '', placeholder: WORDS },
    watchedAround: true,
    width: 400,
    height: 400,
    steps: [
      { root: { [ETI_TRACKING]: '4px' } },
      { root: { [ETI_TRACKING]: '' } },
      { width: 260 },
      { root: { [ETI_TRACKING]: '4px' } },
      { width: 120 },
      { root: { [ETI_TRACKING]: '' } },
      { width: 400 },
      { sheet: `tanrei-embedded-text-input { ${ETI_TRACKING}: 4px }` },
      { width: 260 },
      { sheet: '' },
      { dir: 'rtl' },
      { zoom: 1.5 },
      { width: 120 },
      { zoom: 1 },
      { dir: 'ltr' },
      { props: { minRows: 2, maxRows: 3 } },
      { root: { [ETI_TRACKING]: '4px' } },
      { width: 400 },
      { root: { [ETI_TRACKING]: '' } },
    ],
  },
  {
    // Its motion played, in a box the page watches: a value that changes its lines moves its height (ETI-8), and a
    // width that changes while the height moves ends that motion where the lines now are, at once (ETI-9) — in the
    // frame of the change, and with no size written in a resize observer's report, which would change the page's box
    // after the frame had reported it.
    name: 'embedded-text-input, its motion played, whose width changes while its height moves, in a box the page watches (ETI-8, ETI-9, ETI-22)',
    tag: 'tanrei-embedded-text-input',
    props: { label: 'Notes', multiline: true, value: 'a', placeholder: WORDS },
    motion: true,
    watchedAround: true,
    width: 400,
    height: 400,
    steps: [
      { props: { value: WORDS }, during: { width: 260 } },
      { props: { value: 'a' }, during: { width: 400 } },
      { props: { value: WORDS }, during: { width: 120 } },
      { props: { value: 'a' }, during: { width: 260 } },
      { props: { minRows: 2, maxRows: 4 } },
      { props: { value: WORDS }, during: { width: 400 } },
      { props: { value: 'a' }, during: { width: 120 } },
      // Emptied, it moves to its placeholder's lines (ETI-8, ETI-22), and a value moves it from them: a width that
      // changes meanwhile ends either motion — the one to the placeholder's lines, which the layout of the placeholder's
      // copy holds, as well as the one from them.
      { props: { value: '' }, during: { width: 400 } },
      { props: { value: 'a' }, during: { width: 260 } },
      { props: { value: '' }, during: { width: 120 } },
      { props: { value: 'a' }, during: { width: 400 } },
    ],
  },
  {
    // The same in the chat composer, whose typing area it is: the typing area grows or shrinks by lines, and the
    // capsule's width changes while it does — within its inline layout (CCM-4).
    name: 'chat-composer, its motion played, whose width changes while its typing area moves, in a box the page watches (CCM-41, ETI-8, ETI-9)',
    tag: 'tanrei-chat-composer',
    props: { label: 'Message', sendLabel: 'Send', attachments: 'own', attachLabel: 'Attach', value: 'Hi' },
    motion: true,
    watchedAround: true,
    width: 900,
    height: 400,
    steps: [
      { props: { value: WORDS }, during: { width: 640 } },
      { props: { value: 'Hi' }, during: { width: 900 } },
      { props: { value: WORDS }, during: { width: 760 } },
      { props: { value: 'Hi' }, during: { width: 640 } },
      { props: { value: WORDS }, during: { width: 900 } },
      { props: { value: 'Hi' }, during: { width: 760 } },
    ],
  },
  {
    name: 'size-transition (SZT-2, SZT-6)',
    tag: 'tanrei-size-transition',
    props: {},
    // As wide as the box (the fixtures' stage gives it a width of its own).
    style: 'inline-size: auto',
    html: `<p data-probe-text>${LONG}</p>`,
    width: 400,
    height: 400,
    steps: boxSteps(400, 120, (long) => ({ text: long ? `${LONG} ${LONG}` : SHORT })),
  },
  {
    // Its motion played: a change of the room the layout gives it is taken at once, in the report that tells of it
    // (SZT-6), and so is drawn whole in the frame of the change; a motion there would write the box's size in the report.
    name: 'size-transition, its motion played, whose room changes (SZT-6)',
    tag: 'tanrei-size-transition',
    props: {},
    motion: true,
    style: 'inline-size: auto',
    html: `<p data-probe-text>${LONG}</p>`,
    width: 400,
    height: 400,
    steps: [
      { width: 120 },
      { width: 400 },
      { width: 260 },
      { dir: 'rtl' },
      { width: 120 },
      { dir: 'ltr' },
      { zoom: 1.5 },
      { width: 400 },
      { zoom: 1 },
      { sheet: 'tanrei-size-transition { font-size: 24px }' },
      { width: 200 },
      { sheet: '' },
    ],
  },
  {
    name: 'size-transition on both axes (SZT-2, SZT-6)',
    tag: 'tanrei-size-transition',
    props: { axis: 'both' },
    html: `<p data-probe-text style="margin: 0">${LONG}</p>`,
    width: 400,
    height: 400,
    fill: false,
    steps: boxSteps(400, 120, (long) => ({ text: long ? `${LONG} ${LONG}` : SHORT })),
  },
  {
    // The toolbar watches every box that holds it, up to the root (TBR-18: the room an item may take), and learns of a
    // change of them only in its own report. A product that gives it to another slot of its own moves it under boxes it
    // has never watched, with nothing it hears: the report of its container, wider or narrower there, decides what is
    // shown and watches the new boxes, which lie above the container it was just told of. Docked, it is as wide as the
    // slot's box, which is half the holder's width at the start, so a move changes the room its items have (TBR-18), and
    // it settles where each step says (`fit`, as measured in every engine): its container's width, and how many items it
    // shows — the others hidden in its overflow menu (TBR-19). Under a zoom of 1.5 it is drawn 1.5 times as wide, and
    // shows what it shows at zoom 1, in every box it is moved to, and once the zoom is taken off.
    name: 'toolbar, docked, which a product moves between the slots of its own shadow root (TBR-6, TBR-9, TBR-18, TBR-19)',
    tag: 'tanrei-toolbar',
    props: { variant: 'docked', label: 'Message actions', overflowLabel: 'More actions' },
    html: TOOLBAR_ITEMS,
    slotted: { shadow: TOOLBAR_SLOTS, slot: 'start' },
    fit: { box: 'tanrei-toolbar >>> .container', first: { length: 240, shown: 3 } },
    width: 480,
    height: 240,
    steps: [
      { slot: 'end', fits: { length: 480, shown: 6 } },
      { slot: 'start', fits: { length: 240, shown: 3 } },
      { width: 240, fits: { length: 120, shown: 1 } },
      { slot: 'end', fits: { length: 240, shown: 3 } },
      { slot: 'start', fits: { length: 120, shown: 1 } },
      { width: 480, fits: { length: 240, shown: 3 } },
      { dir: 'rtl', fits: { length: 240, shown: 3 } },
      { slot: 'end', fits: { length: 480, shown: 6 } },
      { width: 200, fits: { length: 200, shown: 3 } },
      { slot: 'start', fits: { length: 100, shown: 0 } },
      { dir: 'ltr', fits: { length: 100, shown: 0 } },
      { zoom: 1.5, fits: { length: 150, shown: 0 } },
      { slot: 'end', fits: { length: 300, shown: 3 } },
      { width: 480, fits: { length: 720, shown: 6 } },
      { slot: 'start', fits: { length: 360, shown: 3 } },
      { zoom: 1, fits: { length: 240, shown: 3 } },
      { slot: 'end', fits: { length: 480, shown: 6 } },
    ],
  },
  {
    // The same, floating: as long as its items, up to its slot's box, it has no length of its own, and the box that
    // holds it is the room it takes, which a move into the narrow box and out again changes. It settles where each step
    // says, as the docked one does: as long as its six items where they fit, or as its first two and its overflow
    // button in the start box 160px wide. Under a zoom of 1.5 it is drawn 1.5 times as long, and moved into a box it
    // fits, it shows all six, under the zoom and once the zoom is taken off.
    name: 'toolbar, floating, which a product moves between the slots of its own shadow root (TBR-9, TBR-18, TBR-19)',
    tag: 'tanrei-toolbar',
    props: { variant: 'floating', label: 'Message actions', overflowLabel: 'More actions' },
    html: TOOLBAR_ITEMS,
    slotted: { shadow: TOOLBAR_SLOTS, slot: 'end' },
    fit: { box: 'tanrei-toolbar >>> .container', first: { length: 240, shown: 6 } },
    width: 480,
    height: 240,
    steps: [
      { slot: 'start', fits: { length: 240, shown: 6 } },
      { slot: 'end', fits: { length: 240, shown: 6 } },
      { width: 320, fits: { length: 240, shown: 6 } },
      { slot: 'start', fits: { length: 132, shown: 2 } },
      { slot: 'end', fits: { length: 240, shown: 6 } },
      { dir: 'rtl', fits: { length: 240, shown: 6 } },
      { slot: 'start', fits: { length: 132, shown: 2 } },
      { width: 480, fits: { length: 240, shown: 6 } },
      { slot: 'end', fits: { length: 240, shown: 6 } },
      { dir: 'ltr', fits: { length: 240, shown: 6 } },
      { zoom: 1.5, fits: { length: 360, shown: 6 } },
      { slot: 'start', fits: { length: 360, shown: 6 } },
      { zoom: 1, fits: { length: 240, shown: 6 } },
      { slot: 'end', fits: { length: 240, shown: 6 } },
    ],
  },
  {
    // Below an anchor that moves with the box's width, a submenu open from the first frame: its surface is placed
    // against its item by the follow loop (src/primitives/follow.ts), which watches both surfaces' sizes, in the menu's
    // report of them or in the frame's read phase. The page's rule on the submenu's items changes their labels alone,
    // and the submenu's surface with them, heard by nothing but the report of that surface; a narrow window turns the
    // submenu to the other side, or narrows it over the menu (MNU-47), where it is placed at the height its narrowed
    // items take. The menu's surface settles with its start edge at its anchor's (`placedStart`, MNU-2), and the
    // submenu's where each step says (`SUBMENU`): past the menu's inline end in a wide window, left to right; right to
    // left, the holder stays at the window's left edge, which leaves the menu's inline end less room than the submenu
    // needs, and it flips to the inline-start side (MNU-46); over the menu at 360px (MNU-47). The anchor stands a
    // quarter of the box in, 80px or more from the window's edge in either direction.
    name: 'menu, below its anchor, with a submenu open from the first frame, in either direction (MNU-2, MNU-32, MNU-43, MNU-46, MNU-47)',
    tag: 'tanrei-menu',
    props: { open: true, anchor: 'probe-anchor', label: 'Edit' },
    html: '<tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-submenu label="Share" open><tanrei-menu-item label="Copy the link"></tanrei-menu-item><tanrei-menu-item label="Send the photos to everyone in the family"></tanrei-menu-item></tanrei-submenu><tanrei-menu-item label="Paste"></tanrei-menu-item>',
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 25%">Edit</tanrei-button>',
    placedStart: 0,
    surfaces: [{ name: 'submenu', anchor: SUBMENU.anchor, surface: SUBMENU.surface, first: SUBMENU.end }],
    width: 480,
    height: 120,
    fill: false,
    steps: [
      { width: 320 },
      { width: 640 },
      { width: 480 },
      { sheet: 'tanrei-submenu > tanrei-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { dir: 'rtl', settles: { submenu: SUBMENU.start } },
      { width: 320 },
      { width: 640 },
      { sheet: 'tanrei-submenu > tanrei-menu-item::part(label) { letter-spacing: 2px }' },
      { sheet: '' },
      { dir: 'ltr', settles: { submenu: SUBMENU.end } },
      { zoom: 1.5, settles: { submenu: SUBMENU.zoomed.end } },
      { width: 320 },
      { dir: 'rtl', settles: { submenu: SUBMENU.zoomed.start } },
      { dir: 'ltr', settles: { submenu: SUBMENU.zoomed.end } },
      { zoom: 1, settles: { submenu: SUBMENU.end } },
      // Narrowed to the window's margin, beside the menu still.
      { window: { width: 520, height: 600 } },
      { window: { width: 360, height: 640 }, settles: { submenu: SUBMENU.overEnd } },
      { dir: 'rtl', settles: { submenu: SUBMENU.overStart } },
      { window: { width: 520, height: 600 }, settles: { submenu: SUBMENU.start } },
      { dir: 'ltr', settles: { submenu: SUBMENU.end } },
      { window: { width: 1280, height: 720 } },
    ],
  },
  {
    // The same, its submenu opened and closed by the product (MNU-43, MNU-48) once the menu is drawn: the submenu's
    // surface is placed in the frame of the change, as the box's width changes, the direction flips and a zoom applies
    // while it is open, and settles where each step says (`SUBMENU`); in a window 420px wide, over the menu toward its
    // inline start, where the menu leaves more room (MNU-47).
    name: 'menu, below its anchor, whose submenu the product opens after the menu is drawn, in either direction (MNU-2, MNU-32, MNU-43, MNU-46, MNU-47, MNU-48)',
    tag: 'tanrei-menu',
    props: { open: true, anchor: 'probe-anchor', label: 'Edit' },
    html: '<tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-submenu label="Share"><tanrei-menu-item label="Copy the link"></tanrei-menu-item><tanrei-menu-item label="Send the photos to everyone in the family"></tanrei-menu-item></tanrei-submenu><tanrei-menu-item label="Paste"></tanrei-menu-item>',
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 25%">Edit</tanrei-button>',
    placedStart: 0,
    surfaces: [{ name: 'submenu', anchor: SUBMENU.anchor, surface: SUBMENU.surface, first: null }],
    width: 480,
    height: 120,
    fill: false,
    steps: [
      { set: { 'tanrei-submenu': { open: true } }, settles: { submenu: SUBMENU.end } },
      { width: 320 },
      { width: 640 },
      { set: { 'tanrei-submenu': { open: false } }, settles: { submenu: 'leaving' } },
      { dir: 'rtl' },
      { set: { 'tanrei-submenu': { open: true } }, settles: { submenu: SUBMENU.start } },
      { width: 320 },
      { dir: 'ltr', settles: { submenu: SUBMENU.end } },
      { zoom: 1.5, settles: { submenu: SUBMENU.zoomed.end } },
      { set: { 'tanrei-submenu': { open: false } }, settles: { submenu: 'leaving' } },
      { set: { 'tanrei-submenu': { open: true } }, settles: { submenu: SUBMENU.zoomed.end } },
      { width: 640 },
      { zoom: 1, settles: { submenu: SUBMENU.end } },
      { window: { width: 420, height: 600 }, settles: { submenu: SUBMENU.overStart } },
      { set: { 'tanrei-submenu': { open: false } }, settles: { submenu: 'leaving' } },
      { set: { 'tanrei-submenu': { open: true } }, settles: { submenu: SUBMENU.overStart } },
      { window: { width: 1280, height: 720 }, settles: { submenu: SUBMENU.end } },
    ],
  },
  {
    // The first subject mirrored: right to left, the holder at the window's right edge, so that the menu's inline end
    // (its left) has the room the submenu needs in a wide window, and the submenu settles beside it on that side.
    name: 'menu, below its anchor at the window’s right, with a submenu open from the first frame, right to left first (MNU-2, MNU-32, MNU-43, MNU-46, MNU-47)',
    tag: 'tanrei-menu',
    props: { open: true, anchor: 'probe-anchor', label: 'Edit' },
    html: '<tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-submenu label="Share" open><tanrei-menu-item label="Copy the link"></tanrei-menu-item><tanrei-menu-item label="Send the photos to everyone in the family"></tanrei-menu-item></tanrei-submenu><tanrei-menu-item label="Paste"></tanrei-menu-item>',
    before: '<tanrei-button id="probe-anchor" variant="outlined" style="margin-inline-start: 25%">Edit</tanrei-button>',
    dir: 'rtl',
    edge: 'right',
    placedStart: 0,
    surfaces: [{ name: 'submenu', anchor: SUBMENU.anchor, surface: SUBMENU.surface, first: SUBMENU.end }],
    width: 480,
    height: 120,
    fill: false,
    steps: [
      { width: 320, settles: { submenu: SUBMENU.end } },
      { width: 640, settles: { submenu: SUBMENU.end } },
      { width: 480, settles: { submenu: SUBMENU.end } },
      { sheet: 'tanrei-submenu > tanrei-menu-item::part(label) { letter-spacing: 2px }', settles: { submenu: SUBMENU.end } },
      { sheet: '', settles: { submenu: SUBMENU.end } },
      // Left to right at the window's right edge, the menu's inline end has too little room: the inline-start side.
      { dir: 'ltr', settles: { submenu: SUBMENU.start } },
      { width: 320, settles: { submenu: SUBMENU.start } },
      { width: 640, settles: { submenu: SUBMENU.start } },
      { sheet: 'tanrei-submenu > tanrei-menu-item::part(label) { letter-spacing: 2px }', settles: { submenu: SUBMENU.start } },
      { sheet: '', settles: { submenu: SUBMENU.start } },
      { dir: 'rtl', settles: { submenu: SUBMENU.end } },
      { zoom: 1.5, settles: { submenu: SUBMENU.zoomed.end } },
      { width: 320, settles: { submenu: SUBMENU.zoomed.end } },
      { dir: 'ltr', settles: { submenu: SUBMENU.zoomed.start } },
      { dir: 'rtl', settles: { submenu: SUBMENU.zoomed.end } },
      { zoom: 1, settles: { submenu: SUBMENU.end } },
      // Narrowed to the window's margin, beside the menu still; at 360px over it, toward its inline end right to left.
      { window: { width: 520, height: 600 }, settles: { submenu: SUBMENU.end } },
      { window: { width: 360, height: 640 }, settles: { submenu: SUBMENU.overEnd } },
      { dir: 'ltr', settles: { submenu: SUBMENU.overStart } },
      { window: { width: 520, height: 600 }, settles: { submenu: SUBMENU.start } },
      { dir: 'rtl', settles: { submenu: SUBMENU.end } },
      { window: { width: 1280, height: 720 }, settles: { submenu: SUBMENU.end } },
    ],
  },
];

/** What a run saw: the loop errors, and the frames in which what the element draws changed — as it was drawn first, and after each change. */
interface Seen {
  errors: string[];
  /**
   * Frames that changed from the first frame drawn on: 1 where the first frame drawn is already at rest. For a subject
   * that enters (`enters`), and in what follows, from the end of its entrance on.
   */
  mount: number;
  /** The placed surface's edges in each frame drawn from the first one on, for a placed subject. */
  mountEdges: (Edges | null)[];
  /** Each further surface's edges (`surfaces`) in each frame drawn from the first one on. */
  mountSurfaces: (Span | null)[][];
  /** What the subject fits (`fit`) in each frame drawn from the first one on. */
  mountFits: (Fitted | null)[];
  /** For each change, the frames that changed what is drawn, the loop errors counted so far, the placed surface's edges, each further surface's and what the subject fits in each frame drawn from the change on. */
  steps: Applied[];
}

type Applied = { frames: number; errors: number; edges: (Edges | null)[]; surfaces: (Span | null)[][]; fits: (Fitted | null)[] };

/**
 * Where a placed surface's edges are drawn in one frame, in CSS pixels along the surface's own direction (right to
 * left, its start edge is its right edge): `null` where the anchor or the surface is not found or not drawn.
 */
interface Edges {
  /** From the anchor's start edge to the surface's start edge, toward the end. */
  start: number;
  /** From the anchor's end edge to the surface's end edge, toward the end. */
  toEnd: number;
  /** From the surface's end edge to the window's end edge: the room the window's margin keeps. */
  end: number;
  /** From the anchor's top to the surface's top. */
  block: number;
}

/**
 * Where a further surface (`Surface`) and its anchor are drawn in one frame, along the inline axis in the surface's own
 * direction: CSS pixels from the window's start edge (its right edge, right to left), each start edge before its end
 * edge. `null` where the anchor or the surface is not found or not drawn.
 */
interface Span {
  anchorStart: number;
  anchorEnd: number;
  start: number;
  end: number;
  /** The window's end edge: its width. */
  window: number;
  /** From the anchor's top to the surface's top. */
  block: number;
}

type Probe = { errors: string[]; changed: number; last: string; running: boolean; holder: HTMLElement; element: HTMLElement; sheet: HTMLStyleElement; append: boolean; window: string | null; framed: string; edges: (Edges | null)[]; surfaces: (Span | null)[][]; fits: (Fitted | null)[] };

/** Builds the holder and the element, and starts counting the frames in which what it draws changes. */
function setUp({ placed, surfaces, fit, ...subject }: Omit<Subject, 'steps' | 'name' | 'surfaces' | 'fit'> & { placed: Omit<Placed, 'when'> | null; surfaces: Omit<Placed, 'when'>[]; fit: string | null }): void {
  const errors: string[] = [];
  const onError = (event: ErrorEvent) => {
    if (/ResizeObserver/.test(event.message)) errors.push(event.message);
  };
  window.addEventListener('error', onError);
  // Fixed: the element changes the size of nothing above it, so that its own boxes are the shallowest a frame reports.
  // At the window's top left in either direction, or its top right where the subject says (`edge`): `left` or `right`,
  // not `inset-inline-start`, which the holder's own direction turns into the other and which put a right-to-left
  // anchor against the window's right edge.
  const holder = document.createElement('div');
  holder.dataset.probeHolder = '';
  if (subject.dir) holder.dir = subject.dir;
  holder.style.cssText = `position: fixed; top: 0; ${subject.edge ?? 'left'}: 0; inline-size: ${subject.width}px; block-size: ${subject.height}px; display: flex; flex-direction: column; align-items: ${subject.fill === false ? 'flex-start' : 'stretch'}`;
  holder.innerHTML = subject.before ?? '';
  const element = document.createElement(subject.tag);
  Object.assign(element, subject.props);
  element.innerHTML = subject.html ?? '';
  if (subject.style) element.setAttribute('style', subject.style);
  if (subject.watchedAround) {
    const around = document.createElement('div');
    around.append(element);
    holder.append(around);
    new ResizeObserver(() => {}).observe(around);
  } else if (subject.slotted) {
    const around = document.createElement('div');
    around.attachShadow({ mode: 'open' }).innerHTML = subject.slotted.shadow;
    element.slot = subject.slotted.slot;
    around.append(element);
    holder.append(around);
  } else holder.append(element);
  const sheet = document.createElement('style');
  document.head.append(sheet);
  const probe: Probe = { errors, changed: 0, last: '', running: true, holder, element, sheet, append: true, window: null, framed: '', edges: [], surfaces: surfaces.map(() => []), fits: [] };
  // The element a path of selectors names, through the shadow roots between them (`Placed`).
  const find = (path: string) => {
    let found: Element | null = null;
    for (const selector of path.split(' >>> ')) found = (found ? found.shadowRoot : holder)?.querySelector(selector) ?? null;
    return found;
  };
  const round = (n: number) => Math.round(n * 100) / 100;
  // The boxes of a surface and its anchor, both drawn, and the surface's direction.
  const boxes = (of: Omit<Placed, 'when'>) => {
    const anchor = find(of.anchor);
    const surface = find(of.surface);
    if (!anchor || !surface) return null;
    const a = anchor.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    if (!a.width || !s.width || !s.height) return null;
    return { a, s, rtl: getComputedStyle(surface).direction === 'rtl' };
  };
  // Where the placed surface is drawn against its anchor, read with the boxes of the same frame (`Edges`).
  const edges = (of: Omit<Placed, 'when'>): Edges | null => {
    const drawn = boxes(of);
    if (!drawn) return null;
    const { a, s, rtl } = drawn;
    return {
      start: round(rtl ? a.right - s.right : s.left - a.left),
      toEnd: round(rtl ? a.left - s.left : s.right - a.right),
      end: round(rtl ? s.left : document.documentElement.clientWidth - s.right),
      block: round(s.top - a.top),
    };
  };
  // Where a further surface and its anchor are drawn, read with the boxes of the same frame (`Span`).
  const span = (of: Omit<Placed, 'when'>): Span | null => {
    const drawn = boxes(of);
    if (!drawn) return null;
    const { a, s, rtl } = drawn;
    const width = document.documentElement.clientWidth;
    const along = (x: number) => round(rtl ? width - x : x);
    return {
      anchorStart: along(rtl ? a.right : a.left),
      anchorEnd: along(rtl ? a.left : a.right),
      start: along(rtl ? s.right : s.left),
      end: along(rtl ? s.left : s.right),
      window: width,
      block: round(s.top - a.top),
    };
  };
  // What the subject fits to its room, read with the boxes of the same frame (`Fitted`).
  const fitted = (box: string): Fitted | null => {
    const found = find(box);
    if (!found) return null;
    return { length: round(found.getBoundingClientRect().width), shown: [...element.children].filter((child) => child.getBoundingClientRect().width > 0).length };
  };
  // Every box the element draws, read in a task after each frame: what that frame drew.
  const signature = () => {
    // The element, what it holds, and what the shadow roots of each of them hold.
    const boxes: Element[] = [];
    const add = (from: Element | ShadowRoot) => {
      for (const box of from.querySelectorAll('*')) {
        boxes.push(box);
        if (box.shadowRoot) add(box.shadowRoot);
      }
    };
    boxes.push(element);
    add(element);
    if (element.shadowRoot) add(element.shadowRoot);
    return boxes
      .map((box) => {
        const { x, y, width, height } = box.getBoundingClientRect();
        return [x, y, width, height].map((n) => Math.round(n * 10)).join(',');
      })
      .join(';');
  };
  // The window's size in the last frame callback: the size that frame was drawn at.
  const frameCallback = () => {
    probe.framed = `${innerWidth}x${innerHeight}`;
    setTimeout(sample);
  };
  const sample = () => {
    if (!probe.running) return;
    // The window resized after the frame was drawn and before this task (Firefox applies a new window size in a task
    // between frames): reading the boxes now would lay out at the new size what no frame has drawn yet. Nothing is
    // read or counted; the next frame, the first drawn at that size, is compared with the last frame drawn.
    const stale = `${innerWidth}x${innerHeight}` !== probe.framed;
    if (!stale) {
      // Not on the page yet: the first frame counted is the first one it is drawn in.
      const now = holder.isConnected ? signature() : '';
      // While the window is on its way to the size a step gives it (Firefox may draw a frame between its width and
      // its height), what is drawn is the browser's, not the element's: counted from the first frame at that size.
      const between = probe.window !== null && probe.framed !== probe.window;
      if (now !== probe.last && !between) probe.changed++;
      probe.last = now;
      // Read in the same task as the boxes, after the frame that drew them: no read inside the frames measured.
      if (placed && !between) probe.edges.push(holder.isConnected ? edges(placed) : null);
      if (!between) surfaces.forEach((each, i) => probe.surfaces[i]!.push(holder.isConnected ? span(each) : null));
      if (fit && !between) probe.fits.push(holder.isConnected ? fitted(fit) : null);
    }
    // Appended in a task, as a product draws a view: in the task that read the frame before, so that the next frame
    // is the first to draw it and the next reading is of that frame.
    if (probe.append) {
      probe.append = false;
      document.body.append(holder);
      if (subject.show) void (element as unknown as { show: (options: Record<string, unknown>) => Promise<unknown> }).show(subject.show);
    }
    requestAnimationFrame(frameCallback);
  };
  (window as unknown as { probe: Probe }).probe = probe;
  requestAnimationFrame(frameCallback);
}

/**
 * Makes `step` in a frame callback, before that frame's layout, then counts the frames in the next eight that change
 * what the element draws. With `reset` false the count goes on from what it was.
 */
async function apply({ step, reset }: { step: Step | null; reset: boolean }): Promise<Applied> {
  const probe = (window as unknown as { probe: Probe }).probe;
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const make = (change: Step) => {
    if (change.width !== undefined) probe.holder.style.inlineSize = `${change.width}px`;
    if (change.props) Object.assign(probe.element, change.props);
    if (change.text !== undefined) {
      const text = probe.element.querySelector('[data-probe-text]') ?? probe.holder.querySelector('[data-probe-text]');
      if (text) text.textContent = change.text;
    }
    for (const [selector, style] of Object.entries(change.styles ?? {})) probe.element.querySelector(selector)?.setAttribute('style', style);
    for (const [selector, props] of Object.entries(change.set ?? {})) Object.assign(probe.element.querySelector(selector) ?? {}, props);
    // The harness's own root write, in the same task as the rest of the step, so they all land in one frame.
    if (change.sheet !== undefined) probe.sheet.textContent = change.sheet;
    if (change.root) (window as unknown as { writeRootTokens: (vars: Record<string, string>) => void }).writeRootTokens(change.root);
    if (change.dir) probe.holder.dir = change.dir;
    if (change.zoom !== undefined) probe.holder.style.zoom = String(change.zoom);
    if (change.slot !== undefined) probe.element.slot = change.slot;
    if (change.reported) {
      const reported = change.reported;
      // Its first report comes after the layout of this frame, the frame of the change.
      const product = new ResizeObserver(() => {
        product.disconnect();
        make(reported);
      });
      product.observe(probe.holder);
    }
  };
  await frame();
  if (reset) {
    probe.changed = 0;
    probe.edges = [];
    probe.surfaces = probe.surfaces.map(() => []);
    probe.fits = [];
  }
  if (step) make(step);
  if (step?.during) {
    // The motion the step started is under way: it has drawn a frame, and has more to draw.
    await frame();
    await frame();
    probe.changed = 0;
    probe.edges = [];
    probe.surfaces = probe.surfaces.map(() => []);
    probe.fits = [];
    make(step.during);
  }
  for (let i = 0; i < 8; i++) await frame();
  return { frames: probe.changed, errors: probe.errors.length, edges: probe.edges, surfaces: probe.surfaces, fits: probe.fits };
}

/**
 * What is drawn once the motion a change played has ended (`Step.plays`, `Subject.enters`): the frames in the next
 * eight that change what the element draws, counted from the end of that motion, and the edges read in them.
 */
async function afterMotion(page: Page): Promise<Applied> {
  await motionEnded(page.locator('[data-probe-holder]'));
  return page.evaluate(apply, { step: null, reset: true });
}

function tearDown(): string[] {
  const probe = (window as unknown as { probe: Probe }).probe;
  probe.running = false;
  probe.holder.remove();
  probe.sheet.remove();
  return probe.errors;
}

async function run(page: Page, whole: Subject): Promise<Seen> {
  const { steps, name: _name, surfaces = [], fit, ...subject } = whole;
  const placed = placedOf(whole);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(setUp, { ...subject, placed: placed ? { anchor: placed.anchor, surface: placed.surface } : null, surfaces: surfaces.map(({ anchor, surface }) => ({ anchor, surface })), fit: fit?.box ?? null });
  await page.evaluate(`window.writeRootTokens = ${writeRootTokens.toString()}`);
  const drawn = await page.evaluate(apply, { step: null, reset: false });
  const { frames: mount, edges: mountEdges, surfaces: mountSurfaces, fits: mountFits } = subject.enters ? await afterMotion(page) : drawn;
  if (subject.shown) {
    const drawn = await page.evaluate((selector) => {
      const shown = (window as unknown as { probe: Probe }).probe.element.querySelector(selector);
      return shown ? shown.getBoundingClientRect().width : 0;
    }, subject.shown);
    expect(drawn, `${subject.shown} is drawn`).toBeGreaterThan(0);
  }
  const seen: Seen['steps'] = [];
  for (const step of steps) {
    if (step.window) {
      // The window is the test's to resize: the change lands between frames, as a person's does.
      await page.evaluate((size) => {
        const probe = (window as unknown as { probe: Probe }).probe;
        probe.changed = 0;
        probe.edges = [];
        probe.surfaces = probe.surfaces.map(() => []);
        probe.fits = [];
        probe.window = size;
      }, `${step.window.width}x${step.window.height}`);
      await page.setViewportSize(step.window);
      seen.push(await page.evaluate(apply, { step: null, reset: false }));
      await page.evaluate(() => {
        (window as unknown as { probe: Probe }).probe.window = null;
      });
    } else {
      const applied = await page.evaluate(apply, { step, reset: true });
      seen.push(step.plays ? await afterMotion(page) : applied);
    }
  }
  // The browser says what a frame left undelivered after that frame: one more task.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  const errors = await page.evaluate(tearDown);
  return { errors, mount, mountEdges, mountSurfaces, mountFits, steps: seen };
}

/**
 * Where the edges drawn in the first frame after a change are not where they settle, by more than half a pixel:
 * `undefined` where they are. No frame read, or a surface not drawn where they settle, is reported too: the check would
 * see nothing.
 */
function lateEdges(frames: (Edges | null)[]): { first: Edges | null; settled: Edges | null } | undefined {
  const first = frames[0] ?? null;
  const settled = frames.at(-1) ?? null;
  const off = (key: keyof Edges) => !first || !settled || Math.abs(first[key] - settled[key]) > 0.5;
  return off('start') || off('end') || off('block') ? { first, settled } : undefined;
}

/**
 * Where the start edge (or the end edge, `toEnd`) settles after a change, where that is not `expected` within half a
 * pixel: `undefined` where it is. No frame read, or a surface not drawn where it settles, is reported too (`null`).
 */
function misplacedEdge(frames: (Edges | null)[], edge: 'start' | 'toEnd', expected: number): { settled: number | null } | undefined {
  const settled = frames.at(-1)?.[edge] ?? null;
  return settled !== null && Math.abs(settled - expected) <= 0.5 ? undefined : { settled };
}

/** Where a further surface stands against its anchor in one frame, in the terms of `Settles`. */
function placementOf(span: Span | null): Exclude<Settles, 'leaving'> {
  if (!span) return null;
  const { anchorStart, anchorEnd, start, end, window, block } = span;
  const round = (n: number) => Math.round(n * 100) / 100;
  if (start >= anchorEnd) return { beside: 'end', gap: round(start - anchorEnd), block };
  if (end <= anchorStart) return { beside: 'start', gap: round(anchorStart - end), block };
  return start > anchorStart
    ? { over: 'end', uncovered: round(start - anchorStart), margin: round(window - end), block }
    : { over: 'start', uncovered: round(anchorEnd - end), margin: round(start), block };
}

/** Whether a placement seen is the one expected: the same side, and each length within half a pixel. */
function placedAs(seen: Exclude<Settles, 'leaving'>, expected: Exclude<Settles, 'leaving'>): boolean {
  if (!seen || !expected) return seen === expected;
  const near = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 0.5 : a === b);
  const keys = new Set([...Object.keys(seen), ...Object.keys(expected)]);
  return [...keys].every((key) => near((seen as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key]));
}

/**
 * Where a further surface drawn in the first frame after a change is not where it settles, by more than half a pixel on
 * any edge (or drawn in one and not the other): `undefined` where it is.
 */
function lateSpan(frames: (Span | null)[]): { first: Span | null; settled: Span | null } | undefined {
  const first = frames[0] ?? null;
  const settled = frames.at(-1) ?? null;
  if (!first || !settled) return first === settled ? undefined : { first, settled };
  return (Object.keys(first) as (keyof Span)[]).some((key) => Math.abs(first[key] - settled[key]) > 0.5) ? { first, settled } : undefined;
}

test.describe('resize observer reports write no size', () => {
  for (const subject of SUBJECTS) {
    test(`${subject.name}: in a box of fixed size whose width, text, direction and zoom change, no frame leaves a change of size undelivered — the browser reports no "ResizeObserver loop" error`, async ({ page }) => {
      test.fail(!!subject.known, subject.known);
      if (placedOf(subject)) expect([subject.placedStart, subject.placedEnd].filter((each) => each !== undefined), 'a subject that places a surface states where its start edge settles (placedStart), or its end edge where its placement aligns that one (placedEnd)').toHaveLength(1);
      if (subject.surfaces) expect(placedOf(subject), 'a subject that names further surfaces places one (PLACED)').toBeDefined();
      const spec = loadSpec(subject.spec ?? subject.tag.replace(/^tanrei-/, ''));
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => {
        if (/ResizeObserver/.test(error.message)) pageErrors.push(error.message);
      });
      await mountFixtures(page, spec, { fixtures: [], reducedMotion: !subject.motion });
      const seen = await run(page, subject);
      test.info().annotations.push({ type: 'probe', description: JSON.stringify({ errors: seen.errors.length, pageErrors: pageErrors.length, mount: seen.mount, steps: seen.steps.map(({ frames, errors }) => `${frames}/${errors}`).join(' ') }) });
      const placed = placedOf(subject);
      // As it is first drawn, counted from the first frame that draws it (none drawn: the one frame read last, which is
      // reported).
      const mountEdges = seen.mountEdges.slice(seen.mountEdges.findIndex((edges) => edges !== null));
      if (placed) {
        // The settled start edge and end room of each change, and `!` where the first frame drew another edge.
        const settled = (frames: (Edges | null)[]) => {
          const last = frames.at(-1);
          return `${last ? `${last.start}|${last.end}` : '-'}${lateEdges(frames) ? '!' : ''}`;
        };
        test.info().annotations.push({ type: 'edges', description: JSON.stringify({ mount: settled(mountEdges), steps: seen.steps.map(({ edges }) => settled(edges)).join(' ') }) });
      }
      expect(seen.errors).toEqual([]);
      expect(pageErrors).toEqual([]);
      if (placed) {
        // Its surface's start edge, its end edge's room in the window and its top, drawn in the frame of each change
        // where they settle (MOT-3 for its first frame drawn): one a frame late is a bug whatever the frames count. Soft,
        // so that the frame count below is reported for the same run; it fails the test all the same.
        const late = [
          { change: 'drawn first', ...lateEdges(mountEdges) },
          ...seen.steps.map(({ edges }, i) => ({ change: JSON.stringify(subject.steps[i]), ...lateEdges(edges) })),
        ].filter((each) => 'first' in each);
        expect.soft(late, `the changes after which ${placed.surface} is drawn in its first frame other than where it settles against ${placed.anchor}`).toEqual([]);
        // And where it settles is where its placement puts it: a surface drawn at another edge from the frame of a
        // change on passes the check above. Soft too.
        const [edge, expected] = subject.placedEnd === undefined ? (['start', subject.placedStart ?? Number.NaN] as const) : (['toEnd', subject.placedEnd] as const);
        const misplaced = [
          { change: 'drawn first', ...misplacedEdge(mountEdges, edge, expected) },
          ...seen.steps.map(({ edges }, i) => ({ change: JSON.stringify(subject.steps[i]), ...misplacedEdge(edges, edge, expected) })),
        ].filter((each) => 'settled' in each);
        const named = edge === 'start' ? 'start' : 'end';
        expect.soft(misplaced, `the changes after which ${placed.surface}'s ${named} edge settles other than ${expected}px from ${placed.anchor}'s ${named} edge`).toEqual([]);
        for (const [i, surface] of (subject.surfaces ?? []).entries()) {
          // Read from the first frame the placed surface is drawn in, as it is (`mountEdges`).
          const first = seen.mountSurfaces[i]!.slice(seen.mountSurfaces[i]!.length - mountEdges.length);
          const changes = [
            { change: 'drawn first', frames: first, expected: surface.first },
            ...seen.steps.map(({ surfaces }, j) => ({
              change: JSON.stringify(subject.steps[j]),
              frames: surfaces[i]!,
              // The last step up to this one that states where it settles.
              expected: subject.steps.slice(0, j + 1).reduce<Settles>((was, step) => (step.settles && surface.name in step.settles ? step.settles[surface.name]! : was), surface.first),
            })),
          ];
          const settled = changes.map(({ frames, expected }) => (expected === 'leaving' ? ('leaving' as const) : placementOf(frames.at(-1) ?? null)));
          test.info().annotations.push({ type: surface.name, description: JSON.stringify(settled) });
          // Its edges drawn in the frame of each change where they settle, as the placed surface's are. Soft too.
          const lateSurface = changes.filter(({ expected }) => expected !== 'leaving').map(({ change, frames }) => ({ change, ...lateSpan(frames) })).filter((each) => 'first' in each);
          expect.soft(lateSurface, `the changes after which ${surface.surface} is drawn in its first frame other than where it settles against ${surface.anchor}`).toEqual([]);
          // And where it settles is where the subject says. Soft too.
          const elsewhere = changes
            .map(({ change, expected }, j) => ({ change, expected, settled: settled[j]! }))
            .filter(({ expected, settled }) => expected !== 'leaving' && settled !== 'leaving' && !placedAs(settled, expected));
          expect.soft(elsewhere, `the changes after which ${surface.surface} settles against ${surface.anchor} other than the subject says`).toEqual([]);
        }
      }
      if (subject.fit) {
        const fit = subject.fit;
        // What it fits, as it is first drawn and after each change: read in the last frame of each, against the last
        // step up to it that states it.
        const changes = [
          { change: 'drawn first', frames: seen.mountFits, expected: fit.first },
          ...seen.steps.map(({ fits }, j) => ({
            change: JSON.stringify(subject.steps[j]),
            frames: fits,
            expected: subject.steps.slice(0, j + 1).reduce<Fitted>((was, step) => step.fits ?? was, fit.first),
          })),
        ].map(({ change, frames, expected }) => ({ change, expected, settled: frames.at(-1) ?? null }));
        test.info().annotations.push({ type: 'fit', description: JSON.stringify(changes.map(({ settled }) => (settled ? `${settled.length}/${settled.shown}` : null))) });
        // Soft, so that the frame count below is reported for the same run; it fails the test all the same.
        const as = (settled: Fitted | null, { length, shown }: Fitted) => !!settled && Math.abs(settled.length - length) <= 0.5 && settled.shown === shown;
        const otherwise = changes.filter(({ expected, settled }) => !as(settled, expected));
        expect.soft(otherwise, `the changes after which ${fit.box} settles at another length, or shows another number of items, than the subject says`).toEqual([]);
      }
      // Once its entrance has ended, for a subject that enters: nothing it draws changes after it.
      expect(seen.mount, subject.enters ? 'the frames that changed what it draws once its entrance had ended' : 'the frames that changed what it draws from the first one it is drawn in').toBe(subject.enters ? 0 : 1);
      // Each change is drawn whole in the frame of the change: nothing it draws changes again in a later frame.
      expect(
        seen.steps.map(({ frames }, i) => ({ change: JSON.stringify(subject.steps[i]), frames })).filter(({ frames }) => frames > 1),
        'the changes drawn in more than one frame',
      ).toEqual([]);
    });
  }
});
