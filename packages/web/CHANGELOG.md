# @tanrei/web

## 0.1.0-next.2

### Minor Changes

- eda9a30: The presets other than the default system move out of `@tanrei/web` into a package of their own,
  `@tanrei/web-gallery`, which depends on `@tanrei/web` at the same version and is versioned with it. A product on the
  default system no longer installs the presets' stylesheets (about 3.3 MB of CSS); a product on a preset installs one
  package and imports one entry.
  
  What broke (no alias is kept):
  
  - `import '@tanrei/web/m3-like'` and `import '@tanrei/web/cupertino'` → `import '@tanrei/web-gallery/m3-like'` and
    `import '@tanrei/web-gallery/cupertino'`.
  - `@tanrei/web/systems/<id>.css` (`m3-like`, `cupertino`, and the root `core`) → `@tanrei/web-gallery/systems/<id>.css`,
    with any `systems/<id>.<sheet>.css` written for a system that moves a width.
  - `@tanrei/web/systems/<id>.components.json`, `@tanrei/web/systems/<id>.theme-color.json` and
    `@tanrei/web/custom-elements/<id>.json` of a preset → the same paths under `@tanrei/web-gallery`. The default
    system's (`systems/tanrei.components.json`, `systems/tanrei.theme-color.json`, `custom-elements/tanrei.json`) stay
    in `@tanrei/web`.
  - The components manifests name the new entries: a preset's components are imported from
    `@tanrei/web-gallery/<id>` (`web.import`). Their own modules (`@tanrei/web/components/<name>`) and
    `@tanrei/web/all` stay in `@tanrei/web`.
  
  `@tanrei/web-gallery` is new: the presets' stylesheets, entries, components manifests, theme colors and elements'
  manifests.

### Patch Changes

- 9b20cd1: Dialog, side sheet and date-time picker: when a web font for the actions' labels finishes loading and the longer labels
  no longer fit a row, the actions now turn to a column in the frame that first draws the labels in that font, in every
  browser. Before, they stayed a row until something else changed the size of the
  dialog, the sheet or the picker: an action that shares the row keeps its width while its label grows, so the action's
  own size gave no signal, and the date-time picker watched no action at all. Each of them now watches the label inside
  every action (the Button's `label` part), as the popover does, and lays the actions out in the resize report of that
  frame; while it changes their size it stops watching what it changes, and watches it again in the next frame. The
  popover's way of doing this is now one shared piece (`ActionWatch`), used by all four; the popover behaves as before
  (DLG-10, SSH-11, DTM-34, POP-7, POP-15).
- e0b9554: Popover, Menu and Date-time picker: a press on the anchor of an open surface whose anchor stands in a non-modal dialog
  now closes it once, through the anchor's own toggle. WebKit gives a pressed button no focus: it gives focus to the
  nearest element that holds the button and takes focus, here the dialog. The open surface took that for focus leaving
  it, emitted `close` with the reason `focus-out`, and the same press then opened it again. Focus that a press on the
  anchor or the opener gives an element that holds it is no longer focus leaving the surface. It counts as focus lost
  from the surface, which goes back to the anchor or the opener when the surface closes (POP-21, POP-22, MNU-1, MNU-5,
  DTM-4, DTM-5).
- 1e60db4: Popover, Select and Combobox: an anchored surface placed while its anchor has no box no longer keeps the side it took
  there. A popover written open with `placement="top"` inside a dialog that the page's markup writes open used to be
  placed before the dialog was shown. Its anchor stood nowhere then, so there was no room above it, and the popover took
  the bottom side. It kept that side after the dialog was shown, because POP-5 keeps a side while it has room. A side
  taken against an anchor with no box is now dropped, and the first placement against the drawn anchor chooses its side
  afresh (POP-2, POP-3, POP-5).
- 75c3f53: Select, Combobox and Popover: a surface whose anchor has not been drawn since it opened now waits for the anchor
  instead of treating it as gone. A select or a combobox written open inside a dialog that the page's markup writes open
  used to close its list at load: its container had no box until the dialog was shown, and that read as a container out
  of sight (SEL-24, SEL-27, CMB-22). A popover in the same place stayed open, but it went into the top layer before the
  dialog did and was drawn under it. The surface now stays out of the top layer, and hears no Escape, press outside or
  focus leaving, until its anchor is drawn and in sight. Then it is placed beside the anchor, above the dialog, and plays
  its entrance. An anchor that goes once it has been drawn still closes the surface with the reason `anchor-hidden`
  (POP-5). The specs of the three components say so.
- c358743: A surface opened whole at once (drawn in place, or switched from one presentation to another) while its host has an
  update pending no longer starts its entrance's transition. It was made whole only in that update, and a read of the
  style before it — another component's in the same turn — started the entrance there, which the update then finished at
  once: a popover crossing back from a sheet to its anchor ran its fade when anything asked it to render again in that
  turn (a token written on the document's root as the sheet gave the page's scroll back). Its transitions are now held
  until that update, with no read of the style.
- 43c6b8a: Embedded text input and chat composer: a width that changes while a multi-line input's height moves now ends that
  motion in the frame's read phase, before any resize observer's report. Before, the input ended it inside the report of
  its own text area, so the box around the text area changed size after the frame had reported every box above it. A
  page's own resize observer on a box above the input was then left undelivered, and the browser raised "ResizeObserver
  loop completed with undelivered notifications" in Chromium, Firefox and WebKit. Now, while the height moves, each
  frame's read phase checks whether the width, the line or the placeholder's lines changed, and ends the motion there.
  The change still lands in the frame it happens in (ETI-9), and the report only reads the number of lines.
- d6b1733: Button with menu: the element's documentation (`custom-elements.json`, and the API tables built from it) now lists the
  four inherited custom properties each half reads for the reach a product gives its hit area —
  `--tanrei-target-cap-start`, `--tanrei-target-cap-end`, `--tanrei-target-cap-top` and `--tanrei-target-cap-bottom` —
  as the button's does. The behaviour is unchanged; only the documentation was missing them.
- 4311826: Calendar: a year view first drawn where it is not laid out now opens scrolled as CAL-7 says once it is shown, with the
  displayed year's row third in view. This covers a calendar in a dialog that is not open yet, and a Date and time picker
  that opens in the page's first frame. Before, the list had rows of no height to scroll by, so it stayed at its top.
  Focus then scrolled the year into view wherever it fell, which was the fourth row in a picker written open in a page's
  markup. The list is watched until it has a size, and scrolled before that frame is painted.
- 9fd9242: Chat composer: while it is empty and shows its placeholder, a letter spacing given to its typing area's tokens, on the
  instance or on the root, no longer makes the browser report "ResizeObserver loop completed with undelivered
  notifications". The typing area grows to the placeholder's lines in the resize report of the placeholder's copy, below
  the typing area the chat composer watches for its line. The chat composer now stops observing the typing area when the
  typing area says its number of lines is about to change, and observes it again in the next frame.
- 636b3fb: Chat composer: when its width turns its layout between inline and stacked inside a box the page watches with its own
  resize observer, the browser no longer reports "ResizeObserver loop completed with undelivered notifications". The
  layout was decided in the resize report of the capsule's width and changed the capsule's height after the page's box
  had been reported. The stylesheet now draws the layout from the capsule's own width: the width under which it is
  stacked (the larger of `layout.inline-min-width` and what the inline layout needs beside the typing area) is measured
  as before and written as a container query, and the report only puts the parts in the order drawn, for the focus
  order. The turn is still drawn in the frame of the width's change, and every layout is drawn as before, box for box.
  
  In a box as wide as its content (`width: fit-content`, an `auto` grid track, an inline block, a flex column that does
  not stretch it) a chat composer is still as wide as its parts, with the typing area as wide as its placeholder on one
  line, in the layout that width draws: the query container is a box round the line inside the capsule, and the element
  writes the line's least and most widths, as it measures them, beside it. One width there differs from before: with a
  counter, the counter is counted as wide as it is with `maxLength` characters, as for the layout, so the width no longer
  follows the count as the person types.
- b733777: Cloak: two elements no longer change height when they are defined.
  
  - A Button in an Empty state's actions whose label is longer than its line (EMP-6, EMP-11) is held at the line's width
    and wraps its label, its lines centred between the size's block paddings, as it is drawn once both elements are
    defined. It used to be held on one line, so a label of three lines in a column of 14rem was 36 px high before and
    68 px drawn, and the page below it moved.
  - A keycap that holds no keys of its own stands on the baseline of the text beside it at the height its label is drawn
    at (KBS-15). The empty line that sets its baseline is now a line of the label's text role, its line height included,
    so an engine rounds it as it rounds the drawn label. It used to be a line of no height, and a small cap stood up to a
    pixel higher than drawn: in Cupertino, in Chromium, the line of text that held two small shortcuts was 20.5 px high
    before and 21.48 px once they were defined. The held cap is as high as the drawn one: its size's height, or that
    line where it is taller, to which the edges add only their difference, as the element draws them.
- 4db4313: Code block: `comp.code-block.syntax.max-length` is now read as the number it computes to. A system or a product that
  writes it as an expression (`calc(10 * 3)`, or a `var()` of a property holding one) limits highlighting exactly as the
  plain number does (COD-31). Before, the block parsed the custom property's computed value, which is the text as
  written: an expression read as no number, so the code was highlighted whatever its length. The value is read through
  a probe's `flex-grow` and `flex-shrink`; a value that is no number still limits nothing.
- c7df6dd: Date-time picker: in a window so short that the header and the actions leave the body less room than a line, the whole
  picker now scrolls as one — the header and the actions with the body — as DTM-36 says. Before, the body was squeezed to
  a strip a few pixels tall between a header and actions that never moved, because the length of a line was read from a
  custom property, whose computed value is the expression it is written as, and so as 0. When the picker turns to
  scrolling whole, or back, in a resize report, it stops watching its parts until the next frame, so the browser reports
  no "ResizeObserver loop completed with undelivered notifications".
- 4756a5e: Popover, Select, Menu, Combobox and Tooltip: a close asked for by a press outside that the product declined now ends
  when that press has been handled, not at the person's next press or key. Until then, focus a script moved outside
  afterwards (a product moving focus to another field, assistive technology moving it) did not ask the surface to close;
  it now asks, with the reason focus-out (POP-21). The press itself still asks once, also when it moves focus outside
  (by touch, after the finger lifts, as its click is dispatched).
- 2d7342a: Dialog: changing the container's padding (a product's `::part(container)` rule, or the padding token) or the room the
  scrolled part has (a larger headline in a short window, which makes everything scroll together) no longer makes the
  browser report "ResizeObserver loop completed with undelivered notifications". While the dialog writes what changes the
  size of the parts it watches in a resize report, it stops watching them, and watches them again in the next frame, as it
  already did when its actions turn. A dialog as wide as its actions also draws them as a row from its first frame, and a
  padding that grows keeps them a row: before, they were drawn as a column for one frame, because whether they fit was
  measured before the dialog took the width the row and the padding give it (DLG-7, DLG-10, DLG-12).
- b07083b: Navigation drawer: a collapsible modal drawer that opens while a group is open now gives focus to the selected
  destination and keeps it in view. The drawer tells its rows that it is expanded in the update that opens it, and those
  rows draw that a moment later. Focus used to be given before then. A destination inside the group was not drawn yet, so
  focus went to the dialog itself. A destination after the group was focused where the column had placed it, and the
  group's rows then pushed it out of the items' view as they unfolded. Focus now waits for the rows to draw, and the
  focused row stays wholly in view while the groups unfold (NVD-19, NVD-57).
- 8fc6fa9: Navigation drawer: the dialog of an open collapsible modal drawer now stays over its column when the column changes
  height. When the window got taller or lower, the dialog used to keep the height it opened at, so it was taller than the
  window or stopped short of the column's foot. The column is now watched while the dialog is drawn, and the dialog
  follows it (NVD-40).
- 73730ac: Navigation drawer: a section heading's height now follows the control height. `comp.navigation-drawer.heading.height`
  was four times nine and four times seven size units (36 and 28), whatever the control height; it is now the size
  ladder's medium and small step (`sys.control.height.medium`, `.small`), with no minimum target under it, since nothing
  is pressed on a heading. In the default system nothing moves (36 and 28). A product that sets its control height to 32
  gets headings 32 high, as the items under them, where they stayed 36. The m3-like and cupertino presets, whose control
  height is 40, draw a medium heading 40 high and a small one 32 (they were 36 and 28): their baselines that show a
  section heading change for that reason alone.
- 309cae9: Navigation drawer: while the groups of a collapsible modal drawer that opens with a group open are still unfolding, a
  reader who scrolls the items is no longer pulled back. The drawer keeps the focused row in view until the groups settle,
  and it used to go on doing so after the reader had scrolled, for up to the length of the opening motion. It now stops
  as soon as the reader scrolls the items themselves (a turn of the wheel, a touch that moves, or a key that scrolls), and
  the items stay where the reader took them (NVD-19, NVD-57).
- 115ca36: Navigation drawer: while the groups of a collapsible modal drawer that opens with a group open are still unfolding, a
  press on the items themselves rather than on a row (their scrollbar, taken to drag it, or their own padding) now also
  stops the drawer from keeping the focused row in view, as a turn of the wheel, a touch that moves or a key that scrolls
  already did: the items stay where the reader drags them (NVD-19, NVD-57).
- 045ed1d: Embedded text input: while a multi-line input is empty and shows its placeholder, the layout now makes it as tall as
  the placeholder's lines, between `minRows` and `maxRows`. Before, the input measured those lines and wrote its height
  inside a resize observer's report. A page's own resize observer on any box above the input was then left undelivered
  whenever a width or a letter spacing changed the number of lines, and the browser raised "ResizeObserver loop completed
  with undelivered notifications" in Chromium, Firefox and WebKit. Now the copy of the placeholder that the input
  measures is laid out in the input's box, bounded by `minRows` and `maxRows`, and the text area stands over that box
  while the placeholder shows. The height therefore changes in the frame of the change, and the report only reads the
  number of lines and sends `rowschange` (ETI-9, ETI-22). The copy's own box is no longer watched.
  
  An empty multi-line input with no placeholder is now sized by its text, as it is with a value, where the browser does
  that (`field-sizing: content`), instead of by a height the input writes.
- 4dad5af: Embedded text input: a multi-line input that is empty and shows its placeholder no longer makes the browser report
  "ResizeObserver loop completed with undelivered notifications" when its width changes. While the placeholder shows, the
  input is as tall as the placeholder's lines, which it measures and writes in the resize report of its text area. It now
  stops observing the text area for that write and observes it again in the next frame, as the dialog does with the parts
  it watches.
  
  A letter spacing given to the input's tokens, on the instance or on the root, changes the placeholder's lines without
  changing any size of the text area. The input now hears that change and grows to the placeholder's lines at once, so
  the placeholder is no longer cut (ETI-9, ETI-22). A letter spacing given to `::part(input)` still cuts the placeholder,
  because the copy the placeholder is measured on does not take the part's rules.
- 0906377: Anchored surfaces (popover, menu, docked date-time picker, tooltip, select, combobox, search view, FAB menu, slider
  value indicator): when the page changes an attribute on an ancestor of the anchor in an animation frame callback (a
  `dir`, or a class that moves the anchor), the surface now moves with the anchor in the frame that moves it. Before, the
  surface stayed where it was for that frame and caught up one frame later: a docked date-time picker whose holder turned
  right-to-left was drawn at the window's left edge while its anchor was already at the right. The follow loop now
  checks the placement in the mutation observer's report of such a change, not only in the next frame. Changes the
  component makes to its own host and shadow root are still checked in the next frame, as before (POP-5, POP-34, MNU-2,
  DTM-2).
  
  The follow loop no longer tries a fallback when an intersection observer cannot take the document as its root. Every
  browser the package supports can.
- d0d34a7: Marquee text: `comp.marquee-text.speed` is now read as the number it computes to, so a system that writes it as an
  expression (`calc(15 * 4)`) moves the text at that many pixels a second (MRQ-4). Before, the line parsed the custom
  property's computed value, which is the text as written: an expression read as no number, and the text moved at
  1 pixel a second. The value is read through the pass probe's `flex-grow`.
- 4fa9a8f: A press on the part of a menu's surface a submenu covers (MNU-47) no longer adds a `pointerup` and a `pointercancel`
  listener to the window with `once` for each press. The one the press did not end with was never taken off, so they
  piled up, one more for every such press, and Playwright's WebKit on Linux spent 6–12 ms restyling the whole document for
  each one added. The press now hears how it ends through the window's listeners the menu keeps from its connection
  (`DocumentPointerMoves`). What the press does is unchanged: it closes the submenu only and activates nothing.
- de513dd: Menu and Date-time picker: a close the product declined (it kept the surface open) no longer stops every later
  request. Each kept a flag from its first `close` until `open` changed, so after one declined close, Escape, a press
  outside, focus leaving, an activated item (Menu) and Cancel, OK or a completed choice (Date-time picker) asked nothing
  more while it stayed open, and the Date-time picker committed no choice either. Each act of the person's now asks again,
  as a Popover's does (MNU-5, MNU-6, DTM-5, DTM-6, DTM-7). One act still asks once: a press outside that also moves
  focus, and Escape that the product answers by moving focus outside, each emit one `close`.
- 820a9f2: Menu and Date-time picker: focus no longer ends on the page when the menu or a docked picker closes by a press. A press
  outside that landed on nothing that takes focus closed the surface as it went down, gave focus back to the anchor, and
  then took it from there to the page. In WebKit on macOS, a press on the anchor, which focuses no button there, took
  focus to the page before the product closed the surface, which then found focus outside itself and left it there. Focus
  now goes back to the anchor (for a menu) or to the element that had it as the picker opened, as a popover's goes back
  to its opener: focus taken from inside the surface to the page goes back as focus inside it does. Focus that was never
  inside the surface, as with a menu open from hover, stays where it is. A press that lands on another focusable element,
  such as a field, still leaves focus there. The specs of the two components say so (MNU-1, DTM-4).
- 123b7bc: Menu and Date-time picker (docked): a surface whose anchor has not been drawn since it opened now
  waits for the anchor instead of treating it as gone, as Popover, Select and Combobox already do (POP-5). A menu opened
  by script while its anchor was inside a closed dialog asked to close at once with the reason `anchor-hidden` (MNU-65),
  and a menu written open inside a dialog that the page's markup writes open was put into the top layer before the
  dialog was, so the dialog was drawn over it. A docked date-time picker did the same (DTM-51). The surface now stays out
  of the top layer, asks nothing and takes no focus until its anchor is drawn. Then it is placed beside the anchor, above
  the dialog, with any open submenus of a menu, and focus moves into it: to the menu's first item (MNU-1), or into the
  picker (DTM-3). An anchor that goes once it has been drawn still closes the surface with the reason `anchor-hidden`.
  The specs of the menu and the date-time picker say so.
- 137afb1: A surface opened or closed at the end of a long task plays its motion again in Firefox and Chromium. Both engines can
  date the first frame drawn after such a task from a refresh that fell due early in it, and the next frame from its own
  time, the task's length later: a motion played from that first frame stood at its start there and was over in the next,
  so a modal or held navigation drawer (and a collapsible one narrowing to its column), a dialog, the side and bottom
  sheets, the modal layer, the image preview, the date-time picker, a menu, a popover and the FAB menu were drawn at their
  start, then at their end, with no frame between. A frame drawn longer after its date than its date is after the frame before the task now holds them at
  their start, and the next frame plays them.
  
  The hold adds 44 bytes to the size-transition bundle (the element that animates a change of size starts its motion through the same code), within its budget of 11218 bytes now that production bundles leave out the code only debug builds run.
- ecf0a0b: Under a page clock (Playwright's `page.clock`, a test's fake timers), a surface opened or closed now plays its motion
  from the first frame callback the clock runs again. Whether a frame is drawn late was read across two clocks: the
  page's `performance.now()`, which a page clock replaces, against the document's timeline, which it does not. A clock
  held at a time ahead of the timeline made every frame callback it ran look late, so a motion stood at its start until a
  second callback, which a test that runs the clock by one frame never ran. How long after its date a frame is drawn is
  now read on one clock, from the frame callbacks' own time to `performance.now()`; in a frame the engine draws, those
  callbacks' time is the timeline's, so nothing changes outside a page clock.
- 067870f: Navigation drawer: a collapsible modal drawer written open where its column is not laid out now widens over its column
  once it is shown (NVD-40). This covers a drawer in a dialog or a sheet that opens frames after the drawer's first
  update. Before, its dialog was placed over a column of no size at the window's top-start corner, and it stayed there
  with no height when the surface was shown. The column is now watched until it has a size, and its dialog is placed over
  it before that frame is painted.
- f4a1970: Navigation drawer: a page that is still loading no longer has the browser style and lay it out for a drawer's reads
  before DOMContentLoaded. Each of these passes took 8 to 16 ms in Chromium and WebKit on a small page. What is drawn does
  not change.
  
  - The main action's report (NVD-39) is read only in a debug build: a production build reads nothing for it. In a debug
    build, until the document has been painted, it is read in the first frame's read phase.
  - Until the document has been painted, the first header button's width (NVD-38) is read in the first frame's read
    phase, and written with that phase's writes before the frame is painted, not as the header's slot tells the drawer
    what it holds.
  - A modal drawer written open in the page's markup is shown in the writes of the first frame's read phase, not in the
    write of its upgrade's turn: it is still drawn open at once, its scrim with it, and focus moves into it, in the first
    frame painted (NVD-19, MOT-4). Opening the dialog, holding the page's scroll and giving focus had the browser style
    and lay out the whole page several times while it loaded.
  - Every modal surface asked to open before the document's first paint (a Dialog, a Modal layer, a Side or Bottom
    sheet, a Date and time picker, an Image preview, a Search's view, a Popover's sheet, a modal Navigation drawer) opens
    in the first frame, together with the others, in the order they stand in the document (MDL-8): of two written open
    in a page's markup, the later is above, has focus, and gives it back on closing to where the earlier gave it. They
    opened in the order the bundle defines their elements, whatever the page's order. Where one of them is a modal drawer, all of them open in that read
    phase. Once the document has been painted, nothing changes: surfaces opened in one task open in the order of their
    updates.
  - A browser test holds a loading page with a responsive drawer (a main action and a header button) and an open modal
    drawer to no forced pass before DOMContentLoaded, apart from the responsive drawer's read of its breakpoints as it
    connects, which the test lists as known. Another holds a loading page with a Dialog and a modal drawer both written
    open, in either order, to MDL-8.
- 844486d: Navigation drawer: a standard drawer first drawn where it is not laid out now appears as NVD-57, NVD-61 and NVD-62 say
  once it is shown. Its items stand at the `scroll-offset` the product gave, and the row that shows the selection is
  brought into view. This covers a drawer in a dialog or a sheet that opens frames after the drawer's first frame. Before,
  its items had no height to scroll by in that frame, and they stayed at their start when the surface was shown. The
  items are watched until they have a size, and placed before that frame is painted. A modal drawer is unchanged: its
  opening writes the offset, and its focus brings the selection into view (NVD-19).
- 5612b2c: Popover, Select, Menu and Date-time picker: what an anchored surface keeps of a press now ends once that press has
  been handled, not at the person's next press or key. Two things lingered. A surface closed by the product for a press
  outside, after that press was over, kept waiting for the next press, so a later press that left focus on nothing
  focusable had focus put back on the opener; the opener now takes focus back only for the press that closed it
  (POP-22). And focus that a script moved, after a press on the anchor, to an element that holds the anchor (a non-modal
  dialog) was taken for the press's own and was not focus leaving; it now is (POP-21, MNU-5, DTM-5). A press is over
  once the task of its click is over (a touch moves focus after it is lifted, as its click is dispatched), at once when
  it is cancelled, and for a mouse once the task of its release is over.
- 8a94169: Pagination: a page of one digit stands in a square at every control height. `comp.pagination.container.padding-inline`
  was 8 at every height, so at a control height of 32 a small item (24 high) drew a one-digit number 25 wide. The padding
  is now derived from the small height, as a button's padding follows its own: it gives up half of what a small item loses
  below the control height's reference and is never more than `space100`. It is 8 at the default control height of 36
  and at 40, so nothing moves there, and 6 at 32, where a one-digit small item is 24 by 24. The web baselines of the
  pagination fixtures drawn at a control height of 32 change, and are recorded with the record-baselines workflow.
- e7bbd78: A popover (POP-48) and a tooltip (TIP-1) no longer add a `pointermove` listener to the document as the pointer comes
  onto them and take it off as it leaves: they follow the document's pointer moves through one passive listener, kept
  from the first popover's or tooltip's connection to the last one's disconnection (`DocumentPointerMoves`,
  `src/primitives/document-pointer-moves.ts`). Playwright's WebKit on Linux restyles and lays out the whole document,
  and paints the whole view again, after a `pointermove` listener is added to the document or taken off: on the
  documentation's Button page, in the image CI runs the browser tests in (2 CPUs), 450–500 ms each time the pointer
  crossed onto a popover's surface or off it, and a press that followed landed in that repaint. Now the pointer
  crossing a popover costs a restyle of 2–3 ms there. Nothing changes in what the popover or the tooltip does.
- 5b8528c: Popover: when only its actions change size — a face of their labels arrives, or a token or a design system is switched
  on the document's root — whether they are a row or a column, and the width of a column at their own widths (end), are
  decided in the frame that draws the change. Before, that frame drew the new labels with the old arrangement, and the
  arrangement followed one frame later. The popover now hears a face arrive (`loadingdone`, and `document.fonts.ready`
  after a layout measured while a face loaded) and a change of the root's attributes before the frame, and lays its
  actions out there. A style or token written on an action or on another ancestor, or a style sheet added, is still
  decided one frame later.
- 69180a9: Popover: the container counts its actions in one row at their own widths (POP-7) by layout alone, never by a width
  the script writes. A column of actions is drawn as a row that wraps, each action on a line of its own, so the container
  is as wide whichever way the actions stand. An action whose own width changes while the others keep their place (its
  label size set on it, a face that reaches it) now widens or narrows the container in the frame of the change, where it
  was drawn one frame late. Deciding whether the actions are a row or a column no longer changes the container's width,
  so a change of the container's width and of an action's width in the same frame cannot leave a resize observer's
  report undelivered. A change that turns the actions from a row to a column, reported by that action alone, is still
  decided in the next frame.
- 23d2e80: Popover: when a web font for the actions' labels finishes loading and the longer labels no longer fit a row, the
  actions now turn to a column in the same frame that first draws the labels in that font. Before, Firefox drew one frame
  with the new labels still in a row. The popover waited for the page's font events (`loadingdone`,
  `document.fonts.ready`), and Firefox sends them after that frame. The popover now also watches the label inside each
  action (the Button's `label` part). An action that shares the row keeps its width while its label grows, so the
  action's own size gave no signal. The popover lays the actions out in the resize report of that frame. It stops
  watching the actions and their labels while it changes their size, and watches them again in the next frame. A style
  or a token written on one action, or on an ancestor other than the root, is now laid out in the frame of the change
  too, not one frame later (POP-7, POP-15).
- 851428c: Popover: a popover that a product opens by script while its anchor is not drawn yet now moves focus in when it is
  shown beside the anchor (POP-19, POP-5). Such a popover waits out of the top layer until its anchor is drawn, for
  example inside a dialog that is not shown yet. It used to try to move focus as it opened. Inside a closed dialog the
  popover itself was not drawn, so focus did not move at all. With the anchor in a hidden section, focus moved into the
  surface and was then lost to the page as the surface left the top layer. In both cases focus never moved in once the
  popover was shown. Now the element that had focus keeps it while the popover waits. When the anchor is drawn and the
  popover is shown, focus moves to the element marked `autofocus` in it, or to its container. A popover mounted open
  still moves no focus.
- e191156: Popover, Select, Menu, Combobox, Tooltip and Date-time picker: a press now ends once it has been handled — once its
  lift, and its click where it has one, have been dispatched — not at a timer set by that click, nor at the next press or
  key for a touch that has no click. Focus a script moved right after the press — in the next frame's callback, or in a
  task of its own that ran before the timer (on Chromium by touch, about 7 ms after a tap), or at any time after a tap on
  nothing that takes a click (WebKit on Linux dispatches no click for one) — was still taken for the press's own, so a
  close the product had declined for that press stayed declined and focus moving outside asked nothing, and focus moved
  to an element that holds the anchor was not focus leaving (POP-21, MNU-5, DTM-5). Focus the press itself moves — as it
  goes down, as the mouse events and the click that follow a touch are dispatched, what their listeners do, and the focus
  a label gives its field right after its click — is still the press's, so a press outside on a label still asks once.
- a2ea1de: A switch's drag (SWT-19), a list's reordering press (LST-36) and a touch held in a menu's area (MNU-60) no longer add
  `pointerup` and `pointercancel` listeners to the window as the press begins and take them off as it ends: they hear the
  release through one passive listener of each type on the window, kept from the first such component's connection
  (`DocumentPointerMoves`). A list's touch press no longer adds a `touchmove` listener that may cancel to the document:
  the list refuses a carrying touch's scrolling in a listener on itself, on it while it is reorderable — a touch's moves
  go to the element it began on. Playwright's WebKit on Linux restyles the whole document for each such listener added
  to or taken off the window or the document: on a page of 200 buttons, 200 switches and 3,000 rows, in the image CI runs
  the browser tests in, about 70 ms for the `touchmove` one and 6–12 ms for each release one. Nothing changes in what any
  of them does, except that a list now hears a release that something else stops from going on past the window.
- 3dab194: A switch's drag (SWT-19), a list's reordering press (LST-36), a touch held in a menu's area (MNU-60) and files dragged
  within a drop zone (DRZ-7) no longer add a `pointermove` listener to the window as the press or drag begins and take it
  off as it ends: they follow the document's pointer moves through the one passive listener a popover and a tooltip use
  (`DocumentPointerMoves`). Playwright's WebKit on Linux restyles and lays out the whole document after a `pointermove`
  listener that may cancel is added to the window or the document or taken off: on a page of 200 buttons, 200 switches and
  3,000 rows, in the image CI runs the browser tests in (2 CPUs), 65–98 ms for each add and each removal, so every press
  paid for two. The list still cancels the moves of the pointer that carries an item, in a listener on itself kept from
  its construction. Nothing changes in what any of them does.
- ba3ea48: Faster first load of long pages in Firefox. Two elements the package puts in the page for an instant and then takes out
  now stand at the end of the body instead of in the root element: the probe that asks whether the browser answers style
  container queries, and the probe that reads the window's box for the navigation drawer and the page scroll hold. Firefox
  restyled the whole body each time a child of the root element was put in or taken out, because rules that look at a
  child's place among its siblings are tried on the body too. On the documentation's Button page (about 13,000 elements)
  each of those restyles cost 0.1 to 0.7 s in Firefox, and the page paid three of them as it loaded; its time spent
  styling in a profile of its first load fell from 3.4 s to 1.8 s, and its load event comes about 0.6 s sooner (median of
  six loads, 2.8 s to 2.2 s). Chromium is unchanged and WebKit slightly faster. Where the body holds what is fixed in a
  box of its own (a transform, a filter, layout or paint containment, skipped content), the probe fixed to the window has
  an offset parent there, and it is then read from the root element as before, so the box read is still the window's. In
  a document with no body, the style queries' probe answers no, and components draw their gap form from script there.
- 27e06b9: Scroll area: `comp.scroll-area.blur.layers` is now read as the number it computes to, so a system that writes it as an
  expression (`calc(2 * 3)`) draws the blur in that many layers (SCA-6). Before, the area parsed the custom property's
  computed value, which is the text as written: an expression read as no number, and the blur was drawn in one layer.
  The value is read through a probe's `flex-grow`.
- 97e28b8: Snackbar and Popover: the browser no longer logs "ResizeObserver loop completed with undelivered notifications" when
  they lay themselves out. A snackbar moved its action to its own row, or drew or took away its expand button, inside
  the report of a resize observer that watched its bar and its host, which that layout resized. A popover turned its
  actions from a row to a column inside a report that watched its container, which that turn made taller. Each now
  watches what its layout reads, never what the layout changes: the width it has (a box of no height beside the bar, or
  inside the container), and parts that lie deeper than anything the layout resizes. A layout that follows a change of
  width is still drawn in the frame of that change.
  
  Icons: a component that takes a glyph away in a render (a snackbar's expand button, as it widens) no longer leaves the
  glyph watched. The removed glyph was reported once more at no size, which raised the same error when that render ran
  inside a resize observer's report.
  
  Popover: a change of direction made in a frame callback now moves the popover beside its anchor in the frame that
  draws the change, not one frame later.
- b51dd1a: Snackbar: a change that resizes the message alone — a product's `::part(supporting-text)` rule that changes its size,
  line height or letter spacing, or a token written on an ancestor other than the root — now draws the action on its own
  row and the expand button in the frame of the change. Before, the snackbar put that layout off to the next frame, so
  the message was drawn once in the new size with the old layout. It now lays itself out in the resize report of the
  text, and while it writes it stops watching what it measures and watches it again in the next frame, as the dialog does,
  so that the browser still reports no "ResizeObserver loop" error. Snackbars now share the resize observer the dialog,
  the side sheet and the date-time picker use (SNK-16, SNK-23).
- 1aa2d5c: Snackbar: when only its text changes — its face arrives, or a token of its type or a design system is switched on the
  document's root — the action moves to its own row, and the expand button appears or goes, in the frame that draws the
  new text. Before, that frame drew the new text with the old layout, and the layout followed one frame later. The
  snackbar now hears a face arrive (`loadingdone`, and `document.fonts.ready` after a layout measured while a face
  loaded) and a change of the root's attributes before the frame, and decides its layout there. A token written on
  another ancestor, or a style sheet added, is still laid out one frame later.
  
  A snackbar drawn in place with its action on its own row, or expanded, now keeps its height while it measures its
  text. It was laid out shorter for that measurement, and in Safari the page's scroll position moved by as much and
  stayed there.
- 7e94421: Tabs: a strip that scrolls is no longer a Tab stop of its own in Firefox, which makes every scroll container without a
  tabindex one, before the tabs it holds. Tab from before the row lands on the selected tab, and Shift+Tab from it leaves
  the row (TAB-12). A tabindex kept on the strip would make it a focusable element with no role inside the tab list, so
  the strip carries `tabindex="-1"` only while a Tab key moves focus.
- 9e747ac: Tabs: the track's inset now follows the control height below the default. `comp.tabs.track.padding` was the space step
  4 whatever the control height, so a product that set its control height to 32 drew a small row of tabs 28 high (the
  label's line and 4 above and below) beside small Buttons 24 high. It now gives up half of what a small row loses below
  the control height's reference, as the rows' paddings do (`pad` of `sys.space.space75` over
  `comp.tabs.container.height.small`), and takes none of it back above the default: it is never more than
  `sys.space.space50`. It is 2 at a control height of 32, 4 in the default system as before, and 4 at 40, so a small row
  is as tall as a small Button at each of them (24, 28 and 32). The cupertino preset keeps the 4 it drew at every control
  height; m3-like keeps no inset.
  
  The rule language's `pad` takes an optional ceiling, `max` (a token in the unit of `of`), applied last:
  `min(max, max(0, of × by + (height − height₁) / 2))`. The engine evaluates it, the web writes it as `min()` in CSS, the
  native platforms receive the values, and Theme Studio and the MCP server's rule summary show it. A layer's `scale` is
  refused on a padding that has a ceiling, since the ceiling would keep it where it is: the layer sets the ceiling's token
  or the padding's value instead.
  
  `comp.tabs.primary.underline.thickness` is now `sys.border.thick` in the default system, 2 where it was 3: each tab's
  label keeps clear of the underline at the bottom edge, so with a line of 3 a small primary row at a control height of
  32 stayed 26 high. It is now 24, as a small Button is. The default system draws the underline transparent, so nothing
  it draws moves. What breaks: a product on the default system that colors the primary underline now gets a line of 2,
  the same as secondary's; to keep 3, it sets `comp.tabs.primary.underline.thickness` itself (and its small rows at a
  control height of 32 are then 26 high). The m3-like and cupertino presets keep the 3 they drew.
- 1bf3881: Toolbar: an item hidden into the overflow menu no longer keeps the place it had in the line (TBR-9, TBR-18). Before, an
  item that was the line's last one and was then hidden kept its `last` place on its Button. It is now placed nowhere in
  the line, neither first nor last and reaching nowhere, until it is shown again. Nothing changes on screen.
- 5d9df72: Toolbar: focus given back to the overflow button as its menu closes now makes that button the Tab stop (TBR-10,
  TBR-24). The toolbar heard focus on its host, where a move between two elements of its own shadow root, such as from a
  menu row to the overflow button, never arrives. Where the press that opened the menu gave the button no focus (WebKit),
  the stop stayed on the item focused before, so the toolbar had two Tab stops. It now hears focus inside its shadow
  root.
- dba5eb3: Toolbar: the open overflow menu now follows the hidden items it stands for. It used to be built once as it opened, so
  a hidden item that the product disabled or enabled, a toggle whose selection changed (a group's `value` or `values` set
  by script included), a new label or glyph, or a row of a repeated menu disabled while the menu was open still showed its
  old state there. The rows are now updated in place as their items change: the menu stays open and focus stays on its
  row (TBR-20, whose text now says so).
- bfbce2e: Toolbar: the Tab stop stays where it moved when the item it was on comes back (TBR-10). When the overflow button that
  was the Tab stop went away because no item was hidden any more, the stop moved to the first item; once the toolbar was
  short enough to hide items again, the overflow button took it back, so a change of layout that was undone moved where
  Tab enters the toolbar. An item that was the stop and was disabled, then enabled again, did the same. As in the
  WAI-ARIA roving tabindex, the stop now moves with focus, and to another item only while the one it is on cannot hold
  it. The spec says so in TBR-10.
- 91488f2: A production bundle now leaves out all the debug-only code, not only the report messages. esbuild puts a constant
  imported from another module in place only after it has decided what code is used, so `DEBUG` (`false` in a production
  build) did not remove what it guarded: `report()`'s body, the lists a check compares with and the functions only a check
  calls stayed in every bundle. The build now writes a bundled form of each guarded module and each element's module
  (`dist/bundled/<its path>`), with the constant written as the bare `process.env.NODE_ENV` test that the bundler
  replaces while it reads the module. A browser bundler takes these forms through the package's `browser` field and the
  `browser` condition of `exports` (`./components/*`, `./link`, `./steps`, `./timeline`, `./previous-next-links`).
  The code block's and the copy button's reports, which were not guarded, are now, and debug-only code that followed an
  `if (!DEBUG) return;` (the page header, the tree view, the drop zone and the reporting helpers) is now inside the guard,
  which esbuild can leave out. Each element's production bundle is smaller by up to 1.8 kB gzip (median 394 bytes; the
  option, which reports nothing, is unchanged), and `@tanrei/web/all` by 5.2 kB. Unbundled pages and Node use the modules
  as before. The size-transition bundle's budget goes back to 11218 bytes (it measures 11151): the 44 bytes it was
  raised by for holding a motion at its start through a frame drawn late now fit within it. What broke: `dist/primitives/debug.bundled.js` and `dist/primitives/availability-debug(.bundled).js` are
  gone; a tool that reads the `browser` field or condition must define `process.env.NODE_ENV`, as esbuild, webpack, Vite
  and Parcel do.
- 91d60f6: Date-time picker, docked: actions that turn between a row and a column because of a change to their labels alone (a
  page's rule on the `actions` part's letter spacing or label size) no longer raise "ResizeObserver loop completed with
  undelivered notifications". The picker laid the actions out in the report of their labels and let go of what its shared
  resize watch observes, but the docked surface and its body are also watched by the observer that places the surface
  beside its anchor, and they changed height in that report, above the labels the report heard. The picker now lets go of
  them there as well until the next frame (`FollowController.holdSized()`), when the actions turn and when the whole
  surface starts or stops scrolling as one; the frame of the change still draws the actions turned.
- 27776d8: Popover: actions that turn between a row and a column because of a change to their labels alone (a page's rule on the
  labels' letter spacing or size) no longer raise "ResizeObserver loop completed with undelivered notifications". The
  popover laid the actions out in the report of their labels and let go of the actions and labels it changed, but the
  surface, whose size the placement watches with its own observer, changed height in that report too, above the labels the
  report heard. The popover now lets go of the surface as well until the next frame (`FollowController.holdSized()`,
  reached through `AnchoredSurfaceController.holdSize()`), and the frame of the change still draws the actions turned.

## 0.1.0-next.1

### Minor Changes

- bc3a954: Fifteen new components, a new size system built on one control height, a motion system timed by role, one entry per
  design system, and much less forced layout and bundle weight. During the 0.x prereleases compatibility is not kept:
  every break below is listed with what to write instead, and nothing old is kept as an alias.
  
  ### Breaking
  
  Entry points and systems
  
  - `import '@tanrei/web'` registers only the default system's components. The FAB menu is imported from
    `@tanrei/web/m3-like` (or `@tanrei/web/all`, `@tanrei/web/components/fab-menu`); the segmented button from
    `@tanrei/web/m3-like`, `@tanrei/web/cupertino`, `@tanrei/web/all` or `@tanrei/web/components/segmented-button`.
    `@tanrei/web/m3-like` now registers the whole m3-like system.
  - Removed the `m3-expressive-like` preset (`@tanrei/web/m3-expressive-like`, `systems/m3-expressive-like.css`): use
    `m3-like`, which now follows current Material 3.
  - Every system descends from a new root layer, `core`, which is grey: Tanrei's own colors belong to the default system.
    A layer built on `core` declares its own accent, `*-quiet` and `syntax-*` palettes. The presets extend `core`, not
    `tanrei`. A layer's `unavailable` is now `components` (`omit` with `reason` and `insteadUse`, `include`, and
    `variants.<component>.omit|include`).
  - The package's `browser` field reads `process.env.NODE_ENV`: a bundler for the browser must define it (Vite, webpack,
    esbuild and Parcel do).
  - The menu module no longer exports `placeMenu`, `placeAtPoint`, `placeSubmenu` or `MenuBox`.
  
  Renamed and reworked components
  
  - Pagination is now numbered page navigation. The former Pagination is Previous and next links: `tanrei-pagination`
    (and `-item`, `-label`, `-title`) → `tanrei-previous-next-links…`, `@tanrei/web/pagination(.css)` →
    `@tanrei/web/previous-next-links(.css)`, `observePagination` → `observePreviousNextLinks`, `comp.pagination.*` →
    `comp.previous-next-links.*`.
  - List is a box for the product's own items: the row parts (`headline`, `overline`, `supporting-text`,
    `trailing-text`, icons, media, the `leading`/`trailing` slots, `divider`) are removed: put a `<tanrei-list-row>` (or
    any content) in the item. `reorder="buttons"` and `move-up-label`/`move-down-label` are removed: use `reorderable`.
    The row tokens are replaced by `container.height`, `content.*` and `gap.*`.
  - The text input's resize grip and the bottom sheet's grip are Handles: part `resize-grip` → `resize-handle`; the
    bottom sheet's `handle`/`grip` parts → the Handle's `container`/`line`. Removed `comp.text-input.resize-grip.*` and
    `comp.bottom-sheet.handle.grip-shape`.
  - Tabs: the part that draws hover, focus and press is `state-layer` (was `container`; `container` is now the whole
    tab). Removed `comp.tabs.active-indicator.height`. Tabs without panels are a radio group (`radiogroup`/`radio`,
    `aria-checked`), not a tab list.
  - Toolbar is `inline` by default: write `variant="docked"` for the bar at the bottom edge. Its overflow is `menu` by
    default: write `overflow="scroll"` to keep scrolling.
  - Navigation drawer is resizable by default (a resize handle, one more Tab stop): opt out with `resizable="false"`. It
    no longer sets `open` to false or fires `close` when the window widens, nor does the App shell change
    `navigationOpen`: read `presentation`/`windowClass`.
  - App shell: the menu button shows in every window class (`menu-button-placement="drawer"` for the former place) and,
    in a wide window, shows and hides the drawer through `standard-hidden`/`standardhiddenchange` (was `expanded`).
  - App bar: actions are no longer capped at three; what does not fit overflows into a menu. Use `overflow="hide"` or
    `app-bar-overflow="never"` on an action.
  - Dialog and Popover take the bottom sheet's appearance in a compact window (below 600 in the default system): write
    `compact-presentation="own"` to keep their own.
  - Popover answers its opener's press itself: remove the click handler that toggled `open` and answer the new `toggle`
    event (`detail.open`, `detail.reason`).
  - Search: suggestions start with a query row (`query-row="first"`), so Enter searches for what was typed; remove a
    suggestion that repeated the typed text. The first Down Arrow goes to the next row. A result's link is the result's
    light-DOM child.
  - Side sheet has a close button by default: the `closable` attribute is replaced by `not-closable`.
  - Chip: the remove action is not destructive by default: write `destructive-remove` for the error color;
    `no-destructive-remove` is no longer read.
  - Tag group: `spacing` defaults to `chips`: write `spacing="tags"` for a static set of tags.
  - Progress indicator waits `show-delay` (300 ms) before it shows: write `show-delay="0"` to show it at once.
  - Field: the error text replaces the help text (`comp.field.error-text.placement: append` for the former).
  - A Snackbar opened over a modal surface is drawn inside it: page CSS does not reach it there, and its events do not
    bubble to the document.
  - Slider: `::part(value-indicator)` is a top-layer popover: drop any `position` or `z-index` given to it.
  
  Names of attributes, properties and events
  
  - A heading's text is `headline` everywhere: Code block `title`, rich Tooltip `title` and Navigation drawer section
    `heading` → `headline`.
  - `requirement` is removed from every field and group: `requirement="required"` → `required`, `"optional"` →
    `optional`. Removed the `Tanrei*Requirement` types.
  - Switch: `selected` → `checked`, `selected-icon`/`unselected-icon` → `checked-icon`/`unchecked-icon`, `change`'s
    `detail.selected` → `detail.checked`.
  - A boolean property is spelt as its attribute and is false by default: Card and Figure `inset` → `flush`; Bottom sheet
    `handle`/`inset` → `noHandle`/`flush`; Popover `inset` → `noInset`; Carousel `fluidWidth`, `snap`, `playbackControl`
    → `fixedWidth`, `freeScroll`, `noPlaybackControl`; Chip `removable` → `notRemovable`; Combobox, Combobox field and
    Search `wrap` → `noWrap`; Main action button `extended` → `collapsed`; Modal layer `scrim` → `noScrim`; Side sheet
    `closable` → `notClosable`; Tooltip `describes` → `noDescribe`. The attributes are unchanged.
  - `density` is now `size` (`regular` → `medium`, `compact` → `small`) on Accordion, Description list, Table, Table of
    contents and Tree view, with their `Tanrei*Density` types (→ `Tanrei*Size`) and `.regular`/`.compact` tokens (→
    `.medium`/`.small`). Timeline has no `density`: its gap is `comp.timeline.item.gap`.
  - `size` is not written on an element that sets none (Button, Button with menu, Copy button, the input boxes, List,
    Table and the others): a selector such as `[size='medium']` no longer matches it. An input box with no `size` takes
    its container's size.
  - The ARIA a product writes on a control's host (`aria-label`, `aria-current`, …) moves to `data-aria-*` on that host
    and reaches the element with the role: select and read `data-aria-*`; `getAttribute('aria-…')` there is `null`. A
    given `label` wins over `aria-label`/`aria-labelledby`.
  - `anchoredSurfaceStyles()` takes `enter`/`exit` (was `open`/`close`). Element authors override `delegateFocus()`, not
    `focus()`; `keepFocusUntilRendered()` is removed.
  
  Tokens and CSS
  
  - The default control height is 36 (was 40), small is 28, and every pressable target is at least 36 (`sys.target.minimum`;
    `sys.target.pointer`/`touch` were 44/48): set them in a layer to keep larger targets. The ladder
    `sys.control.height.*` is 20/28/36/52/68. A stacked input box is as tall as a Button of the same size; a layer that
    resized it sets `comp.input-box.stacked.container.*`.
  - The type composites `--tanrei-sys-typescale-<role>-font` (and the components' `…-font`) are removed: compose `font`
    from the longhands, or use `text.css`.
  - Component motion takes its role: `comp.button.motion.state-duration` (and Main action button's, Segmented button's,
    Input box's) → `….state-duration.{small,medium,large}`; Chip's → `.{small,medium}`. Removed the `motion.enter-scale`
    tokens of Dialog, Image preview, the modal Date-time picker and Tooltip, and the `motion.enter-offset` tokens of
    Dialog and Tooltip: use `sys.motion.appear.*`.
  - Close buttons are small tonal Buttons: removed the Callout's `comp.callout.close.*`, `controls.*`, focus-ring and
    motion tokens, and the Snackbar's `comp.snackbar.close.*` and `controls.icon.size`: set `close-button.variant`. The
    Callout's part `close` → `close-button`. `comp.popover.close-button.variant` is tonal.
  - Menu, Select, Combobox, Search and List row tokens without a size suffix now end in `.medium`/`.small`; the
    Navigation drawer's item tokens end in `.medium`/`.small`, and
    `comp.navigation-drawer.collapsed.item.container.padding-inline` → `…collapsed.item.label.padding-inline`.
  - Removed `comp.checkbox.mark.width`, `comp.navigation-bar.item.container.{width,height}`,
    `comp.navigation-drawer.item.badge.*` (use `item.trailing-text.*`) and every `comp.navigation-rail.*` (use
    `comp.navigation-drawer.collapsed.*`). `$deprecated` is refused, and a layer that declares again what the core has
    is an error: move the value under `tokens`.
  - Under `m3-like`, Button sizes map by role: `xsmall` is removed, `small`/`medium`/`large`/`xlarge`/`xxlarge` follow
    Material 3's heights.
  - The Snackbar reads `--tanrei-app-shell-window-inset-top`/`-bottom` (was `--tanrei-app-shell-scroll-offset`/`-end`).
  - A system's scope no longer declares `color-scheme`: it takes the page's.
  - Button group dividers draw two layers, `::part(divider)::before` and `::after`. An input box's line is
    `::part(outline)::before`.
  - The menu, snackbar and FAB menu `entering`/`leaving` classes and their keyframes are removed; the menu surface says
    its side with `data-side`.
  
  Motion and timing
  
  - The floating surfaces (Popover, Select, Combobox, Tooltip, Menu, Dialog, Image preview, the sheets, Snackbar, FAB
    menu) appear and leave in a new way, and fade under reduced motion; the scrim goes at once on close. Avatar, Button
    busy, Button group, Callout, Field error, Link card, List, Tag group, File upload and Chat composer now move:
    a test that reads them in the frame after a change waits for their transitions. A leaving item stays a child with
    `inert`, `aria-hidden` and `data-leaving` until its motion ends: select `:not([data-leaving])`.
  
  For those building from main between releases: the Button `inline` variant, a link Button's `destructive`, the
  Dialog's close button and the density dial came and went after 0.1.0-next.0, and no release carried them.
  
  ### New components
  
  - Drop zone, Handle, List row, Meter, Marquee text, Modal layer, Number ticker, Pagination (numbered), Previous and
    next links, Rating, Resizable frame, Scroll area, Size transition, Split view, Stepper and Swatch, with React
    wrappers.
  
  ### New features
  
  - Button: `destructive`, `busy`/`busy-label`, `full-width`, `focusable-when-disabled`; Button with menu: `destructive`,
    `busy`, `full-width`. Button group and Toolbar pass their `size` to their items.
  - Menu: `trigger="context"`, `icon-space`, `current` link items, `size`. Popover: `trigger` (press, hover, focus).
    Dialog: `width`, a `cancel` reason, part `scroll`. Snackbar: `placement="top-end"`, F6 to reach it.
  - Fields: Text input `clearable`, `revealable` for passwords, counter sentences; Select `clearable`, `status`,
    `emptyText`, `icon-space` and a list that can widen; Combobox `selection="multiple"`; Checkbox, Radio and Switch
    `readonly`; time bounds in the Date-time picker.
  - Navigation: Tabs `orientation="vertical"`; Table `selection="single"` and the whole row as its target; Tag group
    `selection`; Toolbar groups, selection groups, fields and overflow menu; Segmented button `disabled` and
    `full-width`; Navigation drawer and Tree view `filterable`, compact rows, renaming in place, sticky parents; App bar
    `brand` and the `context` slot; App shell `footer-hidden`.
  - Search: query row, `inline-completion`, `no-wrap`, `icon-space`. Figure: `pattern`. Carousel: previous and next
    controls. Empty state: `level`.
  - New entry points: `base.css`, `tanrei.css`, `cloak.css` (holds each element's box until it is defined), `app-bar.css`,
    `keyboard-shortcut.css`, `theme-script` (`themeScript()`, `saveTheme()`, `loadTheme()`, `themeColorMeta()`),
    `setTokens()`, `words/en`, `availability` (`setAvailabilityMode()`, `unavailableUses()`), `systems/core.css`,
    `systems/<id>.components.json` and `systems/<id>.theme-color.json`.
  - `data-icon` names a glyph, `--tanrei-icon-visibility` hides glyphs until their font is ready, and `data-mirror`
    says which glyphs turn in a right-to-left context. `<html data-tanrei-motion="reduce">` reduces motion in an app.
  
  ### Sizing and density
  
  - One dial, `tanrei.dial.control.height`, sets the height of every control and row through the ladder
    `sys.control.height.*`; every pressable target is held at `sys.target.minimum`.
  - `size` (`small`, `medium`) replaces density on every row-based component, and a container's size reaches what it
    holds: Button group, Toolbar, the input boxes, Button with menu, Copy button.
  - Rows line up across Menu, Select, Combobox, Search, Tree view and the Navigation drawer, and menu rows are concentric
    with their sheet.
  
  ### Presets and theming
  
  - The root layer `core`; a layer can hold a whole component (the FAB menu lives in `m3-like`) and a product can
    `include` a component from another layer.
  - `m3-like` follows current Material 3; `cupertino` follows Apple's current Human Interface Guidelines, with its targets
    and lengths.
  - A brand palette reaches every primary role. A selected row is a layer of its own, told apart from hover; a checked
    menu row has no fill at standard contrast.
  - Motion by role: `sys.motion.role.*`, `sys.motion.easing.*` and `sys.behavior.appearance` (`fade-scale`, `fade`,
    `fade-slide`, `blur-slide`, `unfold`).
  - Titles follow their script's tracking; Japanese and Chinese text break by phrase.
  
  ### Performance
  
  - Far fewer forced style and layout passes: elements read their boxes together in the frame's read phase, share their
    resize observers, and build in linear time (a 1,000-item Menu or Tabs builds in a fraction of a second). Settling and
    the first frames ask nothing of content the page skips, and a press reads no style in its own task.
  - Every element draws its first frame at rest, also when it is first shown inside something hidden; a surface written
    open is open from the first frame, with no motion.
  - Smaller bundles: debug reports and the availability checks are out of production builds, CSS templates are minified,
    `icons.css`, unused text, classes and values are out of the components, and `dist/` ships no source maps.
    `sideEffects` names what ships. No element adds a rule to the page's stylesheets.
  
  ### Fixes
  
  - Adjacent targets meet in the middle of their gap, and minimum targets are centred in the element's own direction.
  - Right-to-left: glyphs and links turn inside shadow roots, and a change of direction is drawn at once.
  - Input methods: a composition's commit and cancel are handled on their events; `focus()` called early is kept; a form
    reset returns to the first value; labels and typeahead compare in the page's language.
  - Safari and WebKit: state colors move with the surface's motion after a long task; Firefox: a wheel at a scroll end
    stays in the element.
  - Many fixes to the Navigation drawer and App shell (modal focus, widths, scrim, classic scrollbars, skip link, the
    back gesture), the Date-time picker, the Carousel, the Search and the Toolbar.
  
  ### Accessibility
  
  - A host's ARIA reaches the element with the role, so a control is one node to assistive technology.
  - `aria-controls` names only a popup that is exposed; the Combobox's status is said once when shown; Search announces
    its active row after typing pauses.
  - The Snackbar is reachable with F6 and usable over a modal surface; read-only controls carry `aria-readonly`.
  - The Radio button's centre is held at 3:1; text under decorations is reached by contrast checks; a close button
    without a name is reported in debug builds.

## 0.1.0-next.0

### Minor Changes

- f181fc2: Initial release. Tanrei is one design system shipped to five platforms — Web Components (with React wrappers), SwiftUI,
  Jetpack Compose, Flutter and React Native — from one set of DTCG design tokens and platform-neutral component specs.
  This release includes the token pipeline and its generated outputs for every platform, the default `tanrei` system and
  the shipped presets, the components listed in the [status matrix](https://tanrei.chnotchy.com/status/) at the status shown there
  for each platform, the token engine, the CLI, and the MCP server.
  
  Every published package carries its LICENSE and NOTICE, and what a build bundles (Lit in `@tanrei/web`'s
  `dist/tanrei.bundle.js`; the code and fonts of the Theme Studio app in `@tanrei/cli`) ships with its licences in
  `THIRD_PARTY_LICENSES.md`.
