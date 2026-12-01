// What this package holds for each shipped system but the default, and that its entries register what the systems'
// components manifests list (tokens/generated/<id>/components.json): `@tanrei/web-showcase/<id>` registers what system
// <id> ships — everything `@tanrei/web` registers and the system's own components, from @tanrei/web's own modules —
// and nothing it leaves out. esbuild is the judge, as in @tanrei/web's test/entries.test.mjs: each entry is bundled as a
// product would import it, and the bundle holds the modules it reaches and no other. Run after the builds (@tanrei/web's,
// then this package's), by `pnpm --filter @tanrei/web-showcase test`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { moduleOf } from '../../web/scripts/bundled-forms.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const webRoot = path.join(root, '../web');
const web = JSON.parse(fs.readFileSync(path.join(webRoot, 'package.json'), 'utf8'));
const config = JSON.parse(fs.readFileSync(path.join(root, '../../tanrei.config.json'), 'utf8'));
const DEFAULT_SYSTEM = config.namespace;
const tag = (name) => `${config.web.tagPrefix}-${name}`;

/** The file an export of this package names (`./m3-like`, `./systems/m3-like.css`), or undefined. */
function exported(entry) {
  const pick = (value, star) => {
    const file = typeof value === 'string' ? value : value?.default;
    return file && file.replaceAll('*', star);
  };
  if (entry in pkg.exports) return pick(pkg.exports[entry], '');
  const matches = Object.entries(pkg.exports)
    .map(([key, value]) => {
      const [before, after, ...more] = key.split('*');
      if (after === undefined || more.length || !entry.startsWith(before) || !entry.endsWith(after) || entry.length <= before.length + after.length) return null;
      return { before, value, star: entry.slice(before.length, entry.length - after.length) };
    })
    .filter(Boolean)
    .sort((a, b) => b.before.length - a.before.length);
  return matches[0] && pick(matches[0].value, matches[0].star);
}

const generated = path.join(root, '../../tokens/generated');
const systems = fs.readdirSync(generated).filter((id) => fs.existsSync(path.join(generated, id, 'components.json')));
const presets = systems.filter((id) => id !== DEFAULT_SYSTEM);
const manifestOf = (id) => JSON.parse(fs.readFileSync(path.join(generated, id, 'components.json'), 'utf8'));
const elements = JSON.parse(fs.readFileSync(path.join(webRoot, 'custom-elements.json'), 'utf8'));
const declaredIn = new Map(elements.modules.flatMap((module) => (module.declarations ?? []).filter((each) => each.tagName).map((each) => [each.tagName, module.path])));
const tagsOfModule = (modulePath) => [...declaredIn].filter(([, at]) => at === modulePath).map(([name]) => name);
const catalog = JSON.parse(fs.readFileSync(path.join(root, '../tokens-build/generated/component-catalog.json'), 'utf8'));
/** The tags a system ships: every element of @tanrei/web but those of the modules of the components it does not have. */
const shippedTags = (manifest) => {
  const omitted = new Set(manifest.omitted.map((entry) => entry.name));
  const gone = new Set(catalog.components.filter((component) => omitted.has(component.name) && component.web?.tag).flatMap((component) => tagsOfModule(declaredIn.get(component.web.tag))));
  return new Set([...declaredIn.keys()].filter((name) => !gone.has(name)));
};

const cache = new Map();
/** The files of @tanrei/web an entry of this package is made from, and the tags the modules among them declare. */
async function reach(entry) {
  if (!cache.has(entry)) {
    const result = await build({
      stdin: { contents: `import ${JSON.stringify(path.join(root, exported(entry)))};`, resolveDir: root },
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      platform: 'browser',
      external: ['lit', 'lit/*', '@lit/*'],
      logLevel: 'silent',
    });
    // The inputs are @tanrei/web's files, reached through this package's dependency on it (a symlink in the workspace).
    const modules = new Set(
      Object.keys(result.metafile.inputs)
        .filter((input) => !input.startsWith('<')) // the import written as the build's input, which is no file
        .map((input) => path.relative(webRoot, fs.realpathSync(path.resolve(process.cwd(), moduleOf(input))))),
    );
    const tags = new Set([...declaredIn].filter(([, at]) => modules.has(path.join('dist', at.replace(/^src\//, '').replace(/\.ts$/, '.js')))).map(([name]) => name));
    cache.set(entry, { tags, modules });
  }
  return cache.get(entry);
}

test('the premise: there are presets, and m3-like ships the FAB menu and the segmented button', () => {
  assert.ok(presets.includes('m3-like') && presets.includes('cupertino'), presets.join(', '));
  assert.ok(manifestOf('m3-like').components.some((component) => component.name === 'fab-menu'));
});

test('it depends on @tanrei/web at its own version, so one install line brings the two together', () => {
  // `workspace:*` is written as the exact version of the workspace package when the package is packed.
  assert.equal(pkg.dependencies[web.name], 'workspace:*');
  assert.equal(pkg.version, web.version);
});

test('`@tanrei/web-showcase/<id>` registers exactly what system <id> ships, for every shipped system but the default', async () => {
  assert.equal(exported(`./${DEFAULT_SYSTEM}`), undefined, 'the default system’s entry is @tanrei/web');
  for (const id of presets) {
    const entry = `./${id}`;
    const file = exported(entry);
    assert.equal(file, `./dist/${id}.js`, `${entry} is an export of the package`);
    assert.equal(pkg.exports[entry].types, `./dist/${id}.d.ts`);
    assert.ok(fs.existsSync(path.join(root, file)) && fs.existsSync(path.join(root, `dist/${id}.d.ts`)), `the build writes ${file} and its declarations`);
    assert.ok(pkg.sideEffects.some((pattern) => pattern === file || (pattern.includes('*') && new RegExp(`^${pattern.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`).test(file))), `${file} is in sideEffects, so a bundler keeps what it registers`);
    const { tags } = await reach(entry);
    assert.deepEqual([...tags].sort(), [...shippedTags(manifestOf(id))].sort(), id);
  }
  const m3 = (await reach('./m3-like')).tags;
  assert.ok(m3.has(tag('fab-menu')) && m3.has(tag('fab-menu-item')) && m3.has(tag('segmented-button')) && m3.has(tag('segment')));
  const cupertino = (await reach('./cupertino')).tags;
  assert.ok(cupertino.has(tag('segmented-button')) && !cupertino.has(tag('fab-menu')));
});

test('each preset’s stylesheet, theme colors, components manifest and elements’ manifest are in dist/ and exported', () => {
  for (const id of presets) {
    for (const file of [`systems/${id}.css`, `systems/${id}.theme-color.json`, `systems/${id}.components.json`, `custom-elements/${id}.json`]) {
      assert.equal(exported(`./${file}`), `./dist/${file}`, `./${file} is exported`);
      assert.ok(fs.existsSync(path.join(root, 'dist', file)), `dist/${file} is built`);
    }
    const design = path.join(root, '../../design/tokens', id);
    const themeColor = JSON.parse(fs.readFileSync(path.join(root, 'dist/systems', `${id}.theme-color.json`), 'utf8'));
    const schemes = fs.readdirSync(design).filter((name) => name.endsWith('.tokens.json')).map((name) => name.slice(config.namespace.length + 1, -'.tokens.json'.length)).sort();
    assert.deepEqual(Object.keys(themeColor), schemes, `${id}: every scheme, by name`);
    for (const scheme of schemes) {
      const doc = JSON.parse(fs.readFileSync(path.join(design, `${config.namespace}.${scheme}.tokens.json`), 'utf8'));
      assert.equal(themeColor[scheme], doc[config.namespace].sys.color.surface.$value.hex, `${id} ${scheme}: the theme color is the surface`);
    }
  }
  // The default system's are @tanrei/web's alone.
  for (const file of [`systems/${DEFAULT_SYSTEM}.components.json`, `systems/${DEFAULT_SYSTEM}.theme-color.json`, `custom-elements/${DEFAULT_SYSTEM}.json`]) {
    assert.ok(!fs.existsSync(path.join(root, 'dist', file)), `dist/${file} is not in this package`);
  }
});

// What a preset's manifest names is what a product can import: the entry it names for an element is this package's,
// and reaches the module of @tanrei/web that declares the element.
test('each preset’s manifest names this package’s entry, and the entry reaches the module that declares each element', async () => {
  for (const id of presets) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/systems', `${id}.components.json`), 'utf8'));
    for (const { name, web: element } of manifest.components) {
      if (!element?.tag) continue; // a class: its stylesheet is @tanrei/web's
      assert.equal(element.import, `${pkg.name}/${id}`, `${id}: ${name} is registered by the system’s entry`);
      const own = path.join('dist', declaredIn.get(element.tag).replace(/^src\//, '').replace(/\.ts$/, '.js'));
      assert.ok((await reach(`./${id}`)).modules.has(own), `${id}: ${element.import} reaches ${web.name}'s ${own}, which defines <${element.tag}>`);
    }
  }
});

// `@tanrei/web-showcase/custom-elements/<id>.json`: @tanrei/web's elements' manifest without the elements of the
// components system <id> does not ship, for a reader that works in one system.
test('each preset’s elements manifest lists what the preset ships and nothing it leaves out', () => {
  const tagsOf = (id) => new Set(JSON.parse(fs.readFileSync(path.join(root, 'dist/custom-elements', `${id}.json`), 'utf8')).modules.flatMap((module) => (module.declarations ?? []).map((declaration) => declaration.tagName).filter(Boolean)));
  const m3 = tagsOf('m3-like');
  assert.ok(m3.has(tag('fab-menu')) && m3.has(tag('fab-menu-item')) && m3.has(tag('segmented-button')));
  const cupertino = tagsOf('cupertino');
  assert.ok(cupertino.has(tag('segmented-button')) && !cupertino.has(tag('fab-menu')));
  for (const id of presets) {
    const manifest = manifestOf(id);
    const tags = tagsOf(id);
    for (const entry of manifest.omitted) assert.equal(tags.has(tag(entry.name)), false, `${id}: <${tag(entry.name)}>`);
    for (const component of manifest.components) if (component.web?.tag) assert.ok(tags.has(component.web.tag), `${id}: <${component.web.tag}>`);
    assert.ok([...tags].every((one) => declaredIn.has(one)), id);
  }
});
