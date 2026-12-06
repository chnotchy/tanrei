// `dev.tanrei.range`: a number whose meaning has a bound (a count or a limit is never below zero, a speed that must
// move is above it) is held to it in every system, and the finding names the token and where its value was written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DERIVE, RANGE, SystemError, checkSources, mergeLayers, outOfRange, rangeShapeProblem, resolveNumericTokens } from '../src/index.js';

const fixed = (reason) => ({ [DERIVE]: { fixed: reason } });
const rationale = { 'dev.tanrei.vocabulary': { rationale: 'One product decides these limits once.' } };
const sources = () => ({
  'sys/scroll-edge.tokens.json': {
    tanrei: { sys: { $extensions: rationale, 'scroll-edge': { blur: { layers: { $type: 'number', $value: 4, $extensions: { ...fixed('A count of drawing steps.'), [RANGE]: { minimum: 0 } } } } } } },
  },
  'comp/code-block.tokens.json': {
    tanrei: {
      comp: {
        $extensions: rationale,
        'code-block': { syntax: { 'max-length': { $type: 'number', $value: 50000, $extensions: { ...fixed('A count of characters.'), [RANGE]: { minimum: 0 } } } } },
        'scroll-area': { blur: { layers: { $type: 'number', $value: '{tanrei.sys.scroll-edge.blur.layers}', $extensions: { [RANGE]: { minimum: 0 } } } } },
        'marquee-text': { speed: { $type: 'number', $value: 30, $extensions: { ...fixed('A speed, not a time.'), [RANGE]: { exclusiveMinimum: 0 } } } },
        other: { offset: { $type: 'number', $value: -3, $extensions: fixed('A number with no bound.') } },
      },
    },
  },
});
const layer = (tokens) => mergeLayers([{ id: 'acme', tokens }]);
const pin = (value) => ({ $value: value, reason: 'The value under test.' });
const resolve = (tokens, docs = sources()) => resolveNumericTokens(docs, layer(tokens));
const throwsNaming = (fn, pattern) => assert.throws(fn, (error) => error instanceof SystemError && pattern.test(error.message), String(pattern));

test('a value at or above its minimum passes; the documents as written pass', () => {
  assert.doesNotThrow(() => resolve({}));
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(0) }), 'zero: nothing is highlighted, a meaningful limit');
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(12) }));
  assert.doesNotThrow(() => resolve({ 'tanrei.sys.scroll-edge.blur.layers': pin(0) }));
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.marquee-text.speed': pin(0.5) }));
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.other.offset': pin(-10) }), 'a number without a range has no bound');
  assert.deepEqual(checkSources(Object.values(sources())), []);
});

test('a negative value a layer writes fails, naming the token, the value and the layer file', () => {
  throwsNaming(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(-5) }), /^tanrei\.comp\.code-block\.syntax\.max-length: -5 is below its minimum 0, set in layer "acme" \(acme\.system\.json\)/);
});

test('a negative value in a document fails, naming the document', () => {
  const docs = sources();
  docs['comp/code-block.tokens.json'].tanrei.comp['code-block'].syntax['max-length'].$value = -1;
  throwsNaming(() => resolve({}, docs), /tanrei\.comp\.code-block\.syntax\.max-length: -1 is below its minimum 0, set in the document comp\/code-block\.tokens\.json/);
});

test('an alias is held to its own bound, and the finding says where the value at the end of the chain was written', () => {
  const both = /tanrei\.sys\.scroll-edge\.blur\.layers: -2 is below its minimum 0, set in layer "acme"[^\n]*\ntanrei\.comp\.scroll-area\.blur\.layers: -2 is below its minimum 0 \(through \{tanrei\.sys\.scroll-edge\.blur\.layers\}\), set in layer "acme"/;
  throwsNaming(() => resolve({ 'tanrei.sys.scroll-edge.blur.layers': pin(-2) }), both);
  // Re-pointed to a number that has no bound of its own: the component token's bound still holds.
  throwsNaming(() => resolve({ 'tanrei.comp.scroll-area.blur.layers': { $value: '{tanrei.comp.other.offset}' } }), /tanrei\.comp\.scroll-area\.blur\.layers: -3 is below its minimum 0 \(through \{tanrei\.comp\.other\.offset\}\), set in the document comp\/code-block\.tokens\.json/);
});

test('an exclusive minimum refuses the bound itself: a marquee that does not move is no speed', () => {
  throwsNaming(() => resolve({ 'tanrei.comp.marquee-text.speed': pin(0) }), /tanrei\.comp\.marquee-text\.speed: 0 is not above 0, set in layer "acme"/);
  throwsNaming(() => resolve({ 'tanrei.comp.marquee-text.speed': pin(-30) }), /tanrei\.comp\.marquee-text\.speed: -30 is not above 0/);
});

test('the declaration itself: one finite bound, on a number token', () => {
  assert.equal(rangeShapeProblem(undefined, 'dimension'), null);
  assert.equal(rangeShapeProblem({ minimum: 0 }, 'number'), null);
  assert.equal(rangeShapeProblem({ exclusiveMinimum: 0 }, 'number'), null);
  assert.match(rangeShapeProblem({ minimum: 0 }, 'dimension'), /applies to a number token/);
  assert.match(rangeShapeProblem({ min: 0 }, 'number'), /one bound/);
  assert.match(rangeShapeProblem({ minimum: 0, exclusiveMinimum: 0 }, 'number'), /one bound/);
  assert.match(rangeShapeProblem({ minimum: '0' }, 'number'), /finite number/);
  assert.equal(outOfRange({ minimum: 0 }, 0), null);
  assert.match(outOfRange({ minimum: 0 }, Number.NaN), /not a finite number/);
  const docs = sources();
  docs['comp/code-block.tokens.json'].tanrei.comp['code-block'].syntax['max-length'].$extensions[RANGE] = { min: 0 };
  assert.deepEqual(checkSources(Object.values(docs)), ['tanrei.comp.code-block.syntax.max-length: $extensions["dev.tanrei.range"] holds one bound, "minimum" or "exclusiveMinimum", not {"min":0}']);
  throwsNaming(() => resolve({}, docs), /max-length: \$extensions\["dev\.tanrei\.range"\] holds one bound/);
});
