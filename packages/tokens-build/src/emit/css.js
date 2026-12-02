import { ruleDependencies } from '@tanrei/token-engine';
import { CONFIG } from '../config.js';
import { GENERATED_HEADER, cssColor, kebab, typeFamily } from '../pure.js';

const PREFIX = CONFIG.web.cssPrefix;
const varName = (path) => `${PREFIX}-${kebab(path)}`;
/** Each id's custom property, once worked out: a sheet names the same token in many declarations. */
const VAR_NAMES = new Map();
/** The custom property of a token id. A layer's own tokens keep their own prefix: `acme.comp.rating.gap` → `--acme-comp-rating-gap`. */
export const idToVar = (id) => {
  let name = VAR_NAMES.get(id);
  if (name === undefined) VAR_NAMES.set(id, (name = id.startsWith(`${CONFIG.namespace}.`) ? varName(id.split('.').slice(1)) : `--${kebab(id.split('.'))}`));
  return name;
};
const ref = (id) => `var(${idToVar(id)})`;

// Shape, borders, focus rings and shadows stay in px so they do not grow with text.
// Everything else scales with the root font size (200% text resize).
const PX_GROUPS = ['shape', 'border', 'stroke', 'focus', 'elevation', 'outline'];
function dimension(value, path) {
  if (value.unit !== 'px') return `${value.value}${value.unit}`;
  if (value.value === 0) return '0px';
  if (PX_GROUPS.some((g) => path.includes(g))) return `${value.value}px`;
  return `${+(value.value / 16).toFixed(4)}rem`;
}

const duration = (v) => `${v.value}${v.unit}`;
const bezier = (v) => `cubic-bezier(${v.join(', ')})`;
const fontFamily = (v) => v.map((f) => (/[\s]/.test(f) ? `"${f}"` : f)).join(', ');

// No elevation is an empty list of layers. `none` would be the obvious spelling, but an elevation token is
// composed into lists — `box-shadow: inset 0 0 0 1px …, var(--tanrei-sys-elevation-level0)`, and Tailwind's
// `--tw-shadow` — where `none` invalidates the whole declaration. One zero-sized transparent layer draws nothing
// and is valid alone and inside a list.
const NO_SHADOW = '0 0 0 0 transparent';
function shadow(token) {
  if (token.value.length === 0) return NO_SHADOW;
  return token.value
    .map((layer, i) => {
      const color = token.partialAlias?.[i]?.color ? ref(token.partialAlias[i].color) : cssColor(layer.color);
      const px = (d) => (d.value === 0 ? '0' : `${d.value}px`);
      return `${layer.inset ? 'inset ' : ''}${px(layer.offsetX)} ${px(layer.offsetY)} ${px(layer.blur)} ${px(layer.spread)} ${color}`;
    })
    .join(', ');
}

// Runtime dials: a `mul` rule is emitted as the same arithmetic in CSS, so overriding a
// `--tanrei-dial-*` property moves every derived token live. Rounding mirrors the build (0.25px, 1ms),
// which keeps build-time and runtime results identical at a 16px root. Tone mapping cannot run in CSS,
// so colors stay build-time values. A `sub` rule is the same subtraction, held at zero, so that an inner corner
// follows an outer one a product sets at runtime; both of its terms are already on the build's step. An `add` is
// `max(min, calc(of + by * times))`: a step a whole number of units from another value, so a ladder written from one
// height moves with it at runtime.
// A `mul` with `round` and `min` is `max(min, round(nearest, calc(of * by), round))`, the engine's order: rounded to
// the step, ties upward, then floored. A `pad` is `max(0px, round(nearest, calc(of + (height - height₁) / 2), 0.25px))`,
// where height₁ is the height's own expression with no `min` and the control height at least at its reference
// (`unscaledExpression`), so a padding follows a floor, a control height or a size unit set at runtime with its box; with a `by` (a padding a layer scaled), `of` is `of × by` on the 0.25px step; with a `max`,
// the whole is `min(max, …)`, the engine's ceiling applied last.
const zeroOf = (type) => (type === 'number' ? '0' : type === 'duration' ? '0ms' : '0px');
const refOf = (v) => ref(v.slice(1, -1));
function derivedExpression(rule, type, tokens, { read = refOf, unscaling = false } = {}) {
  if (rule?.fn === 'sub') return `max(${zeroOf(type)}, calc(${read(rule.of)} - ${read(rule.by)}))`;
  if (rule?.fn === 'add') {
    // `of + by × times`: a whole number of units lands on the build's step by itself; any other factor is rounded
    // to it as the engine rounds (0.25px, 1ms), ties upward.
    const times = rule.times ?? 1;
    const sum = times === 1 ? `calc(${read(rule.of)} + ${read(rule.by)})` : `calc(${read(rule.of)} + ${read(rule.by)} * ${times})`;
    const stepped = Number.isInteger(times) || type === 'number' ? sum : `round(nearest, ${sum}, ${type === 'duration' ? '1ms' : '0.25px'})`;
    return rule.min !== undefined && !unscaling ? `max(${read(rule.min)}, ${stepped})` : stepped;
  }
  if (rule?.fn === 'pad') {
    // The padding before its box moved: `of`, or `of × by` on the engine's 0.25px step.
    const of = rule.by === undefined || rule.by === 1 ? read(rule.of) : `round(nearest, calc(${read(rule.of)} * ${rule.by}), 0.25px)`;
    if (unscaling) return of;
    if (!tokens) throw new Error(`css: a "pad" rule is written over the height's own expression, and no tokens were given to read it from (${rule.height})`);
    const padding = `max(${zeroOf(type)}, round(nearest, calc(${of} + (${read(rule.height)} - ${unscaledExpression(rule.height.slice(1, -1), tokens)}) / 2), 0.25px))`;
    return rule.max === undefined ? padding : `min(${read(rule.max)}, ${padding})`;
  }
  if (!rule || rule.fn !== 'mul') return null;
  const of = read(rule.of);
  const min = rule.min !== undefined && !unscaling ? read(rule.min) : null;
  const floored = (expression) => (min ? `max(${min}, ${expression})` : expression);
  if (rule.by === 1 && rule.exp === undefined && rule.round === undefined) return floored(of);
  const exponent = typeof rule.exp === 'string' ? read(rule.exp) : rule.exp;
  const coefficient = rule.exp === undefined ? String(rule.by) : `pow(${rule.by}, ${exponent})`;
  const product = `calc(${[of, ...(rule.by === 1 && rule.exp === undefined ? [] : [coefficient])].join(' * ')})`;
  if (rule.round !== undefined) return floored(`round(nearest, ${product}, ${read(rule.round)})`);
  if (type === 'number') return floored(product);
  return floored(`round(nearest, ${product}, ${type === 'duration' ? '1ms' : '0.25px'})`);
}

/**
 * Whether a token's value depends on a `min`, a `pad` or a dial with a reference (the control height) anywhere below
 * it: what `pad` must unscale.
 */
function scales(id, tokens, seen = new Set()) {
  const token = tokens[id];
  if (!token || seen.has(id)) return false;
  seen.add(id);
  if (token.reference) return true;
  if (token.alias) return scales(token.alias, tokens, seen);
  const rule = token.derive;
  if (!rule || 'fixed' in rule || token.type === 'typography') return false;
  if (rule.fn === 'pad' || (rule.fn === 'mul' && rule.min !== undefined) || (rule.fn === 'add' && rule.min !== undefined)) return true;
  return ruleDependencies(rule).some((dep) => scales(dep, tokens, seen));
}

/** A token's expression with no `min` and every dial with a reference at it: `var()` where nothing below it scales. */
function unscaledExpression(id, tokens) {
  if (!scales(id, tokens)) return ref(id);
  const token = tokens[id];
  if (token.reference) return `max(${ref(id)}, ${dimension(token.reference, token.path)})`;
  if (token.alias) return unscaledExpression(token.alias, tokens);
  const written = derivedExpression(token.derive, token.type, tokens, { read: (v) => unscaledExpression(v.slice(1, -1), tokens), unscaling: true });
  if (!written) throw new Error(`css: ${id} follows a floor through a "${token.derive.fn}" rule, which CSS cannot write; a "pad" cannot measure its height from it`);
  return written;
}

// A computed color is emitted as the same computation over role variables, so it follows the scheme,
// the contrast level and a re-pointed palette by itself. color-mix(in srgb) interpolates premultiplied,
// exactly like the engine's mixColors, so build-time values and the browser agree.
function colorExpression(rule) {
  const amount = (v) => (typeof v === 'string' ? `calc(${ref(v.slice(1, -1))} * 100%)` : `${+(v * 100).toFixed(4)}%`);
  if (rule?.fn === 'mix') return `color-mix(in srgb, ${ref(rule.base.slice(1, -1))}, ${ref(rule.with.slice(1, -1))} ${amount(rule.amount)})`;
  if (rule?.fn === 'alpha') return `color-mix(in srgb, ${ref(rule.of.slice(1, -1))} ${amount(rule.amount)}, transparent)`;
  return null;
}

/**
 * One token → one or more `[name, value]` declarations. Exported for Theme Studio, which writes a dragged dial — and
 * the few declarations that follow it as literals — the way this emitter writes them, without emitting the sheet.
 * `tokens` (the model's, by id) is what a `pad` reads its height's rules from; nothing else needs it.
 */
export function declarations(token, tokens) {
  const name = idToVar(token.id);
  if (token.alias && token.type !== 'typography') return [[name, ref(token.alias)]];
  // A choice of kind reaches CSS as its NAME — `--tanrei-sys-behavior-pressed-feedback: ripple` — so
  // a stylesheet can ask `@container style(--tanrei-sys-behavior-pressed-feedback: ripple)` and a script can read the
  // computed value. The index never leaves the build.
  if (token.enum) {
    const chosen = token.enum.values?.[token.value];
    if (typeof chosen !== 'string') throw new Error(`css: ${token.id}: ${JSON.stringify(token.value)} is not an index into dev.tanrei.enum.values`);
    return [[name, chosen]];
  }
  const live = token.type !== 'typography' && derivedExpression(token.derive, token.type, tokens);
  if (live) return [[name, live]];
  switch (token.type) {
    case 'color':
      return [[name, colorExpression(token.derive) ?? cssColor(token.value)]];
    case 'dimension':
      return [[name, dimension(token.value, token.path)]];
    case 'duration':
      return [[name, duration(token.value)]];
    case 'cubicBezier':
      return [[name, bezier(token.value)]];
    case 'number':
    case 'fontWeight':
      return [[name, String(token.value)]];
    case 'fontFamily':
      return [[name, fontFamily(token.value)]];
    case 'shadow':
      return [[name, shadow(token)]];
    // A role reaches CSS as its longhands only, with no `font` composite: a custom property is resolved where it is
    // declared, so a composite declared on the root would be the root's whatever an element set below it, and a
    // product that set it would change nothing that reads the longhands where the text is drawn.
    case 'typography': {
      if (token.alias) {
        const target = idToVar(token.alias);
        return ['font-family', 'font-size', 'font-weight', 'font-weight-emphasized', 'letter-spacing', 'line-height'].map((p) => [
          `${name}-${p}`,
          `var(${target}-${p})`,
        ]);
      }
      const v = token.value;
      const family = token.partialAlias?.fontFamily ? ref(token.partialAlias.fontFamily) : fontFamily(v.fontFamily);
      const size = derivedExpression(token.derive?.fontSize, 'dimension', tokens) ?? `${+(v.fontSize.value / 16).toFixed(4)}rem`;
      // em keeps tracking proportional if a consumer overrides the size.
      const tracking = v.letterSpacing.value === 0 ? '0' : `${+(v.letterSpacing.value / v.fontSize.value).toFixed(4)}em`;
      // Emphasis is a weight step, not a role: `<role>-font-weight-emphasized` is the role's weight plus
      // its family's step, as one expression over the two properties, so a re-valued weight or step moves it live.
      const isRole = token.path[0] === 'sys' && token.path[1] === 'typescale';
      return [
        [`${name}-font-family`, family],
        [`${name}-font-size`, size],
        [`${name}-font-weight`, String(v.fontWeight)],
        ...(isRole ? [[`${name}-font-weight-emphasized`, `calc(var(${name}-font-weight) + var(${PREFIX}-sys-typescale-emphasis-${typeFamily(token.path[2])}))`]] : []),
        [`${name}-letter-spacing`, tracking],
        [`${name}-line-height`, String(v.lineHeight)],
      ];
    }
    default:
      throw new Error(`css: unsupported token type "${token.type}" (${token.id})`);
  }
}

// A pill: a radius of at least half the short side is clamped by the
// browser, so a superellipse could only change its exponent and would flatten the caps where Figma's construction draws
// a circle. CSS cannot tell a box its radius was clamped, but the build knows which shape tokens are the full step: every
// comp token whose alias chain reaches `sys.shape.corner.*` gets a companion `<name>-pill` — 1 when the chain passes
// through `corner.full`, else 0 — which the web's one corner rule reads to draw that box round whatever the smoothing.
// A corner derived by `sub` (one inside another, less the inset) is not the full step, and neither is a token that
// aliases one: 0. A `sub` that is no corner — a gap, the room a target needs beyond what a control draws — has no
// companion: only a `sub` whose operand is a shape (a corner inside another) is one.
const CORNER = `${CONFIG.namespace}.sys.shape.corner.`;
const FULL = `${CORNER}full`;
/** Whether a token is a corner: a step of sys.shape, or a token whose alias chain or `sub` reaches one. */
function isShape(id, tokens, seen = new Set()) {
  if (id.startsWith(`${CONFIG.namespace}.sys.shape.`)) return true;
  const token = tokens[id];
  if (!token || seen.has(id)) return false;
  seen.add(id);
  if (token.alias) return isShape(token.alias, tokens, seen);
  return token.derive?.fn === 'sub' && isShape(token.derive.of.slice(1, -1), tokens, seen);
}
function cornerCompanion(token, tokens) {
  if (token.path[0] !== 'comp' || token.type !== 'dimension') return [];
  const name = `${idToVar(token.id)}-pill`;
  const innerCorner = (t) => t?.derive?.fn === 'sub' && isShape(t.derive.of.slice(1, -1), tokens);
  if (innerCorner(token)) return [[name, '0']];
  if (!token.alias) return [];
  const chain = [];
  for (let id = token.alias; id && !chain.includes(id); id = tokens[id]?.alias) chain.push(id);
  if (chain.some((id) => innerCorner(tokens[id]))) return [[name, '0']];
  if (!chain.some((id) => id.startsWith(CORNER))) return [];
  return [[name, chain.includes(FULL) ? '1' : '0']];
}

// A ring drawn inside (SPB-26): an elevation's ring — the layer with no offset, no blur and a positive spread — is cast
// outside the box, where two shapes a narrow gap apart meet through it. CSS cannot rewrite one layer of a shadow held in
// a custom property, so every shadow token gets a companion `<name>-inset-ring`: the same layers with that ring as an
// inset layer. An alias's companion reads its target's, so both follow a re-valued step live. The companion follows the
// token files: a product that overrides the plain custom property by hand must override its companion with it
// (packages/web/IMPLEMENTATION.md, "Elevation"), or a component that reads the companion keeps drawing the old value.
const isRing = (layer) => !layer.inset && layer.offsetX.value === 0 && layer.offsetY.value === 0 && layer.blur.value === 0 && layer.spread.value > 0;
function insetRingCompanion(token) {
  if (token.type !== 'shadow') return [];
  const name = `${idToVar(token.id)}-inset-ring`;
  if (token.alias) return [[name, `var(${idToVar(token.alias)}-inset-ring)`]];
  return [[name, shadow({ ...token, value: token.value.map((layer) => (isRing(layer) ? { ...layer, inset: true } : layer)) })]];
}

const unavailableValue = ({ components, variants }) =>
  JSON.stringify([...components, ...Object.entries(variants).flatMap(([component, values]) => values.map((v) => `${component}:${v}`))].join(' '));

/** What lives in a layer the system does not extend: `component=layer`, space-separated, in one string. */
const outsideValue = (outside) => JSON.stringify(Object.entries(outside).map(([component, layer]) => `${component}=${layer}`).join(' '));

/** What the system uses instead: `component=replacement,replacement`, space-separated, in one string. */
const replacementValue = (replacements) => JSON.stringify(Object.entries(replacements).map(([entry, uses]) => `${entry}=${uses.join(',')}`).join(' '));

/**
 * The custom properties a sheet keeps for `used`: each one named, and each one a kept value reads, to the end — so that
 * the sheet, applied where nothing else declares its tokens, resolves every value it holds.
 * @param {Iterable<string>} used
 * @param {[string, string][][]} rules
 */
function kept(used, rules) {
  const reads = new Map();
  for (const decls of rules) {
    for (const [name, value] of decls) {
      if (!name.startsWith('--')) continue;
      const names = reads.get(name) ?? new Set();
      for (const [, read] of String(value).matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)) names.add(read);
      reads.set(name, names);
    }
  }
  const keep = new Set();
  const visit = (name) => {
    if (keep.has(name)) return;
    keep.add(name);
    for (const read of reads.get(name) ?? []) visit(read);
  };
  for (const name of used) visit(name);
  return keep;
}

const block = (selector, decls, indent = '') =>
  `${indent}${selector} {\n${decls.map(([n, v]) => `${indent}  ${n}: ${v};`).join('\n')}\n${indent}}`;

function colorValue(token) {
  return token.alias ? ref(token.alias) : cssColor(token.value);
}

const pair = (light, dark) => (light === dark ? light : `light-dark(${light}, ${dark})`);

/**
 * The colours a sheet's contrast blocks are written from: every role and every per-scheme component color, at a level.
 * @returns {{ perScheme: string[], componentLevel: (suffix: string) => string[][], level: (suffix: string) => string[][], standard: string[][], roles: string[] }}
 */
function contrastLevels(model) {
  // A component color is normally ONE declaration for all six schemes: an alias or a computation over role variables,
  // which follow the scheme by themselves. Two rules are decided per scheme at build time — `tone` and `contrast-pick`
  // (IR paint kind 'scheme') — and their result is delivered exactly as a role's is: `light-dark()` in the base
  // block, and the contrast blocks re-declare it where a level changes it. Whatever aliases or mixes such a token
  // reads it through var(), so it follows too.
  const inScheme = (id, scheme) => declarations(model.componentColors?.[scheme]?.[id] ?? model.tokens[id])[0][1];
  const perScheme = model.partial
    ? []
    : Object.keys(model.componentColors?.light ?? {}).filter((id) => {
        const light = inScheme(id, 'light');
        return model.schemes.some((scheme) => inScheme(id, scheme) !== light);
      });
  const componentLevel = (suffix) => perScheme.map((id) => [idToVar(id), pair(inScheme(id, `light${suffix}`), inScheme(id, `dark${suffix}`))]);
  const roles = Object.keys(model.colors.light);
  const level = (suffix) => [
    ...roles.map((role) => [
      `${PREFIX}-sys-color-${role}`,
      pair(colorValue(model.colors[`light${suffix}`][role]), colorValue(model.colors[`dark${suffix}`][role])),
    ]),
    ...componentLevel(suffix),
  ];
  return { perScheme, componentLevel, level, standard: level(''), roles };
}

/** The names of the declarations of a level that differ from the standard level's. */
function changedAt(standard, decls) {
  const was = new Map(standard);
  return new Set(decls.filter(([name, value]) => was.get(name) !== value).map(([name]) => name));
}

/**
 * The custom properties the contrast blocks of a system's root sheet declare: what its medium or its high level changes.
 * The default system's (`tokens.css`) are what every system scope restates (`emitCss`'s `defaultModel`).
 * @returns {string[]}
 */
export function contrastProperties(model) {
  let names = CONTRAST_PROPERTIES.get(model);
  if (!names) {
    const { standard, level } = contrastLevels(model);
    names = [...new Set([...changedAt(standard, level('-medium')), ...changedAt(standard, level('-high'))])].sort();
    CONTRAST_PROPERTIES.set(model, names);
  }
  return names;
}
/** Worked out once per model: every scoped sheet a build writes restates the same default model's. */
const CONTRAST_PROPERTIES = new WeakMap();

/**
 * @param {{ scope?: string, unavailable?: { components: string[], variants: Record<string, string[]> }, outside?: Record<string, string>, replacements?: Record<string, string[]>, used?: Iterable<string>, defaultModel?: object, restate?: Iterable<string> }} [options]
 *   `scope` = a system id: the sheet then applies inside `[data-tanrei-system="<id>"]` instead of `:root`, so several
 *   systems can coexist on one page. `defaultModel` = the model of the default system, whose sheet (`tokens.css`) the
 *   scope is drawn under: the scope's contrast blocks then restate every custom property the default system's contrast
 *   blocks declare (`contrastProperties(defaultModel)`; or the names in `restate`), whether the system's own level
 *   changes it or not. A product's root that names the system is drawn with `tokens.css` too, whose rule for a level
 *   (`:root:not([data-tanrei-contrast])` under `prefers-contrast: more` weighs two attributes, as much as the scope's
 *   rule and more than its base block) sets the default system's colour wherever the scope's rule for that level is
 *   silent. Without either, a scope's contrast blocks declare what its own levels change, and nothing more: a sheet a
 *   product ships is written with it (the build, `tanrei build`, Theme Studio). `unavailable` = what the system does not ship, declared as one string
 *   property (`component` or `component:variant`, space-separated) that a component reads to warn in development. It is
 *   declared even when empty, so a preset's empty list overrides the default system's inherited one. `outside` = the
 *   components that live in a layer the system does not extend (component → that layer), declared the same way: the
 *   system's sheet has no tokens for them, and a component used there says so. `replacements` = what the system uses
 *   instead of a component it does not have (component → components, the manifest's `insteadUse`), declared the same
 *   way, so that the report names them. `used` = the custom properties a page reads from this sheet: the sheet then
 *   declares only those and every custom property their values read (`var()`, followed to the end), and leaves out a
 *   rule that is left with nothing. Off by default: without it the sheet declares every token. A declaration that is
 *   not a custom property (`color-scheme`) is kept either way.
 */
export function emitCss(model, { scope, unavailable, outside, replacements, used, defaultModel, restate } = {}) {
  const NS = CONFIG.namespace;
  const S = scope ? `[data-${NS}-system="${scope}"]` : ':root';
  const { perScheme, componentLevel, level, standard, roles } = contrastLevels(model);

  const base = [];
  for (const token of Object.values(model.tokens)) {
    if (token.path[0] === 'sys' && token.path[1] === 'color') continue;
    if (perScheme.includes(token.id)) base.push(componentLevel('').find(([name]) => name === idToVar(token.id)));
    else base.push(...declarations(token, model.tokens), ...cornerCompanion(token, model.tokens), ...insetRingCompanion(token));
  }

  // The base block holds the standard level of a per-scheme component color already (in token order). A root sheet's
  // contrast block declares what its level changes. A system scope's declares that and every property the default
  // system's contrast blocks declare: at the scope's own level where its colour follows the level, and as its base
  // block writes it where it does not (an alias, or a mix over roles, which reaches the level through var()). A
  // property the scope has no token for is left to the sheet around it.
  const restated = new Set(scope ? (restate ?? (defaultModel ? contrastProperties(defaultModel) : [])) : []);
  const inBase = new Map(base);
  const atLevel = (suffix) => {
    const decls = level(suffix);
    const changed = changedAt(standard, decls);
    const named = new Set(decls.map(([name]) => name));
    return [
      ...decls.filter(([name]) => changed.has(name) || restated.has(name)),
      ...[...restated].filter((name) => !named.has(name) && inBase.has(name)).map((name) => [name, inBase.get(name)]),
    ];
  };
  const medium = atLevel('-medium');
  const high = atLevel('-high');

  const attr = (k, v) => `[data-${NS}-${k}="${v}"]`;
  // A system scope takes a contrast set on itself, inside itself, or — unless it says otherwise — around itself
  // (a page-wide contrast switch on <html> must reach a preset mounted further down).
  const scoped = (level) => [`${S}${attr('contrast', level)}`, `${S} ${attr('contrast', level)}`, `${attr('contrast', level)} ${S}:not([data-${NS}-contrast])`].join(', ');
  // The page's colour scheme is declared once, on the root: both themes, following the OS until data-${NS}-theme forces
  // one. A system scope declares none, so it inherits the scheme around it — a preset placed under a forced theme
  // draws in that theme, as any other subtree does — and a subtree switches it with data-${NS}-theme.
  const own = [
    ...(scope ? [] : [['color-scheme', 'light dark']]),
    ...(unavailable ? [[`${PREFIX}-unavailable`, unavailableValue(unavailable)]] : []),
    ...(outside ? [[`${PREFIX}-unavailable-layer`, outsideValue(outside)]] : []),
    ...(replacements ? [[`${PREFIX}-unavailable-replacement`, replacementValue(replacements)]] : []),
  ];
  // Motion is reduced where the person asks their system for it (prefers-reduced-motion), or where the product reduces
  // it from inside the app (data-${NS}-motion="reduce" on the root): either way the root says `${PREFIX}-motion: reduce`,
  // and a component's reduced form answers that one inherited value with a style container query (MOT-6,
  // docs/architecture/motion.md). Only the root sheet declares it, as it declares the colour scheme: a system scope
  // inherits it. There is no value that turns motion back on against the person's setting. A style query reads it and
  // no var() does, so no token's value asks for it: a sheet pruned to `used` has it only where `used` names it.
  const motion = scope
    ? []
    : [
        `  /* Motion follows prefers-reduced-motion; reduce it from inside the app with data-${NS}-motion="reduce" on the root. */`,
        '  @media (prefers-reduced-motion: reduce) {',
        block(':root', [[`${PREFIX}-motion`, 'reduce']], '    '),
        '  }',
        block(`:root${attr('motion', 'reduce')}`, [[`${PREFIX}-motion`, 'reduce']], '  '),
      ];
  // `used`: what is kept of each rule, and a rule left with nothing is not written.
  const keep = used ? kept(used, [own, base, standard, medium, high]) : null;
  const only = (decls) => (keep ? decls.filter(([name]) => !name.startsWith('--') || keep.has(name)) : decls);
  const rule = (selector, decls, indent) => (only(decls).length ? [block(selector, only(decls), indent)] : []);
  if (keep) {
    return [
      `/* ${GENERATED_HEADER.join(' ')} */`,
      `@layer ${NS}.tokens {`,
      ...rule(S, own, '  '),
      ...rule(scope ? `${S}, ${S} [data-${NS}-contrast]` : `:root, [data-${NS}-contrast]`, [...base, ...standard.slice(0, roles.length)], '  '),
      block(attr('theme', 'light'), [['color-scheme', 'light']], '  '),
      block(attr('theme', 'dark'), [['color-scheme', 'dark']], '  '),
      ...(only(high).length ? ['  @media (prefers-contrast: more) {', block(`${S}:not([data-${NS}-contrast])`, only(high), '    '), '  }'] : []),
      ...rule(scope ? scoped('medium') : attr('contrast', 'medium'), medium, '  '),
      ...rule(scope ? scoped('high') : attr('contrast', 'high'), high, '  '),
      // Kept, as every custom property is, only where it is asked for: a pruned sheet stands on the root sheet.
      ...(keep.has(`${PREFIX}-motion`) ? motion : []),
      '}',
      '',
    ].join('\n');
  }
  return [
    `/* ${GENERATED_HEADER.join(' ')} */`,
    `@layer ${NS}.tokens {`,
    // Custom properties resolve their var() references where they are declared. Declaring the whole
    // set again on a contrast scope makes component tokens pick up that scope's system colors, so
    // data-${NS}-contrast works on a subtree and not only on <html>.
    ...own.length ? [block(S, own, '  ')] : [],
    block(scope ? `${S}, ${S} [data-${NS}-contrast]` : `:root, [data-${NS}-contrast]`, [...base, ...standard.slice(0, roles.length)], '  '),
    '',
    `  /* Theme follows the OS by default; force it per subtree with data-${NS}-theme. */`,
    block(attr('theme', 'light'), [['color-scheme', 'light']], '  '),
    block(attr('theme', 'dark'), [['color-scheme', 'dark']], '  '),
    '',
    `  /* Contrast follows prefers-contrast by default; force it with data-${NS}-contrast. */`,
    '  @media (prefers-contrast: more) {',
    block(`${S}:not([data-${NS}-contrast])`, high, '    '),
    '  }',
    block(scope ? scoped('medium') : attr('contrast', 'medium'), medium, '  '),
    block(scope ? scoped('high') : attr('contrast', 'high'), high, '  '),
    ...(motion.length ? ['', ...motion] : []),
    '}',
    '',
  ].join('\n');
}
