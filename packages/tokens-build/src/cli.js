#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { emitCss } from './emit/css.js';
import { brandFiles } from './emit/brand.js';
import { emitFigmaPlan } from './emit/figma.js';
import { fidelityMaps, loadFidelityMap, measureFidelity } from './fidelity.js';
import { dartSystemNames, emitDart } from './emit/dart.js';
import { KOTLIN_PACKAGE, emitKotlin } from './emit/kotlin.js';
import { emitSwift } from './emit/swift.js';
import { emitTs } from './emit/ts.js';
import { resolvedDocument } from './emit/resolved.js';
import { checkGuidance, checkSources } from '@tanrei/token-engine';
import { DEFAULT_SYSTEM, ROOT_SYSTEM, buildBundle, heldComponents, layerChain, listSystems, outsideStandIns, shippedLayerProblems, shippedSystems, writeBundle } from './bundle.js';
import { nativeChain, sheetAvailability } from './layers.js';
import { emitIconSetsTs, iconSetFor, loadIconSets, validateIconSets } from './icon-sets.js';
import { PRESET_CRITERIA_NOTE, auditInvariants, checkedLine, defaultAccessibilityReport, isCriterionFinding, presetAccessibilityReport } from './invariants.js';
import { buildIR } from './ir.js';
import { CONFIG, GENERATED_HEADER, REPO_ROOT, TOKENS_DIR, buildModel, buildModelFromBundle, deprecatedInSources, lintValues } from './model.js';
import { readBundle } from './reader.js';
import { generateSchemeFiles, loadDefaultSystem, loadSystem } from './scheme.js';

function write(relative, content) {
  const file = path.join(REPO_ROOT, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  fs.writeFileSync(file, text);
  return true;
}

function generateSchemes() {
  const system = loadDefaultSystem(REPO_ROOT);
  const written = [];
  for (const [name, doc] of Object.entries(generateSchemeFiles(system, REPO_ROOT))) {
    const rel = `tokens/generated/${name}`;
    write(rel, doc);
    written.push(rel);
  }
  return written;
}

/** Resolved, alias-free DTCG per scheme — the hand-off format for Figma, Penpot and other design tools. */
function designToolExports(model, dir = 'design/tokens') {
  return Object.fromEntries(model.schemes.map((scheme) => [`${dir}/${CONFIG.namespace}.${scheme}.tokens.json`, resolvedDocument(model, scheme)]));
}

/** Every hand-authored DTCG source the resolver names (generated documents are the engine's own output). */
function sourceDocuments() {
  const resolver = JSON.parse(fs.readFileSync(path.join(TOKENS_DIR, `${CONFIG.namespace}.resolver.json`), 'utf8'));
  return Object.values(resolver.sets)
    .flatMap((set) => set.sources.map((s) => s.$ref))
    .filter((ref) => !ref.startsWith('generated/'))
    .map((ref) => JSON.parse(fs.readFileSync(path.join(TOKENS_DIR, ref), 'utf8')));
}

/** Every hand-authored JSON file under tokens/ (not its generated outputs, the lock or the schemas), by repository path. */
function handAuthoredTokenFiles() {
  const skip = new Set(['generated', 'schema', 'vocabulary.lock.json']);
  const files = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.json')) files[path.relative(REPO_ROOT, file)] = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  };
  walk(TOKENS_DIR);
  return files;
}

function failOn(title, failures) {
  if (!failures.length) return;
  console.error(`✖ ${failures.length} ${title}:\n${failures.map((f) => `  - ${f}`).join('\n')}`);
  process.exit(1);
}

const byId = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * id + type of every token: vocabulary cannot change without a diff in this one file. No total is written: it is
 * Object.keys(tokens).length, and a total on a fixed line would make every two pull requests that add a token conflict.
 * `layers` holds, per layer, the vocabulary of the components that live in it — an id that moves from the core to a
 * layer moves from `tokens` to that layer's list, still guarded against a rename or a new type.
 */
function vocabularyLock(model, layers) {
  const tokens = Object.values(model.tokens).map((t) => [t.id, t.type]).sort(byId);
  return {
    $comment: 'Generated. The vocabulary of the default system, and under "layers" the vocabulary of the components that live in a layer. A change here is a vocabulary change: it needs the one-product test and maintainer review.',
    tokens: Object.fromEntries(tokens),
    layers: Object.fromEntries(Object.entries(layers).sort(byId).map(([id, entries]) => [id, Object.fromEntries(entries.sort(byId))])),
  };
}

const readLayer = (id) => loadSystem(REPO_ROOT, id);

/** Where each component that lives in a layer lives: component → layer id. */
const held = () => heldComponents(listSystems(REPO_ROOT), readLayer);
const standIns = () => outsideStandIns(listSystems(REPO_ROOT), readLayer);

/** The model of a system's native outputs (`nativeChain`, layers.js): the system's own when nothing lives outside it. */
async function nativeModel(id, model) {
  const chain = layerChain(id, readLayer);
  const native = nativeChain(chain, held());
  if (native === chain) return model;
  const { files } = buildBundle(REPO_ROOT, native);
  return buildModelFromBundle(files, id, readBundle(files, id));
}

const checkLayers = () => shippedLayerProblems(REPO_ROOT, readLayer);

/** The systems built from their own bundle: every shipped one but the default, which is the documents in tokens/. */
const presetIds = () => shippedSystems(REPO_ROOT).filter((id) => id !== DEFAULT_SYSTEM);

// Every system but the default ships in the gallery packages, not in the core ones: a product on the default system
// installs none of their values. On the web, each one's stylesheet (and the root's, drawn to compare); in React Native,
// each one's values, which import the core package as a product's do.
/** A system's stylesheet other than the default's, in the web gallery package. */
const gallerySheet = (id) => `packages/web-gallery/src/generated/systems/${id}.css`;
const REACT_NATIVE_GENERATED = 'packages/react-native/src/generated/';
const REACT_NATIVE_GALLERY_GENERATED = 'packages/react-native-gallery/src/generated/';
/** A preset's React Native values, written into the gallery package and importing the core package by its name. */
function galleryTs(ir) {
  return Object.fromEntries(
    Object.entries(emitTs(ir, { vocabulary: false, external: true })).map(([file, text]) => {
      if (!file.startsWith(REACT_NATIVE_GENERATED)) throw new Error(`emitTs wrote ${file}, outside ${REACT_NATIVE_GENERATED}`);
      return [REACT_NATIVE_GALLERY_GENERATED + file.slice(REACT_NATIVE_GENERATED.length), text];
    }),
  );
}

/**
 * Every shipped system other than the default gets its own bundle and outputs. These are the imitation presets: Tanrei's
 * accessibility criteria do not apply to them in any contrast scheme, so their contrast
 * measurements are information — printed, written to a11y-report.json and named in each artifact's header, never called
 * warnings. A structural or functional failure fails the build here as it does for the root system (point 3).
 */
// React Native and Flutter value a system with exactly the components it has (`ir`, its own): the vocabulary types a
// component that lives in a layer as optional. SwiftUI and Compose still type it as required, and value it in every
// system from the system's own tokens (`nativeIr`, `nativeChain`).
function nativeSystemFiles(ir, nativeIr, banner) {
  const dart = dartSystemNames(ir.system);
  const files = {
    // `import 'package:tanrei/systems/<id>.dart'` — the preset's public entry point on Flutter.
    [`packages/flutter/lib/systems/${dart.file.replace('_system.g.dart', '.dart')}`]: `${GENERATED_HEADER.map((l) => `// ${l}`).join('\n')}\n/// The "${ir.system}" design system: \`${dart.constant}\`.\nlibrary;\n\nexport '../src/generated/${dart.file}';\n`,
    ...galleryTs(ir), ...emitSwift(nativeIr, { vocabulary: false }), ...emitKotlin(nativeIr, { vocabulary: false }), ...emitDart(ir, { vocabulary: false }) };
  return Object.fromEntries(Object.entries(files).map(([file, text]) => [file, banner.replace('/* ', '// ').replace(' */', '') + text]));
}

/**
 * The icon set a system draws, by its icon family. A system whose family has no icon-set file mirrors
 * no glyph by itself: a warning, never an error — a layer may have no directional glyph at all.
 */
function iconSetOf(ir, sets) {
  const families = ir.iconFamilies?.unselected?.families;
  const set = iconSetFor(sets, families);
  if (!set) console.warn(`⚠ system "${ir.system}": no tokens/icon-sets/*.icon-set.json describes its icon family "${families?.[0] ?? '(none)'}" — no glyph is mirrored in right-to-left by itself`);
  return set?.id ?? null;
}

/**
 * The root layer built as a system of its own: the grey starting point every system extends. It is no shipped system —
 * no bundle, no components manifest, no native constant, offered nowhere a system is chosen — but its stylesheet is
 * written, scoped like a preset's, so that it can be drawn and compared. Its accessibility is held as the default
 * system's is: any finding fails the build.
 */
async function rootSystem() {
  const chain = layerChain(ROOT_SYSTEM, readLayer);
  const { files } = buildBundle(REPO_ROOT, chain);
  const reader = readBundle(files, ROOT_SYSTEM);
  await lintValues(reader.tokens());
  const model = await buildModelFromBundle(files, ROOT_SYSTEM, reader);
  const { failures, checked } = auditInvariants(model);
  failOn(`token invariant violation(s) in the root system "${ROOT_SYSTEM}", which is held to them as the default system is`, failures);
  return { chain, model, checked };
}

async function generateSystems(outputs, iconSets, systemIconSets, lockLayers, defaultModel) {
  for (const id of presetIds()) {
    const { files } = buildBundle(REPO_ROOT, layerChain(id, readLayer));
    const bundleDir = `tokens/generated/${id}`;
    outputs.push(...writeBundle(bundleDir, files, write));
    // Read from memory: what was just written is these documents (`test/resolve.test.js` holds the two readings equal).
    const reader = readBundle(files, id);
    await lintValues(reader.tokens());
    const model = await buildModelFromBundle(files, id, reader);
    const { failures: findings, checked } = auditInvariants(model);
    failOn(`structural/functional invariant violation(s) in system "${id}" — these fail in every system`, findings.filter((f) => !isCriterionFinding(f)));
    const measurements = findings.filter(isCriterionFinding);
    if (measurements.length) console.log(`ℹ system "${id}": ${measurements.length} contrast measurement(s) below Tanrei's thresholds, recorded as information — ${PRESET_CRITERIA_NOTE}`);
    const native = await nativeModel(id, model);
    const banner = measurements.length ? `/* ${measurements.length} contrast measurement(s) below Tanrei's thresholds in system "${id}", which do not apply to an imitation preset. See tokens/generated/${id}/a11y-report.json */\n` : '';
    const ir = buildIR(model);
    systemIconSets[id] = iconSetOf(ir, iconSets);
    // The vocabulary of the components that live in this layer, for the lock: their ids as the layer's own model has them.
    const own = [...held()].filter(([, layer]) => layer === id).map(([component]) => `${CONFIG.namespace}.comp.${component}.`);
    if (own.length) lockLayers[id] = Object.values(model.tokens).filter((t) => own.some((prefix) => t.id.startsWith(prefix))).map((t) => [t.id, t.type]);
    const targets = {
      [`${bundleDir}/a11y-report.json`]: presetAccessibilityReport(id, measurements, checked),
      // Exactness, measured against the published system this preset reproduces.
      ...(fidelityMaps(REPO_ROOT).includes(id) ? { [`${bundleDir}/fidelity.json`]: measureFidelity(model, loadFidelityMap(id)) } : {}),
      [gallerySheet(id)]: banner + emitCss(model, { scope: id, defaultModel, ...sheetAvailability(layerChain(id, readLayer), held(), standIns()) }),
      ...designToolExports(model, `design/tokens/${id}`),
      // Native values of the preset, next to the default system's: same vocabulary types, one more value.
      // Opt-in by reference — an app that never names the constant does not carry it.
      ...nativeSystemFiles(ir, native === model ? ir : buildIR(native), banner),
    };
    for (const [rel, content] of Object.entries(targets)) { write(rel, content); outputs.push(rel); }
    console.log(`✔ system "${id}": ${Object.keys(model.tokens).length} tokens, ${measurements.length} contrast measurement(s) that do not apply; ${checkedLine(checked)}`);
  }
}

async function generate() {
  failOn('source token problem(s)', [...checkSources(sourceDocuments()), ...checkGuidance(sourceDocuments()), ...deprecatedInSources(handAuthoredTokenFiles())]);
  failOn('system layer problem(s)', checkLayers());
  failOn('icon set problem(s)', validateIconSets(REPO_ROOT));
  const iconSets = loadIconSets(REPO_ROOT);
  const outputs = generateSchemes();
  const model = await buildModel();
  const { failures, checked } = auditInvariants(model);
  if (failures.length) {
    console.error(`✖ ${failures.length} token invariant violation(s):\n${failures.map((f) => `  - ${f}`).join('\n')}`);
    process.exit(1);
  }
  const ir = buildIR(model);
  const nativeIr = buildIR(await nativeModel(DEFAULT_SYSTEM, model));
  // An emitter returns either one file's text (written to the default path) or a map of
  // repo-relative paths → text, when a platform splits its output (vocabulary types + system values).
  const platform = (defaultPath, output) => (typeof output === 'string' ? { [defaultPath]: output } : output);
  const targets = {
    'packages/web/src/generated/tokens.css': emitCss(model, sheetAvailability(layerChain(DEFAULT_SYSTEM, readLayer), held(), standIns())),
    // React Native and Flutter: the default system's own values, typed by a vocabulary written from `nativeIr` (which
    // has every component) in which a component that lives in a layer is optional.
    ...platform('packages/react-native/src/generated/tokens.ts', emitTs(ir, { vocabularyIr: nativeIr, layerComponents: held() })),
    ...platform('packages/swiftui/Sources/Tanrei/Generated/TanreiTokens.swift', emitSwift(nativeIr)),
    ...platform(`packages/compose/tanrei/src/main/kotlin/${KOTLIN_PACKAGE.replaceAll('.', '/')}/TanreiTokens.kt`, emitKotlin(nativeIr)),
    ...platform('packages/flutter/lib/src/generated/tokens.g.dart', emitDart(ir, { vocabularyIr: nativeIr, layerComponents: held() })),
    ...designToolExports(model),
    // The brand marks painted in each scheme's on-surface, and the favicon that follows the reader's scheme.
    ...brandFiles(REPO_ROOT, model.colors),
    // What the build checked: the number of contrast pairs per scheme, which the documentation and talks quote.
    'tokens/generated/a11y-report.json': defaultAccessibilityReport(DEFAULT_SYSTEM, checked),
  };
  for (const [rel, content] of Object.entries(targets)) {
    write(rel, content);
    outputs.push(rel);
  }
  const root = await rootSystem();
  const rootSheet = gallerySheet(ROOT_SYSTEM);
  write(rootSheet, emitCss(root.model, { scope: ROOT_SYSTEM, defaultModel: model, ...sheetAvailability(root.chain, held(), standIns()) }));
  outputs.push(rootSheet);
  console.log(`✔ root system "${ROOT_SYSTEM}": ${Object.keys(root.model.tokens).length} tokens, all invariants hold — ${checkedLine(root.checked)}`);
  const systemIconSets = { [DEFAULT_SYSTEM]: iconSetOf(ir, iconSets) };
  const lockLayers = {};
  await generateSystems(outputs, iconSets, systemIconSets, lockLayers, model);
  write('tokens/vocabulary.lock.json', vocabularyLock(model, lockLayers));
  outputs.push('tokens/vocabulary.lock.json');
  // The mirrored glyph names of each icon set, and the set of each system: read by the web's icon helper.
  write('packages/web/src/generated/icon-sets.ts', emitIconSetsTs(iconSets, systemIconSets));
  outputs.push('packages/web/src/generated/icon-sets.ts');
  // A file this build used to produce and no longer does (a platform renamed or split its output) is
  // stale generated code: remove it, so nothing keeps compiling against tokens that no longer exist.
  const manifestPath = path.join(REPO_ROOT, 'packages/tokens-build/generated-manifest.json');
  const previous = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')).files : [];
  for (const rel of previous.filter((f) => !outputs.includes(f))) {
    const file = path.join(REPO_ROOT, rel);
    if (fs.existsSync(file)) {
      fs.rmSync(file);
      console.log(`  removed stale generated file ${rel}`);
    }
  }
  // The drift check and the edit-guard hook both read this list.
  write('packages/tokens-build/generated-manifest.json', { files: outputs.sort() });
  console.log(`✔ tokens: ${Object.keys(model.tokens).length} tokens × ${model.schemes.length} schemes → ${outputs.length} files; ${checkedLine(checked)}`);
}

async function validate() {
  failOn('source token problem(s)', [...checkSources(sourceDocuments()), ...checkGuidance(sourceDocuments()), ...deprecatedInSources(handAuthoredTokenFiles())]);
  failOn('system layer problem(s)', checkLayers());
  failOn('icon set problem(s)', validateIconSets(REPO_ROOT));
  generateSchemes();
  const model = await buildModel(); // Refuses an alias that leads nowhere, in a circle or to another type (reader.js), and a value that is not well-formed (the token lint).
  const { failures, checked } = auditInvariants(model);
  if (failures.length) {
    console.error(`✖ ${failures.length} token invariant violation(s):\n${failures.map((f) => `  - ${f}`).join('\n')}`);
    process.exit(1);
  }
  const root = await rootSystem();
  console.log(`✔ root system "${ROOT_SYSTEM}" valid: all invariants hold — ${checkedLine(root.checked)}`);
  const iconSets = loadIconSets(REPO_ROOT);
  iconSetOf(buildIR(model), iconSets);
  for (const id of presetIds()) {
    // Read from the layer alone, without building the system: enough to say whether its icon family has a file.
    const family = [...layerChain(id, readLayer)].reverse().map((layer) => layer.tokens?.[`${CONFIG.namespace}.sys.icon.family.unselected`]?.$value ?? layer.tokens?.[`${CONFIG.namespace}.ref.typeface.icon`]?.$value).find(Array.isArray);
    if (family && !iconSetFor(iconSets, family)) console.warn(`⚠ system "${id}": no tokens/icon-sets/*.icon-set.json describes its icon family "${family[0]}" — no glyph is mirrored in right-to-left by itself`);
  }
  console.log(`✔ icon sets valid: ${iconSets.map(({ doc }) => `${doc.id} (${doc.mirrored.length} mirrored)`).join(', ')}`);
  console.log(`✔ tokens valid: ${Object.keys(model.tokens).length} tokens, ${model.schemes.length} schemes, all contrast invariants hold — ${checkedLine(checked)}`);
}

/**
 * A Figma sync plan per design system (`<dir>/<id>.json`, emit/figma.js). Not part of `generate`: a plan is only of
 * use to whoever applies it to a Figma file, so it is written where that person asks, and the repository holds none.
 */
async function figmaPlans(dir) {
  if (!dir) {
    console.error('usage: tokens-build figma-plans <dir>');
    process.exit(2);
  }
  const out = path.resolve(process.env.INIT_CWD ?? process.cwd(), dir);
  generateSchemes();
  const plans = { [DEFAULT_SYSTEM]: emitFigmaPlan(await buildModel()) };
  for (const id of presetIds()) {
    const { files } = buildBundle(REPO_ROOT, layerChain(id, readLayer));
    plans[id] = emitFigmaPlan(await buildModelFromBundle(files, id, readBundle(files, id)));
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [id, plan] of Object.entries(plans)) fs.writeFileSync(path.join(out, `${id}.json`), `${JSON.stringify(plan, null, 2)}\n`);
  console.log(`✔ figma plans: ${Object.keys(plans).join(', ')} → ${path.relative(REPO_ROOT, out) || '.'}`);
}

const command = process.argv[2];
if (command === 'generate') await generate();
else if (command === 'validate') await validate();
else if (command === 'figma-plans') await figmaPlans(process.argv[3]);
else {
  console.error('usage: tokens-build <generate|validate|figma-plans <dir>>');
  process.exit(2);
}
