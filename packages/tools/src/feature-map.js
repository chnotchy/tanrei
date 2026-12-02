// `feature-map <component> [--json]`: what an agent needs to work on one component, in a few kilobytes, so it reads
// the parts of the long files that concern it and nothing else.
//
// Everything is derived — from the spec (`specs/<component>.spec.json`), the web package's custom elements manifest,
// the component's token document, the file layout of `conventions.js` and the headings of the packages' long
// Markdown files. Nothing is written per component, so the map can never be out of date with what it reads.
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG, PLATFORMS, REPO_ROOT, loadSpecs } from './conventions.js';

/** The size the printed map is held to: what an agent reads before deciding which file to open. */
export const FEATURE_MAP_CAP = 8192;

/** The Markdown files whose sections the map points into, in each package that has them. */
const DOC_NAMES = ['IMPLEMENTATION.md', 'AGENTS.md', 'README.md'];
/** The node test files searched for the component's names: each package's `test/` directory. */
const NODE_TEST = /\.test\.(?:mjs|js)$/;

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clip = (text, width) => (text.length <= width ? text : `${text.slice(0, Math.max(0, width - 1)).trimEnd()}…`);
const rel = (root, file) => path.relative(root, file).split(path.sep).join('/');

/** A word of the spec's vocabulary, found where it stands alone: not inside a token path or a longer name. */
function wordPattern(term) {
  // A kebab-case term is also written with spaces in prose ("checkbox-item" is "a checkbox item").
  const spelled = escape(term).replaceAll('-', '[- ]');
  return new RegExp(`(?<![\\w.-])${spelled}(?![\\w-])`);
}

/**
 * The topic of each requirement: the first word of the spec's own vocabulary its condition names — a prop, an event,
 * an item kind, a slot, a part of the anatomy, or a key of the keyboard table. A requirement without a condition
 * ("THE menu SHALL …") is placed by its response. A longer term that starts where a shorter one does wins ("checkbox
 * item" over "item"), and an item kind followed by one of its own props is that prop ("an item's disabled").
 */
function topicOf(text, terms, keys) {
  const [condition, response = ''] = text.split(/\bSHALL\b/);
  for (const part of [condition, response.slice(0, 240)]) {
    let best = null;
    for (const term of terms) {
      const match = term.pattern.exec(part);
      if (!match) continue;
      if (!best || match.index < best.index || (match.index === best.index && match[0].length > best.length)) best = { term, index: match.index, length: match[0].length };
    }
    const key = keys && keys.exec(part);
    if (key && (!best || key.index < best.index)) return 'keyboard';
    if (!best) continue;
    // "an item's disabled": the item kind's own prop is the topic.
    const own = /^['’]s (\w+)/.exec(part.slice(best.index + best.length));
    return own && best.term.props?.has(own[1]) ? `${best.term.topic}.${own[1]}` : best.term.topic;
  }
  return 'general';
}

/** One requirement in one line: its condition and its response, with "THE <component> SHALL" as an arrow. */
const condense = (text) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/\bTHE [^,;]*? SHALL NOT\b\s*/, '↛ ')
    .replace(/\bTHE [^,;]*? SHALL\b\s*/, '→ ')
    .trim();

/** The ids of a component token document, as `group: name name.{a,b}` lines below `tanrei.comp.<component>`. */
function tokenLines(document, prefix) {
  const ids = [];
  (function walk(node, at) {
    if (node && typeof node === 'object' && '$value' in node) return void ids.push(at);
    for (const [key, value] of Object.entries(node ?? {})) if (!key.startsWith('$')) walk(value, [...at, key]);
  })(document, []);
  const own = ids.map((id) => id.join('.')).filter((id) => id.startsWith(`${prefix}.`)).map((id) => id.slice(prefix.length + 1));
  const groups = new Map();
  for (const id of own) {
    const [group, ...rest] = id.split('.');
    if (!groups.has(group)) groups.set(group, []);
    if (rest.length) groups.get(group).push(rest.join('.'));
  }
  // Groups whose names are the same (the per-variant colors of each variant) share one line: `a|b: …`.
  const bodies = new Map();
  for (const [group, rest] of groups) {
    const body = compactNames(rest);
    if (!bodies.has(body)) bodies.set(body, []);
    bodies.get(body).push(group);
  }
  return { count: own.length, lines: [...bodies].map(([body, names]) => (body ? `${names.join('|')}: ${body}` : names.join(' '))) };
}

/** Token names, shortest first written once: `height.{medium,small}`, and `{label,icon}.color` where all end alike. */
function compactNames(names) {
  const stems = new Map();
  for (const name of names) {
    const cut = name.lastIndexOf('.');
    const stem = cut < 0 ? name : name.slice(0, cut);
    if (!stems.has(stem)) stems.set(stem, []);
    if (cut >= 0) stems.get(stem).push(name.slice(cut + 1));
  }
  const written = [...stems].map(([stem, leaves]) => (leaves.length === 0 ? stem : leaves.length === 1 ? `${stem}.${leaves[0]}` : `${stem}.{${leaves.join(',')}}`));
  const leaf = /^([^{}]+)\.([^.{}]+)$/;
  const last = written.map((name) => leaf.exec(name)?.[2]);
  if (written.length > 2 && last.every((each) => each && each === last[0])) return `{${written.map((name) => leaf.exec(name)[1]).join(',')}}.${last[0]}`;
  return written.join(' ');
}

/** Where the component's token document is: `tokens/comp/`, or the layer it lives in. */
function tokenDocument(root, spec) {
  const group = spec.tokens.replace(/^comp\./, '');
  const inComp = path.join(root, 'tokens/comp', `${group}.tokens.json`);
  if (fs.existsSync(inComp)) return inComp;
  const systems = path.join(root, 'tokens/systems');
  for (const layer of fs.existsSync(systems) ? fs.readdirSync(systems) : []) {
    const file = path.join(systems, layer, 'comp', `${group}.tokens.json`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** The shared token sets (a `comp/` group several components read) that name the component among their readers. */
function sharedSets(root, name) {
  const dir = path.join(root, 'tokens/comp');
  const sets = [];
  for (const file of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    if (!text.includes('dev.tanrei.shared')) continue;
    const comp = JSON.parse(text)[CONFIG.namespace]?.comp ?? {};
    for (const [group, node] of Object.entries(comp)) {
      if (node?.$extensions?.['dev.tanrei.shared']?.readers?.includes(name)) sets.push(`comp.${group}`);
    }
  }
  return sets;
}

/** Each element of the web manifest by its tag. */
function manifestDeclarations(root) {
  const file = path.join(root, 'packages/web/custom-elements.json');
  const byTag = new Map();
  if (!fs.existsSync(file)) return byTag;
  for (const mod of JSON.parse(fs.readFileSync(file, 'utf8')).modules ?? []) {
    for (const d of mod.declarations ?? []) if (d.tagName) byTag.set(d.tagName, { ...d, module: mod.path });
  }
  return byTag;
}

/** The Markdown headings of a file, outside code fences, with the line and byte range of the section each opens. */
export function sections(text) {
  const lines = text.split('\n');
  const heads = [];
  let byte = 0;
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const opener = /^\s*(`{3,}|~{3,})/.exec(line);
    if (opener) {
      if (!fence) fence = opener[1][0];
      else if (opener[1][0] === fence) fence = null;
    } else if (!fence) {
      const head = /^(#{1,6})\s+(.*)$/.exec(line);
      if (head) heads.push({ level: head[1].length, title: head[2].trim(), line: i + 1, byte });
    }
    byte += Buffer.byteLength(line, 'utf8') + 1;
  }
  const total = Buffer.byteLength(text, 'utf8');
  const lineCount = lines.length;
  return heads.map((head, index) => {
    const next = heads.slice(index + 1).find((later) => later.level <= head.level);
    return { ...head, endLine: next ? next.line - 1 : lineCount, bytes: (next ? next.byte : total) - head.byte };
  });
}

/**
 * Whether a heading is about the component: it is the component's title, or one of its code spans is one of the
 * component's names on some platform (a tag, a type, an item's), or it names one of its requirement ids.
 */
function headingMentions(title, component) {
  const plain = title.replace(/[`<>]/g, '').trim().toLowerCase();
  if (plain === component.title.toLowerCase()) return true;
  for (const [, code] of title.matchAll(/`([^`]+)`/g)) {
    for (const word of code.split(/[\s,]+/)) {
      if (component.names.has(word.replace(/^<|>$/g, '').replace(/\(.*$/, ''))) return true;
    }
  }
  return component.prefix ? new RegExp(`\\b${escape(component.prefix)}-\\d+\\b`).test(title) : false;
}

/** The files under `dir` (repository-relative), recursively, that `keep` accepts. */
function filesUnder(root, dir, keep) {
  const out = [];
  const start = path.join(root, dir);
  if (!fs.existsSync(start)) return out;
  for (const entry of fs.readdirSync(start, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const file = rel(root, path.join(entry.parentPath ?? entry.path, entry.name));
    if (!file.includes('/node_modules/') && keep(file)) out.push(file);
  }
  return out.sort();
}

/**
 * The map of one component: a plain object, the same for `--json` and for the printed text.
 * @param {string} name the component's spec name (`menu`)
 * @param {{ root?: string, specs?: { file: string, spec: object }[] }} [options]
 */
export function featureMap(name, { root = REPO_ROOT, specs = loadSpecs() } = {}) {
  const found = specs.find(({ spec }) => spec.name === name);
  if (!found) {
    const known = specs.map(({ spec }) => spec.name);
    const near = known.filter((each) => each.includes(name) || name.includes(each)).slice(0, 5);
    throw new Error(`no component "${name}": specs/${name}.spec.json does not exist${near.length ? ` (did you mean ${near.join(', ')}?)` : ''}. The ${known.length} components are those of specs/*.spec.json.`);
  }
  const { file, spec } = found;
  const platforms = CONFIG.platforms;
  const web = spec.platforms.web ?? {};
  // An item kind that is a component of its own (the field's slider) is that component's: its elements, names and
  // sections are in its own map, not in this one.
  const others = new Map(specs.filter(({ spec: other }) => other.name !== name).flatMap(({ spec: other }) => platforms.map((p) => [other.platforms[p]?.name, other.name])));
  const ownItems = (p) => Object.values(spec.platforms[p]?.items ?? {}).filter((item) => !others.has(item.name));
  const webTags = [web.name, ...ownItems('web').map((item) => item.name)].filter(Boolean);
  const names = new Set(platforms.flatMap((p) => [spec.platforms[p]?.name, ...ownItems(p).map((item) => item.name)]).filter(Boolean));
  const prefix = /^([A-Z]+)-\d+$/.exec(spec.behavior[0]?.id ?? '')?.[1] ?? null;

  // The public surface, from the spec.
  const prop = (p) => `${p.name}${p.type === 'enum' ? `=${(p.values ?? []).join('|')}` : `:${p.type}`}${p.default !== undefined && p.default !== '' && p.default !== false ? ` (${JSON.stringify(p.default)})` : ''}`;
  const surface = {
    summary: spec.summary,
    level: spec.level,
    category: spec.category,
    props: (spec.props ?? []).map(prop),
    items: (spec.items ?? []).map((item) => {
      const component = others.get(web.items?.[item.name]?.name);
      return { name: item.name, ...(component ? { component } : {}), props: (item.props ?? []).map((p) => p.name), events: (item.events ?? []).map((e) => e.name) };
    }),
    events: (spec.events ?? []).map((e) => e.name),
    slots: (spec.slots ?? []).map((s) => s.name),
    states: spec.states ?? [],
    anatomy: (spec.anatomy ?? []).map((a) => a.id),
    role: spec.accessibility?.role ?? null,
    keys: (spec.accessibility?.keyboard ?? []).map((k) => k.keys),
    uses: [...(spec.builtFrom ?? []), ...(spec.uses ?? [])],
  };

  // The web elements as the manifest has them: what the spec cannot say (parts, slots, web-only attributes).
  const declarations = manifestDeclarations(root);
  const specProps = new Set([...(spec.props ?? []), ...(spec.items ?? []).flatMap((item) => item.props ?? [])].map((p) => p.name));
  const elements = webTags.map((tag) => {
    const d = declarations.get(tag);
    if (!d) return { tag, inManifest: false };
    return {
      tag,
      inManifest: true,
      module: d.module,
      parts: (d.cssParts ?? []).map((p) => p.name),
      slots: (d.slots ?? []).map((s) => s.name || '(default)'),
      events: (d.events ?? []).map((e) => e.name).filter(Boolean),
      webOnly: (d.attributes ?? []).filter((a) => !specProps.has(a.fieldName ?? a.name)).map((a) => a.name),
    };
  });

  // The requirements, by topic.
  const terms = [
    ...(spec.props ?? []).map((p) => ({ topic: `prop ${p.name}`, pattern: wordPattern(p.name) })),
    ...(spec.events ?? []).map((e) => ({ topic: `event ${e.name}`, pattern: wordPattern(e.name) })),
    ...(spec.items ?? []).map((i) => ({ topic: `item ${i.name}`, pattern: wordPattern(i.name), props: new Set((i.props ?? []).map((p) => p.name)) })),
    ...(spec.slots ?? []).map((s) => ({ topic: `slot ${s.name}`, pattern: wordPattern(s.name) })),
    ...(spec.anatomy ?? []).map((a) => ({ topic: `part ${a.id}`, pattern: wordPattern(a.id) })),
  ];
  // The keys of the keyboard table, as the words that name them ("Escape", "Arrow", "Tab").
  const keyWords = [...new Set(surface.keys.flatMap((keys) => keys.match(/\b[A-Z][A-Za-z0-9]+(?:\+[A-Z][A-Za-z0-9]+)*/g) ?? []))];
  const keys = keyWords.length ? new RegExp(`\\b(?:${keyWords.map(escape).join('|')})\\b`) : null;
  const order = [...terms.map((t) => t.topic), 'keyboard', 'general'];
  const byTopic = new Map();
  for (const requirement of spec.behavior) {
    const topic = topicOf(requirement.text, terms, keys);
    if (!byTopic.has(topic)) byTopic.set(topic, []);
    byTopic.get(topic).push({ id: requirement.id, line: condense(requirement.text), ...(requirement.verify ? { verify: true } : {}) });
  }
  // In the order of the spec's vocabulary; an item kind's prop ("item item.disabled") after the item kind.
  const rank = (topic) => order.indexOf(topic.replace(/\.[^ ]+$/, ''));
  const requirements = [...byTopic.keys()].sort((a, b) => rank(a) - rank(b) || a.length - b.length).map((topic) => ({ topic, requirements: byTopic.get(topic) }));

  // The component's tokens.
  const document = tokenDocument(root, spec);
  const tokens = document
    ? { group: `${CONFIG.namespace}.${spec.tokens}`, file: rel(root, document), ...tokenLines(JSON.parse(fs.readFileSync(document, 'utf8')), `${CONFIG.namespace}.${spec.tokens}`), shared: sharedSets(root, spec.name) }
    : { group: `${CONFIG.namespace}.${spec.tokens}`, file: null, count: 0, lines: [], shared: sharedSets(root, spec.name) };

  // The files that implement and test it on each platform, where they exist.
  const there = (f) => f && fs.existsSync(path.join(root, f));
  const files = platforms.map((p) => {
    const layout = PLATFORMS[p];
    const implementation = layout.implementation(spec.name);
    const test = layout.test(spec.name);
    const snapshots = path.posix.dirname(layout.snapshot(spec.name, 'fixture'));
    const listed = [implementation, layout.stylesheet?.(spec.name), test].filter(there);
    // On the web a component has a directory of its own: every file in it is the component's.
    if (p === 'web' && /\/components\/[^/]+\/[^/]+\.ts$/.test(implementation) && there(implementation)) {
      for (const f of filesUnder(root, path.posix.dirname(implementation), () => true)) if (!listed.includes(f)) listed.push(f);
    }
    const shots = there(snapshots) ? fs.readdirSync(path.join(root, snapshots)).filter((f) => !f.startsWith('.')).length : 0;
    return { platform: p, status: spec.platforms[p]?.status ?? 'planned', name: spec.platforms[p]?.name ?? null, files: listed, missing: [implementation, test].filter((f) => !there(f)), snapshots: shots ? { dir: `${snapshots}/`, count: shots } : null };
  });

  // The sections of the long Markdown files that are about it.
  const component = { title: spec.title, names: new Set([...names, ...webTags]), prefix };
  const docs = [];
  const packages = path.join(root, 'packages');
  for (const pkg of fs.existsSync(packages) ? fs.readdirSync(packages).sort() : []) {
    for (const doc of DOC_NAMES) {
      const full = path.join(packages, pkg, doc);
      if (!fs.existsSync(full)) continue;
      for (const s of sections(fs.readFileSync(full, 'utf8'))) {
        if (headingMentions(s.title, component)) docs.push({ file: `packages/${pkg}/${doc}`, heading: s.title, lines: [s.line, s.endLine], offset: s.byte, bytes: s.bytes });
      }
    }
  }

  // The node tests that name it: its tag, its spec file or its token group.
  const strong = [...webTags.map((tag) => wordPattern(tag)), new RegExp(`specs/${escape(spec.name)}\\.spec\\.json`), new RegExp(`comp\\.${escape(spec.name)}(?![\\w-])`)];
  const nodeTests = [];
  for (const pkg of fs.existsSync(packages) ? fs.readdirSync(packages).sort() : []) {
    for (const f of filesUnder(root, `packages/${pkg}/test`, (f) => NODE_TEST.test(f) && !f.includes('/fixtures/'))) {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      if (strong.some((pattern) => pattern.test(text))) nodeTests.push(f);
    }
  }

  // The exact commands that verify it.
  const pnpm = 'pnpm';
  const scope = CONFIG.packages.npmScope;
  const webFiles = files.find((f) => f.platform === 'web');
  const browserTests = (webFiles?.files ?? []).filter((f) => f.endsWith('.test.ts')).map((f) => f.replace(/^packages\/web\//, ''));
  const engines = '--project=chromium --project=firefox --project=webkit';
  const webDir = webFiles?.files.find((f) => f.endsWith('.ts'));
  const commands = [];
  commands.push(`${pnpm} validate && ${pnpm} drift --check   # the spec, and spec ↔ implementation parity`);
  if (nodeTests.length) {
    const byPackage = new Map();
    for (const f of nodeTests) {
      const pkg = f.split('/').slice(0, 2).join('/');
      if (!byPackage.has(pkg)) byPackage.set(pkg, []);
      byPackage.get(pkg).push(f.slice(pkg.length + 1));
    }
    for (const [pkg, list] of byPackage) commands.push(`(cd ${pkg} && node ${path.posix.relative(pkg, 'packages/tools/src/run-node-tests.js')} ${list.join(' ')})`);
  }
  if (browserTests.length) {
    const run = `${pnpm} --filter ${scope}/web exec playwright test ${browserTests.join(' ')} ${engines} --workers=2`;
    commands.push(run, `TANREI_HARSH=1 ${run}`, `TANREI_HARSH=1 TANREI_HARSH_PRESS_HOLD=0 ${run}`);
  }
  if (webDir) commands.push(`${pnpm} --filter ${scope}/web exec oxlint --deny-warnings ${path.posix.dirname(webDir).replace(/^packages\/web\//, '')}`);
  for (const f of files) {
    if (f.platform === 'web' || !f.files.length) continue;
    const test = f.files.find((each) => each === PLATFORMS[f.platform].test(spec.name));
    if (!test) continue;
    const base = path.posix.basename(test).replace(/\.[^.]+$/, '');
    if (f.platform === 'swiftui') commands.push(`swift test --filter ${base}   # SwiftUI, from the root`);
    else if (f.platform === 'compose') commands.push(`(cd packages/compose && ./gradlew :tanrei:testDebugUnitTest --tests '*.${base}')`);
    else if (f.platform === 'flutter') commands.push(`(cd packages/flutter && flutter test ${test.replace(/^packages\/flutter\//, '')})`);
    else if (f.platform === 'react-native') commands.push(`${pnpm} --filter ${scope}/react-native exec jest ${test.replace(/^packages\/react-native\//, '')}`);
  }

  return { name: spec.name, title: spec.title, spec: file, surface, elements, requirements, tokens, files, docs, nodeTests, commands };
}

/**
 * The map as text, held to `cap` bytes: every part but the requirements is printed whole, and each requirement's line
 * is cut to the width the remaining room gives it; below `minWidth` the requirements are listed by id alone, so a
 * component with many requirements still fits.
 */
export function renderFeatureMap(map, { cap = FEATURE_MAP_CAP, minWidth = 40 } = {}) {
  const s = map.surface;
  const head = [];
  head.push(`# ${map.title} (${map.name}) — ${map.spec}`);
  head.push(`${s.level} · ${s.category} · role ${s.role ?? '–'}${s.uses.length ? ` · uses ${s.uses.join(', ')}` : ''}`);
  head.push('');
  head.push('## Surface');
  head.push(`props: ${s.props.join(' · ') || '–'}`);
  if (s.events.length) head.push(`events: ${s.events.join(' ')}`);
  if (s.slots.length) head.push(`slots: ${s.slots.join(' ')}`);
  head.push(`states: ${s.states.join(' ') || '–'}`);
  for (const item of s.items) head.push(`item ${item.name}${item.component ? ` (the ${item.component} component: its own map)` : ''}: ${item.props.join(' ')}${item.events.length ? ` | events ${item.events.join(' ')}` : ''}`);
  head.push(`anatomy: ${s.anatomy.join(' ')}`);
  // A key's row, without the asides in parentheses: the full row is in the spec's accessibility.keyboard.
  head.push(`keys: ${[...new Set(s.keys.map((keys) => clip(keys.replace(/\s*\([^)]*\)/g, ''), 32)))].join(' · ') || '–'}`);
  for (const e of map.elements) {
    if (!e.inManifest) head.push(`<${e.tag}>: not in packages/web/custom-elements.json`);
    else head.push(`<${e.tag}> parts ${e.parts.join(' ') || '–'}${e.slots.length ? ` | slots ${e.slots.join(' ')}` : ''}${e.webOnly.length ? ` | web-only ${e.webOnly.join(' ')}` : ''}`);
  }

  const tail = [];
  tail.push('');
  tail.push(`## Tokens: ${map.tokens.group} (${map.tokens.count}) — ${map.tokens.file ?? 'no document'}${map.tokens.shared.length ? `; also reads ${map.tokens.shared.join(', ')}` : ''}`);
  for (const line of map.tokens.lines) tail.push(line);
  tail.push('');
  tail.push('## Files (status per platform)');
  for (const f of map.files) {
    const dir = f.files.length ? path.posix.dirname(f.files[0]) : null;
    const shown = f.files.map((each) => (dir && each.startsWith(`${dir}/`) ? each.slice(dir.length + 1) : each));
    tail.push(`${f.platform} ${f.status}${f.name ? ` ${f.name}` : ''}: ${dir ? `${dir}/ ${shown.join(' ')}` : '–'}${f.missing.length ? ` | missing ${f.missing.join(' ')}` : ''}${f.snapshots ? ` | ${f.snapshots.count} baselines ${f.snapshots.dir}` : ''}`);
  }
  tail.push('');
  tail.push('## Sections that name it (read only these: lines, or bytes offset+length)');
  for (const d of map.docs) tail.push(`${d.file} L${d.lines[0]}-${d.lines[1]} @${d.offset}+${d.bytes} ${clip(d.heading, 70)}`);
  if (!map.docs.length) tail.push('–');
  tail.push('');
  tail.push('## Verify');
  for (const c of map.commands) {
    // Harsh mode is the run above it with a prefix: the prefix is printed, not the run again.
    const harsh = /^((?:TANREI_HARSH\S* )+)(.*)$/.exec(c);
    tail.push(harsh && map.commands.includes(harsh[2]) ? `${harsh[1]}<the playwright run above>   # harsh mode` : c);
  }

  // The requirements fill what is left of the cap: one line each, cut to an equal share of the room, or — where
  // that share would be too narrow to say anything — their ids alone, one line per topic.
  const count = map.requirements.reduce((n, g) => n + g.requirements.length, 0);
  const reqHead = [`## Requirements (${count}, by topic; text: jq '.behavior[] | select(.id=="<id>")' ${map.spec}; * has a verify note)`];
  const ids = map.requirements.map((g) => `${g.topic}: ${g.requirements.map((r) => `${r.id}${r.verify ? '*' : ''}`).join(' ')}`);
  const fixed = Buffer.byteLength([...head, '', ...reqHead, ...map.requirements.map((g) => `${g.topic}:`), ...tail].join('\n'), 'utf8');
  // Each line is "  <id><mark> <text>\n"; the text starts with an equal share of the room and is cut further until
  // the whole fits (a line's bytes are more than its characters where it has "→" or "…").
  const overhead = Math.max(0, ...map.requirements.flatMap((g) => g.requirements.map((r) => r.id.length + 5)));
  const lines = (width) => map.requirements.flatMap((g) => [`${g.topic}:`, ...g.requirements.map((r) => `  ${r.id}${r.verify ? '*' : ''} ${clip(r.line, width)}`)]);
  const whole = (req) => [...head, '', ...reqHead, ...req, ...tail].join('\n');
  for (let width = count ? Math.floor((cap - fixed) / count) - overhead : 0; width >= minWidth; width--) {
    const text = whole(lines(width));
    if (Buffer.byteLength(text, 'utf8') <= cap) return text;
  }
  // Where even the ids do not fit, each topic writes the prefix once: "prop open: MNU-1 7 25".
  const short = map.requirements.map((g) => `${g.topic}: ${g.requirements.map((r, i) => `${i ? r.id.replace(/^[A-Z]+-/, '') : r.id}${r.verify ? '*' : ''}`).join(' ')}`);
  return Buffer.byteLength(whole(ids), 'utf8') <= cap ? whole(ids) : whole(short);
}

/**
 * Writes all of `text` before returning. The command line exits as soon as a command returns, and what is still
 * pending on a pipe then is lost (on macOS a pipe is asynchronous and takes 64 KB at a time), which cut a long `--json`
 * short; a pipe that is full for a moment answers EAGAIN, and the write is tried again.
 */
function writeAll(fd, text) {
  const bytes = Buffer.from(text, 'utf8');
  for (let at = 0; at < bytes.length; ) {
    try {
      at += fs.writeSync(fd, bytes, at, bytes.length - at);
    } catch (error) {
      if (error.code !== 'EAGAIN') throw error;
    }
  }
}

/** `tanrei feature-map <component> [--json]`. */
export function featureMapCommand(args) {
  const json = args.includes('--json');
  const names = args.filter((a) => !a.startsWith('--'));
  if (names.length !== 1) {
    console.error('usage: tanrei feature-map <component> [--json]');
    return false;
  }
  let map;
  try {
    map = featureMap(names[0]);
  } catch (error) {
    console.error(`✖ ${error.message}`);
    return false;
  }
  writeAll(process.stdout.fd, `${json ? JSON.stringify(map, null, 2) : renderFeatureMap(map)}\n`);
  return true;
}
