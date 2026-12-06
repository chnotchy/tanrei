// A count is a whole number never below zero, a limit is never below zero, and an opacity, a fraction or a share lies
// between 0 and 1 — in every system that values them: a product's layer (what `tanrei build` resolves) as much as a
// shipped preset. The bound is the token's `dev.tanrei.range`; the engine holds it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveSystem } from '../src/resolve.js';

const pin = (value) => ({ $value: value, reason: 'The value under test.' });
const product = (parent, tokens) => ({ layers: [{ id: 'acme', name: 'Acme', extends: parent, tokens }] });
const SHIPPED = ['tanrei', 'm3-like', 'cupertino'];
// Counts: lines, characters, columns, drawing layers. A whole number, never below zero.
const COUNTS = [
  'tanrei.comp.code-block.syntax.max-length',
  'tanrei.comp.code-block.code.tab-size',
  'tanrei.comp.text-input.code.tab-size',
  'tanrei.sys.scroll-edge.blur.layers',
  'tanrei.comp.scroll-area.blur.layers',
  'tanrei.comp.link-card.title.max-lines',
  'tanrei.comp.link-card.description.max-lines',
  'tanrei.comp.snackbar.title.max-lines',
  'tanrei.comp.snackbar.supporting-text.max-lines',
];
// Limits measured in ems: never below zero, and a fraction of an em is a length like any other.
const LIMITS = ['tanrei.comp.prose.measure', 'tanrei.comp.empty-state.content.measure', 'tanrei.comp.page-header.description.measure'];
// Opacities, fractions and shares of something whole: between 0 and 1.
const UNIT = [
  'tanrei.comp.bottom-sheet.container.partial-fraction',
  'tanrei.comp.button.motion.busy-pulse-floor-opacity',
  'tanrei.comp.button-with-menu.motion.busy-pulse-floor-opacity',
  'tanrei.comp.button.tone.container.opacity',
  'tanrei.comp.callout.icon.opacity',
  'tanrei.comp.carousel.container.min-scale',
  'tanrei.comp.date-time-picker.time.unavailable-opacity',
  'tanrei.comp.figure.pattern.clear-extent',
  'tanrei.comp.link.site-icon.disabled-opacity',
  'tanrei.comp.loading-indicator.motion.pulse-floor-opacity',
  'tanrei.comp.menu.control.ring.selected-width-share',
  'tanrei.comp.menu.control.fill.opacity',
  'tanrei.comp.progress-indicator.motion.pulse-floor-opacity',
  'tanrei.comp.radio-button.ring.selected-width-share',
  'tanrei.comp.radio-button.fill.opacity',
  'tanrei.comp.skeleton.placeholder.last-line-inline-size',
  'tanrei.comp.skeleton.placeholder.dim-opacity',
  'tanrei.comp.snackbar.supporting-text.under-title.opacity',
  'tanrei.comp.snackbar.icon.opacity',
  'tanrei.comp.snackbar.outline.opacity',
  'tanrei.comp.snackbar.action.tonal-layer.opacity',
  'tanrei.comp.tab-view.transition.distance-fraction',
  'tanrei.comp.tab-view.transition.opacity',
  'tanrei.sys.motion.appear.opacity',
  'tanrei.sys.shape.corner-smoothing',
  'tanrei.sys.state.hover-state-layer-opacity',
  'tanrei.sys.state.focus-state-layer-opacity',
  'tanrei.sys.state.pressed-state-layer-opacity',
  'tanrei.sys.state.dragged-state-layer-opacity',
  'tanrei.sys.state.selected-state-layer-opacity',
  'tanrei.sys.state.disabled-content-opacity',
  'tanrei.sys.state.disabled-container-opacity',
];

test('every count, limit and 0–1 number of the vocabulary declares its bound, and every shipped system is inside it', async () => {
  for (const system of SHIPPED) {
    const { tokens } = await resolveSystem({ system }, { model: false });
    const light = tokens('light');
    for (const id of COUNTS) assert.deepEqual(light[id].$extensions?.['dev.tanrei.range'], { minimum: 0, multipleOf: 1 }, id);
    for (const id of LIMITS) assert.deepEqual(light[id].$extensions?.['dev.tanrei.range'], { minimum: 0 }, id);
    for (const id of UNIT) assert.deepEqual(light[id].$extensions?.['dev.tanrei.range'], { minimum: 0, maximum: 1 }, id);
    assert.deepEqual(light['tanrei.comp.marquee-text.speed'].$extensions?.['dev.tanrei.range'], { exclusiveMinimum: 0 });
  }
});

test('a product layer that writes a negative limit is refused, naming the token, the value and its file', async () => {
  for (const parent of SHIPPED) {
    await assert.rejects(resolveSystem(product(parent, { 'tanrei.comp.code-block.syntax.max-length': pin(-5) }), { model: false }), /tanrei\.comp\.code-block\.syntax\.max-length: -5 is below its minimum 0, set in layer "acme" \(acme\.system\.json\)/, parent);
  }
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.sys.scroll-edge.blur.layers': pin(-1) }), { model: false }), /tanrei\.comp\.scroll-area\.blur\.layers: -1 is below its minimum 0 \(through \{tanrei\.sys\.scroll-edge\.blur\.layers\}\), set in layer "acme"/);
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.comp.marquee-text.speed': pin(0) }), { model: false }), /tanrei\.comp\.marquee-text\.speed: 0 is not above 0, set in layer "acme"/);
});

test('a product layer that writes a fractional count is refused, naming its file', async () => {
  for (const parent of SHIPPED) {
    await assert.rejects(resolveSystem(product(parent, { 'tanrei.comp.snackbar.title.max-lines': pin(2.5) }), { model: false }), /tanrei\.comp\.snackbar\.title\.max-lines: 2\.5 is not a whole number, set in layer "acme" \(acme\.system\.json\)/, parent);
  }
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.sys.scroll-edge.blur.layers': pin(1.5) }), { model: false }), /tanrei\.comp\.scroll-area\.blur\.layers: 1\.5 is not a whole number \(through \{tanrei\.sys\.scroll-edge\.blur\.layers\}\), set in layer "acme"/);
});

test('a product layer that writes an opacity or a fraction above 1 is refused, naming its file', async () => {
  for (const parent of SHIPPED) {
    await assert.rejects(resolveSystem(product(parent, { 'tanrei.comp.skeleton.placeholder.dim-opacity': pin(1.5) }), { model: false }), /tanrei\.comp\.skeleton\.placeholder\.dim-opacity: 1\.5 is above its maximum 1, set in layer "acme" \(acme\.system\.json\)/, parent);
  }
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.comp.bottom-sheet.container.partial-fraction': pin(1.2) }), { model: false }), /partial-fraction: 1\.2 is above its maximum 1, set in layer "acme"/);
  // Through an alias: the system's disabled opacity reaches every component token that follows it.
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.sys.state.disabled-content-opacity': pin(1.5) }), { model: false }), /tanrei\.comp\.link\.site-icon\.disabled-opacity: 1\.5 is above its maximum 1 \(through \{tanrei\.sys\.state\.disabled-content-opacity\}\), set in layer "acme"/);
});

test('the bounds themselves pass: zero, a whole count, an opacity of 0 and of 1', async () => {
  const { tokens } = await resolveSystem(
    product('tanrei', {
      'tanrei.comp.code-block.syntax.max-length': pin(0),
      'tanrei.sys.scroll-edge.blur.layers': pin(0),
      'tanrei.comp.snackbar.title.max-lines': pin(1),
      'tanrei.comp.marquee-text.speed': pin(12),
      'tanrei.comp.skeleton.placeholder.dim-opacity': pin(1),
      'tanrei.comp.callout.icon.opacity': pin(0),
      'tanrei.comp.prose.measure': pin(36.5),
    }),
    { model: false },
  );
  const light = tokens('light');
  assert.equal(light['tanrei.comp.code-block.syntax.max-length'].$value, 0);
  assert.equal(light['tanrei.sys.scroll-edge.blur.layers'].$value, 0);
  assert.equal(light['tanrei.comp.snackbar.title.max-lines'].$value, 1);
  assert.equal(light['tanrei.comp.marquee-text.speed'].$value, 12);
  assert.equal(light['tanrei.comp.skeleton.placeholder.dim-opacity'].$value, 1);
  assert.equal(light['tanrei.comp.callout.icon.opacity'].$value, 0);
  assert.equal(light['tanrei.comp.prose.measure'].$value, 36.5);
});
