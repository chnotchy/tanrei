// The numeric half of the rule language. Closed and declarative:
//   mul    { of: "{id}", by: n, exp?: "{id}" | n,    → max(min, round(of × by^exp, to the step `round`))
//            round?: "{id}", min?: "{id}" }              (exp defaults to 1, so by^1 = by exactly; round is the step,
//                                                        absent = 0.25px / 1ms; min is a floor applied after
//                                                        rounding, absent = none)
//   add    { of: "{id}", by: "{id}", times?: n,      → max(min, of + by × times), on 0.25px / 1ms: a step a whole
//            min?: "{id}" }                              number of units from another value (times absent = 1, and
//                                                        negative below it; min is a floor, absent = none), so a
//                                                        ladder of heights keeps its distances whatever its default
//   scale  { base: "{id}", ratio: n, step: n }       → base × ratio^step
//   clamp  { of: "{id}", min: n, max: n }
//   pad    { of: "{id}", height: "{id}", by?: n,     → min(max, max(0, of × by + (height − height₁) / 2)), on 0.25px:
//            max?: "{id}" }                              the block padding of a box whose height moves — it gives up
//                                                       half of what the height lost and takes half of what it
//                                                       gained, so the box stays 2 × padding + one line. height₁ is
//                                                       the height with no `min` and every dial that has a reference
//                                                       (`dev.tanrei.reference`, the control height) at least at
//                                                       it (`unscaledLookup`);
//                                                       by (absent = 1) is what a layer's `scale` multiplies; max is
//                                                       a ceiling (absent = none), so a padding that gives up room
//                                                       below a height takes none back above it
//   sub    { of: "{id}", by: "{id}" }                → max(0, of − by), in of's unit: an inner corner inside an outer
//                                                       one at an inset (the concentric radius); never below zero
//   em     { by: n }                                  → this token's fontSize × by   (typography.letterSpacing only)
//   pick   { by: "{id}", values: { <name>: v, … } }   → the value named by the choice of kind `by` names now; `v` is
//                                                       a literal of this token's type or "{id}" (one entry per name)
//   fixed  { fixed: "reason" }                        → keep the literal; dials do not move it
// The color half — tone, alpha, mix, contrast-pick — lives in palette.js (color roles) and states.js (per-state
// component tokens); together they are the twelve functions, and the language has no others. `pick` is the one table
// in it: a token whose value is set by a choice of kind (`sys.behavior.appearance` sets how far a surface that appears
// is scaled), so that a layer that makes the choice gets the values that go with it, and a layer that pins one of
// those values keeps its pin.
// Rounding happens here, once. Emitters format; they never round.
export const DERIVE = 'dev.tanrei.derive';
export const VOCABULARY = 'dev.tanrei.vocabulary';
/** Usage guidance for AI agents and tools: `{ usage: string, rules?: string[] }`, inherited from the nearest group. */
export const LLM = 'dev.tanrei.llm';
/** A choice of kind: `{ values: string[] }` on a `number` token whose value is an index into it. */
export const ENUM = 'dev.tanrei.enum';
/**
 * The value of a dial a `pad` measures from: `{ value, unit }`, the dial's value the block paddings' own values are
 * written for (the control height: 40). A layer that sets the dial below it draws a box that gives up half of what it
 * lost from the reference from each of its paddings; set above it, the box grows and its paddings keep their own
 * values, so a taller control has room for more air inside it.
 */
export const REFERENCE = 'dev.tanrei.reference';
/**
 * The values a `number` token may take where its meaning has a bound, with JSON Schema's meaning of each key: at most
 * one lower bound (`minimum` or `exclusiveMinimum`), at most one upper bound (`maximum` or `exclusiveMaximum`), and
 * `multipleOf`. A count or a limit (lines, characters, layers) is a whole number never below zero
 * (`{ "minimum": 0, "multipleOf": 1 }`); an opacity, a fraction or a share of something is between 0 and 1
 * (`{ "minimum": 0, "maximum": 1 }`); a speed that must move is above zero. It is part of the vocabulary — no layer
 * changes it — and every system that values the token is held to it (`resolveNumericTokens`), whichever layer or
 * document wrote the value.
 *
 * `multipleOf` takes only 1, a whole number: that is the one step a meaning fixes (a count), and a fractional step
 * cannot be held exactly in binary floating point (0.3 is not a multiple of 0.1 there), so a general step would refuse
 * values it means to allow. A step of a scale is a derive rule's (`roundToStep`), not a bound.
 */
export const RANGE = 'dev.tanrei.range';
const LOWER = ['minimum', 'exclusiveMinimum'];
const UPPER = ['maximum', 'exclusiveMaximum'];
const RANGE_KEYS = [...LOWER, ...UPPER, 'multipleOf'];
/** What is wrong with a token's range declaration itself, or null. */
export function rangeShapeProblem(range, type) {
  if (range === undefined) return null;
  const at = `$extensions["${RANGE}"]`;
  if (type !== 'number') return `${at} applies to a number token, not to a ${type ?? 'token without a $type'}`;
  if (!range || typeof range !== 'object' || Array.isArray(range) || !Object.keys(range).length) return `${at} must be an object of bounds: "minimum" or "exclusiveMinimum", "maximum" or "exclusiveMaximum", "multipleOf"`;
  const unknown = Object.keys(range).filter((key) => !RANGE_KEYS.includes(key));
  if (unknown.length) return `${at} knows "minimum", "exclusiveMinimum", "maximum", "exclusiveMaximum" and "multipleOf", not ${unknown.map((key) => JSON.stringify(key)).join(', ')}`;
  for (const [key, bound] of Object.entries(range)) if (typeof bound !== 'number' || !Number.isFinite(bound)) return `${at}: "${key}" is a finite number, not ${JSON.stringify(bound)}`;
  const lower = LOWER.filter((key) => key in range);
  const upper = UPPER.filter((key) => key in range);
  if (lower.length > 1) return `${at} holds one lower bound, "minimum" or "exclusiveMinimum", not both`;
  if (upper.length > 1) return `${at} holds one upper bound, "maximum" or "exclusiveMaximum", not both`;
  if ('multipleOf' in range && range.multipleOf !== 1) return `${at}: "multipleOf" is 1 (a whole number), not ${range.multipleOf}`;
  if (lower.length && upper.length) {
    const [low, high] = [range[lower[0]], range[upper[0]]];
    const exclusive = lower[0] === 'exclusiveMinimum' || upper[0] === 'exclusiveMaximum';
    if (low > high || (exclusive && low === high)) return `${at} leaves no value: "${lower[0]}" ${low} and "${upper[0]}" ${high}`;
  }
  return null;
}
/** How a value falls outside a token's range ("is below its minimum 0"), or null when it is inside or there is no range. */
export function outOfRange(range, value) {
  if (!range) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return `is not a finite number`;
  if ('minimum' in range && value < range.minimum) return `is below its minimum ${range.minimum}`;
  if ('exclusiveMinimum' in range && value <= range.exclusiveMinimum) return `is not above ${range.exclusiveMinimum}`;
  if ('maximum' in range && value > range.maximum) return `is above its maximum ${range.maximum}`;
  if ('exclusiveMaximum' in range && value >= range.exclusiveMaximum) return `is not below ${range.exclusiveMaximum}`;
  if ('multipleOf' in range && !Number.isInteger(value)) return `is not a whole number`;
  return null;
}
/** The name a choice-of-kind token currently has, or undefined when the token is not one. */
export const enumName = (token) => token?.$extensions?.[ENUM]?.values?.[token.$value];

const ROUND = { dimension: 0.25, duration: 1, number: 0.0001, tracking: 0.0001 };
export function roundTo(value, step) {
  const inverse = 1 / step; // 4, 1, 10000 — exact in binary, unlike 0.0001
  return Math.round(value * inverse) / inverse;
}

const isRef = (v) => typeof v === 'string' && /^\{[^}]+\}$/.test(v);
const refId = (v) => v.slice(1, -1);

/**
 * Round to the nearest multiple of `step`, ties upward — CSS `round(nearest, value, step)`. The quotient is cleaned of
 * binary noise first, so 4 × 10 × 0.95 (38, a tie on a 4px grid) gives 40 and not 36.
 */
export function roundToStep(value, step) {
  const n = Math.round(Number((value / step).toFixed(9)));
  return Number((n * step).toFixed(9));
}

/** Ids a rule depends on, for ordering and cycle detection. */
export function ruleDependencies(rule) {
  if (!rule || typeof rule !== 'object' || 'fixed' in rule) return [];
  if (!('fn' in rule)) return Object.values(rule).flatMap(ruleDependencies); // composite: keyed by sub-field
  // numeric: of, base, exp · mul { round, min } · add { by, min } · pad { of, height, max } (its by is a number) · sub { of, by } · pick { by, values{} } · color: mix { base, with, amount }, alpha { of, amount }, contrast-pick { on, from[] }
  const picked = rule.fn === 'pick' && rule.values && typeof rule.values === 'object' ? Object.values(rule.values) : [];
  return [rule.of, rule.base, rule.exp, rule.by, rule.round, rule.min, rule.max, rule.height, rule.with, rule.amount, rule.on, ...(Array.isArray(rule.from) ? rule.from : []), ...picked].filter(isRef).map(refId);
}

const sameUnit = (fn, field, rule, term, of) => {
  if ((term.unit ?? null) !== (of.unit ?? null)) throw new Error(`"${fn}" ${field} ${rule[field]} (${term.unit ?? 'no unit'}) is not in the unit of ${rule.of} (${of.unit ?? 'no unit'})`);
};

/** The optional terms of `mul`: the step `round` and the floor `min` (undefined when absent). */
function mulTerms(rule, of, lookup, ctx) {
  if ('times' in rule) throw new Error('"mul" has no "times": a height that moves with another is a step of the control height ladder, or an "add"');
  for (const field of ['round', 'min']) if (rule[field] !== undefined && !isRef(rule[field])) throw new Error(`"mul" ${field} must be a token, as "{id}"`);
  let step;
  if (rule.round !== undefined) {
    const grid = lookup(refId(rule.round));
    sameUnit('mul', 'round', rule, grid, of);
    if (!(grid.value > 0)) throw new Error(`"mul" round ${rule.round} must be above zero; it is ${grid.value}`);
    step = grid.value;
  }
  let min;
  if (rule.min !== undefined && !ctx.unscaling) {
    const floor = lookup(refId(rule.min));
    sameUnit('mul', 'min', rule, floor, of);
    min = floor.value;
  }
  return [step, min];
}

/**
 * Evaluate one numeric rule.
 * @param {object} rule
 * @param {(id: string) => {value: number, unit?: string, names?: string[]}} lookup resolved value of another token;
 *   for a choice of kind, `value` is its index and `names` its list (`dev.tanrei.enum.values`)
 * @param {{ type: string, fontSize?: number, unscaled?: (id: string) => {value: number, unit?: string}, unscaling?: boolean }} ctx
 *   `unscaled`: a token's value with no `min` (`unscaledLookup`), which `pad` measures a
 *   height's change from; `unscaling`: this evaluation is one of those (set by `unscaledLookup`)
 */
export function evaluateNumeric(rule, lookup, ctx) {
  const num = (v) => (isRef(v) ? lookup(refId(v)).value : v);
  switch (rule.fn) {
    case 'mul': {
      const of = lookup(refId(rule.of));
      const exp = rule.exp === undefined ? 1 : num(rule.exp);
      const coefficient = exp === 1 ? rule.by : rule.by ** exp;
      const [step, min] = mulTerms(rule, of, lookup, ctx);
      const product = of.value * coefficient;
      const rounded = step === undefined ? roundTo(product, ROUND[ctx.type] ?? ROUND.number) : roundToStep(product, step);
      return { value: min === undefined ? rounded : Math.max(min, rounded), unit: of.unit };
    }
    case 'add': {
      if (!isRef(rule.of) || !isRef(rule.by)) throw new Error('"add" needs "of" and "by", each a token as "{id}"');
      if (rule.times !== undefined && !(typeof rule.times === 'number' && Number.isFinite(rule.times))) throw new Error(`"add" times must be a number; it is ${JSON.stringify(rule.times)}`);
      if (rule.min !== undefined && !isRef(rule.min)) throw new Error('"add" min must be a token, as "{id}"');
      const [of, by] = [lookup(refId(rule.of)), lookup(refId(rule.by))];
      sameUnit('add', 'by', rule, by, of);
      const sum = roundTo(of.value + by.value * (rule.times ?? 1), ROUND[ctx.type] ?? ROUND.number);
      if (rule.min === undefined || ctx.unscaling) return { value: sum, unit: of.unit };
      const floor = lookup(refId(rule.min));
      sameUnit('add', 'min', rule, floor, of);
      return { value: Math.max(floor.value, sum), unit: of.unit };
    }
    case 'pad': {
      if (!isRef(rule.of) || !isRef(rule.height)) throw new Error('"pad" needs "of" and "height", each a token as "{id}"');
      const of = lookup(refId(rule.of));
      if (rule.by !== undefined && !(typeof rule.by === 'number' && rule.by >= 0)) throw new Error(`"pad" by must be a number of zero or more; it is ${JSON.stringify(rule.by)}`);
      if (rule.max !== undefined && !isRef(rule.max)) throw new Error('"pad" max must be a token, as "{id}"');
      const base = rule.by === undefined ? of.value : roundTo(of.value * rule.by, ROUND[ctx.type] ?? ROUND.number);
      // Where no height has moved, nothing has been given up or taken; the ceiling, like a floor, is left out.
      if (ctx.unscaling) return { value: base, unit: of.unit };
      if (typeof ctx.unscaled !== 'function') throw new Error('"pad" needs the height its rule gives with no "min" (ctx.unscaled; see unscaledLookup)');
      const [height, height1] = [lookup(refId(rule.height)), ctx.unscaled(refId(rule.height))];
      sameUnit('pad', 'height', rule, height, of);
      const padding = Math.max(0, roundTo(base + (height.value - height1.value) / 2, ROUND[ctx.type] ?? ROUND.number));
      if (rule.max === undefined) return { value: padding, unit: of.unit };
      const ceiling = lookup(refId(rule.max));
      sameUnit('pad', 'max', rule, ceiling, of);
      return { value: Math.min(ceiling.value, padding), unit: of.unit };
    }
    case 'scale': {
      const base = lookup(refId(rule.base));
      return { value: roundTo(base.value * rule.ratio ** rule.step, ROUND[ctx.type] ?? ROUND.number), unit: base.unit };
    }
    case 'clamp': {
      const of = lookup(refId(rule.of));
      return { value: Math.min(rule.max, Math.max(rule.min, of.value)), unit: of.unit };
    }
    case 'sub': {
      if (!isRef(rule.of) || !isRef(rule.by)) throw new Error('"sub" needs "of" and "by", each a token as "{id}"');
      const [of, by] = [lookup(refId(rule.of)), lookup(refId(rule.by))];
      if ((of.unit ?? null) !== (by.unit ?? null)) throw new Error(`"sub" takes ${rule.by} (${by.unit ?? 'no unit'}) from ${rule.of} (${of.unit ?? 'no unit'}): both need one unit`);
      return { value: roundTo(Math.max(0, of.value - by.value), ROUND[ctx.type] ?? ROUND.number), unit: of.unit };
    }
    case 'em':
      if (ctx.fontSize === undefined) throw new Error('"em" is only valid for typography.letterSpacing');
      return { value: roundTo(ctx.fontSize * rule.by, ROUND.tracking), unit: 'px' };
    case 'pick': {
      if (!isRef(rule.by)) throw new Error('"pick" needs "by": the choice of kind it follows, as "{id}"');
      const choice = lookup(refId(rule.by));
      const names = choice.names;
      if (!Array.isArray(names)) throw new Error(`"pick" follows ${rule.by}, which is not a choice of kind (it has no ${ENUM}.values)`);
      const values = rule.values ?? {};
      const missing = names.filter((name) => !(name in values));
      const unknown = Object.keys(values).filter((name) => !names.includes(name));
      if (missing.length || unknown.length) throw new Error(`"pick" must give one value for each name of ${rule.by} (${names.join(', ')})${missing.length ? `; it gives none for ${missing.join(', ')}` : ''}${unknown.length ? `; ${unknown.join(', ')} is not one of them` : ''}`);
      const chosen = values[names[choice.value]];
      if (isRef(chosen)) return lookup(refId(chosen));
      return typeof chosen === 'number' ? { value: chosen } : { ...chosen };
    }
    default:
      throw new Error(`unknown rule function "${rule.fn}"`);
  }
}

/**
 * The values tokens take with no `min`, and with every dial that has a reference at that reference or above it (the
 * larger of the two): the height a `pad` measures its box's change from. Each token is described by the caller, so the engine, the build and Theme Studio walk
 * their own structures alike.
 * @param {(id: string) => { alias?: string, rule?: object, type?: string, value?: {value: number, unit?: string}, reference?: {value: number, unit?: string} }} describe
 *   a token as an alias (`alias`: the id it points at), a numeric rule to evaluate (`rule`, `type`), or its value — or,
 *   for a dial with a reference (`REFERENCE`), that reference
 * @returns {(id: string) => {value: number, unit?: string}} memoized
 */
export function unscaledLookup(describe) {
  const memo = new Map();
  const unscaled = (id) => {
    if (memo.has(id)) {
      if (memo.get(id) === null) throw new Error(`cycle through {${id}}`);
      return memo.get(id);
    }
    memo.set(id, null);
    try {
      const { alias, rule, type, value, reference } = describe(id);
      const result = reference ? (value && value.value > reference.value ? value : { ...reference }) : alias ? unscaled(alias) : rule && typeof rule.fn === 'string' ? evaluateNumeric(rule, unscaled, { type, unscaling: true, unscaled }) : value;
      memo.set(id, result);
      return result;
    } catch (error) {
      memo.delete(id);
      throw error;
    }
  };
  return unscaled;
}

/** Walk a DTCG document, yielding leaf tokens with inherited `$type` and vocabulary rationale. */
export function* walkTokens(node, path = [], inherited = {}) {
  const here = {
    type: node.$type ?? inherited.type,
    rationale: node.$extensions?.[VOCABULARY]?.rationale ?? inherited.rationale,
  };
  if ('$value' in node) {
    yield { id: path.join('.'), token: node, type: here.type, rationale: here.rationale };
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$') || child === null || typeof child !== 'object') continue;
    yield* walkTokens(child, [...path, key], here);
  }
}

/**
 * Every authored group an agent can land in (dial, sys.<group>, comp.<component>) says how it is meant to be
 * used: `$extensions["dev.tanrei.llm"].usage` on the group or on its tier. A repository policy, kept apart from
 * `checkSources` so the engine can still check any well-formed document.
 * @param {object[]} documents parsed DTCG source documents
 * @returns {string[]} problems
 */
export function checkGuidance(documents) {
  const problems = [];
  for (const doc of documents) {
    for (const [ns, tiers] of Object.entries(doc)) {
      if (ns.startsWith('$')) continue;
      for (const [tier, groups] of Object.entries(tiers)) {
        if (tier.startsWith('$')) continue;
        const guided = (node) => typeof node?.$extensions?.[LLM]?.usage === 'string' && node.$extensions[LLM].usage.length >= 40;
        if (guided(groups)) continue;
        for (const [group, node] of Object.entries(groups)) if (!group.startsWith('$') && !guided(node)) problems.push(`${ns}.${tier}.${group}: no usage guidance — add $extensions["${LLM}"].usage to the group (what it is for, how a product changes it)`);
      }
    }
  }
  return problems;
}

/**
 * Check that every source token is accounted for:
 *  - it has a vocabulary rationale (its own or its group's);
 *  - it is an alias, or carries a rule, or is fixed with a reason;
 *  - a rule evaluated at the dial defaults equals the literal `$value` next to it.
 * @param {object[]} documents parsed DTCG source documents
 * @returns {string[]} problems
 */
export function checkSources(documents) {
  const tokens = new Map();
  for (const doc of documents) for (const entry of walkTokens(doc)) tokens.set(entry.id, entry);
  const lookup = (id) => {
    const target = tokens.get(id);
    if (!target) throw new Error(`references unknown token {${id}}`);
    const v = target.token.$value;
    if (isRef(v)) return lookup(refId(v));
    return typeof v === 'number' ? { value: v, names: target.token.$extensions?.[ENUM]?.values } : v;
  };
  const unscaled = unscaledLookup((id) => {
    const target = tokens.get(id);
    if (!target) throw new Error(`references unknown token {${id}}`);
    const { token, type } = target;
    if (isRef(token.$value)) return { alias: refId(token.$value) };
    const rule = token.$extensions?.[DERIVE];
    return rule && !('fixed' in rule) && type !== 'typography' && id.split('.')[1] !== 'dial' ? { rule, type } : { value: lookup(id), reference: token.$extensions?.[REFERENCE] };
  });
  const problems = [];
  for (const { id, token, type, rationale } of tokens.values()) {
    if (!rationale) problems.push(`${id}: no vocabulary rationale — state why one product needs this distinction`);
    const shape = rangeShapeProblem(token.$extensions?.[RANGE], type);
    if (shape) problems.push(`${id}: ${shape}`);
    const rule = token.$extensions?.[DERIVE];
    const value = token.$value;
    if (isRef(value)) continue; // alias: re-pointable, nothing to evaluate
    if (id.split('.')[1] === 'dial') {
      // Dials are the inputs; their literal is the default. A reference is a value of the dial's own unit.
      const reference = token.$extensions?.[REFERENCE];
      if (reference && !(typeof reference.value === 'number' && reference.unit === value?.unit)) problems.push(`${id}: its reference must be { "value": <number>, "unit": "${value?.unit ?? ''}" }, in the dial's own unit`);
      continue;
    }
    if (!rule) {
      problems.push(`${id}: a literal needs a rule or { "fixed": "<reason>" } in $extensions["${DERIVE}"]`);
      continue;
    }
    if ('fixed' in rule) {
      if (typeof rule.fixed !== 'string' || rule.fixed.length < 8) problems.push(`${id}: "fixed" needs a real reason`);
      continue;
    }
    try {
      if (type === 'typography') {
        const size = evaluateNumeric(rule.fontSize, lookup, { type: 'dimension' });
        const tracking = evaluateNumeric(rule.letterSpacing, lookup, { type: 'dimension', fontSize: size.value });
        if (size.value !== value.fontSize.value) problems.push(`${id}: fontSize rule gives ${size.value}, $value says ${value.fontSize.value}`);
        if (tracking.value !== value.letterSpacing.value) problems.push(`${id}: letterSpacing rule gives ${tracking.value}, $value says ${value.letterSpacing.value}`);
      } else {
        const result = evaluateNumeric(rule, lookup, { type, unscaled });
        const literal = typeof value === 'number' ? value : value.value;
        if (result.value !== literal) problems.push(`${id}: rule gives ${result.value}, $value says ${literal}`);
      }
    } catch (error) {
      problems.push(`${id}: ${error.message}`);
    }
  }
  return problems;
}
