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

test('the declaration itself: known keys with finite values, on a number token', () => {
  assert.equal(rangeShapeProblem(undefined, 'dimension'), null);
  assert.equal(rangeShapeProblem({ minimum: 0 }, 'number'), null);
  assert.equal(rangeShapeProblem({ exclusiveMinimum: 0 }, 'number'), null);
  assert.match(rangeShapeProblem({ minimum: 0 }, 'dimension'), /applies to a number token/);
  assert.match(rangeShapeProblem({ min: 0 }, 'number'), /not "min"/);
  assert.match(rangeShapeProblem({ minimum: 0, exclusiveMinimum: 0 }, 'number'), /one lower bound/);
  assert.match(rangeShapeProblem({ minimum: '0' }, 'number'), /finite number/);
  assert.equal(outOfRange({ minimum: 0 }, 0), null);
  assert.match(outOfRange({ minimum: 0 }, Number.NaN), /not a finite number/);
  const docs = sources();
  docs['comp/code-block.tokens.json'].tanrei.comp['code-block'].syntax['max-length'].$extensions[RANGE] = { min: 0 };
  assert.deepEqual(checkSources(Object.values(docs)), ['tanrei.comp.code-block.syntax.max-length: $extensions["dev.tanrei.range"] knows "minimum", "exclusiveMinimum", "maximum", "exclusiveMaximum" and "multipleOf", not "min"']);
  throwsNaming(() => resolve({}, docs), /max-length: \$extensions\["dev\.tanrei\.range"\] knows "minimum"/);
});

// A count is a whole number (`multipleOf: 1`); an opacity, a fraction or a share lies between 0 and 1. One lower and
// one upper bound may stand together.
const bounded = () => {
  const docs = sources();
  const comp = docs['comp/code-block.tokens.json'].tanrei.comp;
  comp['code-block'].syntax['max-length'].$extensions[RANGE] = { minimum: 0, multipleOf: 1 };
  comp.skeleton = { placeholder: { 'dim-opacity': { $type: 'number', $value: 0.5, $extensions: { ...fixed('An opacity.'), [RANGE]: { minimum: 0, maximum: 1 } } } } };
  comp.figure = { pattern: { 'clear-extent': { $type: 'number', $value: 0.3, $extensions: { ...fixed('A share.'), [RANGE]: { exclusiveMinimum: 0, exclusiveMaximum: 1 } } } } };
  return docs;
};

test('a count with a fractional value fails; a whole number passes', () => {
  assert.deepEqual(checkSources(Object.values(bounded())), []);
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(0) }, bounded()));
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(3) }, bounded()));
  throwsNaming(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(2.5) }, bounded()), /^tanrei\.comp\.code-block\.syntax\.max-length: 2\.5 is not a whole number, set in layer "acme" \(acme\.system\.json\)/);
  throwsNaming(() => resolve({ 'tanrei.comp.code-block.syntax.max-length': pin(-1) }, bounded()), /max-length: -1 is below its minimum 0/);
});

test('an opacity above 1 fails; 0 and 1 pass; an exclusive bound refuses the bound itself', () => {
  for (const value of [0, 0.5, 1]) assert.doesNotThrow(() => resolve({ 'tanrei.comp.skeleton.placeholder.dim-opacity': pin(value) }, bounded()), String(value));
  throwsNaming(() => resolve({ 'tanrei.comp.skeleton.placeholder.dim-opacity': pin(1.5) }, bounded()), /^tanrei\.comp\.skeleton\.placeholder\.dim-opacity: 1\.5 is above its maximum 1, set in layer "acme" \(acme\.system\.json\)/);
  throwsNaming(() => resolve({ 'tanrei.comp.skeleton.placeholder.dim-opacity': pin(-0.1) }, bounded()), /dim-opacity: -0\.1 is below its minimum 0/);
  throwsNaming(() => resolve({ 'tanrei.comp.figure.pattern.clear-extent': pin(1) }, bounded()), /clear-extent: 1 is not below 1, set in layer "acme"/);
  throwsNaming(() => resolve({ 'tanrei.comp.figure.pattern.clear-extent': pin(0) }, bounded()), /clear-extent: 0 is not above 0/);
  assert.doesNotThrow(() => resolve({ 'tanrei.comp.figure.pattern.clear-extent': pin(0.99) }, bounded()));
});

test('a value above its maximum in a document fails, naming the document', () => {
  const docs = bounded();
  docs['comp/code-block.tokens.json'].tanrei.comp.skeleton.placeholder['dim-opacity'].$value = 1.5;
  throwsNaming(() => resolve({}, docs), /dim-opacity: 1\.5 is above its maximum 1, set in the document comp\/code-block\.tokens\.json/);
});

test('the declaration: one lower and one upper bound at most, multipleOf 1, a range that holds a value', () => {
  assert.equal(rangeShapeProblem({ minimum: 0, maximum: 1 }, 'number'), null);
  assert.equal(rangeShapeProblem({ exclusiveMinimum: 0, exclusiveMaximum: 1 }, 'number'), null);
  assert.equal(rangeShapeProblem({ minimum: 0, multipleOf: 1 }, 'number'), null);
  assert.equal(rangeShapeProblem({ maximum: 1 }, 'number'), null);
  assert.equal(rangeShapeProblem({ minimum: 1, maximum: 1 }, 'number'), null, 'a single value is a range');
  assert.match(rangeShapeProblem({}, 'number'), /must be an object of bounds/);
  assert.match(rangeShapeProblem({ minimum: 0, max: 1 }, 'number'), /not "max"/);
  assert.match(rangeShapeProblem({ maximum: 1, exclusiveMaximum: 1 }, 'number'), /one upper bound/);
  assert.match(rangeShapeProblem({ maximum: '1' }, 'number'), /"maximum" is a finite number, not "1"/);
  assert.match(rangeShapeProblem({ minimum: 0, maximum: Number.POSITIVE_INFINITY }, 'number'), /"maximum" is a finite number/);
  assert.match(rangeShapeProblem({ multipleOf: '1' }, 'number'), /"multipleOf" is a finite number/);
  assert.match(rangeShapeProblem({ multipleOf: 0.5 }, 'number'), /"multipleOf" is 1 \(a whole number\), not 0\.5/);
  assert.match(rangeShapeProblem({ minimum: 2, maximum: 1 }, 'number'), /leaves no value: "minimum" 2 and "maximum" 1/);
  assert.match(rangeShapeProblem({ exclusiveMinimum: 1, maximum: 1 }, 'number'), /leaves no value/);
  assert.match(rangeShapeProblem({ minimum: 1, exclusiveMaximum: 1 }, 'number'), /leaves no value/);
  assert.match(outOfRange({ maximum: 1 }, 2), /is above its maximum 1/);
  assert.match(outOfRange({ multipleOf: 1 }, 0.1), /is not a whole number/);
  const docs = bounded();
  docs['comp/code-block.tokens.json'].tanrei.comp.skeleton.placeholder['dim-opacity'].$extensions[RANGE] = { minimum: 1, maximum: 0 };
  assert.deepEqual(checkSources(Object.values(docs)), ['tanrei.comp.skeleton.placeholder.dim-opacity: $extensions["dev.tanrei.range"] leaves no value: "minimum" 1 and "maximum" 0']);
  throwsNaming(() => resolve({}, docs), /dim-opacity: \$extensions\["dev\.tanrei\.range"\] leaves no value/);
});
