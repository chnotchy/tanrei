// A count or a limit is never below zero, in every system that values it: a product's layer (what `tanrei build`
// resolves) as much as a shipped preset. The bound is the token's `dev.tanrei.range`; the engine holds it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveSystem } from '../src/resolve.js';

const pin = (value) => ({ $value: value, reason: 'The value under test.' });
const product = (parent, tokens) => ({ layers: [{ id: 'acme', name: 'Acme', extends: parent, tokens }] });
const BOUNDED = [
  'tanrei.comp.code-block.syntax.max-length',
  'tanrei.comp.code-block.code.tab-size',
  'tanrei.comp.text-input.code.tab-size',
  'tanrei.sys.scroll-edge.blur.layers',
  'tanrei.comp.scroll-area.blur.layers',
  'tanrei.comp.link-card.title.max-lines',
  'tanrei.comp.link-card.description.max-lines',
  'tanrei.comp.snackbar.title.max-lines',
  'tanrei.comp.snackbar.supporting-text.max-lines',
  'tanrei.comp.prose.measure',
  'tanrei.comp.empty-state.content.measure',
  'tanrei.comp.page-header.description.measure',
];

test('every count and limit of the vocabulary declares its bound, and the shipped values are inside it', async () => {
  const { tokens } = await resolveSystem({ system: 'tanrei' }, { model: false });
  const light = tokens('light');
  for (const id of BOUNDED) assert.deepEqual(light[id].$extensions?.['dev.tanrei.range'], { minimum: 0 }, id);
  assert.deepEqual(light['tanrei.comp.marquee-text.speed'].$extensions?.['dev.tanrei.range'], { exclusiveMinimum: 0 });
});

test('a product layer that writes a negative limit is refused, naming the token, the value and its file', async () => {
  for (const parent of ['tanrei', 'm3-like', 'cupertino']) {
    await assert.rejects(resolveSystem(product(parent, { 'tanrei.comp.code-block.syntax.max-length': pin(-5) }), { model: false }), /tanrei\.comp\.code-block\.syntax\.max-length: -5 is below its minimum 0, set in layer "acme" \(acme\.system\.json\)/, parent);
  }
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.sys.scroll-edge.blur.layers': pin(-1) }), { model: false }), /tanrei\.comp\.scroll-area\.blur\.layers: -1 is below its minimum 0 \(through \{tanrei\.sys\.scroll-edge\.blur\.layers\}\), set in layer "acme"/);
  await assert.rejects(resolveSystem(product('tanrei', { 'tanrei.comp.marquee-text.speed': pin(0) }), { model: false }), /tanrei\.comp\.marquee-text\.speed: 0 is not above 0, set in layer "acme"/);
});

test('zero and a positive limit pass', async () => {
  const { tokens } = await resolveSystem(product('tanrei', { 'tanrei.comp.code-block.syntax.max-length': pin(0), 'tanrei.sys.scroll-edge.blur.layers': pin(0), 'tanrei.comp.marquee-text.speed': pin(12) }), { model: false });
  assert.equal(tokens('light')['tanrei.comp.code-block.syntax.max-length'].$value, 0);
  assert.equal(tokens('light')['tanrei.sys.scroll-edge.blur.layers'].$value, 0);
  assert.equal(tokens('light')['tanrei.comp.marquee-text.speed'].$value, 12);
});
