// Patterns in the Playwright tests that are always wrong on a slow machine, and pass on a fast one — so a fast machine
// never shows them. Each rule counts its offenders by file, and the counts must equal the rule's allowlist: a new
// offender fails (fix it), and so does one that is gone (take it off the list, which only shrinks).
//
// - `document.getAnimations()` used to wait for a motion: it does not look into shadow roots in any engine, so it
//   returns before the component's own motions end.
// - any other wait for motions (`getAnimations(…)` and `.finished`) or count of them (`.length`) outside
//   test/motions.ts: an element's `getAnimations({ subtree: true })` does not enter its own shadow root either, and a
//   walk of one's own misses what the shared one sees. Wait with `motionEnded()` from test/motions.ts, or count
//   `transitionrun` (test/transitions.ts).
// - `waitForTimeout(<number>)` with no reason beside it: a fixed wait is either too short on a loaded runner (a wait
//   for something) or proves less there (a wait for "nothing happened"). Hold the page clock (test/page-clock.ts) or
//   wait for a condition; where a real wait is right, say why in a comment on the line or the line above.
// - `goto('about:blank')` in a file whose tests hover or move the pointer: in Chromium on Linux a page that went to
//   about:blank and on to the stage sends no pointerleave or pointerout to anything on it, so a hover never ends
//   there. Mount on the test's own page (`setContent`).
// - a colour polled with a plain read until it equals a value, then read exactly at that value again in the same test
//   with nothing that waits for the motion between: the poll can pass while the colour's transition still runs (an
//   engine serializes an interpolated colour like its end value, and Firefox unpremultiplies a translucent one
//   differently from one frame to the next), so the second read gets another frame of it. Poll `settledCss()`
//   (test/motions.ts), or wait with `motionEnded()` between the two.
// - a duration expected as a literal number of milliseconds, or a step of the duration scale, a spring or a curve of
//   the scale named in a test: a component times and eases a change by its role (`sys.motion.role.*`,
//   `sys.motion.easing.{enter,exit,state,spatial}`) through its own token, so such a test holds it to one system's
//   value — it fails when the role is re-timed although nothing is wrong, and passes when the component stops reading
//   its token. Expect the component's token, resolved (`resolveToken(page, …, 'duration')`).
// - a box's size written by the test (`<locator>.evaluate((el) => (el.style.inlineSize = …))`) and then waited for
//   (`expect.poll`, `toHaveAttribute`, …) with no frame asked for between: Playwright's headless WebKit on Linux, as CI
//   runs it, now and then draws no frame after such a write for seconds, so a resize observer is not told and the
//   component is seen not to answer. Write it with `restyle()` (test/restyle.ts), which asks for a frame after it.
// - the same for an attribute set or taken off, or an element put in or taken out (its markup or text replaced): the
//   engine stops drawing after those as after a size (test/frame-asked.ts has the measurements). Write it with
//   `rewrite()`, or call `askForFrame()` after the `.evaluate(` (test/frame-asked.ts). A token on the root is written
//   with `rootTokens()`, words with `setWords()`: both ask for a frame after the write.
//   Both rules read the whole function a `.evaluate(` runs, and count a function of the file's own that makes such a
//   write wherever it is called; they cannot see a write that a function of another file makes.
// - a picture's `complete` (with its `naturalWidth`) polled as the wait for it to have arrived: every engine reports a
//   picture complete before it dispatches its `load`, and a component draws or fades in its picture in its `load`
//   listener, so what the test reads next can be from before that, or a frame of the fade it starts. Wait with
//   `pictureDrawn()` (test/picture-drawn.ts), which waits for the component's own state.
// - a value read at rest after a pointer action of the test's (a click, a release, a move to the window's corner), then
//   hovered: the pointer rests where that action left it, and a key that scrolls, a page mounted again or a system with
//   other lengths can bring what is read under it, so the resting look read is already the hovered one, or a frame of
//   the motion towards it, and the hover changes nothing. Take the pointer away with `pointerAway()`
//   (test/pointer-away.ts) between the action and the read.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** A line that is a comment, or inside one. */
const COMMENT = /^\s*(\*|\/\/|\/\*)/;
/** A read of a colour: a property named `…color` or `…shadow`, or the CSSStyleDeclaration's camel-cased colours. */
const COLOUR = /['"`][\w-]*(color|shadow)['"`]|\b(backgroundColor|borderColor|outlineColor|boxShadow)\b|getComputedStyle\([^)]*\)\.color\b/;
/** The text of the argument that starts at `at` in `text`, up to its closing parenthesis, trimmed. */
const argument = (text, at) => {
  for (let depth = 0, i = at; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && depth-- === 0) return text.slice(at, i).trim();
  }
  return text.slice(at).trim();
};

/** A write of a box's size to an element's inline style. */
const SIZE_WRITE = /\.style\.(inlineSize|width|blockSize|height|maxInlineSize|maxBlockSize|minInlineSize|minBlockSize)\s*=[^=]|\.style\.setProperty\(\s*['"`](inline-size|width|block-size|height|max-inline-size|max-block-size|min-inline-size|min-block-size)['"`]/;
/**
 * A write of another kind that changes what the page lays out: an attribute set or taken off, an element put in or
 * taken out, its markup or text replaced.
 */
const LAYOUT_WRITE = /\.(setAttribute|toggleAttribute|removeAttribute|append|appendChild|prepend|insertAdjacentHTML|insertAdjacentElement|insertBefore|replaceChildren|replaceWith|removeChild)\(|\.remove\(\)|\.(hidden|dir|lang|innerHTML|outerHTML|textContent|innerText)\s*=[^=]/;
/** An assertion that waits: it retries until what it reads changes (`pictureDrawn()` of test/picture-drawn.ts is one). */
const WAITS = /\bexpect\.poll\(|\.(not\.)?to(HaveAttribute|HaveCount|BeVisible|BeHidden|HaveText|HaveCSS|HaveJSProperty|Pass)\(|\bwaitForFunction\(|\bpictureDrawn\(/;
/**
 * Something that has the page draw a frame: a frame callback asked for, a helper of the tests' that asks for one
 * (test/frame-asked.ts; `rootTokens()` and `setWords()` of the harness ask for one after their write), or an action of
 * Playwright's that waits for its element to be stable, which it tells by frame callbacks (a click, a hover, a tap, a
 * check, a drag: not the mouse's or the keyboard's own inputs).
 */
const DRAWS = /requestAnimationFrame|\b(frames?|settle|settled|trace|restyle|rewrite|askForFrame|rootTokens|setWords|twoFrames|atRest|motionEnded)\(|(?<!mouse)\.(click|dblclick|hover|tap|check|uncheck|setChecked|dragTo|scrollIntoViewIfNeeded)\(/;

/** The index of the parenthesis that closes the call whose arguments start at `at` (the text's end where none does). */
const closing = (text, at) => {
  for (let depth = 0, i = at; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && depth-- === 0) return i;
  }
  return text.length;
};
/** A function of the file's own, defined on this line: `const name = (…) => …`, `async function name(…)`. */
const DEFINES = /^\s*(?:export\s+)?(?:(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]*)?=>|(?:async\s+)?function\s+(\w+)\s*[(<])/;
const indent = (line) => /^\s*/.exec(line)[0].length;

/**
 * Counts each write of `write`'s kind that the test makes in the page and then waits for, with no frame asked for
 * between: a `.evaluate(` whose function makes the write and asks for no frame, followed within four lines of its end
 * by an assertion that waits, before anything that draws a frame. A function of the file's own that makes such a
 * write (`const narrow = (page) => stage(page).evaluate((el) => …)`) is a write wherever it is called.
 */
function writtenThenWaited(text, write) {
  const lines = text.split('\n');
  const starts = [];
  for (let at = 0, offset = 0; at < lines.length; offset += lines[at].length + 1, at++) starts.push(offset);
  const lineOf = (index) => {
    let at = 0;
    while (at + 1 < starts.length && starts[at + 1] <= index) at++;
    return at;
  };
  // The file's own functions that write: their whole definition — the line, and the lines indented under it or closing it.
  const writers = [];
  // The lines of their definitions: a write there is counted where the function is called.
  const within = new Set();
  for (const [at, line] of lines.entries()) {
    const defined = DEFINES.exec(line);
    if (!defined || COMMENT.test(line)) continue;
    let end = at + 1;
    while (end < lines.length && lines[end].trim() !== '' && (indent(lines[end]) > indent(line) || /^[)\]}]/.test(lines[end].trim()))) end++;
    const body = lines.slice(at, end).join('\n');
    if (body.includes('.evaluate(') && write.test(body) && !DRAWS.test(body)) {
      writers.push(defined[1] ?? defined[2]);
      for (let inside = at; inside < end; inside++) within.add(inside);
    }
  }
  const calls = writers.length ? new RegExp(`(?<![.\\w])(${writers.join('|')})\\(`) : null;
  let n = 0;
  for (const [at, line] of lines.entries()) {
    if (COMMENT.test(line)) continue;
    let end = -1;
    const call = line.indexOf('.evaluate(');
    if (call >= 0 && !within.has(at)) {
      const from = starts[at] + call + '.evaluate('.length;
      const to = closing(text, from);
      const made = text.slice(from, to);
      if (write.test(made) && !DRAWS.test(made)) end = lineOf(to);
    }
    if (end < 0 && calls?.test(line) && !DEFINES.test(line)) end = at;
    if (end < 0) continue;
    for (const next of lines.slice(end + 1, end + 5)) {
      if (COMMENT.test(next)) continue;
      if (DRAWS.test(next)) break;
      if (WAITS.test(next)) {
        n++;
        break;
      }
    }
  }
  return n;
}

/** A pointer action of Playwright's: the pointer rests where it leaves it. */
const POINTER = /\.(click|dblclick|hover|tap|check|uncheck|setChecked|dragTo)\(|\bmouse\.(move|down|up|click|dblclick|wheel)\(/;
/** A move of the mouse to the window's corner (`mouse.move(0, 0)`, `mouse.move(1, 1)`): the pointer put out of the way. */
const CORNER = /\bmouse\.move\(\s*[01]\s*,\s*[01]\s*[,)]/;
/** A hover the test makes: Playwright's, or a move of the mouse to a point that is not the window's corner. */
const HOVERS = (line) => /\.hover\(/.test(line) || (/\bmouse\.move\(/.test(line) && !CORNER.test(line));
/** A pointer action that leaves the pointer on something on purpose (a hover, a press held down): a read then is a hovered or a pressed one. */
const ON_PURPOSE = (line) => HOVERS(line) || /\bmouse\.down\(/.test(line);
/** A read of a token's value, which no pointer changes. */
const RESOLVES = /^(resolveToken|resolveColor|resolveAs|resolveEasing|resolveOpacity)\(/;
/** The line without its string literals, so that a name inside one (`'data-pressed'`) is not a use of a variable. */
const unquoted = (line) => line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");

/**
 * Counts each value read at rest after a pointer action of the test's and then hovered, with no `pointerAway()`
 * between that action and the read: `const <name> = await <read>`, then within twelve lines a hover, and `<name>` in an
 * assertion within twelve lines of the hover (and not in the hover's own line, which aims with it), where the last
 * pointer action before the read — in the test, or later in
 * the body of a loop round the read, which an earlier turn ran — leaves the pointer where a click, a release or a move
 * to the corner left it (not a hover or a press: a read after one is a hovered or pressed read, by intent). A pointer
 * action that a function of the file's or another file's makes is not seen.
 */
function restReadAfterPointer(text) {
  const lines = text.split('\n');
  const TEST = /^\s*test(\.\w+)?\(/;
  let n = 0;
  for (const [at, line] of lines.entries()) {
    const read = /^\s*(?:const|let) (\w+) = await (.+)$/.exec(line);
    if (!read || COMMENT.test(line) || RESOLVES.test(read[2])) continue;
    const name = new RegExp(`\\b${read[1]}\\b`);
    let hover = -1;
    for (let next = at + 1; next < Math.min(lines.length, at + 13); next++) {
      if (TEST.test(lines[next])) break;
      if (COMMENT.test(lines[next]) || !HOVERS(lines[next])) continue;
      // A value the hover aims with (`mouse.move(box.left + 2, …)`) is where the pointer goes, not a look.
      if (!name.test(unquoted(lines[next])) && lines.slice(next + 1, next + 13).some((later) => !COMMENT.test(later) && /\b(expect|near)\b/.test(later) && name.test(unquoted(later)))) hover = next;
      break;
    }
    if (hover < 0) continue;
    let start = at;
    while (start > 0 && !TEST.test(lines[start])) start--;
    const acts = (from, to) => lines.slice(from, to).flatMap((l, k) => (!COMMENT.test(l) && POINTER.test(l) ? [from + k] : []));
    let last = acts(start, at).at(-1);
    let from = last;
    if (last === undefined) {
      // A loop round the read whose body acts after it: the turn before left the pointer there.
      for (let up = at - 1; up > start; up--) {
        if (!/^\s*(for\s*\(|for await|while\s*\()/.test(lines[up]) || indent(lines[up]) >= indent(line)) continue;
        let end = up + 1;
        while (end < lines.length && (lines[end].trim() === '' || indent(lines[end]) > indent(lines[up]))) end++;
        if (end > at) [last, from] = [acts(at + 1, end).at(-1), up];
        break;
      }
    }
    if (last === undefined || ON_PURPOSE(lines[last])) continue;
    if (!lines.slice(from, at).some((l) => !COMMENT.test(l) && /\bpointerAway\(/.test(l))) n++;
  }
  return n;
}

/** Each rule: what it counts in one file's text, and today's offenders by file (`<path from packages/web>: <count>`). */
export const RULES = {
  'document.getAnimations() used as a wait': {
    // Code only: a comment that names the call to warn against it (test/motions.ts, a helper's note) is not a use.
    count: (text, file) =>
      file === 'test/motions.ts'
        ? 0
        : text
            .split('\n')
            .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
            .reduce((n, line) => n + (line.match(/\bdocument\.getAnimations\(\)/g) ?? []).length, 0),
    allowed: {
      'src/components/accordion/accordion.test.ts': 3,
      'src/components/table-of-contents/table-of-contents.test.ts': 1,
      'src/components/tabs/tabs.test.ts': 4,
      'src/components/tree-view/tree-view.test.ts': 2,
    },
  },
  'a wait for motions or a count of them that is not test/motions.ts': {
    count: (text, file) => {
      if (file === 'test/motions.ts') return 0;
      const lines = text.split('\n');
      return lines.filter((line, at) => line.includes('getAnimations(') && /\.finished\b|\)\s*\)?\.length\b|\.length\s*[=!<>]/.test(`${line} ${lines[at + 1] ?? ''}`)).length;
    },
    allowed: {
      'src/components/accordion/accordion.test.ts': 5,
      'src/components/app-bar/app-bar.test.ts': 1,
      'src/components/avatar/avatar.test.ts': 4,
      'src/components/bottom-sheet/bottom-sheet.test.ts': 2,
      'src/components/breadcrumbs/breadcrumbs.test.ts': 2,
      'src/components/button-group/button-group.test.ts': 2,
      'src/components/button-with-menu/button-with-menu.test.ts': 4,
      'src/components/calendar/calendar.test.ts': 2,
      'src/components/callout/callout.test.ts': 1,
      'src/components/chat-composer/chat-composer.test.ts': 3,
      'src/components/chip/chip.test.ts': 2,
      'src/components/code-block/code-block.test.ts': 4,
      'src/components/combobox/combobox.test.ts': 2,
      'src/components/copy-button/copy-button.test.ts': 6,
      'src/components/date-time-picker/date-time-picker.test.ts': 1,
      'src/components/dialog/dialog.test.ts': 2,
      'src/components/embedded-text-input/embedded-text-input.test.ts': 6,
      'src/components/empty-state/empty-state.test.ts': 2,
      'src/components/fab-menu/fab-menu.test.ts': 1,
      'src/components/field/field.test.ts': 1,
      'src/components/file-upload/file-upload.test.ts': 1,
      'src/components/image-preview/image-preview.test.ts': 4,
      'src/components/list/list.test.ts': 2,
      'src/components/main-action-button/main-action-button.test.ts': 1,
      'src/components/menubar/menubar.test.ts': 4,
      // Two more since the list was made: the open helper that waits on the layer's own fade, merged just before.
      'src/components/modal-layer/modal-layer.test.ts': 4,
      'src/components/navigation-bar/navigation-bar.test.ts': 7,
      'src/components/navigation-drawer/navigation-drawer.test.ts': 3,
      'src/components/one-time-code-input/one-time-code-input.test.ts': 1,
      'src/components/popover/popover.test.ts': 5,
      'src/components/progress-indicator/progress-indicator.test.ts': 4,
      'src/components/radio-button/radio-button.test.ts': 4,
      'src/components/radio-group/radio-group.test.ts': 1,
      'src/components/search/search.test.ts': 3,
      'src/components/segmented-button/segmented-button.test.ts': 1,
      'src/components/select/select.test.ts': 2,
      'src/components/side-sheet/side-sheet.test.ts': 5,
      'src/components/skeleton/skeleton.test.ts': 4,
      'src/components/slider-field/slider-field.test.ts': 1,
      'src/components/snackbar/snackbar.test.ts': 5,
      'src/components/swatch/swatch.test.ts': 2,
      'src/components/switch/switch.test.ts': 4,
      'src/components/tab-view/tab-view.test.ts': 5,
      'src/components/table-of-contents/table-of-contents.test.ts': 6,
      'src/components/tabs/tabs.test.ts': 17,
      'src/components/tag-group/tag-group.test.ts': 2,
      'src/components/tag/tag.test.ts': 3,
      'src/components/text-input/text-input.test.ts': 7,
      'src/components/tooltip/tooltip.test.ts': 3,
      'src/components/tree-view/tree-view.test.ts': 6,
      'src/styles/code.test.ts': 1,
      'src/styles/link.test.ts': 2,
      'src/styles/registered-properties.test.ts': 1,
      'test/links.ts': 1,
    },
  },
  'waitForTimeout(<number>) with no reason in a comment': {
    count: (text) => {
      const lines = text.split('\n');
      return lines.filter((line, at) => /waitForTimeout\(\s*\d[\d_]*\s*\)/.test(line) && !line.includes('//') && !/^\s*(\/\/|\*|\/\*)/.test(lines[at - 1] ?? '')).length;
    },
    allowed: {
      'src/components/accordion/accordion.test.ts': 3,
      'src/components/app-shell/app-shell.test.ts': 2,
      'src/components/avatar/avatar.test.ts': 1,
      'src/components/bottom-sheet/bottom-sheet.test.ts': 3,
      'src/components/button-group/button-group.test.ts': 1,
      'src/components/button-with-menu/button-with-menu.test.ts': 7,
      'src/components/button/button.test.ts': 1,
      'src/components/callout/callout.test.ts': 1,
      'src/components/card/card.test.ts': 2,
      'src/components/carousel/carousel.test.ts': 18,
      'src/components/chip-field/chip-field.test.ts': 1,
      'src/components/code-block/code-block.test.ts': 19,
      'src/components/copy-button/copy-button.test.ts': 1,
      'src/components/date-time-picker/date-time-picker.test.ts': 13,
      'src/components/dialog/dialog.test.ts': 2,
      'src/components/figure/figure.test.ts': 1,
      'src/components/file-item/file-item.test.ts': 1,
      'src/components/image-preview/image-preview.test.ts': 13,
      'src/components/link-card/link-card.test.ts': 6,
      'src/components/list/list.test.ts': 3,
      'src/components/main-action-button/main-action-button.test.ts': 1,
      'src/components/menu/menu.test.ts': 5,
      'src/components/menubar/menubar.test.ts': 4,
      'src/components/navigation-bar/navigation-bar.test.ts': 4,
      'src/components/navigation-drawer/navigation-drawer.test.ts': 7,
      'src/components/pagination/pagination.test.ts': 3,
      'src/components/popover/popover.test.ts': 3,
      'src/components/search/search.test.ts': 2,
      'src/components/select/select.test.ts': 3,
      'src/components/side-sheet/side-sheet.test.ts': 5,
      'src/components/skeleton/skeleton.test.ts': 2,
      'src/components/slider/slider.test.ts': 2,
      'src/components/snackbar/snackbar.test.ts': 1,
      'src/components/switch/switch.test.ts': 2,
      'src/components/table-of-contents/table-of-contents.test.ts': 4,
      'src/components/table/table.test.ts': 1,
      'src/components/tabs/tabs.test.ts': 2,
      'src/components/text-input/text-input.test.ts': 4,
      'src/components/toolbar/toolbar.test.ts': 1,
      'src/components/tooltip/tooltip.test.ts': 9,
      'src/components/tree-view/tree-view.test.ts': 8,
      'src/primitives/availability.test.ts': 3,
      'src/primitives/default-button.test.ts': 3,
      'src/primitives/words.test.ts': 1,
      'src/styles/link.test.ts': 5,
      'src/styles/previous-next-links.test.ts': 1,
      'src/styles/prose.test.ts': 1,
      'src/styles/steps.test.ts': 1,
      'src/styles/timeline.test.ts': 5,
      'test/held-press.ts': 2,
    },
  },
  'a duration expected as a literal number of milliseconds': {
    // Code only: a comment that shows the form (test/appear.ts) is not an expectation.
    count: (text) =>
      text
        .split('\n')
        .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
        .reduce((n, line) => n + (line.match(/\b(?:duration|Duration)\b[^;\n]{0,60}\b(?:toBe|toEqual|toBeCloseTo)\(\s*[1-9]\d{1,4}\b/g) ?? []).length + (line.match(/\bduration:\s*[1-9]\d{1,4}\b/g) ?? []).length, 0),
    // Each of these expects a duration the test set itself (a token overridden to a value no system has, so the
    // component is seen to read it), a value that is no motion's (press-hold, the copy button's confirmation), or —
    // in src/frames.test.ts — the duration of an animation the sampler's own test starts.
    allowed: {
      'src/components/accordion/accordion.test.ts': 1,
      'src/components/copy-button/copy-button.test.ts': 2,
      'src/components/image-preview/image-preview.test.ts': 2,
      'src/components/modal-layer/modal-layer.test.ts': 1,
      'src/components/navigation-bar/navigation-bar.test.ts': 3,
      'src/components/segmented-button/segmented-button.test.ts': 1,
      'src/components/snackbar/snackbar.test.ts': 1,
      'src/components/tabs/tabs.test.ts': 1,
      'src/components/tree-view/tree-view.test.ts': 1,
      'src/frames.test.ts': 10,
    },
  },
  'a step of the duration scale, a spring or a curve of the scale named in a test': {
    count: (text) =>
      (text.match(/--tanrei-sys-motion-(?:duration-(?:short|medium|long|extra-long)\d|spring-[a-z]+-[a-z-]+-(?:duration|easing)|easing-(?:standard|standard-decelerate|standard-accelerate|emphasized-decelerate|emphasized-accelerate|linear))\b/g) ?? []).length,
    allowed: {
      // The default system's exit is the accelerating curve, as decided: held beside the component's token.
      'src/components/combobox/combobox.test.ts': 1,
      'src/components/select/select.test.ts': 1,
      // The same exit, and m3-like keeping Material's entrance and exit (its emphasized curves and its durations).
      'src/components/popover/popover.test.ts': 5,
      // A turn and a pulse are cycles, not changes: no role times them, and a turn runs at constant speed.
      'src/components/loading-indicator/loading-indicator.test.ts': 2,
      'src/components/progress-indicator/progress-indicator.test.ts': 1,
    },
  },
  "goto('about:blank') where the pointer hovers or leaves": {
    count: (text) => (/\.hover\(|mouse\.move\(|pointerleave|pointerout/.test(text) ? (text.match(/\.goto\(\s*['"`]about:blank['"`]/g) ?? []).length : 0),
    allowed: {
      'src/components/link-card/link-card.test.ts': 1,
      'src/components/menu/menu.test.ts': 1,
      'src/styles/link.test.ts': 1,
      'src/styles/previous-next-links.test.ts': 5,
      'src/styles/steps.test.ts': 2,
      'src/styles/timeline.test.ts': 3,
    },
  },
  'a colour polled with a plain read, then read exactly at that value with no wait for the motion': {
    count: (text) => {
      const lines = text.split('\n');
      let n = 0;
      for (const [at, line] of lines.entries()) {
        if (COMMENT.test(line) || !line.includes('expect.poll(')) continue;
        // The poll's read and the value it waits for: `expect.poll(() => <read>).toBe(<value>)` (or toEqual), over up
        // to three lines. A read that waits for the motion itself (settledCss, a file's own drawn) is not a plain one.
        const poll = lines.slice(at, at + 3).join(' ');
        const from = poll.slice(poll.indexOf('expect.poll(') + 'expect.poll('.length);
        const ends = /\)\s*\.(toBe|toEqual)\(/.exec(from);
        if (!ends || /\)\s*\.(not\.)?to\w+\(/.exec(from).index !== ends.index) continue;
        const read = from.slice(0, ends.index).replace(/^\s*(async\s*)?\(\)\s*=>\s*/, '').trim();
        if (!COLOUR.test(read) || /\b(settledCss|drawn)\(/.test(read)) continue;
        const value = argument(from, ends.index + ends[0].length);
        // The same read later in the same test, before anything waits for the motion: asserted exactly at the same
        // value, or kept (`const hovered = await <read>`) to compare with a later one.
        for (const later of lines.slice(at + 1)) {
          if (/^\s*test(\.\w+)?\(/.test(later) || /\b(motionEnded|settledCss)\(/.test(later)) break;
          if (COMMENT.test(later)) continue;
          const exact = later.includes(`expect(await ${read}`) && /\)\s*\.(toBe|toEqual)\(/.exec(later);
          if ((exact && argument(later, exact.index + exact[0].length) === value) || later.includes(`= await ${read}`)) {
            n++;
            break;
          }
        }
      }
      return n;
    },
    // Each of these polls an opaque colour (an override such as rgb(0, 255, 0), or surface-dim), whose integer channels,
    // once they read as the end value, stay there for the rest of the motion: none has been seen failing. Each is the
    // same shape all the same, and is held to the rule when its test is next changed.
    allowed: {
      'src/components/button/button.test.ts': 1,
      'src/components/card/card.test.ts': 1,
      'src/components/checkbox/checkbox.test.ts': 1,
      'src/components/chip/chip.test.ts': 1,
      'src/components/date-time-picker/date-time-picker.test.ts': 1,
      'src/components/main-action-button/main-action-button.test.ts': 1,
      'src/components/slider/slider.test.ts': 1,
    },
  },
  'a size written by the test, then waited for with no frame asked for': {
    count: (text) => writtenThenWaited(text, SIZE_WRITE),
    allowed: {},
  },
  'an attribute, an element put in or taken out by the test, then waited for with no frame asked for': {
    count: (text) => writtenThenWaited(text, LAYOUT_WRITE),
    // Today's offenders, written before the rule: a write and a wait as the rule reads them (it cannot tell a wait for
    // what an update draws, which needs no frame, from a wait for an observer). Each moves to `rewrite()` or
    // `askForFrame()` as its file is worked on; the list only shrinks.
    allowed: {
      'src/components/accordion/accordion.test.ts': 1,
      'src/components/app-bar/app-bar.test.ts': 13,
      'src/components/app-shell/app-shell.test.ts': 14,
      'src/components/avatar/avatar.test.ts': 4,
      'src/components/badge/badge.test.ts': 4,
      'src/components/bottom-sheet/bottom-sheet.test.ts': 1,
      'src/components/breadcrumbs/breadcrumbs.test.ts': 1,
      'src/components/button-group/button-group.test.ts': 3,
      'src/components/button-with-menu/button-with-menu.test.ts': 5,
      'src/components/button/button.test.ts': 15,
      'src/components/calendar/calendar.test.ts': 1,
      'src/components/callout/callout.test.ts': 18,
      'src/components/card/card.test.ts': 2,
      'src/components/carousel/carousel.test.ts': 9,
      'src/components/chat-composer/chat-composer.test.ts': 1,
      'src/components/checkbox/checkbox.test.ts': 2,
      'src/components/chip/chip.test.ts': 5,
      'src/components/code-block/code-block.test.ts': 11,
      'src/components/color-input/color-input.test.ts': 4,
      'src/components/combobox-field/combobox-field.test.ts': 5,
      'src/components/combobox/combobox.test.ts': 17,
      'src/components/date-time-picker/date-time-picker.test.ts': 2,
      'src/components/description-list/description-list.test.ts': 5,
      'src/components/dialog/dialog.test.ts': 17,
      'src/components/divider/divider.test.ts': 2,
      'src/components/drop-zone/drop-zone.test.ts': 6,
      'src/components/empty-state/empty-state.test.ts': 9,
      'src/components/fab-menu/fab-menu.test.ts': 8,
      'src/components/field/field.test.ts': 1,
      'src/components/figure/figure.test.ts': 3,
      'src/components/file-item/file-item.test.ts': 18,
      'src/components/file-picker/file-picker.test.ts': 6,
      'src/components/file-upload/file-upload.test.ts': 30,
      'src/components/handle/handle.test.ts': 2,
      'src/components/image-preview/image-preview.test.ts': 7,
      'src/components/keyboard-shortcut/keyboard-shortcut.test.ts': 5,
      'src/components/link-card/link-card.test.ts': 20,
      'src/components/list-row/list-row.test.ts': 2,
      'src/components/list/list.test.ts': 18,
      'src/components/loading-indicator/loading-indicator.test.ts': 6,
      'src/components/main-action-button/main-action-button.test.ts': 3,
      'src/components/marquee-text/marquee-text.test.ts': 7,
      'src/components/menu/menu.test.ts': 25,
      'src/components/menubar/menubar.test.ts': 25,
      'src/components/meter/meter.test.ts': 4,
      'src/components/modal-layer/modal-layer.test.ts': 3,
      'src/components/navigation-bar/navigation-bar.test.ts': 4,
      'src/components/navigation-drawer/navigation-drawer.scrollbar.test.ts': 1,
      'src/components/navigation-drawer/navigation-drawer.test.ts': 19,
      'src/components/number-field/number-field.test.ts': 1,
      'src/components/number-input/number-input.test.ts': 6,
      'src/components/number-ticker/number-ticker.test.ts': 4,
      'src/components/one-time-code-field/one-time-code-field.test.ts': 3,
      'src/components/page-header/page-header.test.ts': 6,
      'src/components/popover/popover.test.ts': 21,
      'src/components/progress-indicator/progress-indicator.test.ts': 8,
      'src/components/radio-button/radio-button.test.ts': 3,
      'src/components/radio-group/radio-group.test.ts': 3,
      'src/components/rating/rating.test.ts': 2,
      'src/components/resizable-frame/resizable-frame.test.ts': 6,
      'src/components/scroll-area/scroll-area.test.ts': 3,
      'src/components/search/search.test.ts': 35,
      'src/components/segmented-button/segmented-button.test.ts': 8,
      'src/components/select-field/select-field.test.ts': 1,
      'src/components/select/select.test.ts': 25,
      'src/components/side-sheet/side-sheet.test.ts': 14,
      'src/components/size-transition/size-transition.test.ts': 2,
      'src/components/skeleton/skeleton.test.ts': 8,
      'src/components/slider-field/slider-field.test.ts': 1,
      'src/components/slider/slider.test.ts': 8,
      'src/components/snackbar/snackbar.test.ts': 30,
      'src/components/split-view/split-view.test.ts': 3,
      'src/components/stepper/stepper.test.ts': 1,
      'src/components/switch/switch.test.ts': 4,
      'src/components/tab-view/tab-view.test.ts': 6,
      'src/components/table-of-contents/table-of-contents.test.ts': 5,
      'src/components/table/table.test.ts': 21,
      'src/components/tabs/tabs.test.ts': 6,
      'src/components/tag-group/tag-group.test.ts': 10,
      'src/components/tag/tag.test.ts': 11,
      'src/components/text-field/text-field.test.ts': 1,
      'src/components/text-input/text-input.test.ts': 9,
      'src/components/toolbar/toolbar.test.ts': 18,
      'src/components/tooltip/tooltip.test.ts': 17,
      'src/components/tree-view/tree-view.perf.test.ts': 1,
      'src/components/tree-view/tree-view.test.ts': 34,
      'src/control-height-fields.test.ts': 1,
      'src/icons.test.ts': 6,
      'src/idle.test.ts': 2,
      'src/primitives/autofocus.test.ts': 1,
      'src/primitives/availability.test.ts': 5,
      'src/primitives/motion.test.ts': 6,
      'src/styles/link.test.ts': 13,
      'src/styles/previous-next-links.test.ts': 5,
      'src/styles/steps.test.ts': 7,
      'src/styles/timeline.test.ts': 11,
    },
  },
  "a picture's complete polled as the wait for it": {
    count: (text, file) =>
      file === 'test/picture-drawn.ts'
        ? 0
        : text
            .split('\n')
            .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && /\b(?:expect\.poll|waitForFunction)\(.*\.complete\s*&&/.test(line)).length,
    // The site's picture of a Link, the product's own `<img>`: polled for its size, which says that this picture and
    // no other arrived. The Link's `load` listener only takes back the mark of a failure (LNK-32), and what follows
    // reads the box the stylesheet gives the picture, which its arrival does not change.
    allowed: {
      'src/styles/link.test.ts': 2,
      'src/styles/prose.test.ts': 1,
    },
  },
  'a value read at rest after a pointer action, then hovered, with no pointerAway() between': {
    count: (text) => restReadAfterPointer(text),
    // Read where the pointer cannot be over what is read, each seen not hovered at the read in all three engines when
    // the rule was made. Each moves to pointerAway() when its test is next changed; the list only shrinks.
    allowed: {
      // A move to the window's corner, then a page mounted again or nothing that scrolls before the read: the corner
      // is in a stage's 16 px padding, where no control is (CHK-24, FBM-9, MNU-50, the two MNU-37, TAG-9, TAG-10).
      'src/components/checkbox/checkbox.test.ts': 1,
      'src/components/fab-menu/fab-menu.test.ts': 2,
      'src/components/menu/menu.test.ts': 4,
      'src/components/tag/tag.test.ts': 2,
      // A value the hover does not change, which the test holds it to: a box (CHP-32), a circle's radius after the
      // file's away() (HDL-4), a checkbox's checked state (TBL-57), the opacity of a leaving tooltip that takes no
      // pointer (TIP-29).
      'src/components/chip/chip.test.ts': 1,
      'src/components/handle/handle.test.ts': 1,
      'src/components/table/table.test.ts': 1,
      'src/components/tooltip/tooltip.test.ts': 1,
      // The pointer rests over another fixture, and what is read takes no pointer (FIT-21's disabled body, SKL-19).
      'src/components/file-item/file-item.test.ts': 1,
      'src/components/skeleton/skeleton.test.ts': 1,
      // After the file's hoverless(), the resting look is first asserted exactly at the resting tokens (LKC-16).
      'src/components/link-card/link-card.test.ts': 1,
    },
  },
};

/** Planted offenders: each rule counts its own once, and its correct twin not at all. */
const PLANTED = {
  'document.getAnimations() used as a wait': [
    "await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));",
    "await host.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));",
  ],
  'a wait for motions or a count of them that is not test/motions.ts': [
    'await host.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));',
    'await motionEnded(host);',
  ],
  'waitForTimeout(<number>) with no reason in a comment': [
    'await page.click("#a");\nawait page.waitForTimeout(100);',
    'await page.click("#a");\n// Nothing may happen for a whole second: the real delay is what is asked.\nawait page.waitForTimeout(1000);',
  ],
  'a duration expected as a literal number of milliseconds': [
    'expect(motion.duration).toBe(150);',
    "expect(motion.duration).toBe(await resolveToken(page, T('motion-state-duration-medium'), 'duration'));",
  ],
  'a step of the duration scale, a spring or a curve of the scale named in a test': [
    "expect(duration).toBe(await resolveToken(page, '--tanrei-sys-motion-duration-short3', 'duration'));",
    "expect(duration).toBe(await resolveToken(page, '--tanrei-sys-motion-role-state-default', 'duration'));",
  ],
  "goto('about:blank') where the pointer hovers or leaves": [
    "await page.goto('about:blank');\nawait mount(page);\nawait page.hover('#card');",
    "await page.setContent(html);\nawait page.hover('#card');",
  ],
  'a size written by the test, then waited for with no frame asked for': [
    [
      "await stage(page, 'a').evaluate((el) => ((el as HTMLElement).style.inlineSize = '360px'));\nawait expect(host(page, 'a')).toHaveAttribute('data-narrow', '');",
      "await restyle(stage(page, 'a'), { 'inline-size': '360px' });\nawait expect(host(page, 'a')).toHaveAttribute('data-narrow', '');",
    ],
    // Written further down a function the page runs, after what it makes.
    [
      "await page.evaluate(() => {\n  const outer = document.createElement('div');\n  outer.id = 'outer';\n  outer.style.inlineSize = '300px';\n});\nawait expect.poll(() => inner.count()).toBe(1);",
      "await page.evaluate(() => {\n  const outer = document.createElement('div');\n  outer.id = 'outer';\n  outer.style.inlineSize = '300px';\n});\nawait askForFrame(page);\nawait expect.poll(() => inner.count()).toBe(1);",
    ],
  ],
  'an attribute, an element put in or taken out by the test, then waited for with no frame asked for': [
    [
      "await stage(page, 'a').evaluate((el) => el.setAttribute('data-narrow', ''));\nawait expect(host(page, 'a')).toHaveAttribute('data-released', '');",
      "await rewrite(stage(page, 'a'), (el) => el.setAttribute('data-narrow', ''));\nawait expect(host(page, 'a')).toHaveAttribute('data-released', '');",
    ],
    [
      "await host(page, 'a').evaluate((el) => el.querySelector('li')!.remove());\nawait expect.poll(() => focused(page)).toBe('Inter');",
      "await rewrite(host(page, 'a'), (el) => el.querySelector('li')!.remove());\nawait expect.poll(() => focused(page)).toBe('Inter');",
    ],
    [
      "await page.evaluate((html) => {\n  document.querySelector('main')!.insertAdjacentHTML('beforeend', html);\n}, markup);\nawait expect(page.locator('tanrei-tabs')).toHaveAttribute('data-overflow', '');",
      "await page.evaluate(async (html) => {\n  document.querySelector('main')!.insertAdjacentHTML('beforeend', html);\n  await new Promise((resolve) => requestAnimationFrame(resolve));\n}, markup);\nawait expect(page.locator('tanrei-tabs')).toHaveAttribute('data-overflow', '');",
    ],
    // A function of the file's own that writes: each call is a write.
    [
      "const narrow = (page: P) =>\n  stage(page).evaluate((el) => {\n    el.toggleAttribute('data-narrow', true);\n  });\nawait narrow(page);\nawait expect(host(page)).toHaveAttribute('data-released', '');",
      "const narrow = (page: P) => rewrite(stage(page), (el) => el.toggleAttribute('data-narrow', true));\nawait narrow(page);\nawait expect(host(page)).toHaveAttribute('data-released', '');",
    ],
    // A click waits for its element to be stable, which Playwright tells by frame callbacks: a frame is asked for.
    [
      "await host(page, 'a').evaluate((el) => el.setAttribute('open', ''));\nawait expect(menu(page)).toBeVisible();",
      "await host(page, 'a').evaluate((el) => el.setAttribute('open', ''));\nawait item(page, 0).click();\nawait expect(menu(page)).toBeVisible();",
    ],
  ],
  "a picture's complete polled as the wait for it": [
    "await expect.poll(() => media.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);",
    'await pictureDrawn(card(page, id));',
  ],
  'a value read at rest after a pointer action, then hovered, with no pointerAway() between': [
    // A click above, then a key that scrolls what is read under the pointer the click left there.
    [
      "test('a', async ({ page }) => {\n  await option(page, 'named', 1).click();\n  await tabTo(page, option(page, 'plain', 0));\n  const rest = await settledCss(ring, 'background-color');\n  await ring.hover();\n  await expect.poll(() => settledCss(ring, 'background-color')).not.toBe(rest);\n});",
      "test('a', async ({ page }) => {\n  await option(page, 'named', 1).click();\n  await tabTo(page, option(page, 'plain', 0));\n  await pointerAway(page, options(page, 'plain'));\n  const rest = await settledCss(ring, 'background-color');\n  await ring.hover();\n  await expect.poll(() => settledCss(ring, 'background-color')).not.toBe(rest);\n});",
    ],
    // A loop: the turn before left the pointer where this turn's page is mounted, and a move to the corner waits for nothing.
    [
      "test('a', async ({ page }) => {\n  for (const system of ['m3-like', 'cupertino']) {\n    await mountFixtures(page, spec, { system });\n    await page.mouse.move(0, 0);\n    const rest = await css(box, 'background-color');\n    await box.hover();\n    expect(await css(box, 'background-color')).not.toBe(rest);\n    await page.mouse.up();\n  }\n});",
      "test('a', async ({ page }) => {\n  for (const system of ['m3-like', 'cupertino']) {\n    await mountFixtures(page, spec, { system });\n    await pointerAway(page, box);\n    const rest = await css(box, 'background-color');\n    await box.hover();\n    expect(await css(box, 'background-color')).not.toBe(rest);\n    await page.mouse.up();\n  }\n});",
    ],
    // Read before the test's first pointer action, or with the pointer on another control on purpose: a hovered read.
    [
      "test('a', async ({ page }) => {\n  await page.mouse.click(1, 1);\n  const rest = await css(box, 'background-color');\n  await page.mouse.move(at.x, at.y);\n  await expect.poll(() => css(box, 'background-color')).not.toBe(rest);\n});",
      "test('a', async ({ page }) => {\n  const rest = await css(box, 'background-color');\n  await page.mouse.move(at.x, at.y);\n  await expect.poll(() => css(box, 'background-color')).not.toBe(rest);\n  await other.hover();\n  const hovered = await css(box, 'background-color');\n  await box.hover();\n  expect(await css(box, 'background-color')).not.toBe(hovered);\n});",
    ],
  ],
  'a colour polled with a plain read, then read exactly at that value with no wait for the motion': [
    "await expect.poll(() => css(c, 'background-color')).toBe(hovered);\nawait page.mouse.down();\nexpect(await css(c, 'background-color')).toBe(hovered);",
    "await expect.poll(() => css(c, 'background-color')).toBe(hovered);\nawait motionEnded(host);\nawait page.mouse.down();\nexpect(await css(c, 'background-color')).toBe(hovered);",
  ],
};

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    // test-results/ holds what a run that may still be going writes and removes (the harsh self tests keep their own
    // under test/harsh/self): reading it races that run, and it holds no source.
    if (entry.isDirectory()) return ['generated', 'fixtures', 'test-results'].includes(entry.name) ? [] : files(file);
    return /\.ts$/.test(entry.name) ? [file] : [];
  });

/** The tests and their shared helpers. */
const sources = () => [...files(path.join(pkg, 'src')).filter((file) => file.endsWith('.test.ts')), ...files(path.join(pkg, 'test'))];

for (const [rule, { count, allowed }] of Object.entries(RULES)) {
  test(`timing guard: ${rule}`, () => {
    const found = {};
    for (const file of sources()) {
      const name = path.relative(pkg, file).split(path.sep).join('/');
      const n = count(fs.readFileSync(file, 'utf8'), name);
      if (n) found[name] = n;
    }
    assert.deepEqual(found, allowed, 'a file with more is a new offender: fix it; a file with fewer: lower its count, or take it off the list');
  });

  test(`timing guard: ${rule} — catches a planted offender`, () => {
    // One pair, or several: [offender, its correct form].
    const pairs = Array.isArray(PLANTED[rule][0]) ? PLANTED[rule] : [PLANTED[rule]];
    for (const [wrong, right] of pairs) {
      assert.equal(count(wrong), 1, wrong);
      assert.equal(count(right), 0, right);
    }
  });
}
