// A rule that styles an element by the state of a form control BEFORE it (`.input:placeholder-shown + .hint`,
// `.input:invalid ~ .note`) is left unrestyled by WebKit when a script changes that state in the way a component's
// update does (below): the sibling keeps the style of the state before. Write it from the element that holds both
// instead, which every engine restyles:
// `.box:has(> .input:placeholder-shown) > .hint`.
//
// What was measured (Playwright's WebKit 26.6, Chromium 153, Firefox 155; a control and a sibling `.s` after it, a rule
// `.c:<state> + .s` and `.c:<state> ~ .s` that gives `.s` a height and a color; after each scripted change, two frames,
// then `.c.matches(':<state>')` against the sibling's height and computed color):
//
// - In a shadow root, when the change comes in the same task as another change of the control's attributes (its `dir`
//   taken off, as the embedded text input's render does before it empties the text area) and the shadow root's styles
//   have a rule for one of the control's own pseudo-elements (`::placeholder`, `::-webkit-inner-spin-button`), WebKit
//   restyled no sibling, through `+` or `~`, for every state in REFUSED: setting `value`, `placeholder`, `required`,
//   `readOnly`, `disabled`, `open` or `setCustomValidity()` (an input's `:placeholder-shown` in the document too, out of
//   any shadow root). A multi-line embedded text input written with
//   `.input:placeholder-shown + .hint` stayed 0 px tall in WebKit once its value was emptied by script (78 px in
//   Chromium, as tall as its placeholder's three lines); written with `.box:has(> .input:placeholder-shown) > .hint`,
//   78 px in WebKit too.
// - A text area's `:invalid` in a shadow root was missed even with no other change and no such rule.
// - `:checked`, `:indeterminate` and `:default` were restyled in every case, so they are not refused. Chromium and
//   Firefox restyled every case, and the `:has()` form was restyled in every engine and case.
//
// Not covered here, though measured in the same way: `:focus` and `:focus-visible` of an input were missed too (of a
// focusable div they were not), and so was a class or an attribute of an input (`.input[data-x] + .s`). Neither can be
// told apart from a harmless use by the selector alone. `:user-invalid`, `:user-valid`, `:autofill` and `:blank` need a
// person's input or the browser's autofill and were not measured.
//
// Read from the source, as the build reads it: every `css` template of a module (scripts/css-literals.js) and every
// light-DOM stylesheet (`src/**/*.css`), each cut into its selectors as an engine reads them, nesting resolved
// (test/light-selectors.js). A selector written in a plain string outside a `css` template is not read.
// Run by `pnpm --filter @tanrei/web test:node`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findCssTemplates } from '../scripts/css-literals.js';
import { compoundsOf, functionsOf, selectorsOf, styleSelectors } from './light-selectors.js';

const src = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'src');

/** The states WebKit was measured not to restyle a following sibling by, after a scripted change (above). */
export const REFUSED = new Set(['placeholder-shown', 'invalid', 'valid', 'in-range', 'out-of-range', 'required', 'optional', 'read-only', 'read-write', 'disabled', 'enabled', 'open']);

/** The pseudo-classes a compound asks for — its own, and those inside `:is()`, `:where()` and `:not()` — but not inside `:has()`, which WebKit restyles. */
function states(compound) {
  let own = '';
  let depth = 0;
  // `:has(…)` is taken out whole; what stands in any other parenthesis is the compound's own condition.
  for (let i = 0; i < compound.length; i++) {
    if (depth === 0 && compound.startsWith(':has(', i)) {
      let end = i + ':has('.length;
      for (let open = 1; end < compound.length && open; end++) open += compound[end] === '(' ? 1 : compound[end] === ')' ? -1 : 0;
      i = end - 1;
      continue;
    }
    if (compound[i] === '(') depth += 1;
    if (compound[i] === ')') depth -= 1;
    own += compound[i];
  }
  return [...own.matchAll(/(?<!:):([a-z-]+)/g)].map((match) => match[1]);
}

/** The pseudo-classes whose argument is a list of selectors, each of which may hold a combinator of its own. */
const LISTS = new Set(['is', 'where', 'not', 'matches']);

/** The compounds that stand before a `+` or `~` combinator in a selector, and in the selectors inside its `:is()`, `:where()` and `:not()`. */
export function beforeSibling(selector) {
  const found = [];
  const compounds = compoundsOf(selector);
  compounds.forEach((compound, index) => {
    const next = compounds[index + 1];
    if (next && (next.by === '+' || next.by === '~')) found.push(compound.text);
    for (const { name, argument } of functionsOf(compound.text)) if (LISTS.has(name)) for (const inner of selectorsOf(argument)) found.push(...beforeSibling(inner));
  });
  return found;
}

/** The refused states a selector asks of an element before a `+` or `~` combinator. */
export const statesBeforeSibling = (selector) => [...new Set(beforeSibling(selector).flatMap(states))].filter((state) => REFUSED.has(state));

/** The refused selectors of a stylesheet: `<selector> (:<state>)`. */
export function refusedSelectors(css) {
  return styleSelectors(css).flatMap((selector) => {
    const found = statesBeforeSibling(selector);
    return found.length ? [`${selector.replace(/\s+/g, ' ')} (${found.map((state) => `:${state}`).join(', ')})`] : [];
  });
}

/** Every source file under `dir` that is not a test: `.ts` modules and `.css` stylesheets. */
function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(file);
    return /\.(ts|css)$/.test(entry.name) && !/\.(test|d)\.ts$/.test(entry.name) ? [file] : [];
  });
}

/** The stylesheets of a file: a `.css` file whole, or each `css` template of a module, its interpolations left out. */
function sheetsOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.css')) return [text];
  return findCssTemplates(text).map(({ parts }) => parts.map(([start, end]) => text.slice(start, end)).join(''));
}

test('reads a refused state before + or ~, in a nested rule and inside :is(), :where() and :not()', () => {
  assert.deepEqual(refusedSelectors('.input:placeholder-shown + .hint { a: b; }'), ['.input:placeholder-shown + .hint (:placeholder-shown)']);
  assert.deepEqual(refusedSelectors('.a:invalid ~ .b, .c:not(:placeholder-shown):required ~ .d { a: b; }'), ['.a:invalid ~ .b (:invalid)', '.c:not(:placeholder-shown):required ~ .d (:placeholder-shown, :required)']);
  assert.deepEqual(refusedSelectors('.input:disabled { & + .label { a: b; } }'), [':is(.input:disabled) + .label (:disabled)']);
  assert.deepEqual(refusedSelectors('@media (forced-colors: active) { :where(.a:out-of-range ~ .b) .c { a: b; } }'), [':where(.a:out-of-range ~ .b) .c (:out-of-range)']);
  assert.deepEqual(refusedSelectors(':host(:hover) .x:read-only + .y::after { a: b; }'), [':host(:hover) .x:read-only + .y::after (:read-only)']);
});

test('leaves the :has() form, a state after the combinator or before another combinator, and the states WebKit restyles', () => {
  const css = `
    .box:has(> .input:placeholder-shown) > .hint { a: b; }
    .box:has(> .input:placeholder-shown) + .next { a: b; }
    .a + .b:placeholder-shown, .a ~ .b:invalid { a: b; }
    .a:placeholder-shown > .b, .a:invalid .b { a: b; }
    .a:checked + .b, .a:indeterminate ~ .b, .a:default + .b { a: b; }
    .input::placeholder + .b { a: b; }
    /* .a:placeholder-shown + .b { a: b; } */
    @keyframes k { from { a: b; } }
  `;
  assert.deepEqual(refusedSelectors(css), []);
});

test('no component style asks a refused state of an element before + or ~', () => {
  const files = sources(src);
  assert.ok(files.length > 100, `reads the package's sources (${files.length} files)`);
  let siblings = 0;
  const found = [];
  for (const file of files) {
    for (const css of sheetsOf(file)) {
      for (const selector of styleSelectors(css)) if (beforeSibling(selector).length) siblings += 1;
      found.push(...refusedSelectors(css).map((selector) => `${path.relative(src, file).split(path.sep).join('/')}: ${selector}`));
    }
  }
  assert.ok(siblings > 50, `reads the selectors with + or ~ (${siblings})`);
  assert.deepEqual(
    found,
    [],
    'WebKit does not restyle a sibling of a form control by its state after a script changes it: ask the element that holds both, `.box:has(> .input:placeholder-shown) > .hint`',
  );
});
