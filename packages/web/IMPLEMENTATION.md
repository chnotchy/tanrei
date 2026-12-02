# @tanrei/web — how it is built

> What the spec, the custom elements manifest and the tokens do not say: how the web build does the hard parts, why,
> and the web's limits. Start with `pnpm feature-map <component>` (surface, requirements, tokens, files, the commands
> that verify it), then read the section it points to. The package's users read [`README.md`](README.md) and the
> documentation site; this file is not published. A comment in the source that cites "README" and a section name means
> a section of this file.

Without a bundler a browser resolves no bare specifier: serve `node_modules/@tanrei/web/dist/` and reference the files
by path (`dist/tokens.css`, `dist/tanrei.bundle.js` — a self-contained ES module, Lit included, that registers every
element). A preset (in `@tanrei/web-showcase`) or a product's layer is one more stylesheet scoped to
`[data-tanrei-system="<id>"]`, on `<html>` or any subtree; `data-tanrei-theme` and `data-tanrei-contrast` work the same
way. Each entry registers what a system ships: `@tanrei/web` the default system's components, `@tanrei/web/all` every
element, `@tanrei/web-showcase/<id>` a preset's; the builds write the last two and `dist/custom-elements/<id>.json` from
the components manifests (`scripts/entries.js`). `custom-elements.json` lists the public surface only: no private or
protected member, no styles' text (`custom-elements-manifest.config.mjs`).

### A page that changes its tokens at run time

A change of theme, contrast or system on the root restyles the whole page: every element inherits the ten thousand
custom properties `tokens.css` declares there. That costs a few tens of milliseconds for 2,000 elements in every engine
(`src/styles/restyle.perf.test.ts`) — unless the document has a **registered custom property** (`@property` or
`CSS.registerProperty()`; one is enough, used or not) and the page's own stylesheet has one of two shapes (1,000 plain
elements, in ms):

| The page's own sheet has | Chromium | Firefox | WebKit |
|---|---|---|---|
| nothing of the kind | 12 | 9 | 9 |
| `* { transition-duration: 0.01ms !important }` (the usual reduced-motion reset), and a property is registered | 694 | 28 | 676 (where it inherits; 14 where none does) |
| the same reset, and no property is registered | 31 | 25 | 17 |
| the same with `0s`, and a property is registered | 12 | 12 | 676 (where it inherits) |
| `* { transition: color 1s }` (a transition starts on every element), and a property is registered | 689 | 18 | 8 |
| the same, and no property is registered | 24 | 17 | 11 |

**So no stylesheet of the package has an `@property` rule and no script of it registers a property**
(`src/styles/registered-properties.test.ts`, three engines). The link's, prose's, the accordion's and the tree view's
sheets used to register twelve names; a change of contrast on 2,000 mixed elements with prose took Chromium 370 ms and
now takes 46. What a registered name did is done without one:

| It was registered for | Now |
|---|---|
| a line's height as a length, so a part with its own font (a glyph, a task's mark) centres on the first line of its parent's text | the part says `1lh` in its own `line-height` — there the unit is the PARENT's line — and reads it back as its own `1lh`; a glyph taller than its box is centred by a flex container |
| a state's color changing over the state motion under a held press | the background's own transition |
| the hold of a press that no script answers (link, accordion, table of contents, breadcrumbs, table, pagination) | the pressed color is an image of one color and the state's color under it is clipped away (`background-clip: border-box, text`), both said by two unregistered names that step back after press-hold (`transition-behavior: allow-discrete`); nothing fades while the press is held, the hold ends in a step |
| the accordion's clock, whose transition the element hears | an unregistered name that changes in one step over the disclosure motion |
| the tree view's depth as a length | the sum as written, one `calc()` longer a level, handed down in two unregistered names and computed where a real property reads it |
| a length the tree view's script reads (a level's indent, a chevron's least hit width) | said in `object-position` (which draws nothing on a non-replaced element) and read from its computed value |

**Chromium pays for any registered property, WebKit for one that inherits.** A page that registers one, or loads a
library that does:

- **Give no duration to a transition of every property wholesale.** `transition-property` is `all` until a rule says
  otherwise, so a duration alone on `*` makes every element transition everything, and Chromium walks each element's
  custom properties at every restyle: 0.7 ms an element, 70 s for 9,000. Reset with `transition-property: none
  !important` instead (9,000 elements: 0.09 s Chromium, 0.05 s Firefox, 0.23 s WebKit) and name the properties of any
  other transition. A reset does not reach into a shadow root and has nothing to add there: the components reduce
  their own motion (`reducedMotion()`).
- **A transition that starts costs the same once**, in Chromium: the components' own state transitions start at a theme
  change (2,000 mixed elements: 0.3 s with a registered property, 0.04 s without), so such a page should not add a
  colour transition to everything.
- **Register no custom property that inherits**: hand a computed value down in a second, unregistered name
  (`--line: 1lh; --line-for-children: var(--line)`).

And in every engine:

- **A single token set on the root from script is slow in WebKit** — `documentElement.style.setProperty('--tanrei-…',
  v)` takes 2 to 10 s for 1,000 to 2,000 elements when the root already declared the token: the root's set of custom
  properties is compared with the one before, element by element, until the first value that differs. A set of another
  size is not compared, so change the number of names with the write:

  ```js
  const root = document.documentElement.style;
  root.setProperty('--tanrei-comp-menu-surface-min-width', '20rem');
  if (root.getPropertyValue('--changed')) root.removeProperty('--changed');
  else root.setProperty('--changed', '1');
  ```

  `setTokens(tokens, { on })` (`src/set-tokens.ts`) does this: each write adds or takes off a name never written
  before (`--tanrei-tokens-written-<n>`), on any element — a name an element below already held of its own leaves that
  element's count, and everything it holds, unchanged (the app shell writes on the root, on itself and on its
  navigation region: with the same few names on each, one header height in three took 6.9 s on 17,000 elements).
  2,000 elements: 0.08 s with it, 9.9 s without. The tests write root tokens through `rootTokens()` (`test/harness.ts`)
  for the same reason. A component token set one element lower (`body`) is twenty times cheaper; a system token cannot
  be, because the component tokens that read it are computed on the root. A change of `data-tanrei-theme`, `-contrast`
  or `-system` needs none of this: the first value differs at once.

**What a system leaves out (AVL-1…3).** The system's stylesheet carries `--tanrei-unavailable: "<component>
<component>:<variant> …"`, read from the cascade at the element, so it follows `data-tanrei-system` like every token;
the system's name comes from `--tanrei-system`, else the nearest `data-tanrei-system`, and the replacement from
`--tanrei-unavailable-replacement`, which the build writes from the components manifest's `insteadUse`. A product's
sheet from `tanrei build` declares the same lists in its own scope, so an element under the product's system never
reads the default system's from `:root`. An element drawn in another's shadow root is reported under the element the
product wrote (`variant "outlined" of text-field`, not its text input's). A component that lives in a layer
(`<tanrei-fab-menu>`, m3-like) is named in `--tanrei-unavailable-layer`; `@tanrei/web` does not register it, and a
product on another system takes it with `"components": { "include": [{ "name": "fab-menu", "from": "m3-like" }] }` and
imports `@tanrei/web/components/fab-menu`.

## Choices of kind (`sys.behavior.*`)

A choice of kind reaches CSS as its **name**, never as the index the token file stores. The names are inherited custom
properties declared wherever the system is, so they cross shadow boundaries, follow a runtime switch of
`data-tanrei-system`, and do not leak between two systems on a page. Read them with
`@container style(--tanrei-sys-behavior-…: <name>)` for anything static (Chromium 111+, Safari 18+, current Firefox),
or `getComputedStyle()` at the moment of the interaction for what already needs script (a ripple needs the point of
contact). Never cache the value, never branch on a system's id; an unknown name is the first value.

### What `<tanrei-button>`, an interactive `<tanrei-card>`, `<tanrei-main-action-button>`, the toggle and items of `<tanrei-fab-menu>`, `<tanrei-chip>`, the days, years and view toggle of `<tanrei-calendar>`, the rows of `<tanrei-list>` and `<tanrei-menu>`, the tabs of `<tanrei-tabs>`, the selectors of `<tanrei-date-time-picker>`, the destinations of the navigation bar and the destinations and group rows of the drawer, the bar and the suggestions of `<tanrei-search>`, the segments of `<tanrei-segmented-button>`, the halves of `<tanrei-button-with-menu>`, the drag handle of `<tanrei-bottom-sheet>` and `<tanrei-handle>` draw

- **`ripple`**: the pressed container color as a layer growing from the point of contact (the center for Enter /
  Space), clipped to the container shape inside the outline; it fades once the press has ended and press-hold has
  passed — still growing, if the press was short. The other parts take their pressed tokens at once; the container
  underneath keeps the color of the state under the press. Under reduced motion the layer appears whole and leaves at
  once: an overlay.
- **`dim`**: the pressed opacity on the whole control, no layer; **`none`**: every part stays with the state under the
  press.
- **`glow`**: the two focus colors as a soft halo, each blurred by its own width, never animated. A transparent outline
  stays underneath so forced colors still shows a ring. Read by a style query, and from the computed value when focus
  arrives in a browser without style queries.

**Press-hold (BTN-8).** `data-pressed="<feedback>"` on the inner button, set on pointer down and on Enter / Space, stays
at least `sys.motion.duration.press-hold` even when the press ends within a frame, as a key press and a tap do. A
pointer press lasts while the pointer is down, whatever happens to focus (Safari takes focus from a focused button on
mouse down); a key press also ends when focus leaves, because its key-up will arrive elsewhere.

### Separation (`sys.behavior.separation`)

Each component reads the choice with a style container query on a private property of its host
(`src/primitives/separation.ts`: `separationHost()`, `whenGap()`), so the attribute, a layer that sets the component
token and a system switched on any ancestor are followed at once, with no script. The divider form is the plain rules —
divider is the first value, and so what an unknown name draws. A browser without style container queries gets the name
from the element's script at render (`data-separation`), which follows a system switched on the root
(`SystemWatchController`) and the attribute, but not a token changed on another ancestor without a render.

### Corner smoothing (`sys.shape.corner-smoothing`; the web's curve)

The amount is 0–1 with Figma's meaning (0 a quarter circle, 0.6 the iOS continuous corner). The web has no Bézier
corner on a box, only `corner-shape: superellipse(k)`, and a superellipse at the token's radius is never nearer Apple's
corner than a circle is — Apple's curve is as deep as the circle on the diagonal but runs 1.53 r along the edges. So the
amount `s` moves two things, both linear and the identity at 0 (`src/styles/shape.ts`, one rule for every component):
the exponent `2 + s` (`corner-shape: superellipse(log(2 + s, 2))`) and the radius `r · (1 + 0.4 s)` — 2.6 and 1.24 r
at 0.6.

Measured in Chromium at 8× on a 180×80 r20 box, at 0.6 the symmetric difference is **9.5 px² from Figma's three-Bézier
construction** (what Compose and Flutter draw; the floor of the superellipse family is 9.3, a circle 15.9) and **5.7 px²
from CoreGraphics'** `RoundedRectangle(style: .continuous)` (`packages/flutter/tool/continuous_corner_reference.swift`;
a circle 18.2), 1.4 px² on 180×80 r10 and 180×36 r10. Above 0.6 the family drifts (22 px² at 0.8, 60 at 1). Tool:
`scripts/measure-corner-smoothing.mjs`. **Progressive enhancement**: eased where `corner-shape` and `log()` exist
(Chromium 139+, WebKit 26.6); Firefox has neither and draws a circle at the token's radius — its test project runs that
branch. **Pills are round**: a radius of at least half the short side is clamped by the browser, so a superellipse would
flatten the caps where Figma draws a circle. Next to every comp shape token the CSS emitter writes
`--tanrei-comp-<…>-shape-pill` (`1` when the alias chain reaches `sys.shape.corner.full`), and the rule draws such a box
round at its unscaled radius whatever the amount. It follows the token files; a runtime override of the radius alone
does not move it. A component names its shape per state with `cornerRadius(token)`; the focus ring and the ripple scale
theirs by the same `--_corner-scale`, so they follow.

### A control with a destination is a link

With `href` the shadow root holds an `<a href>` in place of the native button: **the same part, drawn from the same
tokens in every state** — there is no link look — so everything a browser gives a link is there (context menu, new tab,
the address to copy or drag, the status bar, a crawler).

- `click` fires once, then the browser follows the address at once, not after press-hold; `preventDefault()` cancels
  the navigation, which is how a client-side router takes it. Space does what it does on any link (it scrolls).
- `target="new"` is `_blank` with `noopener` added to `rel` (never `noreferrer`: add it through `rel`).
- Disabled: the anchor loses `href` and takes `role="link"` with `aria-disabled="true"` — nothing to follow, copy or drag.
- White space is no destination; a `javascript:` address, or one the URL parser rejects, is refused (reported). A path
  or a fragment is resolved against the page's own address.

### An icon, an icon alone, and toggles

`change` fires after `click` has gone through the page, and `selected` has switched before both — a `click` listener
already sees the new value (a native checkbox's order; `afterClick()`).

**The narrow width** is the glyph's box and `container.padding-inline-narrow` on each side, nothing more: there is no
narrow width token, so a narrow button follows its glyph wherever a system re-sizes it. The hit area still reaches the
minimum target; the button is not drawn wider for it.

**While the icon font cannot draw (BTN-49).** Nothing is drawn in the glyph's box — never its name, which a 1 em box
would cut to `ad` or `fav` — and the box keeps its size (`GlyphDrawnController`). What is hidden is the slot (the
slotted glyph inherits its visibility) and the mark's text, not the box, so the busy fade of the box is left alone.
Every component that slots a glyph into a Button gets the same.

**The name (BTN-16).** `label` is the whole accessible name whenever it is given (`aria-label` on the native element);
the drawn text is not exposed a second time. A debug build reports a name that does not contain the drawn text
(trimmed, white space collapsed, case ignored), and that is all: the name is never replaced or joined.

**In a form (BTN-27…33).** The element is form-associated. The `<fieldset disabled>` part is read from the platform at
render (`:disabled` less the element's own attribute, which follows the property one step late), so a Button enabled
by its property can take focus after that one update; `formDisabledCallback` (`takeFormDisabled()`) only asks for the
next render.

- **Disabled while it holds focus.** Chromium takes focus from a form-associated element inside the call that writes
  `disabled` — a `focusout` with no related target, before the page could move focus on — where the other engines, and
  every engine for a native `<button>`, take it at the next frame. So the attribute alone waits while the Button holds
  focus, until focus has left and no longer than the next frame (`waitsWhileFocused()`,
  `src/primitives/disabled-while-focused.ts`); the property and the native button are disabled at once. For that
  frame `hasAttribute('disabled')` and `:disabled` are still false: read `element.disabled`. A `<fieldset>` disabled
  around a focused Button is the platform's alone. Every form-associated element does the same
  (`disabledWaitsWhileFocused(Class)`, `FocusedStop` for a `tabindex` stop of its own);
  `src/primitives/form-disabled.test.ts` holds a row for each.
- **Submit.** After `click` (not cancelled), a submit button appends a hidden native `<button type="submit">` to itself
  (in a slot it does not have, so drawn nowhere) with its `name` and `value`, calls `form.requestSubmit()` with it and
  removes it before returning, also when a listener throws — so validation, `submit`, `event.submitter` and
  `new FormData(form, submitter)` are the platform's, with the entry at the Button's own place. For that dispatch the
  form has one control more, and `submitter` is that button. Not held for press-hold.
- **The default button** is the form's first submit button in document order, native or Tanrei's (never a toggle or a
  link). Enter in a Tanrei control presses it through `pressDefaultButton()` (`src/primitives/default-button.ts`),
  which every Tanrei text-like control calls in place of `form.requestSubmit()`.
- **Enter in a native control.** What a native control does with Enter is its engine's own (a `<select>` and a range
  input submit in Chromium and WebKit, not Firefox; modifier keys only in Firefox; never for the Enter that ends an
  input method's composition; always after `change`). Tanrei does not list that: while a form holds a Tanrei submit
  Button, one capture `keydown` listener (`watchNativeInputs()`, on the window or the shadow root) gives the Button, for
  the length of the key, a hidden native submit button that is the form's first exactly when the Button is. The browser
  presses it where and whether it would press its own default button; that press is stopped at the window, its
  submission cancelled, the hidden button removed, and the Button's `click()` called. A page hears the same events in
  the same order as with a native default button (`src/primitives/default-button.test.ts`, against a twin form). What
  a page can still see: `form.elements` holds one control more between that `keydown` and the press (or `keyup`), a
  `MutationObserver` on the Button sees a child come and go, and a capture listener added to the window before the
  first Tanrei submit Button connected hears the stopped press.
- **Not read:** `formaction`, `formmethod`, `formenctype`, `formtarget`, `formnovalidate`. The shadow root's native
  button stays `type="button"`: no form can own it there.
- **React.** `form` is written as the attribute: the element's `form` property has only a getter, which neither
  `@lit/react` nor React can assign.

## Composed elements

A composed component (a text field, a select field, a one-time-code field, the file upload) is on the web **a custom
element whose shadow root holds its members' own custom elements**, by their tags. It copies nothing a member draws,
writes none of a member's custom properties and reads none of its tokens. `src/primitives/composed.test.ts` holds the
shared rules for every composed element.

**What to call** (`src/primitives/composed.ts`, `forward.ts`, `form-says.ts`, `default-button.ts`):

- `ComposedElement` — the base: `focus()` / `blur()` passed to `control`, a click on the host (a page's `<label for>`)
  focusing it, `autofocus`, `pass(name)` for a slot passed on, an `updateComplete` that waits for the members, the
  frame's "ask again" passed down (`FIELD_CONTROL`). Styles `[composedHost, hiddenHost]`.
- `ComposedControl<V>` — with a value member (`valueMember`, `static formAssociated = true`): `memberValue()` /
  `giveValue()` for the `value` accessor, the form API, reset (`firstValue()`), restore, `formDisabled`; it repeats on
  its own `ElementInternals` what the member tells its own. `memberUpdated()` runs after each word the member tells its
  form: where the spec has `fills`, set the other member's property there.
- `forward(this, NAMES)` sets each named property on a member on every render. `exported(Member, collisions?)` makes
  `exportparts` from the member's `static parts`; for a part name two members share,
  `{ label: { as: 'field-label', bare: true } }` (the bare name only where the spec says the two are never drawn at once).
- In a member: `FormSays` wraps `setFormValue()` / `setValidity()` and tells the composed element; `formOf(this,
  this.form)` is the form to submit on Enter, the composed element's when the member is in its shadow root.
- `fieldDelegatesAria(Class, Control, sentence)` moves the product's `aria-*` from a host that has no role (a composed
  field, a checkbox group) to its control, but for the name, the disabled state and what the control owns, which a debug
  build reports.

**What a member must offer** (nothing changes outside a composed element): `static readonly parts`, marked `@internal`
and equal to its `@csspart` lines; `FormSays` for every form value and validity, with `value` readable back at once and
set **before** it dispatches; `pressDefaultButton(formOf(this, this.form))` where it submits on Enter. Its events are
composed and bubbling already, so they leave the composed element's shadow root with it as their target.

**The element**, for a frame and one control:

```ts
const FIELD = ['label', 'labelHidden', /* … every prop from the Field, but `disabled` */] as const;
const INPUT = ['value', /* … every prop from the control */] as const;
const FIELD_PARTS = exported(TanreiField);
const INPUT_PARTS = exported(TanreiTextInput);

/**
 * @tag tanrei-text-field
 * @slot label-icon - => tanrei-field
 * @csspart field - The frame: the `<tanrei-field>` it is built from.
 * @exportparts tanrei-field
 * @exportparts tanrei-text-input
 * @fires input - => tanrei-text-input
 */
export class TanreiTextField extends ComposedControl<string> {
  static formAssociated = true;
  /** @internal */
  static readonly parts: readonly string[] = ['field', 'text-input', ...FIELD_PARTS.names, ...INPUT_PARTS.names];
  // In place, exactly as the member declares each: the same attribute, type and reflection.
  static override properties: PropertyDeclarations = { label: { type: String }, /* … */ value: { type: String } };
  /** @from tanrei-field.label */
  label = '';
  /** @from tanrei-field.disabled */
  disabled = false;
  /** @from tanrei-text-input.value */
  get value(): string { return this.memberValue(''); }
  set value(value: string) { this.giveValue(value); }
  protected override get valueMember() { return this.renderRoot?.querySelector<TanreiTextInput>('tanrei-text-input') ?? null; }
  protected override render() {
    return html`<tanrei-field part="field" exportparts=${FIELD_PARTS.attribute} ${forward(this, FIELD)} .disabled=${this.disabled || this.formDisabled}
      >${this.pass('label-icon')}<tanrei-text-input part="text-input" exportparts=${INPUT_PARTS.attribute} ${forward(this, INPUT)} ${delegatedAria(this, {})}></tanrei-text-input
    ></tanrei-field>`;
  }
}
fieldDelegatesAria(TanreiTextField, TanreiTextInput, 'TXF-62');
```

**The checklist** (what `composed.test.ts` does not catch by itself):

- The module imports each member's module. No text stands between a frame and its control.
- Every spec prop with `from` is in `static properties` in place with the member's own options, has a field with the
  member's default and `/** @from <tag>.<property> */`, and is in that member's `forward()` list. The frame gets
  `disabled || formDisabled`, so its label follows a disabled fieldset. The member's own `label`, `error` and `disabled`
  are never set where the frame says them: they reach it through the Field's connection.
- `value` is the accessor, never a field; another first value overrides `firstValue()`.
- `static formAssociated = true` is written in the class — `src/primitives/form-disabled.test.ts` and the React
  wrappers' test find elements by it — and the element has an entry in that test's `SUBJECTS` and in
  `packages/react/test/marks.test.mjs`.
- Events and slots passed on are in the class comment (`@fires <name> - => <tag>`, `@slot <name> - => <tag>`); an
  event of a member the spec does not list is stopped at the shadow root, and the spec says so.
- Leave `shadowRootOptions` alone where the element holds text a press must not act on. The host takes no `tabindex`,
  no role, no ARIA attribute. The element dispatches no event and writes no custom property but the hit-area caps
  (`TARGET_CAPS` via `rowTargets()`, read only by `neighbourTarget()`).
- `pnpm --filter @tanrei/web generate`: the analyzer plugin (`tanrei-composed-from`) copies each member's description,
  type and default into the manifest; re-export the member's detail types (`export type { … }`).
- `test/harness.ts`: a `STAGING` entry at the width its twins are drawn at; one `DRIVEN` entry in `composed.test.ts`
  (how a person causes each event, a value, an instance with every part drawn). The twins then compare pixels and the
  accessibility tree with the fixture each `twin` names, in three engines. The element's own tests cite only its own
  sentences.

**Members that are the product's own children** (a set of checkboxes, of radio buttons): the element extends
`ComposedElement`; the frame stands around a `<slot>`, the value and the form are the element's own (see
`<tanrei-checkbox-group>`). Its `DRIVEN` entry gives `children` and `placed`; its twins compare the set — the frame's
role, name, description, required, invalid, orientation, disabled, and each control's state, position and whether it
is the stop — and, in Chromium, the two accessibility trees line by line (`test/ax-tree.ts`).

**What the three engines do** (each held by a test):

- **`autofocus`**: the browser focuses nothing for it on a host that is not focusable, nor for the attribute copied
  into a shadow root on first load (one engine of three does). The element focuses its control itself, once, on first
  render, where nothing else has focus.
- **The validity anchor**: `setValidity(flags, message, anchor)` takes the native element two shadow roots down in all
  three; `reportValidity()` focuses it. Where the bubble is drawn cannot be read from script.
- **`<label for>`**: the click arrives on the host (trusted), the browser focuses nothing, the element's listener
  focuses the control once.
- **`exportparts`**: `label, label: field-label` exports one part under both names in all three.
- **A disabled host** gets no `mousedown` or `click`, whatever is pressed inside; `formDisabledCallback` fires for the
  host's own attribute and a fieldset's alike (`FormDisabledController` reads the fieldset's part from `:disabled`).

**Splitting a field that draws its own frame** (how the text, number and color fields, the select and the combobox
were built), each step green before the next:

1. **Move, and change nothing drawn.** `git mv` to `components/<name>-input/`, rename, keep the old tag defined for
   the step, re-point the tokens (the box's to `--tanrei-comp-<name>-input-*`, a row's to `--tanrei-comp-field-*`;
   `reference()` in `packages/tokens-build/test/field-frame.test.js` is the mapping). **Prove it with pictures**: draw every fixture with the bundle before and after, in one browser
   process, and compare pixel by pixel in three engines; a recorded baseline is never updated for it.
2. **The Field's side first**, if the control says something the Field does not hear yet: a sentence of the Field's
   spec, then an optional member of `FieldSays` (`drawsLabel`, `inset`, `refusal`, `drawnFocused`) or `FieldState`, so
   a control and a frame that do not know it keep working.
3. **Take the frame out of the input**: delete the label row, tag, help, error and count; host `display: block`;
   `new FieldControlController(this, { errorCondition: true, named: …, says: … })`, with the name, description,
   required, invalid, disabled (and for a floating label `labelHidden`, `requiredMark`) from `frame`. `inset` is
   **lengths of your own tokens** (`var()` / `calc()` resolve where the Field reads them); nothing is measured. ids
   cannot cross the roots, so a description becomes hidden elements of your own shadow root. **The value before the
   event**: a capturing listener on an ancestor hears the browser's composed `input` before your listener, so `value`
   reads what the person has just done to the native element until you have taken it (`nativeSeen`, `afterEdit()` in
   the text input); your own event sets the value first. `focus()` goes where a press on the box goes (the Field calls
   it for a press on its label row). `OpenAxesController` and `AvailabilityController` take the input's name.
4. **The composed field** from the template above.

What moves with it every time: `test/harness.ts` (stage the twins **exactly** as the composed fixtures, down to `lang`,
or the twin test fails on text set for another language), `DRIVEN`, `SUBJECTS`, `packages/react/test/marks.test.mjs`,
`systems.test.ts`, the ids in `playwright.config.ts`, `tab-view.ts`'s list of what takes sideways drags. Tests of a
sentence retired to the Field are deleted (the Field's tests and the twins hold it); a test of "the Field that frames
it" puts a Field around the input (`frame()` in `text-input.test.ts`).

What to know (each held by a test):

- A report the Field makes about its control waits for a control that has not drawn: an inner Field asks only after
  the composed field rendered.
- A control that changes what it says in the event in which focus leaves it is heard by the Field before the Field's
  own `focusout`: the Field asks `:focus-within` before it announces.
- A press on text that is not a control takes focus from the input (the platform's); "does nothing" (FLD-12) means no
  focus arrives.
- The requirement tag clips one device pixel column of a Hebrew or Arabic word at each end: the Tag's own, for every tag.

## `<tanrei-divider>`

**The line** is a border on an absolutely positioned child, so an inset shortens what is drawn, never what layout sees.
A border because engines snap its width to whole device pixels (never less than one) and its edges to the grid (DIV-8);
Firefox snaps a border's edges only on a transformed box, so the line carries an identity `translate`. A hairline
thinner than a device pixel is one device pixel in WebKit and one CSS pixel in Chromium and Firefox.

**Dotted and dashed** are the same border under a mask, not `border-style: dotted | dashed`, whose lengths each engine
chooses. The component lays the dashes out itself (as many as fit, first at the start, last at the end, every gap
widened alike) as one mask image the size of the line — not a repeated tile: WebKit spaces `mask-repeat: space` by
whole CSS pixels (the last dash falls short) and every engine rounds a fractional tile (the pitch drifts). Round ends
are an SVG of round-capped strokes shortened by half the thickness; Firefox and WebKit draw nothing from an image under
a device pixel tall, so round caps appear only from two device pixels up.

**Wavy** is an SVG path of circular arcs, laid out again on resize: a whole number of waves nearest `wavelength`, the
crest capped at a quarter of the fitted wavelength. The dashes and the wave are laid out when a prop or the size
changes; a change to a pattern token alone is not seen until then.

## `<tanrei-badge>`

The host is an inline flex box exactly the anchor's size, the badge absolutely positioned on it with `pointer-events:
none`. A ResizeObserver measures the pill's height, so its leading circle stays on the corner however large the text.
The outline is a spread shadow outside the edge. **Semantics**: an ID reference cannot cross the shadow root, so the
badge sets `aria-description` on the anchor and restores the anchor's own when it stops; `<tanrei-button>` passes a
host's `aria-description` on to its native button (`delegatesAria()`, `src/primitives/delegated-aria.ts`). The label is
an isolated LTR run, so `999+` keeps its plus after the digits in an RTL page.

## `<tanrei-tag>`

The host leaves `pointer-events` as they are: inside a link, a button or a row, input over the tag reaches that
element. The status label is visually hidden text before the label. The outlined edge is an inset ring, so it changes
neither the box nor the content's place. The host is `inline-flex` on the label's baseline, so a tag sits on the
baseline of the text beside it with or without a mark. **Right to left**: the label carries `dir="auto"` when it has a
letter, so the box that cuts it has the label's direction and the ellipsis is at its own end in every engine
(`unicode-bidi: plaintext` alone orders the text, but WebKit then cuts it at the layout's end and Firefox draws no
ellipsis). **Forced colors**: the glyph draws without the mode's backplate, which would cover the edge at a round end.

**Without script.** The label is an attribute, so an undefined element shows nothing. Fallback:
`tanrei-tag:not(:defined)::before { content: attr(label); }` and `tanrei-tag:not(:defined) > [slot] { display: none; }`.

## `<tanrei-tag-group>`

**List items across two shadow trees (TGR-7).** The accessibility tree is built from the flat tree, where a slotted
child's parent is the slot's parent — the shadow root's `role="list"`. So the group writes `role="listitem"` on every
member that has no `role` and no meaning of its own, and removes it when the member leaves if it is still the one it
wrote. Chromium's tree, read over CDP in the tests: `list "Filters" > listitem > button "Open" (pressed)`.

**Hit areas (TGR-5).** The group hands its distances down as inherited properties — an internal contract between
Tanrei elements, not a styling API: `--tanrei-set-gap`, and `--tanrei-set-row-gap` only while wrapped (custom state
`wrapped`, from a ResizeObserver; nothing is measured at rest). A chip bounds its hit area to half of each, so two areas
meet at the middle of the gap. Not exact: on a wrapped set the bound also applies above the first line and below the
last.

**Focus after a removal (TGR-9).** The group tracks the focused member by `focusin` / `focusout` and observes its
child list; when that member is removed and focus has fallen to the body, it calls `focus()` on the members after,
then before, until one takes it. Beyond the spec: where the product wrote the whole set again, the member now at the
removed one's place is tried first (waiting for `updateComplete`). Chromium fires `focusout` while it removes the
focused element, before the observer hears of it, so the check first reads the pending records (`takeRecords()`).

**Changes of the set (TGR-10).** A moved member animates a `translate` added to its own (`composite: 'add'`). A removed
member is put back, before the member that followed it, for its fade-out — `inert`, `aria-hidden`, `data-leaving`,
absolutely placed at its drawn box (the list is its containing block only while the custom state `leaving` is set) —
then removed, its own `inert` and `aria-hidden` given back. A new element with the same tag, kind, label and text as a
removed one moves as that member. Times and curves are read from the list's computed transition.

**Before the element is defined**: `tanrei-tag-group:not(:defined) { display: flex; flex-wrap: wrap; align-items:
center; gap: var(--tanrei-comp-tag-group-row-gap-chips) var(--tanrei-comp-tag-group-gap-chips); }` (the `-tags` tokens
for tags).

## `<tanrei-keyboard-shortcut>`

**The convention (KBS-2)** is looked up across shadow roots, with one `MutationObserver` for the page on the document and
each shadow root a shortcut is in; without one, `apple` where `navigator.userAgentData.platform` or `navigator.platform`
names macOS, iOS or iPadOS (visionOS and iPadOS report a Mac). Never the design system: the keys follow the keyboard,
not the look.

**Drawing.** A border of width 0 is no border, with no least width, so the cap is its fill alone. A chord never breaks
(`white-space: nowrap`); a sequence wraps only between chords. The legends' family list ends in a generic family, so a
symbol the brand face lacks (⌘, ⎋) is drawn from a system face at the same size and baseline.

**Hosted (KBS-13).** A component that draws the shortcut in its own part (the menu item) sets the internal `hosted`
property: legends inherit the host's `font`, `letter-spacing` and `color`, nothing is exposed, and the host exposes
`aria-keyshortcuts`. When the convention changes, the shortcut tells the host with an internal, non-composed event.

**Before it is defined** (`keyboard-shortcut.css`, `@tanrei/web/keyboard-convention`): a server writes
`keyboardShortcutContent(keys, { label })` between the tags — each convention's keys as the element draws them, hidden,
and the text read in their place, from the same table (`primitives/keyboard-writing.ts`). `keyboardPlatformScript()`,
inline in `<head>`, puts the platform's convention on `<html>` by the element's own `platformConvention()`. The
stylesheet shows one convention as KBS-2 resolves it (the standard one where no script ran); its rules have no
specificity and none matches once the element is defined. Nested ancestors with different conventions are not ordered.

## `<tanrei-progress-indicator>`

**The bar's track** is two elements, both `::part(track)` — the whole track, and what is left after the gap — and the
separation shows one, so a change of separation shows the other form at once with no value motion. **The ring** is
SVG, clockwise from the top in every direction; whether the caps are round is decided in CSS alone: a round-capped copy
of the dashes is revealed through a box `min(100%, track.shape × 100000)` wide. Dashes are shortened by their caps, so
what is drawn covers exactly its arc. Off screen (an IntersectionObserver) the animation is paused.

**Show delay** is `ShowDelay` (`src/primitives/show-delay.ts`), shared with the loading indicator: it runs from
`connectedCallback`, cancelled on removal; during it the host keeps its box, draws `visibility: hidden`, runs nothing
and is `aria-hidden`. A component that draws its progress whenever it is there (the file item's bar) sets
`show-delay="0"`.

## `<tanrei-meter>`

The drawing is the progress indicator's determinate form (`src/primitives/range-track.ts`), from
`--tanrei-comp-meter-*`, which alias the progress indicator's tokens. **A change of direction is drawn at once
(MTR-13)**: the bar's ends are logical insets, and a flip moves a physical one from one value to another (`right: 0` to
its start), which the value's transition would run — so a `DirectionController` finishes the transitions the flip
started, in the ResizeObserver callback of the same frame, before paint. The native `<meter>` is not used: what of it
can be styled differs by engine (the pseudo-elements are WebKit's own).

## `<tanrei-number-ticker>`

**Drawing.** `Intl.NumberFormat(…).formatToParts()` gives the characters; the `.digits` box lays them out in the
locale's own direction (`localeDirection()`), the digits with their separators in one `.core` run that is always LTR.
Each digit is a `.place`: an in-flow sizer (the locale's zero, hidden) one digit wide and one line high, clipped above
and below (`clip-path: inset(0 -1em)`, so a blur still shows sideways), and an absolute `.column` of the locale's
digits 0…9 three times over, moved by `translateY(-p × 100 / 30 %)`. A column rests in the middle copy, so a digit going
past 9 to 0, or back, has the next copy to go to; at the end it is put back in the middle copy, which looks the same.
Keys keep a place from one value to the next: `i<n>` is the digit of 10^n, `f<n>` a fraction digit, `g<n>` the separator
before `i<n>`. A character keeps no font, size or color: the host's are inherited, in `tabular-nums`.

**A change** reads what is drawn first — each character's box and each column's position from its computed transform,
so a change in the middle of another goes on from where it is (a reading within 1/50 of a step is that step: the engine
rounds a percentage transform). Every motion is cancelled, the new characters replace the old (a place that stays is the
same element), then: the width animates with the shared `AnimatedSize`; each character that stays moves by a FLIP
`translate`, counted from where the box's start edge was and will be so it moves in a straight line with the width;
what comes fades in and what goes is made absolute where it was drawn and fades out. `flip` draws four half `.layer`s
under `perspective`. The duration, stagger, curve, blur radius and distance are read from one hidden probe whose
`transition-*`, `inline-size` and `block-size` are the tokens. `settle` waits for `Promise.allSettled` of every
animation's `finished` and is emitted only for the latest change. A change of an ancestor's `lang` is heard by one
`MutationObserver` on the document and each shadow root on the way, shared by every ticker.

**Live.** With `live="polite"` the hidden `.text` is written when a change settles, so the region says each value once
and a replaced change never reaches it. **Not continuous**: an interrupted `flip` starts the new one from the digit the
old was going to; an interrupted `blur` keeps its fading layer.

## `<tanrei-loading-indicator>`

The show delay is `ShowDelay`, from `connectedCallback` (see the progress indicator). The props are read at insertion:
a change applies from the next one. Off screen the animation is paused. It never announces itself: the product marks
the region being loaded `aria-busy`.

## Selection controls: what `<tanrei-checkbox>`, `<tanrei-radio-button>` and `<tanrei-switch>` share

Form-associated (`ElementInternals`); `form.reset()` returns to the `checked` attribute, and the property is not
reflected. Their semantics are a **native `<input>`** in the shadow root (axe cannot see `ElementInternals` roles),
named by `aria-label`; the drawn label is hidden from assistive technology so it is not read twice. Everything is
wrapped in a `<label>`, so a click on the text, the control or the target around it activates the input once — a
listener hears **one** `click`. **A capturing listener on an ancestor hears `input` twice**: the native control's own
`input` is composed and crosses the shadow root on its way down — retargeted, `isTrusted`, before the element has
taken the new value — then the element's; a bubble-phase listener hears the element's alone.

The condition drawn is read from the native input (`:checked`, `:indeterminate`), so drawing and announcing cannot
disagree. A press **outside** the round container (the label, a switch's track away from the handle) grows the ripple
from the container's center. A part changes over `motion.state-*` for a state and over `motion.selection-*` for a
condition: the element marks a condition change with `data-condition-change` on its root for two frames, since CSS
alone cannot tell the two apart. The root carries the label's text style, so `1lh` is the label's line height on the
control and centres it on the first line.

**Text size.** The specs say the control does not grow with text; on the web every size derives from `dial.size.unit`
(0.25rem), so a larger root text size scales the control with its label.

## `<tanrei-checkbox>`

**One shape (CHK-22).** The outline and the fill are two layers of the box (`::before` and `.fill`), each the whole box
with a padding of `outline.width`, cut by masks along the same edge (the content box). The fill is added to the outline
(`mix-blend-mode: plus-lighter` inside `isolation: isolate`), so on a pixel the edge crosses the two shares sum to the
whole: nothing behind shows between them at a fractional device pixel ratio, and a translucent box is nowhere darker
than its token. Both masks have two layers (the fill's second is empty): the one form all three engines cut from the
same rasterized edge — a fill clipped with `background-clip` overlaps a masked outline in Chromium, and a fill behind a
one-layer mask leaves a seam in Firefox (measured at device pixel ratios 1 to 3, `test/one-shape.ts`).

**The mark** is an icon-set glyph (`iconGlyph()`): its weight is `mark.weight`, not `sys.icon.weight` (500 against 300
in the default system, where a 20 glyph at the icons' weight is a one-pixel stroke). The checkbox draws no path of its
own; a system that wants another check chooses another icon set. Both glyphs are always laid out; the one not drawn is
transparent and scaled. The first drawing does not animate (a transition needs a previous style); a replaced transition
starts from the current value (CHK-18).

**A missing icon font (CHK-19).** Fonts are named, not bundled: until the icon font can draw the ligature the browser
would spell `check` in a fallback face. `GlyphDrawnController` (`src/primitives/glyph.ts`) counts a glyph as drawn while
its text is at most 1.5 × its glyph box (`DRAWN_WIDTH`), and a ResizeObserver on the text hears the font arrive — or a
switch to another icon set — before the frame is painted. An icon font whose ligatures are wider than 1.5 em would be
taken for a missing one.

## `<tanrei-radio-button>`

**The group** is the options with one `name` in the same form, else the same document or shadow root, as for a native
radio. The options keep the group themselves, because each native radio is alone in its shadow root. Each native radio
has a name of its own: WebKit's Tab otherwise skips from one nameless radio in a shadow root to the next.

**In error.** The native radio is never given `aria-invalid`: the radio role has no invalid state, and a group says it.

**The ring and the fill** are one shape built as the checkbox's box is, with one transitioned property, `padding`,
moving the edge they share, so they cannot drift apart mid-motion; the fill never scales from the center, and its color
fades in premultiplied, so a transparent end never shows as black.

## `<tanrei-switch>`

**One progress draws it (SWT-13, SWT-19).** `--_tanrei-switch-progress` (unregistered) is 0 off and 1 on. Both
conditions' tokens of the current state are there at once, and every part that differs is drawn at the progress by a
REAL property linear in it: the handle's `translate`; the fill, outline, handle color and container as two layers each
(`.off` at opacity 1 − progress, `.on` at progress) added with `mix-blend-mode: plus-lighter` — the sum is
`color-mix(in srgb, …)`, premultiplied, whatever the alphas; the elevations and glyphs as layers; the handle's size as
the unselected size plus a share of two rulers (`.sizer`), so nothing a transition would have to redo. A change of
`checked` changes the progress in one step and each property transitions over `motion.selection-*`; a state changes a
layer's own color over `motion.state-*`. The two motions are on different properties, so neither restarts the other: a
moment of a tap's transition is exactly what a drag held there draws. A product that styles `::part(track)` styles the
part's box: its color is its two layers'.

Why not a registered `<number>` that transitions (as it was): one registered property makes every transition on a page
cost Chromium 0.7 ms an element ("A page that changes its tokens at run time"), and a switch is on many pages.

**The drag (SWT-19…21).** Past 8 px along the track and further than across it (`SheetDrag`, with the sheets' slop and
0.5 px/ms fling), the switch captures the pointer and writes the progress in the frame of each move; `touch-action:
pan-y` leaves a vertical drag to the page. Nothing but the drawing changes until release. The `click` that follows a
taken drag is swallowed; Escape spent on the drag does not reach the page.

**Fallbacks.** Without `plus-lighter` the selected layer is drawn over the unselected one: the same at rest, a little
thinner on the way. In forced colors the system colors switch with the condition, not the progress; the handle still
travels.

## `<tanrei-card>`

The card sets no text style: text in it takes the page's (CRD-13's body style is for platforms that must style a bare
string; the baselines stage text in `.tanrei-text-body`). **The outline is a pseudo-element above the content**: the
`outline` part holds the edge's values and runs its transition but is `visibility: hidden`, and its `::before` draws
the edge. Media that bleeds to the edges, even with `z-index`, never covers it; and an element painted over the content
is, to axe's `color-contrast`, an element covering the text — it left every text in a card "incomplete" instead of
checked. A pseudo-element is not seen as one.

Interactive, the card is a shadow `<div role="button" tabindex="0">` around the slot (a `<button>` cannot hold block
content); the host delegates focus to it, so `focus()` does nothing on a plain card (the delegate is searched only in
the shadow tree). The nested-interactive check (CRD-15) runs on `slotchange` in debug builds; content added deeper than
the slot's own children afterwards is not seen. The ring is never clipped: the clip is a box inside the container.

## `<tanrei-scroll-area>`

**Size.** The host is a flex column with `overflow: hidden`, so its least size in a track is 0, as a native scroll
box's: it shrinks and scrolls rather than growing with its content.

**Whether content lies beyond an edge** is told by one `IntersectionObserver` rooted at the scroll box, on four 1-pixel
sentinels at the content's ends; no `scroll` listener, nothing measured while scrolling, state written as
`data-top|bottom|start|end` only when it changes. On a size change (a ResizeObserver, never in a scroll frame) the state
is read from the scroll's extents, so the first frame and a frame after content was added draw their edges at once; the
scroll bars' sizes are read there too, and the marks stay inside them. Not CSS scroll-driven animations: missing in
Firefox, they tie a mark to the distance scrolled rather than fading it, and one fade mask over two edges cannot follow
two timelines.

**The forms.** `shadow`'s color is the surface the area stands on: **on another surface, set
`--tanrei-comp-scroll-area-shadow-color` to that surface's color**. `fade` is one gradient per edge laid outside the box
and moved in by `mask-position`, the four intersected (`mask-composite`); the browser's scroll bar fades with the
content. `blur` is `blur.layers` layers (read at render, at most 16), layer *i* of *n* blurred by `radius × i / n` under a
gradient mask; each layer fades by its own opacity, because an opacity on a box around them would make that box their
backdrop root and they would blur nothing while it fades. The edge state is unregistered 0/1 properties consumed in
`calc()`.

**Fallbacks.** `@supports not (backdrop-filter: blur(1px))` draws the shadow instead of a blur. Without style container
queries the form is written as `data-scroll-edge` at render, as Separation does. Playwright's WebKit and Firefox
screenshots do not draw `backdrop-filter`; both browsers themselves do.

**Focus.** The indicator is drawn on a box over the scroll box and every mark (`focusRingBox()`, no element), never
masked by the fade, so it covers no text for a contrast check. What is inside is read when the fit, the slotted content
or focus changes — a focusable element added deep without any of these is seen at the next. WebKit gives the arrow keys
to the page, not to a focused box.

**Direction.** Every browser puts a scroll box back at its start when the direction flips, so the distance from the
start edge — kept from the offset at `scrollend`, never in a scroll frame — is given back by a `DirectionController`,
which also finishes the transitions the flip started (the fade's mask is placed by physical sides), before paint.

## `<tanrei-marquee-text>`

**WCAG 2.2.2.** The defaults can conflict with Pause, Stop, Hide: `always` draws no playback control, and a hover or
focus plays passes until it ends. With `always`, set `playback-control` or bind the page's own pause control to `paused`;
with a hover or focus, set `iterations` so the motion ends within five seconds.

**Fit.** Read from the slotted text's inline box against the viewport when the viewport resizes (which also sees a text
size change), when the text changes (a `MutationObserver`) and when fonts finish loading (`FacesWatch`: `loadingdone`,
and `document.fonts.ready` after a read taken while a face was loading — WebKit on Linux does not always fire
`loadingdone` for a face already loading); never while the text moves.

**Motion.** A run of passes is one Web Animations API animation of the track's `translate` and one of the viewport's
mask, same timing; the keyframes hold the pauses. A hover or focus waits the start delay on a timer, so a pointer passing
over sets nothing moving. A change of speed, pause, loop or iterations cuts the run after the pass in play
(`updateTiming`). The copy is a clone of the host's children in the shadow root (`aria-hidden`, `inert`): a product's
styles for its own inline content do not reach it.

**The fade.** Without the keyframes (before the animation exists, or in a screenshot, which cancels an endless
animation) the stylesheet draws the look at rest: only the end edge fades. In forced colors there is no mask
(`!important`, over the keyframes).

**Trigger.** The area is the nearest ancestor, across shadow roots and slots, that takes presses or focus, else the
host. Hover ends on `pointerleave` or `mouseleave` (Chromium does not always send `pointerleave` when a mouse leaves).

**Text size.** The speed is multiplied by the browser's default text size (a probe at `font-size: medium`) over 16 px;
page zoom already scales CSS pixels.

## `<tanrei-carousel>` and `<tanrei-carousel-item>`

In a parent as wide as its content (a table cell, an inline block, an unstretched flex item) the carousel has a width of
its own — one hero and the padding — which is also its least width as a flex or grid item: give it `min-width: 0` where
the row may be narrower. `fluidWidth`, `snap` and `playbackControl` default to true, which an HTML boolean attribute
cannot, so their attributes are the inverses.

**Geometry.** Each item's content is laid out at the hero's width and the item's height, clipped, so a narrow item shows
part of it and the content glides as the item grows: give an image `inline-size: 100%; block-size: 100%; object-fit:
cover`. The content's box is placed physically, so RTL never flips it.

**One gap at every scroll position.** An item's start and width are interpolated between the two slots around its
position. Beyond the last slot on each side of a fluid row lies an edge slot of **no width**, one gap further, so an
item grows from nothing as it comes in (it stays in the list for assistive technology). With `scale-others` and fixed
widths the item's box **is** the drawn container. Every item is placed in one pass from one scroll position. Nothing is
rounded before placing; then each start is rounded to a device pixel and each end is the next start less the gap as
that ratio rounds it, so the rounding falls on a width, never a gap (8 CSS px is 9 device pixels in every gap at 1.1).
`zoom` set in CSS on an ancestor is not part of that ratio.

**Scrolling.** A native horizontal scroller whose track is as long as the scroll range, every item placed from the
offset on a stage that stays in view. A touch released faster than 0.5 px/ms (over its last 80 ms of offsets) is a
fling. The end of a scroll is `scrollend`, or 100 ms without a scroll event where an engine sends none (Firefox after a
wheel). With `loop` the track is several turns long and moved back by whole turns at rest. `DirectionController`
(`src/primitives/direction.ts`: a hidden probe whose width depends on `:dir()`, watched by a ResizeObserver) tells the
script what CSS follows by itself; the slider uses it too.

**Keyboard.** The row is `tabindex="-1"` (Firefox makes a scroller a Tab stop). Focus shown as keyboard focus brings the
item to the hero's slot; a pointer's focus scrolls nothing.

**Autoplay progress** is one animation of the interval's length on the dot's fill, run by the browser; the carousel puts
it at its clock's time when the clock starts or stops and writes nothing while it fills. A screenshot that finishes
animations shows the dot full.

**States.** An item's content usually covers it, so hover, focus and press are a **state layer over the content**; the
ripple grows over the content and the ring is drawn **inside the item** (the row would clip one outside). The content
takes no pointer events, so a press anywhere is the item's.

## `<tanrei-text-input>`

The bare input draws no label row, requirement tag, help, error or count: those are the `<tanrei-field>`'s, and
`<tanrei-text-field>` is the two as one element. What it says to its Field and takes from it goes through the Field's
connection (see "How a control gets its name, description and states"): `drawsLabel` while its variant floats a label,
`inset` as lengths of its own size tokens (`INSET()` in its styles, the same sums the box is laid out by), and `refusal`
for a date's or time's entry error. In a box that scrolls, its parts — the live region too — are laid out against
`.field` (`position: relative`), so the box cuts them and the page does not scroll sideways to reach them.

**`value` is the person's at every moment.** The browser's own `input` is composed and reaches a capturing listener on
an ancestor before the element's listener has run, so `value` reads what the person has just done to the native
element — cut to `maxlength` as the element is about to cut it — until the element has taken it.

**The native element.** An `<input>` (a `<textarea>` while `multiline`) edits the text, so input methods, autofill,
selection, spelling and the clipboard are the browser's. `number` is `type=text inputmode=decimal` (nothing parsed);
`email` and `url` are `type=text` with `inputmode`, no autocapitalization, autocorrection or spelling — the native types
would trim and validate the value, and validation is the product's. `date`, `time` and `date-time` never use the native
inputs, which draw the browser's own picker and format, but a row of segments. The browser's search-cancel and
password-reveal buttons are hidden. In RTL, `email`, `url`, `tel`, `number` and `password` values are laid out LTR at
the start (right) edge; other text takes `dir=auto`.

**Input methods (TXI-4).** While a composition is in progress the field writes, cuts and commits nothing: a value the
product sets meanwhile (a controlled field echoing `value` on every `input`) is applied when it ends; `maxLength` applies
to the committed text; a commit always produces an `input` that is not composing (Chromium sends its last one before
`compositionend`, so the field sends one more). A composition that ends as it began (Escape, or nothing committed)
produces no `input`: the field sends none and stops Firefox's own after `compositionend`.

**Resize.** The `<textarea>` keeps `resize: none` and shows `--_rows` lines, which the element writes. **Auto** is
measured from the textarea's `scrollHeight` after every edit and product value (animated, marked `data-resizing` for
that change) and when its width or line height changes (a ResizeObserver, at once). What moves is the room, never the
text: the textarea's box is the new number of lines at once — a box as tall as its text has nothing to scroll, so the
browser cannot scroll the first line away to show the caret — and `--_lag` goes to 0 as a bottom margin and a
`clip-path` that uncovers a new line from its top. **Manual** places a `<tanrei-handle size="small">` whose events stay in
the shadow root; with `resize-axis="both"` a drag sets the **host's inline size**, and the host gets `max-inline-size:
100%` while it has none of its own. The size given lasts until `resize`, `resizeAxis`, `minRows` or `maxRows` changes
(the host's own inline styles are then put back).

**Dates and times: the row of segments.** A `role="group"` named by the label, `dir="ltr"` in every direction, one
`role="spinbutton"` per unit in the locale's order (`formatToParts`). Each segment is `contenteditable` with
`inputmode="numeric"` so a touch keyboard opens, but its text is the field's alone: every `beforeinput` is cancelled
and read (several characters at once are a whole text — dictation, autofill), and a composition, which cannot be
cancelled, is read when it commits and painted over. Names are `Intl.DisplayNames(locale, { type: 'dateTimeField' })`
plus the label. An empty segment whose placeholder is wider than its digits ("mm") is as wide as the placeholder, so the
row shifts when it takes its first digit; an hour is as wide as the locale writes it. A half-filled row is `badInput`.

**Dates and times: text** (`src/primitives/locale-date.ts`). The narrow no-break space recent CLDR puts before a day
period is written as a plain space, because the person edits the text. While the person types the text is never
rewritten; each `input` carries the value the text reads as, so a product that echoes it back keeps the typing. On
commit an unreadable text stays as typed and is an **entry error** until the next edit or a product `value`. A value the
product sets is never checked against `min` and `max`.

**States.** Focus is the field's own edge, never a ring, by pointer as by keyboard (a field shows where typing goes).
A press anywhere outside a slotted control and the picker button focuses the input; nothing is drawn for it. A stacked
input's focus line is the border of an absolutely placed box — the `::before` of the hidden `outline` part, following
the corners (`corner-shape: inherit`) — so nothing inside moves as it appears.

**Code (`type="code"`).** The prefix, native element and suffix stand in a `dir="ltr"` row, and the native element has
`dir="ltr"` with `text-align: left`, so value, caret and placeholder begin at the left whatever the first strong
character, also when `type` changes on a live element. The face is the code typescale at the input's own `font-size` and
`line-height`, so no height moves. `autocorrect` and `autocapitalize` are read by touch keyboards only and cannot be
observed on a desktop; nothing turns off a device's text replacements or curved quotes apart from `autocorrect`. With
`no-wrap` the textarea scrolls inside the container, and an auto-resized field is `--_bar` taller — the room a sideways
scrollbar takes where the browser draws one in the layout. A headless browser draws none, so that room is tested with a
stand-in. Resized by hand in RTL, the textarea gets `padding-block-end` of the small Handle's box: room after the last
line in the corner where a line of code begins. **What the browsers differ in**: a read-only field that does not wrap is
scrolled from the keyboard as each browser scrolls text it does not edit (with the caret in Firefox, the arrow keys in
Chromium, Option and the arrow keys in WebKit); Firefox lays a textarea out anew when the direction above it changes
and returns it to its left edge.

**Multi-line: set from the top.** The first line stands where a single-line field of the same variant, size, label and
text size draws its line (`--_first`), and the icons, affixes and resting label are centred on it; nothing above moves
when the height changes.

**The floating label** floats while focused, not empty, or `:autofill` — before script sees an autofilled value. The
outlined notch's width is a hidden copy of the label in the floated style, so it follows the label's width. A label that
does not fit wraps and is never cut: two hidden copies, laid out resting and floated, give its line counts and widest
floated line (`data-label-wraps`); the room for the floated lines is kept while the label rests, so no field changes
height when it floats. The geometry is chosen by name (`data-layout`): `filled`, `outlined`, and `stacked` for every
other value.

**The picker button** is a `<tanrei-button variant="text">` at the Button size with the field's size name (`medium`
where Button lacks it); its glyph overflows an icon-sized box evenly so it is centred where a trailing icon's would be.

**Entries (TXI-64…66).** The `entries` slot is `display: contents` in the input's row; while it holds content
(`data-entries`) the row wraps and its block padding is `--_first`, so one line of items is exactly the size's height.
The distances reach the items as a set's do (`--tanrei-set-gap`, `--tanrei-set-row-gap`). A prefix or suffix beside
entries, entries in a multi-line input and in a row of segments are not specified.

## `<tanrei-text-field>`

A composed element ("Composed elements"). `label` and `requirement-label` are parts of both members, exported as
`field-label`, `text-input-label`, … **and under the bare name from both** — the two are never drawn at once (the Field
draws no label row while its control floats the label; a stacked input draws neither), so `::part(label)` is the drawn
label. Its one `fills` is the count: `memberUpdated()` gives the Field the input's `countText`.

## `<tanrei-field>` and `<tanrei-field-group>`

**The supporting row.** The error text's place is the system's choice, `--tanrei-comp-field-error-text-placement`, read
by name from the cascade at each render and on a system switch: a product that sets the token on an element after the
fields have drawn calls `requestUpdate()` on them. The row stands in an always-rendered `.supporting-box` (`display:
flow-root`, so the row's gap is inside it); where the error text comes, goes or changes, `AnimatedSize`
(`src/primitives/motion.ts`) moves that box's height from the last drawn one, in the layout, so what stands below
follows every frame. An arriving error text is drawn at opacity 0 for one style pass (`data-arriving`).
`::part(supporting-text)` does not reach the error text: use `::part(error-text)`.

**The requirement tag** is a `<tanrei-tag size="small">` with nothing of the frame's set on it, so whatever restyles
small tags restyles it; disabled, it uses the Tag's disabled tokens and fades with the label. It is centred in a box one
label line high (`.requirement-box`): its height is never read. Under `required-mark="auto"` both the tag and the
asterisk are in the row and a style query draws one; without style queries the element writes `data-required-mark`.

### How a control gets its name, description and states (`src/primitives/field.ts`)

An id cannot be referenced across a shadow root and three trees are involved (the field's shadow root, the product's
light DOM, the control's shadow root), so nothing is tied with `aria-labelledby` or `aria-describedby`. The frame gives
values:

1. **A control asks**: on connect it dispatches `tanrei-field-connect`, composed and bubbling, with
   `{ control, takes, errorCondition, framed, named(), update(state) }`.
2. **The nearest frame answers**: it stops the event, keeps the connection and calls `update()` at once, after every
   change of its own, and with `null` when the control leaves. `state` is `{ label, description, invalid, required,
   requiredText, disabled }`, plus `labelHidden` and `requiredMark` for a control that draws the label.
3. **The control writes** them on the element that carries its semantics, its own `label` winning.

Back up: `detail.says()` returns `{ drawsLabel, inset: { start, end }, refusal: { text }, drawnFocused }`, read whenever
the frame draws; the control calls `detail.said()` when it changed (`FieldControlOptions.says`, compared after each of
its host's updates). Every member is optional both ways. The count is **not** in the exchange: `count-text` is the
field's own attribute. A frame defined after its controls has them ask again (`index.ts` defines the frames first).
`FieldControlController` is the control's side; `takes: 'all'` (slider, switch, checkbox, radio button), `takes:
'disabled', framed: true` (a field or group itself), `errorCondition: true` (draws an error form; a group marks only
these invalid), `requiredState: false` (no required state in its role: the required text joins the description).

**An element that does not ask** (a native `<input>`, a product's control) gets attributes from `giveAttributes()`:
`aria-label` only where it has none, `aria-labelledby` or a page `<label>`; `aria-description` after its own;
`aria-invalid`; `aria-required` where its role has it; `disabled` where it has the property. `takeBack()` restores
exactly what was there, only while the value is still the frame's. An undefined element is given nothing until it is.
A product's custom element may speak the protocol instead. Limits: the description is `aria-description`, a string; an
element with its own `aria-describedby` is not given the field's text, since browsers prefer the reference.

### A component that is a field itself (`src/primitives/field-frame.ts`)

A product's component that must draw the frame from its own tokens of the frame's names composes this module, imported
by path (not through `primitives/index.ts`, because it draws the requirement tag with `<tanrei-tag>`): `frameColors()`
writes each part's color as `--_frame-<part>` from `<prefix>-<variant>-[focused-|disabled-][error-]<part>-color` (its
`fallback` names the variant read where the system lacks one), `frameStyles()` reads every length and text style by the
frame's names, `frameLabelRow()`, `frameText()`, `frameAnnouncer()`. Its control is in its own shadow root, so it names
and describes it with ids and needs a `FieldControlController` only for a group's `disabled`. Validity is its own: the
frame never validates. `src/primitives/field-group-frame.ts` is the same for a set; `<tanrei-field-group>` is its only
caller.

### The field group as a radio group: `kind="radio-group"` (FGR-25)

The fieldset carries `role="radiogroup"`, `aria-labelledby` its `<legend>`, `aria-required`, `aria-invalid`,
`aria-orientation` and `aria-disabled` as attributes — not `ElementInternals` states, which axe cannot see. Nothing else
differs, so the two kinds are the same pixels (a test compares each `radio-buttons-*` fixture in both). **Why a
`fieldset`, not a `div`**: the role is one a fieldset may take, Chromium's tree has one `radiogroup` node and no `group`,
and the legend keeps laying out the label row, which a `div` would not without a second set of rules. Firefox and WebKit
give a test no accessibility tree: there the DOM and Playwright's computed tree are held; what a screen reader says in
them is not verified. `aria-orientation` passes `aria-allowed-attr` on a radio group.

## `<tanrei-radio-group>`

A composed element whose members are the product's children, around `<tanrei-field-group kind="radio-group">` (the
element with the role, two shadow roots down — a selector for `[role="radiogroup"]` in the radio group's own shadow
root finds nothing). No tokens or stylesheet of its own: restyling the field group restyles every radio group. The
legend's box is as wide as the label, not the group.

- `disabled` reaches each radio button through `tanrei-field-connect`, which passes the field group on the composed path
  before the host; a radio button's own `disabled` attribute is never written, so an enabled group cannot enable what
  the product disabled.
- A radio button whose nearest radio group is not defined yet does not ask (`FieldControlOptions.waits`); the host stops
  an unanswered question from its children and has them ask again after each render.
- **The inner field group's own question to a group around it is stopped at the host**, so an outer field group counts
  one member: the one departure from every other composed element.
- Inside a group a radio button fires no `input` or `change`: it calls `optionSelected()` and the group fires its own,
  so no listener hears a `change` twice.
- The radio button finds its group by `closest('tanrei-radio-group')` and tells it of changes through
  `TanreiRadioButtonOwner` (`optionSelected()`, `optionChanged()`); it sets its group's stop again whenever it is
  disabled or enabled by any way. `valueMissing` is anchored on the native radio of the stop (`validationAnchor`), so
  `reportValidity()` focuses it — anchored on the radio button's own element, which takes no focus, nothing was focused.
- Chromium gives the host a `generic` node of its own, marked invalid while validation refuses it, because it is a
  validated form-associated element.

Limits: `aria-*` on the host does not reach the element with the role; a radio button inside a shadow root of the
product's own inside the group is not found (`closest()` and `querySelectorAll()` stop at the root).

## `<tanrei-rating>`

The radio form uses `role="radio"` spans with a roving `tabindex`, not `<input type="radio">`, whose name group cannot
reach across shadow roots. A half mark clips each of two stacked layers with `clip-path: inset()`, swapped under
`:dir(rtl)`; the clip is on the layer and the mirroring (`GlyphMirrorController`) on the glyph inside, so a mirrored
glyph keeps its halves where the direction puts them. The fade between layers stays under reduced motion (a fade).
**Hit area**: the row's `::before` reaches the minimum target; a point is read against the row (`scoreAt()`), and hover
is `data-hovered`, written by the element — `:hover` on a container would miss the band above and below. Each mark has
its own `PressController`, so a press-hold on one is not cut short by a press on the next. Limits: the web cannot tell
a glyph name the icon set lacks from a font still loading, so an unknown `icon` draws its name and is not reported.

## `<tanrei-size-transition>`

**It is the public form of `AnimatedSize`** (`src/primitives/motion.ts`). A change of the product's markup (a
`MutationObserver` of child lists and text) moves the box in the task that made it, so `startFromNextFrame()` holds the
motion for the next frame drawn. Any other change (a component inside, an image or a face that loads, a style) is seen
by a ResizeObserver of `.content` after layout and before paint; the box is set back to the size the last frame drew —
the content's previous report, given to `fit()`, because engines do not agree on which of two resize observers reports
first — and moves from there.

**The anchor is layout, not a translation.** `.box` is a flex container whose `justify-content` (and `align-items`) is
the anchor's edge, so `.content` is laid out at its own size and overflows the moving edge; `AnimatedSize` gets `anchor:
'start'` and moves nothing itself. `.content` keeps its width while the box moves inline (`flex-shrink: 0` under
`[data-resizing]`), so its lines are laid out once. The duration is read from a `display: none` `.timing` span whose
computed transition durations and inline size are the tokens (`durationFor()`).

Limits: a size transition inside another component's shadow root inside this one is not followed; a change of the room
the layout gives an inline box other than the window's (a pane that narrows) is moved, not taken at once.

## `<tanrei-select>`, `<tanrei-option>` and `<tanrei-option-group>`

**Width.** Bare, the select is as wide as its widest option, read from one hidden text with a line per label, so
choosing never changes its width. A field's select fills the field: it sets the custom state `framed` the moment a
field answers it (`:host(:state(framed))`).

**The option elements** are data: neither draws or takes focus. `<tanrei-option-group>` takes `label`, not `title`, which
would also draw the browser's tooltip. The select observes its children (added, removed, moved, the five attributes,
`lang`, `dir`, a text label) and renders the rows itself, in its own shadow root, so that the combobox, its
`aria-controls` list box and its `aria-activedescendant` option are in one tree.

**Options through a slot** (`readOptions()`, `OptionsController`, `src/primitives/option-list.ts`, shared with the
combobox). A `<slot>` child with no `slot` attribute stands for its assigned elements, flattened, to any depth (with its
fallback where nothing is assigned): that is how a select field's options, the product's children of the field, reach
the select inside. An assigned element is not a descendant, so the controller also hears `slotchange` and observes each
assigned element, a set it makes again at each reading; one list of cases runs both ways (`select-field.test.ts`). A
`<slot>` with a `slot` attribute, or inside a group, is not followed.

**An option in another language.** The option is never drawn, so nothing would inherit its `lang`: the row
(`role="option"`), the value a closed select shows and a combobox's input while it shows that label carry the option's
`lang` (or its group's) — what a screen reader picks its voice by and a browser its face. A `dir` on the option makes
its words a run of that direction inside the text's box (`<span class="said" dir>`); the row itself is never turned, and
its check stays at the layout's end. The lookup stops at the option's groups. An option is a value, never a destination:
no `href`.

**The trigger** is a `<div role="combobox" tabindex="0">` whose `aria-label` is a value (an id cannot be referenced across
the roots) and whose `aria-describedby` points at a hidden element of its own shadow root holding what its field gives.

**The list** (`src/primitives/option-list.ts`) is the anchored surface (`src/primitives/anchored.ts`), a manual popover
in the top layer. It is `inline-size: max-content`, between the container's width (or `list.min-width`) and
`list.max-width`, so a long label reads in fewer lines without the container changing width. Its rows are the menu's
(`itemRowStyles()`; a token test holds every value equal). **A `pointermove` where the same pointer last was is no move**
(`src/primitives/pointer-moved.ts`): WebKit sends one to whatever a scroll carries under a resting mouse, which would
otherwise take the active option from the key that scrolled.

**The rows are drawn while the list is shown, and at no other time.** A closed field holds the placed box, the sheet and
an empty list box and no row, so its shadow root does not grow with its options; what a closed field says of its options
is read from the data. **A list of more than a hundred options** (`OPTION_WINDOW_FROM`) draws only the rows near the
scroll box and the active option with a page on each side; the rest is room of the measured rows' heights (`.skipped`,
hidden), so every option is reached by scrolling, keys and typing, every drawn option says `aria-posinset` /
`aria-setsize`, and a group that draws any option draws its title. A long list takes its width from the rows drawn as it
opens and holds it (`--_list-content`). Do not look for an option's row in a closed field's shadow root: read the
`<tanrei-option>` children.

What the web does in its own way:

- **A press outside also reaches the element under it**: the list is not modal and draws no scrim.
- **The divider between two groups is `aria-hidden`**: a list box holds options and groups only.
- **A read-only select reports no missing value**, as a native read-only control is barred from validation.
- **Before the element is defined** its options are running text: hide `tanrei-select:not(:defined) > *` and reserve the
  block size.

## `<tanrei-select-field>`

A composed element ("Composed elements"). `value` and `open` are read through by accessors (what was last set until the
select has taken it, then the select's), so both are new in every `change` and `toggle` listener and when the select
takes `open` back with no event. `toggle` is composed and does not bubble. The `inline` attribute is for tests and
fixtures: no property, watched and passed to the select. A select field with no width is as wide as its column, where
a labelled select before the split was as wide as its widest option.

### Building a field that opens a list of options (the combobox)

`src/primitives/option-list.ts` is everything about the options and their list that does not depend on the field:

```ts
import { OptionsController, OptionListController, anchoredOptionList, optionListStyles, optionVariantRules,
         filterOptions, optionId, OPTION_GLYPHS, OPTION_MIRRORED } from '../../primitives/option-list.js';
import '../option/option.js'; // defines tanrei-option and tanrei-option-group, once

static styles = css`… ${optionListStyles({ prefix: '--tanrei-comp-combobox', variants: ['stacked', 'filled', 'outlined'] })}`;

private readonly options$ = new OptionsController(this);                       // .model: entries, options, hasIcons, nested
private readonly list = new OptionListController(this, {
  model: () => filterOptions(this.options$.model, (option) => matches(option)),  // what is drawn now
  chosen: () => this.chosen,                                                     // drawn with the fill and the check
  choose: (option, event) => this.choose(option, event),                         // a press, Enter or Space; never a disabled option
});
private readonly anchored = anchoredOptionList(this, { anchor: () => this.container, inline: () => this.inline, gone: () => this.close('anchor-hidden') });

// render(): this.list.render({ labelledBy: 'name', inline: this.inline, text: (option) => html`…<mark>…</mark>…` })
// on the field's element: aria-controls="list" aria-activedescendant=${this.list.activeId ?? nothing}
// opening: this.list.start(byKeyboard) → this.anchored.show() → this.list.reveal();  closing: this.anchored.hide(), this.list.stop()
// keys:    this.list.key(event.key) (arrows, Home, End, the page keys, typing), this.list.activate(event) (Enter)
```

- The component's prefix supplies every value by the names both fields have; `minWidth` only where the list has a least
  width. Name the glyph boxes to `GlyphDrawnController` (`OPTION_GLYPHS`) and `GlyphMirrorController`
  (`OPTION_MIRRORED`).
- What differs is the field's own: whether an option may have the empty value, what typing does (a combobox does not
  call `key()` for printable characters), what is drawn while nothing matches. A combobox adds `replacement`,
  `setActive(option | null, keyboard)`, `started`, `start(keyboard, active)`, and `after` / `tail` (the status row, in
  the sheet outside the list box) and `busy` in `render()`.
- The box is `src/primitives/field-trigger.ts`, which owns the `--tanrei-comp-input-box-*` prefix (`INPUT_BOX`); the
  component's own prefix is for what it alone draws. `triggerTokens(parts, …, sizeMembers)` — its third argument lists
  the size members the field has (a number field has no `icon.size`) — `floatingLabelStyles()`,
  `FloatingLabelController`, `triggerEdgeStyles()`, `triggerEdges()`.

### The input box: one set of tokens for five controls

The text input, select, combobox, number input and color input draw their box from `--tanrei-comp-input-box-*` and have
no custom property of their own for it; custom properties inherit, so
`tanrei-combobox { --tanrei-comp-input-box-container-shape: … }` reaches a combobox inside a combobox field too. A
design system sets the box once and cannot give one kind of control a different default box. `size` and `variant` are
the box's (`TanreiInputBoxSizeRegistry`, `TanreiInputBoxVariantRegistry` in `@tanrei/web/registry`): a layer that adds
one adds it to all five.

**The edges draw as no element.** A stacked box's inner line and an outlined box's outline (its three pieces) stand over
the box's text in the paint order. To axe's `color-contrast` — which builds its own paint order of every visible element
with a size and ignores `pointer-events` — an element there covers the text: every input box's text was left
"incomplete", and faint text in a field was never reported. So the edge parts are `visibility: hidden` and each
`::before` draws the line and runs its transition at the same place. Read an edge's color or width from its `::before`;
WebKit reports a pseudo-element's `transition-duration` from before a change of reduced motion, though the transition it
runs has the new one, so a test reads the running transition. In Chromium an outlined box whose input has focus draws a
few corner pixels with different antialiasing (a channel off by 1, up to 49 at a corner): the outline that drew itself
was composited as its own layer over the focused input. A select's placeholder under its resting label is hidden as well
as transparent, so no text in no color is left for a checker to find. `triggerEdgeStyles()`; the text input has its own;
`src/primitives/input-box-contrast.test.ts` checks every control of the box.

## `<tanrei-combobox>`

**Typing.** A native `<input type="text" role="combobox">` with `autocomplete="off"`, `autocapitalize="none"`,
`autocorrect="off"`, `spellcheck="false"` (`NativeTextController`). `filter="contains"` compares in compatibility form,
without marks, in lower case (`ｔｏ` finds `to`, `bogota` finds `Bogotá`). **The kana sound marks are kept by a check of
the web's own**: the collator takes them for marks on a letter, which its base strength ignores, so `か` would find `が`.
Nothing finds a Hangul syllable by its first consonant or kanji by reading: a collator compares letters. The combobox
never fetches, waits, debounces, sorts or ranks.

**An input method.** While one composes (`isComposing`, key code 229) the combobox prevents and acts on no key — the
Enter that confirms a conversion chooses, commits and submits nothing — and writes nothing into the element.

**`inputValue` is an accessor**: a capturing listener on an ancestor hears the native composed `input` before the
combobox has taken the text, so what was just typed is read from the native element until then.

What the web does in its own way:

- The input's description is a hidden text of its own shadow root it points at (`aria-describedby`), where the spec's
  web note says `aria-description`.
- **An `open` the product sets over nothing to show stays `true`** and shows no list; it is taken back only for a list
  that was shown and has nothing left (reason `empty`).
- **The status row does not scroll with the options**: it stands under the box that scrolls, so the list box holds
  options and groups only and a count or a failure stays in view.
- **Focus that leaves the window resolves nothing**; the text is resolved when focus goes elsewhere in the page.
- **A placeholder's own direction** is drawn where the engine styles a placeholder's bidi (Chromium, WebKit); Firefox
  applies no `unicode-bidi` to it.
- **The keyboard's top edge** is the visual viewport's lower edge where a browser reports one (`visibleViewport()`).
- **The active option is `aria-activedescendant`**, with no announcement of its own (the spec's fallback is for platforms
  that cannot follow it). One that typing made active is named 500 ms later, from a timer each change restarts
  (`primitives/paused-announcement.ts`); one an arrow, page key or pointer made active is named at once.
- **Before the element is defined**: hide `tanrei-combobox:not(:defined) > *`.

## `<tanrei-combobox-field>`

A composed element. `value`, `inputValue` and `open` are the combobox's at every moment (`memberValue()` / accessors), so
a text given up on leaving is written back with no event and the element's `inputValue` follows. `open` is reflected on
the host after each of the combobox's updates (`memberUpdated()`). The default slot to the combobox is always rendered:
the options stay the element's own children. `inline` (the test attribute) is kept out of the manifest, so a page that
lists fixtures draws an open combobox field closed, while the Field's twin, which holds the combobox itself, is drawn
open. Before it is defined, hide `tanrei-combobox-field:not(:defined) > *`.

## `<tanrei-number-input>`

**With its Field.** `inset` is `INSET(size)` in its styles — its inline padding at both ends, the same with and without
steppers, so a line of help aligns with the text, not a button. The asterisk after a floating label is drawn exactly
while the Field says `asterisk`: no control reads the system's required mark. `resetTo(value)` is internal, for the
composed number field's reset.

**The number as text** is `number-text.ts`, beside the element, with no page in it: a decimal held exactly as a `BigInt`
and a scale (`decimalOf(0.1)` is one tenth — the digits of the number's shortest text, not its binary fraction),
`stepped()`, `clamp()`, `round()` (half away from zero), `format()`, `read()`, and `numberForm(locale)` — the locale's
digits, separators and minus sign, asked of `Intl.NumberFormat` once. `Intl` formats nothing else: the field writes the
digits itself, so a number is rounded as its decimal digits say and never written with an exponent.

- **Reading.** Digits are ASCII, the locale's, full-width, and the decimal digits of the scripts a keyboard gives
  (Arabic-Indic and its eastern form, the Indic scripts, Thai, Lao, Tibetan, Myanmar, Khmer, Mongolian) in every locale;
  an ASCII or full-width period is a decimal separator wherever the locale does not group with a period. In German
  `1.500` is 1500 and `1.5` is 15; in French and Egyptian Arabic `1.5` is 1.5.
- **Writing.** The minus sign is the locale's without the direction mark some locales put before it (Arabic, Hebrew,
  Persian): the input lays its text out LTR in every direction, and with the mark the sign would be drawn after the
  digits.
- **A hold** reads its three waiting times from the `transition-delay` of the steppers' box (a duration token is an
  expression) when the press begins. A press steps on `pointerdown`; the container's `mousedown` is cancelled, so no
  press on a stepper moves focus.
- **Width.** `min-inline-size: min-content` on the host and `min-inline-size: 3ch` on the input: a text input given a
  percentage width counts as nothing in its container's least width, so the least width is the paddings, affixes, three
  digits and steppers.
- **The run.** `.body` has the run's direction as its own `dir` — `runDirection()` (`src/styles/product-text.ts`): the
  first strong character of `prefixText`, then `suffixText` (a letter, or U+200E, U+200F, U+061C), else LTR. So `.body`
  places nothing by a logical side: the paddings are the container's, the gap before the steppers is their margin. The
  native input is `direction: ltr` and aligned physically (`data-run`). The text input does the same for one line of
  email, url, tel, number or password.
- **The steppers** are Buttons with `.outsideFocusOrder=${true}` (`src/primitives/focus-order.ts`: `tabindex="-1"` on
  the native button) and `KeptLengths` + `keptLength()`; the pair's length is written as `--_steppers`, for a floating
  label to end before.
- **A press that reaches the limit** does not disable its stepper before that press's `mousedown` has been heard — at
  once for a mouse, at release for a touch: the step is taken at `pointerdown`, the field keeps focus from the
  container's `mousedown`, and a stepper disabled between the two left focus on the page
  (`src/components/button/disabled-while-focused.test.ts`).

What a browser does differently:

- **Chromium's accessibility tree takes a text input's value text from its text** and passes over `aria-valuetext` on a
  spin button input: the number is read, the unit and `valueText` are not (the attributes are set as the spec says,
  with a test that fails the run when the browser honors them).
- Firefox applies no `unicode-bidi` to a placeholder.
- Home and End move the caret where the platform gives them that (not Firefox or Safari on macOS); the field takes
  neither.
- `inputmode` is `decimal` (`numeric` with no fraction digits), and `text` on iOS and iPadOS while a negative number may
  be typed: their decimal keypad has no minus sign.
- A change of an ancestor's `lang` is not observed: the new form is written at the next commit, step or set value.

## `<tanrei-number-field>`

A composed element. A reset calls the input's `resetTo()`, so the same value is still a new one. Each of its fixtures is
the same picture as its twin, the Field's `number-<id>`, in three engines and under each preset.

## `<tanrei-color-input>`

**The notation** is `color-text.ts` (`components/color-input/`), with no page in it. Only six hexadecimal digits, with or
without `#`: there is no alpha and no wide gamut, so no checkered ground under the swatch either — both come with a
picker surface that can edit them. The value has one form, so two values are the same color exactly when they are the
same string. Typing is free and rewritten only at a commit; an unchanged text commits nothing, so Enter then leaving
raises one `entryerror`.

**The swatch** fills through a custom property the element writes (`--_value`); disabled, its fill is `color-mix()`ed
with transparent so the edge keeps its strength. In forced colors `forced-color-adjust: none` is on the swatch and
nothing else — its fill is the content.

**The picker.** A hidden `<input type="color" tabindex="-1" aria-hidden="true">` (`visibility: hidden`) under the picker
button anchors the browser's picker. Activation fires `pickerrequest`, then sets its value (black while empty) and calls
`showPicker()` in the same user activation (`click()` where there is none). Its `input` events are the picks, its
`change` the closing; where a browser gives no sign of closing, the page's next focus counts as one. Focus returns to the
picker button only while nothing else has it. An entry error's message falls back to the browser's own words, read from
a native input that is never drawn.

**`disabled` unset is drawn in one update**: `FormDisabledController` (`src/primitives/form-disabled.ts`) reads a
fieldset's part from `:disabled` less the element's own attribute, and `formDisabledCallback` — which answers the
element's own attribute too, mid-update — draws again only when it changes what was drawn. Every form-associated element
but the Button composes it (`src/primitives/form-disabled.test.ts` lists them and counts each one's updates).

What a browser does differently:

- **The picker is each browser's own**: a popup of the page in Chromium (picks as they are made, `change` at close);
  the system's color window in Firefox and Safari on macOS, where a pick may arrive only at close and is then one pick
  and the closing.
- Safari moves no focus to a pressed button: when its picker closes, focus is put on the picker button.
- Before the element is defined it has no size: reserve the room or render a native `<input>` in its place.

## `<tanrei-color-field>`

A composed element. `pickerrequest` stays cancelable from outside: the input reads the result of its own dispatch,
two shadow roots down, before it opens the browser's picker. There are two stops, the input then the picker button; the
Field's rows take their focused colors while either has focus, the box only while its input has.

## `<tanrei-one-time-code-input>`

- **One native input, never one per cell**, laid over the row, its text, selection and caret not drawn; the cells, the
  caret and the group marks are an `aria-hidden` drawing of the value. No `maxlength` and no `pattern`: a code pasted
  as "123 456" would be cut before it is read.
- **The element edits, not the input.** `code-text.ts` holds the reading and the edits as pure functions of
  `{ value, active, all }`. Every native edit is stopped in `beforeinput` and applied to that state; what cannot be
  stopped or is not announced (autofill, a composition) is read in `input`. The native value and its insertion point
  are written back after every change.
- **An input method.** The commit is read from `compositionend` alone, and for the rest of that turn nothing the native
  element sends is an edit or the action key, so the three engines' orders of `compositionend`, `input` and `keydown`
  give one result (the test file lists them).
- **A press** cancels the native answer (a caret by the unseen text, a selection by dragging) and focuses the input.
- **The layout is CSS alone.** Groups in a wrapping flex row with a flex basis of their narrowest width, so cells narrow
  before the row breaks; a group is a grid of equal columns that folds when it alone does not fit. The mark hangs in a
  margin every group has, and the row starts that margin outside the field (`.field` is `contain: layout`). Script reads
  one thing: whether a group begins a row (`data-row-start`, by a ResizeObserver), to hide its mark.
- **What the web cannot do as written**: an input method's candidate window stands by the native text, at the row's
  start, not the active cell; the caret's blink is a constant (`CARET_BLINK_MS`) and its width the hairline; undo does
  nothing; at a 200 % root text size the paddings and gaps double too, so six cells in two groups stand in two rows of
  three at 288.
- **Not held by tests**: what screen readers say, a real input method in Firefox and Safari, phones — checks by hand.

## `<tanrei-one-time-code-field>`

A composed element. Before it is defined it shows nothing but a `label-icon` child: hide
`tanrei-one-time-code-field:not(:defined) > *`.

## `<tanrei-checkbox-group>`

A composed element whose value members are **the product's own children**: the shadow root holds a
`<tanrei-field-group spacing="controls">` around an optional select-all `<tanrei-checkbox>` and a `<slot>`.

- **The field group reads its controls through two slots** (`assignedElements({ flatten: true })`); a slotted
  checkbox's `tanrei-field-connect` passes the field group's host on its composed path before the group's, so
  `disabled` and the error arrive as one level down. `:focus-within` on the field group holds while a slotted checkbox
  has focus.
- **A checkbox may ask before its frame is drawn**: on upgrade its definition can come first, and a field group around
  the group would take the question. So a checkbox whose nearest set is an undefined checkbox group does not ask
  (`FieldControlOptions.waits`), and the group stops an unanswered question from its own children and has them ask
  again after each render (`FIELD_CONTROL`).
- **The group holds the value** (`TanreiCheckboxOwner`): a checkbox finds its group with `closest()` (the select-all
  checkbox finds the host), then takes `checked` from it, submits nothing, and calls `memberSwitched()` /
  `memberChanged()`. A `checked` the group did not give is the product's word and joins the list. `value` is a property
  only (`attribute: false`).
- **The form is the host's own** (no value member to repeat): `setFormValue(FormData, state)` with one entry per value;
  `valueMissing` anchored on the first enabled checkbox's native element. Inside a field group it also follows that
  group's `disabled`, because what a form is told is the host's to say.
- **Parts.** The select-all checkbox's parts are exported with its name before them: both members have a `label`, drawn
  at once, and a bare `box` would read as every box of the set.
- A real submission sends `notify=email&notify=push`, byte for byte what native checkboxes of one name send. Chromium
  gives the host a `generic` node of its own (a validated form-associated element).

## `<tanrei-chip-field>`

A composed element of a Field around a Text input, with an input Chip per entry in the `entries` slot; it differs in
having a list value of its own, chips made from it, three events of its own, separators read from the text, and a live
region.

- `value` is an array property (assign a new array); the `value` attribute is read once, as JSON.
- **A separator is found in what an edit added** (`input`), never by the key, and not while an input method composes;
  pasted or dropped text is read in `beforeinput`, before the single line loses its line breaks.
- **Enter on text is stopped before the Text input hears it** (a capturing `keydown` on the member), so no `action` and
  no submission; a bubbling `keydown` outside does not hear it. The Text input's `change` is stopped at the member, but a
  capturing listener on an ancestor still hears it when focus leaves a refused text.
- **One Tab stop.** Each chip is `tabindex="-1"` (a host that delegates focus, so its remove action leaves the order
  with it), and the element moves focus itself; on a removal it moves focus first, while the chip is still there.
- The list (`role="list"`, `role="listitem"` wrappers) is `display: contents` in the `entries` slot. Parts it never
  draws are not exported.

## `<tanrei-slider-field>`

A composed element that **fills the Field's `value-text`** (`memberUpdated()` and its own `updated()`) from the
Slider's `shownValueText` (and for a range `shownStartValueText`, an en dash, the end's). Each of the two is wrapped in a
first-strong isolate (U+2068 … U+2069), because the value text is one string and cannot hold two `<bdi>`; a run that is
a plain number (`$100`, `40%`) is written as it is, because WebKit sets the glyphs of a text cut into isolates a fraction
of a pixel apart from the same text uncut, and the twins are compared pixel for pixel. The Slider inside is given the
element's `name` as a property, because a range's two entries are said under a name; it stands outside every form and
submits nothing. A slider always has a value, so the element is always valid. A composed field that gives its Field no
value text leaves `value-text` out of `exportparts` (`exported(TanreiField, …, ['value-text'])`), as it does `counter`.
Beside a value text the label row is a `.label-line` that wraps; the label never has less than half of it.

## `<tanrei-file-item>`

**It never reads, keeps or sends the file**: what it shows is what its props say; `file` is a property, never an
attribute.

- **A tile** reads a `width`-only height as pixels from a real property (`scroll-margin-block-start` of `.item`), only
  when a tile is drawn so. Its name is one line cut in its middle: two spans in one `<bdi>`, the start giving way with
  an ellipsis and the ending staying (`nameParts()`).
- In a tile the bar and actions lie over the box but come after the body in the DOM, so focus order is reading order.
- **The glyph by format** is `fileKind(mediaType, name)` (`src/primitives/file-format.ts`): the media type first, else
  the name's ending; ten kinds matched in order, so `text/csv` is a spreadsheet before `text/` makes it a document.
- **The picture.** Without `preview-src`, **one object URL per item**, made only when `preview`, an image kind, a
  `file` and no `preview-src` all hold, and only once an IntersectionObserver (half a viewport of margin) says it is
  near the view; given to the element's own `<img>` alone and revoked on disconnect, on a new `file`, and when a
  condition stops holding. No `FileReader`, stream or canvas: nothing of the file is read. Without `preview` an item
  costs what its texts cost.
- **A picture that moves is the browser's to play.** The spec forbids the item to run a moving picture; a platform that
  can hold one still draws its first frame, and the web's image element cannot: an animated picture plays as the
  browser's `<img>` plays it. A strip that must not move is given a still `preview-src`.
- **The two actions** are native buttons beside the body, never inside it, each `aria-description`-ed with the file's
  name, so "Remove" is heard with the file it removes.
- **The native clicks never leave**: the body's, the actions' and a press on neither are stopped in the shadow root, so
  a `click` heard on the element is always its own, before the browser follows a link.
- **The host's role.** Alone it writes `role="group"` and `aria-label` on itself; held as an item of a list it is told
  so through the internal channel (`src/primitives/file-item-holder.ts`) and is `role="listitem"` with no label.
- Not form-associated. Without script nothing is drawn: the name is an attribute.

## `<tanrei-file-picker>`

- **The trigger is the product's own**, found through slots: `slot="trigger"` elements, and what is assigned to such a
  child that is itself a `<slot>` a composed element passes on (`assignedElements({ flatten: true })`).
- **The picker** is a real `<input type="file">` in the shadow root (`tabindex="-1"`, `aria-hidden`, not drawn); its
  `click()` is called after `multiple` and `accept` are written on it, never a second while one is open. Its value is
  cleared after each choice, so the same file can be chosen twice; its own `input`, `change` and `cancel` stay inside (a
  file picker has no value). A click gives a button no focus in Safari, so after a pointer choice there focus is where it
  was.
- **A drag** tells kinds and a count before the drop, never names or sizes, so the area refuses while it is held only
  what it can know; enters are counted against leaves so a child does not end the condition. A refusing or disabled
  area names the effect `none`, and a browser then delivers no `drop`. A drop that does arrive is always taken, so the
  browser never opens the file; a folder (told by its entry, which is not read) is refused as `type`.
- **One arrival** ends with an internal event (`FILE_PICKER_ARRIVAL`, `tanrei-file-picker-arrival`; neither bubbling nor
  composed, not in the manifest) by which a holder answers `select` and `reject` as one.
- **What the trigger is given**, as a field gives a control it does not know (`FieldProviderController`,
  `giveAttributes()`), and gets back when it leaves: a description, `aria-invalid` and `disabled`, never a name. A
  button's role has no required state, so `required` is said in the description. The trigger is told its label may wrap
  (the button group's channel), so a long label never widens a narrow page.
- **The edge** is the stroke of an SVG rectangle, so the dashes are `outline.dash-length` long and follow the corners. A
  dash cannot follow an eased corner: where `corner-shape` is drawn and smoothing is above 0, the edge is solid.
  `outline.style` is read by a style query, else written as `data-outline`.
- Content reports are made a task after the first render, once it has all been written.
- **Without script** the trigger opens nothing: a page that must take files without script writes a native
  `<input type="file">` in its own form.

## `<tanrei-drop-zone>`

- The host is `position: relative` and `isolation: isolate`, so the overlay at the greatest z-index stands above
  everything the content stacks and inside the host's box; content that must stand above it is in the top layer. Do not
  set `position: static` on it.
- The overlay takes no pointer, so a press, wheel or scroll during a drag reaches the content. Its panel is placed in the
  part of the host's box in view — cut by the window and every ancestor that clips or scrolls, measured on each
  `dragenter` and `dragover` — so a zone taller than its scrolling area shows its message where the person looks.
- **A drag** is heard on the host in the bubbling phase, only for `dataTransfer.types` with `Files`; an event whose
  default a target inside already prevented is that target's. A `dragleave` toward an element outside ends it at once,
  and the window's `dragenter` outside, `drop`, `dragend` and `pointermove` end it too. A disabled zone with no enabled
  zone around it still takes a drop of files, so the browser never opens one let go by mistake.
- **Judging** is `src/primitives/file-judge.ts`, shared with the file picker, not a copy. `silent` keeps its live region
  quiet where the files go to a file upload that says each one.

## `<tanrei-file-upload>`

A composed element of a file picker and file items; **it never uploads** and reads no byte of a file.

- **What is forwarded.** `max-files` and `label` are **not** set on the picker: the room left is measured against what
  the upload holds, and the upload names the whole. The `trigger` and `icon` slots are passed by `pass()`, so the
  trigger stays the product's Button in the product's light DOM.
- **The internal channel** (`src/primitives/file-item-holder.ts`) tells every row what the rows share, never through
  the item's props or attributes, so a product's own item keeps every attribute the product wrote and none of it is in
  the manifest: `giveFileItem(item, gift)` keeps the gift in a `WeakMap` and has the item draw again; the item reads
  `fileItemGiven(item)`, each key in place of its own prop. `between` is the distance to the next row, which bounds an
  action's hit area; `FILE_ITEM_TAKE_FOCUS`, `FILE_ITEM_UPDATE`. A product's item that says a shared prop otherwise is
  overruled and reported.
- **Exported parts.** A made item's parts leave under the prefix `item-`, since three would collide with the picker's.
- **Events that do not leave**: the picker's `select` and `reject` are stopped, so one choice is told once, by the
  upload's own events. A product's own items' events bubble out of the light DOM as they are.
- **Who judges what**: the picker judges one arrival; the upload only what the picker cannot know (the room beside what
  the list holds, a file already kept). `add()` calls the picker's `judge()` with the upload's current props, before the
  first render on a picker that is nowhere.
- **The form** is the upload's own (`ComposedElement`, its own `ElementInternals`). No state is kept with the form, so
  nothing is restored after a navigation. A native file input with no file submits one empty entry and this element
  none: a server that reads the field checks for both.
- **The Field**: the upload answers its picker's question in the field's place with **no name**, so the picker exposes
  no second group inside this one.
- **What does not belong** is not drawn and takes no room. The box that holds the rows has no font size for that, and
  the rule that shows a file item again gives it one that is a length of the root's: Safari does not carry a change of
  the root's font size into the shadow tree of an element slotted into a box whose own font size stays, unless the
  slotted element's size follows the root.
- **A fixture that keeps its own files** cannot be markup alone: the harness (`Staging.after` in `test/harness.ts`), the
  review gallery and the docs' Specs tab set `formatSize` and call `add()` once after definition, with one `File` per
  item — named by the item, as many zero bytes long as its place, one fixed time of last change, and in the harness the
  media type its ending stands for.
- **Without script** the trigger opens nothing and no row is drawn.

**One level down**, the two members arranged by hand lack what the upload holds: one message for many changes, focus
that moves on after a removal, the form's value, reset and validation, passing over a file chosen twice. The product
writes the list (`<ul>`) and gives the picker the room left as `max-files`.

## `<tanrei-embedded-text-input>`

**It is half of a control**: it draws no box, edge, padding, label, message or focus indication. The holder owes the
rest (the box, focus indication from `:focus-within` or a state set from `focusin` / `focusout`, error and disabled
looks, padding with a press on it passed on by `focusAt(clientX, clientY)`, the name and description, what `action`
means, a forced-colors edge). `sampleHolderCss` in `test/harness.ts` is the contract as markup; `held-` fixtures are
drawn in it.

- **The height** (`src/primitives/auto-height.ts`): the native element gets its end height at once (`--_rows`) and
  `.box` around it — which the host is as tall as — transitions `block-size`, so the first line never moves and the
  host's height in the layout is the animated one.
- **Enter** is read at the window, the last place a `keydown` reaches, so every listener of a holder has run first; one
  whose default was prevented is not read. An input method's Enter is told by `isComposing`, key code 229, and a
  `keydown` in the task of a `compositionend`. Where `(pointer: coarse) and (hover: none)` holds, Enter in a multi-line
  input is taken as an on-screen keyboard's return key: a guess.
- **`focusAt(x, y)`** uses `document.caretPositionFromPoint()` at the nearest point of the text's box; where it answers
  nothing, the start for a point above or before the text, the end otherwise.
- It dispatches no `tanrei-field-connect`. In a holder's shadow root it has no form.
- **Without script** a `<textarea>` or `<input>` child is the control until definition; then its text is the first
  value and it is `hidden` and `disabled`.

The text input's own height routine was not moved onto `auto-height.ts` in this build.

## `<tanrei-chat-composer>`

- **Focus** is not delegated; a `mousedown` on the capsule's own ground is passed on with `focusAt()`, its default
  prevented. Focus on the capsule is `data-focused`, from the typing area's `focusin` / `focusout` — not
  `:focus-within`, which also holds while a Button or a file item's action has focus.
- **The layouts.** The typing area and the send button never move in the DOM; the attach button and the counter are
  drawn before and after it (`inline`) or in `.row` beneath (`stacked`), so the Tab order is the drawn order. Which one
  is read by a ResizeObserver of the capsule and its parts against probes of the lengths (the counter measured at
  `maxLength` characters, so no count moves the layout): a CSS container query could not move the focus order.
- **No custom property on the capsule**, which every member would inherit; the one written for the members is the hit-
  area cap (`TARGET_CAPS`, `rowTargets()`), on the members and their rows. The corner and glow come from `heldShape()`
  and `heldFocusGlow()`. The one length a stylesheet cannot know, a line of the typing area's text, is written as rules
  (`measured()`) in a constructed stylesheet shared by every instance that measured the same line (`measuredSheet()`),
  adopted after the static sheet, in no layer.
- **The edge** is `.outline`'s `::before` over everything the capsule holds, the part itself `visibility: hidden` — an
  element there covered the counter for axe's `color-contrast`.
- **What can be sent**: the element's own `disabled` is read with the platform's `:disabled`, so unsetting it says one
  `sendablechange`, not two.
- **The strip's motion.** What was drawn is read before the change is drawn — in `willUpdate` for its own items; for the
  product's, in the mutation observer's callback, one task: each removed item is put back where it stood and each added
  one hidden (`data-tanrei-away`, `display: none !important`), every box and opacity read, both undone. Then a leaving
  item stands `position: absolute` at its drawn box and fades (`inert`, `aria-hidden`, `data-leaving`; the product's
  element is then removed and given back its `inert`, `aria-hidden` and `style`), an arriving one fades in, a moved one
  translates, all by `animate()` with times read from an inert `.timing` carrier. A strip of only leaving items is
  `data-empty`, so the box closes to nothing.
- **Send ↔ stop** is one Button; when its glyph's text changes, a copy of the leaving glyph is put after it in the icon
  slot (`data-leaving`, absolute) and fades out while the new one fades in.
- A file chosen in the picker fires the browser's composed `input` on its native file input: the picker stops it where
  it bubbles, but a capturing listener on an ancestor still hears an `input` targeted at the chat composer.

## `<tanrei-main-action-button>`

**Placement.** The element positions nothing: it is `inline-flex`, exactly its container's size. The page places it
(`position: fixed; inset-inline-end: …; inset-block-end: …`); which edge stays put while it collapses is the layout's.

**Collapsing.** The label stays in the button, faded and zero-wide, so it is still the accessible name. Its grid column
transitions from `1fr` to `0fr` and the label keeps one line meanwhile, so it is clipped rather than broken into a tall
column of words. A wrapping extended label keeps the icon centred on its **first** line.

**Elevation** is the container's `box-shadow`, never clipped by the element (nothing between it and the page has
`overflow` or `contain`); a product container that clips must give it room. In forced colors the shadow is dropped, so
a `ButtonText` edge is drawn.

## `<tanrei-fab-menu>` and `<tanrei-fab-menu-item>`

It lives in the m3-like layer: `@tanrei/web-showcase/m3-like` registers it.

**The toggle** draws the collapsed main action button from the FAB menu's own tokens. Until the icon set can draw
`close`, the open toggle's icon box is empty and keeps its size; the glyph then appears without the cross-fade. The round
corner is held to half the side, so it turns round over the motion rather than at its first frame.

**The items** are in a manual popover (the top layer, so nothing clips them and no content moves), placed by script
against the toggle and following it (`FollowController`, as `<tanrei-menu>`; CSS anchor positioning is not used). Each
appears as a surface does (`appearStyles()`, `AppearController`) grown from the middle of its end edge
(`unfold: false`), staggered by a `transition-delay` on the entrance only. What moves is a box around the item's
container (`.appear`), so the container keeps its own state transitions; the list never moves or scales, so it is placed
by what it measures. A press outside asks to close **and also reaches what is under it**, as the menu's.

**Differences from the other platforms.** The web can tell the input type, so the hit area reaches `sys.target.pointer`
under a fine pointer and `touch` under a coarse one. The fixtures are drawn by the harness on a 320 × 320 stage with the
toggle 16 in from the inline-end bottom corner, the open ones with `inline`.

## `<tanrei-chip>`

**Two sibling native buttons**, the chip and an input chip's remove action, because buttons cannot nest; so each keeps
its own states. The remove action is `tabindex="-1"`, and the chip's button announces `aria-keyshortcuts="Delete
Backspace"` while it removes.

**The leading column** opens `0fr → 1fr` when a filter chip without an icon is turned on, so the chip widens over the
selection motion; the colors of a change of condition take that motion too (`markConditionChange`).

**The remove action** is out of flow: its round container reaches into the gap and the end padding without changing the
chip's size. Its hit area reaches toward the label no further than the gap before the glyph, and outward past the
chip's edge as far as it needs.

**Held in a set with one stop**: a holder (`<tanrei-chip-field>`) sets `tabindex="-1"` on each chip; the chip's shadow
root delegates focus, so its button and remove action leave the Tab order together and stay focusable by `focus()`, a
pointer and assistive technology.

## `<tanrei-list>`

The list draws nothing, adds no space, does not scroll and does not virtualize: put it in your own scroll container.

**Reordering.**

- **The order is the product's.** Every way fires `move` and the list waits. It has *taken effect* once the item at `to`
  is the moved element, or carries the moved item's name on an element that did not stand there; the list then sets
  every position anew, announces, and puts focus on the handle of the item now at `to` where focus was on the handle or
  its menu. An order not given within `--tanrei-comp-list-motion-reorder-duration` is refused: what was dropped goes back.
- A pointer drags the whole item: a mouse after a few pixels, a touch or pen at once from the handle or after a long
  press elsewhere, so a swipe still scrolls.
- Later order changes animate from where each item was drawn (FLIP, the Web Animations API).
- **Items added or taken away.** While an item leaves, the list puts **the product's own element back where it stood**
  until its motion ends — `inert`, `aria-hidden="true"`, `data-leaving` (`="placed"`, outside the flow, in a wrapping
  list) — counts it in nothing, then removes it and gives back its `inert` and `aria-hidden`. Read items as
  `tanrei-list-item:not([data-leaving])` while one leaves. Putting the element back gives it back to the list.
- **The live region** is a hidden `role="status"` in the shadow root; while reorderable, the `list` role is carried by
  the `items` box around the slot. The name is put in as a `<bdi>`.

## `<tanrei-list-row>`

**The seam with the List.** A `<tanrei-list-item>` sets an internal `listItemFrame` property on each direct child that has
one (whether the item is an action, link or option — it pads the row, so the row draws no padding; whether it draws a
handle; selected; disabled) and reads `listItemName` and `listItemDescription` from it for its name, handle name,
typeahead, announcements and description. A row nested deeper is told nothing and draws as standing alone. The row tells
its item of text changes with an internal `tanrei-list-item-content` event.

## `<tanrei-menu>`

**A menu of links.** A link item's row is an `<a href role="menuitem" tabindex="-1">` in place of the row's `<div>` —
the same part, drawn from the same tokens in every state, no link look — so the address, context menu, modified and
middle clicks and the status bar are the browser's. The anchor carries the menu item role, name, description, position
and shortcut, and the host carries nothing, so the item is exposed once. **Space activates** every row of a menu and
scrolls nothing here (the one link form that answers it): Enter is the browser's own on the anchor, Space calls the
anchor's `click()`. A click or Enter with a modifier, a middle click and the context menu are left to the browser:
nothing is prevented, no `close` fires, and the menu stays open with focus on the item, so several links can be opened
in tabs one after another. In forced colors the mode draws a link's content in the person's link color, whatever a
stylesheet says.

**The overlay.** The surface is a manual popover in the menu's shadow root, in the top layer, placed **by script**, not CSS
anchor positioning: one placement function everywhere keeps the flip, the shift and the room-limited height identical
in every engine (`placeMenu()`, `placeAtPoint()`, `placeSubmenu()` in `src/primitives/placement.ts`). The room is the
**visible part of the window** (`visibleViewport()`: the visual viewport within the layout one, so above an on-screen
keyboard, which on iOS shrinks only the visual viewport). It is followed while open by events, frame by frame only while
something moves (`FollowController`).

- **The product's cap** is a `max-block-size` on `::part(surface)`, read as a computed value on the surface's twin —
  an element beside it with the same part name, never drawn (`.cap`, `display: none !important`), so the read never
  touches the surface (`surfaceCap()`). The placement writes the smaller of the cap and the room, `!important`, so the
  product's `::part` rule does not win over the room. A cap changed while open is seen at the next thing the menu
  follows.
- The surface itself is what moves, so it is placed by its laid-out size (`layoutSize()`), which no scale touches.
- **Focus on open.** Where the first item is not drawn yet — a menu mounted open, or opened in the task that gives it new
  groups, renders before its groups draw their slots, and Chromium and Firefox focus nothing that is not drawn (WebKit
  does) — the menu waits for itself, its groups and rows (`updateComplete`, microtasks only, so no input comes between).
- **A press outside also reaches the element under it**: the menu listens in the capture phase and prevents nothing. A
  press on the anchor is the anchor's own: neither a close nor outside, so the anchor's handler toggles.

**Semantics.** A custom element anchor with an open shadow root (an icon-only `<tanrei-button>`) gets `aria-haspopup`,
`aria-expanded` and `aria-controls` on the button it draws: `aria-controls` and the menu's name cannot cross a shadow
boundary. Trailing text is never read as a shortcut: `shortcut` is the item's `aria-keyshortcuts`. The dividers are
`role="separator"` elements between one slot per child (`slotAssignment: 'manual'`). A `<slot>` child stands for what is
assigned to it, so a component holding a menu in its shadow root forwards its own children (the button with menu); such
a component may place the surface against another element (internal `positionAnchor`).

**Pointer focus.** A pointer moving onto an item focuses it without the ring (the item marks that focus, since
`:focus-visible` would follow the keyboard's). A `pointermove` where the same pointer last was is no move
(`src/primitives/pointer-moved.ts`): WebKit sends one to whatever a scroll carries under a resting mouse.

**Where the list stands.** The menu focuses an item with `preventScroll` and scrolls the list itself, just far enough to
bring it whole into view, as the surface stands at rest. The engine's own scroll on focus is not used because Chromium and
WebKit compute it through the surface's transform, and on the opening motion's first frame the surface is scaled to
nothing along the block axis: a long list was sent to its end, its first items hidden.

**Line breaking.** `line-break: strict` (from `productText()`), whatever the language: the default lets a line begin with
ー or a small kana in Chromium, and in WebKit where the text is marked Japanese. `word-break: auto-phrase` breaks between
phrases in Chromium for `lang="ja"`; Firefox and WebKit do not know it.

**The shortcut** is a hosted `<tanrei-keyboard-shortcut>`; its form is read by name from
`--tanrei-comp-menu-shortcut-variant` each time the menu opens or changes.

**Submenus.** Each surface is a manual popover in the submenu item's shadow root. Narrow windows: where neither side has
room it is laid over its parent, leaving `sys.target.touch` of the parent uncovered. The pointer's safe triangle runs
between its last position on the item and the near corners of the submenu's surface. Not possible on the web:
`aria-controls` from the item to its surface — an id cannot be referenced into the item's own shadow root; the surface is
the item's descendant in the accessibility tree instead.

**Separation.** Both forms are in the DOM and the cascade picks one: `--_separation` on the host is the attribute, else
the token, read by a style container query (by script where there is none). Under gap the divider is not rendered (no
separator exposed) and each group, or run of items outside one, is a `.tile` drawn as a sheet; under divider the tiles
are `display: contents`.

**The checked fill** in the default system is not opaque: a layer of the checked row's own content color (16 %), so the
sheet shows through and the fill is a step stronger than a hovered row on any sheet — four colors in order, each at
least 1.1:1 from the one before, the content at 4.5:1 on all. An empty column keeps its width, so labels and trailing
texts align.

**The mark.** The system's choice is read by name from `--tanrei-comp-menu-checkbox-item-mark` /
`-radio-item-mark` with a style container query (script where there is none). The control looks are drawings, never
controls. While not checked the glyph is hidden, not transparent. A ligature mark is measured (`GlyphDrawnController`)
and draws nothing while wider than its box.

**Drawn in place, before definition (`@tanrei/web/menu.css`).** `inline` (tests and documentation) draws the open
surface where the menu stands. Its rows' words are attributes, so until definition nothing is laid out; the stylesheet
gives `tanrei-menu[inline][open]:not(:defined)` the block size its surface will have (padding, each row's height,
titles, dividers or gaps by separation), and every in-place fixture is as tall before definition as after, in three
engines (`menu.test.ts`). It does not know the inline size, text that wraps onto more lines, or a submenu's surface.

## `<tanrei-menubar>`, `<tanrei-menubar-menu>` and `<tanrei-menubar-item>`

**A link item** is the element around the product's own anchor, which stays in the document and is the entry: the
element writes `role="menuitem"`, the roving `tabindex`, the position and `aria-disabled` on it, `role="none"` on the
host, and `noopener` into `rel` for `_blank`; it gives the anchor the whole title's hit area. **Your own rules for `a`
reach it**: the element styles it with `::slotted(a)`, which a page rule for anchors overrides.

**Two orders, on purpose.** In the row, an open menu closes (with its `toggle`) before the bar item's `click` reaches the
page; folded, the item's `click` comes first, while the overflow menu is shown.

**Folded**, a bar item is assigned to a slot of the overflow `<tanrei-menu>` and draws a `<tanrei-menu-item>` in its own
shadow root. For a link item the row's own click goes no further and the element calls the product's anchor's `click()`,
which the product hears once and may cancel. A capture listener above a folded link item hears two clicks for one
activation (the row's, stopped inside, and the anchor's); a bubble listener hears one.

**Without script (`@tanrei/web/menubar.css`)**: `tanrei-menubar:not(:defined)` is a row of the link items' anchors alone,
in a title's text style and size; menus and actions show nothing. When the bar runs it takes the same anchor nodes where
they stand. Reserve the bar's height: `tanrei-menubar:not(:defined) { display: block; min-block-size:
calc(var(--tanrei-comp-menubar-container-height) + 2 * var(--tanrei-comp-menubar-bar-padding-block)); }`.

**The form.** Each `<tanrei-menubar-menu>` host is its title and forwards its children, each in a slot of its own and none
moved, into a `<tanrei-menu>` in its shadow root. The bar and the Menu speak through an internal channel that is no part
of either's public surface (the Menu hands back the two inline arrow keys, comes and goes without motion when it replaces
a neighbour, and does not count the fold's level in its depth).

**The fold.** What fits is measured by a ResizeObserver on the row, on a hidden copy of every title and of the overflow
item, and on the gap, so deciding asks for no layout of its own. A folded menu draws itself as a `<tanrei-submenu>` in its
own shadow root with its children forwarded: the product's elements stay where written. The copies give the bar its size
in a place sized by its content. Copies are drawn from the tokens, so a title restyled through `::part()` to another width
is not measured as restyled. A folded menu with no item is a submenu item that opens nothing.

## `<tanrei-tabs>`

**A row without panels is a radio group (TAB-42).** The row reads which it is in each `sync()`, from the panels it would
associate, and draws the role again when that changes: there is no prop for it, so it cannot disagree with what the row
holds. An element of the library that draws a row and the panel it switches separately links that panel as a view does
(`linkView()` with an object answering `panelFor()`; `LinkedTabView` asks only `isConnected` of it) — the date-time
picker links its time section to its entry-mode tabs.

**A truncated label.** While a label is cut (`scrollWidth` above its box, measured again whenever the label's box
resizes) the tab holds a plain `<tanrei-tooltip>` with the whole label, `aria-hidden` and `no-describe`: the label is
already the tab's name.

**Layout.** A tab whose indicator is a circle (an icon alone, one character) takes no inline padding and is as wide as
the larger of the circle and the minimum target; as an end tab it reaches into the track's inset by half of what it is
wider than its circle, and what is left of the inset beside it is its hit area (two icon-only tabs: 92 × 48 under a fine
pointer, 96 × 48 under touch, two 40 circles concentric with the ends).

**The indicator's box.** The tab measures it (its content's box against its line's height, again whenever the content,
the row's height or the padding changes) and writes the width as a private custom property; the whole tab is drawn until
then. The state layer is that box, never the tab's rectangle; the whole tab still answers the pointer, and the ripple is
drawn in the state layer wherever the press lands (`PressController`'s `rippleHost`). The focus ring is held inside the
track: where `track.padding` is less than the ring reaches, it is drawn further in (`focusRing(on, { within })`).

**The indicator and the underline.** Each tab draws its own piece of both: a covered layer in the indicator's color,
holding a second copy of the tab's icon and label in the covered colors, clipped with `clip-path: inset(… round …)` to
the indicator's box in the tab's coordinates; the same rounded box is cut out of the plain content (`clip-path:
path(evenodd, …)`), so under a translucent indicator nothing is drawn twice. The clip is circular: corner smoothing does
not reach it.

**Motion.** The browser runs the slide: the row writes once, where everything rests, and hands every tab its pieces (the
covered clip, the cut, the underline's clip) as animations between the slide's stops, all named `tanrei-tabs-slide`, on
the document timeline from the same moment as the row's own keyframe-less `KeyframeEffect` on its strip — the slide's
clock, which draws nothing. Each clip is linear in the box's place, so the indicator and each inversion move in the same
frame. No script runs while it slides: where the indicator has got to is worked out from the clock when something asks
(a choice meanwhile, a drag, an offset), and a row that changes size mid-slide gives the pieces new places on the same
clock. (Holding a slide in an animation inspector means holding all of them: the clock alone moves nothing.) A slide
passes over the tabs between as a drag does, so a slide's frame and a drag held there are the same thing.

**The drag.** A press is watched on the window; after 8 px (`SheetDrag`) further sideways than vertically, the row
captures the pointer and swallows the click that follows. The same clips a slide writes are written on each move.
Escape is heard on the window while the drag lasts and not passed on. In a row whose tabs scroll, only a drag that starts
on the selected tab is taken, and the row scrolls to keep the indicator in view (at most 0.6 px/ms: the spec names no
speed). `touch-action: pan-y pinch-zoom` on the track of a row that fits and on the selected tab; `auto` on a track
whose tabs scroll.

**A shared choice.** The groups and their members are kept in one registry per document
(`src/primitives/shared-choice.ts`), never in the DOM; a member that leaves the document leaves its group, and the group
keeps its choice while the document lasts. Followers are written in the same task with no slide and no color transition
(`data-still` on the two tabs for the frame that draws it); they are measured together and written together, and one
ResizeObserver serves every row, so sixty rows that follow cost three or four layouts. **The page does not jump**: the
row the person used is measured before and after, and its scrolling ancestors are moved by what is left of the
difference (`behavior: 'instant'`); a browser that anchors scrolling has moved some of the way, and where scroll
positions are whole pixels (WebKit) the row ends within half a pixel. **Remembering**: `remember-as` is a
`localStorage` key used exactly as given — nothing is prefixed, so the product can read it in the page's head, name it in
its privacy notice and clear it; read once per key per document, synchronously, before first render. A storage that is
missing, blocked, full or throws is nothing stored. Whether a remembered preference needs consent is the product's
judgement, which is why there is no default key. Before definition a row cannot restore a choice: a server-rendered page
guards that as it guards any undefined element (the docs site hides every panel but the first until `tanrei-tab-view`
is defined).

**Variants and sizes.** The row declares its variant's values and each size's five tokens on its slotted tabs
(`::slotted(tanrei-tab)`) as private properties, so a tab takes the row's look. The track's and transition's choices are
one private property each on the host (`--_tabs-track`, `--_tabs-transition`); under transition `none` a style query
gives the properties the row reads its motions through (the scroller's `animation-duration`, the strip's
`transition-duration`) no time — what reduced motion gives them. Without style queries the names are written as
`data-track` / `data-transition` at draw and at every selection, so a system switched on an ancestor is seen at the row's
next update.

**The hit area of a row lower than the target.** Its height is not raised: the tabs scroll inside a box that clips them,
and an element beside the row would lie over the controls next to it, so there is no hit-area element. One `click`
listener on the window, shared by every row, hears a press no tab took and nothing prevented: in line with an enabled
tab and within half of what the row lacks to the target above or below, it selects that tab. It yields to whatever
answers a press itself (`answersPress()`), a press that ends a text selection, a top-layer surface the row is not inside,
and a row covered there. The band shows no hover or press feedback, starts no drag, and does not focus the tab.

**Presets.** m3-like draws what it drew before, with one recorded difference: in a row that hugs, a tab whose content is
not wider than tall draws its state layer and ring as wide as the row is tall (a one-letter tab is 48 wide where it was
44).

## `<tanrei-tab-view>`

`transition="auto"` reads `--tanrei-comp-tab-view-motion-transition` when a switch or swipe begins. While the form is
`none` the view writes `transition="none"` on the row it draws (when it names the form itself, otherwise when something
begins on it), and `auto` again after; a linked row is never written.

**Its own row** is a real `<tanrei-tabs>` placed as the view's first light-DOM child with `slot="tabs"` — in the light DOM,
not the shadow root, so each tab's `aria-controls` and each panel's `aria-labelledby` point within one tree. The view
keeps each panel's tab and changes it in place, so panel changes reach the row before the next paint without recreating
any panel. A selection on it does not fire the row's `change` at all, not even to a capturing listener; the view fires
its own after setting `value`. The product does not edit it.

**The link.** `linkView()`: the tabs then control the view's panels, hide their own and report selection changes.

**The switch.** `translate`, `opacity` and `filter: blur()` are written on the two panels only while a switch runs and
removed at rest. The easing's progress is read from a keyframe-less `KeyframeEffect` on the container
(`tanrei-tab-view-switch`), so the travel follows the curve's overshoot while the fade and blur clamp. The look and timing
are read through the real properties of an inert probe (the distance as a width, the blur as a height, the share as
`flex-grow`, the motion as a transition that names no property), so a token is never parsed and a layer's bare `0`
dimension reads as 0. The container clips both panels (`overflow: clip`).

**The swipe** is touch and pen only; the container has `touch-action: pan-y pinch-zoom`. A commit sets both values, the
offset to −(1 − p) from the new tab, moves focus out of the hidden panel and fires `change`, all in the release's task.
Not taken where the drag starts on a text field, editable content, a slider or scrollbar role, a slider, carousel, text
field or search, the view's own row, a nested tab view or tabs, an element that scrolls sideways or sets its own
`touch-action`, or selected text. Only one gesture at a time: the view asks the row whether it follows a drag.

**Semantics.** Hidden panels are `hidden` and `inert`; one a switch still draws loses `hidden` for the drawing but stays
`inert` and `aria-hidden`. The exposure moves with the selection, not when the drawing ends. A height is not animated.
Hidden panels stay in the DOM with their state; none is recreated.

## `<tanrei-toolbar>`

**Structure.** Manual slot assignment, one slot per child (and per group item, the group `display: contents`): the
spaces and lines are elements of the toolbar's shadow root, never a margin on the product's element, and a hidden item's
slot is left undrawn while the item stays in the page with its listeners and state. A `<tanrei-divider>` separator is not
drawn: the toolbar draws its line in its place.

**Keyboard.** The stops include each half of a Button with menu (told which half through the internal channel). A
disabled item — by itself or a `<fieldset disabled>`, `isDisabledControl()` — gets no `tabindex`; an item that leaves or is
hidden gets its own back. An item hidden while it is the stop or has focus hands both to the overflow button.

**Spaces.** The toolbar measures each pair of neighbours and writes their lengths on the space, whose rule computes
`max(gap, lack + lack)` from the tokens, so a system switch is followed by the cascade.

**Too many items.** What is hidden is decided once every item has rendered (microtasks, before the frame) and again in
the ResizeObserver callback when a length changes — the container's, a shown item's, or the length along the axis of
every box that holds the toolbar up to the root (in the flat tree), which is the room an inline toolbar may take. The
parent alone is not enough: a parent as long as its content shrinks to the items still shown and keeps that length when
a box further up widens; which box first has a length of its own cannot be read from the styles (flex or grid items,
`fit-content`, a table cell), so each is watched. Each decision shows every item before it measures. After a change made
in the callback the observation is laid down and taken up again in the next frame, so a resize it causes is no loop
error. The overflow menu is built when it opens; a row activates the hidden item itself (its native button's click, or
the original menu item's), once, and the menu's own events stay in the shadow root.

**Targets.** Hit areas meet at the middle of each gap: the toolbar tells each Button through the button group's internal
channel (`GroupItemController`, a `row` place) how far it may reach.

**Differences.** The docked inset is `env(safe-area-inset-*)`, which needs `viewport-fit=cover` in the viewport meta. The
Menu has no side placement, so a vertical toolbar's overflow menu opens below its button. The room is watched on the
boxes that hold the toolbar, not its siblings: a toolbar in a flex row whose room grows because a sibling shrank decides
again only when a box that holds it, its container or its items change size.

## `<tanrei-tooltip>`

**The overlay.** A manual popover in the shadow root, in the top layer — above an open modal `<dialog>`, because it is
shown again whenever it opens, so it is the newest layer. That element is the **placed box**: it paints nothing and is
never transformed; a wrapper inside holds the arrow and container and is what moves. A press on it closes it and goes no
further (its release and click included).

**Placement** is by script (`tooltip-placement.ts`, `placeTooltip()`, geometry alone), as the menu's. It keeps its side as
long as that side has room, so scrolling does not throw it from side to side; its position is never animated.

**The arrow is one shape with the container.** While an arrow is drawn the container gives up its `box-shadow`, and the
elevation — read from the token as the browser resolves it — is drawn round the container and arrow together by an SVG
filter in the shadow root (each layer the shape grown by its spread, blurred, moved, colored and cut where the shape is),
so the ring and shadows run round both with no line between them (`shadowLayers()`, `src/primitives/arrow.ts`). The cost:
a spread grows the shape squarely, so a ring is a little thicker along the slanted edges and flat under the tip; an inset
layer is not drawn while an arrow is; in forced colors the arrow is a plain `CanvasText` triangle.

**The two looks.** The choice is the `inverse` attribute's or the form's token, a name read by a style container query,
and by `data-inverse` on the placed box without style queries.

**The shortcut.** The keys reach the anchor as `aria-keyshortcuts` **on the element that takes focus** (a Tanrei
component's native control). An anchor that states its own keeps it, and the tooltip's keys are added to the end of the
description in that notation while `describes` is true; no key is spelled out in any language.

**Motion.** Transitions on the wrapper, so an interrupted motion turns round from what it has reached
(`AppearController.keep()` while the popover is put back on top); the placed box, the hover gap and the following never
see them, and the arrow's filter is on the placed box (`shadeOn()`). A closed or leaving tooltip takes no pointer; a
closed one is taken out of the top layer once `exit()` resolves. **Warm tooltips**: the time is kept per window, beside
the one showing tooltip; it is a wait, kept under reduced motion.

**Triggers.** The gap between the anchor and the tooltip is measured by the document's `pointermove` listener, not
drawn, so a press there reaches what is under it; the same listener sees the pointer leave when the browser sends no
`pointerleave`. A touch long-press is the platform's `contextmenu` with `pointerType: 'touch'`, whose menu and callout it
prevents; iOS Safari fires no `contextmenu` on a long-press, so there it does not open by touch. Escape is consumed
(`preventDefault` and `stopImmediatePropagation` in the window's capture phase), so an enclosing dialog stays open. The
delay attributes are milliseconds used as written: the motion dial scales the tokens, not these; `show-delay=""` is not 0.

**Semantics.** The text is `aria-description` on the anchor's focusable element — the first slotted element that is,
holds or draws one (a Tanrei component takes it on its host and forwards it) — whether or not the tooltip is open.

## `<tanrei-popover>`

**The overlay.** The element has no box (`display: contents`). The drawn popover is a manual popover in the shadow root,
in the top layer — above a modal `<dialog>` when the element is its descendant, which it must be to be operable there.
`manual`, not `auto`: the popover implements its own light dismiss, so `close` carries a reason and an overlay opened
from inside it is not closed by the browser's rule. The placed box paints nothing and is never transformed; it carries
`role="none"`, because a popover element without a role is exposed as an unnamed group (so too the menu's surface, the
list surfaces and the search view; `src/overlay-tree.test.ts` reads each in Chromium's computed tree).

**Placement** is by script (`placeAnchored()`, `src/primitives/placement.ts`, the geometry the tooltip reads too). The
window is its visible part (`visibleViewport()`) less its safe-area insets; what has focus is scrolled into the room left.

**Under an ancestor's CSS `zoom`.** The top layer takes the zoom of the surface's ancestors in the page (no transform of
theirs reaches it), so the surface is drawn that much larger, and so is every length it is given. It is placed in the
window's pixels: what it reads from its own style and layout is multiplied by its zoom (`cssZoom()`,
`src/primitives/layout-scale.ts`: `currentCSSZoom`, else the computed `zoom` of the surface and its flat-tree ancestors
multiplied — never its drawn size over its laid-out size, which would take its entrance's scale for a zoom), and what it
writes back (`top`, `left`, its limits, the arrow's place) is divided by it. The tooltip, menu and submenu, docked
date-time picker, search's docked view, FAB menu items and slider value indicator do the same, and a row of actions
(`ActionPlacement`) is measured in its own pixels; `src/zoom.test.ts` checks each.

**Size.** The container is as wide as its widest part, its actions counted as one row even while they are a column.

**Focus.** The container shows its focus indicator only when opened from the keyboard (a press leaves it quiet, whatever
the browser decides for a focus a script moved). The top layer does not change the tab order, so the popover keeps it at
its two ends: Tab on the opener goes to its first tabbable element, Shift+Tab from there (or the container) to the
opener, and Tab from its last element to what follows the opener — focus goes to the opener and the key's own move goes
on from there, the element `inert` for that one task.

**Dismissal.** Escape is answered by the topmost popover alone, and only when the key reaches its edge (a menu, tooltip
or field inside that takes it keeps it); the popover then stops it, so a dialog it stands in stays open. An overlay
opened from inside — a menu or popover anywhere whose anchor is inside, a tooltip, a modal dialog opened after the person
acted inside — is the popover's own: `registerOverlay()` (`src/primitives/dismiss.ts`) records what opened what. A docked
picker or a search view opened from inside is not closed with it yet.

**Hover and focus.** The waits are read from the `.timing` probe's `transition-delay` and `transition-duration` as each
starts. While open by hover or focus, a window `pointermove` listener follows the pointer; the host hears
`pointerenter`/`pointerleave` from its top-layer surface, and the **gap** between the anchor and the placed box
(`data-side`) is measured, not drawn. A `click` on the opener while it is open by hover or focus adopts it: no event,
focus moves in.

## `<tanrei-callout>`

Its two live regions are in no positioned box (the callout is not positioned), so in a box that scrolls they stand at
the start corner of what they are laid out against and widen nothing (`src/scroll-box.test.ts` puts every component at
the far end of a row a 300-wide box scrolls).

**The content is the product's, in the document** (found by search, translated, selectable, readable without script).
The callout styles nothing inside its body: wrap rendered Markdown in `<div class="tanrei-prose" data-measure="false">`.
The title's slotted rules are the shadow root's, so a page rule on the same element wins: keep page styles for headings
out of a callout's title. The callout tells its Buttons their label may wrap, through the button group's channel
(`[GROUP_PLACE]`, `src/primitives/group-item.ts`); a Button whose longest word and paddings are wider than the column
keeps the word whole (`min-inline-size: min-content`); a popover does the same for its actions.

**Layout.** The glyph and the close button are centred on the first line in a box `1lh` of the first line's font tall,
so they stay there whatever the text size; the close button, taller than a line, overlaps the padding.

**A live callout.** The role is on the host with `aria-live="off"`; the announcement is made once by one of two hidden
live regions (polite and assertive, present from the first render), written a frame after both were emptied, from a
`MutationObserver` that exists only while `live` (changes in `icon` and `actions` are not the notice's). A live callout
in the page's markup is part of the first presentation and is not announced. **Limit:** the element cannot tell a
callout added in answer to something from one added with a new view of a single-page application; both are announced.

**The close button** is a `<tanrei-button>` whose size, variant and tone the callout gives after each update through the
Button's internal channel (`giveSize()`, `giveVariant()`, `giveTone()`). A callout connected again asks for an update,
because a Button that reconnects lets go of what its host gave it.

**Opening and closing.** The container stands in a `.box` whose height follows `open` through `AnimatedSize`, clipped
only while it moves. Closing, the host stays drawn (custom state `leaving`) until its motions end. The space beside it
goes with it: from rest the callout measures, in one task and before it renders the change, where what follows stands
with it drawn 0 tall and with it not laid out (custom states `measure` and `away`, set and removed in that task), and
moves its own `margin-block-end` by the difference on the box's clock (`animate()`), so a flex gap or prose's margin
closes with it and what follows never steps.

**Glyphs.** The glyph's opacity is a mix of its color with transparent, never the element's `opacity`.

**Before definition (`@tanrei/web/callout.css`).** The block gets the callout's paddings, body style, room for the glyph
(its name hidden) and the close button, and `display: none` for `open="false"`, so nothing moves at definition
(`callout.test.ts`). Not covered: a `headline` attribute, the `actions` row, a title slot with no body.

## `<tanrei-empty-state>`

**Glyph or picture.** The `media` slot is a glyph when its whole text is one ligature name (`glyphName()`, the rule that
decides mirroring); anything else is a picture. A `<picture>`'s `<img>` is the product's to size (`picture > img {
max-inline-size: 100% }`), since a rule of the element reaches only what is slotted. A product's view whose whole text is
one word reads as a glyph's name: give it an element child.

**The measure** is `max-inline-size: min(100%, calc(var(--tanrei-comp-empty-state-content-measure) * 1em))` on the box
that carries the description's font, so it grows with the text.

**Actions.** Each slotted `<tanrei-button>` is told, through the group channel (`src/primitives/group-item.ts`), that it is
a button group's standard item, both first and last: the one change is that its label may wrap when its line is too
short. A Button that fits is unchanged to the pixel (tested).

**Live.** The region is filled when the element is created by script after load (not when upgraded in markup), when the
block is laid out after it was not (a ResizeObserver that exists only while `live`), when it is put back, and when the
headline, title or description changes (a `MutationObserver`). The region keeps what it last said, so a screen reader
reading in order meets the words again after the actions. Like the callout, it cannot tell an answer from a new view.

**Nothing to say.** `:state(empty)` hides the host; where custom states are missing the container is `hidden`.

**Before definition (`@tanrei/web/empty-state.css`).** With a title slot and a description the block is as tall at
definition as before, less the glyph it then draws (`empty-state.test.ts`). Not covered: a `headline` attribute, the
measure, the `actions` row.

## `<tanrei-snackbar>` and `<tanrei-snackbar-host>`

**The host** shows each snackbar as a `<tanrei-snackbar popover="manual">` child in the top layer, above the safe area's
bottom inset and what the frame keeps over the window's bottom (`--tanrei-app-shell-window-inset-bottom`, or a product's
own bar that sets it), plus the on-screen keyboard from `visualViewport`. While a modal surface holds the page's scroll,
its sides add the room the window gains (`--tanrei-scroll-hold-inset-left`, `-right`), so it does not move.

**Over a modal surface (SNK-38).** A modal `<dialog>` makes everything outside it inert, top-layer popovers too, so a
snackbar behind it could be neither pressed nor heard. `modalLayer` (`src/primitives/modal.ts`) lists the open modal
dialogs, topmost last (`openModal()` / `closeModal()`, `src/primitives/modal-exit.ts`), so every modal surface counts
with no code of its own. While one is open the host puts a box of its own in the topmost `<dialog>` — a `div` with a
shadow root holding two live regions and a slot, out of the flow (`mouthStyles`) — and shows the snackbar there: a
flat-tree descendant of the modal dialog is not inert, and as a popover it is still in the top layer. One already showing
moves in when the surface opens and back when it closes, after that task, at once (`appearIn(true)`), not announced
again, its timeout restarted. A surface's focus trap counts its controls (`tabbables()` looks through the box's shadow
root and slot). The box stops keys other than Tab, presses and wheels from bubbling into the surface, so none reads as
the surface's. Inside the surface the snackbar is in that shadow tree: a page's rules for `tanrei-snackbar` do not reach
it, and its events bubble no further.

**Motion.** The bar is the motion element (`data-edge`, `.open`), so a measure while it moves reads its layout
(`laidHeight()`), never its drawn box. The announcement does not wait for the motion.

**The timeout** runs only while not hovered, not focused within, not expanded, the page visible and focused
(`document.hasFocus()`); each time those hold again it restarts. The web cannot tell that a screen reader is running and
has no platform accessibility timeout, so neither lengthens it: `auto` (indefinite with an action) keeps an action
reachable.

**Announcements.** The host's two live regions exist from the start; the snackbar is not a live region, and nothing
moves focus. **F6** is heard on the window in the bubbling phase, so a key the product handled (`defaultPrevented`) is
left to it; without a snackbar with a control the browser's F6 goes on.

**The forms.** Whether it is drawn inverse is one private property, `--_inverse` (the attribute's answer, or the name
`--tanrei-comp-snackbar-container-inverse` carries), under a style container query, so a change on any ancestor redraws
at once with no script, keeping its open state, timeout and focus. Without style queries `data-inverse` is written at
render and again when the root switches the system (`data-tanrei-system`, `data-tanrei-theme`, `class`, `style`).

**Status colors.** Four parts are drawn at an opacity applied to that part's color — `color-mix(in srgb, <color>
calc(<opacity> * 100%), transparent)` — never as an element's `opacity`, so neither the focus indicator, a ripple nor a
child fades with it. A status form's edge is the first layer of the bar's `box-shadow` (spread, no offset or blur), so
it takes no room and sits over the elevation's ring; a control's focus indicator is above it. The action's tonal layer is
the `::before` of its label, above the container's state color and a ripple, under the label, `pointer-events: none`.

**Aligned to the top.** The bar's padding above the text is `max(padding-block, (min-height − line) / 2)`, so a one-line
bar is centred and nothing in the first row depends on the bar's height: nothing in it moves while the bar expands.

**The bar.** `-webkit-line-clamp` (which every engine draws) cuts the title and message; the whole text stays in the
accessibility tree. Whether the action takes its own row is measured with the action inline and the text collapsed, on
every resize.

**Expanding.** The native button carries `aria-expanded` and names the text by `ariaControlsElements` (an id cannot be
named across the Button's shadow root). The bar's height is a Web Animation of `block-size`; in a host its bottom edge
stays put.

**The expand and close buttons** get their variant (read with `compChoice()` at each layout) and one tone through the
Button's channel: `{ color: 'var(--_button-tone)', focus: 'var(--_button-tone-focus)' }`, two properties each form's
block sets on the bar, so a change of form recolors the Buttons with no word to them.

## `<tanrei-calendar>`

**Words.** Without the product's words the present day's word is the locale's own (`Intl.RelativeTimeFormat`: "today",
"今日") — the one word the calendar takes from anywhere else.

**Drawing.** Six week rows are always drawn, so the height does not change with the month.

**The axis** is read from the cascade at each render, wheel and drag (a system switched on the root renders again:
`SystemWatchController`). The grid keeps `touch-action: pan-x pinch-zoom` (vertical) or `pan-y`, so the page keeps the
other pan. A scroll across the axis, and one that zooms (`ctrlKey`), is left to the page.

**One column of weeks, one progress.** While a change plays, a scroll is followed or a drag lasts, the grid holds every
view the days move between, and everything is drawn from ONE unregistered custom property on the grid,
`--_tanrei-calendar-progress` (0 at the first view, 1 at the next), with no threshold. Vertically the rows of every view
are one keyed list (a week two months share is one element, which travels), offset by the progress and clipped to six
rows; a day one view does not draw has the progress (or its complement) as its opacity, and a day that is a neighbour's
in one view and the month's own in the other paints `color-mix()` of the two tokens. A scroll or drag **writes** the
progress where the hand is; a button, key, wheel detent or chosen neighbouring day **sends** it there by a clock of the
element's — an animation of the grid with no effect, whose `id` is the property's name — and one write per frame, since
what is drawn from it are steps and clamps no transition of a real property could follow, and a registered property
would make every transition of the page dear ("A page that changes its tokens at run time"). Every way of moving the
month moves this one progress, so one that begins mid-motion goes on from the value drawn.

**Following a scroll.** A `wheel` along the axis is prevented (also at `min`'s or `max`'s month). One in pixels
(`deltaMode` 0) moves the days by that distance in the same task, no factor, through month after month; one in lines or
pages (a detented wheel, in Firefox) moves a month a step. The web is told neither a scroll's end nor its momentum, so the
end is read from the events: 150 ms without one, or the scroll slowed below 0.1 px/ms over its last 100 ms of events.
Tested readings of that rule: the speed is the last 100 ms' distance over 100 ms; a scroll that never was that fast has
not slowed (a slow scroll is not cut short); once ended by slowing, later events move nothing until one is 0.15 px/ms or
150 ms pass — a momentum tail's speed, read from whole pixels, wavers about the threshold. Known limit: a wheel reported in
pixels a few at a time (macOS, turned slowly) returns after each notch.

**Following a drag.** Past 8 px along the axis the calendar captures the pointer and carries `data-dragging`: nothing in
it is hit (no day drawn hovered), a fine pointer shows `cursor: grabbing`, and the grid is `user-select: none` and cancels
`dragstart`. Nothing it exposes changes meanwhile; what is coming into view is `inert` and `aria-hidden`.

**A month button that reaches the first or last month** is disabled under the focus it holds, and a disabled button
holds none. Focus goes to the other month button within the turn, once that one has drawn itself enabled, so focus is
never on nothing and a docked picker around the calendar hears nothing leave; where both are disabled, to the active
day. The spec says "keep focus where it was", which a disabled button cannot.

**A chosen day of a neighbouring month**: the press moves no focus (its `mousedown` default is prevented), and the day of
the new month is given focus with no ring (`focusVisible: false`).

**Keyboard focus (CAL-18, CAL-19).** The ring of a day, a year and the view toggle is drawn for a cell the calendar marks
`data-ring`, never from the engine's `:focus-visible`: the calendar marks it as focus arrives (as it asked when it moved
focus itself, as `focus({ focusVisible })` asks, else as the browser says) and again when a key works the focused cell.
Whether a press-focused element matches `:focus-visible` after a key is each engine's guess (Chromium and WebKit yes,
Firefox no), and Chromium before 145 and Safari before 18.4 (`hasFocusVisibleOption()`) do not read the option at all —
Safari also draws a modal dialog's first focus after a press with the indicator. So the calendar keeps their own
`:focus-visible` in step where a press would leave it otherwise (what a product's `::part(day):focus-visible` reads):
while a day has keyboard focus, a press on a neighbouring day is left to give focus itself, and a press on the focused
year lets that focus go first (`pressGivesFocus()`).

**Differences.** A year's selected state is `aria-current="true"` on its `<button>`, which has no `aria-selected`.

## `<tanrei-date-time-picker>`

**Words.** Without a drawn word, a mark stands in where one says the same — icon-only Buttons with `close` and `check` for
Cancel and OK, `+1` in the locale's digits for "next day"; the hour's, minute's and period's names and the present day's
word are the locale's own (`Intl.DisplayNames`, `Intl.RelativeTimeFormat`).

**The overlays.** A modal picker is a native `<dialog>` opened with `showModal()`, as `<tanrei-dialog>` is. A docked
picker is a manual popover placed with the menu's `placeMenu()`, following its anchor (`FollowController`); a press
outside asks to close **and also reaches the element under it**. Opened in the same task above a surface that has not
given focus in yet, a picker gives focus back to where that one would have (`modalLayer.opener()`); a modal picker gives
focus in only once the read of the task is made, and until then a surface opened above it takes its calendar, wheel or
selector as the place to give focus back to (`modalLayer.owesFocus`). Whether it was opened from the keyboard is read
from the element that had focus as it opened, before a modal picker's dialog takes focus from it. **The ring is never the
engine's `:focus-visible`**: wheels, selectors and the period draw theirs from the picker's own record (`data-ring`), the
calendar from its own, so the ring is the same in every engine, also where Chromium before 145 and Safari before 18.4 do
not read `focusVisible` and draw a script's focus with the ring. Focus the dialog's focusing steps already gave a wheel
or selector is given again, with the ring the picker asked for.

**Choosing.** A date-time range whose end is before its start disables OK; the end's range field is described by the
error (a `<button>` has no invalid state, so none is set). An empty time starts at the device's time, rounded down to the
step.

**Layout.** Where the system offers both entry modes the time section is as wide in one as in the other — the wider of
the two, measured with a never-drawn copy of the other mode's rows (`.other-mode`: no height, `visibility: hidden`,
`aria-hidden`) — so switching does not change the picker's width. Cancel and OK are placed by `ActionPlacement`, as a
full-width Button group places a dismissive and a confirming item. RTL never mirrors the hour–minute order or the dial.

**The period.** The hour, separator and minute are one LTR run (`.digits`, `dir="ltr"`) and the period its sibling, so in
RTL "after the minute" is at the left; where `formatToParts` puts the `dayPeriod` first (ja, ko, zh) it stands before the
hour. A period is not typed, so its wheel's control is a `<div role="spinbutton">`, not an input. Both forms hold the two
names in one place, so the part is as wide as the wider whichever it shows.

**The range display.** Each field is a `<button>` with `aria-pressed`; focus alone does not select it, so Tab passes the
end's field on its way to the wheels.

**The wheels.** The control is the middle row's `<input inputmode="numeric" role="spinbutton">`, read-only until a number
is typed, so a drag raises no on-screen keyboard. A drag captures the pointer with `touch-action: none`. The ring is the
wheel's own (`data-ring`), since a text input matches `:focus-visible` however it was focused; focus typing moved to the
minute wheel is keyboard focus, and a press-focused wheel becomes keyboard-focused once a key or a digit works it, so
where the next digit goes is always drawn.

**Typing a number.** An entry also ends when the on-screen keyboard is dismissed (`visualViewport`); an hour's entry
moves focus to the minute wheel, whose input goes on taking text so the keyboard stays up. Text from an on-screen keyboard
or a paste is read from `input`, character by character. The dial's selectors read digits by the same rules with no input,
so no on-screen keyboard.

**The dial** is HTML (`aria-hidden`) with `direction: ltr`, so it runs clockwise in every direction; the handle turns along
the shorter arc with a copy of the numbers inside it, turned back. A selector's keyboard focus is the picker's to say
(`data-ring`), as the wheels'.

**Choices of kind** are read at each render or layout and again on a root system switch (`SystemWatchController`); the
arrangement is drawn from `data-arrangement`.

## `<tanrei-dialog>`

**The overlay.** A native `<dialog>` opened with `showModal()`. Escape is answered on `keydown`, so the browser's own close
request, with its limit on repeated cancels, never runs; a close request without a key (Android's back) arrives as the
native `cancel`, which the dialog turns into its own. It is closed at once — focus and the page given back — and kept
drawn in the top layer, inert, until its exit has played, its scrim at no opacity from the closing's first frame
(`modalExitStyles()`), in every engine (`closeModal()`, `src/primitives/modal-exit.ts`); opened again while it leaves, it
is taken back with `openModal()` and goes on from what it shows. Focus moves when it opens and closes, not when the
motion ends.

**Holding the page's scroll** is `holdPageScroll()` (`src/primitives/modal.ts`), shared by every modal surface: `overflow:
hidden` on the root from the first holder until the last lets go. Where a classic scroll bar took room the room stays:
`scrollbar-gutter: stable` where the engine keeps a gutter (Chromium and Firefox, for the root's box and the window's), and
where it keeps none — WebKit, Chromium over overlay scroll bars (macOS by default) or a bar styled with
`::-webkit-scrollbar` — padding on the root on the bar's side, as wide as the root's box grew. Those engines keep no gutter
for a root that asks for one itself either, so the root's box is measured whatever its own `scrollbar-gutter`. The window's
own box (the containing block of `position: fixed` and the top layer) still widens by the bar's width, and no page style
can keep it (the usual libraries pad the body and leave fixed elements to the product; moving the scroll to the body would
set `window.scrollY` to 0 and fire `scroll`, changing an app bar that follows the document's scroll behind the scrim). So
the hold measures that box (a fixed probe, a child of the root, for the instant it reads) before and after, and writes the
room gained on each side as `--tanrei-scroll-hold-inset-left` / `-right` (`SCROLL_HOLD_INSET`), only while held and only on
a side that gained room. **A product's own element fixed against the window's edge adds them**:
`left: var(--tanrei-scroll-hold-inset-left, 0px); right: var(--tanrei-scroll-hold-inset-right, 0px)`. The room is measured
again on each `resize` while held (a shorter window would bring the bar back, a zoom changes its width in CSS pixels):
within the event the hold gives back what it wrote, measures, and writes it all again, so no frame is drawn in between.
Each measure reads the root's box before its `clientWidth`: read first after the root's overflow changed, Chromium's root
`clientWidth` still leaves out a bar layout has just brought back (Linux, overlay bars, a styled bar). Tested with the
engines' bars drawn (`src/primitives/page-scroll-hold*.test.ts`): Chromium without `--hide-scrollbars` and with
`--enable-features=OverlayScrollbar`; Firefox headed on Linux under `Xvfb` with GTK's overlay bars off (headless Firefox
draws none); a window resized while held, both ways.

**Layout.** The scrolled part reaches the container's inline edges through its padding: the dialog measures the padding
the container is drawn with (two hidden probes inherit it, one side each, observed), so a product that changes
`::part(container)`'s `padding-inline` moves the scrolled part, its dividers and its focus box with it. A row the product
keeps sticky at the foot of its content is its own to clear: `::part(scroll) { scroll-padding-block-end }`.

## `<tanrei-bottom-sheet>`

**Modal.** A native `<dialog>` with `showModal()`, sharing `src/primitives/modal.ts` with the dialog and the modal drawer.
A native `cancel` becomes `close` with `escape` when an Escape key was just pressed and `back` otherwise; the browser's
own close is always cancelled, and should it close the dialog anyway the sheet asks and shows itself again unless the
product closes it. The exit slides from wherever it is drawn (a drag's offset is the appearance's `offset`), kept in the
top layer until it has (`closeModal()`).

**Standard.** The host fills its nearest positioned ancestor (`position: absolute; inset: 0`, letting every press
through): give the parent `position: relative`. It never resizes or pads the content: pad a scrolling content by the
sheet's partial height yourself if it must stay visible.

**Heights and the drag.** The area ends at the on-screen keyboard (`visualViewport`). A drag is followed through the
window and settles by a Web Animation from where it is drawn. A drag on the content first raises the sheet to full, then
scrolls; first scrolls to the top, then lowers the sheet — within one drag for a mouse or pen. For touch the browser
decides who takes a gesture when it begins (`touch-action`: the sheet's below full height, the content's at it), so the
hand-off takes a second gesture there. A drag that asks to close holds for a frame, then slides out if the product closed
it or settles back.

**The handle** is a `<tanrei-handle>` given the sheet's own tokens as the Handle's custom properties; a drag that starts on
it is the sheet's, and the handle keeps the pointer and stays pressed meanwhile. The header's divider uses the shared
style query of `src/primitives/divider-visibility.ts`.

## `<tanrei-handle>`

Its events bubble and are not composed: an element that holds a handle in its shadow root hears them there and says what
they mean in its own events.

**The arc** is an SVG `<circle>` whose geometry is CSS (`cx`, `cy`, `r` from the tokens), drawn a quarter round by
`stroke-dasharray` with round caps: the circle's first quarter runs from its right to its bottom — the bottom-end arc in
LTR — and the other corners and RTL mirror it with `scale()`.

**Out of sight.** Under `@media (hover: hover)` and without `revealed` the line is `opacity: 0` at rest; where the primary
pointer cannot hover the rule does not apply.

**Drag and keys.** A `pointerdown` refuses its `mousedown` (no focus, selection or caret) and captures the pointer;
`touch-action: none`. The capture does not reach into an iframe: an owner that holds one sets `pointer-events: none` on it
between `resizestart` and `resizeend`. The click a drag's release makes is swallowed. The web has no adjustable action for
a custom element: assistive technology that adjusts a separator sends the arrow keys, so HDL-10 is HDL-9 here.

## `<tanrei-resizable-frame>`

**Layout.** `.frame` is a grid whose areas are written per render. The box's width is `--_rsf-w` on the box, so the
content inheriting the name is the frame's alone. The greatest width is measured from the grid's resolved columns (a
ResizeObserver on the room, box, content and handles), and so are the token lengths it counts with, each as the width of
a hidden probe. A narrower room narrows the box and keeps `width`, which comes back when there is room.

**A drag** sets `pointer-events: none` on every slotted `<iframe>`, `<object>` and `<embed>` (and those inside slotted
elements) and puts back each one's own inline value on `resizeend`. Activation and keys move through `AnimatedSize`; a
size set by the product and a drag never move.

## `<tanrei-split-view>`

`.split` is a flex row (a column while vertical) of the start pane, the divider and the end pane, so the focus order is
the start pane's content, the Handle, the end pane's. The primary pane's box is `calc((100% - divider.width) * share /
100)` with the share as `--_spv-share`; the other is `flex: 1 1 0`. The Handle is centred on the divider with `translate:
-50% -50%`, which needs no mirroring, within the host's `isolation: isolate`. The split view sets `aria-controls` on the
Handle to the primary pane's id, and the Handle moves it to its separator by element reference. A drag sets
`pointer-events: none` on slotted `<iframe>`, `<object>` and `<embed>`. Motion is `AnimatedSize` on the primary pane's
box; a folded pane's box is `inert` at once and its content `visibility: hidden` after the fold's duration (a transition
delay).

## `<tanrei-side-sheet>`

The shadow root assigns children by hand (`slotAssignment: 'manual'`): elements without `slot` and text to the default
slot, `slot="actions"` elements to the actions, anything else nowhere.

**Standard.** An `<aside>`: place it beside your `<main>`, not inside it. As the last item of a flex row its width goes to
zero while closed, so the content beside it resizes while the panel slides; only its end side is clipped meanwhile, so a
layer's elevation still shows toward the content.

**Modal.** Never wider than the window less `sys.target.touch`, so a strip of scrim stays pressable. Focus goes to the
dialog itself first, in one move, never to the close button: `openModal()` keeps what is inside every modal surface's
dialog inert while `showModal()` runs, whose focusing steps would otherwise focus the first control for no frame and start
a motion of its state (Chromium ignores `autofocus` on the dialog itself). The `cancel` reason is `src/primitives/sheet.ts`,
shared with the bottom sheet. The click that ends a drag activates nothing.

**The close button** carries no `variant` attribute: the sheet gives it the variant through the Button's group-item
channel (`GROUP_ITEM`).

**Actions** are placed as the dialog places its own (`src/primitives/actions.ts`): each run is assigned to one of three
slots in placed order, so focus and the accessibility tree follow it. A Button without a `variant` draws the sheet's
`actions.variant`; one the product writes wins, and removing it gives the sheet's back. The sheet never answers an action:
its `click` is the product's, which closes the sheet. While the on-screen keyboard covers the bottom (below the
`visualViewport`), the divider and actions sit directly above it and the focused element in the content is scrolled into
the room left. The variant and arrangement tokens are read when the sheet opens and whenever it lays out, not on a system
switch alone.

## `<tanrei-app-bar>`

**Actions that do not fit.** One ResizeObserver measures the top row, the start items, the title (a probe in the top
row's text roles: a large bar keeps the room its collapsed title will need) and each action; actions go out from the end,
skipping `app-bar-overflow="never"` and anything that is not a `<tanrei-button>`. An action that is out carries
`app-bar-out` and is `display: none !important` (a page rule cannot draw it) and keeps its listeners and state. The
decision is made in the microtasks after the bar and its Buttons render, before the first frame; after a decision made in
the observer's callback the observer is laid down until the next frame, so it never reports its own change. The more
button is laid out unseen while no action is out, so its width is known; its menu is filled when it opens, and a row
clicks the action's own button.

**Scrolling.** The bar listens passively to its scrolling element's `scroll`. A connected bar overrides a `scrolled` the
product set on the next scroll. A bar in the document's flow with `position: sticky` moves the content up by its collapse
as well, so it scrolls twice as fast while collapsing: a collapsing bar belongs above a scrolling element
(`scroll-target`) or in a fixed header.

**Layout.** A centred title is centred on the row: the element measures each edge's distance to the title area (a
ResizeObserver on the row and both slots) and pads the nearer side by the difference. The bottom edge is drawn inside the
bar, so it never changes its height. A larger root font size grows the icon-only Buttons; a change of the type dial alone
does not. The bar is not a landmark: wrap it in your own `<header>` if it is the page's banner.

## `<tanrei-navigation-bar>`

**Semantics.** Every destination is a Tab stop, as the links of a navigation region are; no arrow keys, since the tablist
pattern would promise panels.

**A bar of links.** A link without a `value` takes its `href`, so the page's address as the bar's `value` is all that
names the current page. The cell is an `<a href>` through `src/primitives/link.ts`, with `draggable="false"`, because a
sideways drag moves the active indicator. **A link is followed, not selected**: a plain activation fires `change` (or
`reselect`) with `detail.href`, cancelable, before the browser follows, and the bar does not write `value` — the next page
does, or a router in the listener (`event.preventDefault(); router.push(event.detail.href); bar.value =
event.detail.value`). `target="new"` opens a tab and fires nothing; a cell has no room for a mark, so `target-label` says
it. In forced colors the mode draws an unselected link's content in the link color.

**Layout.** One constant ground whichever destination is selected and while the indicator moves. Each cell is the
destination's native element — the whole hit area, the bar's full height, the first and last reaching the bar's edges.
The item container is the same box for every destination, never sized to its content.

**Motion.** One layer of the bar (part `indicator`) slides between item containers at full size; its progress is a
keyframe-less effect on that layer (`tanrei-navigation-bar-slide`), and each frame reads the new item container as it is
then. It never grows or shrinks in width: from or to nothing it fades. The new icon indicator grows from its centre by a
Web Animation on its `inset-inline`. At rest the layer is not drawn: the selected item container is the indicator.

**The drag** is `IndicatorDragController` (`src/primitives/indicator-drag.ts`: Pointer Events followed on the window,
captured once taken; `touch-action: pan-y`), written so that the tabs' row can move onto it. A release on a link is a
plain press on that link: the indicator returns to the destination `value` selects and goes on when the listener sets
`value`. Under m3-like and cupertino the item container is transparent, so nothing is seen moving and the release still
chooses.

**The covered copy.** Each destination draws its icon and label twice; while the indicator moves, the element clips every
covered copy to the bar's layer with `clip-path: inset(… round …)` and cuts the same shape out of the plain copy (`path(
evenodd, …)`), in the same frame, so a destination passed over inverts exactly where covered and nothing is painted twice.
No blend mode is used. Each copy has its own badge (the covered one hidden), so the badge is above both. The selection
logic is shared with the drawer (`src/primitives/destination.ts`).

## `<tanrei-navigation-drawer>`

**Held by an app shell.** A drawer in a `<tanrei-app-shell>`'s navigation region with a filled header renders one `<nav>`
in every presentation (`data-held`) and is never in the top layer: open over the content it stands below the header with
a scrim of its own (a sibling element), keeps no focus inside it and makes nothing inert — the frame does. While open
over the content, closing or moving it carries `data-over`, which the frame's stylesheet reads. Its scrim is taken away at
once as it begins to close (its closed rule starts no transition). The platform's back reaches a modal drawer as its
`<dialog>`'s `cancel`, and the held panel — no dialog — through a `CloseWatcher` made while it is open over the content
and destroyed as it closes, stacked with the page's other close watchers. An Escape nothing took makes a close request
too; Escape in the drawer and on the menu button is taken by their keys, so one that reaches the watcher was typed
elsewhere (a header field) and the drawer stays open and makes its watcher again. It tells the two apart as every modal
surface tells its `cancel` (`closeRequestReason()`): a close request within a second of an Escape is that Escape's. Where
the browser has no `CloseWatcher` it has no back to deliver.

**A site's sidebar.**

- The anchor is in the item's shadow root, so the browser's link behaviours are untouched; Enter follows it, Space does
  not. A client-side router listens for `change`, calls `preventDefault()` and goes to `detail.href`.
- *The selection is shown on arrival*: when the drawer first appears and whenever `value` changes, the selection's row is
  centred in the scroller if it was not wholly in view, by a write to `scrollTop` — never `scrollIntoView()` — without
  motion and without moving focus. The first frame is built in order (groups as `open` says, what `reveal-selected`
  opens, `scroll-offset`, then the selection) without motion (`data-arriving` until it is drawn, the motions taking no
  time), and is run again while the children are still being parsed.
- *The scroll is the drawer's own*: `overscroll-behavior: contain`, `scroll-behavior: auto`, and a wheel listener
  (`containedWheel`, `src/primitives/contained-wheel.ts`) that cancels a wheel turned toward an end the items already
  stand at — Gecko keeps to `contain` only within one wheel transaction, which an event that scrolls nothing does not
  prolong, so 1.5 s later (`mousewheel.transaction.timeout`) it gave the next turns to the page. Keyboard focus on a cell
  not wholly in view scrolls it by the least distance (the drawer undoes the browser's own answer where it differs — one
  centres, one leaves a half-shown cell alone).
- *Nothing is stored*: keeping a long tree where the reader left it is the site's, an inline script after the markup
  that runs before the first frame. `reveal-selected` wins over a group state given back, before or after upgrade: until
  the first frame the group that holds the page is open whatever it is told.

**The header.** The first header button is the menu button while `collapsible`: the drawer sets `ariaExpanded` and
`ariaControlsElements` on its native button. The header comes first in reading and focus order wherever those children
stand; the first header button's width and the main action's height are measured, not restyled.

**One layout for both forms.** Everything inside is laid out for the expanded drawer, and the panel — whose width alone
follows the form — clips it at its end edge, so no icon, header button or main action glyph moves between the forms. While
collapsible every cell has one height in both forms. The default system's values make the collapsed item container the
expanded row cut after its icon, so only its end edge moves; m3-like keeps its column by value.

**A collapsed cell's name** is a plain `<tanrei-tooltip>` (`no-describe`, `aria-hidden`) the cell opens; it answers no
pointer itself (the cell is the one hit target).

**The change of form.** While the host carries `data-form-change`, every color the form recolors moves (the cells inherit
`--_nvd-recolor-*`). A header button is never stretched, reshaped or recolored on the way. Labels fade by a delayed opacity
transition. Focus on what the collapsed form does not draw moves to the menu button.

**Responsive.** The element reads its system's `breakpoint.expanded` and `breakpoint.collapsed` from its computed style
(in rem in the generated CSS) and listens to both with `matchMedia`. The styles read what the drawer is drawn as from state
attributes the element writes (`data-as`, `data-collapsible`, `data-open`, `collapsed`, `presentation`), never from the
props. The presentation is decided on connect, before the first render, so the first frame is right; before upgrade (server
markup, the React wrapper included) there is no shadow root, so no dialog is open and nothing is inert. A width change of
presentation is drawn at once (`data-instant` for two frames), keeps `open`, `standardHidden`, `expanded`, `value` and every
group's `open`, fires no `close` and one `presentationchange`.
An app shell's menu button hides and shows the standard presentation (`menuFromShell`). The element stores nothing: a
product that wants the person's choices remembered keeps what `expandedchange` and `standardhiddenchange` carry.

**Modal.** It slides in from its start edge (`translate`, `@starting-style`). It closes with `closeModal()`: no longer modal
at once, it stays drawn in the top layer, inert, sliding out, until its transitions have finished — no timer, and no
`overlay` transition, which Firefox and WebKit do not run. Its slide begins in the first frame drawn after the task that
opens or closes it. Focus uses `trapFocus()`, `modalLayer.opener()` and `modalLayer.owesFocus` as the date-time picker's.

**A collapsible modal drawer** keeps its column in the host's layout box and, while open, replaces it with the dialog placed
over the column's box (measured when it opens), widening from it; `@starting-style` gives the column's look to its first
frame. It closes with `closeModal()`, `interactive` and naming what it moves besides its place (`moves`): no longer modal
at once, it narrows back in the top layer. While it narrows it takes focus and the pointer, because it is becoming the
column and the element focus returns to (the menu button, usually) is slotted in it.

- **Focus leaves the panel before anything else of the closing update is styled**, once the change of form's motion is in
  force (`data-form-change`), so the focused destination's container recolors over that motion in step with the width —
  in Chromium, where the style was brought up to date while focus left and before that motion was in force, it took the
  state motion and ended before the width did. Focus already where it goes back to does not leave at all.
- **A pointer's press on the menu button moves no focus while the drawer is open** (its `mousedown` default is prevented):
  left to the engine it gave focus to the button (Chromium, Firefox) or the dialog (WebKit) before the click closed it,
  and the focused destination lost its color over the state motion before the narrowing began. Focus goes back once the
  close is under way, with `focusVisible: false`. An engine without that option (Chromium before 145, Safari before 18.4,
  `hasFocusVisibleOption()`) would draw that focus with the indicator, so there the press is not prevented.
- **Opening, a destination that has focus in the column keeps it** (`openModal()`'s `keep`): `showModal()` gives focus to
  the dialog's first focusable element (Chromium) or the dialog (Firefox, WebKit) first, and Chromium brought the style up
  to date before it came back, so the destination and the menu button each began a motion that ended in no time. The
  destination carries `autofocus` while `showModal()` runs, which Chromium takes through slots and shadow roots; Firefox
  and WebKit, which look only in the dialog's own tree, have focus given back in the same task before any style is read.
  That focus out and back is what the standard asks — the dialog focusing steps look among the dialog's descendants, a
  slotted destination is none of them (whatwg/html#9245 and #12649 ask whether they should look through slots) — and
  nothing standard avoids it: a dialog that cannot take focus while shown leaves the steps nothing, and every engine then
  takes focus from the destination. Focus from elsewhere moves once the dialog is drawn: WebKit draws a destination first
  styled in the top layer as it is then, so earlier focus would draw its focused color at once.
- **While it narrows it is exposed as the column**: the dialog takes `role="navigation"` and the label, its own `<nav>`
  `role="none"`, and is not focusable — it cannot be inert (it holds what has focus), and an engine keeps a dialog's role
  where it is given none (Chromium, `role="none"`) but not where it is given another; Chromium still marks the element
  focusable, which no key reaches. Once narrowed, the dialog leaves the top layer and the column takes its place in the
  same frame, drawn as the dialog's last frame was, its items scrolled where the dialog's were.

**Its room over the content, and a column's room.** Over the content the drawer is never nearer than `sys.target.touch`
to the window's end edge, so a strip of scrim is always left to press. The width its parts are laid out at (`--_nvd-w`) is
`min(container.width, the window − where it starts − the start inset − sys.target.touch)`, where it starts being
`--_nvd-from` (measured where it opens). The window is the window's own box — the containing block of what is fixed, where
the panel and its scrim are laid out: `100vw` less what `100vw` counts that the box does not (a scroll bar that takes room,
or the gutter kept for one: `--_nvd-bar`). While over the content, a resize observer of the root element's border box
reads an element fixed across the window and what `100vw` resolves to in the same instant (`windowBox()`, as the scroll
hold reads it) and writes their difference on the host where it changed; until then, and without script, it is none.

- Not `100vw` alone: it counts a classic bar, or the gutter the scroll hold keeps (Chromium on Linux and Windows), as the
  window's, and the rows were laid out that much wider than the panel and cut at their ends.
- Not the root's `clientWidth`: Chromium does not narrow it by the gutter its scroll hold keeps, so a drawer measured
  while the scroll was held laid its rows out a bar's width too wide.
- **The window's width itself is never written**: every element of the drawer inherits what its host holds, and in WebKit
  a name written there restyles each of them with the whole token set it inherits. On a page of 12,600 elements whose
  modal drawer holds 1,970 (90 rows), eight widths took 1.25 s in WebKit with the width written and 0.98 s with `100vw`
  (0.78 s with the rows held still); in Chromium 0.54 s and 0.47 s. What the drawer writes on its host, dialog or panel
  goes through `writeCounted()` (`src/set-tokens.ts`), so the number of custom properties changes with each write.
- A custom property cannot hold a percentage of the window for parts in other boxes, so the panel itself (`position:
  fixed`) is also held to `100%` of its containing block less the same, so the strip stays whole whatever the rows are
  laid out at. The slide is `translate` by the panel's own width.
- In a parent narrower than its column the collapsed form is the room's width: a standard panel is held by
  `max-inline-size: 100%` (not while it slides) — `max-inline-size`, not transitioned, rather than `inline-size:
  min(…, 100%)`, because the hold is put on when the slide in ends, and a change of `inline-size` there would begin a
  motion at rest. Through a change of form the room is not read at rest (`room()`); as it ends it is read again
  (`endWithMotion`'s `before`, `syncResize()`) and the expanded drawer laid out at it before the hold comes off —
  without that, a drawer unfolding in such a parent was drawn at its asked width, anchored at its end and cut at its
  start, where its icons are. The dialog widens from the column as drawn (`--_column-drawn`).

**Groups.** Items are revealed by a `grid-template-rows` transition.

**A change of direction is drawn at once (NVD-50).** The one value a transition would run is an open group's start
chevron, which turns the other way in RTL to point down; so the drawer hears a `dir` changed in a root it is in (a
MutationObserver of that attribute in its own root and each shadow root's host's, in a microtask of the changing task,
before any style is computed) and computes the chevrons' style for the new direction with their `rotate` transition off.
The turn is keyed on the glyph's mirror mark (`MIRRORED_GLYPH`, `src/styles/icons.ts`), not `:dir(rtl)` alone: under an
icon set that does not mark `chevron_right` the chevron is drawn unmirrored and keeps the LTR turn.

**Selection** changes the item containers' colors in place: nothing grows, shrinks or slides.

## `<tanrei-segmented-button>`

**Semantics.** In the multiple form the row is a `role="list"` of the segments' hosts, because a button has no position
of its own. Not form-associated: copy `value` into a hidden input to post it. `ElementInternals` holds two custom states,
`:state(selected)` and `:state(focus-visible)`, which only lift the segment in the set's stacking order.

**Layout.** Equal columns `minmax(<target>, 1fr)`, each the widest segment's content measured as if selected through a
hidden sizer (the leading glyph, the gap, the label), so selecting never changes a width. The outline is the set's
`::after`, over the segments; each divider is drawn in the column gap, outside its button, so no state or opacity reaches
it. The set measures `check.size` with a hidden probe watched by a ResizeObserver (so a system switch is seen): at 0 no
check is drawn and no room kept. The leading glyph's column opens `0fr ↔ 1fr`, so the content re-centres; a missing check
glyph keeps its measured room, so no width changes when the font arrives.

## `<tanrei-button-group>`

**Order.** The children are **not moved in your DOM**: one slot per child in placed order, assigned by hand
(`slotAssignment: 'manual'`), so focus and the accessibility tree — which walk the flat tree — follow the placed order, and
CSS `order` is not used. A `MutationObserver` re-places them when a flag changes; the runs are `ActionPlacement`
(`src/primitives/actions.ts`), shared with the dialog and the side sheet.

**What a connected group gives its items** is CSS custom properties on the slotted children by the slot's place, read by
the Button on its container — an internal contract between Tanrei elements, not a styling API — and its place through
`GroupItemController` (`src/primitives/group-item.ts`; the group tells it, and it asks its parent on connect), which lets
the label wrap, caps the hit area and lets an icon-only item fill a share. Each radius is held to half the item's measured
height by the item (a pill's 9999 px radius beside a small inner radius would otherwise scale every corner of the box down
together). A joined item's corners never transition.

**The divider** is an empty `::part(divider)` element between two slots whose `::before` and `::after` are the line in its
two colors, the seam showing one or neither by opacity. A seam carries a line only while the two items **rest on the same
fill**: the group reads each item's resting container color from the cascade, resolves it in a hidden probe and compares
(`data-line`); the comparison is of resting, enabled looks, so hover, focus, press and disabling move no line. A seam the
placement or form changed stands still for that change (`.still`, two frames). A hairline centred on a whole-pixel seam is
drawn on the pixel after it.

**No outline and no ring along a seam.** A ring cannot leave one side out, so under a divider the item's container draws
only its fill and ends at the seam: two touching fills are neighbouring boxes an engine snaps to the same device pixel, so
no translucent fill is painted twice. The outline and elevation are the container's `::after`, a box reaching
`sys.space.space50` past each seam and cut there with `clip: rect()`, so the row's outline is one line through every seam.
The cut is a rectangle, which engines snap as they snap a box; a `clip-path` is antialiased where layout puts it
(Chromium) or rounded on its own (Firefox, WebKit), and two meeting at one seam overlap or leave a line. `rect()` counts
from the top-left corner in lengths, so the item measures its container (`--_box-width`, `--_box-height`). A keyboard-
focused item's `::after` is the ring, drawing its shadows whole over its neighbours. Not exact: at a fractional device
pixel ratio the edge between neighbouring boxes is antialiased or rounded, and an elevation's blur is cut where two items
meet.

**Differences.** The baselines are drawn under the harness's fine pointer, where the other platforms draw the touch
width. Corner smoothing is one amount per box on the web: an end item whose outer corner is a pill is drawn at smoothing 0
whole, its inner corners circular under gap.

## `<tanrei-stepper>` and `<tanrei-stepper-step>`

The compact form's threshold is measured with a ResizeObserver against a probe of `step.min-width`; in it the steps are
assigned to no slot. When a step's container changes element (a button becomes plain when the step becomes current), the
old colors are carried over and run out with the Web Animations API.

## `<tanrei-search>`, `<tanrei-search-suggestion>`, `<tanrei-search-result>` and `<tanrei-search-result-group>`

`<tanrei-search-suggestion>` is data, as an `<option>` in a `<datalist>`: the search draws the rows in its shadow root, in
the same tree as the input its `aria-activedescendant` points from. `element.focus()` goes to the input it belongs to now
(the header's while a modal view is open), so the product's content in the view can give focus back when it removes the
element that held it, without reaching into the shadow root.

**Closing.** Docked, a press outside **also reaches the element under it** (capture phase, nothing prevented). The docked
view does not listen for the platform's close request, as the menu does not.

**The docked view** is a manual popover placed by script, as the menu's, within the visual viewport. Focus stays in the
input the whole time: a press on the view or a suggestion is prevented from taking it.

**The full-screen view** is a `<dialog>` opened with `showModal()` and closed with `closeModal()`. Its header sits inside
`env(safe-area-inset-*)`, which needs `viewport-fit=cover`.

**First frames.** Every view opens on the first frame of its rows, so the search marks it, and each result and result
group (their rows are in their own shadow roots), with `data-first-frames`, under which nothing inside starts a
transition, until settling ends (`afterTwoFrames()`). The row made current as it opens is decided once focus is in the
input, so unmarked it faded into the focused state after the view was first styled.

**Keyboard.** A suggestion an arrow key reaches is written into the input element — `value` is not set and `input` is not
fired — and the typed value is written back on the query row, a result, a close or a blur.

**Inline completion.** Only after an insertion at the end (`inputType` `insertText` or `insertCompositionText`): the rest
of the first matching suggestion is written after the value and selected backwards, so the caret stands before it.
Backspace or Delete takes it away with the key prevented (no `input` fires); a cut of the selected completion, which
changes no value, has its `input` stopped in the shadow root. Accepting fires `input` with `insertReplacementText`.

**On an on-screen keyboard** nothing is made active or current by itself, so its Search or Go key submits the text as
typed. The search records the `pointerType` of the last press inside it (a capturing `pointerdown` on the host), reads it
when the input takes focus, and forgets it a frame after that press's `click` or when focus leaves, so focus by Tab is the
keyboard's; a press on the focused input decides again, and an arrow key, Home or End (which an on-screen keyboard lacks)
bring automatic selection back. Not `(pointer: coarse)`: it describes the primary pointer, fine on a laptop with a touch
screen and coarse on a tablet with a keyboard. Not the VirtualKeyboard API, which only Chromium has.

**Semantics.** The input is named by `label`, never the placeholder. The query row's `aria-activedescendant` is set 500 ms
after it became active, from a timer each edit restarts and that takes the name away meanwhile
(`primitives/paused-announcement.ts`), so a screen reader reads the character typed first and then what Enter takes. Each
option's id is its suggestion element's own (`option-<n>` from a counter), never its place in the list, so replaced
suggestions are new options to name and a moved element keeps its id. The full-screen header input is a combobox too, so
the active suggestion is announced there as well.

**The bar's trailing buttons** are spaced by elements of the search's own trailing box (`src/primitives/kept-length.ts`),
which writes none of the row's lengths on the product's buttons, so a page's reset leaves it. The box reads its buttons
itself, as it lays them out — its slot flattened, so Buttons a product's slot forwards are spaced too, and an element of
`display: contents` opened — text among them takes a cell of its own, and a MutationObserver (made only while it keeps
spaces, so the number input's steppers pay nothing) re-reads it when content changes without a `slotchange`. The first
Button with no clear button before it carries the cap toward the input as an inline `--tanrei-target-cap-start` the search
writes and takes off, since `::slotted()` matches neither a forwarded Button nor one a `display: contents` element holds.
The bar's edge is a border inside it; a pointer over a row never makes it active.

### A site search (SRC-35…51)

**The trigger.** For `bar="icon"` the search writes `aria-haspopup` and `aria-expanded` on the Button's native button. A
trigger opens a **modal** view; the input and the value are in the view's header only.

**The shortcut.** `bind-shortcut` adds **one `keydown` listener on `window`** (bubble phase, so a press something else
cancelled is left alone), removed when disconnected, disabled or unbound. `mod` is read in the convention the hint is
written in. A chord without mod, ctrl or alt is ignored while focus is in a text field, select or editable content. Of two
searches naming one chord the one shown first keeps it; the other is reported and takes it when the first goes.

**The dialog view.** A press on its `::backdrop` closes it **and reaches nothing under it** (the page is inert). Its header
starts with the back button, so a person with neither Escape nor a pointer can leave.

**Results.** A result's link is its own `<a href>`, kept as its **first child in the light DOM**, slotted across the whole
row and drawn as nothing — `all: unset`, absolute inset 0, `z-index: -1`, set through the CSSOM as important, so a page's
rules for anchors neither move nor paint it. It lies under the row's icon and text, which take no pointer and are
positioned at no level of their own (axe puts an element of any level, a negative one too, above a text that has none), so
for axe's `color-contrast` nothing covers the text. The row is its own stacking context (`isolation: isolate`), and its
own text is hidden, so the link is the one node said. The link is in the document, not the result's shadow root, so the
input can name it as its active descendant by element reflection (`ariaActiveDescendantElement`): an id cannot cross a
shadow root, and reflection reaches out into the document, never into another shadow root. Content that replaces every
child (a framework setting `textContent`) takes the link with it, and the element makes it again. The excerpt is the
element's child content (`<mark>` around matches, `::slotted(mark)`); putting an engine's HTML there is the product's act.
The group assigns its slots by hand, so a `slot` attribute on its children is not read; the search gives results
`slot="result"` to place them after the status row. A result holds no listener: the search answers every row from its own
four on the host, so a hundred results add none.

**Opening in a new tab.** Enter with Command (Apple) or Control opens the current result through `window.open` with
`noopener` (Shift: a `popup`, the only window a page can ask for): a click dispatched with the modifiers would do it in
Chromium and Firefox, but WebKit follows such a click in place whatever its modifiers.

**Differences.** The suggestions are options of a listbox the input controls, where the other platforms expose buttons
with their position.

## `<tanrei-slider>`

**Semantics.** Each handle is a `role="slider"` element in the shadow root — not `<input type="range">` (one handle, no gap,
no dots, and parts no two engines style alike) and not `ElementInternals`.

**Touch.** The handle moves once the press has travelled 8 px along the track (Android's touch slop: the web does not
expose the platform's), or when a press that did not move ends; `touch-action: pan-y` (`pan-x` vertical), so a press that
travels across the track scrolls the page.

**Geometry.** A vertical slider is `inline-block` with `block-size: 100%`: give it a height. Each piece's dots lie along
the whole travel and are clipped to the piece (`clip-path: inset()` in the same percentages), so a dot is drawn only on its
piece, in its color.

**The handle's outline** is its `::before` (a border at `inset: 0`, `box-sizing: border-box`), not the handle's own border,
because the focus ring's `::after` is placed from the handle's padding box. The fill stops a quarter of the outline's width
inside the edge (`padding`, `background-clip: content-box`): a fill reaching the edge is antialiased together with the
outline and shows through its soft outer edge as a light seam across the active track.

**Hover** is `data-hovered` on the handle a fine pointer would move; one `PressController` per handle.

**Differences.** Assistive technology adjusts an ARIA slider through the arrow keys the browser dispatches, so SLD-4 is
SLD-3's path and a value cannot be set directly. The value indicator is not in the top layer: an ancestor with `overflow:
hidden` clips it, and a later positioned sibling with a `z-index` above 1 covers it. It is shifted along the axis to stay in
the window, measured from the handle's settled place.

## `<tanrei-button-with-menu>`

**Two halves**, each a native `<button>` that is its own container and draws only its own state. The corners go through
the connected group item's primitives (`GroupItemController`, `groupItemStyles()`), which also hold a pill's corners to half
the measured height. Under divider the seam is drawn as the button group's (an empty `::part(divider)`, each half's outline
and elevation an `::after` cut at the seam). Under gap the elevation is read as its `-inset-ring` companion, so the two
rings never meet in the gap — an elevation overridden by hand needs its companion overridden too (see "Elevation").

**Targets.** Toward the other half a hit area stops at the middle of the gap or the seam (`neighbourTarget()`), and reaches
outward what it cannot reach inward: at medium a narrow trailing half reaches 12 past its end edge for a coarse pointer,
so leave that much room beside it.

**Open.** The menu is a `<tanrei-menu>` in the shadow root, placed against the whole row with the trailing half as its
anchor; each `slot="menu"` child is forwarded through a slot of its own (`slotAssignment: 'manual'`). The empty-slot report
waits until the children have settled, and is made again each time it becomes empty, never on every render.

**Semantics.** No element of their own around the two buttons. In a toolbar the toolbar tells the button with menu which
half is its Tab stop through an internal channel.

**Differences.** Item clicks do not reach listeners above the button with menu: listen on the item. In React the generated
`MenuItem`, `MenuCheckboxItem` and `MenuRadioItem` attach `onClick` as a listener on the element, so it fires inside a
`ButtonWithMenu`, and `ButtonWithMenu`'s own `onClick` stays the leading half's. An `open` fixture shows the open form with
no menu, since a fixture cannot fill the menu slot.

## What the system does not have: `setAvailabilityMode()`, `unavailableUses()`

`setAvailabilityMode('error')` in a product's test setup, before the first element connects, then
`expect(unavailableUses()).toEqual([])`. The mode and the record are kept under a registered symbol, as the words are, so
`@tanrei/web/availability` imported beside the bundle shares them (the harness's `setAvailabilityMode(page, …)` does
this). Uses are recorded in either mode; a production build records nothing.

## The product's words: `setWords()`

**No element has words of its own**: a word is the instance's attribute, else the product's set for the nearest `lang`,
else the document's set, else — for locale data only — the browser's, else nothing. **The English word pack**
(`@tanrei/web/words/en`, generated from `specs/words/en.json`) is one set the product may choose; nothing imports it on a
product's behalf — not the entry, a component, the harness or a fixture. `setWords()` makes connected elements draw again
with one notification and writes no attribute or style. It is not a translation system: no plurals, no interpolation, no
fallback between languages beyond a region's tag reading its language's set. Stylesheet-only components (link, steps,
prose) have no element to read words: theirs are the product's markup, and the link's script reads `externalLabel`.

**Building a component** (`src/primitives/words.ts`): `new WordsController(this)`, `this.words.get(key, own)` where it
renders, and — only where the part that needs the word is drawn, and only after `get()` found nothing —
`this.words.missing(key, …)` or `this.words.lacks(key, own)`. Only an element that stands in the page records a missing
word: one that is out of it may no longer be under the `lang` its words were given for, so what it does not find is asked
again when it is placed. A script without elements uses `wordFor(element, key, own)` and `watchWords(listener)`. Never
list a key by hand, never write a word into `src/` (`src/primitives/words.test.ts` looks for the defaults the specs lost).
The message of a required control left empty is the browser's (`missingValueMessage()`,
`src/primitives/missing-value.ts`).

## Building a component: the primitives

**Read with the others, never in your own turn.** An element updates in a microtask of its own, after writing its own
shadow tree: a box or a computed style read there has the browser style and lay out the page once for that element, and
fifty elements pay fifty times (a product that writes anything wide afterwards in the same script pays for its whole page
twice). So a first measurement is left to an observer that reports after the frame's layout — one for the page where it
can be (`GlyphDrawnController` with `firstInFrame`, `KeptLengths`, the tabs' rows) — or collected for the turn and taken
in one microtask that reads every host before it writes any; a direction is asked with `:dir()` (`DirectionController`).
A read an observer cannot report (a scroll position, a computed style, a box after the element's own change) whose answer
the first painted frame must show is asked of the frame's read phase, `readInPhase(owner, read)`
(`src/primitives/read-phase.ts`): after the frame's layout and before its paint, every read first and then the writes they
return (its moment is the report of the page's first resize observer, `first-observer.ts`). It is a frame later than the
turn: not for what a script waiting on `updateComplete` must find, nor for a read the element's first style must follow.
`src/primitives/read-phase.test.ts` and `src/primitives/passes.test.ts` count the forced passes; a component that
measures gets a line there.

**Write nothing in a resize observer's report.** A frame reports a box that changed size only if it lies deeper than
every box reported before it in that frame; a write that changes the size of a box already reported, or one above it,
leaves it undelivered, and the browser raises "ResizeObserver loop completed with undelivered notifications" wherever
nothing above changes size (a box of fixed size). Prefer a layout the browser keeps itself (`field-sizing: content`,
`AutoHeight`, `flex-wrap`), and make it give the size the written one gave: Chromium lays a line out as tall as its line
height rounded to the layout unit (1/64 px) but a length cut down to it, so a text area sized by its text was 44 px where
two lines as a length are 43.984 (cupertino's 17 px × 1.2941), and what lay below moved; the text input rounds back to
whole lines (`calc-size()` where available). Where script must decide in the report, watch what the decision reads, never
what it changes, on a box above everything it changes (the chat composer watches a zero-height child `.width` of its
capsule, not the capsule), and observe each part once (an element observed again is reported again as a new box). Where
neither is possible, the report only asks the read phase, whose observer watches the root, so its writes are reported in
the same frame — the frame after the change then draws the old state, a visible jump: say which part in the code. Ask the
read phase when the element first observes too. `src/resize-loop.test.ts` changes every measuring component's width in a
box of fixed size and expects each change drawn whole in its own frame; the snackbar and the popover, which still lay out
in the report what changes the boxes they watch, are marked there as known to fail.

**The primitives** (`src/primitives/`, `src/styles/shape.ts`, `src/styles/icons.ts`, `src/styles/motion.ts`) each carry
their own selectors and the component's own `--tanrei-comp-<name>-*` tokens, and know nothing of which component uses
them. Each module's header comment is its contract; this is where to look:

- States and press: `stateRules()`, `PressController` + `pressHold()`, `rippleStyles()`, `conditionStates()` and
  `SelectionController` (`selection.ts`), `itemRowStyles()` (`item-row.ts`), `afterClick()`.
- Focus: `focusRing()` (`inside`, `within`, `color`), `focusGlow()`, `focusGlowEnds()`, `focusRingBox()`,
  `OUTSIDE_FOCUS_ORDER` (`focus-order.ts`), `focusedAtFirst()` (`autofocus.ts`), `RovingKeys` (`roving.ts`),
  `labelBegins` (`filter.ts`), overlay focus (`overlay-focus.ts`).
- Targets and shape: `minimumTarget()`, `neighbourTarget()` / `rowTargets()` / `TARGET_CAPS` (`target.ts`; the cap names
  are public, BTN-5), `cornerRadius()` and `shape`, `hiddenHost` (`hidden.ts`, composed last by every element),
  `drawnAsNoElement()` (`no-element.ts`).
- Glyphs: `iconGlyph()`, `GlyphDrawnController` (`glyph.ts`), `GlyphMirrorController` / `MirrorWordController`
  (`glyph-mirror.ts`), `FacesWatch` (`faces.ts`), `arcStyles`, `busy.ts`.
- Overlays: `placement.ts`, `AnchoredSurfaceController` (`anchored.ts`), `arrow.ts`, `DismissController` /
  `registerOverlay()` (`dismiss.ts`), `FollowController` (`follow.ts`), `modalLayer` / `trapFocus()` / `holdPageScroll()`
  (`modal.ts`), `openModal()` / `closeModal()` (`modal-exit.ts`), `containedWheel` (`contained-wheel.ts`; never on a box
  as large as the page, since a listener that can cancel makes every wheel over it wait for script).
- Motion: `appearStyles()` / `AppearController`, `AnimatedSize`, `startFromNextFrame()` / `statesFromNextFrame()`,
  `playFromThisFrame()` (every held motion is played on through it, never `play()`), `holdStillPointer()`, `Settle`
  (`motion.ts`); `reducedMotion()` (`src/styles/motion.ts`).
- Element base, words and reports: `TanreiElement` / `TanreiLightElement` (`element.ts`), `report()` (guarded by
  `DEBUG`), `AvailabilityController`, `OpenAxesController`, `WordsController`, `hostAria()`, `delegatesAria()` /
  `holdsProductName()` / `nameHost()` (`delegated-aria.ts`).
- Light-DOM sheets: `adoptUnlessDrawn()` / `adopt()` (`sheets.ts`; add your element and mark to `test/light-dom.ts`).
- Forms and fields: `FieldControlController` / `FieldProviderController` (`field.ts`), `field-frame.ts`,
  `field-group-frame.ts`, `option-list.ts`, `field-trigger.ts`, `labelLines()`, `FormSays` / `formOf()`,
  `pressDefaultButton()` (`default-button.ts`), `waitsWhileFocused()` / `disabledWaitsWhileFocused()` / `FocusedStop`,
  `isDisabledControl()` (`form-disabled.ts`), `NativeTextController` (`native-text.ts`), `CompositionEnd`
  (`composition-end.ts`), `parseValues()` (`values.ts`), `findInteractive()` (`interactive.ts`).
- Groups and rows: `GroupItemController` / `groupItemStyles()` (`group-item.ts`), `separation.ts`, `ActionPlacement`
  (`actions.ts`), `LinkController` (`link.ts`), `DestinationsController` (`destination.ts`), composed elements
  (`composed.ts`, `forward.ts`), the file-item channel (`file-item-holder.ts`, `file-format.ts`).

The box that draws the ring and holds the ripple is a positioning container with `isolation: isolate`; its `::before` is
the target and its `::after` the ring. `button.styles.ts` and `button.ts` are the reference.

### Debug builds: `DEBUG`

The web has no debug build of its own: the product's bundler decides, by `process.env.NODE_ENV`. Everything a debug
build tells is guarded by the constant `DEBUG` (`src/primitives/debug.ts`) where it starts, never by a call, so a
production bundle leaves out the message with the code that makes it:

- `if (DEBUG && <condition>) report(…)`; a missing word is `this.words.missing(key, DEBUG && { id, effect })` (the key is
  recorded in every build); a condition that records something is evaluated before the guard.
- Debug-only code after other work in a function is written inside `if (DEBUG) { … }`, never after `if (!DEBUG) return;`:
  esbuild counts what follows an early return as used (it learns the return is taken only after reading the rest), so
  the call keeps `report()` and all it uses.

How the constant reaches each build: `debug.ts` reads `process` in a try, so without a bundler it is a value at run time
(true where there is no `process`; `dist/tanrei.bundle.js` is a development bundle). A bundler cannot drop what a constant
imported from another module guards: esbuild puts it in place only after deciding what code is used, so the guarded call
folds away while everything it uses stays (0.4 kB gzip an element, 4 kB of `@tanrei/web/all`). So a browser bundler never
reads `debug.ts`: beside every compiled module that imports `DEBUG`, and every element's module, the build writes its
**bundled form**, `dist/bundled/<path>` (`scripts/bundled-forms.js`), with the constant written as the bare
`(process.env.NODE_ENV !== 'production')`, which the bundler replaces while it reads the module. Its relative imports
name the forms, and it keeps its module's file name, so chunks are named alike. The bundler takes it by the `browser`
field (a module another imports) and the `browser` condition of `exports` (a module a product names); `sideEffects` names
each form. A tool that reads `browser` and defines nothing would leave `process` unguarded; esbuild, webpack, Vite and
Parcel define it. A bundler that reads neither (Rollup without `@rollup/plugin-node-resolve`'s `browser: true`) keeps
every report in the bundle, making none in production.

## Icons

Optical size is the box's, clamped to `sys.icon.optical-size.min/max`, written into `font-variation-settings` by hand:
`font-optical-sizing: auto` alone is not drawn everywhere (WebKit on Linux draws the default `opsz`, 24, at every size).
The box size becomes a number through `tan(atan2(<length>, 1px))`, never `calc(<length> / 1px)` — where that is missing
(Firefox) the whole declaration, fill and weight included, would be dropped — and only under `@supports` for that
arithmetic. A selected icon switches **both** family and fill: a variable font uses the `FILL` axis, a static set has two
families.

**`data-icon`.** `<span class="tanrei-icon" data-icon="folder"></span>` draws the glyph as the element's `::before` (a
ligature forms in generated content) with an empty alternative (`content: attr(data-icon) / ''`), so the name is in none
of the page's text — not `textContent`, what people copy, or the accessible name around it. The empty alternative is read
from Chrome and Edge 77, Firefox 128 and Safari 17.4; an engine before that (Firefox 126 and 127 are inside the package's
floor) puts the name in the accessible name, so `aria-hidden="true"` stays the rule for a glyph whose text beside it says
the same.

### Right to left: which glyphs mirror

Which names mirror is a fact about the icon set, shipped as data (`tokens/icon-sets/<id>.icon-set.json`, emitted as
`src/generated/icon-sets.ts`). The active set is the one of the system around the glyph; for a system Tanrei does not
ship, the set whose `families` hold the glyph's first font family, and where none describes it nothing mirrors.

- A component's own glyph, or one in its icon slot: the component marks it (`data-tanrei-mirrored`), and its styles mirror
  under `:dir(rtl)`.
- A bare `.tanrei-icon`: the observer `@tanrei/web` installs (`import '@tanrei/web/icons'` is that script alone). It cannot
  see into a shadow root, so an element of the package connected in a product's shadow root tells it
  (`src/primitives/host-roots.ts`) and that root is observed while one is there (`observeIconsWhereUsed()`);
  `observeIcons(root)` does the same for a root that holds none.
- No script at all: write `data-mirror="always"` on each glyph that shows a direction. An `<svg>` or `<img>` is never
  mirrored for you.
- A glyph a light-DOM stylesheet draws as generated content can carry no mark, so `GeneratedGlyphMirror` asks the set for
  the stylesheet's family and the element writes the answer on itself (`data-tanrei-chevron-unmirrored`).
- A glyph a component draws from a name the product gave: `data-mirror` on the element that names it decides, and the
  component writes it on each box (`MirrorWordController`).

A change of `dir` is followed by CSS alone; a changed name, `data-mirror` and a system switched on the root by script. Not
followed: `data-tanrei-system` changed on an element other than the root at run time, and a glyph given as a bare text
node in a slot.

## Text styles (`text.css`, `prose.css`)

A role has no composite `-font`: a custom property is resolved where it is declared, and the tokens are declared on the
root, so a composite would be the root's whatever an element set below it. Every component and stylesheet composes the
longhands into `font` where the text is drawn (`src/styles/type.ts`), so one longhand set on one instance changes that
part and nothing else.

**Prose.** `--tanrei-prose-scroll-offset` is the height a page keeps fixed at the top, so a heading navigated to keeps
its space. A task item's checkbox is drawn as a glyph **where `icons.css` is loaded**, the browser's box otherwise. Prose
sets **no text color**: it reads on whatever surface it is put. A picture in a paragraph is as wide as the paragraph may
be: put it in a `figure` to let it take the prose's width. A renderer that writes a task item's checkbox without a name
leaves it unnamed: give it an `aria-label`. Without `text-wrap: balance / pretty` lines wrap as usual; without the `lh`
unit (Firefox before 120) a task mark stands at the top of its line.

**What it costs, and what that asks of you.** A long page of prose styles in a few times the time it takes without it,
and a component that writes an attribute restyles itself and not the page (`src/styles/prose.perf.test.ts`, Chromium:
12,000 elements with 300 islands, 51 ms against 13 ms; 0.03 ms a write; a write inside a table of 2,400 elements restyles
3 of them).

- *What is prose's own is an inherited value read by a style query*: `--_prose-own` is 1 on `.tanrei-prose` and 0 on an
  island, and every element rule stands in `@container style(--_prose-own: 1)`. So prose needs **style container
  queries**; a browser without them draws the container's text style and no element rule, and there is no script
  fallback.
- *A pseudo-element asks its own element*: a list item or anchor ITSELF marked `tanrei-not-prose` is still spaced as
  prose's block, but its marker, task glyph and link mark are not drawn. Mark a wrapper around it instead.
- *A heading's wrapper is named* (`tanrei-prose-heading`): telling a bare `<div><h2>` wrapper apart would need `:has()` on
  any element, and that one selector made each attribute a component wrote restyle a tenth of a long page — or the whole
  document beside a product's own `:has()` rules.
- *`:has()` is asked of the element a rule styles*: whether a list holds an item of several blocks is asked of the list
  and handed to its items as a value; a block after a paragraph is said from the block's side (`li > p ~ *`). A browser
  keeps an element it asked as one whose subtree it restyles when something inside changes, and restyles it WHOLE where
  any rule of the page of that shape styles an element it cannot name — the product's rules count with Tanrei's. If a
  table, list or section of yours is slow to style while components inside it are defined, look for `X:has(…) > …` and
  `X:has(…) Y` in your own CSS, and for a `:has()` on the root: `:root:has(.menu-open)` is asked again of the whole
  document whenever anything any `:has()` asks about changes. A class on the root set by the script costs nothing.

A heading's wrapper, a task item and the notes' section are `position: relative`, so a scroll box the prose stands in cuts
their anchor, glyph and hidden label (against nothing they would widen the page). Every rule is `:where()` in
`@layer tanrei.components`: one class of the product's wins. The islands (every Tanrei tag) are written by the build from
`custom-elements.json`. A role a preset adds has no utility class.

## `<tanrei-table>` (`table.css`)

**Its form: an element with no shadow root around the product's own native `<table>`**, which stays in the document and is
never given another `display`, so its semantics, copy and paste as a table and a screen reader's table navigation are the
browser's. One stylesheet draws everything before and without script; the element adds the same sheet to the root it is
connected to, a moment later, so load the stylesheet where the first frame must be right.

**Columns by position, no cell written to.** The element writes the positions of aligned or unwrapped columns on itself
(`data-columns-end="2 3"`, `-center`, `-nowrap`), which the stylesheet holds rules for up to 16 positions: a table of
hundreds of rows costs what its header row costs, and **no rule is added to the page** — a rule added from script has the
browser build every rule of the page again (in WebKit about a quarter of a second on a long page, each time). Only a table
of more than 16 columns adds, once per page, the rules beyond. Those are the stylesheet's last rules in its layer, and the
ones beyond 16 are in no layer, so they win over a copy of the stylesheet loaded into a product's own later layer (which
says `text-align: start` of every cell). A server may write the same attributes (and `data-columns`); an attribute that
already says the same is not written again. What the element writes, it writes once for every table of the page that
changed in that task: one layout read, then the writes. One scroll listener and one mutation observer per table, one size
observer for every table of the page, one `dir` observer per root; nothing per row, nothing at rest.

### Sorting, no rows, the status line

The sort marks are icon-set glyphs, drawn only where `icons.css` is loaded. A sortable header's button covers the cell by
its `::before` (the cell keeps its paddings). The table **never sorts**; keyboard focus comes back to the button of the
same column where the product replaced the header row. A server-ordered table uses an anchor: `sort` is emitted before
the browser follows it and is cancelable. The empty row's content is kept in view while columns scroll sideways — said of
the element the cell holds, so text written straight into the cell scrolls with the columns. The status paragraph must
stay in the page while empty (it takes no room), so the next text is announced. **Without script** the marks, states
(the pressed overlay held for press-hold through the shared unregistered-name technique), the empty content and the status
line are drawn and an anchor works; the event and the corrections are what is absent.

### Rows that are chosen, a loading body

- **The table holds the selection row by row**: `data-selected` on each `<tr>`, no list of values on the element, so rows
  given again in another order stay as they were. A write of `data-selected` by the product checks the checkbox and
  emits nothing.
- **A press anywhere on a choosable row is its checkbox's**, decided a task after the click, so the product's handler is
  heard first and may `preventDefault()`. It yields to what answers a press itself, a move past 8 px, a release that ends
  a text selection, modifier keys and a double click's second click. `ripple` has no one box across a row's cells, so it
  is drawn as `overlay`.
- **It is still a table**: no role replaced, no `aria-selected`, no cell-to-cell keys; each checkbox is a Tab stop. Forced
  colors leave only the checkbox's state.
- **Loading** draws what it is given (the old rows, or placeholder rows): nothing is dimmed, spun or disabled. A
  placeholder row with the Skeleton's class needs no `<tanrei-skeleton>` around it: the table's busy state is the one
  wait that is said.
- **Without script**, native checkboxes draw their row as chosen while `checked` and work in a form. With a kept first
  column the element measures where the selection column ends (`data-selection-kept`, `--_table-selection-size`).
- **`selectionchange` is also the browser's name** for a text selection change, which bubbles from a text field in a cell:
  the table's is a `CustomEvent` with `detail.values`, the browser's a plain `Event`.
- The Checkbox's container (40) is taller than a small row (36); what it draws beyond is cut at the row's edges.
- **A tonal tag and tonal inline code lose their own fill on a chosen row in the default system**: their containers are
  within 1.15:1 of `secondary-container` in all six schemes; a tag in a table whose rows are chosen reads best outlined.

**Markdown.** A renderer writes a bare `<table>`. Wrap it at build time — Tanrei does not move your content at run time:

```js
import { visit, SKIP } from 'unist-util-visit';
export function rehypeTanreiTable() {
  return (tree) =>
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'table' || parent?.tagName === 'tanrei-table') return;
      parent.children[index] = { type: 'element', tagName: 'tanrei-table', properties: {}, children: [node] };
      return SKIP;
    });
}
```

Good to know:

- **The box takes its width from its layout, never its table**: it is a size container (so the caption can be as wide as
  the box). In a parent that shrinks to its content, give it a width. It is the containing block of a `position: fixed`
  element inside a cell.
- **The table needs its sections** (`<thead>`, `<tbody>`, `<tfoot>`): rules reach rows and cells by child selectors only,
  so a table inside a cell is not drawn.
- A table on another surface that keeps its header or first column sets `--tanrei-comp-table-sticky-container-color`.
- A size taken from a container is the custom state `size-<name>`; a size a system adds is written as private custom
  properties falling back to `medium`'s.
- **`:has()` is asked of the table for itself only**, so a table of live components costs each its own restyle, not the
  table's.
- **With a first column kept in view, the rows draw the lines between them** — each row's `::before`, absolutely placed
  in the positioned `<table>` and drawn up into the row above, over the kept cells. A kept cell is a sticky box, and
  Chromium places one on whole pixels by a rounding it does not redo when the table moves by a fraction of a pixel, so a
  line the kept cell drew broke the row's line there. A row's `::before` and a kept cell's `::after` are the table's:
  leave them unstyled. An absolutely positioned element in a cell of such a table is placed in the table.
- A sort mark stands at the end of its button's box, not of the label's last word, when the label wraps.
- Not drawn: the caption staying in view while rows scroll vertically, and a header following the page's scroll.
  Alignment by position does not account for spans.
- In a face whose tabular figures widen punctuation, a hyphen in an identifier is wider than in running text.

## `<tanrei-description-list>` (`description-list.css`)

The table's form: no shadow root, the product's own `<dl>`. **The one thing the script adds: an inline list stacks by its
own width.** A stylesheet cannot compare the widest term with the list's width, so the element measures the widest term
(for one call the list is laid out with no term wrapped, `data-measuring`; nothing is painted in between), writes the
threshold on itself (`data-stacks-below="256"`) and one rule in a sheet it adds, `@container (inline-size < 256px)`. From
then on **the browser draws the other form itself** as the list resizes, with no script running. The terms are measured
again when content changes, when a face arrives (`FacesWatch`) and when the list changes size.

- **A list in columns clips above its first row.** Every fact keeps its line above itself and the list is moved up by as
  much, because a stylesheet cannot know which facts are in the first row; the first row's line is clipped (`clip-path`
  on the `<dl>`), leaving half the padding so a focus ring at the top of a value is drawn. A positioned element of yours
  reaching out of a value toward the top is clipped there.
- The rules the element writes are in no cascade layer, so they win over a copy of the stylesheet in a product's layer.
  `columns` above 6 gets its rule from the element.
- `1lh` sizes an empty value's line (Chromium 109, Firefox 120, Safari 16.4); subgrid aligns the term column.

## `<tanrei-figure>` (`figure.css`)

The table's form: no shadow root, the product's own `<figure>`. A figure with no `<figure>` in it is given one and its
children moved into the parts: **a framework that owns the element's children (React) must write the parts itself**
(`<Figure><figure>…</figure></Figure>`). A browser does not name a figure by its `<figcaption>` in the tree it gives
assistive technology, so the element writes `aria-labelledby`; until it is defined a figure has no name (write it yourself
for the first frame). The element takes Home and End on a scrolling stage (a browser gives them to the page).

- **The frame's edge is an outline set inside it**, not a border: it takes no room, so the looks lay out alike, it is
  drawn over a joined block's fill, and forced colors keep it. `outline` on the frame is the figure's.
- **The stage is a flex column** with `align-items: safe center`; give a block that should fill it `inline-size: 100%`.
  Without `safe` alignment, content wider than the stage is centred and its start cannot be scrolled to.
- **The stage is the scroll box** and clips past its padding box: the default padding leaves room for a focus ring and a
  level 2 shadow; a flush or plain stage does not.
- **The pattern is the stage's own background**, read on the stage, so a stage scoped to another system draws that
  system's pattern; a `background` set on the stage replaces it.
- A block with corners of its own attached under the divider form shows its upper corners under the line; a block that
  joins squarely is not drawn yet.
- A variant a system adds gets its fill written in the element's own style, never as a rule added to the page.

## `<tanrei-accordion>` (`accordion.css`)

No shadow root: the items are the product's own `<details>`, which open, take focus, carry the expanded state and keep
their closed content in the document without script.

- **The header is a grid**, and a label of text is its anonymous item; a label of several nodes would be several items:
  put it in one `<span>` (a debug build says so).
- **The edge and the lines take no room**: they are each `<details>`'s `::after` / `::before`, drawn over the items, so the
  looks and separations lay out alike. Those pseudo-elements are the accordion's.
- **The content's box is the browser's `::details-content`**, so nothing wraps the product's content; it is clipped only
  while its height moves. Without `::details-content` an item opens and closes at once.
- **The height motion.** Where `calc-size()` exists (Chromium) it is CSS alone: `block-size` from 0 to
  `calc-size(auto, size)`, `content-visibility` held to the end of closing, `interactivity: inert` from its start.
  Elsewhere the element measures the content once, before the first frame, and the stylesheet moves between 0 and that
  length (`--_acc-size`). No script runs frame to frame, except while an item above the pressed header closes: the header's
  place is read once a frame and the scroll moved by what it lost.
- **`toggle` is the browser's**: sent for every change of `open`, a parsed `<details open>` included, several in one task
  as one event. A find-in-page reveal cannot be told from any other change of `open`, so it moves as one; a fragment link
  into a closed item opens it in all three engines.
- **A label of bare text takes the layout direction**: a stylesheet cannot give a text node a direction; wrap it in a
  `<span>`.
- A size or variant a system adds is written in the element's own style, never as a rule added to the page, which would
  have the browser build every rule of the page again.

## `<tanrei-table-of-contents>` (`table-of-contents.css`)

The items are the product's own nested list of anchors; the element keeps a small shadow root for what the product did
not write (the `<nav>`, the title, the compact row). The compact presentation shows its whole list until defined: hide
`tanrei-table-of-contents[presentation="compact"]:not(:defined)` where that must not show.

**Which item is current** is read from the product's CSS, never a number: the line is where the browser itself rests a
target it is sent to (`scroll-padding-top` on the scroller, `scroll-margin-top` on the headings). An item chosen or named by
the address stays current until the person scrolls by their own hand after the view has come to rest.

- **Nothing runs at rest**: one passive, frame-coalesced `scroll` listener, `resize`, a ResizeObserver, a MutationObserver
  (`src/idle.test.ts`).
- **The element never scrolls the view** and never writes the address or history; it scrolls only the region holding the
  list, and not while the pointer is over it or focus inside.
- **A row is the anchor's own box** from the rail to the list's end at every level, only the label set in, so state layer,
  ring and marker start at one edge. The rail and marker are borders drawn over the rows' first pixels; those
  pseudo-elements are the component's.
- **The list does not move when the current item changes**: each `<li>` draws its label once more, unseen, at the current
  weight in the anchor's cell (`data-tanrei-label`), so a row is as high as the taller; before definition that copy is not
  there.
- The element's `display` is the stylesheet's: what the document says of an element wins over its shadow root.
- Inside a shadow root it adds the stylesheet to that root; targets are looked up in the document.

## `<tanrei-app-shell>` (`app-shell.css`)

The table's form: no shadow root, the product's own regions, which keep their semantics; the stylesheet lays the frame out
before script. **Write the regions in the order a keyboard walks them**: the grid places them by name and never reorders
focus.

**A frame without a header** gives its menu button as a `slot="menu-button"` region, shown only where the navigation has no
place in the layout; it is `position: sticky`, over every region, and the element publishes its gutter and height as the
scroll offset.

**The widths are tokens, and a stylesheet cannot read a token in a media condition.** The source writes
`@media (width >= token(comp.app-shell.breakpoint.expanded))` and the build (`scripts/build.js`, `scripts/conditions.js`)
writes each resolved value, in rem, in its place and in the two properties the element reads back for its `matchMedia`
listeners, so they cannot part. Rem, so a reader's zoom (and in Chromium a larger default text size) moves the frame to a
narrower class. A shipped system that moves a width gets `@tanrei/web-showcase/systems/<id>.app-shell.css` written the same
way (from `build/conditioned/`). **A product layer that sets `sys.breakpoint.*` must have the stylesheet written for it**
(`writeConditions(source, declarations(layerCss, defaults))`); a debug build reports a frame whose stylesheet and tokens
disagree. `<tanrei-page-header>`'s wide width is written the same way.

**What the script adds:**

- No resize listener and no frame loop.
- **The menu button** asks the drawer for what the drawer's own menu button asks, follows its `close`, and writes
  `aria-expanded` and what it controls on the button it draws. Its glyph is the product's.
- **The navigation open over the content is drawn below the header**: the header and the announcement stay usable and are
  never inert; the element makes the other regions `inert` and holds the page's scroll until closing begins. Focus is not
  kept in the drawer.
- **The scroll offset**: the header's height as `--tanrei-app-shell-scroll-offset` on `<html>`, which sets the root's
  `scroll-padding-block-start`; the bar's as `-scroll-offset-end`. **Inside a frame leave `--tanrei-prose-scroll-offset`
  at 0.**
- **The window's insets** (`--tanrei-app-shell-window-inset-top`, `-bottom`) on `<html>`, which the snackbar host and a
  product's overlays read.

Good to know:

- **The skip link's box is the anchor's `::after`**, drawn only while it has keyboard focus; otherwise the link is clipped
  to nothing, never `display: none`. These rules have an attribute's specificity, because link.css says `position:
  relative` of the same anchor.
- **The sticky parts do not yet hold still when the page is pulled past an end** (APS-5, APS-9, APS-16, APS-34 ask that
  they do): a browser that moves the document on an overscroll moves a sticky box that is not stuck with it, and only a
  `position: fixed` one stays — which would need positioning that follows the scroll, which the frame does not have yet.
- **A sticky part stays inside the frame, not its row** (every engine): the navigation and aside would run over the footer,
  so the element measures the footer and the stylesheet takes that much off what they may reach.
- Until the page is scrolled past an announcement or a static header, the navigation and aside's last lines are below the
  window's bottom edge by what stands above them.
- **A wheel at the end of the navigation or aside stays there** (`containedWheel`, Gecko's wheel transaction); not on
  `<main>`, where a listener that can cancel would make every wheel over the page wait for script.
- **The navigation's room** is `max-inline-size` on the region: the window as the page has it — the root element's content
  width (`--_aps-window`) — less the main region's least width and, expanded, the aside's (`--_aps-aside`). Both are written
  on the navigation region alone, so a resize or a sliding sheet restyles that region, not the page; the window's width
  only where it differs from `100vw`. Every write the frame makes goes through `writeCounted()`, because a write that left
  the number of custom properties unchanged had WebKit compare value by value for every element (see "A single token set
  on the root from script is slow in WebKit": the window's top inset written alone held WebKit for 30 s on a
  documentation page, its bottom inset 110 s). Not `100vw`: it counts a scrollbar that takes room as the row's. The root,
  not the frame: in a box as wide as its content the frame's width follows the room it gives the navigation, and it
  shrank in every frame.
- System insets are `env(safe-area-inset-*)`. Print draws the header, main region, aside and footer in the flow.

## `<tanrei-page-header>` (`page-header.css`)

The table's form: no shadow root, and **the title is the product's own heading** — the `h1` a crawler, reader mode and a
page without script find. Parts are found by what they are among the children, in reading (and focus) order.

- **The head is a size container**: it follows its own width, never the window's; the wide width is a token written into
  the container condition by the build, in rem (as the app shell's).
- **Beside the title the actions are a box one line of the title high**, their row centred in it, so a Button taller than
  that line stands above the head's top and stays centred on the line.
- **The dot between two meta items** is each item's `::before` (so an item is `position: relative`), and the row is cut
  short of the dot at its start edge (`clip-path`), which hides the dot of an item that begins a row.
- **No tracking in scripts a tracked word falls apart in**: `letter-spacing: 0` under `:lang()` of Japanese, Chinese,
  Korean, Arabic, Persian, Urdu, Hindi and the like — set `lang`.
- A size a system adds is written in the element's own style, never as a rule added to the page.

## `<tanrei-avatar>` and `<tanrei-avatar-group>` (`avatar.css`)

**The avatar never makes initials from `label`**: which characters stand for a name depends on its writing system and
order. It draws the first two grapheme clusters of `initials` (`Intl.Segmenter`, code points where there is none), so a
letter with its marks, a Devanagari syllable or a flag is never cut.

**The picture** is an `<img alt="" decoding="async" draggable="false">` laid over the box, `visibility: hidden` until
loaded — no broken-picture mark or alternative text, and a `loading="lazy"` picture can still be asked for as its box
nears the window — over the fallback at full size, so nothing moves when it arrives; it replaces the fallback once
`decode()` resolves. On `error` the element is removed and nothing asks again. `srcset` and `sizes` are not passed: give
`src` a picture of twice the box's side.

**The group** assigns the members it shows to its slot itself (`slotAssignment: 'manual'`): those past the limit and
non-avatars are assigned nowhere, so neither drawn nor exposed, and nothing is written on them (needs
`HTMLSlotElement.assign()`, in every current engine). It sets `size` and `shape` on every member it draws. The gap around
each box is a spread `box-shadow` in `--tanrei-comp-avatar-group-outline-color`: set it where a group stands on another
surface.

**Before definition** `avatar.css` gives each avatar its box and the group its row, so nothing moves. It cannot ease the
square's corners, know a size or shape a system added, or count: a group that will draw an overflow box shows every member
until defined, so a page that must not move gives the members it draws and the rest as `total`.

**Enlarged text**: the initials are held to the glyph's box (`min(font-size, icon.size)`), so two letters stay inside. An
avatar inside a link gets the link's rectangular focus indicator around the circle.

## `<tanrei-swatch>`

The sample's background is two layers: the color as a one-color `linear-gradient` over a `conic-gradient` checkerboard.
The edge is an inset `box-shadow`, over the background. **The color** is set as the sample's own custom property through the
style API, so any CSS color resolves where the swatch stands and nothing else can be written; `CSS.supports('color', …)`
refusing it draws empty and reports. A custom property the page does not define resolves to nothing, and the element
cannot tell, so it draws empty without a report. Each text is isolated in its own direction (`unicode-bidi: plaintext`), so
`#0f766e` keeps its order in RTL. Not built: a swatch picker, and a stylesheet holding the box before definition.

## `<tanrei-breadcrumbs>` (`breadcrumbs.css`)

**An element around the product's own anchors**, which stay in the document — links before any script, found by a crawler
and a router. `breadcrumbs.css` draws the levels in the document; the shadow root holds what the product did not write (the
`<nav>`, the `<ol>` with one item per level — each child assigned to its item's slot by the element — the separators, the
overflow button and menu). The stylesheet draws the wrap form before definition, so a trail that fits does not move.

**Folding** measures every entry at its own width in one task, by observers; a level taken out is not drawn, but its anchor
stays in the document (`document.links` holds the whole trail). **The menu**: a plain activation of a row is handed to the
product's own anchor as **one `click` on it**, so a router's link component takes the navigation exactly as in the trail; a
modified or middle click and the context menu are the row's own anchor's, and the menu stays open.

**The underline** choice is read by name with a style container query; without one the element writes
`data-tanrei-underline` at render. The attribute is read by the stylesheet alone, so `never` holds before definition too.
Without script and style queries, `auto` is `always`. In a layout that sizes it by content, the trail asks for the whole
trail's width and no least width, so it folds and unfolds.

**What this element does not draw as the spec says**:

- A wrapped label is one box: the focus ring surrounds the box, not each line's part (BRC-17).
- A level with a glyph is laid out in the layout's direction so the glyph stands at its start; its label is isolated but
  does not take its own first strong direction, and is cut at the layout's end (BRC-28).
- At the trail's two ends a hit area ends with the level, so a level narrower than the target is not extended there.
- A level marked current that is not the last is drawn as any other and keeps the `aria-current` written (BRC-4).
- Before definition a level takes presses on its own box only, and a separator is its `::after`, hidden from assistive
  technology by the alternative text of `content` where the browser has it.

## Pagination (`<tanrei-pagination>`)

**Which pages are shown.** A run that would become an ellipsis standing for a single page shows that page instead, and
near an end the row shows more pages on the far side, so whenever `count` is large enough the row holds 2 × boundaries +
2 × siblings + 3 places on every page and its width stays put. With `href`, `{page}` is filled in Western digits whatever the language.
`change` for a link is taken after the browser has read the address, so a same-document link (`#page={page}`) updates the
element too.

**Focus.** Focus moved after a pointer's press shows no ring (`focusVisible: false`). Chromium before 145 and Safari before
18.4 (`hasFocusVisibleOption()`) do not read that option and draw a script's focus as the last focus was drawn, so a press
on the control that has keyboard focus lets that focus go first (`pressGivesFocus()`). Safari draws a script's focus after
any press on a link with the ring (a link takes no focus from a press there), so a pagination with `href` still shows it
in Safari before 18.4.

**The narrow fallback** keeps an unseen copy of its numbered row in its layout (no height, clipped, `inert`,
`aria-hidden`), so a layout that sizes it by content gives it that row's width and no least width; a ResizeObserver
compares the row with the element's width and draws the compact form when it does not fit. It decides by its own width,
never the window's.

## `<tanrei-tree-view>` (`tree-view.css`)

The table's form: no shadow root, the product's own nested lists; without script the page shows the whole hierarchy as a
nested list. **Write the label as a `<bdi>`**: a label that is the row's own text has two limits a stylesheet cannot lift —
a supporting text beside it is set apart by the written space, not the row's gap, and in Firefox a name whose direction
is not the layout's is not laid out in its own (an unnamed box does not take `unicode-bidi: plaintext` there). Inside the
`<bdi>` a supporting text follows the NAME's direction; where the note must stand on the layout's side, the label is a
`<span>` with its own `<bdi>` for the name.

- **The row is the tree item** (`role="treeitem"`, `tabindex`, `aria-selected`, `aria-expanded` and focus on the row; the
  `<li>` is `role="none"`, a nested list `role="group"`). An `<li>` holds every row under it, and an engine told an `<li>`
  changed goes through them all: with the states on the `<li>`, an arrow key onto an open parent of 100 rows restyled 709
  elements; on the row, 12. A server that draws the selection writes `aria-selected="true"` on the row.
- **Only the rows that are shown are read**: a closed parent's items get their roles when it first opens. A closed list is
  `hidden="until-found"` where the browser has it (find-in-page opens the parents), `display: none` elsewhere.
- **The height motion is one Web Animations run** on the list, time and curve read from its own `transition`.
- **A change of direction turns no chevron.** With no shadow root for `DirectionController`'s probe, the element hears a
  `dir` changed in its roots (`DirAttributeWatch`, the table's too) in a microtask of the changing task and draws the open
  chevrons' new turn with the turn's transition off (`data-tanrei-at-once`) before any frame; their colour's transition is
  kept. A parent whose list is closing is drawn so too, or its turn would point up on its way.
- **The loading row** is an `<li data-tanrei-loading>` appended to the parent's list, so it is revealed and hidden with the
  rows; it is kept from assistive technology (a tree may hold tree items alone) and the parent is `aria-busy`.
- The trailing text takes at most half of the width the chevron and icon leave, not half the row's.

5,050 items (`tree-view.perf.test.ts`, Chromium, with a `:has()` of the product's on the root): defined with every row
shown, 11 ms of script and 470 ms of style against 190 for the lists alone; with 150 rows shown, the cost of those 150; a
parent of 100 rows opened, 702 elements; an arrow key, 12; a choice, 18.

Fallbacks: without `round()` the deepest level of a narrow tree begins at half the width; without `hidden="until-found"`
closed rows are not found by find-in-page.

## `<tanrei-skeleton>` (`skeleton.css`, `class="tanrei-skeleton-placeholder"`)

**The stylesheet is the whole component before any script** — a skeleton is what a page shows before its script runs — so
the shapes, the show delay, the pulse, stillness under reduced motion and forced colors are `skeleton.css`, with selectors
of no specificity. `data-lines` beyond 24, or a size the stylesheet does not hold, is written in the placeholder's own
style (`--_skl-lines`, `--_skl-shadows`), never a rule added to the page. The skeleton is a plain block, margins collapsing
through it, so the box it holds is the box the content takes (the test swaps in content of the same style and reads a
shift of zero).

**Text bars are drawn from CSS alone, with real corners, in three engines**: the first bar is the placeholder's `::before`,
the last its `::after`, and every bar between a `box-shadow` of the first one line box down — a shadow has the box's size
and corners and is drawn once, so a translucent fill stays even. No child element is written, so the look is the same
before definition. Its height is `!important`: it is its lines and nothing else.

**Block and circle** have a never-painted strut (`::before`) giving a size where nothing else does. A circle is
`aspect-ratio: 1` with `inline-size: fit-content`. Not covered: a circle sized by `block-size` in a narrower place keeps
that height — CSS cannot take a height back — and is clipped to the circle that fits (`clip-path`); size it by
`inline-size`.

**The show delay** before definition is an animation (`tanrei-skeleton-wait` holding `visibility: hidden`); once defined
the element counts it itself (`data-clocked`, `data-waiting`), so it is also counted in a view that is not rendered and
ends at one moment for drawing and exposure. A skeleton the stylesheet is still holding back is counted on from its
animation; one already shown is left exactly as it is (the test compares every box and animation across definition).
Without script, a skeleton in a `display: none` view starts its delay when shown, since a browser runs no animation there.

**The manner.** `pulse` animates `opacity` alone, run without layout or script (`src/idle.test.ts`); a placeholder added
later is given the others' start time. `wave` must be measured, so it is the element's (`--_skl-wave-size`,
`--_skl-wave-offset`, one mask as wide as the skeleton placed in each placeholder); before definition and without script a
wave is drawn as a pulse. Not covered: the band's fall and return are straight, since a gradient mask cannot take an easing.

**Forced colors.** A shadow is not drawn in this mode, and a copy of a filled box would be a filled bar, so the middle
lines are copies of the first bar's outline by `filter: drop-shadow()` (five, each doubling: up to 32 lines), stepped by
whole pixels where the browser can round.

**What the element adds.** Every child is made `inert` — the children, not the skeleton, because an inert element is itself
kept from assistive technology, and Chromium exposes what stands in a progressbar. Where script never runs a skeleton
never ends unless the server replaces it: content that arrives only by script needs a `<noscript>` beside it.

## Link (`link.css`, `class="tanrei-link"`)

**A class on the product's own anchor**, not an element, so it is a link before any script and for whatever reads the page
as built; it is not in `custom-elements.json`. A glyph is a `.tanrei-icon` **written against the label's text, with no white
space between** (a space is drawn and widens the gap).

**The stylesheet alone** draws the whole look and every state, the press included (`:active`, held for press-hold).
**The script** (`@tanrei/web/link`, loaded by `@tanrei/web`) adds through document listeners what a stylesheet cannot; it
cannot see into a shadow root, so an element of the package connected in a product's shadow root tells it
(`src/primitives/host-roots.ts`) and that root is observed meanwhile; `observeLinks(root)` for a root that holds none. It
follows no link and makes no request: it derives no address from an `href`.

**The underline** is never taken away: its color is transparent where the choice hides it, so it arrives over the state
motion and no text moves. `hover` holds only under `(hover: hover)`: a touch screen shows `never` but for a press. Use
`hover` and `never` on links that stand by themselves: inside a sentence a link not underlined at rest must stand 3:1
apart from the text beside it, and in the default system the link color is the text color, 1.00:1.

**A link that leaves the site.** The stylesheet computes nothing about an address; it draws the marks for `data-external`
not `false`. Written **where the page is made** (`markExternalLinks()` of `@tanrei/web/links`, or the product's templates),
the marks are in the first paint. Written **by the script** (`data-external="detected"`, for an `http(s)` address whose
origin is neither the page's nor one given to `setSiteOrigins()`), they arrive **after the first paint, where the page was
not marked when it was made, and take room**: each moves what follows it on its line (18 px in the default body text). A
site of several origins declares them in both places. The site's picture is an `<img>` and nothing else, so a vector file
is drawn and never run; **the link never fetches a picture** — give one the site serves itself (`resolveSiteIcons()`) or a
`data:` URL; a picture of another origin, or without `referrerpolicy="no-referrer"`, is reported and the script writes the
policy (the first request may already have left). One that cannot load leaves its room empty (`data-failed`); without the
script Chromium draws nothing for a broken picture with empty `alt`, and Firefox and WebKit draw their own outline of it —
which no stylesheet can name.

**In prose** the build writes the rules of `link.css` under prose's anchors, so the two cannot differ.

What the web draws differently, and what a browser cannot do:

- **The container** is the inline box of the text — the font's ascent and descent (17 for 14/22 body text) — not the
  line: CSS cannot size an inline box's background to its line without the font's metrics.
- **Per line**: a link with no glyph and no mark has its container and ring on every line (`box-decoration-break: clone`);
  one that keeps room for a glyph or mark is one box cut at the line ends (`slice`), since cloning would repeat the room on
  every line. The focus ring is the anchor's `outline`, drawn per line part (Chromium joins them into one contour).
- **The inner focus stroke** is drawn from the container out to the outer stroke: an inline box has no second ring.
- **A glyph, the picture and the mark** are placed out of the line, in room the anchor keeps (no line break parts them from
  the word beside them, no underline runs under them), from where the text's own order puts them, which is then the
  layout's. A standalone link takes its label's first strong direction through `dir`, which the script writes; without
  the script a standalone link with a glyph or a mark stays the layout's text (`unicode-bidi: isolate`) — the web's limit
  — and one without them takes its own (`plaintext`). In RTL they stand at the edge of the link's own box: at its start
  every engine agrees where that is; at its end, for a link that begins late on one line and ends early on a later one,
  CSS gives the box a width below nothing, Blink and Gecko give it none, and the glyph was drawn where the first line
  began. No one rule is right in all three, so `link.css` gives each its own: WebKit the box's edge; Blink (`@supports
  (-webkit-app-region: none)`) the place the glyph would have had in the line; Gecko (`@supports (-moz-appearance: none)`)
  the glyph IN the line, taking no room; any other engine the first. In Gecko the label must not end in white space
  inside the anchor (`…Group </a>`), or a line could break before the glyph.
- **Ripple**: a link over several lines has no one box to grow a ripple in and answers with the overlay; without the script
  every press is the overlay. A press no script answers ends its hold in a step.
- **The hit area** of a wrapping standalone link is extended above its first line and below its last.
- **The two choices without style queries**: both are read from the link's parent by style container queries (one question
  for every anchor; 3 ms on 12,000 elements). Where a browser has none, the script writes the two names on the root
  (`data-underline-system`, `data-external-marks-system`), re-read when the root's attributes or the page's content
  change: the system's choice is drawn, **a value a region set for itself is not seen**, and a wrapping link without marks
  is cut at the line ends. With neither queries nor script each is its first value.
- A system whose site-icon shape is full and whose smoothing is above 0 gets a slightly flattened round.
- Without `lh` (Firefox before 120) a glyph is not centred on its line; without `transition-behavior: allow-discrete`
  (Firefox before 129) a script-less press ends when the pointer lifts. Without `:has()` a glyph and the picture have no
  room.

## Steps (`steps.css`, `class="tanrei-steps"`)

**A class on the product's own `<ol>`**, so a Markdown renderer's list needs one class and no wrapper. Write
`role="list"`: one engine drops the list semantics of a list whose markers are removed. The marker is the item's
`::before` showing the list's own counter (`list-item`, so `start`, `reversed` and nesting are the browser's), the
connector its `::after`. **In prose** the build writes the same rules at the end of `dist/prose.css`, so `prose.css` alone
draws a set of steps and the load order changes nothing.

What the stylesheet alone cannot do:

- **Numbers of three digits and more** make a pill marker, and the marker column must be as wide as the widest: the script
  measures it (`--_steps-measured`).
- **A change of `start` at run time**: Chromium and WebKit do not draw `counter(list-item)` again when the attribute
  changes; the script makes the list's boxes again.
- **Text written directly in an item** is not an element, so no rule reaches it (no title gap, no gap before a code block,
  no measure in prose unless the step holds only text), and the marker's top is placed from the item's first ELEMENT:
  write the text in a `<p>`.
- **The connector's lower end** is placed for a next step that begins as this one does; where neighbours differ and the
  marker is shorter than a line, it ends a pixel or two off.

## Timeline (`timeline.css`, `class="tanrei-timeline"`)

The steps' form. Write `role="list"`. Nothing formats, translates or updates a time.

- **The status in words** is the alternative text of the marker's generated content, `content: … /
  attr(data-status-label) ', '`: the marker stands before the time, so a screen reader is given "Done, " first and nothing
  is drawn. Read back from Chromium's accessibility tree by the tests; Firefox and WebKit take the syntax, and what they
  hand to assistive technology cannot be read by a test. Where an engine does not take it (`CSS.supports`) the script
  writes `<span class="tanrei-timeline-status">` at the event's start; writing that element yourself works in every engine,
  with or without script.
- **In prose** the build writes the timeline's rules into `dist/prose.css` after prose's own.
- The script sets `aria-current="true"` while exactly one event is `current`.

What the stylesheet alone cannot do:

- **A size a system adds**: a stylesheet cannot read a token whose name comes from an attribute, so it is drawn as the
  default until the layer ships its own rule.
- **The dot of the event under way** is a gradient with a hard stop, which Chromium and WebKit do not smooth: at one device
  pixel its edge is stepped. A real box would be smooth, and the item has no third generated box.
- **Text written directly in an item**, and **the connector's lower end**: as the steps'.
- **A long-form body outside a prose** is not set as prose: give the list a `.tanrei-prose` ancestor.

## Previous and next links (`previous-next-links.css`, `class="tanrei-previous-next-links"`)

Classes on the product's own `nav` and anchors. An item with no usable `href` is not drawn, so both items can always be
written.

- **The row** is a grid whose columns are counted from the `nav`'s width: the tokens are read where they are used, which a
  container query's condition cannot do in every engine — so there is none, and no media query either.
- **The arrows** are `::before` / `::after` in the icon font, so they need `icons.css`; without it none is drawn or takes
  room.
- **The press** is `:active` held for press-hold by a delayed step of an unregistered custom property
  (`transition-behavior: allow-discrete`; without it the press ends with the pointer).
- Items given next-first are DRAWN previous-first by the stylesheet but stay next-first in the focus order until the
  script moves them: write the previous item first.
- A stylesheet cannot ask the icon set which names mirror: both arrows mirror in RTL, as every shipped set says; for a set
  that marks neither, the script says so (`data-tanrei-unmirrored`), or write `data-mirror="never"` without it.
- Inside prose they are an island whichever stylesheet loads last: prose does not draw their anchors, and the Link's
  script does not answer their presses.

## Code (`code.css`, `class="tanrei-code"`, `<tanrei-code-block>`, `<tanrei-copy-button>`, `@tanrei/web/highlight`)

### Inline code (specs/inline-code.spec.json)

Every `code` that is prose's own and not in a `pre` is drawn by the same rules (the build writes them into `prose.css`).
Its size is the surrounding text's times `comp.inline-code.label.scale`, so a heading's size is followed with no rule per
level; `line-height: 0` keeps it from making its line taller.

- **`translate="no"` and `spellcheck="false"` are the product's attributes** (or its renderer's).
- **An unknown `data-variant` is drawn as auto and not reported**: no script watches the class.
- **A line break inside the run** is one space only where the browser has `white-space-collapse: preserve-spaces`
  (Firefox); elsewhere it is drawn as a break. A Markdown renderer writes a code span on one line already.
- **A hyphen is a place a line may end** before the run breaks between any two characters: line breaking knows no way to
  keep spaces as the only first choice.
- **WebKit draws the fill and corners of every piece of a wrapped run, but not the padding**: it clones an inline box's
  padding, but not one with a `unicode-bidi` of its own, and the run is isolated.
- **In Chromium a wrapped piece may pass its line's end by its padding**: the engine keeps room for the padding at a piece's
  start and none at its end when it breaks the line.
- **The fill is the face's own text box** (ascent to descent), which is what an inline box's background is.

### `<tanrei-code-block>` (specs/code-block.spec.json)

The code is the light-DOM `<pre><code>`, in the document without script; the shadow root draws the frame and slots the
`pre`. What is in the document is styled from outside the shadow root by `code-block.light.ts`, adopted into the root
that holds the block, and `code.css` carries the same text for a block not upgraded.

- **Lines.** The element wraps each line in `<span data-line>` holding `<span data-line-code>`, splitting text nodes and
  runs at line breaks. Lines that already hold what it would write (`highlightToHtml` / `highlightToNodes` with the block's
  props as `lines`) are left exactly as they are: defining such a block writes nothing into the document. **A framework
  that owns the `<code>`'s children** sets `code` instead, or renders `[data-line]` itself.
- **Numbers, signs and the prompt are generated content** of empty elements, with an empty alternative text, `aria-hidden`
  and `user-select: none`: drawn, not text. A marked line's label is a `<span data-line-label>` — read, never drawn, not
  selectable; it is in `textContent`, and the copy button and a copied selection leave it out.
- **Copying a selection**: the element answers the document's `copy` for a selection inside its own code, with the
  selected characters and its own line breaks.
- **The body** is the scroll container, `dir="ltr"` always, `tabindex="0"` only while it overflows (a ResizeObserver).
- **The gutter** is `position: sticky; left: 0`, filled with the block's ground; the outlined look has no ground of its
  own and a stylesheet cannot know what it is on, so the gutter uses `--tanrei-code-block-ground` where set, else
  `sys.color.surface`.
- **The copy button is in the header** whenever there is more than one line, so nothing scrolled passes under it. Code of
  one line with no title has no header: the button comes first in the shadow root (focus and reading order) and is drawn
  at the end with `order`. One line is the count of the code's own lines, never measured, so `code.css` draws the same
  form before definition from the page's `[data-line]` boxes (`:has(> pre > code > [data-line]:only-child)`); code that is
  bare text cannot be counted by a stylesheet, so a one-line text block grows shorter at definition. Write the lines where
  the page is made and nothing moves.
- **In forced colors** the gutter is drawn in system colors by name (`forced-color-adjust: none`), because the mode
  removes a gradient.

**It highlights by itself.** Runs the document gives (`<code data-syntax-of="…">`, any `[data-syntax]` the element did not
write) are drawn as they are and never read again. Its own highlighter, `@tanrei/web/highlight`, is **not** imported: a
block that needs it asks with `import()` the first time, and each grammar is a module imported the first time its
language is asked for; a page highlighted where it was made loads none of it (`tanrei.bundle.js` holds them all).

- *When.* The code is drawn at once, plain. First colors are owed to a later task, and the page's blocks are colored a few
  milliseconds at a time in tasks of their own (never a frame callback), each block whole: one pass that replaces the
  children of each changed line only, so a block's colors arrive in one frame and — a role being color and weight alone —
  move nothing. A selection inside a rewritten line is put back by its characters. A shown block whose code changes is
  read again in the task of the change; where the highlighter answers at once the new code is drawn with its colors in
  that task. An answer for code no longer the block's is dropped.
- *The limit* is `--tanrei-comp-code-block-syntax-max-length`, read from the cascade when about to highlight (the web has
  no generated module of token values to read it from). Tokenizing costs about 0.1 ms per thousand characters; writing
  the runs is the larger part.
- *Marked lines*: the highlighter is asked twice, once without the removed lines and once without the added ones.
- *Roles*: `SYNTAX_ROLES` in `code-block.light.ts` is held to the roles the generated tokens name (the build refuses to
  write `code.css` while they differ). A role a system **adds** has no rule of its own: each run carries its color and
  weight in its own style (`--_code-block-run-color`, `--_code-block-run-weight`), read by one light-DOM rule — never a
  rule added to the page, which would have the browser build every rule again, and which a page loading `code.css` (whose
  block adopts no sheet) would never see. Without script such a run is drawn plain.
- *The seam*: `TanreiCodeBlock.highlighter`, set in the task that defines the element, is asked instead and the module is
  never loaded; `null` turns highlighting off; its `signal` is aborted when the code or language changes or the block
  leaves.

**Before the element is defined**, `code.css` draws `tanrei-code-block:not(:defined)` *where the element will draw it*, in
both directions, at every size and look: the frame, the header row with the title and language label as generated
content from the attributes, the copy button's room, and lines written where the page was made, whole (the rules that
draw a line do not ask whether the element is defined).
Code that is bare text cannot be given its prompt or numbers by a stylesheet (a line's generated content cannot read the
block's attribute, and a number column is as wide as the last number): their room is kept as nearly as the attributes
say, and a longer prompt or numbers of two digits move the code at definition — write such a block's lines where the page
is made. `max-lines` cuts the block before definition too, read as a number where CSS reads attributes so, counted
otherwise (1 to 50).

### `@tanrei/web/highlight`

No dependency, no DOM: the same file in a browser, a worker and Node. `src/highlight/index.ts` is the interpreter, registry
and fold; `src/highlight/grammars/*.ts` are the grammars, one module each (`typescript` imports `javascript`; tsx and jsx
are those two with markup switched on). The exports carry their own doc comments.

**A grammar is data**: `{ start?, ignoreCase?, states: { name: Rule[] } }`, a rule `{ match, role?, push?, pop?, next?,
include? }`. `match` is read at the reading position only (sticky, multiline); `role` is the match's, or one per capture
group where the groups cover the match (groups that do not cover it make the match one run, so no character is lost). A
state's rules are compiled into one expression and tried in order; where none reads, a word, a run of space or one
character is plain.

**No text can stall a page.** `checkGrammar` refuses a repetition inside a repeated group, a back-reference and a
look-behind, and the grammars are written so a pattern that reads far cannot fail after it has (a string's closing quote is
optional; a comment and a template are states, not one pattern). The test reads fifty thousand characters of some hundred
hard repetitions through every grammar and holds the slowest to a bound and to proportion; two patterns failed it while
the grammars were written, at seconds each.

**What the grammars do not know** — wrong quietly, a run in another color: whether a slash begins a regular expression is
decided by what stands before it; whether `<` opens a tag (jsx, tsx) by what follows, and a generic component
(`<Box<T>>`) is not seen; an object's keys and a function's parameters are plain; what a `script` or `style` element holds
is plain; a shell here-document is read as commands; a name in capitals is a type, with an underscore a constant.

**How long it takes** (development bundle, a desktop machine): reading 50,000 characters takes 2 to 8 ms in every grammar.
Drawing costs more: 500 lines of TSX (2,250 runs) about 15 ms more than plain in Chromium (15 to 18 in Firefox and
WebKit), in one task; at the limit (50,000 characters, 7,900 runs) about 50 ms in Chromium, 65 in Firefox and WebKit. That
write is not divided, because a block's colors arrive in one frame; the page is — blocks are colored one after another and
the queue lets the page answer every 8 ms.

**The corpus** is `test/highlight-corpus.json`: code and its expected runs per language, as data, so the other platforms'
interpreters can be held to the same answers.

### `<tanrei-copy-button>` (specs/copy-button.spec.json)

- **The clipboard** is `navigator.clipboard.writeText()`: it needs a secure page and the person's press. Where the API is
  missing or the promise rejects, that is the failed form. There is no `document.execCommand` fallback.
- **The events are `copied` and `copyfailed`**, not `copy`, which is the document's own clipboard event.
- **The announcement**: both live regions are emptied on every activation and written when the browser answers, so the
  same words are announced again.
- **The labelled form** stacks the three texts in one grid cell, two `visibility: hidden`: the box is as wide as the
  widest, and the name is the text shown.
- A variant or size the system's Button lacks is drawn as the copy button's own default, not the Button's.

## `<tanrei-link-card>` (`link-card.css`)

**It loads nothing about the destination**: the only requests are the two pictures it was handed. The table's form (no
shadow root, the product's own anchor), drawn whole by `link-card.css` before definition; nobody writes it by hand —
`linkCardToNodes()` / `linkCardToHtml()` of `@tanrei/web/links` write it from `LinkData`, cleaned and escaped. A card with no
anchor writes one from its attributes (`headline`, because HTML's `title` would be a tooltip), drawn only once defined.

- The host is computed from `href` by `displayHost()`; one written in the markup that differs is replaced and reported.
- External marks come from the Link's rule (`data-external="detected"`, `setSiteOrigins()`), so on a page not marked where
  it was made the arrow appears after the first paint.
- A missing `referrerpolicy` is written and reported: the first request may have left before the script ran.
- `inert` on an interactive element found inside the card.

**The picture's motion** is the element's own `animate()`, timed from tokens the body carries on properties that move
nothing (`transition-*` for the fold, `animation-*` for the fade). A picture that arrives after the card settled fades in
while the stylesheet draws the box's fill on the anchor beneath it (`data-tanrei-arriving`), so the picture's own fill,
fading with it, is never missed. A picture that fails while laid out folds its room away: the element reads the box as
drawn, removes the picture, and animates the anchor's padding and `block-size` together (`data-tanrei-folding`, the anchor
clipping), so the card and what follows move every frame even where the widening text takes fewer lines. A new image while
it folds turns it round.

**Layout.** The element is the query container; the beside layout's threshold is a token written into the `@container`
condition by the build in rem (`scripts/conditions.js`), and a system that changes it gets
`dist/systems/<id>.link-card.css`. Being a size container, it has no width of its own: give it one in a flex row or grid cell.

**What this platform cannot do, or does differently.** A host's Unicode form needs Unicode property escapes; where the
engine has none, the ASCII form is drawn. "Only once near what is shown" is `loading="lazy"`; a `data:` picture is in the
page and not put off. Without script a press is `:active` alone, and a failed picture keeps its box. The paddings and
media width are rem, so a browser's text-only zoom leaves them.

## `<tanrei-image-preview>` and `<tanrei-image-preview-item>`

A feature: the stage and pager are its own; its controls are real `<tanrei-button>`s and its placeholder a real
`<tanrei-skeleton>`. **The opener is the product's**, and **the preview never closes itself**: it fires `close` with a
reason and the product sets `open` to false.

**The modal layer** is the shared primitive, not a `<tanrei-dialog>`: a native `<dialog>` filling the window (`100dvh`),
`::backdrop` clear. Focus goes to the stage in one move — `showModal()` gives it there (`openModal()`'s `keep`), never first
to the first control or the dialog, a detour that brought style and layout up to date again for every preview opened in the
task. The `<dialog>` carries `tabindex="-1"`: one engine counts a dialog among its own tab stops. No history entry is
written. Each control's parts are exported under its name with `exported()`, as a composed element's.

**The stage.** Two presses within 300 ms enlarge (pointer events: `dblclick` does not come on touch); a trackpad pinch
arrives as `wheel` with Ctrl or Command, or as `gesturechange` where an engine tells it that way. The stage has
`touch-action: none`, so the browser's pinch and scroll do not take its gestures; the browser's page zoom is left alone.
Its `wheel` listener is not passive and is on the stage, which has a box only while presented: **a closed preview takes no
wheel of the page's**, and a wheel without Ctrl at fit is not prevented.

- **The image is placed by a transform** the element writes (`translate() scale()` on an `<img>` at its fit size); zoom and
  page steps are transitions of it. **No custom property is registered**: the private names are plain values a real
  property is computed from. A wheel has no end, so 160 ms of stillness is one.
- **Three sources and no more**: `<img>` elements for the image shown and its two neighbours; the item element is data,
  never an `<img>`, so the browser asks for nothing the preview has not asked for. A closed preview asks for nothing.
- **An item without `src` is asked for nothing and waits**: the fixtures' never-arriving picture is given so, since a
  request never answered would keep the document's `load` from coming.
- **Hidden controls** are `opacity: 0` with `pointer-events: none`: still in the focus order and exposed, and a press
  there meets the picture.
- **Focus that would be on nothing is on the stage**: one engine gives a button no focus for a press and takes it from
  where it was, and the keys would then reach no part of the preview.
- **The exit fade** needs a closed dialog held in the top layer: handed over by `closeModal()`, as the dialog's.
- **Android's back** arrives as `cancel` and is `back` unless an Escape was seen within the last second
  (`closeRequestReason()`).

**Fixtures' pictures** (`test/fixtures/image-preview-*.png`) are drawn by a script — flat bands, an edge, diagonals, corner
marks and the size in a bitmap face — nothing a font or codec draws differently.

## Reading a destination where the site is built (`@tanrei/web/links/node`)

A Node module only (the `node` condition; no browser entry imports it; no dependency). Its contract and requirements are
[`src/links/node/REQUIREMENTS.md`](src/links/node/REQUIREMENTS.md), each with a test that begins with its id.

### A build never reads the network

`mode` is `frozen` unless a person runs `tanrei-links update | refresh | check`: a build answers from
`link-data.lock.json` alone, so it is the same with and without the network, and the words on a published page are words a
person saw in a diff. Commit the lock file and the picture directory together.

### In a content pipeline

Where the page is made: `resolveSiteIcons()`, then `markExternalLinks(tree, …)` (so nothing moves after the first paint),
then `resolveLinkData(href, …)` for an address drawn as a card. `markExternalLinks()` leaves an anchor that already carries
`data-external` as it is.

### What it will read, and how much

The limits (https only, public addresses only, the connection made to the address checked, redirects by hand, sizes,
times, text cleaning, pictures told from their first bytes, **a vector drawing always refused**) are in `REQUIREMENTS.md`
and `options.limits`.

### Pictures need the site's image step

The package has no picture codec, and nothing a destination serves is written as fetched: `options.transform` is the site's
own image step. **Without it, a card has no picture and a link no site icon**, and the report says so once.

### What it does not do

It is not a server, and it does not judge a destination: a page may describe itself falsely, and the host beside the
description — computed from the address, which no value can replace — is the reader's check.

## Fonts

Fonts are referenced **by name and none is bundled**: a font stack is a CSS `font-family` list, delivered as written. A
product makes the named families available under exactly the token's names (`tanrei build` lists them).
`@fontsource-variable/*` registers `"Inter Variable"` and the like — re-register the same files under the token's name, as
`packages/tools/src/font-faces.js` does for this repository's sites and tests (development-only packages; no font is in this
package's `files`). Icons should use `font-display: block`, so a ligature never flashes as text.

## Elevation

`level0` is emitted as `0 0 0 0 transparent`, not `none`, because an elevation token is composed into lists
(`box-shadow: inset …, var(--tanrei-sys-elevation-level0)`) where `none` would invalidate the whole declaration.

**The `-inset-ring` companion.** Next to every shadow token the CSS emitter writes `<name>-inset-ring`: the same layers with
the elevation's ring (no offset, no blur, positive spread) drawn `inset`. CSS cannot rewrite one layer of a shadow held in a
custom property, so a component that sets two shapes a narrow gap apart reads the companion, where the rings would meet
through the gap (the button with menu's halves). An alias's companion reads its target's. The companion is part of the
web's token surface: **a product that overrides an elevation custom property by hand overrides its companion with it**, or
the components that read the companion keep drawing the old value:

```css
.my-product {
  --tanrei-sys-elevation-level1: 0 0 0 1px var(--my-ring), 0 1px 2px var(--my-shadow);
  --tanrei-sys-elevation-level1-inset-ring: inset 0 0 0 1px var(--my-ring), 0 1px 2px var(--my-shadow);
}
```

## Tailwind CSS v4 and shadcn/ui

The `tailwind` and `shadcn` outputs of `tanrei build` are mappings onto the custom properties (no copied values); each
choice of kind is a variant built on the same style container queries.

## Tests

`pnpm feature-map <component>` prints the commands that verify a component. Four Playwright projects
(`playwright.config.ts`): `chromium` runs everything and is the only engine baselines are recorded and compared in;
`firefox` and `webkit` run everything but the baselines; `firefox-no-style-queries` runs the focus-style tests with
`layout.css.style-queries.enabled: false`, the only way left to BE a browser without style container queries. `test:node`
runs `src/links/node/test/*.test.mjs` (against the built module; they reach a local server through the fetcher's one seam,
never the network) and `test/*.test.mjs`.

The harness (`test/harness.ts`) mounts the spec's fixtures: `STAGING` gives a component that needs a sized container, an
anchor or a wrapper one entry used by every suite; `acmeSystemCss()` is a fixture system with three different state
strengths, `focus-style: glow` and a static icon set; `tab()` / `tabTo()` move focus as each browser's user does (Safari on
macOS: Option+Tab); `src/systems.test.ts` draws every component under every preset (`SUBJECTS`). `mountFixtures` returns
only when every glyph on the page, in every shadow tree, is one glyph of a face the page loaded (`glyphsDrawn`) — never its
name in a fallback face, nor a copy of the font installed on the machine (the Linux recorder has none). The icon faces are
cut down to the glyphs the tests draw (`testGlyphs()`, `fileGlyphs()`), axes whole, so they draw as the full file to the
pixel and a page embeds under 300 KB of fonts instead of 5.4 MB (`src/icon-cut.test.ts`); a glyph a test builds in script
under a name none of these holds fails the test, naming it (`watchGlyphs()`).

Baselines are recorded and verified on Linux, in Microsoft's Playwright image pinned to the lockfile's Playwright: an image
recorded on macOS does not match, so record with the **Record baselines** workflow or in that image
(`../../CONTRIBUTING.md#recording-baselines`), and look at the images.
