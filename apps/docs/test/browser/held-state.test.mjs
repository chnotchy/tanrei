// What an element held in a state draws (lib/visuals/pseudo-states.ts), in Chromium:
//
// - every element of the web package, held, adopts copies of its sheets that keep every rule of the sheet with every
//   declaration the browser read from it — the property, its value and its priority — in the same order, each
//   selector the rule's own with its conditions written as themselves or the figure's marks, and only the figure's
//   rules put in (the rule that holds a held element still, a hover-only rule's rules for a screen that does not
//   hover). A sheet written back from the browser's `cssText` lost a `var()` shorthand that a later longhand overrides
//   (a role's `font`, the slider handle's `background`) and wrote `all` out as every longhand;
// - on the slider's and the navigation drawer's pages, the element the anatomy figure held focused to read its focus
//   ring (the slider, a drawer item) keeps the held copies, and computes, in each of its shadow tree's elements and
//   the `::before` and `::after` they generate, and so does what holds it, the same value of every property as with
//   its own sheets: at rest; held focused, as the live element focused from the keyboard; and held hovered, as the live
//   element under the pointer. The transitions are left out, since a held element is still by design;
// - a fixture on a page of its own, held in each state, draws what it draws in that state live, every element of its
//   stage (below).
//
//   pnpm --filter @tanrei/docs build && pnpm --filter @tanrei/docs test:browser
//
// It reads `dist/` and the web package's bundle, and serves `dist/` on a free port, as the host does (host.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { serveDist } from './host.mjs';
import { launch, settlePage } from './launch.mjs';

// Each test's limit, the backstop for a wait with none of its own (launch.mjs).
const LIMIT = { timeout: 120_000 };

const docs = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(docs, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('apps/docs/dist holds no site: run `pnpm --filter @tanrei/docs build` first');
const repo = path.join(docs, '../..');
const bundle = path.join(repo, 'packages/web/dist/tanrei.bundle.js');
const manifest = JSON.parse(fs.readFileSync(path.join(repo, 'packages/web/custom-elements.json'), 'utf8'));
const tags = manifest.modules.flatMap((module) => module.declarations ?? []).flatMap((declaration) => (declaration.tagName ? [declaration.tagName] : []));
/** The figure's script, as the page would run it, with what it exports given to the test. */
const pseudoStates = `${stripTypeScriptTypes(fs.readFileSync(path.join(docs, 'src/lib/visuals/pseudo-states.ts'), 'utf8'))}\nwindow.docsPseudoStates = { hold, wordsOf, STATE_ATTRIBUTE };\n`;

let host;
let browser;
before(async () => {
  host = await serveDist(dist);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await host?.close();
});

test('every element, held, adopts copies that keep every rule of its sheets with every declaration', LIMIT, async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  // A page of its own, which defines no element before the bundle does.
  await page.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body></html>');
  await page.addScriptTag({ path: bundle, type: 'module' });
  await page.addScriptTag({ content: pseudoStates, type: 'module' });
  await page.waitForFunction(() => 'docsPseudoStates' in window && customElements.get('tanrei-button'));
  const result = await page.evaluate(async (tags) => {
    const { hold, STATE_ATTRIBUTE } = window.docsPseudoStates;
    const stage = document.createElement('div');
    document.body.append(stage);
    const differences = [];
    let sheets = 0;
    let copied = 0;
    let rules = 0;
    /** The figure's own rules: the rule that holds a held element still, and a hover-only rule's rules for a screen that does not hover. */
    const ours = (rule) => ('selectorText' in rule && rule.selectorText.includes(STATE_ATTRIBUTE)) || (rule instanceof CSSMediaRule && /^not \(hover: ?hover\)$/.test(rule.conditionText ?? rule.media.mediaText));
    /** A held selector as it was written: each condition, written as itself or the figure's mark, as itself again. */
    const unheld = (selector) => selector?.replace(/:is\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*?), \[data-docs-held~="[\w-]+"\]\)/g, '$1');
    const declarations = (style) => [...Array(style.length)].map((_, at) => style.item(at)).map((name) => `${name}: ${style.getPropertyValue(name)}${style.getPropertyPriority(name) ? ' !important' : ''}`);
    const compare = (original, copy, where) => {
      const kept = [...copy].filter((rule) => !ours(rule));
      if (kept.length !== original.length) return differences.push(`${where}: ${original.length} rules, ${kept.length} in the copy`);
      [...original].forEach((rule, at) => {
        const other = kept[at];
        const here = `${where} > ${rule.selectorText ?? rule.cssText.slice(0, rule.cssText.indexOf('{')).trim()}`;
        rules++;
        if (rule.constructor !== other.constructor || (rule.selectorText ?? rule.conditionText ?? '') !== (unheld(other.selectorText) ?? other.conditionText ?? '')) return differences.push(`${here}: another rule in the copy (${unheld(other.selectorText) ?? other.conditionText})`);
        if (rule.style) {
          const [a, b] = [declarations(rule.style), declarations(other.style)];
          const lost = a.filter((line) => !b.includes(line));
          const added = b.filter((line) => !a.includes(line));
          if (lost.length || added.length) differences.push(`${here}: lost ${lost.slice(0, 4).join('; ')}${lost.length > 4 ? ` (+${lost.length - 4})` : ''}; added ${added.slice(0, 4).join('; ')}${added.length > 4 ? ` (+${added.length - 4})` : ''}`);
        }
        if (rule.cssRules) compare(rule.cssRules, other.cssRules ?? [], here);
      });
    };
    const seen = new Set();
    let elements = 0;
    for (const tag of tags) {
      if (!customElements.get(tag)) continue;
      const element = document.createElement(tag);
      stage.append(element);
      await element.updateComplete;
      if (!element.shadowRoot) continue;
      elements++;
      const originals = [...element.shadowRoot.adoptedStyleSheets];
      hold(element, []);
      element.shadowRoot.adoptedStyleSheets.forEach((copy, at) => {
        const original = originals[at];
        if (seen.has(original)) return;
        seen.add(original);
        sheets++;
        if (copy !== original) copied++;
        compare(original.cssRules, copy.cssRules, tag);
      });
      element.remove();
    }
    return { elements, sheets, copied, rules, differences };
  }, tags);
  await context.close();
  assert.deepEqual(result.differences, [], `every rule of ${result.sheets} sheets (${result.rules} rules) kept in its copy`);
  assert.ok(result.elements > 100, `the web package's elements are defined (${result.elements})`);
  assert.ok(result.copied > 40, `the sheets with a rule to hold are copied (${result.copied} of ${result.sheets})`);
  console.log(`${result.elements} elements, ${result.sheets} sheets, ${result.copied} copied, ${result.rules} rules compared`);
});

/** The pages whose anatomy figure holds an element focused to read its focus ring, and that element. */
const FIGURES = [
  { page: 'slider', element: 'tanrei-slider' },
  { page: 'navigation-drawer', element: 'tanrei-navigation-drawer-item' },
];

for (const { page: name, element: tag } of FIGURES) {
  test(`${name}: the element the anatomy figure held draws, at rest, focused and hovered, what it draws with its own sheets`, LIMIT, async () => {
    // The site's policy allows only its own scripts: the test's copy of the figure's script is let in (`bypassCSP`).
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light', bypassCSP: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${host.origin}/components/${name}/`);
    await page.waitForLoadState('load');
    // The anatomy figure brought into view and drawn (bounded: launch.mjs).
    await page.evaluate(() => document.querySelector('[data-blueprint-figure="anatomy"]').scrollIntoView({ block: 'center' }));
    await page.waitForFunction(() => document.querySelector('[data-blueprint-figure="anatomy"] [data-example-overlay][data-drawn]:not([data-drawing])'), null, { timeout: 15_000 });
    await settlePage(page, { fonts: true });
    await page.mouse.move(0, 0);

    // The element the figure held: in the anatomy figure, the one of its tag whose shadow root adopts the figure's copies.
    const found = await page.evaluate((tag) => {
      const figure = document.querySelector('[data-blueprint-figure="anatomy"]');
      const all = [];
      const walk = (root) => {
        for (const element of root.querySelectorAll('*')) {
          if (element.localName === tag) all.push(element);
          if (element.shadowRoot) walk(element.shadowRoot);
        }
      };
      walk(figure);
      const held = all.filter((element) => element.shadowRoot.adoptedStyleSheets.some((sheet) => [...sheet.cssRules].some((rule) => rule.selectorText?.includes('data-docs-held'))));
      if (held.length) held[0].dataset.heldUnderTest = '';
      return { all: all.length, held: held.length };
    }, tag);
    assert.ok(found.held >= 1, `${name}: the anatomy figure held a ${tag} (of ${found.all}) and it keeps the copies`);

    // The figure's script, with what it exports given to the test: it holds the element as the figure does, from the
    // element's own sheets.
    await page.addScriptTag({ content: pseudoStates, type: 'module' });
    await page.waitForFunction(() => 'docsPseudoStates' in window);
    await page.evaluate(() => {
      const element = document.querySelector('[data-held-under-test]') ?? [...document.querySelectorAll('*')].flatMap((each) => (each.shadowRoot ? [...each.shadowRoot.querySelectorAll('[data-held-under-test]')] : []))[0];
      // What the figure draws the element on, and every element of it with a shadow root: what holds the element (a
      // drawer, a group) is held with it, up to the stage.
      const stage = element.closest('.stage') ?? element.parentElement;
      const all = (root) => [...root.querySelectorAll('*')].flatMap((each) => [each, ...(each.shadowRoot ? all(each.shadowRoot) : [])]);
      const hosts = all(stage).filter((each) => each.shadowRoot);
      const own = new Map(hosts.map((each) => [each, (each.constructor.elementStyles ?? []).map((style) => (style instanceof CSSStyleSheet ? style : style.styleSheet))]));
      /** Every element of the stage drawn from its own sheets (a sheet the element made itself is in both). */
      const ownSheets = () => {
        for (const each of hosts) each.shadowRoot.adoptedStyleSheets = each.shadowRoot.adoptedStyleSheets.map((sheet, at) => own.get(each)[at] ?? sheet);
      };
      ownSheets();
      const SKIP = /^transition/;
      /**
       * Every computed value of the host and of each element of its shadow tree, and of the `::before` and `::after` they
       * generate, and of what holds the element. A computed style lists every custom property in scope, the site's
       * tokens with them (some ten thousand an element): read for three boxes of each of some twenty elements, six
       * times, the values took most of the test's two minutes on CI. A `::before` or an `::after` whose `content` is
       * `none` is not generated and draws nothing: only its `content` is read, so that one generated in one reading and
       * not in the other still differs.
       */
      const read = () => {
        for (const node of [element, ...element.shadowRoot.querySelectorAll('*')]) for (const animation of node.getAnimations({ subtree: true })) if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
        const values = new Map();
        [element, ...element.shadowRoot.querySelectorAll('*')].forEach((node, at) => {
          const name = `${at} <${node.localName}${node.className && typeof node.className === 'string' ? ` class="${node.className}"` : ''}>`;
          for (const pseudo of [null, '::before', '::after']) {
            const style = getComputedStyle(node, pseudo);
            const box = `${name}${pseudo ?? ''} `;
            if (pseudo && style.getPropertyValue('content') === 'none') {
              values.set(`${box}content`, 'none');
              continue;
            }
            for (let k = 0; k < style.length; k++) {
              const property = style[k];
              if (!SKIP.test(property)) values.set(box + property, style.getPropertyValue(property));
            }
          }
        });
        // What holds the element (a drawer is focused within while its item has the focus, and draws its guides).
        const parent = getComputedStyle(element.parentElement);
        for (let k = 0; k < parent.length; k++) values.set(`parent ${parent[k]}`, parent.getPropertyValue(parent[k]));
        return values;
      };
      const diff = (a, b) =>
        [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key)).map((key) => `${key}: ${a.get(key)} → ${b.get(key)}`);
      /** The element held in `words` as the figure holds it, read, and let go. */
      const heldRead = (words) => {
        const release = window.docsPseudoStates.hold(element, words, { within: stage });
        const values = read();
        release();
        ownSheets();
        return values;
      };
      const focusable = () => element.shadowRoot.querySelector('[tabindex]:not([tabindex="-1"]), button, a[href], input') ?? element;
      // The figure's stage is a picture (`inert`: nothing in it takes the focus or the pointer); the test makes it live,
      // for every reading alike, so that the live element can be focused and hovered.
      element.closest('[inert]')?.removeAttribute('inert');
      window.heldUnderTest = { read, diff, heldRead, focusable, element };
    });

    // At rest: the copies, with nothing marked, draw what its own sheets draw.
    const rest = await page.evaluate(() => {
      const { read, diff, heldRead } = window.heldUnderTest;
      const own = read();
      return { count: own.size, differences: diff(own, heldRead([])) };
    });
    assert.ok(rest.count > 1000, `${name}: values read (${rest.count})`);
    assert.deepEqual(rest.differences, [], `${name}: at rest, the copies draw what the element's own sheets draw`);

    // Focused: the live element focused from the keyboard (Tab back to it from the element before it), then the element
    // held focused.
    await page.evaluate(() => window.heldUnderTest.focusable().focus());
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const target = window.heldUnderTest.focusable();
      const chain = [];
      for (let active = document.activeElement; active; active = active.shadowRoot?.activeElement) chain.push(`${active.localName}.${active.className}`);
      return { visible: target.matches(':focus-visible'), localName: `${target.localName}.${target.className} (focused: ${chain.join(' > ')})` };
    });
    assert.ok(focused.visible, `${name}: the live element shows its focus (${focused.localName} matches :focus-visible)`);
    const focusDifferences = await page.evaluate(() => {
      const { read, diff, heldRead, focusable } = window.heldUnderTest;
      const live = read();
      focusable().blur();
      return diff(live, heldRead(['focused']));
    });
    assert.deepEqual(focusDifferences, [], `${name}: held focused, it draws what it draws focused from the keyboard`);

    // Hovered: the live element under the pointer, then the element held hovered with the pointer away.
    const box = await page.evaluate(() => {
      const rect = window.heldUnderTest.focusable().getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    // The live reading stays in the page, not carried out and back in: with every custom property in scope of every
    // box, some two hundred thousand values.
    await page.evaluate(() => {
      window.heldUnderTest.live = window.heldUnderTest.read();
    });
    await page.mouse.move(0, 0);
    const hoverDifferences = await page.evaluate(() => {
      const { diff, heldRead, live } = window.heldUnderTest;
      return diff(live, heldRead(['hovered']));
    });
    assert.deepEqual(hoverDifferences, [], `${name}: held hovered, it draws what it draws under the pointer`);
    assert.deepEqual(errors, [], `${name}: no error on the page`);
    await context.close();
  });
}

// ── A fixture held in a state, beside the same fixture in that state live ────────────────────────────────────────────
//
// On a page of its own (the package's stylesheet, the fixture's staging and stage, as the web package's fixture
// document draws it), the element is held in each state with the pointer and the focus away, as a figure holds it up to
// its stage, and every value of every element of the stage's tree (shadow trees and the `::before` and `::after` they
// generate) is read; then it is put in that state live — the keyboard's focus on the part it focuses first (Tab back to
// it), the pointer on that part, the pointer pressed on it — and read again. What differs is what a figure would draw
// that the live element does not: a condition in `:not()`, an ancestor's state, a state held on every one of a part
// the component draws more than once.
const documents = JSON.parse(fs.readFileSync(path.join(docs, 'src/fixture-documents.generated.json'), 'utf8'));
const tanreiCss = path.join(repo, 'packages/web/dist/tanrei.css');

/** The fixtures, the element of each that is held, the states compared, and what each case is there for. */
const LIVE = [
  // `:is(button, a).connected:not(:focus-visible)::after`: a connected button's divider, drawn only while it has no keyboard focus.
  { component: 'button-group', fixture: 'connected-divider', element: 'tanrei-button:nth-of-type(2)', states: ['focused', 'hovered', 'pressed'] },
  // The drawer's guides, drawn while the pointer is over it or the focus is in it (`:host(:hover)`, `:host(:focus-within)`), an item held.
  { component: 'navigation-drawer', fixture: 'groups', element: 'tanrei-navigation-drawer-item[value="tanrei"]', states: ['focused', 'hovered', 'pressed'] },
  // Two handles: the state is the one handle's that the pointer or the keyboard is on.
  { component: 'slider', fixture: 'range', element: 'tanrei-slider', states: ['focused', 'hovered', 'pressed'] },
  // A bare `[data-pressed]` (any press, whatever the feedback): the value indicator a pressed handle shows.
  { component: 'slider', fixture: 'continuous', element: 'tanrei-slider', attributes: { 'value-indicator': 'active' }, states: ['focused', 'pressed'] },
  // States in the alternatives of one `:is()` (hovered, focused, pressed): the handle revealed in each.
  { component: 'handle', fixture: 'default', element: 'tanrei-handle', states: ['focused', 'hovered', 'pressed'] },
];

for (const { component, fixture, element: selector, attributes = {}, states } of LIVE) {
  test(`${component}/${fixture}: held ${states.join(', ')}, it draws what it draws in each live`, LIMIT, async () => {
    const fixtureDocument = documents[component];
    const stage = fixtureDocument.stages.find((each) => each.id === fixture);
    assert.ok(stage, `${component}/${fixture}: the web package's fixture document has the stage`);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${fixtureDocument.staging}</style></head><body><main><button data-before>Before</button>${stage.html}</main></body></html>`);
    await page.addStyleTag({ path: tanreiCss });
    await page.addScriptTag({ path: bundle, type: 'module' });
    await page.addScriptTag({ content: pseudoStates, type: 'module' });
    const tag = selector.match(/^[\w-]+/)[0];
    await page.waitForFunction((tag) => 'docsPseudoStates' in window && customElements.get(tag), tag);
    await page.evaluate(
      async ({ selector, attributes }) => {
        const stage = document.querySelector('.stage');
        const element = stage.querySelector(selector);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        const all = (root) => [...root.querySelectorAll('*')].flatMap((each) => [each, ...(each.shadowRoot ? all(each.shadowRoot) : [])]);
        for (const each of all(stage)) await each.updateComplete;
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const SKIP = /^transition/;
        /** Every value of every element of the stage's tree; of the custom properties, the components' own (`--_…`), not the tokens they inherit. */
        const read = () => {
          for (const each of all(stage)) for (const animation of each.getAnimations()) if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
          const values = new Map();
          [stage, ...all(stage)].forEach((node, at) => {
            const name = `${at} <${node.localName}${node.className && typeof node.className === 'string' ? ` class="${node.className.replace(/\s+/g, ' ').trim()}"` : ''}>`;
            for (const pseudo of [null, '::before', '::after']) {
              const style = getComputedStyle(node, pseudo);
              const box = `${name}${pseudo ?? ''} `;
              if (pseudo && style.getPropertyValue('content') === 'none') {
                values.set(`${box}content`, 'none');
                continue;
              }
              for (let k = 0; k < style.length; k++) {
                const property = style[k];
                if (SKIP.test(property) || property.startsWith('--tanrei-')) continue;
                values.set(box + property, style.getPropertyValue(property));
              }
            }
          });
          return values;
        };
        /** The values that differ; an element drawn in one reading only is named once, with its first value. */
        const diff = (a, b) => {
          const boxes = (values) => new Set([...values.keys()].map((key) => key.slice(0, key.lastIndexOf(' '))));
          const [inA, inB] = [boxes(a), boxes(b)];
          const alone = new Set([...inA].filter((box) => !inB.has(box)).concat([...inB].filter((box) => !inA.has(box))));
          const named = new Set();
          return [...new Set([...a.keys(), ...b.keys()])]
            .filter((key) => a.get(key) !== b.get(key))
            .flatMap((key) => {
              const box = key.slice(0, key.lastIndexOf(' '));
              if (!alone.has(box)) return [`${key}: ${a.get(key)} → ${b.get(key)}`];
              if (named.has(box)) return [];
              named.add(box);
              return [`${box}: drawn ${inA.has(box) ? 'live only' : 'held only'}`];
            });
        };
        // The part the keyboard focuses first in the element's shadow tree, where the pointer is put too.
        const focusable = () => element.shadowRoot.querySelector('[tabindex]:not([tabindex="-1"]), button, a[href], input') ?? element;
        const feedback = getComputedStyle(element).getPropertyValue('--tanrei-sys-behavior-pressed-feedback').trim();
        window.liveUnderTest = { read, diff, focusable, element, stage, feedback, all };
      },
      { selector, attributes },
    );
    const box = await page.evaluate(() => {
      const rect = window.liveUnderTest.focusable().getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    const frames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.move(0, 0);
    const failures = [];
    await page.evaluate(() => (window.liveUnderTest.rest = window.liveUnderTest.read()));
    // Each state held first, with the pointer and the focus away, then live: a press's click may change what the
    // fixture draws (a drawer item is selected), so a press comes last in each list.
    for (const state of states) {
      // Held; a press with the pointer on what it presses, so hovered too.
      await page.evaluate(async (state) => {
        const { read, element, stage, feedback } = window.liveUnderTest;
        const { hold, wordsOf } = window.docsPseudoStates;
        const words = state === 'pressed' ? ['hovered', ...wordsOf('pressed', feedback)] : wordsOf(state, feedback);
        const release = hold(element, words, { within: stage });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        window.liveUnderTest.held = read();
        release();
      }, state);
      await frames();
      // Live.
      if (state === 'focused') {
        await page.evaluate(() => window.liveUnderTest.focusable().focus());
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const visible = await page.evaluate(() => window.liveUnderTest.focusable().matches(':focus-visible'));
        assert.ok(visible, `${component}/${fixture}: the live element shows its keyboard focus`);
      } else {
        await page.mouse.move(box.x, box.y);
        if (state === 'pressed') await page.mouse.down();
      }
      await frames();
      const { differences, drawn } = await page.evaluate(() => {
        const { read, diff, held, rest } = window.liveUnderTest;
        return { differences: diff(read(), held), drawn: diff(rest, held).length };
      });
      if (differences.length) failures.push(`${state}: ${differences.length} values differ\n    ${differences.slice(0, 40).join('\n    ')}`);
      assert.ok(drawn > 0, `${component}/${fixture}: held ${state}, it draws something the element at rest does not`);
      if (state === 'pressed') await page.mouse.up();
      await page.mouse.move(0, 0);
      // The focus taken away: to the button before the stage, and off it.
      await page.evaluate(() => {
        document.querySelector('[data-before]').focus();
        document.querySelector('[data-before]').blur();
      });
      await frames();
    }
    // Let go of every state, nothing it held stays: no part keeps a mark, and the host carries no state.
    const kept = await page.evaluate(() => {
      const { all, stage } = window.liveUnderTest;
      return all(stage)
        .filter((each) => each.hasAttribute('data-docs-held') || each.hasAttribute('data-docs-state'))
        .map((each) => each.localName);
    });
    assert.deepEqual(failures, [], `${component}/${fixture}: held, it draws what it draws live`);
    assert.deepEqual(kept, [], `${component}/${fixture}: let go, nothing it held stays`);
    assert.deepEqual(errors, [], `${component}/${fixture}: no error on the page`);
    await context.close();
  });
}
