// The pieces every interactive component is built from. Each takes the component's own selectors and custom
// properties, so a component composes them with its own comp tokens (README "Building a component").
//   shape       — styles/shape.ts: `shape` (the one corner rule) and `cornerRadius()` (a box names its shape token)
//   states      — the state rules and their precedence (pressed > focused > hovered, disabled over all)
//   press       — PressController (data-pressed, press-hold, the ripple's lifecycle) and pressHold(); what a press
//                 is answered with, kept for its scope (press-answer: internal)
//   ripple      — the ripple layer's styles, and its origin from a pointer or a key
//   focus-ring  — the keyboard focus indicator (ring or glow), the glow alone (focusGlow) and syncFocusStyle();
//                 focusRingBox(): a box added only to carry the indicator over content, drawn as no element
//   no-element  — drawnAsNoElement(): a box of the component's own over its content (an edge, a state layer) drawn by
//                 its ::before, so the text under it is still checked for contrast
//   target      — the minimum target (::before); neighbourTarget(): it stops toward a neighbour, on both axes, at a cap of
//                 its own or of the row it stands in (TARGET_CAPS; rowTargets(): half the gap between the two)
//   cut-text    — isCut() and CutTextTip: a one-line text cut with an ellipsis, shown whole in a tooltip while it is cut (TRV-50);
//                 TipWait: a tooltip's show or hide delay begun now, its length read in the frame's read phase
//   kept-length — KeptLengths, keptLength() and keptSpaces(): controls that stand close in a row keep a touch target's
//                 length each, the gap between two growing only by what they lack (SRC-34, TBR-16); between slotted
//                 elements the space is a spacer of the host's box, never a margin a page's reset could take away
//   behavior    — reading a choice of kind from the cascade
//   icon        — styles/icons.ts: `iconGlyph()` (a component's own icon, drawn as icons.css draws `.tanrei-icon`)
//   glyph       — GlyphDrawnController: `data-drawn` on a component's glyph while the icon set can draw it (CHK-19, MNU-30, SNK-26)
//   faces       — FacesWatch: what measures text measures it again when a face arrives, and once the faces are ready
//                 after a measurement taken while one loaded (one watch of the page's fonts for every host)
//   glyph-pending — PendingGlyphs: `data-glyphs="pending"` on a light-DOM component whose glyphs a stylesheet draws, while the icon set cannot (TRV-40)
//   glyph-mirror — GlyphMirrorController: `data-tanrei-mirrored` on a component's own glyphs and on the glyphs in its slots
//                 whose name the active icon set mirrors in right-to-left (BTN-19); the styles are
//                 `iconGlyph()`'s. markGlyph() is the one rule, observeIcons() the page's bare `.tanrei-icon`;
//                 MirrorWordController: the product's `data-mirror` on the element that names a glyph the component
//                 draws (a tab's `icon`), carried to the box that draws it; hearsMirrorWord(Class): the element's
//                 class hears the attribute; GeneratedGlyphMirror: the same answer for a glyph a light-DOM stylesheet
//                 draws as generated content, which no mark can be written on, handed to its host (TRV-38), and
//                 generatedGlyphMirrors() that answer once (the previous and next links' arrows, PNL-21);
//                 watchIconSet(): told when the design system is switched on the document's root
//   host-roots  — hostRoot(): an element of the package (TanreiElement, TanreiLightElement) tells when it is connected in
//                 a shadow root and disconnected; `@tanrei/web/icons` (observeIconsWhereUsed()) and
//                 `@tanrei/web/link` hear it and observe the shadow root it is used in
//   axes        — OpenAxesController: sizes and variants a design system adds, and a value it does not have
//   size-cascade — SizeProviderController and SizeConsumerController: a size set on a container is the size of what it
//                 holds that sets none (BGR-26, BTN-48); nearestSize(): a size a component lacks, taken as its nearest;
//                 forwardedOwnSize(): a composed element's size, forwarded to such a member as the product set it
//   report      — `report()`: what a debug build tells the developer (BTN-7, BTN-16…)
//   words       — the product's words: WordsController (`get(key, this.prop)`: the prop, else the set of the
//                 element's language, else the document's; `missing()`: recorded, reported once per key and page),
//                 wordFor() / watchWords() for a script; setWords() and missingWords() are the product's two functions
//   missing-value — missingValueMessage(): the browser's message of a required control left empty, else the element's own words
//   availability — AvailabilityController: a component or variant the active system does not have, recorded and reported
//                 under the element the product wrote; setAvailabilityMode() and unavailableUses() are the product's two functions
//   arc         — arcStyles: a ring of SVG circles (center, radius, stroke, circumference), ring-turn and pulse
//   range-track — rangeTrackStyles(), renderRangeBar(), renderRangeRing(), rangeOf(), rangeAxes(), rangeDirection(): a value on a track as a
//                 bar or a ring, from a component's own tokens (the progress indicator's determinate form, the meter),
//                 drawn for a new direction at once
//   delegated-aria — delegatesAria(Class, { owns, sentence, instead }), delegatedAria(host, own): the product's ARIA
//                 states and relationships on the host, taken off it and exposed on the element inside that carries the
//                 role (element reflection for an id reference, its text where the engine has none); an owned name set
//                 reported in debug builds, a component's own write on another element marked by asComponent();
//                 DelegatedAriaWriter does the same for a member its template does not draw (a tab view's own row);
//                 holdsProductName(Class) + nameHost(host, name, by): a host that carries its role itself (a tab, a
//                 toolbar, a progress indicator) holds the product's aria-label and aria-labelledby while it names
//                 itself or can carry no name (`null`), and gives them back after; `when` + syncDelegation(host, own):
//                 a host whose role is carried inside in one mode only (a list item that is an action) moves in that one
//   focus-order — OUTSIDE_FOCUS_ORDER: a control a host takes out of the focus order (a number field's steppers, NUM-25)
//   host-aria   — `hostAria()`: semantics a non-interactive component carries on its host (divider, progress…)
//   visibility  — VisibilityController: whether the host can be seen, so a running animation pauses off screen
//   show-delay  — ShowDelay: an indicator's wait from its insertion before it is drawn and exposed (LDG-11, PRG-19), its
//                 delay the product's or the token's; milliseconds, usableMilliseconds() and unusableMilliseconds(): a
//                 time in milliseconds given as a property or an attribute, and how one it cannot use is reported
//   shared-choice — sharedChoice(), remembered(), remember(), keepInPlace(): what rows that share a choice have in common —
//                  one registry of groups for a document, one read of the storage for a key (TAB-36…41, TBV-21).
//   read-phase  — readInPhase(owner, read): a read of the layout or the cascade made after the frame's layout and before
//                 its paint, with every other element's, all reads before any write (cancelPhaseRead() withdraws it);
//   read-together — readTogether(read): the same in the task of the render, once every host of the turn has drawn
//                 (apart from read-phase, so that what reads together only does not bring the phase's observer)
//   resize-watch — ResizeWatch: one resize observer for every dialog, side sheet, date-time picker and snackbar, each laying out
//                 when a part of its own changes size, all of them from one report of the frame
//   observe-in-next-frame — observeInNextFrame(): what gives an element to a resize observer gives it in the next frame
//                 callback, outside every report (a product's own included), where none is left undelivered
//   flat-tree   — flatParent(): an element's parent in the flat tree (its slot, its parent, its shadow root's host), the
//                 one walk up for what lays out, clips, scrolls, inherits or is inert
//   layout-scale — layoutScale(): how much larger an element is drawn than laid out (a transformed ancestor), for what is
//                 measured on the page and written in the element's own pixels; cssZoom(): the CSS zoom it is drawn at,
//                 which reaches the top layer, for an overlay placed against its anchor by script; writtenWidth(): a
//                 width read on the page as the length to write back, never narrower than what was read
//   selection   — SelectionController and the styles of a form-associated selection control (checkbox, radio, switch),
//                 and conditionStates(): the state rules of any component whose conditions are its state variants
//   item-row    — the row of a column of items (list, menu): its states, paints, ripple and target height
//   places      — fillPlaces(), placeFaults(), reportPlaces(): a word of the product's with places a component fills
//                : how it is read, and what a debug build says of one that does not fit
//   roving      — RovingKeys: the arrow keys, Home, End and typeahead of a column of items that is one tab stop
//   interactive — findInteractive() / slottedInteractive(): what an action's content must not hold (CRD-15, LST-20)
//                 answersPress(): what a hit area that reaches over other content yields a press to (TAB-5), and
//                 answersByWhatItIs(): the part of it that reads nothing of the cascade
//                 pressTakenWithin(): what a press inside an item's content belongs to instead of the item (ACC-36)
//   link        — a control with a destination is a link: LinkController (the link a control is now, the keys
//                 that press it, its description, the debug reports), linkAttributes() (the anchor's attributes, the
//                 disabled anchor), readDestination() / readTarget() / linkRel() (what a destination is), LINK_MARK,
//                 DISABLED and styledAsAnchorToo() (the anchor is the same styled part)
//   after-click — afterClick(): `change` after the `click` has gone through the page, as a native checkbox (CHP-11, BTN-14)
//   press-until-click — PressUntilClick: a press answered as it came down, held until its click, or the task after it
//                 ends where none comes (MNU-47, SEL-23). Imported from its own module, not from here.
//   long-press  — TOUCH_SLOP and LONG_PRESS, the platform's where it names none (LST-36, MNU-60), and swallowRelease():
//                 the press under way ends where something opened under it, its release and click going no further
//                 (TIP-13, MNU-60)
//   default-button — a form's default button (BTN-30): defaultButton(), pressDefaultButton() — what every control that
//                 submits its form on Enter calls in place of `form.requestSubmit()` — watchNativeInputs() for Enter in
//                 the platform's own inputs, and SUBMIT_BUTTON, by which a Button says it is a submit button
//   composed    — a composed element (README "Composed elements"): ComposedElement and ComposedControl (the
//                 members' own elements in the shadow root; focus, the passed slot, the value that is the member's, the
//                 form), forward() (a prop set on its member) and exported() (a member's parts); form-says — FormSays,
//                 what a control tells its form, said where the element composed around it hears it; `formOf()` is in
//                 default-button. Imported from their own modules, not from here.
//   values      — parseValues(): the `values` attribute of a selection of several values (list, segmented button)
//   filter      — labelBegins(), containsText(), sameText(), letters(), filterWords(), holdsWords(), matchRun(),
//                 completionOf(): how a typed text is compared with a label, by the collator of the label's language
//                 (its `ambientLocale()`), which run of it answered in a combobox, and what completes it in a search
//                 (CMB-25, CMB-38, NVD-81, TRV-56, SRC-55, and the typeahead of SEL-33, LST-17, MNU-7, TRV-23, MBR-12)
//   keyboard-convention — whose keyboard a keyboard shortcut writes (KBS-2): the ambient `data-tanrei-keyboard-convention`
//                 across shadow roots, the platform's, one page-wide watcher; the chords' attribute converter; and the
//                 internal event a keyboard shortcut tells its host with (KBS-12, a menu item's aria-keyshortcuts)
//   item-update — notifyItemUpdate(): an item tells its container a prop it reads changed, an internal event kept out of
//                 the manifest (segment, list item, menu item, suggestion, tab); CoalescedSync, the container's side: one
//                 re-read of its items per turn, however many said they changed (a build of N items is O(N), not O(N²))
//   work-count  — countWork(): a debug build counts a piece of work on globalThis.__tanreiCounts, for the performance
//                 tests to hold as a count
//   group-item  — the internal channel between a button group and its Buttons and icon buttons: GroupItemController
//                 (where the item sits), groupItemStyles() (its corners, width and hit area in the group), GROUP_PLACE;
//                 a toolbar's items are `row` items of it, their hit areas capped at the measured half-gaps (TBR-9);
//                 a dialog gives its actions their variant through it (DLG-20; HOST_VARIANT, a popover's), and a host that draws a
//                 Button on a colored surface of its own gives it a tone (HOST_TONE, giveTone(), BTN-45)
//   actions     — ActionPlacement and actionBoxStyles(): the actions at the foot of a dialog or a side sheet, placed by
//                 their flags as a full-width Button group places its items (BGR-13…19) into three hand-assigned slots,
//                 row or column by fit, each given the host's variant (DLG-10, DLG-20, SSH-11, SSH-17); ActionWatch, what a
//                 host that lays them out in a resize observer's report watches of them (their labels) and lets go of
//                 while it does (a popover's, a dialog's, a side sheet's, a date-time picker's); compChoice(), and
//                 compChoices() for several with one computed style
//   destination — the destinations of a navigation region (bar, drawer): DestinationsController (selection, change /
//                 reselect, reports) and destinationStyles() (a bar's item)
//   navigation-destination — NavigationDestination, a bar's item: a module of its own, so that a bundle that takes only
//                 the region's side (the drawer) does not carry the class
//   native-text — NativeTextController: a component's value and its native text element kept in step around an input
//                 method (text field, search: TXF-1, TXF-4, SRC-4)
//   composition-end — CompositionEnd, isCompositionInput(): what an engine reports for an input method's composition
//                 after its end (Firefox's last input, the committing key WebKit reports late), told by what it is, never by a timer
//   calendar-date — Gregorian dates and times of day as parts, without a time zone: parsing and writing ISO 8601, adding
//                 days and months, the month's grid of 42 cells, the clock's hours and minute steps (CAL-*, DTM-8, DTM-17)
//   locale-date — dates and times in the locale's forms: typed in its numeric form and held as ISO 8601 (formatValue(),
//                 valuePattern(), readText(), isoValue(), withinRange(), ambientLocale(), localeDirection(): TXF-28 …
//                 TXF-31), and drawn as a row of segments (valueRow(), unitName(), monthName(), yearText(): TXF-42,
//                 TXF-47); the calendar's names, digits and first day of the week (CAL-4, CAL-24); the clock's hours,
//                 separator, period names and preferred cycle (DTM-14, DTM-16, DTM-38)
//   system-watch — SystemWatchController: renders its host again when the document's root switches the design system,
//                 for a choice of kind drawn from script (a calendar's arrows, a picker's actions)
//   modal       — modalLayer: the modal `<dialog>`s of Tanrei's surfaces open in the window (openModal adds, closeModal deletes), the topmost of which a snackbar is shown in (SNK-38);
//                 modalLayer.opener(): where focus goes back when a surface opened now closes, a surface of the same turn that owes focus (owesFocus) included;
//                 openerFor(): where focus goes back when a region of the page opened now under modal surfaces closes;
//                 deepActive(), tabbables(), trapFocus() and holdPageScroll(): what every modal overlay (dialog, drawer) does;
//                 SCROLL_HOLD_INSET: the room the window gains on each side while the scroll is held, for what is fixed to it;
//                 windowBox(): where the window's own box stands, which what is fixed to it is laid out in — not the root's
//                 clientWidth, which leaves out no gutter the scroll hold keeps (Chromium) — and the width `100vw` resolves to;
//                 focusWithin() and returnFocus(): focus inside a host, and given back to its opener (the sheets);
//                 focusLost(): focus on nothing, the page or a removed element — the one focus a late answer may move;
//                 hasFocusVisibleOption(): whether focus() reads `focusVisible`, before a focus is given as a pointer's;
//                 pressGivesFocus(): where it does not, a press on the element that has focus gives it again, as a pointer's
//   contained-wheel — containWheel(), containedWheel: a wheel toward an end a scroller already stands at is cancelled,
//                 so that it does not reach the page where Gecko's wheel transaction has let `overscroll-behavior` go
//   modal-exit  — openModal(), closeModal(), modalExitStyles(): a modal <dialog> closes at once (focus goes back) and stays
//                 drawn in the top layer, inert (or, `interactive`, taking focus and the pointer), until its exit has
//                 played, its scrim gone from the first frame (MDL-7, MOT-8), in every engine; opened before the
//                 document's first paint, it and its scrim are drawn open at once (MOT-4); atOnce(): a change of a
//                 dialog with no transition on it or
//                 its scrim (a dialog drawn in place, opened before that paint)
//   modal-order — openInOrder(): where a modal surface opens (MDL-8): in the write that follows the turn's reads; before
//                 the document's first paint, every surface asked by then in the document's order — in the first
//                 frame's read phase where one of them asked for it
//   scrim       — scrimFilter() and SCRIM_FILTER: a modal surface's scrim blur as a backdrop filter only where there is
//                 a blur to draw (MDL-1); sheetScrimStyles(): a sliding sheet's or a centred dialog's scrim, fading in
//                 in step with its entrance (MDL-7), over the cross-fade that replaces it where motion is reduced
//                 (MOT-6), and taken away at once as it closes (MOT-8, modalExitStyles())
//   sheet       — what the sheets share (bottom sheet, BSH-5, BSH-9; side sheet, SSH-4): SheetDrag (slop, following,
//                 velocity), the fling and slop constants, stoppedBefore() and POINTER_STOPPED_TIME (a still pointer's
//                 release is no fling, for every drag that flings), modalSheetKeys() (Escape and the trap), closeRequestReason()
//                 (Escape or back), keyboardCover(), onBackdrop() and sheetFocusTarget()
//   separation  — sys.behavior.separation as a component reads it: separationHost() (the attribute over the
//                 component token, as `--_separation` on the host), whenGap() (the gap form's rules: a style query, and
//                 `data-separation` where a browser has none), separationOf(), syncSeparation()
//   divider-visibility — sys.behavior.divider-visibility as a component reads it (APB-18, DLG-24, POP-38, SSH-23):
//                 dividerVisibilityHost(), whenScroll() (the scroll form's rules), dividerVisibilityOf(),
//                 syncDividerVisibility()
//   follow      — FollowController: an overlay placed by script follows its anchor by events (scroll, resize, sizes, a place
//                 that changed with no event, a motion beginning), frame by frame only while something moves (TIP-9,
//                 MNU-2, FBM-13, SRC-7, DTM-2), and says when its anchor is no longer drawn (anchorUndrawn(): out of the
//                 page, display none, visibility hidden, skipped by content-visibility; MNU-65, DTM-51), or waits for one
//                 not drawn since the overlay was shown (anchorDrawn(), start(true), drawn(); POP-5); given changed(), a
//                 frame's check is read in the frame's read phase
//   disclosure  — lineArrow(): the arrow key toward the end or the start of the line, for a row that opens and closes what is
//                 under it (a navigation drawer's group, NVD-45; an accordion's header, ACC-11)
//   placement   — placeAnchored(): where a surface that opens beside a control goes (the thirteen placements, offsets,
//                 flipping, shifting, holding, the arrow's point: TIP-9, TIP-22…25, POP-2…5); anchorGone() (the anchor
//                 removed, hidden or out of sight); the attributes of `offset`, `cross-offset` and a true/false/unset choice;
//                 visibleViewport() (the visible part of the window, above the on-screen keyboard), surfaceCap() (a
//                 product's `max-block-size` on a placed surface) and surfaceCapKey() (what that is resolved from, read
//                 alone); placeMenu(), placeAtPoint() and placeSubmenu() (a menu's kind of surface: MNU-2, MNU-46,
//                 MNU-47, MNU-61, DTM-2)
//   arrow       — arrowStyles(), shadowLayers(), shadeFilter() and shadeOn(): the arrow of an anchored surface, one shape with it
//                 under one elevation (TIP-25, POP-10); arrowOutlineStyles(): its outline in forced colors (POP-32)
//   compact-sheet — CompactWindow, compactProbeStyles() and sheetLookStyles(): a compact window, and the bottom sheet's
//                 appearance a popover and a dialog take there (POP-39, POP-41, DLG-17, DLG-18)
//   anchored    — AnchoredSurfaceController and anchoredSurfaceStyles(): a surface presented in the top layer, placed
//                 beside its anchor, limited to the room, following it, with its open and close motion (POP-1…5,
//                 POP-7, POP-8, POP-26, POP-27, POP-36); what a select, a combobox and a color field stand on
//   motion      — docs/architecture/motion.md in code: appearStyles() and AppearController (the one appearance of a
//                 surface, its entrance skipped before the first paint — documentPainted(), MOT-4 — turned round from the
//                 value shown, exit() resolved by its transitions), AnimatedSize (a box whose size follows its content,
//                 anchored, clipped, MOT-5), Settle with settleStyles / settleRule() (styles/motion.ts: no transition in
//                 an element's first frames, MOT-3), holdStillPointer() (no hover transition in what a surface holds
//                 until the person acts after it opened: a pointer at rest is over it from the first frame; the rule is
//                 stillPointerStyles, which an element that draws nothing under a pointer leaves out)
//   first-paint — documentPainted() and afterFirstPaint() (MOT-4), apart from motion so that what waits for the first
//                 paint to read the layout does not bring the motions; motion re-exports them
//   element     — TanreiElement and TanreiLightElement (element.ts): the base every element extends, which settles it
//                 (MOT-3) — settleStyles composed last in a shadow root; the build writes settleRule() into a light-DOM sheet;
//                 TanreiElement keeps a focus() that lands nowhere while it, or what holds it, has an update to draw, until
//                 it has drawn (delegateFocus(): where an element's focus goes; forgetKeptFocus() for its own blur();
//                 focusKept() for a script that tries elements in turn)
//   dismiss     — DismissController: Escape (the topmost surface alone, after everything inside heard the key), a press
//                 outside and focus leaving ask the host to close (POP-21, POP-23), once for one act of the person's
//                 (RequestsPerAct, which a surface that asks for reasons of its own keeps too); registerOverlay() and
//                 logicalAncestors(): an overlay opened from inside a surface is that surface's own (POP-24)
//   overlay-focus — focusOverlay(), tabThroughOverlay(), returnOverlayFocus(): focus into, through and back from an
//                 operated overlay that is not modal, as if it stood directly after its opener (POP-19, POP-20, POP-22);
//                 watchPress(), focusedByAnchorPress() and focusLostFrom(): focus a press on the anchor gives an element
//                 that holds it (WebKit gives a pressed button none) has not left the overlay, and is lost from it
//   direction   — DirectionController, DIRECTION_PROBE and directionProbeStyles: a script told when the layout direction it
//                 inherits changes (an ancestor's `dir`, at run time), for what it wrote physically (carousel, slider);
//                 DirAttributeWatch and directionOf(): the same for a light-DOM element, which has no shadow root to
//                 hold the probe (table, tree view)
//   field       — a field and the control it frames, in different trees: FieldControlController (the control asks with
//                 the composed `tanrei-field-connect` event and writes the name, the description and the states it is
//                 told), FieldProviderController (the frame answers, tells of every change, and takes back),
//                 giveAttributes() / takeBack() for an element that does not ask (FLD-8, FLD-10, FLD-11, FLD-14, FLD-23,
//                 FGR-8, FGR-14). The frame's rows and styles are `primitives/field-frame.ts` (one control: a field, and
//                 every component that is a field itself) and `primitives/field-group-frame.ts` (a set: the field group
//                 and the radio group); they draw the requirement tag with the Tag component, so they are imported by
//                 path and are not part of this file
//   form-disabled — FormDisabledController: a form-associated element reads a fieldset's part of its disabled state
//                 from the platform where it renders, and draws again only when the platform's word changes what was
//                 drawn; takeFormDisabled(): the Button's own, after the update under way
//   disabled-while-focused — waitsWhileFocused(): the `disabled` attribute of a form-associated element that holds focus
//                 waits until focus has left it, at most a frame, so focus leaves when the platform's own control's
//                 would in every engine (the Button)
//                 disabledWaitsWhileFocused(Class) gives a class the overrides; FocusedStop keeps a part's own tabindex a frame
//   autofocus   — focusedAtFirst(Class), wantsAutofocus(): `autofocus` on an element that is not focusable itself, at the
//                 page's first load
//   natural-height — naturalHeight(): an overlay's uncapped height, measured without lifting its cap, which would drop its
//                 list's scroll offset (menu, date picker, search)
//                 layoutSize(): a box's size as laid out — fractional, untouched by a transform — which an overlay is
//                 placed by, so an edge aligned to the anchor's is not a snapped pixel off it
export { iconGlyph } from '../styles/icons.js';
export { cornerRadius, shape } from '../styles/shape.js';
export { type OpenAxis, OpenAxesController, type OpenAxesOptions } from './axes.js';
export { OwnSize, SIZE_LADDER, SizeConsumerController, SizeProviderController, drawnSizeAt, drawnSizeAxis, forwardedOwnSize, nearestSize } from './size-cascade.js';
export { BEHAVIOR, PRESSED_FEEDBACK, type PressedFeedback, choice, pressedFeedback } from './behavior.js';
export { FormDisabledController, type FormDisabledHost, isDisabledControl, takeFormDisabled } from './form-disabled.js';
export { type DisabledHost, FocusedStop, disabledWaitsWhileFocused, endsWaiting, waitsWhileFocused } from './disabled-while-focused.js';
export { focusedAtFirst, wantsAutofocus } from './autofocus.js';
export { type FocusRingOptions, type FocusSelector, focusGlow, focusGlowEnds, focusRing, focusRingBox, syncFocusStyle } from './focus-ring.js';
export { drawnAsNoElement } from './no-element.js';
export { PressController, type PressOptions, type PressedBy, pressHold } from './press.js';
export { type Point, type RippleTokens, fadeRipple, rippleStyles, startRipple } from './ripple.js';
export { type StatePaints, type StateSelector, stateRules } from './states.js';
export { arcStyles } from './arc.js';
export { RANGE_SIZES, RANGE_VARIANTS, rangeAxes, rangeClasses, rangeDirection, rangeOf, rangeTrackStyles, renderRangeBar, renderRangeRing } from './range-track.js';
export { DELEGATED_RELATIONS, DELEGATED_STATES, DelegatedAriaWriter, type DelegatedName, type DelegatesAriaOptions, type OwnAria, ariaAttribute, asComponent, delegatedAria, delegatedNames, delegates, delegatesAria, holdsProductName, nameHost, namedByProduct, ownedNames, syncDelegation } from './delegated-aria.js';
export { OUTSIDE_FOCUS_ORDER } from './focus-order.js';
export { DIRECTION_PROBE, DirAttributeWatch, DirectionController, directionOf, directionProbeStyles } from './direction.js';
export { lineArrow } from './disclosure.js';
export { PendingGlyphs, isGlyphProbe } from './glyph-pending.js';
export { FacesWatch, type FacesChanged } from './faces.js';
export { FollowController, type FollowOptions, anchorDrawn, anchorUndrawn } from './follow.js';
export {
  ANCHORED_PLACEMENTS,
  type AnchoredArrow,
  type AnchoredBox,
  type AnchoredInput,
  type AnchoredPlace,
  type AnchoredPlacement,
  type AnchoredSide,
  type MenuBox,
  type MenuPlacement,
  type NamedSide,
  type PlacementViewport,
  type ViewportBox,
  anchorGone,
  anchorOutOfSight,
  choiceAttribute,
  crossOffsetAttribute,
  fromViewportRight,
  numericAttribute,
  placeAnchored,
  placeAtPoint,
  placeMenu,
  placeSubmenu,
  surfaceCap,
  surfaceCapKey,
  usableLength,
  viewportKey,
  visibleViewport,
} from './placement.js';
export { type ArrowStyleOptions, type ShadowLayer, arrowOutlineStyles, arrowStyles, shadeFilter, shadeOn, shadowLayers } from './arrow.js';
export { CompactWindow, type SheetLookOptions, compactProbeStyles, sheetLookStyles } from './compact-sheet.js';
export { type AnchoredStyleOptions, AnchoredSurfaceController, type AnchoredSurfaceOptions, anchoredSurfaceStyles } from './anchored.js';
export {
  AnimatedSize,
  type AnimatedSizeOptions,
  type AppearControllerOptions,
  AppearController,
  type AppearOptions,
  type AppearOrigin,
  type AppearRole,
  type AppearTiming,
  type SizeAnchor,
  type SizeAxis,
  Settle,
  afterFirstPaint,
  afterTwoFrames,
  appearStyles,
  documentPainted,
  holdStillPointer,
  motionReduced,
  sizeTransitionsOf,
  watchMotionReduced,
} from './motion.js';
export { APPEARING, REDUCED_MOTION_ATTRIBUTE, SETTLING, STILL_POINTER, reducedMotion, settleRule, settleStyles, stillPointerStyles } from '../styles/motion.js';
export { TanreiElement, TanreiLightElement, focusKept } from './element.js';
export { DismissController, type DismissOptions, type DismissReason, type OverlayEntry, RequestsPerAct, logicalAncestors, overlayDepth, registerOverlay } from './dismiss.js';
export { type OverlayTabOptions, focusLostFrom, focusOverlay, focusedByAnchorPress, keepOverlayFocusAfterPress, quietFocus, returnOverlayFocus, tabThroughOverlay, watchInput, watchPress } from './overlay-focus.js';
export { hostAria } from './host-aria.js';
export {
  FIELD_CONNECT,
  FIELD_CONTROL,
  type FieldConnection,
  FieldControlController,
  type FieldControlOptions,
  FieldProviderController,
  type FieldProviderOptions,
  type FieldSays,
  type FieldState,
  type PlainGift,
  composedContains,
  giveAttributes,
  namesItself,
  takeBack,
  takesRequired,
} from './field.js';
export { DRAWN_WIDTH, GlyphDrawnController } from './glyph.js';
export { GeneratedGlyphMirror, type GlyphMirrorOptions, GlyphMirrorController, type GlyphMirroring, MirrorWordController, activeIconSet, generatedGlyphMirrors, glyphMirrors, glyphName, hearsMirrorWord, markGlyph, mirrorWordOf, observeIcons, watchIconSet } from './glyph-mirror.js';
export { report } from './report.js';
export { type MissingWord, type TanreiWords, type WordKey, WordsController, missingWords, setWords, watchWords, wordFor, wordMissing } from './words.js';
export { type MissingValueKind, type OwnWords, browserMissingMessage, missingValueMessage } from './missing-value.js';
export { AvailabilityController } from './availability.js';
export {
  SELECTION_STATES,
  SelectionController,
  conditionStates,
  type SelectionHost,
  conditionBlock,
  markConditionChange,
  recolorTiming,
  selectionContainerShape,
  selectionRippleOrigin,
  selectionLabel,
  selectionState,
  selectionStates,
} from './selection.js';
export { TARGET_CAPS, minimumTarget, neighbourTarget, rowTargets } from './target.js';
export { type CutTextContent, CutTextTip, type CutTextTipOptions, type CutTextTooltip, TipWait, isCut } from './cut-text.js';
export { KeptLengths, type LaidOut, keptLength, keptSpaces } from './kept-length.js';
export { type ItemRowOptions, itemRowStyles, rowTarget } from './item-row.js';
export { type LabelBegins, RovingKeys, type RovingItem, TYPEAHEAD_WINDOW } from './roving.js';
export { answersByWhatItIs, answersPress, findInteractive, pressTakenWithin, slottedInteractive } from './interactive.js';
export { VisibilityController } from './visibility.js';
export { ShowDelay, type ShowDelayHost, milliseconds, unusableMilliseconds, usableMilliseconds } from './show-delay.js';
export { cssZoom, layoutScale, writtenWidth } from './layout-scale.js';
export { deepActive, focusLost, focusWithin, hasFocusVisibleOption, holdPageScroll, modalLayer, openerFor, pressGivesFocus, returnFocus, SCROLL_HOLD_INSET, tabbables, trapFocus, windowBox } from './modal.js';
export { containWheel, containedWheel } from './contained-wheel.js';
export { LEAVING, type ModalMoves, atOnce, closeModal, isLeaving, modalExitStyles, openModal } from './modal-exit.js';
export { openInOrder } from './modal-order.js';
export { SCRIM_FILTER, type SheetScrimOptions, scrimFilter, sheetScrimStyles } from './scrim.js';
export {
  POINTER_STOPPED_TIME,
  SHEET_FLING_VELOCITY,
  SHEET_TOUCH_SLOP,
  SheetDrag,
  type SheetDragStep,
  closeRequestReason,
  keyboardCover,
  modalSheetKeys,
  onBackdrop,
  sheetFocusTarget,
  stoppedBefore,
  watchEscape,
} from './sheet.js';
export { type NativeText, NativeTextController, type NativeTextOptions } from './native-text.js';
export { COMPOSITION_INPUT_TYPES, CompositionEnd, isCompositionInput } from './composition-end.js';
export {
  DATE_KINDS,
  type DateKind,
  FALLBACK_LOCALE,
  ambientLocale,
  asciiDigits,
  clockFor,
  formatValue,
  fullDateText,
  headerDateText,
  hourText,
  isoValue,
  localeDigits,
  localeDirection,
  localeFirstDay,
  localeHourCycle,
  longWeekdays,
  minuteText,
  monthName,
  monthYearText,
  narrowWeekdays,
  numberText,
  periodNames,
  periodPlace,
  readText,
  type RowPart,
  type SegmentUnit,
  supportedLocale,
  timeSeparator,
  timeText,
  todayName,
  unitName,
  valuePattern,
  valueRow,
  withinRange,
  yearText,
} from './locale-date.js';
export * from './calendar-date.js';
export { SystemWatchController } from './system-watch.js';
export {
  DIVIDER_VISIBILITIES,
  DIVIDER_VISIBILITY_VALUES,
  type DividerVisibility,
  type DividerVisibilityProp,
  dividerVisibilityHost,
  dividerVisibilityOf,
  isDividerVisibility,
  syncDividerVisibility,
  whenScroll,
} from './divider-visibility.js';
export { SEPARATIONS, SEPARATION_VALUES, type Separation, type SeparationProp, separationHost, separationOf, styleQueries, syncSeparation, whenGap } from './separation.js';
export { afterClick } from './after-click.js';
export { LONG_PRESS, TOUCH_SLOP, swallowRelease } from './long-press.js';
export { SUBMIT_BUTTON, type SubmitButtonState, defaultButton, markPassingSubmitter, pressDefaultButton, watchNativeInputs } from './default-button.js';
export {
  DISABLED,
  LINK_KEYS,
  LINK_MARK,
  LinkController,
  type LinkForm,
  type LinkOptions,
  type LinkProps,
  type LinkRefusal,
  type TanreiLinkTarget,
  linkAttributes,
  linkForm,
  linkRel,
  readDestination,
  readTarget,
  styledAsAnchorToo,
} from './link.js';
export { layoutSize, naturalHeight } from './natural-height.js';
export { parseValues } from './values.js';
export { CoalescedSync, notifyItemUpdate } from './item-update.js';
export { cancelPhaseRead, readInPhase } from './read-phase.js';
export { type PhaseRead, readTogether } from './read-together.js';
export { countWork } from './work-count.js';
export { type FilledRun, type FilledSentence, type PlaceFaults, fillPlaces, placeFaults, reportPlaces } from './places.js';
export {
  ACTION_COLUMN,
  ACTION_ROW,
  type ActionArrangement,
  type ActionMeasure,
  ActionPlacement,
  type ActionRun,
  ActionWatch,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  type ButtonSize,
  actionBoxStyles,
  assignSlot,
  closeHeights,
  type CompChoices,
  compChoice,
  compChoices,
  giveSize,
  giveVariant,
  type HeldWatch,
  whenChosen,
} from './actions.js';
export {
  GROUP_AVAILABILITY,
  GROUP_ITEM,
  GROUP_ITEM_PROPERTIES,
  GROUP_PLACE,
  type GroupItem,
  GroupItemController,
  type GroupPlace,
  HOST_TONE,
  HOST_VARIANT,
  giveTone,
  groupItemReset,
  groupItemStyles,
  type PlacingGroup,
  type Tone,
  type ToneHost,
  type VariantHost,
} from './group-item.js';
export {
  DESTINATION_UPDATE,
  type Destination,
  type DestinationContext,
  DestinationsController,
  type DestinationsHost,
  type TanreiLabelVisibility,
  type TanreiNavigationChangeDetail,
  badgeDescription,
  destinationStyles,
  notifyDestinationUpdate,
} from './destination.js';
export { NavigationDestination } from './navigation-destination.js';
export {
  BOUND_CHORDS,
  type Binding,
  type ConventionReader,
  KEYBOARD_CONVENTION,
  type KeyboardConvention,
  SHORTCUT_UPDATE,
  WAITING_FOR_CHORDS,
  ambientConvention,
  chordPressed,
  chordsConverter,
  chordsOf,
  parseChords,
  platformConvention,
  readBinding,
  takesText,
  unwatchConvention,
  watchConvention,
} from './keyboard-convention.js';
export { type DrawnChord, type DrawnKey, drawnChords, writeChord, writeChords } from './keyboard-writing.js';
export { FILTER_SETTLE_MS, completionOf, containsText, filterWords, holdsWords, labelBegins, letters, matchRun, sameText } from './filter.js';
export { type IndicatorDragOptions, IndicatorDragController, type IndicatorPlace, type IndicatorStop, indicatorChoice, indicatorPlace } from './indicator-drag.js';
export { type SharedChoice, keepInPlace, remember, remembered, sharedChoice } from './shared-choice.js';
export { flatParent } from './flat-tree.js';
export { type BusyParts, announceBusy, busyArc, busyReducedStyles, busyStatus, busyStyles } from './busy.js';
