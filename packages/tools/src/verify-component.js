// `verify:component <component> [--fast]`: every check of one component, in one command, in order, stopping at the
// first that fails, and a record of what ran: `verify/<component>/evidence.json` (and, where the run compared the
// fixtures' pictures, `verify/<component>/contact-sheet.png`).
//
// The steps, each a command a person could run by hand (the files and commands come from `feature-map`):
//   build       the web package, its gallery package (the presets' stylesheets) and what they depend on; the web build
//               type-checks the source, then the tests (tsconfig.test.json)
//   lint        oxlint on the component's directory, warnings denied
//   node tests  the node tests that name the component, each package's through run-node-tests.js
//   browser     its Playwright files in Chromium, Firefox and WebKit, two workers, the snapshot comparisons apart
//   snapshots   its snapshot comparisons, in Chromium; they stop the run only on Linux x86_64, where the baselines are
//               recorded, and elsewhere run for the pictures of the contact sheet
//   harsh       the browser step again with TANREI_HARSH=1
//   property    the property test file whose components include it, its sequences only, if one does
//   axe         the tests of its files whose title names axe, if any
// `--fast` runs the browser steps in Chromium only, for iteration; its evidence says so.
//
// The evidence is the record a pull request that touches a component carries: each step's command, exit code,
// duration, engines, counts (passed, failed, flaky, skipped) and the files a failure left (Playwright's actual and diff
// pictures, error contexts). The Playwright steps write their JSON report and their output beside it, so nothing a step
// leaves is mixed with another's.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { CONFIG, PLATFORMS, REPO_ROOT, loadSpecs } from './conventions.js';
import { featureMap } from './feature-map.js';

export const ENGINES = ['chromium', 'firefox', 'webkit'];
/** The Playwright workers of a browser step: a component's file runs beside whatever else the machine runs. */
export const WORKERS = 2;
/** Where the evidence goes, from the repository's root (gitignored). */
export const EVIDENCE_DIR = 'verify';

const NOT_GATING = 'the pixel baselines are recorded on Linux x86_64; on this machine a difference says nothing, so it does not stop the run';
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const posix = (file) => file.split(path.sep).join('/');

/**
 * The property test files of the web package whose components include `name`, with the title pattern of that
 * component's sequences. A property file lists its components in a `COMPONENTS` array, in the file or in its helper
 * directory (`test/<file name>/`), and titles each sequence `sequence <n> (<component>, …`.
 */
export function propertyTests(name, { root = REPO_ROOT } = {}) {
  const src = path.join(root, 'packages/web/src');
  if (!fs.existsSync(src)) return [];
  const found = [];
  for (const file of fs.readdirSync(src).filter((f) => /^property-.+\.test\.ts$/.test(f)).sort()) {
    const helpers = path.join(root, 'packages/web/test', file.replace(/\.test\.ts$/, ''));
    const texts = [fs.readFileSync(path.join(src, file), 'utf8')];
    if (fs.existsSync(helpers)) for (const f of fs.readdirSync(helpers).filter((f) => f.endsWith('.ts'))) texts.push(fs.readFileSync(path.join(helpers, f), 'utf8'));
    const listed = texts.flatMap((text) => [...text.matchAll(/\bCOMPONENTS\s*=\s*\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/['"]([a-z0-9-]+)['"]/g)].map((n) => n[1])));
    if (listed.includes(name)) found.push({ file: `src/${file}`, grep: `\\(${escape(name)}, ` });
  }
  return found;
}

/** The title of a test that compares a fixture's picture with its baseline (packages/web/playwright.config.ts). */
export const SNAPSHOT_TITLE = 'snapshot: ';
/** Whether this machine is the kind the web's pixel baselines are recorded on: Linux, x86_64. */
export const BASELINE_HOST = process.platform === 'linux' && process.arch === 'x64';

/** Whether a test file has a test whose title names axe. */
const AXE_TITLE = /\btest\(\s*[`'"][^`'"\n]*\baxe\b/;

/**
 * The steps that verify `name`, in order. Each has an `id`, a `title`, the `argv` to run in `cwd` (from the
 * repository's root) with `env` added, the `command` as a person would type it, and, for a browser step, its
 * `engines` and `playwright: true`.
 * @param {string} name
 * @param {{ fast?: boolean, root?: string, map?: ReturnType<typeof featureMap> }} [options]
 */
export function planVerify(name, { fast = false, root = REPO_ROOT, baselineHost = BASELINE_HOST, map = featureMap(name, { root, specs: loadSpecs() }) } = {}) {
  const scope = CONFIG.packages.npmScope;
  const web = map.files.find((f) => f.platform === 'web');
  const testFiles = (web?.files ?? []).filter((f) => f.endsWith('.test.ts'));
  const browserFiles = testFiles.map((f) => f.replace(/^packages\/web\//, ''));
  const componentDir = (web?.files ?? []).find((f) => f.endsWith('.ts'));
  const engines = fast ? ['chromium'] : ENGINES;
  const snapshots = (web?.snapshots?.count ?? 0) > 0;
  const steps = [];
  const quote = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`);
  const shown = (env, argv, cwd) => {
    const line = `${Object.entries(env).map(([k, v]) => `${k}=${quote(v)} `).join('')}${argv.map(quote).join(' ')}`;
    return cwd === '.' ? line : `(cd ${cwd} && ${line})`;
  };
  const add = (step) => steps.push({ env: {}, cwd: '.', ...step, command: shown(step.env ?? {}, step.argv, step.cwd ?? '.') });

  // The gallery package's build writes the presets' stylesheets (dist/systems/*.css) that the browser tests mount.
  add({ id: 'build', title: 'build and type check (source and tests), and the presets the browser tests mount', argv: ['pnpm', 'exec', 'turbo', 'run', 'build', `--filter=${scope}/web`, `--filter=${scope}/web-gallery`] });
  if (componentDir) add({ id: 'lint', title: 'lint', argv: ['pnpm', 'exec', 'oxlint', '--deny-warnings', path.posix.dirname(componentDir).replace(/^packages\/web\//, '')], cwd: 'packages/web' });

  const byPackage = new Map();
  const outside = [];
  for (const f of map.nodeTests) {
    if (!inNodeScript(root, f)) {
      outside.push(f);
      continue;
    }
    const pkg = f.split('/').slice(0, 2).join('/');
    if (!byPackage.has(pkg)) byPackage.set(pkg, []);
    byPackage.get(pkg).push(f.slice(pkg.length + 1));
  }
  for (const [pkg, list] of byPackage) {
    add({ id: `node:${pkg.split('/')[1]}`, title: `node tests of ${pkg} that name it`, argv: ['node', path.posix.relative(pkg, 'packages/tools/src/run-node-tests.js'), ...list], cwd: pkg, node: true });
  }

  const playwright = (id, title, files, { env = {}, grep, grepInvert, engines: these = engines, gating = true } = {}) =>
    add({
      id,
      title,
      argv: ['pnpm', 'exec', 'playwright', 'test', ...files, ...these.map((e) => `--project=${e}`), `--workers=${WORKERS}`, ...(grep ? ['--grep', grep] : []), ...(grepInvert ? ['--grep-invert', grepInvert] : [])],
      cwd: 'packages/web',
      env,
      engines: these,
      playwright: true,
      gating,
    });
  if (browserFiles.length) {
    playwright('browser', 'its Playwright files, the snapshot comparisons apart', browserFiles, { grepInvert: SNAPSHOT_TITLE });
    // The pixel baselines are recorded on Linux x86_64 (CONTRIBUTING.md, "Recording baselines"): elsewhere a snapshot
    // comparison says nothing about the change, so it runs for its pictures and its result does not stop the run.
    if (snapshots) playwright('snapshots', 'its snapshot comparisons (Chromium, where the baselines are compared)', browserFiles, { grep: SNAPSHOT_TITLE, engines: ['chromium'], gating: baselineHost });
    playwright('harsh', 'its Playwright files in harsh mode, the snapshot comparisons apart', browserFiles, { env: { TANREI_HARSH: '1' }, grepInvert: SNAPSHOT_TITLE });
  }
  for (const property of propertyTests(name, { root })) playwright(`property:${path.posix.basename(property.file, '.test.ts')}`, `its sequences in ${property.file}`, [property.file], { grep: property.grep });
  const axeFiles = testFiles.filter((f) => fs.existsSync(path.join(root, f)) && AXE_TITLE.test(fs.readFileSync(path.join(root, f), 'utf8')));
  if (axeFiles.length) playwright('axe', 'its axe checks', axeFiles.map((f) => f.replace(/^packages\/web\//, '')), { grep: '\\baxe\\b' });
  // Named by the map, but run by another runner of their package (a browser suite that builds its app first).
  // They are listed, not run: the step stands in the evidence with the reason.
  for (const f of outside) steps.push({ id: `elsewhere:${f}`, title: 'named by the feature map, but its package runs it in another suite than its node tests', command: f, skip: true });
  return steps;
}

/**
 * Whether its package's node test script (`test:node`, else `test`, through run-node-tests.js) runs `file`: the
 * script's quoted patterns, or every test file when it names none (node --test's own default).
 */
export function inNodeScript(root, file) {
  const pkg = file.split('/').slice(0, 2).join('/');
  const manifest = path.join(root, pkg, 'package.json');
  if (!fs.existsSync(manifest)) return true;
  const scripts = JSON.parse(fs.readFileSync(manifest, 'utf8')).scripts ?? {};
  const script = [scripts['test:node'], scripts.test].find((each) => each?.includes('run-node-tests.js'));
  if (!script) return false;
  const patterns = [...script.slice(script.indexOf('run-node-tests.js')).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  if (!patterns.length) return true;
  const own = file.slice(pkg.length + 1);
  return patterns.some((pattern) => fs.globSync(pattern, { cwd: path.join(root, pkg) }).includes(own));
}

/** The counts of a `node --test` run, from its summary (TAP `# pass 3`, or the spec reporter's `ℹ pass 3`). */
export function nodeCounts(output) {
  const count = (word) => {
    const all = [...output.matchAll(new RegExp(`^\\s*(?:#|ℹ)\\s*${word}\\s+(\\d+)\\s*$`, 'gm'))];
    return all.length ? Number(all[all.length - 1][1]) : null;
  };
  const passed = count('pass');
  const failed = count('fail');
  if (passed === null && failed === null) return null;
  return { passed: passed ?? 0, failed: failed ?? 0, flaky: 0, skipped: (count('skipped') ?? 0) + (count('todo') ?? 0) };
}

/** Every result of a Playwright JSON report, as `{ title, project, status }`, at any depth of suites. */
export function playwrightResults(report) {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) out.push({ title: spec.title, project: t.projectName, status: t.status });
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return out;
}

/** The counts of a Playwright JSON report: `expected` passed, `unexpected` failed, `flaky` passed only on a retry. */
export function playwrightCounts(report) {
  const s = report.stats ?? {};
  return { passed: s.expected ?? 0, failed: s.unexpected ?? 0, flaky: s.flaky ?? 0, skipped: s.skipped ?? 0 };
}

function filesUnder(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(full));
    else out.push(full);
  }
  return out.sort();
}

/**
 * Runs `argv` in `cwd` with `env` added, showing its output as it comes and keeping the end of it. Resolves to
 * `{ exitCode, output }`.
 */
export function spawnRunner({ argv, cwd, env }) {
  return new Promise((resolve) => {
    // `pnpm exec <tool>` is the tool the lockfile installed: run it from node_modules/.bin, so the pnpm that happens to
    // be first on the PATH (another version than the repository's) plays no part.
    if (argv[0] === 'pnpm' && argv[1] === 'exec') {
      const bin = [cwd, REPO_ROOT].map((dir) => path.join(dir, 'node_modules/.bin', argv[2])).find((f) => fs.existsSync(f));
      if (bin) argv = [bin, ...argv.slice(3)];
    }
    const child = spawn(argv[0], argv.slice(1),{ cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const keep = (chunk, stream) => {
      stream.write(chunk);
      output = (output + chunk.toString('utf8')).slice(-1 << 20);
    };
    child.stdout.on('data', (c) => keep(c, process.stdout));
    child.stderr.on('data', (c) => keep(c, process.stderr));
    child.on('error', (error) => resolve({ exitCode: 127, output: `${output}\n${error.message}` }));
    child.on('close', (code, signal) => resolve({ exitCode: code ?? (signal ? 128 : 1), output }));
  });
}

/**
 * Runs the plan in order and stops at the first step that fails. Writes the evidence (and the contact sheet) to
 * `<root>/verify/<name>/`, whatever the outcome, and returns it.
 * @param {string} name
 * @param {ReturnType<typeof planVerify>} plan
 * @param {{ root?: string, fast?: boolean, runner?: typeof spawnRunner, now?: () => number, log?: (line: string) => void }} [options]
 */
export async function runVerify(name, plan, { root = REPO_ROOT, fast = false, runner = spawnRunner, now = Date.now, log = (line) => console.log(line) } = {}) {
  const dir = path.join(root, EVIDENCE_DIR, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const startedAt = now();
  const steps = [];
  const snapshots = new Map();
  let failedAt = null;
  for (const step of plan) {
    if (step.skip) continue;
    const env = { ...step.env };
    const stepDir = path.join(dir, step.id.replace(/[^a-z0-9-]+/gi, '-'));
    const argv = [...step.argv];
    if (step.playwright) {
      fs.mkdirSync(stepDir, { recursive: true });
      env.PLAYWRIGHT_JSON_OUTPUT_FILE = path.join(stepDir, 'report.json');
      argv.push('--reporter=list,json', `--output=${path.join(stepDir, 'test-results')}`);
    }
    log(`\n▶ ${step.id}: ${step.title}\n  ${step.command}`);
    const began = now();
    const { exitCode, output } = await runner({ argv, cwd: path.join(root, step.cwd), env, step });
    const durationMs = now() - began;
    let counts = null;
    let artifacts = [];
    if (step.node) counts = nodeCounts(output ?? '');
    if (step.playwright) {
      const reportFile = env.PLAYWRIGHT_JSON_OUTPUT_FILE;
      if (fs.existsSync(reportFile)) {
        const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
        counts = playwrightCounts(report);
        if (step.id === 'snapshots') {
          for (const r of playwrightResults(report)) {
            const m = /^snapshot: (.+)$/.exec(r.title);
            if (m && r.project === 'chromium') snapshots.set(m[1], r.status);
          }
        }
      }
      artifacts = filesUnder(path.join(stepDir, 'test-results')).map((f) => posix(path.relative(root, f)));
    }
    const ok = exitCode === 0 && !(counts && (counts.failed > 0 || counts.flaky > 0));
    const gating = step.gating !== false;
    steps.push({ id: step.id, title: step.title, command: step.command, exitCode, durationMs, engines: step.engines ?? null, counts, artifacts, ok, ...(gating ? {} : { gating: false, why: NOT_GATING }) });
    log(`${ok ? '✔' : gating ? '✖' : '·'} ${step.id} — exit ${exitCode}, ${(durationMs / 1000).toFixed(1)} s${counts ? `, ${counts.passed} passed, ${counts.failed} failed, ${counts.flaky} flaky, ${counts.skipped} skipped` : ''}${gating ? '' : ` (${NOT_GATING})`}`);
    if (!ok && gating) {
      failedAt = step.id;
      break;
    }
  }
  const ran = new Set(steps.map((s) => s.id));
  const evidence = {
    component: name,
    fast,
    engines: fast ? ['chromium'] : ENGINES,
    startedAt: new Date(startedAt).toISOString(),
    durationMs: now() - startedAt,
    host: `${process.platform}-${process.arch}`,
    ok: failedAt === null,
    failedAt,
    steps,
    notRun: plan.filter((s) => !ran.has(s.id)).map((s) => ({ id: s.id, command: s.command, ...(s.skip ? { why: s.title } : {}) })),
    contactSheet: contactSheet(name, snapshots, { root, dir, steps }),
  };
  fs.writeFileSync(path.join(dir, 'evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  return evidence;
}

/**
 * The fixtures' pictures of this run, side by side. A snapshot test writes a picture only when it differs from its
 * baseline (`<fixture>-actual.png`); one that passed matched its baseline within the comparison's tolerance, so the
 * baseline stands for it. A failed fixture is framed in red. Without any snapshot result in Chromium there is nothing
 * to show, and the evidence says why.
 */
function contactSheet(name, snapshots, { root, dir, steps }) {
  if (snapshots.size === 0) {
    const ran = steps.find((s) => s.id === 'snapshots');
    return { path: null, note: ran ? 'the snapshot step ran no snapshot test in Chromium: no fixture picture to show' : 'no snapshot step ran (the component has no baselines, or the run stopped before it): no fixture picture to show' };
  }
  const browserDir = path.join(dir, 'snapshots', 'test-results');
  const actuals = new Map(filesUnder(browserDir).filter((f) => f.endsWith('-actual.png')).map((f) => [path.basename(f, '-actual.png'), f]));
  const tiles = [];
  for (const [fixture, status] of [...snapshots].sort(([a], [b]) => a.localeCompare(b))) {
    const actual = actuals.get(fixture);
    const baseline = path.join(root, PLATFORMS.web.snapshot(name, fixture));
    const file = status !== 'expected' && actual ? actual : fs.existsSync(baseline) ? baseline : null;
    if (!file) continue;
    tiles.push({ fixture, status, source: file === actual ? 'actual' : 'baseline', file });
  }
  if (!tiles.length) return { path: null, note: 'no picture found for the snapshot results' };
  const out = path.join(dir, 'contact-sheet.png');
  const placed = drawSheet(tiles, out);
  const failed = tiles.filter((t) => t.status !== 'expected').length;
  return {
    path: posix(path.relative(root, out)),
    note: `${tiles.length} fixtures in Chromium, half size, in rows; ${failed} failed (red frame, its actual picture); the others matched their baseline, which is shown`,
    tiles: placed.map(({ fixture, status, source, x, y, width, height }) => ({ fixture, status, source, x, y, width, height })),
  };
}

// ── PNG: enough to read Playwright's screenshots (8-bit RGB or RGBA, not interlaced) and write one RGBA picture ──

export function decodePng(png) {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const body = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, color, interlace] = [body[8], body[9], body[12]];
      if (depth !== 8 || interlace !== 0 || (color !== 2 && color !== 6)) throw new Error(`unsupported PNG: depth ${depth}, color type ${color}, interlace ${interlace}`);
      channels = color === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const data = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0;
      const b = previous[i];
      const c = i >= channels ? previous[i - channels] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter];
      if (predictor === undefined) throw new Error(`unknown PNG filter ${filter}`);
      row[i] = (line[i] + predictor) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      for (let k = 0; k < 3; k++) data[(y * width + x) * 4 + k] = row[x * channels + k];
      data[(y * width + x) * 4 + 3] = channels === 4 ? row[x * channels + 3] : 255;
    }
    previous = row;
  }
  return { width, height, data };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}
export function encodePng({ width, height, data }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** A picture at half its size, each pixel the mean of four. */
function halved({ width, height, data }) {
  const w = Math.max(1, width >> 1);
  const h = Math.max(1, height >> 1);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 4; k++) {
        let sum = 0;
        let n = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const sx = 2 * x + dx;
          const sy = 2 * y + dy;
          if (sx < width && sy < height) {
            sum += data[(sy * width + sx) * 4 + k];
            n++;
          }
        }
        out[(y * w + x) * 4 + k] = Math.round(sum / n);
      }
    }
  }
  return { width: w, height: h, data: out };
}

const SHEET_WIDTH = 2400;
const GAP = 24;
const FRAME = 6;
const BACKGROUND = [0xe8, 0xe8, 0xe8, 0xff];
const FAILED = [0xd0, 0x20, 0x20, 0xff];

/** Lays the tiles out in rows, left to right, and writes the sheet to `out`; returns each tile's place. */
export function drawSheet(tiles, out) {
  const pictures = tiles.map((t) => ({ ...t, picture: halved(decodePng(fs.readFileSync(t.file))) }));
  let x = GAP;
  let y = GAP;
  let rowHeight = 0;
  let width = 0;
  for (const p of pictures) {
    const w = p.picture.width + 2 * FRAME;
    if (x > GAP && x + w + GAP > SHEET_WIDTH) {
      x = GAP;
      y += rowHeight + GAP;
      rowHeight = 0;
    }
    Object.assign(p, { x, y, width: w, height: p.picture.height + 2 * FRAME });
    x += w + GAP;
    rowHeight = Math.max(rowHeight, p.height);
    width = Math.max(width, x);
  }
  const height = y + rowHeight + GAP;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(BACKGROUND, i * 4);
  for (const p of pictures) {
    if (p.status !== 'expected') for (let yy = p.y; yy < p.y + p.height; yy++) for (let xx = p.x; xx < p.x + p.width; xx++) data.set(FAILED, (yy * width + xx) * 4);
    const { picture } = p;
    for (let yy = 0; yy < picture.height; yy++) {
      for (let xx = 0; xx < picture.width; xx++) {
        const from = (yy * picture.width + xx) * 4;
        const to = ((p.y + FRAME + yy) * width + p.x + FRAME + xx) * 4;
        const alpha = picture.data[from + 3] / 255;
        for (let k = 0; k < 3; k++) data[to + k] = Math.round(picture.data[from + k] * alpha + data[to + k] * (1 - alpha));
      }
    }
  }
  fs.writeFileSync(out, encodePng({ width, height, data }));
  return pictures;
}

/** `tanrei verify:component <component> [--fast]`. */
export async function verifyComponentCommand(args) {
  const fast = args.includes('--fast');
  const names = args.filter((a) => !a.startsWith('--'));
  if (names.length !== 1) {
    console.error('usage: pnpm verify:component <component> [--fast]');
    return false;
  }
  let plan;
  try {
    plan = planVerify(names[0], { fast });
  } catch (error) {
    console.error(`✖ ${error.message}`);
    return false;
  }
  const evidence = await runVerify(names[0], plan, { fast });
  const file = posix(path.join(EVIDENCE_DIR, names[0], 'evidence.json'));
  console.log(`\n${evidence.ok ? '✔' : '✖'} ${names[0]}: ${evidence.ok ? `${evidence.steps.length} steps passed` : `stopped at ${evidence.failedAt}`} in ${(evidence.durationMs / 60000).toFixed(1)} min — ${file}`);
  if (evidence.contactSheet.path) console.log(`  contact sheet: ${evidence.contactSheet.path}`);
  else console.log(`  contact sheet: none — ${evidence.contactSheet.note}`);
  return evidence.ok;
}
