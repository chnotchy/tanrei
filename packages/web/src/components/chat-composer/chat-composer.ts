import { type PropertyDeclarations, type PropertyValues, type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import {
  AnimatedSize,
  BUTTON_VARIANTS,
  CoalescedSync,
  FieldControlController,
  FieldProviderController,
  type FieldState,
  GROUP_PLACE,
  type GroupPlace,
  type PlacingGroup,
  SystemWatchController,
  WordsController,
  compChoice,
  countWork,
  giveAttributes,
  giveVariant,
  motionReduced,
  readInPhase,
  readTogether,
  report,
  SETTLING,
  syncFocusStyle,
  takeBack,
} from '../../primitives/index.js';
import { ComposedElement, composedHost, exported } from '../../primitives/composed.js';
import { delegatedAria, delegatesAria } from '../../primitives/delegated-aria.js';
import { FacesWatch } from '../../primitives/faces.js';
import { acceptConverter, fileKind } from '../../primitives/file-format.js';
import { FILE_ITEM_TAKE_FOCUS, FILE_ITEM_UPDATE, type FileItemGiven, giveFileItem } from '../../primitives/file-item-holder.js';
import { FormDisabledController } from '../../primitives/form-disabled.js';
import { hiddenHost } from '../../primitives/hidden.js';
import { TanreiButton } from '../button/button.js';
import { TanreiEmbeddedTextInput } from '../embedded-text-input/embedded-text-input.js';
import { TanreiFileItem, type TanreiFileItemDetail, type TanreiFileItemForm, type TanreiFileItemStatus } from '../file-item/file-item.js';
import { TanreiFilePicker, type TanreiFilePickerRefused, type TanreiFilePickerRejectDetail, type TanreiFilePickerRejectReason, type TanreiFilePickerSelectDetail } from '../file-picker/file-picker.js';
import { measuredSheet, stackedSheet, styles } from './chat-composer.styles.js';
import { disabledWaitsWhileFocused } from '../../primitives/disabled-while-focused.js';
import { DEBUG } from '../../primitives/debug.js';

// The members' own types are the chat composer's where an item's prop or an event's detail is the member's.
export type { TanreiFileItemDetail, TanreiFileItemForm, TanreiFileItemStatus };

/** Where the actions stand in the capsule (CCM-2, CCM-3). */
export type TanreiChatComposerLayout = 'inline' | 'stacked';
/** What Enter does on a hardware keyboard (CCM-12). */
export type TanreiChatComposerSendKey = 'enter' | 'modifier';
/** Whether files can be attached, and who holds them (CCM-21, CCM-22). */
export type TanreiChatComposerAttachments = 'none' | 'own' | 'given';
/** The form of the File items the chat composer draws itself (CCM-44). */
export type TanreiChatComposerAttachmentForm = 'auto' | 'tile' | 'row';
/** Why what the chat composer holds cannot be sent — names for the product's code, never words (CCM-9). */
export type TanreiChatComposerReason = 'disabled' | 'sending' | 'blocked' | 'empty' | 'length' | 'uploading' | 'failed';
/** Why a file was refused — a name for the product's code, never words: its kind, its size, or how many there were. */
export type TanreiChatComposerRejectReason = TanreiFilePickerRejectReason;
/** A file that was refused, with the reason: what `reject` carries and `addFiles()` answers with. */
export type TanreiChatComposerRefused = TanreiFilePickerRefused;
/** `send`: the text exactly as written, and the attachments in the order of the strip — the kept `File`s while `attachments` is `own`, the values of the File items that have not failed while it is `given`. */
export interface TanreiChatComposerSendDetail {
  value: string;
  attachments: File[] | string[];
}
/** `sendablechange`, `sendblocked`: whether it can be sent, and each reason it cannot. */
export interface TanreiChatComposerSendableDetail {
  sendable: boolean;
  reasons: TanreiChatComposerReason[];
}
/** `select`: the files of one arrival that passed, in the order they came. */
export interface TanreiChatComposerSelectDetail {
  files: File[];
}
/** `reject`: the files of one arrival that were refused, each with its reason. */
export interface TanreiChatComposerRejectDetail {
  files: TanreiChatComposerRefused[];
}
/** `attachmentschange`: the files the chat composer now keeps, in order. */
export interface TanreiChatComposerAttachmentsChangeDetail {
  files: File[];
}

const ITEM = 'tanrei-file-item';
const BUTTON = 'tanrei-button';
const PREFIX = '--tanrei-comp-chat-composer';
const LAYOUTS: readonly string[] = ['inline', 'stacked'];
const SEND_KEYS: readonly string[] = ['enter', 'modifier'];
const ATTACHMENTS: readonly string[] = ['none', 'own', 'given'];
const FORMS: readonly string[] = ['auto', 'tile', 'row'];
const STATUSES: readonly string[] = ['pending', 'uploading', 'done', 'error'];
/** CCM-6, CCM-7, CCM-17: the glyphs of the Buttons it brings, by their names in the system's icon set. */
const GLYPHS = { send: 'send', stop: 'stop', attach: 'attach_file' } as const;
/** The named slots that hold the product's own Buttons. */
const SLOTS = ['leading', 'trailing', 'attach', 'send', 'stop'] as const;
type SlotName = (typeof SLOTS)[number];

/**
 * Each member's documented parts, from the member's own list, each under the member's name: `container`, `label`
 * and `icon` are parts of two or three of them, and `container` is the chat composer's own.
 */
const prefixed = (member: { readonly parts: readonly string[] }, prefix: string) => exported(member, Object.fromEntries(member.parts.map((part) => [part, { as: `${prefix}-${part}` }])));
const INPUT_PARTS = prefixed(TanreiEmbeddedTextInput, 'input');
const PICKER_PARTS = prefixed(TanreiFilePicker, 'picker');
const ITEM_PARTS = prefixed(TanreiFileItem, 'item');
const ATTACH_PARTS = prefixed(TanreiButton, 'attach');
const SEND_PARTS = prefixed(TanreiButton, 'send');

/** CCM-22: a limit of the files it keeps is a number above zero; anything else sets none. */
const limit = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

/** CCM-18: the user-perceived characters of a text: grapheme clusters, where the browser segments them, and code points where it does not. */
function graphemes(text: string): number {
  if (!text) return 0;
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(text: string): Iterable<unknown> } }).Segmenter;
  if (!Segmenter) return [...text].length;
  let count = 0;
  for (const _ of new Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) count++;
  return count;
}

/** Whether focus is on `element` or inside it, its shadow root included. */
function holdsFocus(element: Element): boolean {
  const active = (element.getRootNode() as Document | ShadowRoot).activeElement;
  return !!active && element.contains(active);
}

/** A file the chat composer keeps (CCM-22), or one the last arrival refused, with the reason. */
interface Own {
  file: File;
  reason: TanreiChatComposerRejectReason | null;
}
/** What was announced of a File item last (CCM-30). */
interface Known {
  status: string;
  errorText: string;
}
type Item = Element & Partial<Pick<TanreiFileItem, 'value' | 'name' | 'status' | 'statusText' | 'errorText' | 'retryable' | 'updateComplete'>> & { [FILE_ITEM_TAKE_FOCUS]?: () => boolean };
/** A File item's prop, from the element or — before it is defined — from its attribute. */
const itemText = (item: Item, prop: 'name' | 'status' | 'statusText' | 'errorText' | 'value', attribute: string) => String(item[prop] ?? item.getAttribute(attribute) ?? '');
const itemStatus = (item: Item) => {
  const status = itemText(item, 'status', 'status');
  return STATUSES.includes(status) ? status : 'pending';
};
const itemRetryable = (item: Item) => (typeof item.retryable === 'boolean' ? item.retryable : item.hasAttribute('retryable'));
/** CCM-25: focus into a File item that stays — its remove action. */
const takeFocus = (item: Item): boolean => {
  if (item[FILE_ITEM_TAKE_FOCUS]) return item[FILE_ITEM_TAKE_FOCUS]();
  (item as HTMLElement).focus();
  return holdsFocus(item);
};
/** CCM-22: the same file — the same name, size and time of last change, as the browser reports them. */
const sameFile = (a: File, b: File) => a === b || (a.name === b.name && a.size === b.size && a.lastModified === b.lastModified);
/** CCM-22, CCM-31: each reason's key of the product's words. */
const REASON_WORDS = { type: 'fileTypeErrorText', size: 'fileSizeErrorText', count: 'fileCountErrorText' } as const;

/** CCM-35: what marks a File item that leaves, and the glyph that goes out — drawn until its motion ends, and counted in nothing. */
const LEAVING = 'data-leaving';
/** CCM-35: what takes a File item the product has just added out of the layout, for one measure in one task. */
const AWAY = 'data-tanrei-away';

/** CCM-35: the names of the element's own motions, as a test or a product's tools see them. */
const FADE = 'chat-composer-item-fade';
const MOVE = 'chat-composer-item-move';
const GLYPH_FADE = 'chat-composer-glyph-fade';

/** Whether motion is reduced for this person (MOT-6). */

/** CCM-35: how long one of the element's own motions takes, in milliseconds, and its curve, as the cascade computes them. */
interface Timing {
  duration: number;
  easing: string;
}
/** CCM-35: what is drawn of a File item: its box, and its opacity. */
interface Drawn {
  rect: DOMRect;
  opacity: number;
}
/**
 * CCM-35: the strip as it was drawn before a change of its items, for the motion the update that draws the change
 * starts — each item's box and opacity, the items that arrive and those that leave (elements, or the kept files whose
 * File items are drawn by the update).
 */
interface StripPlan {
  first: Map<Element, Drawn>;
  arriving: Set<Element | Own>;
  leaving: Set<Element | Own>;
}
/** CCM-35: a product's File item that leaves, put back where it stood, with what was set on it to give back. */
interface Departure {
  inert: boolean;
  hidden: string | null;
  style: string | null;
}

/** A time the cascade computed (`0.4s`, `400ms`), in milliseconds. */
const millis = (time: string | undefined) => {
  const value = Number.parseFloat(time ?? '');
  if (!Number.isFinite(value)) return 0;
  return time?.trim().endsWith('ms') ? value : value * 1000;
};

/** `element.animate()`, with the standard curve where the engine cannot read the one the cascade gave. */
function animateSafely(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation {
  try {
    return element.animate(frames, options);
  } catch {
    return element.animate(frames, { ...options, easing: 'ease' });
  }
}

/** `multiple` is true unless it is said to be false: an attribute that is there says true, and `multiple="false"` false. */
const DEFAULT_TRUE = { fromAttribute: (value: string | null) => value !== 'false' };

/** The canvas the placeholder is measured on (`placeholderWidths()`), made the first time; null where there is none. */
let measuring: CanvasRenderingContext2D | null | undefined;

/**
 * CCM-1: how wide the typing area lays out `text`, its placeholder (ETI-22), in `typeface`, the typing area's computed
 * text style: at its most, its longest line; at its least, broken anywhere, its widest character. Measured on a canvas
 * from the member's computed style, so that the chat composer reads no token of its member and lays out no box of its
 * own for it, whose size a resize report would carry after the member's. [0, 0] for no text or no canvas.
 */
const placeholderWidths = (text: string, typeface: CSSStyleDeclaration): [number, number] => {
  measuring ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!text || !measuring) return [0, 0];
  const context = measuring;
  context.font = `${typeface.fontStyle} ${typeface.fontWeight} ${typeface.fontSize} ${typeface.fontFamily}`;
  // Letter spacing after every character, as the layout adds it; a canvas leaves it out.
  const spacing = parseFloat(typeface.letterSpacing) || 0;
  const width = (run: string) => context.measureText(run).width + spacing * [...run].length;
  return [Math.max(...text.split('\n').map(width)), Math.max(...[...text].map(width))];
};

/**
 * Lets a person write a message and send it, in one capsule that holds everything. Built from an Embedded text input
 * (`<tanrei-embedded-text-input>`) — the typing, which grows with what is written — a File picker
 * (`<tanrei-file-picker>`) and File items (`<tanrei-file-item>`) — the attachments, as a strip at the top of the
 * capsule — and Buttons (`<tanrei-button>`): the send button, the stop button in its place, the attach button, and the
 * product's own in its slots. It adds what ties them: the capsule, which is its own part and shows the typing area's
 * focus on its edge; whether what it holds can be sent, and why not; the files it keeps; the counter; one live
 * region; and the form's value. **It never sends**: `send` hands the text and the attachments to the product.
 *
 * Contract: specs/chat-composer.spec.json.
 *
 * ```html
 * <tanrei-chat-composer label="Message" placeholder="Write a message" send-label="Send"
 *   attachments="own" attach-label="Attach files" remove-label="Remove">
 *   <tanrei-button slot="leading" variant="text" label="Mention someone"><span slot="icon">alternate_email</span></tanrei-button>
 * </tanrei-chat-composer>
 * ```
 *
 * `layout="inline"` (the default) puts every action on the line being written; `layout="stacked"` keeps the send
 * button on that line and puts everything else in a row beneath it, inside the capsule. A capsule narrower than
 * `comp.chat-composer.layout.inline-min-width`, or whose actions would leave the typing area less than
 * `comp.chat-composer.layout.input-min-width`, is laid out stacked whatever `layout` says; a stacked composer with
 * nothing for the row beneath is drawn as an inline one. Tab moves through it in the order it is drawn.
 *
 * Enter sends and Shift+Enter begins a new line; with `send-key="modifier"` Enter begins a new line. Control+Enter and
 * Command+Enter send under both. An input method's Enter never sends, and neither does the return key of an on-screen
 * keyboard: both are the embedded text input's to tell. A request by the keyboard while the message cannot be sent
 * emits `sendblocked` with the reasons, unless there is simply nothing to send.
 *
 * `attachments="own"`: the composer keeps the files a person attaches — chosen, dropped on the capsule or pasted — and
 * draws a File item for each (`attachment-form`: a tile with its picture for an image, a row for anything else); a
 * refused file is a failed row with the product's sentence for its reason. `files` reads the kept files,
 * `addFiles(files)` hands files over and answers with the refused, `clear()` empties the text and the files.
 * `attachments="given"`: the File items are `<tanrei-file-item>` children the product adds on `select` and removes on
 * an item's `remove`, each with its status and progress; nothing can be sent while one is uploading, or has failed and
 * can be tried again.
 *
 * A File item that is added or removed changes the capsule's height in one motion, the row being written keeping its
 * place against the capsule's bottom edge: the item fades in at its place or out where it was drawn, and the items that
 * stay move to their new places. What assistive technology, focus and `sendable` get changes at once. While one of the
 * product's items leaves, the chat composer puts the product's own `<tanrei-file-item>` element back where it stood,
 * as its child, for the length of the motion — `inert`, `aria-hidden="true"` and `data-leaving` — then removes it and
 * gives back what it had: read the items as `tanrei-file-item:not([data-leaving])` meanwhile. When the send and the
 * stop button change places, only the glyph of the Button it brings cross-fades. Under reduced motion all of it is at
 * once.
 *
 * Form-associated: it submits the text under `name` and, while `attachments` is `own`, each kept file under
 * `files-name`; after `send` — unless that was cancelled — it asks its form to submit, and then does not empty itself.
 * Inside a `<tanrei-field>` it takes the field's label, help, error and `disabled`.
 *
 * Without script, and until the element is defined, a `<textarea>` and a submit `<button>` the product wrote as its
 * children are the form; when it is defined it takes the text area's text and hides and disables both.
 *
 * @tag tanrei-chat-composer
 * @slot leading - The product's own Buttons after the attach button: before the typing area in the inline layout, at the start of the row beneath it in the stacked one. Laid out and never restyled.
 * @slot trailing - The product's own Buttons before the send button in the inline layout, and at the end of the row beneath the typing area in the stacked one. Laid out and never restyled.
 * @slot attach - The product's own Button in place of the attach button the chat composer brings. Exactly one; it opens the browser's picker. Not drawn while `attachments` is `none`.
 * @slot send - The product's own Button in place of the send button the chat composer brings. Exactly one; it sends, and is disabled while nothing can be sent.
 * @slot stop - The product's own Button in place of the stop button the chat composer brings, shown in the send button's place while `sending` and `stoppable` are set. Exactly one.
 * @slot - While `attachments` is `given`: the attachments, `<tanrei-file-item>` children, in order. Anything else is not drawn, and while `attachments` is `own` or `none` nothing here is.
 * @csspart container - The capsule: the one container the chat composer draws, behind everything it holds.
 * @csspart strip - The strip of attachments at the top of the capsule.
 * @csspart counter - The number of characters, and the limit.
 * @csspart embedded-text-input - The typing area: the `<tanrei-embedded-text-input>` it is built from.
 * @csspart file-picker - The `<tanrei-file-picker>` it is built from, around the attach button.
 * @csspart file-item - A File item the chat composer drew itself, while `attachments` is `own`: a `<tanrei-file-item>` it is built from.
 * @csspart button - Each `<tanrei-button>` the chat composer brings: the attach button, and the send or the stop button.
 * @csspart attach-button - The attach button the chat composer brings.
 * @csspart send-button - The send button the chat composer brings.
 * @csspart stop-button - The stop button the chat composer brings, in the send button's place.
 * @exportparts tanrei-embedded-text-input input: input-input
 * @exportparts tanrei-file-picker container: picker-container, icon: picker-icon, label: picker-label, supporting-text: picker-supporting-text, selection-text: picker-selection-text
 * @exportparts tanrei-file-item container: item-container, media: item-media, icon: item-icon, preview: item-preview, headline: item-headline, supporting-text: item-supporting-text, status-icon: item-status-icon, progress: item-progress, action: item-action
 * @exportparts tanrei-button container: attach-container, label: attach-label, icon: attach-icon
 * @exportparts tanrei-button container: send-container, label: send-label, icon: send-icon
 * @attr {string} form - The id of the form the chat composer belongs to, where it stands outside it: the platform's own attribute. The `form` property is read-only and returns the form element.
 * @attr {string} files-name - Web only: the name each kept file is submitted under, while `attachments` is `own` and the chat composer stands in a form. Without it no file is submitted.
 * @fires input - The person changed the text: the typing area's own `input` event, which leaves the element as it is. Read the new text from `event.target.value`. Never when `value` is set, and not when the chat composer empties itself after `send`.
 * @fires {CustomEvent<TanreiChatComposerSendDetail>} send - The person sent what the chat composer holds, by the send button or the keyboard, while it could be sent. `detail.value` is the text exactly as written; `detail.attachments` the kept `File`s (`own`) or the values of the File items that have not failed (`given`), in the order of the strip. Bubbles; cancelable — a cancelled one keeps the content and asks no form to submit.
 * @fires {CustomEvent} stop - The person activated the stop button while `sending` and `stoppable` were set. The product stops what is under way and sets `sending`. Bubbles.
 * @fires {CustomEvent<TanreiChatComposerSendableDetail>} sendablechange - Whether what the chat composer holds can be sent changed, or the reasons it cannot did: `detail.sendable`, and `detail.reasons` by name — `disabled`, `sending`, `blocked`, `empty`, `length`, `uploading`, `failed`. Bubbles. Never when it is first drawn.
 * @fires {CustomEvent<TanreiChatComposerSendableDetail>} sendblocked - The person asked to send by the keyboard while it could not be sent for a reason other than being empty or disabled; `detail.reasons` says why. Bubbles.
 * @fires {CustomEvent<TanreiChatComposerSelectDetail>} select - Files were chosen in the picker, dropped on the capsule or pasted, and passed. Once per arrival; `detail.files` is a `File[]` — while `attachments` is `own`, the files newly kept. Bubbles.
 * @fires {CustomEvent<TanreiChatComposerRejectDetail>} reject - Files of one arrival were refused. Once, after `select` where both happen; `detail.files` is `{ file, reason }[]`, the reason `type`, `size` or `count`. Bubbles.
 * @fires {CustomEvent<TanreiChatComposerAttachmentsChangeDetail>} attachmentschange - While `attachments` is `own`: the kept files changed by what a person did — an arrival that kept a file, or a kept file removed by its File item. `detail.files` is the `File[]` now kept. Bubbles. Never for `addFiles()`, `clear()`, the emptying after `send` or a reset.
 */
export class TanreiChatComposer extends ComposedElement implements PlacingGroup {
  static override styles = [composedHost, styles, hiddenHost];

  /** CCM-36: the one control the form meets. Its members stand in its shadow root, or are the product's own children, and take no part in a form. */
  static formAssociated = true;

  /**
   * Its parts, once: its own three, each member's host, and what each member exports.
   *
   * @internal
   */
  static readonly parts: readonly string[] = [
    'container',
    'strip',
    'counter',
    'embedded-text-input',
    'file-picker',
    'file-item',
    'button',
    'attach-button',
    'send-button',
    'stop-button',
    ...INPUT_PARTS.names,
    ...PICKER_PARTS.names,
    ...ITEM_PARTS.names,
    ...ATTACH_PARTS.names,
    ...SEND_PARTS.names,
  ];

  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'files-name'];
  }

  static override properties: PropertyDeclarations = {
    value: { type: String },
    label: { type: String },
    placeholder: { type: String },
    layout: { type: String, reflect: true },
    minRows: { type: Number, attribute: 'min-rows' },
    maxRows: { type: Number, attribute: 'max-rows' },
    maxLength: { type: Number, attribute: 'max-length' },
    counter: { type: Boolean },
    sendKey: { type: String, attribute: 'send-key' },
    attachments: { type: String, reflect: true },
    attachmentForm: { type: String, attribute: 'attachment-form' },
    multiple: { attribute: 'multiple', converter: DEFAULT_TRUE },
    accept: { converter: acceptConverter },
    maxSize: { type: Number, attribute: 'max-size' },
    maxFiles: { type: Number, attribute: 'max-files' },
    sending: { type: Boolean, reflect: true },
    stoppable: { type: Boolean },
    blocked: { type: Boolean },
    keepAfterSend: { type: Boolean, attribute: 'keep-after-send' },
    disabled: { type: Boolean, reflect: true },
    error: { type: Boolean, reflect: true },
    sendLabel: { type: String, attribute: 'send-label' },
    stopLabel: { type: String, attribute: 'stop-label' },
    attachLabel: { type: String, attribute: 'attach-label' },
    removeLabel: { type: String, attribute: 'remove-label' },
    retryLabel: { type: String, attribute: 'retry-label' },
    typeErrorText: { type: String, attribute: 'type-error-text' },
    sizeErrorText: { type: String, attribute: 'size-error-text' },
    countErrorText: { type: String, attribute: 'count-error-text' },
    announcement: { type: String },
    name: { type: String, reflect: true },
    typing: { state: true },
    receiving: { state: true },
    narrow: { state: true },
    count: { state: true },
  };

  /** @from tanrei-embedded-text-input.value */
  // The value is the typing area's at every moment — what was last set here until the typing area has taken it,
  // and from then on what it holds, so that `event.target.value` is the new text in every listener of `input`.
  get value(): string {
    if (this.pending) return this.given;
    return this.input?.value ?? this.given;
  }

  set value(value: string) {
    const text = value === null || value === undefined ? '' : String(value);
    const input = this.input;
    if (!this.pending && input && input.value === text) return;
    this.given = text;
    this.pending = true;
  }

  /** @from tanrei-embedded-text-input.label */
  label = '';

  /** @from tanrei-embedded-text-input.placeholder */
  placeholder = '';

  /** Where the actions stand in the capsule. `inline` (the default, and every value it does not know): on the line being written — the attach button and the leading actions before the typing area, the counter, the trailing actions and the send button after it. `stacked`: the typing area and the send button on one line, and everything else in a row beneath them, inside the capsule. A capsule too narrow for inline is laid out stacked whatever this says; the number of lines never changes the layout. */
  layout: 'inline' | 'stacked' = 'inline';

  /** @from tanrei-embedded-text-input.minRows */
  minRows = 1;

  /** The most lines the typing area grows to before it scrolls inside itself (`max-rows`). Given to the embedded text input as its `maxRows`, with a default of the chat composer's own: six lines. 0 sets no limit. */
  maxRows = 6;

  /** The most user-perceived characters a message may hold (`max-length`); 0 is no limit. It refuses no edit and shortens no paste: text beyond it stays, is marked, and stops sending until the person has cut it. */
  maxLength = 0;

  /** Draws the number of characters, and `maxLength` where one is set, before the trailing actions. */
  counter = false;

  /** What Enter does on a hardware keyboard (`send-key`). `enter` (the default, and every value it does not know): Enter sends and Shift+Enter begins a new line. `modifier`: Enter begins a new line and Control+Enter or Command+Enter sends. Control+Enter and Command+Enter send under both. */
  sendKey: 'enter' | 'modifier' = 'enter';

  /** Whether files can be attached, and who holds them. `none` (the default, and every value it does not know): text alone. `own`: the chat composer keeps the files a person attached and draws a File item for each, and `send` carries them. `given`: the product gives the File items as children and the chat composer lays them out and keeps no file. */
  attachments: 'none' | 'own' | 'given' = 'none';

  /** The form of the File items the chat composer draws itself, while `attachments` is `own` (`attachment-form`). `auto` (the default, and every value it does not know): a tile with its picture for an image, a row for every other file. `tile`: every file a tile. `row`: every file a row, and no picture. A refused file is a row under every value. */
  attachmentForm: 'auto' | 'tile' | 'row' = 'auto';

  /** Whether more than one file can be attached. Given to the file picker as its `multiple`; the default is true (`multiple="false"` says false). */
  multiple = true;

  /** @from tanrei-file-picker.accept */
  accept: string[] = [];

  /** @from tanrei-file-picker.maxSize */
  maxSize: number | null = null;

  /** @from tanrei-file-picker.maxFiles */
  maxFiles: number | null = null;

  /** What was sent is on its way, or its answer is still arriving: the product's to set and to clear. While it is set nothing more can be sent; the typing area stays open. */
  sending = false;

  /** While `sending` is set, puts a stop button in the send button's place, which asks the product to stop what is under way (`stop`). Ignored while `sending` is not set. */
  stoppable = false;

  /** The product's own reason that nothing can be sent now. The send button is disabled and the send key sends nothing; the product says why in its own words. */
  blocked = false;

  /** Keeps the text and the attachments after `send` (`keep-after-send`), for a product that clears them itself (`clear()`) once it knows the message arrived. */
  keepAfterSend = false;

  /** Nothing can be written, attached, removed or sent: every member and every Button in a slot is disabled. Inside a Field, disable the Field. */
  disabled = false;

  /** Draws the capsule in its error condition and exposes the typing area as invalid. A Field sets it with its own error. It does not stop sending by itself: `blocked` does. */
  error = false;

  /** The accessible name of the send button the chat composer brings (`send-label`): this instance's words, else the product's (`setWords({ sendLabel })`). Tanrei has none: without them the button is drawn and works, and has no name. */
  sendLabel = '';

  /** The accessible name of the stop button the chat composer brings (`stop-label`): this instance's words, else the product's (`setWords({ stopLabel })`). */
  stopLabel = '';

  /** The accessible name of the attach button the chat composer brings (`attach-label`): this instance's words, else the product's (`setWords({ attachLabel })`). */
  attachLabel = '';

  /** @from tanrei-file-item.removeLabel */
  removeLabel = '';

  /** @from tanrei-file-item.retryLabel */
  retryLabel = '';

  /** While `attachments` is `own`: the sentence on the File item of a file refused for its kind (`type-error-text`): this instance's words, else the product's (`setWords({ fileTypeErrorText })`). */
  typeErrorText = '';

  /** While `attachments` is `own`: the sentence on the File item of a file refused for its size (`size-error-text`): this instance's words, else the product's (`setWords({ fileSizeErrorText })`). */
  sizeErrorText = '';

  /** While `attachments` is `own`: the sentence on the File item of a file refused because no more can be added (`count-error-text`): this instance's words, else the product's (`setWords({ fileCountErrorText })`). */
  countErrorText = '';

  /** A message assistive technology hears through the one live region when the product sets or changes it. Not drawn. */
  announcement = '';

  /** Web only: the name the text is submitted under. */
  name = '';

  /** CCM-42: the typing area has focus. */
  protected typing = false;
  /** CCM-23: files are dragged over the capsule. */
  protected receiving = false;
  /** CCM-4: the capsule is narrower than `layout.inline-min-width`, or than the inline layout needs beside the typing area. */
  protected narrow = false;
  /** CCM-43: how many File items the product gave. */
  protected count = 0;
  private readonly fieldset = new FormDisabledController(this);
  /** A disabled `<fieldset>` around the element, as the platform says it (src/primitives/form-disabled.ts). */
  protected get formDisabled(): boolean {
    return this.fieldset.byFieldset;
  }

  private readonly internals = this.attachInternals();

  /** CCM-31: the product's words, read where the instance gives none (src/primitives/words.ts). */
  private readonly words = new WordsController(this);

  /** CCM-6: the variant of the send button it brings is a choice the active design system makes; a system switch draws it again. */
  private readonly system = new SystemWatchController(this);

  /** CCM-28: what a field around the chat composer gives it (src/primitives/field.ts): the name while it has no `label` of its own, the description, the invalid and the disabled state. The chat composer is the field's one control. */
  private readonly field = new FieldControlController(this, { errorCondition: true, named: () => !!this.label.trim() });

  /**
   * CCM-28: the file picker inside asks as every control does, and the chat composer answers it in a field's place —
   * `disabled` alone — so that its question does not reach a field around the chat composer as a second control.
   */
  private readonly provider = new FieldProviderController(this, {
    controls: () => (this.picker ? [this.picker] : []),
    state: (): FieldState => ({ label: '', description: '', invalid: false, required: false, requiredText: '', disabled: this.isDisabled }),
    plain: () => null,
  });

  /** The value last set on the element, while the typing area has not taken it. */
  private given = '';
  private pending = false;
  /** CCM-22: the files it keeps while `attachments` is `own`, in order — handles, never read (CCM-40). */
  private kept: Own[] = [];
  /** CCM-22: the files the last arrival refused, in the order they were refused. Not kept. */
  private refused: Own[] = [];
  /** What the file picker's two events of one arrival said, until the arrival is over. */
  private arriving: { accepted: File[]; refused: TanreiChatComposerRefused[] } = { accepted: [], refused: [] };
  /** CCM-9: what it last said of whether it can be sent; undefined until it was first drawn. */
  private said: string | undefined;
  /** CCM-30: what each File item last said; one not in it is new. */
  private readonly known = new Map<Element, Known>();
  /** CCM-30: the chat composer has been presented: a File item that comes now was added. */
  private presented = false;
  /** CCM-30: the product's own sentence, set or changed in this turn; what the arrivals of this turn say. */
  private own: string | null = null;
  private arrived: string[] = [];
  /** CCM-38: the next message says no File item: the ones that are there came by a change of `attachments`. */
  private hush = false;
  private turn: ReturnType<typeof setTimeout> | undefined;
  /** CCM-25: the File item focus is on, as the last `focusin` said, and the items as they stood. */
  private held: Element | null = null;
  private stood: Element[] = [];
  /** CCM-23: the drags that entered and have not left. */
  private drags = 0;
  /** CCM-17: focus was on the button in the send button's place when the update began. */
  private sendHeld = false;
  /** CCM-4: focus was on a Button the layout is about to draw again. */
  private startHeld = false;
  /** CCM-41: one line of the typing area's text, as its native element computes it, and the shared rules written from it. */
  private line = '';
  private lineSheet: CSSStyleSheet | null = null;
  /** CCM-4: the width under which it is stacked, as a CSS length ('' while not yet measured), and the shared rules written from it. */
  private under = '';
  private underSheet: CSSStyleSheet | null = null;
  /** CCM-1: the line's least and most widths, as the track written on `.extent` ('' while not yet measured). */
  private extent = '';
  /** The measures have been asked for and not read yet: a second request of the turn is the same one. */
  private measureAsked = false;
  /**
   * CCM-1: the placeholder is measured on a canvas (`placeholderWidths()`), which no resize report follows: a face of the
   * typing area that arrives after it was measured in the fallback would leave the line as wide as the fallback drew it.
   * Measured again when a face's load ends, in that event's task — outside any resize report — and once the faces are
   * ready where it measured while one was loading; one subscription to the page's fonts for every connected watcher.
   */
  private readonly faces = new FacesWatch(() => this.measure());
  /** What the shared resize watch observes of this element: its capsule, its typing area, the parts beside it and the probes. */
  private watched: Element[] = [];
  /**
   * CCM-4: the inline size of each watched element, as the resize watch last reported it — read from its report, never
   * from the layout: the decision costs no read of its own, however many parts share the typing area's line.
   */
  private readonly sizes = new WeakMap<Element, number>();
  /** What the product's own Buttons in the slots were given, to take back (CCM-10, CCM-26). */
  private readonly lent = new Set<Element>();

  /**
   * The re-read of the product's File items (`readItems()`), once per turn however many items said they changed in it:
   * a chat composer of N items built, or N items changed at once, re-reads its N items once — not once per item, which
   * made the build O(N²). It runs in a microtask, before the next frame. What a handler decides from the items (whether
   * it can be sent, CCM-9) it reads from the items themselves, never from this re-read.
   */
  private readonly itemSyncs = new CoalescedSync(() => {
    if (this.isConnected) this.readItems();
  });

  /** CCM-43, CCM-25, CCM-3: a child that comes or goes — a File item, a Button in a slot — is drawn at once. */
  private readonly children$ = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => this.childrenChanged(records));

  /**
   * CCM-35, MOT-5: the box of the strip, whose height opens and closes when an item is added or removed — in the layout,
   * anchored at its start (the items that stay keep their place against the capsule's top edge, the row of the typing
   * area follows the box's end) — over the chat composer's resize tokens; at once under reduced motion (MOT-6).
   */
  private readonly stripSize = new AnimatedSize(this, {
    box: () => this.renderRoot?.querySelector<HTMLElement>('.strip-box') ?? null,
    anchor: () => 'start',
    duration: `var(${PREFIX}-motion-resize-duration)`,
    easing: `var(${PREFIX}-motion-resize-easing)`,
  });
  /** CCM-35: the kept and refused files whose File items are drawn, in the order drawn, those that leave included. */
  private shownOwn: Own[] = [];
  /** CCM-35: the files whose File items leave, drawn until their fade has ended. */
  private readonly leavingOwn = new Set<Own>();
  /** CCM-35: the product's File items that leave — put back where they stood until their fade has ended — with what was set on them. */
  private readonly leavingGiven = new Map<Element, Departure>();
  /** CCM-35: the product's File items the chat composer took away itself at the end of their leave: no change of the product's. */
  private readonly takenAway = new WeakSet<Node>();
  /** CCM-35: each File item's motions under way — its move to a new place, its fade. */
  private readonly itemMotions = new Map<Element, Animation[]>();
  /** CCM-35: the strip as it was drawn before a change of its items, for the update that draws the change. */
  private stripPlan: StripPlan | null = null;
  /** CCM-35: the strip's motion is waiting for File items that have just arrived to draw themselves. */
  private stripStarting = false;
  /** CCM-35: the glyph of the Button it brings in the send button's place, as it was drawn when the update began. */
  private glyphWas: { span: HTMLElement; text: string; opacity: number } | null = null;
  /** CCM-35: the glyph that goes out, drawn over the one that comes in until its fade has ended. */
  private ghost: HTMLElement | null = null;

  constructor() {
    super();
    this.addEventListener(FILE_ITEM_UPDATE, this.onItemUpdate);
    this.addEventListener('focusin', this.onFocusIn);
    this.addEventListener('focusout', this.onFocusOut);
    this.addEventListener('dragenter', this.onDragEnter);
    this.addEventListener('dragover', this.onDragOver);
    this.addEventListener('dragleave', this.onDragLeave);
    this.addEventListener('drop', this.onDrop);
  }

  // ─── What it reads ────────────────────────────────────────────────────────────────────────────────────────────

  /** CCM-5: its one embedded text input, once rendered. */
  private get input(): TanreiEmbeddedTextInput | null {
    return this.renderRoot?.querySelector<TanreiEmbeddedTextInput>('tanrei-embedded-text-input') ?? null;
  }

  /** CCM-7: its one file picker, while `attachments` is not none. */
  private get picker(): TanreiFilePicker | null {
    return this.renderRoot?.querySelector<TanreiFilePicker>('tanrei-file-picker') ?? null;
  }

  /** CCM-4: the capsule's width, watched (`sizeWatch`). */
  private get widthProbe(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.capsule > .width') ?? null;
  }

  private get capsule(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.capsule') ?? null;
  }

  /** Focus goes to the typing area (CCM-5). */
  protected override get control(): HTMLElement | null {
    return this.input;
  }

  /** Disabled by its own `disabled`, by a field around it, or by its form (CCM-26, CCM-28, CCM-36). */
  private get isDisabled(): boolean {
    // A fieldset's part is the platform's present answer, less the element's own attribute (src/primitives/form-disabled.ts),
    // so that the element unset by its property is enabled by that update and nothing is said twice (CCM-9).
    return this.disabled || this.field.disabled || this.formDisabled;
  }

  /** CCM-18, CCM-27, CCM-28: the capsule is in its error condition, and the typing area is invalid — by `error`, by a field's, or over the limit. */
  private get isError(): boolean {
    return this.error || this.field.invalid || this.over;
  }

  /** CCM-38: who holds the files; a value it does not know is none. */
  private get attaches(): TanreiChatComposerAttachments {
    return this.attachments === 'own' || this.attachments === 'given' ? this.attachments : 'none';
  }

  /** CCM-29: the group's name, and the typing area's — its own label, else the field's. */
  private get groupName(): string {
    return this.field.name(this.label).trim();
  }

  /** CCM-18: the limit, where one is set. */
  private get lengthLimit(): number {
    return typeof this.maxLength === 'number' && Number.isFinite(this.maxLength) && this.maxLength > 0 ? this.maxLength : 0;
  }

  /** CCM-18: the count is over the limit. */
  private get over(): boolean {
    const most = this.lengthLimit;
    return most > 0 && graphemes(this.value) > most;
  }

  /** CCM-19: the counter is drawn. */
  private get counts(): boolean {
    return this.counter && !this.isDisabled;
  }

  /** CCM-19: what the counter shows — the count, then a slash and the limit where one is set. */
  private get counterText(): string {
    const most = this.lengthLimit;
    return `${graphemes(this.value)}${most ? `/${most}` : ''}`;
  }

  /** CCM-4: the counter as wide as it is drawn with `maxLength` characters, or as it is now where no limit is set. */
  private get widestCount(): string {
    const most = this.lengthLimit;
    return most ? `${most}/${most}` : this.counterText;
  }

  /** The elements the product placed in a named slot. */
  private slotted(name: SlotName): HTMLElement[] {
    return [...this.children].filter((child): child is HTMLElement => child.slot === name);
  }

  /** CCM-21, CCM-43: the File items the product gave, in the order it gave them — and none unless `attachments` is `given`. */
  private get givenItems(): Item[] {
    return this.attaches === 'given' ? this.itemChildren : [];
  }

  /** The `tanrei-file-item` children the product wrote, whatever `attachments` says — but those that leave (CCM-35). */
  private get itemChildren(): Item[] {
    return [...this.children].filter((child) => child.localName === ITEM && !child.slot && !this.leavingGiven.has(child));
  }

  /** The File items it drew itself, in the order they are drawn — but those that leave (CCM-35). */
  private get ownItems(): Item[] {
    return [...(this.renderRoot?.querySelectorAll<HTMLElement>(`.strip > ${ITEM}:not([${LEAVING}])`) ?? [])];
  }

  /** CCM-7: the attach button is drawn. */
  private get attachShown(): boolean {
    return this.attaches !== 'none';
  }

  /** CCM-3: the row beneath would hold something — the attach button, a Button in either slot, or the counter. */
  private get rowHolds(): boolean {
    return this.attachShown || this.slotted('leading').length > 0 || this.slotted('trailing').length > 0 || this.counts;
  }

  /** CCM-3, CCM-4: it is laid out stacked — by `layout`, or because the capsule is too narrow for inline — and has something for the row beneath. */
  private get stacked(): boolean {
    return (this.layout === 'stacked' || this.narrow) && this.rowHolds;
  }

  /** CCM-12: what the embedded text input's Enter does; a value of `sendKey` it does not know is enter. */
  private get enterKey(): 'action' | 'line-break' {
    return this.sendKey === 'modifier' ? 'line-break' : 'action';
  }

  /** CCM-5: the most lines of the typing area — 0, or a number of at least its fewest. */
  private get mostRows(): number {
    const least = typeof this.minRows === 'number' && Number.isFinite(this.minRows) && this.minRows >= 1 ? this.minRows : 1;
    if (this.maxRows === 0) return 0;
    return typeof this.maxRows === 'number' && Number.isFinite(this.maxRows) && this.maxRows >= least ? this.maxRows : least;
  }

  /** CCM-19, CCM-28: the typing area's description — what the counter shows first, and the field's shown text last. */
  private get description(): string {
    return [this.counts ? this.counterText : '', this.field.description()].filter(Boolean).join(' ');
  }

  /** CCM-22: the room `maxFiles` leaves, which is what the file picker is given while the chat composer keeps the files. */
  private get room(): number | null {
    if (this.attaches !== 'own' || !this.multiple) return this.maxFiles;
    const most = limit(this.maxFiles);
    return most === null ? this.maxFiles : Math.max(0, Math.floor(most) - this.kept.length);
  }

  // ─── Whether it can be sent (CCM-9) ───────────────────────────────────────────────────────────────────────────

  /** CCM-9: each reason what it holds cannot be sent, by name; none while it can. */
  private reasons(): TanreiChatComposerReason[] {
    const reasons: TanreiChatComposerReason[] = [];
    if (this.isDisabled) reasons.push('disabled');
    if (this.sending) reasons.push('sending');
    if (this.blocked) reasons.push('blocked');
    const items = this.givenItems;
    const carried = this.attaches === 'own' ? this.kept.length : items.filter((item) => itemStatus(item) !== 'error').length;
    if (!/\S/.test(this.value) && carried === 0) reasons.push('empty');
    if (this.over) reasons.push('length');
    if (items.some((item) => itemStatus(item) === 'uploading')) reasons.push('uploading');
    if (items.some((item) => itemStatus(item) === 'error' && itemRetryable(item))) reasons.push('failed');
    return reasons;
  }

  /** Whether what it holds can be sent now, read-only: what the last `sendablechange` said. */
  get sendable(): boolean {
    return this.reasons().length === 0;
  }

  /** CCM-9: the answer or the reasons changed — said once, and never when it is first drawn. */
  private tellSendable() {
    const reasons = this.reasons();
    const key = reasons.join(',');
    const first = this.said === undefined;
    if (key === this.said) return;
    this.said = key;
    if (first) return;
    this.dispatchEvent(new CustomEvent<TanreiChatComposerSendableDetail>('sendablechange', { bubbles: true, composed: true, detail: { sendable: reasons.length === 0, reasons } }));
  }

  // ─── Sending (CCM-11 to CCM-17) ───────────────────────────────────────────────────────────────────────────────

  /**
   * CCM-11: a request to send — by the send button (`key` false) or by the keyboard. While it can be sent: `send`,
   * once, with the text exactly as it stands and the attachments in the order of the strip; then, in a form, the
   * form's submission (CCM-36), and outside one the emptying (CCM-15); then focus in the typing area (CCM-16). While
   * it cannot: nothing — but `sendblocked` for a request by the keyboard that a reason other than empty holds back (CCM-14).
   */
  private requestSend(key: boolean) {
    const reasons = this.reasons();
    if (reasons.length) {
      if (key && !reasons.includes('disabled') && reasons.some((reason) => reason !== 'empty')) {
        this.dispatchEvent(new CustomEvent<TanreiChatComposerSendableDetail>('sendblocked', { bubbles: true, composed: true, detail: { sendable: false, reasons } }));
      }
      return;
    }
    const attachments = this.attaches === 'own' ? this.files : this.givenItems.filter((item) => itemStatus(item) !== 'error').map((item) => itemText(item, 'value', 'value'));
    const proceed = this.dispatchEvent(new CustomEvent<TanreiChatComposerSendDetail>('send', { bubbles: true, composed: true, cancelable: true, detail: { value: this.value, attachments } }));
    const form = this.internals.form;
    if (proceed && form) {
      // CCM-36: as a submit button of the platform's own does — the form's validation, then its submit event. In a
      // form it does not empty itself, whatever keepAfterSend says.
      this.syncForm();
      form.requestSubmit();
    } else if (proceed && !this.keepAfterSend) this.empty();
    // CCM-16: the next message can be written at once.
    if (!this.isDisabled) this.input?.focus();
  }

  /** CCM-15: empties itself — the text, every file it keeps and every File item it drew. Emits nothing. */
  private empty() {
    this.value = '';
    if (this.kept.length || this.refused.length) {
      this.kept = [];
      this.refused = [];
    }
    this.arrived = [];
    this.requestUpdate();
  }

  /**
   * CCM-15: empties the chat composer as it empties itself after `send` — the text, every file it keeps and every File
   * item it drew — for a product that set `keep-after-send` and now knows the message arrived. Emits nothing and
   * announces nothing. The product's own File items (`attachments="given"`) are the product's to remove.
   */
  clear(): void {
    this.empty();
  }

  private readonly onSend = (event: Event) => {
    // A click of the product's own Button in the slot, or of the one it brings.
    if (this.isDisabled || (event.target as { disabled?: unknown } | null)?.disabled === true) return;
    this.requestSend(false);
  };

  /** CCM-17: the stop button asks the product to stop, and changes nothing itself. */
  private readonly onStop = () => {
    if (this.isDisabled || !(this.sending && this.stoppable)) return;
    this.dispatchEvent(new CustomEvent('stop', { bubbles: true, composed: true }));
  };

  // ─── The typing area (CCM-5, CCM-12, CCM-42) ──────────────────────────────────────────────────────────────────

  /** The person changed the text: the event leaves as it is, never copied; the counter, the limit and what can be sent follow. */
  private readonly onInput = () => {
    this.requestUpdate();
  };

  /** CCM-12: the embedded text input's action is a request to send. The event itself does not leave the element. */
  private readonly onAction = (event: Event) => {
    event.stopPropagation();
    this.requestSend(true);
  };

  /** The embedded text input's `change` and `rowschange` are not events of the chat composer: they are stopped at the shadow root. */
  private readonly stop = (event: Event) => event.stopPropagation();

  /**
   * CCM-41: the typing area is about to change its number of lines, and so its height: the embedded text input sends
   * `rowschange` before it changes. Stopped at the shadow root, and the typing area held (`holdInput()`).
   */
  private readonly onRows = (event: Event) => {
    event.stopPropagation();
    this.holdInput();
  };

  /** CCM-42: the capsule's edge is the focus indication of the typing area, however its focus was given. */
  private readonly onTypingFocus = () => {
    syncFocusStyle(this, this.capsule);
    this.typing = true;
  };

  private readonly onTypingBlur = () => {
    this.typing = false;
  };

  /**
   * CCM-24: a paste into the typing area that holds files and no plain text is an arrival, and inserts nothing; one
   * that holds text is the typing area's.
   */
  private readonly onPaste = (event: ClipboardEvent) => {
    const data = event.clipboardData;
    if (this.attaches === 'none' || this.isDisabled || !data) return;
    const files = [...(data.files ?? [])];
    if (!files.length || data.getData('text/plain')) return;
    event.preventDefault();
    this.take(files);
  };

  /**
   * CCM-5: a press on the capsule's own ground — its padding, the room beside a short text, the gaps of the strip — is
   * passed on to the typing area, which takes focus with the caret at the nearest point of its text (ETI-12). A press
   * on a Button, a File item or the counter is not. The press's default is prevented, so that focus is not taken away
   * again; the capsule shows no pressed state.
   */
  private readonly onGround = (event: MouseEvent) => {
    if (this.isDisabled || event.button !== 0) return;
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || target.getRootNode() !== this.renderRoot) return;
    // An element of its own tree that is a member, or the counter, is not ground.
    if (target.localName.includes('-') || target.closest('.counter, .announce')) return;
    event.preventDefault();
    this.input?.focusAt(event.clientX, event.clientY);
  };

  // ─── Files that arrive (CCM-21 to CCM-24) ─────────────────────────────────────────────────────────────────────

  /** The file picker's `select` and `reject` are answered here and do not leave the element as they are. */
  private readonly onPickerSelect = (event: Event) => {
    event.stopPropagation();
    this.arriving.accepted = [...(event as CustomEvent<TanreiFilePickerSelectDetail>).detail.files];
  };

  private readonly onPickerReject = (event: Event) => {
    event.stopPropagation();
    this.arriving.refused = [...(event as CustomEvent<TanreiFilePickerRejectDetail>).detail.files];
  };

  /** The browser's picker closed with a choice: one arrival, told once. CCM-25: with a file kept or handed over, focus goes to the typing area. */
  private readonly onArrival = () => {
    const { accepted, refused } = this.arriving;
    this.arriving = { accepted: [], refused: [] };
    if (this.isDisabled || (!accepted.length && !refused.length)) return;
    if (this.arrive(accepted, refused, true)) this.input?.focus();
  };

  /** CCM-23, CCM-24: files that came another way — dropped, pasted — are judged by the file picker as a choice is (FPK-31). */
  private take(files: readonly File[]) {
    const picker = this.judge();
    const { accepted, refused } = picker.judge(files);
    this.arrive(accepted, refused, true);
  }

  /** The file picker that judges by what the chat composer says now — its own, or, before it was first drawn, one that is nowhere and judges by the same props. */
  private judge(): TanreiFilePicker {
    const picker = this.picker ?? (document.createElement('tanrei-file-picker') as TanreiFilePicker);
    picker.multiple = this.multiple;
    picker.accept = this.accept;
    picker.maxSize = this.maxSize;
    picker.maxFiles = this.room;
    return picker;
  }

  /**
   * One arrival, judged. CCM-21: while `attachments` is `given` nothing is kept — `select`, then `reject`, and the
   * product gives back a File item for each file it keeps. CCM-22: while it is `own` the File items of what an earlier
   * arrival refused leave; a file that passed and that it already keeps is passed over; with `multiple` the rest is
   * kept after the others, each one beyond the room `maxFiles` leaves refused for the count, and without it a file
   * that passed takes the place of the one kept. Then, for what a person did (`person`): `select`, `reject`,
   * `attachmentschange`, each once and only where it applies. Answers whether a file was kept or handed over.
   */
  private arrive(accepted: readonly File[], refusedByPicker: readonly TanreiChatComposerRefused[], person: boolean): boolean {
    if (this.attaches === 'given') {
      if (accepted.length) this.dispatchEvent(new CustomEvent<TanreiChatComposerSelectDetail>('select', { bubbles: true, composed: true, detail: { files: [...accepted] } }));
      if (refusedByPicker.length) this.dispatchEvent(new CustomEvent<TanreiChatComposerRejectDetail>('reject', { bubbles: true, composed: true, detail: { files: [...refusedByPicker] } }));
      return accepted.length > 0;
    }
    if (this.attaches !== 'own') return false;
    const before = this.kept;
    const fresh: File[] = [];
    for (const file of accepted) {
      if (before.some((own) => sameFile(own.file, file)) || fresh.some((other) => sameFile(other, file))) continue;
      fresh.push(file);
    }
    const most = this.multiple ? limit(this.maxFiles) : null;
    const left = most === null ? fresh.length : Math.max(0, Math.floor(most) - before.length);
    const passed = fresh.slice(0, left);
    const refused = [...refusedByPicker, ...fresh.slice(left).map((file) => ({ file, reason: 'count' as const }))];
    const added = passed.map((file): Own => ({ file, reason: null }));
    const kept = !added.length ? before : this.multiple ? [...before, ...added] : added;
    this.redraw(() => {
      this.kept = kept;
      this.refused = refused.map(({ file, reason }): Own => ({ file, reason }));
    });
    // CCM-30: one message for the arrival — the names are the files' own and the sentences the product's.
    this.arrived.push(...passed.map((file) => file.name), ...refused.map(({ file, reason }) => [file.name, this.sentence(reason)].map((text) => text.trim()).filter(Boolean).join(', ')));
    if (this.arrived.length) this.changed();
    if (person && !this.isDisabled) {
      if (passed.length) this.dispatchEvent(new CustomEvent<TanreiChatComposerSelectDetail>('select', { bubbles: true, composed: true, detail: { files: passed } }));
      if (refused.length) this.dispatchEvent(new CustomEvent<TanreiChatComposerRejectDetail>('reject', { bubbles: true, composed: true, detail: { files: refused } }));
      if (kept !== before) this.emitAttachments();
    }
    return passed.length > 0;
  }

  /** CCM-22: the files it keeps changed by what a person did. */
  private emitAttachments() {
    if (this.isDisabled) return;
    this.dispatchEvent(new CustomEvent<TanreiChatComposerAttachmentsChangeDetail>('attachmentschange', { bubbles: true, composed: true, detail: { files: this.files } }));
  }

  /** CCM-22, CCM-31: the product's sentence for a reason — the instance's prop, else the product's words, else nothing. */
  private sentence(reason: TanreiChatComposerRejectReason): string {
    return reason === 'type' ? this.words.get('fileTypeErrorText', this.typeErrorText) : reason === 'size' ? this.words.get('fileSizeErrorText', this.sizeErrorText) : this.words.get('fileCountErrorText', this.countErrorText);
  }

  /**
   * CCM-22: the files it keeps while `attachments` is `own`, in order, as the browser's own `File` handles: a new array
   * on each read. Never a refused file. Empty while `attachments` is `given` or `none`.
   */
  get files(): File[] {
    return this.attaches === 'own' ? this.kept.map((own) => own.file) : [];
  }

  /**
   * CCM-22: hands files over, as a product does whose own action in a slot makes a file — a photograph, a recording.
   * They are judged by its file picker (FPK-31) and are then an arrival: kept or refused, drawn and announced as a
   * choice is, with no event. Answers with the refused files and their reasons. While `attachments` is not `own` it
   * does nothing and is reported.
   */
  addFiles(files: Iterable<File>): TanreiChatComposerRefused[] {
    if (this.attaches !== 'own') {
      if (DEBUG) report(this, 'CCM-22', `addFiles() was called while attachments is "${String(this.attachments)}": the chat composer keeps files only while it is "own", and nothing was added`);
      return [];
    }
    const given = typeof File === 'undefined' ? [] : [...(files ?? [])].filter((file): file is File => file instanceof File);
    if (!given.length) return [];
    const { accepted, refused } = this.judge().judge(given);
    this.arrive(accepted, refused, false);
    return this.refused.map(({ file, reason }) => ({ file, reason: reason! }));
  }

  // ─── A drag over the capsule (CCM-23) ─────────────────────────────────────────────────────────────────────────

  /** A drag that holds a file, while files can be attached. */
  private drops(event: DragEvent): boolean {
    return this.attaches !== 'none' && !this.isDisabled && [...(event.dataTransfer?.types ?? [])].includes('Files');
  }

  private readonly onDragEnter = (event: DragEvent) => {
    if (!this.drops(event)) return;
    event.preventDefault();
    this.drags += 1;
    this.receiving = true;
  };

  private readonly onDragOver = (event: DragEvent) => {
    if (!this.drops(event)) return;
    // Taken, so that the browser neither opens the file nor navigates to it.
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.receiving = true;
  };

  private readonly onDragLeave = (event: DragEvent) => {
    if (!this.receiving) return;
    this.drags = Math.max(0, this.drags - 1);
    // The last of them left — or the drag left the element altogether.
    const to = event.relatedTarget;
    if (this.drags === 0 || (to instanceof Node && !this.contains(to) && !this.renderRoot.contains(to))) this.endDrag();
  };

  private readonly onDrop = (event: DragEvent) => {
    if (!this.drops(event)) {
      this.endDrag();
      return;
    }
    event.preventDefault();
    this.endDrag();
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length) this.take(files);
  };

  private endDrag() {
    this.drags = 0;
    this.receiving = false;
  }

  // ─── The File items (CCM-20, CCM-25, CCM-30, CCM-43) ──────────────────────────────────────────────────────────

  /** CCM-20, CCM-26, CCM-29: what every File item it holds is given, through the internal channel: the names of its two actions, whether it is disabled, and that it is an item of the strip's list. */
  private gift(made: boolean): FileItemGiven {
    return {
      ...(this.removeLabel ? { removeLabel: this.removeLabel } : {}),
      ...(this.retryLabel ? { retryLabel: this.retryLabel } : {}),
      disabled: this.isDisabled,
      listItem: true,
      ...(made ? { made: true } : {}),
    };
  }

  private tellItems() {
    const own = this.attaches === 'own';
    for (const item of this.ownItems) giveFileItem(item, this.gift(true));
    // A child it does not draw is given nothing.
    for (const item of this.itemChildren) giveFileItem(item, own || this.attaches === 'none' ? null : this.gift(false));
  }

  /**
   * Changes the files it keeps and draws their File items at once, so that what is emitted afterwards is emitted with
   * the strip as it will be. CCM-25: where an item that leaves held focus, focus goes to the remove action of the item
   * that followed it, or of the one before where none follows, or to the typing area where none is left.
   */
  private redraw(change: () => void) {
    const order = [...this.kept, ...this.refused];
    const active = this.shadowRoot?.activeElement ?? null;
    const at = active ? this.ownItems.indexOf(active as HTMLElement) : -1;
    const held = at >= 0 ? order[at] : undefined;
    change();
    this.requestUpdate();
    if (!this.hasUpdated || !this.isConnected) return;
    this.performUpdate();
    const now = [...this.kept, ...this.refused];
    if (!held || now.includes(held)) return;
    const next = [...order.slice(at + 1), ...order.slice(0, at).reverse()].find((own) => now.includes(own));
    const target = next ? this.ownItems[now.indexOf(next)] : undefined;
    if (!target || !takeFocus(target)) this.input?.focus();
  }

  /** CCM-22: the remove action of a File item it drew removes the item, at once; a kept file is let go and `attachmentschange` is emitted. The item's own `remove` does not leave the element: it is an event of the product's items. */
  private removeOwn(event: Event, own: Own) {
    event.stopPropagation();
    if (this.isDisabled) return;
    const kept = this.kept.includes(own);
    this.redraw(() => {
      this.kept = this.kept.filter((each) => each !== own);
      this.refused = this.refused.filter((each) => each !== own);
    });
    if (kept) this.emitAttachments();
  }

  private readonly onItemUpdate = (event: Event) => {
    if (event.target === this) return;
    event.stopPropagation();
    if (this.attaches !== 'given') return;
    this.itemSyncs.request();
  };

  /** The product's File items were added to, removed from, or changed: drawn at once, said once. */
  private readItems() {
    countWork('chat-composer.sync');
    const items = this.givenItems;
    this.count = items.length;
    this.tellItems();
    this.requestUpdate();
    this.changed();
  }

  private childrenChanged(records: MutationRecord[]) {
    this.adopt();
    const isItem = (node: Node): node is Element => node instanceof Element && node.localName === ITEM;
    // The product's File items this change took away and added — not those the chat composer took away itself at the
    // end of their leave, and not one moved within it.
    const removed = new Set<Element>();
    const added = new Set<Element>();
    for (const record of records) {
      for (const node of record.removedNodes) if (isItem(node) && !this.takenAway.has(node)) removed.add(node);
      for (const node of record.addedNodes) if (isItem(node)) added.add(node);
    }
    for (const node of removed) if (node.parentNode === this) removed.delete(node);
    for (const node of added) if (node.parentNode !== this) added.delete(node);
    // One that leaves and that the product takes away again is gone at once.
    for (const node of removed) {
      if (!this.leavingGiven.has(node)) continue;
      removed.delete(node);
      this.depart(node);
    }
    const stood = new Set(this.stood);
    // CCM-35: an item that leaves and that the product gives back arrives again, from what is drawn of it.
    const arriving = [...added].filter((node) => !stood.has(node) && !node.slot);
    if (this.attaches === 'given' && this.moves && (removed.size || arriving.length)) this.planGiven(records, removed, arriving);
    else {
      for (const node of removed) giveFileItem(node, null);
      for (const node of arriving) if (this.leavingGiven.has(node)) this.giveBack(node);
    }
    const before = this.stood;
    this.itemSyncs.now();
    this.stood = this.givenItems;
    this.afterLeave(before, records);
  }

  /**
   * CCM-35: the product added File items or took them away, and the strip moves. The layout as it was drawn is read in
   * this one task, before anything is drawn: each item taken away is put back where it stood and each one added is
   * taken out of the layout, every item's box and opacity is read, and then the added ones are laid out again and the
   * ones taken away leave — `inert`, `aria-hidden` and `data-leaving`, out of the strip's flow at the box they were drawn
   * in (placed by the update's motion), until their fade has ended. The chat composer's own changes are not heard.
   */
  private planGiven(records: MutationRecord[], removed: Set<Element>, arriving: Element[]) {
    const back = [...removed].filter((node) => !node.parentNode);
    for (const record of [...records].reverse()) {
      const nodes = [...record.removedNodes].filter((node): node is Element => node instanceof Element && back.includes(node) && !node.parentNode);
      if (!nodes.length) continue;
      const next = record.nextSibling?.parentNode === this ? record.nextSibling : null;
      let after = !next && record.previousSibling?.parentNode === this ? (record.previousSibling as ChildNode) : null;
      for (const node of nodes) {
        if (next) this.insertBefore(node, next);
        else if (after) after.after(node);
        else this.append(node);
        after = next ? null : node;
      }
    }
    const fresh = arriving.filter((node) => !this.leavingGiven.has(node));
    for (const node of fresh) node.setAttribute(AWAY, '');
    const first = this.drawnItems();
    for (const node of fresh) node.removeAttribute(AWAY);
    for (const node of arriving) if (this.leavingGiven.has(node)) this.giveBack(node);
    for (const node of back) {
      this.leavingGiven.set(node, { inert: (node as HTMLElement).inert, hidden: node.getAttribute('aria-hidden'), style: node.getAttribute('style') });
      (node as HTMLElement).inert = true;
      node.setAttribute('aria-hidden', 'true');
      node.setAttribute(LEAVING, '');
    }
    // What was put back here is the chat composer's, not the product's: it is not heard as a change.
    this.children$?.takeRecords();
    this.addPlan({ first, arriving: new Set(arriving), leaving: new Set(back) });
    for (const node of removed) if (!back.includes(node)) giveFileItem(node, null);
  }

  /** CCM-35: a File item of the product's that was leaving is the product's again, as it was before it left. */
  private giveBack(node: Element) {
    const was = this.leavingGiven.get(node);
    if (!was) return;
    this.leavingGiven.delete(node);
    this.restore(node, was);
  }

  /** CCM-35: what the chat composer set on a File item of the product's while it left, given back. */
  private restore(node: Element, was: Departure) {
    (node as HTMLElement).inert = was.inert;
    if (was.hidden === null) node.removeAttribute('aria-hidden');
    else node.setAttribute('aria-hidden', was.hidden);
    if (was.style === null) node.removeAttribute('style');
    else node.setAttribute('style', was.style);
    node.removeAttribute(LEAVING);
  }

  private itemOf(target: EventTarget | null): Element | null {
    return target instanceof Element && target.parentNode === this && target.localName === ITEM ? target : null;
  }

  private readonly onFocusIn = (event: FocusEvent) => {
    this.held = this.itemOf(event.target);
  };

  private readonly onFocusOut = (event: FocusEvent) => {
    const item = this.itemOf(event.target);
    if (!item) return;
    queueMicrotask(() => {
      if (this.held === item && item.parentNode === this && !this.leavingGiven.has(item) && !holdsFocus(item)) this.held = null;
    });
  };

  /**
   * CCM-25: a File item the product gave left while focus was on one of its actions, and focus is now nowhere: it goes
   * to the remove action of the item that followed, or of the one before where none follows, or to the typing area
   * where no item is left. Where the product has already put focus somewhere, nothing is done.
   */
  private afterLeave(before: readonly Element[], records: MutationRecord[]) {
    const held = this.held;
    if (!held || !records.some((record) => [...record.removedNodes].includes(held))) return;
    const active = this.ownerDocument.activeElement;
    const nowhere = !active || active === this.ownerDocument.body || active === this.ownerDocument.documentElement;
    // An item that leaves (CCM-35) is drawn here until its fade has ended, and is gone all the same.
    const here = (node: Element) => node.parentNode === this && !this.leavingGiven.has(node);
    if (!nowhere || here(held)) {
      if (!holdsFocus(held)) this.held = null;
      return;
    }
    this.held = null;
    const at = before.indexOf(held);
    const now = this.givenItems;
    const order = before.some(here) ? [...before.slice(at + 1), ...before.slice(0, Math.max(0, at)).reverse()] : [...now.slice(Math.max(0, at)), ...now.slice(0, Math.max(0, at)).reverse()];
    const candidates = order.filter(here) as Item[];
    const take = (): boolean => {
      for (const candidate of candidates.filter(here)) {
        if (takeFocus(candidate)) {
          this.held = candidate;
          return true;
        }
      }
      return false;
    };
    if (take()) return;
    // An item that was written a moment ago has no action to focus until it has rendered.
    const pending = candidates.map((candidate) => candidate.updateComplete).filter((promise) => !!promise);
    void Promise.all(pending).then(() => {
      const current = this.ownerDocument.activeElement;
      if (!this.isConnected || (current && current !== this.ownerDocument.body && current !== this.ownerDocument.documentElement)) return;
      if (!take()) this.input?.focus();
    });
  }

  /** CCM-30: something that may be said changed in this turn; everything of one turn is one message. */
  private changed() {
    if (this.turn !== undefined) return;
    this.turn = setTimeout(() => {
      this.turn = undefined;
      this.say();
    }, 0);
  }

  /**
   * CCM-30: the one message of a turn, in the product's words alone — its own sentence where it set one; while
   * `attachments` is `own`, what arrived; while it is `given`, each File item that was added after the chat composer
   * was first presented, finished or failed: its name, then its status text or its error text. Nothing of progress, and
   * nothing of the chat composer's own making.
   */
  private say() {
    const hush = this.hush;
    this.hush = false;
    const messages: string[] = this.attaches === 'own' && this.presented ? this.arrived : [];
    this.arrived = [];
    const items = this.givenItems;
    for (const item of items) {
      const now: Known = { status: itemStatus(item), errorText: itemText(item, 'errorText', 'error-text') };
      const was = this.known.get(item);
      const failed = now.status === 'error';
      const said = !was ? this.presented && !hush : (now.status === 'done' && was.status !== 'done') || (failed && (was.status !== 'error' || was.errorText !== now.errorText));
      if (said) messages.push([itemText(item, 'name', 'name'), failed ? now.errorText : itemText(item, 'statusText', 'status-text')].map((text) => text.trim()).filter(Boolean).join(', '));
      this.known.set(item, now);
    }
    for (const item of [...this.known.keys()]) if (!items.includes(item)) this.known.delete(item);
    const first = !this.presented;
    this.presented = true;
    const own = this.own;
    this.own = null;
    if (first) this.check();
    const region = this.renderRoot?.querySelector('.announce');
    const lines = [...(own ? [own] : []), ...messages.filter(Boolean)];
    if (!region || !this.isConnected || lines.length === 0) return;
    // Written as new lines in place of the last ones, so that a text equal to the last one is said again.
    region.replaceChildren(
      ...lines.map((text) => {
        const line = document.createElement('div');
        line.textContent = text;
        return line;
      }),
    );
  }

  /** @internal FPK-22: where a child is placed, for the Button that asks its parent when it connects: the file picker says it of its trigger. */
  [GROUP_PLACE](child: Element): GroupPlace | null {
    return (this.picker as (TanreiFilePicker & Partial<PlacingGroup>) | null)?.[GROUP_PLACE]?.(child) ?? null;
  }

  // ─── The strip's motion and the glyph's (CCM-35) ──────────────────────────────────────────────────────────────

  /** CCM-35: a change of the strip or of the glyph moves — not under reduced motion (MOT-6), and not while the chat composer settles (MOT-3). */
  private get moves(): boolean {
    return this.hasUpdated && this.isConnected && !this.hasAttribute(SETTLING) && !motionReduced();
  }

  /** CCM-35: the times and the curves of its own motions, read through a real property: the items' (resize) and the glyph's. */
  private timing(): { resize: Timing; glyph: Timing } | null {
    const carrier = this.renderRoot?.querySelector('.timing');
    if (!carrier) return null;
    const style = getComputedStyle(carrier);
    const durations = style.transitionDuration.split(',');
    const easings = style.transitionTimingFunction.split(/,(?![^(]*\))/);
    const at = (index: number): Timing => ({ duration: millis(durations[index] ?? durations[0]), easing: (easings[index] ?? easings[0] ?? '').trim() || 'ease' });
    return { resize: at(0), glyph: at(1) };
  }

  /** CCM-35: every File item in the strip — the product's and its own, those that leave included — with its box and opacity as drawn now. */
  private drawnItems(): Map<Element, Drawn> {
    const drawn = new Map<Element, Drawn>();
    const items = [...(this.renderRoot?.querySelectorAll(`.strip > ${ITEM}`) ?? []), ...[...this.children].filter((child) => child.localName === ITEM && !child.slot)];
    for (const item of items) {
      if (!item.getClientRects().length) continue;
      drawn.set(item, { rect: item.getBoundingClientRect(), opacity: Number(getComputedStyle(item).opacity) });
    }
    return drawn;
  }

  /** CCM-35: a change of the strip to draw as a motion; two in one update are one, from what was drawn before the first. */
  private addPlan(plan: StripPlan) {
    const was = this.stripPlan;
    if (!was) {
      this.stripPlan = plan;
      return;
    }
    for (const [item, drawn] of plan.first) if (!was.first.has(item)) was.first.set(item, drawn);
    for (const item of plan.arriving) was.arriving.add(item);
    for (const item of plan.leaving) was.leaving.add(item);
  }

  /**
   * CCM-35: before an update draws the files it keeps (own): the File items that are added and those that leave. With
   * motion, what is drawn is read now — the items as the last frame drew them — and an item that leaves is drawn until
   * its fade has ended, at its place among the others (so that no item's element is moved, which would draw it anew).
   */
  private planOwn(reset: boolean) {
    const next = this.attaches === 'own' ? [...this.kept, ...this.refused] : [];
    if (reset) this.endStrip();
    if (reset || this.attaches !== 'own') {
      this.leavingOwn.clear();
      this.shownOwn = next;
      return;
    }
    const before = this.shownOwn;
    const gone = before.filter((own) => !next.includes(own) && !this.leavingOwn.has(own));
    const added = next.filter((own) => !before.includes(own));
    if (!gone.length && !added.length) return;
    if (this.moves) {
      this.addPlan({ first: this.drawnItems(), arriving: new Set(added), leaving: new Set(gone) });
      for (const own of gone) this.leavingOwn.add(own);
    }
    const shown = [...next];
    for (const [index, own] of before.entries()) {
      if (!this.leavingOwn.has(own) || shown.includes(own)) continue;
      let at = 0;
      for (let earlier = index - 1; earlier >= 0; earlier--) {
        const place = shown.indexOf(before[earlier]!);
        if (place >= 0) {
          at = place + 1;
          break;
        }
      }
      shown.splice(at, 0, own);
    }
    this.shownOwn = shown;
  }

  /** CCM-35: a File item's motions under way, stopped where they are. */
  private stopItem(item: Element) {
    for (const animation of this.itemMotions.get(item) ?? []) animation.cancel();
    this.itemMotions.delete(item);
  }

  /**
   * CCM-35: the change of the strip that this update drew, as one motion from what was drawn before it: each item that
   * leaves stands outside the strip's flow at the box it was drawn in and fades out; the box of the strip moves from
   * the height drawn to its new one (AnimatedSize); each item that arrives fades in at its place, and each one that
   * stays and whose place changed moves there from where it was drawn — all over the resize tokens.
   */
  private async startStrip() {
    // A File item that has just arrived is measured once it has drawn itself: its first render comes after this one,
    // and before the next frame. A change made meanwhile is drawn in the same motion.
    this.stripStarting = true;
    for (;;) {
      const items = [...this.renderRoot.querySelectorAll(`.strip > ${ITEM}`), ...this.givenItems] as (Item & { isUpdatePending?: boolean })[];
      const waiting = items.filter((item) => item.isUpdatePending && item.updateComplete);
      if (!waiting.length) break;
      await Promise.all(waiting.map((item) => item.updateComplete));
    }
    this.stripStarting = false;
    const plan = this.stripPlan;
    this.stripPlan = null;
    if (!plan) return;
    const strip = this.renderRoot.querySelector<HTMLElement>('.strip');
    const timing = this.timing()?.resize;
    const own = this.attaches === 'own';
    // Each kept file's File item, by the order the strip draws them in.
    const elements = new Map<Own, Element>();
    if (own) {
      const drawn = [...this.renderRoot.querySelectorAll(`.strip > ${ITEM}`)];
      this.shownOwn.forEach((each, index) => drawn[index] && elements.set(each, drawn[index]));
    }
    const element = (item: Element | Own) => (item instanceof Element ? item : (elements.get(item) ?? null));
    const leaving = [...plan.leaving].flatMap((item) => {
      const el = element(item);
      return el ? [{ el, done: () => (item instanceof Element ? this.depart(item) : this.departOwn(item)) }] : [];
    });
    if (!strip || !timing || timing.duration <= 0 || !this.moves) {
      for (const { done } of leaving) done();
      this.stripSize.fit(false);
      return;
    }
    // Out of the flow, where each was drawn: the strip is their box, at its own place (the box of the strip is
    // anchored at its start).
    const at = strip.getBoundingClientRect();
    for (const { el } of leaving) {
      this.stopItem(el);
      const was = plan.first.get(el);
      if (!was) continue;
      const style = (el as HTMLElement).style;
      style.setProperty('position', 'absolute');
      style.setProperty('box-sizing', 'border-box');
      style.setProperty('margin-block', '0px');
      style.setProperty('margin-inline', '0px');
      style.setProperty('left', `${was.rect.left - at.left - strip.clientLeft}px`);
      style.setProperty('top', `${was.rect.top - at.top - strip.clientTop}px`);
      style.setProperty('width', `${was.rect.width}px`);
      style.setProperty('height', `${was.rect.height}px`);
    }
    this.stripSize.fit(true);
    const options = (fill: FillMode, id: string): KeyframeAnimationOptions => ({ duration: timing.duration, easing: timing.easing, fill, id });
    const arriving = new Set([...plan.arriving].map(element));
    const present = own ? this.ownItems : this.givenItems;
    for (const item of present) {
      const was = plan.first.get(item);
      this.stopItem(item);
      const motions: Animation[] = [];
      // From the opacity drawn — none for an item that was not there — to whole.
      const from = arriving.has(item) ? (was?.opacity ?? 0) : (was?.opacity ?? 1);
      if (from < 0.999) motions.push(animateSafely(item, [{ opacity: from }, { opacity: 1 }], options('none', FADE)));
      // From where it was drawn to its new place.
      if (was && !arriving.has(item)) {
        const now = item.getBoundingClientRect();
        const [x, y] = [was.rect.left - now.left, was.rect.top - now.top];
        if (Math.abs(x) >= 0.5 || Math.abs(y) >= 0.5) motions.push(animateSafely(item, [{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], options('none', MOVE)));
      }
      if (motions.length) this.itemMotions.set(item, motions);
    }
    for (const { el, done } of leaving) {
      const fade = animateSafely(el, [{ opacity: plan.first.get(el)?.opacity ?? 1 }, { opacity: 0 }], options('forwards', FADE));
      this.itemMotions.set(el, [fade]);
      void fade.finished.then(done, () => {
        // Cancelled: whoever cancelled it decides what becomes of the item.
      });
    }
  }

  /** CCM-35: a kept file's File item has left: it is drawn no more. */
  private departOwn(own: Own) {
    if (!this.leavingOwn.delete(own)) return;
    const index = this.shownOwn.indexOf(own);
    const el = index >= 0 ? this.renderRoot?.querySelectorAll(`.strip > ${ITEM}`)[index] : undefined;
    if (el) this.stopItem(el);
    this.shownOwn = this.shownOwn.filter((each) => each !== own);
    this.requestUpdate();
  }

  /** CCM-35: a File item of the product's has left: taken out of the chat composer, as the product took it, and given back what it had. */
  private depart(node: Element) {
    const was = this.leavingGiven.get(node);
    if (!was) return;
    this.leavingGiven.delete(node);
    this.stopItem(node);
    if (node.parentNode === this) {
      this.takenAway.add(node);
      node.remove();
    }
    this.restore(node, was);
    giveFileItem(node, null);
    this.requestUpdate();
  }

  /** CCM-35: every motion of the strip ends where it was going, at once — the items that leave are gone. */
  private endStrip() {
    this.stripPlan = null;
    for (const item of [...this.itemMotions.keys()]) this.stopItem(item);
    for (const node of [...this.leavingGiven.keys()]) this.depart(node);
    if (this.leavingOwn.size) {
      this.leavingOwn.clear();
      this.shownOwn = this.shownOwn.filter((own) => this.kept.includes(own) || this.refused.includes(own));
      this.requestUpdate();
    }
  }

  /** CCM-35: the glyph of the Button it brings in the send button's place, if it is drawn. */
  private get glyph(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>(`.send > ${BUTTON} > [slot="icon"]:not([${LEAVING}])`) ?? null;
  }

  /**
   * CCM-35: the send and the stop button changed places, and the Button it brings shows the other glyph: the one that
   * goes out is drawn over the one that comes in, in place, and fades out as the other fades in, over the glyph's fade
   * tokens. A change while they fade goes on from the opacities drawn (MOT-2).
   */
  private crossFade(span: HTMLElement, was: { text: string; opacity: number }) {
    const prior = this.ghost;
    // The glyph that comes in is the one that was going out, where the change turned round.
    const from = prior && prior.textContent === span.textContent ? Number(getComputedStyle(prior).opacity) : 0;
    prior?.remove();
    this.ghost = null;
    for (const animation of span.getAnimations()) animation.cancel();
    const timing = this.timing()?.glyph;
    if (!this.moves || !timing || timing.duration <= 0) return;
    const ghost = span.cloneNode(false) as HTMLElement;
    ghost.textContent = was.text;
    ghost.setAttribute(LEAVING, '');
    // After the glyph that comes in, so that the Button's own glyph keeps its place among its children.
    span.after(ghost);
    this.ghost = ghost;
    const options = { duration: timing.duration, easing: timing.easing, id: GLYPH_FADE };
    const out = animateSafely(ghost, [{ opacity: was.opacity }, { opacity: 0 }], { ...options, fill: 'forwards' });
    animateSafely(span, [{ opacity: from }, { opacity: 1 }], options);
    void out.finished.then(
      () => {
        ghost.remove();
        if (this.ghost === ghost) this.ghost = null;
      },
      () => {
        // Cancelled by a change that turned it round, which took the glyph away.
      },
    );
  }

  // ─── Form (CCM-36, CCM-40) ────────────────────────────────────────────────────────────────────────────────────

  /** The form it belongs to, if any. */
  get form(): HTMLFormElement | null {
    return this.internals.form;
  }

  /** CCM-36: a reset empties it, and emits nothing. */
  formResetCallback() {
    this.empty();
  }

  /** CCM-40: the text is restored with the page; it begins with no file. */
  formStateRestoreCallback(state: string | File | FormData | null) {
    this.value = typeof state === 'string' ? state : '';
  }

  formDisabledCallback() {
    this.fieldset.formDisabledCallback();
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    if (name === 'files-name' && old !== value) this.requestUpdate();
  }

  /** CCM-36: the text under its name and, while it keeps its own files, each of them under the name given for its files — nothing while disabled. The text is what a restored page gives back. */
  private syncForm() {
    const value = this.value;
    if (this.isDisabled) {
      this.internals.setFormValue(null, value);
      return;
    }
    const data = new FormData();
    if (this.name) data.append(this.name, value);
    const filesName = this.getAttribute('files-name');
    if (filesName && this.attaches === 'own') for (const { file } of this.kept) data.append(filesName, file, file.name);
    this.internals.setFormValue(data, value);
  }

  // ─── Without script (CCM-37) ──────────────────────────────────────────────────────────────────────────────────

  /**
   * CCM-37: the platform's own text area and submit button that the product wrote as children are the form until the
   * element is defined. Now the text area's text is the value while its own is empty, and each is taken out of what
   * is drawn, focused, read and submitted.
   */
  private adopt() {
    for (const child of this.children) {
      if (child.slot || child.hasAttribute('data-tanrei-adopted')) continue;
      if (!(child instanceof HTMLTextAreaElement || child instanceof HTMLButtonElement || child instanceof HTMLInputElement)) continue;
      child.setAttribute('data-tanrei-adopted', '');
      if (child instanceof HTMLTextAreaElement && !this.value && child.value) this.value = child.value;
      child.hidden = true;
      child.disabled = true;
    }
  }

  // ─── What it measures (CCM-4, CCM-41) ─────────────────────────────────────────────────────────────────────────

  /**
   * CCM-41: one line of the typing area's text — the member's computed line height, never its token — from which the
   * capsule's corners and the least height of its groups are drawn, by the stylesheet of that line, which every
   * instance that measured it shares (`measuredSheet()`), adopted after the element's stylesheet and in no cascade
   * layer. CCM-4: the width under which the capsule is stacked — `layout.inline-min-width`, or what the inline layout
   * needs to leave the typing area `layout.input-min-width` (`inlineNeeds()`), the larger — written as the stylesheet
   * of that width (`stackedSheet()`), shared and adopted as the line's is, whose container query draws the layout from
   * the capsule's own width; and whether the capsule is narrower, which puts the parts in the order that draws.
   *
   * Read with every other host's of the turn (src/primitives/read-phase.ts), after the renders, before any of them
   * writes: a chat composer that measured in its own turn had the browser style and lay the page out for it, once per
   * instance.
   */
  private measure() {
    if (this.measureAsked) return;
    this.measureAsked = true;
    readTogether(() => {
      this.measureAsked = false;
      return this.readMeasures();
    });
  }

  /** What `measure()` reads, returning what it then writes. */
  private readMeasures(): (() => void) | void {
    const capsule = this.capsule;
    if (!capsule || !this.isConnected) return;
    const typed = this.input?.shadowRoot?.querySelector('[part~="input"]');
    const typeface = typed ? getComputedStyle(typed) : null;
    const line = typeface ? typeface.lineHeight : '';
    const probe = this.widthProbe;
    const width = probe ? this.sizes.get(probe) : undefined;
    const least = this.sizeOf(capsule.querySelector('.probe[data-of="inline"]'));
    const needs = this.inlineNeeds(capsule);
    // The same width in both: a capsule narrower than it is drawn stacked by the stylesheet, and put in that order here.
    const under = least > 0 ? `${Math.max(least, needs) - 0.01}px` : '';
    const extent = under && typeface ? this.extentOf(capsule, needs, parseFloat(under), placeholderWidths(this.placeholder, typeface)) : '';
    // After the layout the reads forced: a face the placeholder first asked for in it is loading now.
    if (extent && this.placeholder) this.faces.measured();
    return () => {
      if (extent !== this.extent) {
        this.extent = extent;
        capsule.querySelector<HTMLElement>('.extent')?.style.setProperty('grid-template-columns', extent);
      }
      if (/^[\d.]+px$/.test(line) && line !== this.line) {
        this.line = line;
        this.lineSheet = this.adoptShared(this.lineSheet, measuredSheet(line));
      }
      if (under !== this.under) {
        this.under = under;
        this.underSheet = this.adoptShared(this.underSheet, under ? stackedSheet(under) : null);
      }
      // Not yet reported, the capsule keeps the layout it has.
      if (width === undefined) return;
      const narrow = width > 0 && !!under && width < parseFloat(under);
      if (narrow !== this.narrow) this.narrow = narrow;
    };
  }

  /** One of the shared stylesheets adopted in place of the one it replaces, after the element's stylesheet; what is adopted. */
  private adoptShared(was: CSSStyleSheet | null, sheet: CSSStyleSheet | null): CSSStyleSheet | null {
    const root = this.renderRoot;
    if (!(root instanceof ShadowRoot) || !('adoptedStyleSheets' in root)) return null;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter((adopted) => adopted !== was), ...(sheet ? [sheet] : [])];
    return sheet;
  }

  /**
   * CCM-4: the inline size the inline layout needs to leave the typing area `layout.input-min-width` — the parts it puts
   * on that line (CCM-2) at their own widths, which are the same in either layout, with the paddings and the gaps
   * between them; the counter as wide as it is with `maxLength` characters. 0 while a length is not yet reported. Every
   * width is the resize watch's report (`sizes`): nothing here reads the layout.
   */
  private inlineNeeds(capsule: HTMLElement): number {
    const length = (of: string) => this.sizeOf(capsule.querySelector(`.probe[data-of="${of}"]`));
    const input = length('input');
    if (!input) return 0;
    const gap = length('gap');
    const widths = (elements: (Element | null | undefined)[]) => elements.map((element) => this.sizeOf(element)).filter((each) => each > 0);
    // Each part of a group stands one gap from the next; the last of the group after the typing area, from the send button.
    const parts = (each: number[]) => each.reduce((sum, w) => sum + w + gap, 0);
    const start = widths([this.attachShown ? this.renderRoot.querySelector('tanrei-file-picker') : null, ...this.slotted('leading')]);
    const end = widths([this.counts ? this.renderRoot.querySelector('.measures > .widest') : null, ...this.slotted('trailing')]);
    const [send] = widths([this.renderRoot.querySelector('.group.send')]);
    return input + (send ?? 0) + parts(end) + (start.length ? length('start') + parts(start) - gap : length('padding'));
  }

  /**
   * CCM-1: the least and the most inline size of the line's parts, as a grid track — what the capsule's width would be
   * in a box as wide as its content, were the line not the query container of its layout, which has no width of its
   * own (`.lines`). The most: the layout that width draws, with the typing area as wide as its placeholder on one line
   * (`placeholderWidths()`) — inline where that is at least `under`, and stacked, the line or the row beneath on one
   * line, where it is not; the least: stacked, the placeholder broken anywhere and each part of the row on a line of its
   * own — or inline, for a composer that is never stacked. The counter is as wide as
   * with `maxLength` characters, as in `inlineNeeds()`, so that no count changes the width. '' while a length is not
   * yet reported.
   */
  private extentOf(capsule: HTMLElement, needs: number, under: number, [text, letter]: [number, number]): string {
    const length = (of: string) => this.sizeOf(capsule.querySelector(`.probe[data-of="${of}"]`));
    const [input, start, padding, gap, edge] = ['input', 'start', 'padding', 'gap', 'edge'].map(length) as [number, number, number, number, number];
    if (!needs || !edge) return '';
    const root = this.renderRoot;
    const row = [this.attachShown ? root.querySelector('tanrei-file-picker') : null, ...this.slotted('leading'), this.counts ? root.querySelector('.measures > .widest') : null, ...this.slotted('trailing')]
      .map((element) => this.sizeOf(element))
      .filter((each) => each > 0);
    // Inline: what the inline layout needs, with the placeholder's width in place of layout.input-min-width (`input`
    // measures it with the end padding and a gap, which `start` measures alone).
    const inline = needs - input + start + text;
    // Stacked: the typing area and the send button on the line, the row beneath at least as wide as its widest part.
    const line = padding + start + this.sizeOf(root.querySelector('.group.send'));
    const rowMost = row.length ? 2 * edge + row.reduce((sum, each) => sum + each, 0) + gap * (row.length - 1) : 0;
    const rowLeast = row.length ? 2 * edge + Math.max(...row) : 0;
    if (!this.rowHolds) return `minmax(${inline - text + letter}px, ${inline}px)`;
    const most = this.layout !== 'stacked' && inline >= under ? inline : Math.max(line + text, rowMost);
    return `minmax(${Math.max(line + letter, rowLeast)}px, ${most}px)`;
  }

  /** CCM-4: a watched element's inline size as the resize watch last reported it; 0 for one not reported. */
  private sizeOf(element: Element | null | undefined): number {
    return (element && this.sizes.get(element)) || 0;
  }

  /**
   * CCM-4, CCM-41: one observer watches the capsule's width, the typing area and the parts beside it of every chat composer, so that a frame reports
   * all that were resized in one callback, all of them read before any writes (`measure()`).
   *
   * The layout is drawn from the capsule's width by the stylesheet of the width it measured (`stackedSheet()`), in the
   * layout of the frame the width changes in; the report of that width only puts the parts in the order drawn, which
   * changes no size. A box that changes size in a report is reported again in that frame only if it lies deeper than
   * every box reported before it; else the browser raises "ResizeObserver loop completed with undelivered
   * notifications" — and a box of the page's around the composer, which the page watches, is reported before any of
   * them: a turn decided in the report changed its height, and it was left undelivered. What is still written in a
   * report is the width itself, when a part or a token changes it, so the capsule's width is watched on `.width`, a
   * child of the capsule that takes no room and is as wide as the capsule and never taller: the layout changes the
   * capsule's height, not its width, so `.width` keeps its size, and it lies above every other box watched here — the
   * typing area, the parts and the probes, whose change is delivered again in the same frame. (Watched itself, the
   * capsule was left undelivered whenever its layout changed in a box that changes the size of nothing above it.)
   */
  private static sizeWatch: ResizeObserver | null = null;
  /** The chat composer each watched element belongs to. */
  private static readonly owners = new WeakMap<Element, TanreiChatComposer>();

  private watch() {
    // CCM-4: and the parts the inline layout puts beside the typing area, whose widths say whether it is laid out stacked.
    const root = this.renderRoot;
    const parts = [root?.querySelector('tanrei-file-picker'), ...this.slotted('leading'), ...this.slotted('trailing'), root?.querySelector('.measures > .widest'), root?.querySelector('.group.send')];
    // And the probes, whose widths are the tokens' lengths: a system or a scale changed is reported as a resize.
    const probes = [...(this.capsule?.querySelectorAll('.measures > .probe') ?? [])];
    const next = [this.widthProbe, this.input, ...parts, ...probes].filter((element): element is HTMLElement => !!element);
    if (next.length === this.watched.length && next.every((element, index) => element === this.watched[index])) return;
    if (typeof ResizeObserver === 'undefined') return;
    const watch = (TanreiChatComposer.sizeWatch ??= new ResizeObserver((entries) => {
      for (const entry of entries) {
        const owner = TanreiChatComposer.owners.get(entry.target);
        if (!owner) continue;
        // The report's own size: the border box's inline size, which reading it again from the layout would only repeat.
        const box = entry.borderBoxSize?.[0];
        owner.sizes.set(entry.target, box ? box.inlineSize : entry.target.getBoundingClientRect().width);
        owner.measure();
      }
    }));
    // Only what is new is observed, and only what left is let go: an element observed again is reported again, and
    // the layout's own render (a stacked row draws the attach button anew) runs inside a report, where `.width`
    // observed again would be left undelivered as any box no deeper than the last one reported.
    const kept = new Set<Element>(next);
    for (const element of this.watched) {
      if (kept.has(element)) continue;
      watch.unobserve(element);
      if (TanreiChatComposer.owners.get(element) === this) TanreiChatComposer.owners.delete(element);
    }
    const was = new Set<Element>(this.watched);
    for (const element of next) {
      if (was.has(element) && TanreiChatComposer.owners.get(element) === this) continue;
      TanreiChatComposer.owners.set(element, this);
      watch.observe(element);
    }
    this.watched = next;
  }

  /** What asks the next frame's read phase to observe the typing area again (`holdInput()`). */
  private readonly inputHeld = {};

  /**
   * CCM-41: the typing area changes height in a resize observer's report of its own where the browser does not size it
   * by its text — while its placeholder shows, it is as tall as the placeholder's lines (ETI-22), which it measures on a
   * copy it watches, deeper than the typing area: a letter spacing changes those lines and no other size. A box that
   * changes size in a report is reported again in that frame only if it lies deeper than every box reported before it,
   * and the typing area, watched here for its line, did not: it was left undelivered, and the browser raised
   * "ResizeObserver loop completed with undelivered notifications". So it is not observed while its height is written,
   * and is observed again in the next frame's read phase, while it is still watched: reported then at the height it was
   * given, and measured as on any other report (`measure()`).
   *
   * Only once it has been reported: the embedded text input says its lines when it is first drawn too, in the turn of
   * its render, before the typing area's first report, which then carries the height it was given. Held there, that
   * first report came a frame after the other boxes' first reports, and `measure()` read the typing area's line once
   * more for every chat composer built.
   */
  private holdInput() {
    const input = this.input;
    const watch = TanreiChatComposer.sizeWatch;
    if (!input || !watch || !this.sizes.has(input) || !this.watched.includes(input) || TanreiChatComposer.owners.get(input) !== this) return;
    watch.unobserve(input);
    readInPhase(this.inputHeld, () => {
      if (this.watched.includes(input) && TanreiChatComposer.owners.get(input) === this) watch.observe(input);
    });
  }

  private unwatch() {
    for (const element of this.watched) {
      TanreiChatComposer.sizeWatch?.unobserve(element);
      TanreiChatComposer.owners.delete(element);
    }
    this.watched = [];
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────────────────────────────────────────

  override connectedCallback() {
    super.connectedCallback();
    this.adopt();
    this.children$?.observe(this, { childList: true, attributes: true, attributeFilter: ['slot'], subtree: false });
    this.stood = this.givenItems;
    this.count = this.stood.length;
    this.tellItems();
    // CCM-36: a control of its form from the moment it stands in it, before it first draws.
    this.syncForm();
    if (this.hasUpdated) this.watch();
    this.faces.connect();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.children$?.disconnect();
    this.unwatch();
    this.faces.disconnect();
    clearTimeout(this.turn);
    this.turn = undefined;
    this.held = null;
    this.arriving = { accepted: [], refused: [] };
    this.endDrag();
    for (const element of this.lent) takeBack(element);
    this.lent.clear();
    // CCM-35: taken out of the page, it is at rest where it was going (AnimatedSize stops the strip's box itself).
    this.endStrip();
    this.ghost?.remove();
    this.ghost = null;
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    // CCM-38: `attachments` changed while it is shown: every file it keeps is let go and every File item it drew
    // leaves, or the product's items are no longer drawn and it begins with no kept file. Nothing is emitted or said.
    const reset = changed.has('attachments') && this.hasUpdated;
    if (reset) {
      // CCM-35: at once — what leaves is gone, and nothing moves.
      this.endStrip();
      this.kept = [];
      this.refused = [];
      this.arrived = [];
      this.held = null;
      this.stood = this.givenItems;
      this.count = this.stood.length;
      this.hush = true;
      this.endDrag();
      this.changed();
    }
    if (this.isDisabled && this.receiving) this.endDrag();
    // CCM-30: the product's sentence, when it is set to a text or changed — never the one it was first presented with.
    if (changed.has('announcement') && this.hasUpdated && this.announcement.trim()) {
      this.own = this.announcement;
      this.changed();
    }
    if (this.hasUpdated) {
      // CCM-17: the button in the send button's place may change with this update; CCM-4: so may where the attach button stands.
      const active = this.shadowRoot?.activeElement ?? null;
      this.sendHeld = (!!active && active.matches('.send > *')) || [...this.slotted('send'), ...this.slotted('stop')].some(holdsFocus);
      this.startHeld = !!active && active.matches(`tanrei-file-picker > ${BUTTON}`);
      // CCM-35: the glyph in the send button's place as it is drawn, before the update can change it.
      const span = this.glyph;
      this.glyphWas = span ? { span, text: span.textContent ?? '', opacity: span.getAnimations().length ? Number(getComputedStyle(span).opacity) : 1 } : null;
    }
    // CCM-35: the File items of the files it keeps that this update adds or takes away, read as they are drawn.
    this.planOwn(reset);
    // CCM-6, CCM-17: the Button it brings in the send button's place takes the variant the system names — read after the
    // render with every other host's of the turn, and given before that Button is drawn (src/primitives/read-phase.ts).
    readTogether(() => {
      if (!this.isConnected) return;
      const variant = compChoice(this, `${PREFIX}-send-button-variant`, BUTTON_VARIANTS);
      return () => giveVariant(this.renderRoot.querySelector(`.send > ${BUTTON}`), variant);
    });
  }

  protected override firstUpdated() {
    // CCM-30: the File items that are here now are the ones it was presented with.
    this.changed();
  }

  protected override updated(changed: PropertyValues<this>) {
    // The render that has just ended gave the typing area what was set; from here the value is its own.
    this.pending = false;
    super.updated(changed);
    this.provider.sync();
    this.tellItems();
    this.lend();
    this.keepFocus();
    this.syncForm();
    this.tellSendable();
    this.watch();
    if (!this.line) void this.input?.updateComplete.then(() => this.measure());
    // CCM-1: a layout given or taken back, or a placeholder taken away, changes the line's widths (`extentOf()`) and no
    // size it watches.
    if (changed.has('layout') || changed.has('placeholder')) this.measure();
    if (this.presented) this.reports(changed);
    // CCM-35: what this update changed moves — the glyph in the send button's place, and the strip.
    const was = this.glyphWas;
    this.glyphWas = null;
    const span = this.glyph;
    if (was && span && span === was.span && (span.textContent ?? '') !== was.text) this.crossFade(span, was);
    if (this.stripPlan && !this.stripStarting) void this.startStrip();
  }

  /**
   * CCM-10, CCM-26: the product's own Buttons in the slots are disabled as their own `disabled` does — every one while
   * the chat composer is disabled, and the one in the send slot while nothing can be sent — and each gets back what it
   * had; one the product disabled itself is never enabled.
   */
  private lend() {
    const disabled = this.isDisabled;
    const now = new Map<Element, boolean>();
    for (const element of [...this.slotted('leading'), ...this.slotted('trailing'), ...this.slotted('stop')]) now.set(element, disabled);
    for (const element of this.slotted('send')) now.set(element, disabled || !this.sendable);
    for (const [element, off] of now) {
      giveAttributes(element, { disabled: off });
      this.lent.add(element);
    }
    for (const element of [...this.lent]) {
      if (now.has(element)) continue;
      takeBack(element);
      this.lent.delete(element);
    }
  }

  /**
   * CCM-17: the button in the send button's place changed while it had focus — focus stays on the button now there, or
   * goes to the typing area where that one is disabled. CCM-4: an attach button the layout drew again keeps its focus.
   */
  private keepFocus() {
    if (this.sendHeld) {
      this.sendHeld = false;
      const place = this.renderRoot.querySelector<HTMLElement>(`.send > ${BUTTON}`) ?? this.slotted(this.sending && this.stoppable ? 'stop' : 'send')[0] ?? null;
      // A Button that is disabled now gives its focus up a moment later: it is not waited for.
      const off = !place || (place as { disabled?: unknown }).disabled === true;
      if (off) {
        if (!this.isDisabled) this.input?.focus();
      } else if (!holdsFocus(place)) place.focus();
    }
    if (this.startHeld) {
      this.startHeld = false;
      const attach = this.renderRoot.querySelector<HTMLElement>(`tanrei-file-picker > ${BUTTON}`);
      if (attach && !holdsFocus(attach) && !this.shadowRoot?.activeElement) attach.focus();
    }
  }

  /** What a debug build is told about the content, once it has all been written: the chat composer still renders. */
  private check() {
    this.reports(new Map() as PropertyValues<this>, true);
  }

  private reports(changed: PropertyValues<this>, all = false) {
    const has = (name: keyof TanreiChatComposer) => all || changed.has(name);
    if (DEBUG && has('layout') && !LAYOUTS.includes(this.layout)) report(this, 'CCM-4', `layout "${String(this.layout)}" is not a layout of the chat composer; it is laid out as "inline"`);
    if (DEBUG && has('sendKey') && !SEND_KEYS.includes(this.sendKey)) report(this, 'CCM-12', `send-key "${String(this.sendKey)}" is not a value of sendKey; Enter sends, as with "enter"`);
    if (DEBUG && has('attachments') && !ATTACHMENTS.includes(this.attachments)) report(this, 'CCM-38', `attachments "${String(this.attachments)}" is not a way of holding attachments; none can be attached, as with "none"`);
    if (DEBUG && has('attachmentForm') && !FORMS.includes(this.attachmentForm)) report(this, 'CCM-44', `attachment-form "${String(this.attachmentForm)}" is not a form of the attachments; each file's form is chosen, as with "auto"`);
    // CCM-7: an element in the attach slot while nothing can be attached is not drawn.
    if (DEBUG && this.attaches === 'none' && this.slotted('attach').length) report(this, 'CCM-7', 'the attach slot holds an element while attachments is "none"; it is not drawn — say attachments="own" or "given"');
    // CCM-8: what a slot holds is laid out as it is; one that is not a Button is said.
    for (const name of ['leading', 'trailing'] as const) {
      const other = this.slotted(name).find((element) => element.localName !== BUTTON);
      if (DEBUG && other) report(this, 'CCM-8', `<${other.localName}> in the ${name} slot is not a tanrei-button; it is laid out in its place as it is`);
    }
    // CCM-31: a control that assistive technology cannot name is a functional failure.
    if (DEBUG && !this.groupName) report(this, 'CCM-31', 'label is empty and no field names the chat composer, so the group and its typing area have no accessible name; give it a label, or put it in a tanrei-field', { level: 'error' });
    const stop = this.sending && this.stoppable;
    if (!stop && !this.slotted('send').length && !this.words.get('sendLabel', this.sendLabel)) this.words.missing('sendLabel', DEBUG && { id: 'CCM-31', effect: 'the send button is drawn and works, and has no accessible name' });
    if (stop && !this.slotted('stop').length && !this.words.get('stopLabel', this.stopLabel)) this.words.missing('stopLabel', DEBUG && { id: 'CCM-31', effect: 'the stop button is drawn and works, and has no accessible name' });
    if (this.attachShown && !this.slotted('attach').length && !this.words.get('attachLabel', this.attachLabel)) this.words.missing('attachLabel', DEBUG && { id: 'CCM-31', effect: 'the attach button is drawn and works, and has no accessible name' });
    // CCM-22, CCM-31: a refused file's File item without the product's sentence for its reason is drawn with its mark and its name.
    for (const reason of ['type', 'size', 'count'] as const) {
      if (this.refused.some((own) => own.reason === reason) && !this.sentence(reason)) this.words.missing(REASON_WORDS[reason], DEBUG && { id: 'CCM-22', effect: `a file refused for its ${reason} is drawn as a failed row without a sentence that says why` });
    }
  }

  // ─── What it draws ────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * CCM-22, CCM-44: a File item it draws itself. A kept file is a pending File item given the file's handle — a tile
   * with its picture and no drawn name for an image (auto, tile), a tile for any file (tile), a row otherwise; a
   * refused one a failed row with the product's sentence, given no handle and never retryable. Neither is pressable.
   */
  private ownItem(own: Own, leaving: boolean) {
    const image = fileKind(own.file.type, own.file.name) === 'image';
    const tile = !own.reason && (this.attachmentForm === 'tile' || (this.attachmentForm !== 'row' && image));
    const pictured = tile && image;
    return html`<tanrei-file-item
      part="file-item"
      exportparts=${ITEM_PARTS.attribute}
      .file=${own.reason ? null : own.file}
      .name=${own.file.name}
      .mediaType=${own.file.type}
      .status=${own.reason ? 'error' : 'pending'}
      .errorText=${own.reason ? this.sentence(own.reason) : ''}
      .form=${tile ? 'tile' : 'row'}
      .preview=${pictured}
      .nameHidden=${pictured}
      ?data-leaving=${leaving}
      ?inert=${leaving}
      aria-hidden=${leaving ? 'true' : nothing}
      @remove=${(event: Event) => this.removeOwn(event, own)}
      @retry=${this.stop}
      @click=${this.stop}
    ></tanrei-file-item>`;
  }

  /** CCM-7: its file picker around its trigger — the product's own Button in the attach slot, or the one it brings. */
  private attachPart(disabled: boolean): TemplateResult {
    const own = this.slotted('attach').length > 0;
    return html`<tanrei-file-picker
      part="file-picker"
      exportparts=${PICKER_PARTS.attribute}
      .multiple=${this.multiple}
      .accept=${this.accept}
      .maxSize=${this.maxSize}
      .maxFiles=${this.room}
      .disabled=${disabled}
      @select=${this.onPickerSelect}
      @reject=${this.onPickerReject}
      @tanrei-file-picker-arrival=${this.onArrival}
      >${own
        ? html`<slot name="attach" slot="trigger"></slot>`
        : html`<tanrei-button slot="trigger" part="button attach-button" exportparts=${ATTACH_PARTS.attribute} variant="text" .label=${this.words.get('attachLabel', this.attachLabel)}
            ><span slot="icon">${GLYPHS.attach}</span></tanrei-button
          >`}</tanrei-file-picker
    >`;
  }

  /** CCM-6, CCM-17: the send button — or, while a stoppable sending is under way, the stop button in its place: the product's own in its slot, or the one it brings. */
  private sendPart(disabled: boolean, sendable: boolean): TemplateResult {
    const stop = this.sending && this.stoppable;
    const name = stop ? 'stop' : 'send';
    if (this.slotted(name).length) return html`<slot name=${name} @click=${stop ? this.onStop : this.onSend}></slot>`;
    return html`<tanrei-button
      part=${stop ? 'button stop-button' : 'button send-button'}
      exportparts=${SEND_PARTS.attribute}
      .label=${stop ? this.words.get('stopLabel', this.stopLabel) : this.words.get('sendLabel', this.sendLabel)}
      .disabled=${stop ? disabled : !sendable}
      @click=${stop ? this.onStop : this.onSend}
      ><span slot="icon">${stop ? GLYPHS.stop : GLYPHS.send}</span></tanrei-button
    >`;
  }

  protected override render() {
    const attaches = this.attaches;
    const disabled = this.isDisabled;
    const sendable = this.sendable;
    const stacked = this.stacked;
    const name = this.groupName;
    const own = attaches === 'own';
    const items = own ? this.shownOwn : [];
    const drawn = own ? this.kept.length + this.refused.length : attaches === 'given' ? this.count : 0;
    // CCM-35: the strip is drawn while an item leaves, and takes no room while only those are in it.
    const leaving = own ? this.leavingOwn.size : attaches === 'given' ? this.leavingGiven.size : 0;
    const hasStart = this.attachShown || this.slotted('leading').length > 0;
    const hasEnd = this.counts || this.slotted('trailing').length > 0;
    // CCM-2, CCM-3: what stands before the typing area, or at the start of the row beneath — and what stands after it, or
    // at that row's end. Both stand in the line's one box, in the order of the layout this element decided, which is the
    // focus order; the stylesheet places each by its order whatever order they stand in (`stackedRules()`).
    const startGroup = hasStart ? html`<div class="group start">${this.attachShown ? this.attachPart(disabled) : nothing}<slot name="leading"></slot></div>` : nothing;
    const end = hasEnd
      ? html`<div class="group end">${this.counts ? html`<span part="counter" class="counter" ?data-over=${this.over}>${this.counterText}</span>` : nothing}<slot name="trailing"></slot></div>`
      : nothing;
    return html`
      <div
        part="container"
        class="capsule"
        role="group"
        ${delegatedAria(this, { 'aria-label': name, 'aria-busy': this.sending && 'true', 'aria-disabled': disabled && 'true' })}
        data-layout=${stacked ? 'stacked' : 'inline'}
        data-turn=${!this.rowHolds ? 'inline' : this.layout === 'stacked' ? 'stacked' : 'auto'}
        ?data-error=${this.isError}
        ?data-focused=${this.typing && !disabled}
        ?data-receiving=${this.receiving && !disabled}
        ?data-disabled=${disabled}
        @mousedown=${this.onGround}
      >
        <span class="outline"></span>
        <div class="strip-box">
          <div part="strip" class="strip" role=${drawn ? 'list' : nothing} aria-label=${drawn && name ? name : nothing} ?hidden=${!drawn && !leaving} ?data-empty=${!drawn}>
            ${own ? repeat(items, (each) => each, (each) => this.ownItem(each, this.leavingOwn.has(each))) : attaches === 'given' ? html`<slot></slot>` : nothing}
          </div>
        </div>
        <div class="lines">
          <div class="line" ?data-start=${hasStart} ?data-end=${hasEnd}>
            ${!stacked ? startGroup : nothing}
            <tanrei-embedded-text-input
              class="typing"
              part="embedded-text-input"
              exportparts=${INPUT_PARTS.attribute}
              multiline
              .value=${this.value}
              .label=${name}
              .placeholder=${this.placeholder}
              .minRows=${this.minRows}
              .maxRows=${this.mostRows}
              .enterKey=${this.enterKey}
              .description=${this.description}
              .error=${this.isError}
              .disabled=${disabled}
              @input=${this.onInput}
              @action=${this.onAction}
              @change=${this.stop}
              @rowschange=${this.onRows}
              @focusin=${this.onTypingFocus}
              @focusout=${this.onTypingBlur}
              @paste=${this.onPaste}
            ></tanrei-embedded-text-input>
            ${!stacked ? end : nothing}
            <div class="group send">${this.sendPart(disabled, sendable)}</div>
            ${stacked ? startGroup : nothing}${stacked ? end : nothing}
          </div>
        </div>
        <span class="extent" aria-hidden="true"></span>
        <span class="width" aria-hidden="true"></span>
        <div class="measures" aria-hidden="true">
          <span class="probe" data-of="inline"></span><span class="probe" data-of="input"></span><span class="probe" data-of="start"></span
          ><span class="probe" data-of="padding"></span><span class="probe" data-of="gap"></span><span class="probe" data-of="edge"></span
          >${this.counts ? html`<span class="widest">${this.widestCount}</span>` : nothing}<span class="timing"></span>
        </div>
        <div class="announce" aria-live="polite" aria-atomic="true"></div>
      </div>
    `;
  }
}

// Its `disabled` attribute, written while it holds focus, waits until focus has left: a frame at most.
disabledWaitsWhileFocused(TanreiChatComposer);
// CCM-45: the product's ARIA on the host is its group's (src/primitives/delegated-aria.ts), but for its name, its busy state
// and its other states, which are its props (CCM-29).
delegatesAria(TanreiChatComposer, {
  owns: ['aria-label', 'aria-labelledby', 'aria-busy', 'aria-disabled', 'aria-invalid', 'aria-errormessage'],
  sentence: 'CCM-45',
  instead: { 'aria-label': 'name it with label', 'aria-labelledby': 'name it with label', 'aria-busy': 'it is busy while sending is true' },
});
if (!customElements.get('tanrei-chat-composer')) customElements.define('tanrei-chat-composer', TanreiChatComposer);

declare global {
  interface HTMLElementTagNameMap {
    'tanrei-chat-composer': TanreiChatComposer;
  }
}
