// The reader of the rules the package ships (test/shipped-styles.js), which the node checks that read selectors use:
// it reads every element the package defines, and every rule of their shadow roots — those a `css` template holds, and
// those a template does not hold whole (a plain string handed to `unsafeCSS()`, an interpolation, a primitive's rule).
// Run after the build, by `pnpm --filter @tanrei/web test:node`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findCssTemplates } from '../scripts/css-literals.js';
import { styleSelectors } from './light-selectors.js';
import { definedTags, lightSheets, shadowSheets } from './shipped-styles.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(pkg, 'src');

/** A selector without its white space, which the build takes out (`:is(a, b)` is `:is(a,b)`). */
const bare = (selector) => selector.replace(/\s+/g, '');

/** Every module under `src/` that is not a test. */
function modules(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : modules(file);
    return /\.ts$/.test(entry.name) && !/\.(test|d)\.ts$/.test(entry.name) ? [file] : [];
  });
}

test('reads every element the package defines, as the manifest lists them', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(pkg, 'custom-elements.json'), 'utf8'));
  const listed = manifest.modules.flatMap((module) => (module.declarations ?? []).map((declaration) => declaration.tagName).filter(Boolean));
  const tags = await definedTags();
  assert.ok(tags.length > 100, `defines the package's elements (${tags.length})`);
  assert.deepEqual([...tags].sort(), [...new Set(listed)].sort());
});

test('reads a rule written in a plain string, which no css template holds', async () => {
  const file = 'components/one-time-code-input/one-time-code-input.styles.ts';
  const selector = ':where(.input:hover ~ .row) :is(.cell, .mark)';
  // The premise: the rule is written in a plain string (`on()`, handed to `stateRules()`), so the static text of the
  // module's `css` templates does not hold it.
  const text = fs.readFileSync(path.join(src, file), 'utf8');
  const templates = findCssTemplates(text).flatMap(({ parts }) => styleSelectors(parts.map(([start, end]) => text.slice(start, end)).join('')));
  assert.ok(templates.length > 10, `reads the module's templates (${templates.length} selectors)`);
  assert.ok(!templates.some((each) => each.includes('.input:hover')), 'the css templates hold the hover rule: take another rule as the example');
  const sheet = (await shadowSheets()).find((each) => each.name === file);
  assert.ok(sheet, `${file} is read`);
  assert.deepEqual(sheet.elements, ['tanrei-one-time-code-input']);
  assert.ok(styleSelectors(sheet.css).map(bare).includes(bare(selector)), `${file}: ${selector}`);
});

test('reads every selector of each css template written with no interpolation, and more than the templates hold', async () => {
  const read = (await shadowSheets()).flatMap(({ css }) => styleSelectors(css));
  const shipped = new Set(read.map(bare));
  // A template with no interpolation is shipped as written (its white space aside): each of its selectors is read here.
  let whole = 0;
  let written = 0;
  const unread = [];
  for (const file of modules(src)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const { parts } of findCssTemplates(text)) {
      const selectors = styleSelectors(parts.map(([start, end]) => text.slice(start, end)).join(''));
      written += selectors.length;
      if (parts.length > 1) continue;
      whole += selectors.length;
      for (const selector of selectors) if (!shipped.has(bare(selector))) unread.push(`${path.relative(src, file)}: ${selector}`);
    }
  }
  assert.ok(whole > 100, `reads the selectors of the templates with no interpolation (${whole})`);
  assert.deepEqual(unread, [], 'selectors of a css template that no element adopts: this reader does not see them, so neither do the checks');
  // What the templates' static text holds is a part of what is shipped: interpolations and plain strings add the rest.
  assert.ok(read.length > written, `the shadow roots' ${read.length} selectors, the css templates' ${written}`);
});

test('reads the light-DOM stylesheets as built', () => {
  const sheets = lightSheets();
  assert.ok(sheets.length > 10, `dist/ holds the stylesheets (${sheets.length}): build first`);
  assert.ok(!sheets.some(({ name }) => name === 'tanrei.css'), 'the one file that holds them all is not read twice');
  const selectors = sheets.flatMap(({ css }) => styleSelectors(css));
  assert.ok(selectors.length > 1000, `reads their selectors (${selectors.length})`);
});
