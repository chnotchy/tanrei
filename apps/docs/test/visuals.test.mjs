// The docs' figures drawn from the repository: what `src/lib/visuals/` makes of the specs and the tokens — the parts an
// anatomy figure numbers and its text alternative, the lengths a measure figure draws, the motions a demo plays, the
// color roles a role map draws, the grid of a state matrix, the controls of a playground and the keys of a keyboard
// map — each compared with the repository read from disk; the figures' words and the keys' names in the six languages;
// where the focus order figure and the keyboard map are placed; and the frame and its system switch, read from their
// sources.
//
//   pnpm --filter @tanrei/docs test:node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

register('./vite-shim.mjs', import.meta.url);
const { anatomyOf, anatomyAlt, blueprintStageOf, webPartsOf } = await import('../src/lib/visuals/anatomy.ts');
const { lengthsNotDrawnOf, measureFigureOf, measureLinesOf, measuresOf, partsNotDrawnOf } = await import('../src/lib/visuals/measure.ts');
const { motionDemoOf, motionRoleOf, motionsOf, numbered } = await import('../src/lib/visuals/motion.ts');
const { roleMapOf, rolesOf } = await import('../src/lib/visuals/roles.ts');
const { drawnMatrixOf, drawsStateMatrix, matrixOf, PSEUDO_STATES } = await import('../src/lib/visuals/states.ts');
const { heldText, holdSelector, wordsOf } = await import('../src/lib/visuals/pseudo-states.ts');
const { fixtureDocument } = await import('../src/lib/fixture-documents.ts');
const { CODE_FLAVORS, controlsAndGaps, controlsOf, NATIVE_CODE, playgroundOf, SIDE_BY_SIDE } = await import('../src/lib/visuals/playground.ts');
const { attributeOf, fromAttribute, hashEntries, hashKey, hashOf, isDefault, propertyOf, stateFromHash, writeHash } = await import('../src/lib/visuals/playground-state.ts');
const { ARROWS, NAMED_KEYS, keySegments, shortcutKeys, spokenChord } = await import('../src/lib/visuals/keyboard.ts');
const { strings } = await import('../src/lib/i18n.ts');
const { specs } = await import('../src/lib/repo.ts');
const { shippedSystems } = await import('../src/lib/tokens.ts');
const { source, translations } = await import('../i18n/locales.mjs');

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const read = (file) => fs.readFileSync(here(`../${file}`), 'utf8');
const json = (file) => JSON.parse(fs.readFileSync(here(`../../../${file}`), 'utf8'));
const config = json('tanrei.config.json');
const NS = config.namespace;
const light = json(`design/tokens/${NS}.light.tokens.json`);
/** A resolved token of the default system's light context, read from disk. */
const resolved = (dotted) => dotted.split('.').reduce((node, key) => node?.[key], light);
const languages = [source, ...translations].map(({ lang }) => lang);
/** The names of every spec the docs read, the default system's and a layer's. */
const names = Object.keys(specs).sort();
/** A component that lives in a layer has its resolved tokens in that layer's system only. */
const inDefault = (name) => !specs[name].layer;

describe('the figures’ words', () => {
  const keys = (lang) => Object.keys(strings(lang).visuals).sort();
  test('every language has the same words, none empty', () => {
    for (const lang of languages) {
      assert.deepEqual(keys(lang), keys('en'), `${lang}: the figures’ words are the English ones`);
      for (const [key, value] of Object.entries(strings(lang).visuals)) {
        for (const text of typeof value === 'string' ? [value] : Object.values(value)) assert.ok(text.trim(), `${lang}: visuals.${key}`);
      }
    }
  });
  test('the text of an anatomy figure has a sentence for every plural form a count of parts takes, each with the component and its parts', () => {
    for (const lang of languages) {
      const forms = strings(lang).visuals.anatomyAlt;
      assert.ok(forms.other, `${lang}: anatomyAlt.other`);
      const rules = new Intl.PluralRules(lang);
      for (let count = 1; count <= 40; count++) {
        const form = rules.select(count);
        assert.ok(form in forms || form === 'other', `${lang}: no sentence for ${count} parts (${form}), and none may be read from another form`);
      }
      for (const [form, text] of Object.entries(forms)) {
        assert.match(text, /\{component\}/, `${lang}: anatomyAlt.${form} names the component`);
        assert.match(text, /\{list\}/, `${lang}: anatomyAlt.${form} lists the parts`);
      }
    }
  });
});

describe('anatomy', () => {
  test('a part’s number is its place in the spec', () => {
    for (const name of names) {
      assert.deepEqual(
        anatomyOf(name).map(({ n, id, optional }) => [n, id, optional]),
        specs[name].anatomy.map((part, index) => [index + 1, part.id, part.optional ?? false]),
        name,
      );
    }
  });
  test('the text alternative is never empty: in every language, for every spec, it names the component and every part', () => {
    for (const lang of languages) {
      const forms = strings(lang).visuals.anatomyAlt;
      for (const name of names) {
        const text = anatomyAlt(name, forms, lang);
        assert.ok(text.trim(), `${lang}: ${name}`);
        assert.ok(text.includes(specs[name].title), `${lang}: ${name} names its title`);
        for (const part of specs[name].anatomy) assert.ok(text.includes(part.id), `${lang}: ${name} names ${part.id}`);
        assert.doesNotMatch(text, /\{\w+\}/, `${lang}: ${name}: every place is filled`);
      }
    }
    assert.equal(anatomyAlt('button', strings('en').visuals.anatomyAlt, 'en'), 'Button: 5 parts — container, label, icon, outline, and focus-ring.');
  });
});

describe('measurements', () => {
  test('every length is a dimension token of the component, at its resolved value in pixels', () => {
    for (const name of names.filter(inDefault)) {
      for (const measure of measuresOf(name)) {
        const token = resolved(measure.token);
        assert.equal(token?.$type, 'dimension', `${name}: ${measure.token}`);
        assert.deepEqual({ value: measure.px, unit: 'px' }, token.$value, `${name}: ${measure.token}`);
        assert.equal(measure.cssVar, `${config.web.cssPrefix}-${measure.token.split('.').slice(1).join('-')}`);
        if (measure.part) assert.ok(specs[name].anatomy.some((part) => part.id === measure.part), `${name}: ${measure.token} names the part ${measure.part}`);
      }
    }
  });
  test('the button at the medium size: its container’s height, and no length of another size', () => {
    const medium = measuresOf('button', { size: 'medium' });
    const height = medium.find((measure) => measure.part === 'container' && measure.kind === 'height');
    assert.deepEqual(height, { token: `${NS}.comp.button.container.height.medium`, cssVar: `${config.web.cssPrefix}-comp-button-container-height-medium`, part: 'container', kind: 'height', size: 'medium', variant: null, qualifiers: [], px: resolved(`${NS}.comp.button.container.height.medium`).$value.value });
    assert.ok(medium.every((measure) => measure.size === null || measure.size === 'medium'));
    assert.ok(medium.some((measure) => measure.size === null), 'a length the same at every size is kept');
    assert.ok(medium.some((measure) => measure.kind === 'padding-inline-start' && measure.part === 'container'));
  });
  test('a component that reads a shared set measures it too', () => {
    assert.ok(measuresOf('text-input').some((measure) => measure.token.startsWith(`${NS}.comp.input-box.`)), 'the text input reads the input box’s lengths');
  });
  test('a key of a token’s path that is no part, kind, size or variant is a qualifier: a state’s length is told apart', () => {
    for (const name of names.filter(inDefault)) {
      for (const measure of measuresOf(name)) {
        const path = measure.token.split('.');
        for (const key of measure.qualifiers) assert.ok(path.includes(key), `${name}: ${measure.token} has the key ${key}`);
        assert.ok(!measure.qualifiers.includes(measure.kind) && !measure.qualifiers.includes(measure.part), `${name}: ${measure.token}`);
      }
    }
  });
});

describe('the parts of the anatomy and measure figures', () => {
  const withParts = names.filter((name) => specs[name].platforms.web?.parts);
  test('where a spec says where the web draws its parts, each part has its target or says why it has none', () => {
    assert.ok(withParts.length > 0);
    for (const name of withParts) {
      const parts = webPartsOf(name);
      assert.deepEqual(parts.map(({ n, id }) => [n, id]), anatomyOf(name).map(({ n, id }) => [n, id]), name);
      for (const part of parts) {
        const value = specs[name].platforms.web.parts[part.id];
        if (typeof value === 'object') assert.deepEqual([part.target, part.noBox], [null, value.noBox], `${name}: ${part.id}`);
        else {
          assert.ok(part.target, `${name}: ${part.id}`);
          assert.equal(part.target.aspect ?? '', value.split('@')[1] ?? '', `${name}: ${part.id}'s aspect`);
        }
      }
    }
    assert.deepEqual(webPartsOf('button').find((part) => part.id === 'focus-ring').target, { part: 'container', aspect: 'focus-ring' });
    assert.deepEqual(webPartsOf('tabs').find((part) => part.id === 'label').target, { child: ['tanrei-tab'], part: 'label' });
    const silent = names.find((name) => !specs[name].platforms.web?.parts);
    if (silent) assert.equal(webPartsOf(silent), null, `${silent}: a spec that does not say where its parts are has no figure`);
  });
  test('a figure stands on the web package’s own stage of the anatomy fixture, in the room of its baseline', () => {
    for (const name of withParts) {
      const stage = blueprintStageOf(name);
      if (!stage) continue;
      const document = fixtureDocument(name);
      assert.equal(stage.fixture, specs[name].anatomyFixture ?? specs[name].fixtures[0].id, name);
      const own = document.stages.find((candidate) => candidate.id === stage.fixture).html;
      // A surface the page's top layer would draw beside its anchor is drawn in place: the same stage, its element `inline`.
      if (stage.html !== own) assert.equal(stage.html, own.replace(`<${stage.tag}`, `<${stage.tag} inline`), name);
      assert.deepEqual(stage.room, document.sizes[stage.fixture], name);
      assert.equal(stage.tag, specs[name].platforms.web.name);
      assert.ok(!document.windowed.includes(stage.fixture), `${name}: a fixture drawn in a window has no figure in the page`);
    }
    assert.equal(blueprintStageOf('button').fixture, 'filled-leading-icon', 'the button’s figure shows its icon');
    assert.match(blueprintStageOf('button').html, /^<div class="stage" data-fixture="filled-leading-icon"><tanrei-button\b/);
    assert.equal(blueprintStageOf('button').staging, fixtureDocument('button').staging, 'a figure drawn in the page takes the staging as it is');
  });
  test('an open tooltip is drawn in place in a figure, in a stage that stands for its window', () => {
    // In the page's window it would close: another figure's opening closes it (TIP-8), and so does its anchor being out
    // of the window's view as the page loads (TIP-9). In place, each figure's is open in a window of its own.
    const stage = blueprintStageOf('tooltip');
    assert.match(stage.html, /<tanrei-tooltip inline\b[^>]*\sopen[\s>]/, stage.html);
    assert.match(stage.staging, /\.stage:has\(> tanrei-tooltip\[inline\]\) \{ position: relative; \}/);
  });
  test('the button’s lines, with its icon: the padding on the icon’s side, the gap, the other padding, the heights', () => {
    const { fixture, html } = blueprintStageOf('button');
    const lines = measureLinesOf('button', fixture, html);
    const comp = `${NS}.comp.button`;
    assert.deepEqual(
      lines.map(({ token, part, axis, px }) => [token, part, axis, px]),
      [
        [`${comp}.container.padding-inline-start-with-icon.medium`, 'container', 'padding-start', resolved(`${comp}.container.padding-inline-start-with-icon.medium`).$value.value],
        [`${comp}.container.gap.medium`, 'container', 'gap', resolved(`${comp}.container.gap.medium`).$value.value],
        [`${comp}.container.padding-inline-end.medium`, 'container', 'padding-end', resolved(`${comp}.container.padding-inline-end.medium`).$value.value],
        [`${comp}.container.height.medium`, 'container', 'block', resolved(`${comp}.container.height.medium`).$value.value],
        [`${comp}.icon.size.medium`, 'icon', 'block', resolved(`${comp}.icon.size.medium`).$value.value],
      ],
    );
    // Without its icon: no icon, no gap, and the plain paddings.
    const plain = fixtureDocument('button').stages.find((stage) => stage.id === 'filled-medium').html;
    assert.deepEqual(
      measureLinesOf('button', 'filled-medium', plain).map(({ token }) => token),
      [`${comp}.container.padding-inline-start.medium`, `${comp}.container.padding-inline-end.medium`, `${comp}.container.height.medium`],
    );
    // An icon after the label: its padding is at the end.
    const trailing = fixtureDocument('button').stages.find((stage) => stage.id === 'filled-trailing-icon').html;
    assert.ok(measureLinesOf('button', 'filled-trailing-icon', trailing).some(({ token }) => token === `${comp}.container.padding-inline-end-with-icon.medium`));
  });
  test('a part drawn in the place of another holds that part’s padding, and the padding of both ends is measured at the other', () => {
    // A color input's swatch stands where a text input's leading icon stands: the box's padding with an icon at the
    // start, and its plain padding at the end, where the input ends without a picker button.
    const { fixture, html } = blueprintStageOf('color-input');
    const box = `${NS}.comp.input-box.container`;
    const paddings = measureLinesOf('color-input', fixture, html).filter(({ kind }) => kind.startsWith('padding-inline'));
    assert.deepEqual(
      paddings.map(({ token, axis }) => [token, axis]),
      [
        [`${box}.padding-inline-with-icon.medium`, 'padding-start'],
        [`${box}.padding-inline.medium`, 'padding-end'],
      ],
    );
    // A text input with no icon: the plain padding, at the start.
    const plain = blueprintStageOf('text-input');
    const textPaddings = measureLinesOf('text-input', plain.fixture, plain.html).filter(({ kind }) => kind.startsWith('padding-inline'));
    assert.deepEqual(textPaddings.map(({ token, axis }) => [token, axis]), [[`${box}.padding-inline.medium`, 'padding-start']]);
  });
  test('every line is a length of a part the web draws as a box, the same in every state, for the fixture’s size and variant', () => {
    for (const name of withParts.filter(inDefault)) {
      const stage = blueprintStageOf(name);
      if (!stage) continue;
      const fixture = specs[name].fixtures.find((candidate) => candidate.id === stage.fixture);
      for (const line of measureLinesOf(name, stage.fixture, stage.html)) {
        assert.equal(resolved(line.token)?.$type, 'dimension', `${name}: ${line.token}`);
        assert.ok(line.px > 0 && line.qualifiers.length === 0, `${name}: ${line.token}`);
        const target = webPartsOf(name).find((part) => part.id === line.part).target;
        assert.ok(target && target.aspect !== 'focus-ring' && target.aspect !== 'backdrop' && target.aspect !== 'outline', `${name}: ${line.token} is of a box`);
        for (const [prop, value] of [['size', line.size], ['variant', line.variant]]) {
          const given = fixture.props[prop] ?? specs[name].props.find((p) => p.name === prop)?.default;
          if (value !== null) assert.equal(value, given, `${name}: ${line.token} is for the fixture’s ${prop}`);
        }
      }
    }
  });
  test('each length recorded as not drawn is a length of its component’s figure, over the fixture the figure is drawn over', () => {
    const record = JSON.parse(fs.readFileSync(new URL('../src/lib/visuals/lengths-not-drawn.json', import.meta.url), 'utf8'));
    assert.ok(Object.keys(record).length > 0);
    for (const [name, { lengths = {}, parts = [], systems = {} }] of Object.entries(record)) {
      const stage = blueprintStageOf(name);
      assert.ok(stage, `${name}: a figure`);
      // Throws where the record names another fixture, a part the component has not, a length the figure has not, or a
      // look no reader may choose.
      const lines = measureLinesOf(name, stage.fixture, stage.html);
      const notDrawn = lengthsNotDrawnOf(name, stage.fixture, lines);
      assert.deepEqual([...notDrawn.keys()], Object.keys(lengths), name);
      for (const value of notDrawn.values()) assert.ok(value === null || (typeof value === 'number' && value >= 0), `${name}: ${value}`);
      // A figure pinned to a system is drawn under it in every look: what it draws is the record's own lengths.
      if (Object.keys(systems).length) assert.equal(stage.system, undefined, `${name}: its figure is pinned to ${stage.system}, and follows no look`);
      for (const [look, { lengths: there = {} }] of Object.entries(systems)) {
        const inLook = lengthsNotDrawnOf(name, stage.fixture, lines, look);
        assert.deepEqual([...inLook.keys()], Object.keys(there), `${name} in ${look}`);
        assert.ok(inLook.size > 0, `${name} in ${look}: a look recorded draws some length otherwise`);
        for (const value of inLook.values()) assert.ok(value === null || (typeof value === 'number' && value >= 0), `${name} in ${look}: ${value}`);
      }
      // A part recorded as not drawn has no line, and the figure still has lines to draw (its browser test reads the record there).
      assert.ok(lines.length > 0, `${name}: the figure has a length besides the parts the fixture does not draw`);
      for (const part of parts) {
        assert.ok(!lines.some((line) => line.part === part), `${name}: no length of ${part}, which the fixture does not draw`);
        assert.ok(measuresOf(name).some((measure) => measure.part === part), `${name}: ${part} has a length to leave out`);
      }
      assert.deepEqual([...partsNotDrawnOf(name, stage.fixture)], parts, name);
    }
    assert.deepEqual([...lengthsNotDrawnOf('button', blueprintStageOf('button').fixture, []).keys()], [], 'a component the record does not name draws every length');
  });
  // A component page whose spec has lengths and draws no measure figure, and why. A page that loses its figure (its
  // lengths come to name no part of its anatomy, as the Tabs' did when the part named container was renamed and no part
  // was the tab's own box) fails until it draws one again or is listed here; one that comes to draw one leaves the list.
  const NO_WEB_PARTS = 'its spec does not say where the web draws its parts (platforms.web.parts), so the figure has no part to measure';
  const NO_STAGE = 'no fixture a figure can stand on in the page (blueprintStageOf: a page, a window, a modal one, a step in script, or no baseline)';
  const WHOLE = 'its lengths name no part of its anatomy: they are the whole component’s (the gaps between its members, a size of its own)';
  const WITHOUT_MEASURE_FIGURE = {
    ...Object.fromEntries(
      ['accordion', 'app-shell', 'avatar', 'breadcrumbs', 'calendar', 'carousel', 'code-block', 'date-time-picker', 'description-list', 'dialog', 'figure', 'image-preview', 'inline-code', 'link', 'link-card', 'marquee-text', 'modal-layer', 'number-ticker', 'page-header', 'popover', 'scroll-area', 'search', 'steps', 'table', 'table-of-contents', 'timeline', 'tree-view'].map((name) => [name, NO_WEB_PARTS]),
    ),
    ...Object.fromEntries(['chat-composer', 'drop-zone', 'file-upload', 'previous-next-links'].map((name) => [name, NO_STAGE])),
    ...Object.fromEntries(
      ['chip-field', 'color-field', 'combobox-field', 'number-field', 'one-time-code-field', 'radio-group', 'select-field', 'size-transition', 'slider-field', 'tag-group', 'text-field'].map((name) => [name, WHOLE]),
    ),
    'button-group': 'its lengths are the whole group’s (its gaps, insets and corners) and its divider’s inset and stroke, which the figure does not draw',
    'bottom-sheet': 'its fixture draws no header, whose lengths the figure would draw; the rest are margins, an all-round padding, a maximum width and corners, which it does not',
    card: 'its lengths are an all-round padding, corners and an outline’s stroke, which the figure does not draw',
    'checkbox-group': 'its lengths are the gaps between its parts and of parts its fixture leaves out; the figure measures a gap only inside a container',
    field: 'its lengths are the gaps between its parts and of parts its fixture leaves out; the figure measures a gap only inside a container',
    'field-group': 'its lengths are the gaps between its parts and of parts its fixture leaves out; the figure measures a gap only inside a container',
    divider: 'its lengths are a stroke, an inset and the pattern of a dashed, dotted or wavy line, which the figure does not draw',
    'file-item': 'its lengths are each of one layout (row, tile) or one status, which the figure does not tell apart, or of parts its fixture leaves out',
    'file-picker': 'its fixture is the button, without the drop area whose box most of its lengths are; the rest are an outline’s stroke and corners',
    handle: 'its lengths are a breadth and a length along its axis, strokes and corners, which the figure does not draw',
    list: 'its lengths are a layout’s (a column’s gap), the gaps between items, strokes, corners and a mark its fixture leaves out',
    meter: 'its lengths are the track’s gap to its indicator, corners, strokes and a stop indicator of 0, which the figure does not draw',
    'progress-indicator': 'its lengths are the track’s gap to its indicator, corners, strokes and a stop indicator of 0, which the figure does not draw',
    'one-time-code-input': 'its slots’ lengths name no part; the caret and the separator are strokes or parts its fixture leaves out',
    'resizable-frame': 'its lengths are minimum sizes, corners and its size indicator’s, which the figure does not draw',
    skeleton: 'its lengths are its placeholders’ corners and a gap of its host, which holds no content to measure it to',
    'split-view': 'its one length is its divider’s width, a stroke the figure does not draw',
    'tab-view': 'its lengths are a corner of 0 and a swipe’s distance and blur, which the figure does not draw',
  };
  test('every component page whose spec has lengths draws a measure figure, but for the pages listed with why', () => {
    const dir = here('../src/content/docs/components');
    const pages = fs
      .readdirSync(dir)
      .map((file) => /<ComponentSpecs name="([a-z0-9-]+)"/.exec(fs.readFileSync(`${dir}/${file}`, 'utf8'))?.[1])
      .filter(Boolean)
      .sort();
    assert.ok(pages.includes('tabs') && pages.includes('button'), 'the component pages are read');
    const without = pages.filter((name) => measuresOf(name).length > 0 && measureFigureOf(name).lines.length === 0);
    assert.deepEqual(without, Object.keys(WITHOUT_MEASURE_FIGURE).sort(), 'a page whose lengths draw no figure is listed with why (one that comes to draw one leaves the list)');
    for (const [name, why] of Object.entries(WITHOUT_MEASURE_FIGURE)) {
      const { parts, stage } = measureFigureOf(name);
      if (why === NO_WEB_PARTS) assert.equal(parts, null, `${name}: ${why}`);
      else assert.ok(parts, `${name} has its web parts; its reason is not ${NO_WEB_PARTS}`);
      if (why === NO_STAGE) assert.equal(stage, null, `${name}: ${why}`);
      else if (parts) assert.ok(stage, `${name} has a stage; its reason is not ${NO_STAGE}`);
      if (why === WHOLE) assert.ok(measuresOf(name).every((measure) => measure.part === null), `${name}: ${why}`);
    }
    // The Tabs' figure draws a tab's own box, the part named container: its height and its inline padding.
    const tabs = measureFigureOf('tabs').lines.map(({ token, part, axis }) => [token, part, axis]);
    assert.deepEqual(tabs, [
      [`${NS}.comp.tabs.container.padding-inline.medium`, 'container', 'padding-start'],
      [`${NS}.comp.tabs.container.height.medium`, 'container', 'block'],
    ]);
  });
  test('the measure figure’s text alternative has a sentence for every plural form, with the component and its lengths', () => {
    for (const lang of languages) {
      const forms = strings(lang).visuals.measureAlt;
      const rules = new Intl.PluralRules(lang);
      for (let count = 1; count <= 40; count++) assert.ok(rules.select(count) in forms || 'other' in forms, `${lang}: ${count}`);
      for (const [form, text] of Object.entries(forms)) {
        assert.match(text, /\{component\}/, `${lang}: measureAlt.${form}`);
        assert.match(text, /\{list\}/, `${lang}: measureAlt.${form}`);
      }
      assert.match(strings(lang).visuals.drawnFrom, /\{fixture\}/, `${lang}: drawnFrom names the fixture`);
      assert.match(strings(lang).visuals.measureDiffers, /\{measured\}/, `${lang}: measureDiffers says what was found`);
    }
  });
  test('the Specs section draws both figures over the anatomy table, which is the anatomy figure’s legend', () => {
    const specsSection = read('src/components/ComponentSpecs.astro');
    assert.match(specsSection, /<AnatomyDiagram name=\{spec\.name\} describedBy=\{`docs-anatomy-\$\{spec\.name\}`\} \/>\s*<div id=\{`docs-anatomy-\$\{spec\.name\}`\}><Table label=\{t\.anatomy\}>/);
    assert.match(specsSection, /<MeasureDiagram name=\{spec\.name\} headingLevel=\{3\} \/>/);
    for (const file of ['src/components/visuals/AnatomyDiagram.astro', 'src/components/visuals/MeasureDiagram.astro']) {
      const text = read(file);
      assert.match(text, /<Example\b[^>]*\breserve=\{\{ block: \[/, `${file}: holds its room in tokens`);
      assert.match(text, /data-fixture-scope\s+role="img"\s+aria-label=\{/, `${file}: an image with a text alternative`);
      assert.match(text, /<div class="docs-blueprint-stage" inert aria-hidden="true" set:html=\{stage\.html\} \/>/, `${file}: the component is a picture`);
    }
    // Every length and color of what is laid over the stage is a token, and forced colors draw it in the system's.
    const css = read('src/components/visuals/blueprint.css');
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|\b\d+(\.\d+)?px\b/i);
    assert.match(css, /@media \(forced-colors: active\) \{[\s\S]*stroke: CanvasText;/);
  });
});

describe('motion', () => {
  test('every duration of a component’s motion is one motion, at its resolved milliseconds, with the easing of its name', () => {
    for (const name of names.filter(inDefault)) {
      const group = resolved(`${NS}.${specs[name].tokens}.motion`) ?? {};
      const durations = Object.keys(group).filter((key) => group[key].$type === 'duration' && /-(duration|delay)$/.test(key));
      const motions = motionsOf(name).filter((motion) => motion.duration.startsWith(`${NS}.${specs[name].tokens}.motion.`));
      assert.deepEqual(motions.map((motion) => motion.duration.split('.').at(-1)).sort(), durations.sort(), name);
      for (const motion of motions) {
        const key = motion.duration.split('.').at(-1);
        assert.deepEqual({ value: motion.ms, unit: 'ms' }, group[key].$value, `${name}: ${key}`);
        const easing = group[`${motion.id}-easing`];
        assert.deepEqual(motion.bezier, easing ? easing.$value : null, `${name}: ${motion.id}`);
      }
    }
  });
  test('the menu opens and closes on curves of its own, and waits before a submenu', () => {
    const motions = Object.fromEntries(motionsOf('menu').map((motion) => [motion.id, motion]));
    assert.equal(motions.open.easing, `${NS}.comp.menu.motion.open-easing`);
    assert.equal(motions.close.easing, `${NS}.comp.menu.motion.close-easing`);
    assert.equal(motions.submenu.delay, true);
    assert.equal(motions.submenu.easing, null);
    assert.equal(motions.state.ms, resolved(`${NS}.comp.menu.motion.state-duration`).$value.value);
  });
  test('a motion’s role is the sys.motion.role token its chain of aliases reaches, through another component’s', () => {
    assert.equal(motionRoleOf(`${NS}.comp.switch.motion.selection-duration`), `${NS}.sys.motion.role.selection.travel`);
    // The dialog's entrance is the modal layer's, which is a role's.
    assert.match(motionRoleOf(`${NS}.comp.dialog.motion.enter-duration`) ?? '', new RegExp(`^${NS}\\.sys\\.motion\\.role\\.`));
  });

  /** Every `<MotionDemo …/>` a language's component pages place, by file. */
  const demosIn = (base) => {
    const dir = here(`../src/content/docs/${base}components`);
    return Object.fromEntries(
      fs
        .readdirSync(dir)
        .filter((file) => file.endsWith('.mdx'))
        .map((file) => [file, [...fs.readFileSync(`${dir}/${file}`, 'utf8').matchAll(/<MotionDemo name="([\w-]+)" motion="([\w-]+)" from="([\w-]+)" to="([\w-]+)" \/>/g)].map((match) => match.slice(1))]),
    );
  };
  test('every motion demo plays a motion of its component between two fixtures of the same elements, and names the role it stands for', () => {
    const placed = Object.values(demosIn('')).flat();
    assert.ok(placed.length >= 3, 'the demos are placed');
    for (const [name, motion, from, to] of placed) {
      const demo = motionDemoOf(name, motion, from, to);
      assert.equal(demo.motion.ms, resolved(demo.motion.duration).$value.value, `${name}: ${motion}`);
      assert.ok(demo.role, `${name}: ${motion} stands for a motion role`);
      assert.ok(demo.durationVars.includes(demo.durationVar), `${name}: slow motion stretches the motion it names`);
      // The play is a change of attributes: the two fixtures differ.
      assert.notEqual(numbered(demo.from.html).replace(/data-fixture="[^"]*"/, ''), numbered(demo.to.html).replace(/data-fixture="[^"]*"/, ''), `${name}: ${from} and ${to} differ`);
    }
    assert.throws(() => motionDemoOf('switch', 'nothing', 'unselected', 'selected'), /has no motion "nothing"/);
    assert.throws(() => motionDemoOf('accordion', 'disclosure', 'single', 'all-open'), /not the same elements/);
  });
  test('every language’s page of a component places the same motion demos', () => {
    const english = demosIn('');
    for (const { lang, dir } of translations) {
      const translated = demosIn(`${dir}/`);
      for (const [file, demos] of Object.entries(english)) if (demos.length && file in translated) assert.deepEqual(translated[file], demos, `${lang}: ${file}`);
    }
  });
  test('the demo’s sentences hold the places it fills, in every language', () => {
    for (const lang of languages) {
      const words = strings(lang).visuals;
      for (const place of ['{component}', '{motion}', '{from}', '{to}']) assert.ok(words.motionAlt.includes(place), `${lang}: motionAlt ${place}`);
      for (const place of ['{from}', '{to}']) assert.ok(words.motionCaption.includes(place), `${lang}: motionCaption ${place}`);
      for (const place of ['{motion}', '{ms}', '{role}']) assert.ok(words.motionTiming.includes(place), `${lang}: motionTiming ${place}`);
      for (const place of ['{factor}', '{ms}']) assert.ok(words.motionSlowed.includes(place), `${lang}: motionSlowed ${place}`);
    }
  });
});

describe('color roles', () => {
  test('the filled button’s container is the system’s primary role, resolved by every shipped system', () => {
    const role = rolesOf('button', ['filled']).find((entry) => entry.token === `${NS}.comp.button.filled.container.color`);
    assert.equal(role.part, 'container');
    assert.deepEqual(role.chain, [`${NS}.sys.color.primary`]);
    assert.equal(role.role, `${NS}.sys.color.primary`);
    assert.deepEqual(Object.keys(role.values), shippedSystems.map((system) => system.id));
    assert.equal(role.values[NS], resolved(`${NS}.comp.button.filled.container.color`).$value.hex);
  });
  test('an alias of another component token is followed to the role', () => {
    const icon = rolesOf('button', ['filled']).find((entry) => entry.token === `${NS}.comp.button.filled.icon.color`);
    assert.deepEqual(icon.chain, [`${NS}.comp.button.filled.label.color`, `${NS}.sys.color.on-primary`]);
    assert.equal(icon.role, `${NS}.sys.color.on-primary`);
  });
  test('a role map: the filled button’s parts, each with the token of its variant and its role in every shipped system', () => {
    const map = roleMapOf('button', { variant: 'filled' });
    assert.deepEqual(
      map.rows.map((row) => [row.part, row.token, row.paint]),
      [
        ['container', `${NS}.comp.button.filled.container.color`, 'fill'],
        ['label', `${NS}.comp.button.filled.label.color`, 'text'],
        ['icon', `${NS}.comp.button.filled.icon.color`, 'text'],
        ['outline', `${NS}.comp.button.filled.outline.color`, 'edge'],
      ],
    );
    const [container, label] = map.rows;
    assert.deepEqual(Object.keys(container.roles), shippedSystems.map((system) => system.id));
    assert.deepEqual(container.roles[NS], { role: `${NS}.sys.color.primary`, chain: [`${NS}.sys.color.primary`], derived: null });
    assert.equal(label.roles[NS].role, `${NS}.sys.color.on-primary`);
    assert.equal(container.hex, resolved(`${NS}.comp.button.filled.container.color`).$value.hex);
    assert.match(map.html, /<tanrei-button[^>]* variant="filled"/);
  });
  test('a role map draws the props it is given: destructive, a state held, a selected item, a member’s parts', () => {
    const destructive = roleMapOf('button', { variant: 'filled', destructive: true });
    assert.equal(destructive.rows[0].token, `${NS}.comp.button.filled.destructive.container.color`);
    assert.equal(destructive.rows[0].roles[NS].role, `${NS}.sys.color.error`);
    assert.match(destructive.html, /<tanrei-button[^>]* destructive[\s>]/);
    const hovered = roleMapOf('button', { variant: 'filled', state: 'hovered' });
    assert.equal(hovered.held, 'hovered');
    assert.equal(hovered.rows[0].token, `${NS}.comp.button.filled.hovered.container.color`);
    assert.deepEqual([hovered.rows[0].roles[NS].role, hovered.rows[0].roles[NS].derived], [`${NS}.sys.color.primary`, 'mix']);
    const menu = roleMapOf('menu', { fixture: 'checkbox-checked', selected: true });
    assert.equal(menu.rows.find((row) => row.part === 'label').token, `${NS}.comp.menu.selected.label.color`);
    assert.equal(roleMapOf('menu').rows.find((row) => row.part === 'label').token, `${NS}.comp.menu.unselected.label.color`, 'a menu writes no plain label: its unselected one');
    const field = roleMapOf('text-field', { variant: 'outlined', fixture: 'outlined-filled' });
    assert.equal(field.rows.find((row) => row.part === 'text-input.outline').token, `${NS}.comp.input-box.outlined.outline.color`);
    assert.equal(field.rows.find((row) => row.part === 'field.label').token, `${NS}.comp.field.standard.label.color`);
    assert.throws(() => roleMapOf('button', { variant: 'plaid' }), /not one of its variants/);
  });
  test('a part the spec says is drawn with another part’s tokens (drawnWith) takes those, and no token takes it by its name', () => {
    // A tab's state layer is drawn at rest with its look's container.color; its state-layer.color is what hover, focus
    // and press mix in, which no part is drawn in at rest.
    const tabs = roleMapOf('tabs', { variant: 'primary', selected: true });
    const layer = tabs.rows.filter((row) => row.part === 'state-layer');
    assert.deepEqual(layer.map((row) => [row.token, row.paint]), [[`${NS}.comp.tabs.primary.selected.container.color`, 'fill']]);
    assert.ok(!tabs.rows.some((row) => row.token.endsWith('.state-layer.color')), 'no row is a state-layer.color');
    assert.ok(tabs.rows.some((row) => row.part === 'label' && row.token === `${NS}.comp.tabs.primary.selected.label.color`), 'the label keeps its own token');
    const roles = rolesOf('tabs', ['primary']);
    assert.equal(roles.find((role) => role.token === `${NS}.comp.tabs.primary.container.color`).part, 'state-layer');
    assert.equal(roles.find((role) => role.token === `${NS}.comp.tabs.primary.state-layer.color`).part, null);
    // Every part that says what it is drawn with is drawn with tokens that exist: each end names a token of its group.
    for (const name of names) {
      for (const part of specs[name].anatomy.filter((each) => each.drawnWith)) {
        for (const end of part.drawnWith) assert.ok(rolesOf(name).some((role) => role.token.endsWith(`.${end}`)), `${name} ${part.id}: ${end}`);
      }
    }
  });
  test('every role map a page places has rows, and every language’s page places the same', () => {
    const placedIn = (base) => {
      const dir = here(`../src/content/docs/${base}components`);
      return Object.fromEntries(fs.readdirSync(dir).filter((file) => file.endsWith('.mdx')).map((file) => [file, [...fs.readFileSync(`${dir}/${file}`, 'utf8').matchAll(/<ColorRoleMap [^>]*\/>/g)].map(([tag]) => tag)]));
    };
    const english = placedIn('');
    const placed = Object.values(english).flat();
    assert.ok(placed.length >= 10, `role maps placed: ${placed.length}`);
    for (const tag of placed) {
      const attribute = (key) => new RegExp(`\\s${key}="([\\w-]+)"`).exec(tag)?.[1];
      const flag = (key) => new RegExp(`\\s${key}(\\s|/)`).test(tag);
      const map = roleMapOf(attribute('name'), { variant: attribute('variant'), state: attribute('state'), fixture: attribute('fixture'), selected: flag('selected'), destructive: flag('destructive') });
      assert.ok(map && map.rows.length > 0, `${tag}: a part drawn with a color token`);
    }
    for (const { lang, dir } of translations) {
      const translated = placedIn(`${dir}/`);
      for (const [file, tags] of Object.entries(english)) if (tags.length && file in translated) assert.deepEqual(translated[file], tags, `${lang}: ${file}`);
    }
  });
  test('the role map’s words are in every language, one alternative for each plural form', () => {
    for (const lang of languages) {
      const words = strings(lang).visuals;
      for (const key of ['colorRolePair', 'colorRolesPart', 'colorRolesRole', 'colorRolesContrast', 'colorRolesDerived', 'colorRolesFixed', 'colorRolesTransparent', 'colorRolesNotDrawn', 'colorRolesDiffers', 'colorRolesCaption']) assert.ok(words[key], `${lang}: visuals.${key}`);
      assert.match(words.colorRolePair, /\{part\}.*\{role\}|\{role\}.*\{part\}/, `${lang}: the pair names both`);
      assert.match(words.colorRolesDiffers, /\{drawn\}/, lang);
      assert.deepEqual(Object.keys(words.colorRolesPaint).sort(), ['edge', 'fill', 'text'], lang);
      for (const form of new Intl.PluralRules(lang).resolvedOptions().pluralCategories) assert.ok(words.colorRolesAlt[form] ?? words.colorRolesAlt.other, `${lang}: colorRolesAlt.${form}`);
    }
  });
  test('every color token of every component is one entry, and a chain ends where no alias goes on', () => {
    for (const name of names.filter(inDefault)) {
      for (const role of rolesOf(name)) {
        assert.equal(resolved(role.token)?.$type, 'color', `${name}: ${role.token}`);
        assert.equal(new Set(role.chain).size, role.chain.length, `${name}: ${role.token} has no loop`);
      }
    }
  });
});

describe('the state matrix', () => {
  test('the button: a row for each variant, the rest and the browser’s states as columns, disabled by its prop, each row selected and not', () => {
    const matrix = matrixOf('button');
    assert.deepEqual(matrix.rows, { prop: 'variant', values: specs.button.props.find((prop) => prop.name === 'variant').values });
    assert.deepEqual(matrix.columns, [
      { state: 'enabled', by: 'rest' },
      { state: 'disabled', by: 'prop', prop: 'disabled' },
      { state: 'hovered', by: 'pseudo' },
      { state: 'focused', by: 'pseudo' },
      { state: 'pressed', by: 'pseudo' },
    ]);
    assert.equal(matrix.twice, 'selected');
    assert.deepEqual(matrix.notShown, ['loading']);
  });
  test('every state of every spec is a column, the doubled rows or said not to be shown — once', () => {
    for (const name of names) {
      const matrix = matrixOf(name);
      const shown = [...matrix.columns.map((column) => column.state), ...(matrix.twice ? ['selected'] : []), ...matrix.notShown];
      assert.deepEqual(shown.sort(), [...specs[name].states].sort(), name);
      for (const column of matrix.columns) {
        if (column.by === 'pseudo') assert.ok(PSEUDO_STATES.includes(column.state));
        if (column.by === 'prop') assert.ok(specs[name].props.some((prop) => prop.name === column.prop && prop.type === 'boolean'), `${name}: ${column.prop}`);
      }
      if (matrix.rows) assert.ok(specs[name].props.some((prop) => prop.name === matrix.rows.prop && prop.type === 'enum'), name);
    }
  });
  test('rows by another choice, and a choice the spec does not have is refused', () => {
    assert.equal(matrixOf('button', 'size').rows.prop, 'size');
    assert.throws(() => matrixOf('button', 'no-such-choice'), /no choice named "no-such-choice"/);
  });
  test('the button drawn: each variant at rest and selected, every cell the first fixture’s element with the row’s and the column’s props, in the room of its baseline', () => {
    const matrix = drawnMatrixOf('button');
    const variants = specs.button.props.find((prop) => prop.name === 'variant').values;
    assert.deepEqual(
      matrix.drawn.map((row) => [row.value, row.also]),
      variants.flatMap((variant) => [
        [variant, []],
        [variant, ['toggle', 'selected']],
      ]),
    );
    const content = specs.button.fixtures[0].content;
    for (const row of matrix.drawn) {
      assert.deepEqual(
        row.cells.map((cell) => [cell.state, cell.held]),
        matrix.columns.map((column) => [column.state, column.by === 'pseudo' ? column.state : null]),
      );
      for (const cell of row.cells) {
        const open = /^<tanrei-button([^>]*)>(.*)<\/tanrei-button>$/.exec(cell.html);
        assert.ok(open, cell.html);
        assert.equal(open[2], content);
        const attributes = open[1].trim().split(/\s+/).sort();
        const wanted = [`variant="${row.value}"`, ...row.also, ...(cell.state === 'disabled' ? ['disabled'] : [])].sort();
        assert.deepEqual(attributes, wanted, cell.html);
        assert.ok(cell.room && cell.room.width > 0 && cell.room.height > 0, `${row.value}: the room of its baseline`);
      }
    }
  });
  test('every component whose first fixture’s document holds its web element draws its matrix, each cell holding that element; the others are refused', () => {
    const drawable = names.filter((name) => drawsStateMatrix(name));
    assert.ok(drawable.includes('button'));
    for (const name of drawable) {
      const matrix = drawnMatrixOf(name);
      assert.equal(matrix.tag, specs[name].platforms.web.name, name);
      assert.ok(matrix.drawn.length > 0, name);
      for (const row of matrix.drawn) {
        assert.equal(row.cells.length, matrix.columns.length, name);
        for (const cell of row.cells) assert.ok(cell.html.includes(`<${matrix.tag}`), `${name}: ${cell.html.slice(0, 60)}`);
      }
    }
    for (const name of names.filter((each) => fixtureDocument(each) && !drawsStateMatrix(each))) assert.throws(() => drawnMatrixOf(name), /holds no .* element/, name);
  });
  test('every state a column of any spec shows has a name in every language', () => {
    const shown = new Set(names.flatMap((name) => matrixOf(name).columns.map((column) => column.state)));
    for (const lang of languages) for (const state of shown) assert.ok(strings(lang).visuals.stateNames[state]?.trim(), `${lang}: visuals.stateNames.${state}`);
    for (const lang of languages) assert.match(strings(lang).visuals.statesNotShown, /\{states\}/, `${lang}: statesNotShown names the states`);
  });
});

describe('holding a state', () => {
  test('a condition is written as itself or the mark of an element that is in it, wherever it stands', () => {
    const cases = [
      // At the top level, and in the host's own argument.
      ['button:hover:where(:not(.busy))', 'button:is(:hover, [data-docs-held~="hover"]):where(:not(.busy))'],
      ['button:focus-visible::after', 'button:is(:focus-visible, [data-docs-held~="focus-visible"])::after'],
      [':host([variant="filled"]) button:hover', ':host([variant="filled"]) button:is(:hover, [data-docs-held~="hover"])'],
      [':host(:hover)', ':host(:is(:hover, [data-docs-held~="hover"]))'],
      [':host(:focus-within) .ring', ':host(:is(:focus-within, [data-docs-held~="focus-within"])) .ring'],
      // A press: each feedback, "any feedback but none" (the two attributes it is written with, one condition), and any press at all.
      ['button[data-pressed="overlay"]', 'button:is([data-pressed="overlay"], [data-docs-held~="pressed-overlay"])'],
      [":host(:not([variant])) button[data-pressed]:not([data-pressed='none'])", `:host(:not([variant])) button:is([data-pressed]:not([data-pressed='none']), [data-docs-held~="pressed"])`],
      ['.title.p > .container[data-pressed]', '.title.p > .container:is([data-pressed], [data-docs-held~="pressed-any"])'],
      // A condition that is a compound of its own.
      ['.list :hover', '.list :is(:hover, [data-docs-held~="hover"])'],
      // In `:where()`, `:is()` and `:has()` (the slider's handle, the drawer's item)…
      ['.knob:where(:has(> .handle:focus-visible:not([data-pointer-focus])))', '.knob:where(:has(> .handle:is(:focus-visible, [data-docs-held~="focus-visible"]):not([data-pointer-focus])))'],
      [':where(.thumb[data-hovered]) .knob', ':where(.thumb:is([data-hovered], [data-docs-held~="data-hovered"])) .knob'],
      ['.cell:where(:hover, .split:hover > *):where(:not(.static))', '.cell:where(:is(:hover, [data-docs-held~="hover"]), .split:is(:hover, [data-docs-held~="hover"]) > *):where(:not(.static))'],
      // …a state in each alternative of one (the handle revealed while hovered, focused or pressed)…
      [
        '.container:not(.revealed):is(:not(.disabled):hover, :focus-visible, [data-pressed], .dragging)',
        '.container:not(.revealed):is(:not(.disabled):is(:hover, [data-docs-held~="hover"]), :is(:focus-visible, [data-docs-held~="focus-visible"]), :is([data-pressed], [data-docs-held~="pressed-any"]), .dragging)',
      ],
      // …and in `:not()`, where the state takes away what it matches (a connected button's divider).
      ['button.connected:not(:focus-visible)::after', 'button.connected:not(:is(:focus-visible, [data-docs-held~="focus-visible"]))::after'],
      ['.cell:has(> .a:not(:hover)) .label', '.cell:has(> .a:not(:is(:hover, [data-docs-held~="hover"]))) .label'],
      // A list: every selector of it, its comments and white space as written.
      ['/* :hover, */ .a:hover ,\n  .b', '/* :hover, */ .a:is(:hover, [data-docs-held~="hover"]) ,\n  .b'],
    ];
    for (const [selector, held] of cases) assert.equal(holdSelector(selector), held, selector);
    assert.equal(holdSelector(':host([disabled]) button'), null, 'a selector that names no condition is not held');
  });
  test('for a screen that does not hover, a condition is its mark alone, at the weight of the condition', () => {
    // `:is()` weighs its heaviest argument: the condition's, which matches nothing there.
    assert.equal(holdSelector('.c:hover', false), '.c:is([data-docs-held~="hover"], :hover:not(*))');
    assert.equal(holdSelector("button[data-pressed]:not([data-pressed='none'])", false), `button:is([data-docs-held~="pressed"], [data-pressed]:not([data-pressed='none']):not(*))`);
  });
  test('a press is drawn as the system answers one: a ripple as the overlay it ends as, any press alone for none', () => {
    assert.deepEqual(wordsOf('pressed', 'overlay'), ['pressed', 'pressed-overlay']);
    assert.deepEqual(wordsOf('pressed', 'ripple'), ['pressed', 'pressed-overlay']);
    assert.deepEqual(wordsOf('pressed', 'dim'), ['pressed', 'pressed-dim']);
    assert.deepEqual(wordsOf('pressed', 'none'), ['pressed']);
    assert.deepEqual(wordsOf('hovered', 'none'), ['hovered']);
    assert.deepEqual(wordsOf('', 'overlay'), []);
  });

  // A held sheet is written from the text the component's style was written as: every rule of it, character for
  // character, but for the conditions of its selectors, each written as itself or its mark, and after a hover-only
  // group, its rules for a screen that does not hover. The rules are read here by a reader of the test's own (braces,
  // comments and strings minded), so the check does not lean on the one it checks.
  const MARK = /data-docs-(?:held|state)/;
  /** The rules of a list as written: the prelude (white space and comments before it kept) and the block, braces included. */
  const rulesIn = (text) => {
    const rules = [];
    let start = 0;
    let depth = 0;
    let open = -1;
    for (let at = 0; at < text.length; at++) {
      if (text.startsWith('/*', at)) at = text.indexOf('*/', at + 2) + 1;
      else if (text[at] === '"' || text[at] === "'") {
        const quote = text[at];
        for (at++; at < text.length && text[at] !== quote; at++) if (text[at] === '\\') at++;
      } else if (text[at] === '\\') at++;
      else if (text[at] === '{' && depth++ === 0) open = at;
      else if (text[at] === '}' && --depth === 0) {
        rules.push({ prelude: text.slice(start, open), block: text.slice(open, at + 1) });
        start = at + 1;
      } else if (text[at] === ';' && depth === 0) {
        rules.push({ prelude: text.slice(start, at + 1), block: null });
        start = at + 1;
      }
    }
    if (start < text.length) rules.push({ prelude: text.slice(start), block: null });
    return rules;
  };
  const selectorOf = (prelude) => prelude.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
  const GROUPING = /^@(?:media|supports|container|layer|scope|starting-style|document)(?![\w-])/i;
  const HOVER = /^@media\s*\(\s*hover\s*:\s*hover\s*\)$/i;
  const NOT_HOVER = '@media not (hover: hover)';
  /** A condition as the test reads one: "pressed with any feedback but none" is one. */
  const CONDITION = /\[data-pressed\]:not\(\[data-pressed=(['"])none\1\]\)|\[data-pressed(?:=(['"])(?:overlay|ripple|dim)\2)?\]|\[data-hovered\]|:hover(?![\w-])|:focus-visible(?![\w-])|:focus-within(?![\w-])/g;
  const conditionsIn = (selector) => (selectorOf(selector).match(CONDITION) ?? []).length;
  /** A held condition written as itself again: `:is(<condition>, [data-docs-held~="…"])`, the condition's own parentheses minded. */
  const unheld = (prelude) => prelude.replace(/:is\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*?), \[data-docs-held~="[\w-]+"\]\)/g, '$1');
  /**
   * The held text as it was written, after asking that each condition of each selector is written as itself or its
   * mark, and that each hover-only group is followed by its conditioned rules with the marks alone. `where` names the
   * list for a failure.
   */
  const asWritten = (held, where) => {
    let text = '';
    const rules = rulesIn(held);
    for (let at = 0; at < rules.length; at++) {
      const { prelude, block } = rules[at];
      const name = selectorOf(prelude);
      if (block === null) text += prelude;
      else if (!name.startsWith('@')) {
        const original = unheld(prelude);
        assert.ok(!MARK.test(original), `${where}: every condition of ${name.slice(0, 120)} is written as itself or its mark`);
        assert.equal((prelude.match(/\[data-docs-held~="/g) ?? []).length, conditionsIn(original), `${where}: each condition of ${name.slice(0, 120)} has its mark`);
        text += original + block;
      } else if (name === NOT_HOVER) assert.fail(`${where}: rules for a screen that does not hover stand after a hover-only group (${block.slice(0, 120)})`);
      else if (GROUPING.test(name)) {
        const inside = asWritten(block.slice(1, -1), `${where} ${name}`);
        text += `${prelude}{${inside}}`;
        if (!HOVER.test(name)) continue;
        // The hover-only group's rules that name a condition, written again with the marks alone.
        const expected = rulesIn(inside)
          .filter((inner) => inner.block !== null && !selectorOf(inner.prelude).startsWith('@') && conditionsIn(inner.prelude))
          .map((inner) => `${holdSelector(inner.prelude, false)}${inner.block}`)
          .join('');
        if (!expected) continue;
        const next = rules[++at];
        assert.equal(selectorOf(next?.prelude ?? ''), NOT_HOVER, `${where}: ${name} is followed by its rules for a screen that does not hover`);
        assert.equal(next.block.slice(1, -1).trim(), expected.trim(), `${where}: those rules are the group's, each condition its mark alone`);
        // What the held text adds: a line, the group, a line.
        assert.ok(next.prelude.startsWith('\n'), `${where}: the added group starts on a line of its own`);
      } else text += prelude + block;
    }
    return text;
  };
  /** Asks that `text`, held, is `text` with each condition written as itself or its mark, and nothing else. */
  const holdsExactly = (text, where) => {
    assert.ok(!MARK.test(text), `${where}: the sheet names no mark of a figure`);
    assert.equal(asWritten(heldText(text), where), text, `${where}: every rule is kept as written`);
  };
  const marksIn = (held) => (held.match(/\[data-docs-held~=/g) ?? []).length;

  test('a sheet is held from its text: a var() shorthand a later longhand overrides, `all`, groups and comments are kept as written', () => {
    const text = `/* a comment { with a brace */
  .label { font: var(--w) var(--s)/var(--l) var(--f); font-variant-numeric: tabular-nums; }
  .handle:hover { background: var(--_h); background-clip: content-box; --_x: var(--_y, "}"); }
  .reset:focus-visible { --_c: var(--_c-r); all: unset; color: red !important; }
  @layer base { .a:hover { --_h: var(--_h-h); } }
  @supports (color: red) { @container (width > 10px) { :host(:hover) .b { color: blue; } } }
  @media (hover: hover) { .c:hover { color: green; } .d { color: green; } }
  @property --_h { syntax: '*'; inherits: false; }
  @keyframes spin { from { rotate: 0deg; } to { rotate: 1turn; } }
  @layer one, two;
`;
    holdsExactly(text, 'the written case');
    const held = heldText(text);
    // A mark for each condition: two at the top, two in groups, one in the hover-only group and once more after it.
    assert.equal(marksIn(held), 6);
    assert.match(held, /\.handle:is\(:hover, \[data-docs-held~="hover"\]\) \{ background: var\(--_h\); background-clip: content-box; --_x: var\(--_y, "\}"\); \}/);
    assert.match(held, /@media \(hover: hover\) \{ \.c:is\(:hover, \[data-docs-held~="hover"\]\) \{ color: green; \} \.d \{ color: green; \} \}\n@media not \(hover: hover\) \{ \.c:is\(\[data-docs-held~="hover"\], :hover:not\(\*\)\) \{ color: green; \}\n\}/);
  });

  test("the slider's and the navigation drawer item's sheets, and every other component sheet, are held with every declaration", async () => {
    const dist = here('../../../packages/web/dist/components');
    const modules = fs
      .readdirSync(dist, { recursive: true })
      .filter((file) => file.endsWith('.styles.js'))
      .sort();
    assert.ok(modules.length > 50, `the web package's style modules are built (${modules.length})`);
    let sheets = 0;
    let marks = 0;
    const named = new Map();
    for (const file of modules) {
      const module = await import(path.join(dist, file));
      for (const [name, value] of Object.entries(module)) {
        if (!value || typeof value !== 'object' || typeof value.cssText !== 'string' || !value._$cssResult$) continue;
        holdsExactly(value.cssText, `${file} ${name}`);
        sheets++;
        const made = marksIn(heldText(value.cssText));
        marks += made;
        named.set(`${file} ${name}`, { text: value.cssText, made });
      }
    }
    // The two whose copies lost declarations to the browser's serialization: the handle's fill, the trailing text's type.
    const slider = named.get(path.join('slider', 'slider.styles.js') + ' styles');
    const item = named.get(path.join('navigation-drawer', 'navigation-drawer.styles.js') + ' cellStyles');
    assert.ok(slider && item, 'the slider and the navigation drawer item have their sheets');
    assert.ok(slider.made > 0 && item.made > 0, 'both have conditions a figure holds');
    const sliderHeld = heldText(slider.text);
    assert.match(sliderHeld, /\.handle\s*\{[^}]*background:\s*var\(--_h\);\s*background-clip:\s*content-box;/, "the slider's handle keeps its fill");
    const itemHeld = heldText(item.text);
    assert.match(itemHeld, /\.trailing-text\s*\{\s*font:\s*var\([^;]+;[^}]*font-variant-numeric:\s*tabular-nums;/, "the trailing text keeps its type and its figures");
    assert.ok(sheets > 70 && marks > 100, `every sheet read (${sheets}) and its conditions marked (${marks})`);
  });
});

describe('the playground', () => {
  /** The web build's manifest, read from disk: each element's attributes by name. */
  const manifest = json('packages/web/custom-elements.json');
  const declared = new Map(manifest.modules.flatMap((module) => (module.declarations ?? []).filter((each) => each.tagName).map((each) => [each.tagName, new Map((each.attributes ?? []).map((attribute) => [attribute.name, attribute]))])));
  const lacking = json('docs/status/status.json').unavailable?.[NS]?.variants ?? {};
  const SETTABLE = ['enum', 'boolean', 'number', 'string'];

  test('a control for each prop a reader can set on the web element, of the kind its type and its number of values ask for', () => {
    let counted = 0;
    for (const name of names) {
      const { controls, unwritable } = controlsAndGaps(name);
      const settable = specs[name].props.filter((prop) => SETTABLE.includes(prop.type)).map((prop) => prop.name);
      const order = (list) => list.sort((a, b) => settable.indexOf(a) - settable.indexOf(b));
      assert.deepEqual(order([...controls.map((control) => control.prop), ...unwritable.map((gap) => gap.prop)]), settable, `${name}: every settable prop has a control or a reason for none`);
      for (const control of controls) {
        const prop = specs[name].props.find((entry) => entry.name === control.prop);
        const values = prop.type === 'enum' ? prop.values.filter((value) => prop.name !== 'variant' || !(lacking[name] ?? []).includes(value)) : [];
        const expected = { enum: values.length <= SIDE_BY_SIDE ? 'tabs' : 'select', boolean: 'switch', number: 'number', string: 'text' }[prop.type];
        assert.equal(control.kind, expected, `${name}.${control.prop}`);
        assert.deepEqual(control.values, values, `${name}.${control.prop}`);
        assert.equal(control.default, prop.default, `${name}.${control.prop}`);
        counted++;
      }
    }
    assert.ok(counted > 1000, `${counted} controls in all: fewer than the specs' settable props`);
    const button = controlsOf('button');
    assert.equal(button.find((control) => control.prop === 'variant').kind, 'select', 'five variants open as a list');
    assert.equal(button.find((control) => control.prop === 'size').kind, 'tabs', 'three sizes stand side by side');
  });

  test('every control writes only an attribute the web element reads, the attribute of the property it sets', () => {
    for (const name of names) {
      const tag = specs[name].platforms.web?.name;
      const { controls, unwritable } = controlsAndGaps(name);
      for (const control of controls) {
        const attribute = declared.get(tag)?.get(control.attribute);
        assert.ok(attribute, `${name}.${control.prop}: ${tag} reads no attribute "${control.attribute}" (custom-elements.json)`);
        assert.equal(attribute.fieldName, control.property, `${name}.${control.prop}: "${control.attribute}" is the attribute of ${attribute.fieldName}, not of ${control.property}`);
        if (control.kind === 'switch') assert.equal(attribute.type?.text?.replace(/ \| null$/, ''), 'boolean', `${name}.${control.prop}: a switch writes a boolean attribute`);
        // A switch that is on where nothing is written must have an attribute that turns it off.
        if (control.kind === 'switch' && control.default === true) assert.ok(control.negated, `${name}.${control.prop}: on by default, and nothing turns it off`);
      }
      for (const gap of unwritable) {
        const prop = specs[name].props.find((entry) => entry.name === gap.prop);
        if (gap.reason === 'cannot-turn-off') assert.ok(prop.type === 'boolean' && prop.default === true, `${name}.${gap.prop}`);
        else {
          const property = specs[name].platforms.web?.props?.[gap.prop] ?? gap.prop;
          assert.ok(![...(declared.get(tag)?.values() ?? [])].some((attribute) => attribute.fieldName === property), `${name}.${gap.prop}: ${tag} has an attribute for it`);
        }
      }
    }
  });

  test('a value is written as a product writes it, and read back as the same value', () => {
    for (const name of names) {
      for (const control of controlsOf(name)) {
        const label = `${name}.${control.prop}`;
        assert.equal(isDefault(control, control.default), true, label);
        if (control.kind !== 'switch') assert.equal(attributeOf(control, control.default), null, `${label}: the default is not written`);
        const other =
          control.kind === 'switch' ? !control.default : control.kind === 'number' ? (Number(control.default) || 0) + 3 : control.kind === 'text' ? 'Any words & "quotes"' : control.values.find((value) => value !== control.default);
        if (other === undefined) continue;
        const written = attributeOf(control, other);
        assert.notEqual(written === null, attributeOf(control, control.default) === null, `${label}: a value other than the default is written differently`);
        assert.deepEqual(fromAttribute(control, written), other, `${label}: read back`);
        assert.deepEqual(fromAttribute(control, attributeOf(control, control.default)), control.kind === 'switch' ? Boolean(control.default) : control.default, `${label}: the default read back`);
      }
    }
    const field = controlsOf('text-field').find((control) => control.prop === 'wrap');
    assert.deepEqual([field.attribute, field.property, field.negated, attributeOf(field, false), attributeOf(field, true), propertyOf(field, false)], ['no-wrap', 'noWrap', true, '', null, true], 'the spec’s wrap is the element’s no-wrap');
    const inset = controlsOf('card').find((control) => control.prop === 'inset');
    assert.deepEqual([inset.attribute, inset.property, inset.negated, attributeOf(inset, false), attributeOf(inset, true), propertyOf(inset, false)], ['flush', 'flush', true, '', null, true], 'the spec’s inset is the element’s flush');
  });

  test('the address keeps what differs from the start, and gives back only what the controls would hold', () => {
    for (const name of ['button', 'text-field', 'slider', 'tabs']) {
      const { controls, start } = playgroundOf(name);
      const changed = { ...start };
      for (const control of controls.slice(0, 6)) {
        changed[control.prop] = control.kind === 'switch' ? !start[control.prop] : control.kind === 'number' ? 7 : control.kind === 'text' ? 'a, b: c & d' : control.values.at(-1);
      }
      const written = hashOf(controls, changed, start);
      assert.deepEqual(stateFromHash(controls, written, start), changed, `${name}: ${written}`);
      assert.equal(hashOf(controls, start, start), '', `${name}: nothing differs, nothing is written`);
    }
    const controls = controlsOf('button');
    const start = playgroundOf('button').start;
    assert.deepEqual(stateFromHash(controls, 'variant:tonal,size:huge,busy:yes,unknown:1,disabled:true', start), { ...start, variant: 'tonal', disabled: true }, 'a value no control offers is read as nothing');
    const entries = hashEntries('#play-button=variant:tonal&props&play-tabs=size:small');
    assert.deepEqual([...entries], [['button', 'variant:tonal'], ['tabs', 'size:small']]);
    assert.equal(writeHash(new Map([['button', 'variant:tonal'], ['tabs', '']])), '#play-button=variant:tonal');
    assert.equal(writeHash(new Map([['button', '']])), '');
    assert.equal(hashKey('button'), 'play-button');
  });

  test('a playground starts at the web package’s own stage of the spec’s first fixture, its controls’ attributes as the playground writes them', () => {
    for (const name of ['button', 'text-field', 'slider', 'tabs']) {
      const playground = playgroundOf(name);
      const document = fixtureDocument(name);
      const first = specs[name].fixtures[0];
      assert.equal(playground.fixture, first.id, name);
      assert.ok(document.stages.some((stage) => stage.id === first.id && stage.html.startsWith(playground.stage.slice(0, playground.stage.indexOf('>') + 1))), `${name}: the document's stage`);
      assert.ok(playground.stage.includes(playground.markup), `${name}: the markup is what the stage holds`);
      assert.ok(playground.markup.startsWith(`<${playground.tag}`), name);
      for (const control of playground.controls) {
        const written = attributeOf(control, playground.start[control.prop]);
        const open = playground.markup.slice(0, playground.markup.indexOf('>'));
        const found = new RegExp(`\\s${control.attribute}(?:="([^"]*)")?(?=[\\s>]|$)`).exec(open);
        assert.equal(found ? (found[1] ?? '') : null, written === null ? null : written, `${name}.${control.prop}`);
      }
      // Each fixture's own props are where it starts.
      for (const [prop, value] of Object.entries(first.props)) if (prop in playground.start) assert.equal(playground.start[prop], value, `${name}.${prop}`);
      assert.ok(playground.room && playground.room.height >= document.sizes[first.id].height, `${name}: holds at least its baseline's room`);
      assert.deepEqual(playground.box, document.sizes[first.id], `${name}: its stage holds its baseline's box until it is defined`);
    }
    assert.throws(() => playgroundOf('dialog'), /not drawn in the page/, 'a presented fixture is drawn in a window, not in a playground');
  });

  test('the code is the web’s until a native platform ships the component at the current spec, and then that platform needs its generator', () => {
    assert.deepEqual([...CODE_FLAVORS], ['html', 'react']);
    const pages = fs.readdirSync(here('../src/content/docs/components')).filter((file) => file.endsWith('.mdx'));
    const placed = pages.flatMap((file) => [...read(`src/content/docs/components/${file}`).matchAll(/<Playground name="([\w-]+)"/g)].map(([, name]) => name));
    assert.ok(placed.length >= 4, `${placed.length} playgrounds on the pages`);
    const status = json('docs/status/status.json').components;
    for (const name of placed) {
      const shipped = Object.entries(status.find((each) => each.name === name).platforms).filter(([platform, state]) => platform !== 'web' && !['planned', 'lagging', 'deprecated'].includes(state));
      assert.deepEqual(playgroundOf(name).native, shipped.map(([platform]) => platform), name);
      for (const [platform] of shipped) assert.ok(platform in NATIVE_CODE, `${name} ships on ${platform}: the playground needs a generator of its code`);
    }
  });

  test('every language’s page of a component places the same playgrounds', () => {
    const placedIn = (base) => {
      const dir = here(`../src/content/docs/${base}components`);
      return Object.fromEntries(fs.readdirSync(dir).filter((file) => file.endsWith('.mdx')).map((file) => [file, [...fs.readFileSync(`${dir}/${file}`, 'utf8').matchAll(/<Playground name="([\w-]+)"/g)].map(([, name]) => name)]));
    };
    const english = placedIn('');
    for (const { lang, dir } of translations) {
      const translated = placedIn(`${dir}/`);
      for (const [file, names] of Object.entries(english)) if (names.length && file in translated) assert.deepEqual(translated[file], names, `${lang}: ${file}`);
    }
  });
});

describe('the keyboard map and the focus order figure', () => {
  const chords = (phrase) => keySegments(phrase).filter((segment) => 'chord' in segment).map((segment) => segment.chord.join('+'));
  /** Every row of every spec's keyboard table. */
  const rows = names.flatMap((name) => (specs[name].accessibility?.keyboard ?? []).map((row) => ({ name, ...row })));
  /** The Keyboard shortcut's names: its modifiers, its named keys, a function key, one character. */
  const KNOWN = new Set(['mod', 'ctrl', 'alt', 'shift', 'enter', 'escape', 'tab', 'backspace', 'delete', 'space', ...ARROWS, 'home', 'end', 'page-up', 'page-down', 'plus']);
  const known = (key) => KNOWN.has(key) || /^f([1-9]|1\d|2[0-4])$/.test(key) || [...key].length === 1;

  test('a phrase is read into chords, the "or" between them and the spec’s other words, in order', () => {
    assert.deepEqual(keySegments('Tab / Shift+Tab'), [{ chord: ['tab'] }, { or: ' / ' }, { chord: ['shift', 'tab'] }]);
    assert.deepEqual(keySegments('Enter, Space or Down Arrow on the anchor'), [{ chord: ['enter'] }, { or: ', ' }, { chord: ['space'] }, { or: ' or ' }, { chord: ['arrow-down'] }, { text: ' on the anchor' }]);
    assert.deepEqual(keySegments('Escape (during a drag)'), [{ chord: ['escape'] }, { text: ' (during a drag)' }]);
    assert.deepEqual(keySegments('Printable characters'), [{ text: 'Printable characters' }]);
    // A slash first is the slash key; «Left / Right Arrow» is two arrows; a character after a modifier is that key.
    assert.deepEqual(chords('/ (the filterShortcut chord, on a row)'), ['/']);
    assert.deepEqual(chords('Left / Right Arrow on the entry-mode tabs'), ['arrow-left', 'arrow-right']);
    assert.deepEqual(chords('Shift+F10 or the ContextMenu key on the area'), ['shift+f10']);
    // Control is `mod` where the phrase says Apple's keyboards take Command, and a chord written with each is one.
    assert.deepEqual(chords('Ctrl+A (multiple; Command on Apple platforms)'), ['mod+a']);
    assert.deepEqual(chords('Ctrl+Enter / Command+Enter'), ['mod+enter']);
    // A key inside the spec's words is drawn too; an "or" before words is part of them.
    assert.deepEqual(keySegments('Left Arrow (Right Arrow in right-to-left layouts)'), [{ chord: ['arrow-left'] }, { text: ' (' }, { chord: ['arrow-right'] }, { text: ' in right-to-left layouts)' }]);
    assert.deepEqual(keySegments('Enter, an option active'), [{ chord: ['enter'] }, { text: ', an option active' }]);
    assert.equal(shortcutKeys(['arrows']), 'arrow-up arrow-down arrow-left arrow-right');
    assert.equal(shortcutKeys(['shift', 'tab']), 'shift+tab');
  });
  test('every phrase of every spec: each chord is keys the Keyboard shortcut draws, and every key the phrase names is drawn', () => {
    assert.ok(rows.length > 300, String(rows.length));
    for (const { name, keys } of rows) {
      const segments = keySegments(keys);
      assert.ok(segments.length > 0, `${name}: «${keys}»`);
      for (const segment of segments) {
        if (!('chord' in segment)) continue;
        for (const key of shortcutKeys(segment.chord).split(/[ +]/)) assert.ok(known(key),`${name}: «${keys}» reads the key "${key}", which the Keyboard shortcut does not name`);
      }
      // What is left as words names no key a spec writes with a capital (a key inside words is drawn).
      const words = segments.filter((segment) => 'text' in segment).map((segment) => segment.text).join(' ');
      assert.doesNotMatch(words, /\b(Tab|Enter|Escape|Space|Backspace|Delete|Home|End|Page Up|Page Down|(Up|Down|Left|Right) [Aa]rrow)\b(?![-\w])/, `${name}: «${keys}» leaves a key in words: «${words}»`);
    }
  });
  test('every key has a name in every language, and a chord is read in the page’s words', () => {
    for (const lang of languages) {
      const keys = strings(lang).keys;
      assert.deepEqual(Object.keys(keys).sort(), [...NAMED_KEYS].sort(), `${lang}: the names of the keys`);
      for (const [key, word] of Object.entries(keys)) assert.ok(word.trim(), `${lang}: keys.${key}`);
      assert.ok(String(strings(lang).keysColumn ?? '').trim(), `${lang}: keysColumn`);
    }
    assert.equal(spokenChord(['shift', 'tab'], strings('en').keys), 'Shift Tab');
    assert.equal(spokenChord(['mod', 'a'], strings('ja').keys), 'Command または Ctrl A');
    assert.equal(spokenChord(['arrow-down'], strings('es').keys), 'flecha abajo');
    assert.equal(spokenChord(['f2'], strings('ar').keys), 'F2');
  });
  test('the focus order figure stands on a fixture the page can draw, and every language’s page places the same figures and maps', () => {
    const placedIn = (base) => {
      const dir = here(`../src/content/docs/${base}components`);
      return Object.fromEntries(
        fs
          .readdirSync(dir)
          .filter((file) => file.endsWith('.mdx'))
          .map((file) => {
            const text = fs.readFileSync(`${dir}/${file}`, 'utf8');
            return [file, [...[...text.matchAll(/<FocusOrder name="([\w-]+)"(?: fixture="([\w-]+)")? \/>/g)].map(([, name, fixture]) => `focus ${name} ${fixture ?? ''}`), ...[...text.matchAll(/<ComponentAccessibility name="([\w-]+)" \/>/g)].map(([, name]) => `keys ${name}`)]];
          }),
      );
    };
    const english = placedIn('');
    const placed = Object.values(english).flat();
    assert.ok(placed.some((entry) => entry.startsWith('focus ')) && placed.some((entry) => entry.startsWith('keys ')), 'the figures are placed');
    for (const entry of placed.filter((one) => one.startsWith('focus '))) {
      const [, name, fixture] = entry.split(' ');
      assert.ok(blueprintStageOf(name, fixture || undefined), `${entry}: the fixture stands in the page`);
    }
    for (const { lang, dir } of translations) {
      const translated = placedIn(`${dir}/`);
      for (const [file, entries] of Object.entries(english)) if (entries.length && file in translated) assert.deepEqual(translated[file], entries, `${lang}: ${file}`);
    }
  });
});

describe('the one frame', () => {
  /** What an `.astro` file draws: its template, without the front matter, the scripts, the styles and the comments. */
  const template = (text) =>
    text
      .replace(/^---\r?\n[\s\S]*?\r?\n---/, '')
      .replace(/<script\b[\s\S]*?<\/script>/g, '')
      .replace(/<style\b[\s\S]*?<\/style>/g, '')
      .replace(/<!--[\s\S]*?-->/g, '');
  const frame = read('src/components/visuals/Example.astro');
  const script = read('src/lib/example.ts');

  test('every live thing the docs draw stands in it: a page’s example, a stage of the gallery, a figure', () => {
    const sources = fs.readdirSync(fileURLToPath(new URL('../src/', import.meta.url)), { recursive: true }).map((file) => String(file).replaceAll('\\', '/'));
    assert.ok(!sources.some((file) => /(^|\/)(DemoFrame|VisualFrame|SystemSwitch|ContrastSwitch)\.astro$/.test(file)), 'one frame, and no switch of its own');
    assert.match(read('src/components/fixtures/FixtureGallery.astro'), /<Example\b/);
    assert.match(read('src/components/visuals/StateMatrix.astro'), /<Example label=\{t\.visuals\.statesTitle\} reserve=/);
  });
  test('it is Tanrei’s Figure in its native parts, named by its title before any script runs, its stage left out of the search', () => {
    const text = template(frame);
    assert.match(text, /<tanrei-figure class:list=\{\['docs-example not-content', className\]\}[^>]*\bdata-tanrei-demo data-example\b[^>]*>\s*<figure aria-labelledby=\{`\$\{id\}-title`\}/);
    assert.match(text, /<div data-part="frame">\s*<header>\s*<p data-part="title" id=\{`\$\{id\}-title`\}/);
    assert.match(text, /<div\s+data-part="stage"[^>]*\bdata-example-stage\s+data-example-pending\s+data-pagefind-ignore\b/);
    assert.match(text, /<div class="docs-example-overlay" aria-hidden="true" data-example-overlay \/>/);
    assert.match(text, /<div data-part="attachment" id=\{`\$\{id\}-legend`\}>/);
  });
  test('a figure holds its room in tokens, in one row that does not wrap, and lays its overlay over it without taking room', () => {
    const css = frame.match(/<style>([\s\S]*?)<\/style>/)[1];
    assert.match(css, /\.docs-example-canvas \{[^}]*min-block-size: var\(--docs-example-block\);[^}]*\}/);
    assert.match(css, /\.docs-example-canvas \{[^}]*flex-wrap: nowrap;[^}]*\}/);
    assert.match(css, /\.docs-example-overlay \{[^}]*position: absolute;[^}]*inset: 0;[^}]*\}/);
    assert.doesNotMatch(css, /content-visibility/, 'a stage is laid out: an element that measures its place once keeps what it chose');
  });
  test('it is drawn in the page’s look, with no system of its own, unless a page pins it to a preset', () => {
    // No switch of its own, and no scope: the stage takes the root's tokens, which the look's stylesheet draws
    // (lib/appearance.ts); a change of the sheet is told to every frame not pinned.
    assert.doesNotMatch(template(frame), /<tanrei-tabs\b(?![^>]*data-example-flavors)/);
    assert.doesNotMatch(script, /data-tanrei-system|setAttribute\('data-tanrei|import\.meta\.glob/);
    assert.match(script, /document\.addEventListener\(LOOK_SHEET_EVENT, \(\) => \{\s*for \(const frame of frames\(\)\) if \(!frame\.dataset\.pinned\) frame\.dispatchEvent\(new CustomEvent\(SYSTEM_EVENT/);
    // A pinned preset's stylesheet is linked with the frame, and its stage is that system's scope.
    assert.match(template(frame), /\{stylesheet && <link rel="stylesheet" href=\{stylesheet\} \/>\}/);
    assert.match(frame, /const pinned = system && system !== ns \? system : undefined;/);
    assert.match(template(frame), /data-tanrei-system=\{pinned\}/);
  });
  test('its code is what the stage held as the page was built: one inline script, the same in every frame', () => {
    assert.match(frame, /const SNAPSHOT = '\(window\.docsExampleSources \?\?= new WeakMap\(\)\)\.set\(document\.currentScript\.previousElementSibling, document\.currentScript\.previousElementSibling\.innerHTML\)';/);
    assert.match(frame, /code && !source && <script is:inline set:html=\{SNAPSHOT\}><\/script>/);
    // Closed until a reader opens it; the React names are fetched only then.
    assert.match(frame, /aria-expanded="false" data-example-code>/);
    assert.match(script, /setAttribute\('aria-controls', `\$\{stage\.id\}-code`\)/);
    assert.match(script, /import\('virtual:tanrei-react-names'\)/);
    assert.doesNotMatch(script, /^import .*virtual:tanrei-react-names/m);
  });
  test('its words are the page’s, in the six languages', () => {
    for (const lang of ['en', 'ja', 'zh-CN', 'es', 'hi', 'ar']) {
      const words = strings(lang).example;
      for (const key of ['live', 'code', 'codeOf', 'flavor', 'copy', 'copied', 'copyFailed', 'width']) assert.ok(String(words[key] ?? '').trim(), `${lang}: example.${key}`);
      assert.ok(words.direction.ltr.trim() && words.direction.rtl.trim(), `${lang}: example.direction`);
      assert.match(words.codeOf, /\{title\}/, `${lang}: example.codeOf names the frame`);
      assert.match(words.width, /\{title\}/, `${lang}: example.width names the frame`);
    }
  });
});

