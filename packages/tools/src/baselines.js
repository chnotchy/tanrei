// Snapshot baselines that show nothing. A recorded baseline that is one colour is a screenshot of a blank page or of a
// fixture that never rendered: a test compared against it passes while the component is gone. One such image passed a
// review that sampled its batch, so this reads every baseline a change adds, not a sample.
//
// A baseline is near-uniform when one colour covers more than UNIFORM_SHARE of its pixels. A fixture that is meant to
// show nothing is listed, with the reason, in packages/tools/blank-baselines.json.
//
// What is read: PNG files under a baseline directory (BASELINE_DIRS) that the change adds — in the index under the
// pre-commit hook (TANREI_CHECK_STAGED=1, read from the index), else against the merge base with main, staged or not,
// plus untracked ones. Decoding needs no dependency: Node's zlib inflates the image data and the PNG filters are undone
// here.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { newFixtures } from './checks.js';
import { REPO_ROOT, STAGED } from './conventions.js';

/**
 * The share of the pixels one colour may cover. Measured on the 4,282 baselines of 2026-12-02: one is above it (the
 * skeleton waiting for its show delay, which draws nothing by its spec: listed); the next is a vertical divider inset at
 * both ends, at 99.88 %, and 75 legitimate ones are above 99 % (dividers, icon-only links, a popover in a wide frame).
 * A lower share would refuse real components; a blank capture is 100 %.
 */
export const UNIFORM_SHARE = 0.999;

/** Where each platform's baselines live: Playwright (web), Paparazzi (Compose), Flutter goldens, swift-snapshot-testing. */
export const BASELINE_DIRS = [
  /^packages\/web\/snapshots\//,
  /^packages\/compose\/tanrei\/src\/test\/snapshots\//,
  /^packages\/flutter\/test\/components\/goldens\//,
  /^packages\/swiftui\/Tests\/TanreiTests\/__Snapshots__\//,
];

export const BLANK_LIST = 'packages/tools/blank-baselines.json';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Samples per pixel by PNG colour type. */
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/**
 * Decodes a non-interlaced PNG of bit depth 8 or 16: { width, height, channels, bytesPerSample, pixels } where `pixels`
 * holds the unfiltered rows. Throws on anything else (the error names what it cannot read).
 */
export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let offset = 8;
  let header;
  let palette = null;
  const data = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colorType: body[9], interlace: body[12] };
    else if (type === 'PLTE') palette = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (!header) throw new Error('no IHDR chunk');
  const { width, height, depth, colorType, interlace } = header;
  const channels = CHANNELS[colorType];
  if (!channels) throw new Error(`colour type ${colorType} is not a PNG colour type`);
  if (interlace) throw new Error('interlaced PNG (not read)');
  if (depth !== 8 && depth !== 16) throw new Error(`bit depth ${depth} (only 8 and 16 are read)`);
  if (colorType === 3 && !palette) throw new Error('palette image without PLTE');
  const bytesPerSample = depth / 8;
  const bpp = channels * bytesPerSample;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(data));
  if (raw.length < height * (stride + 1)) throw new Error('image data shorter than the image');
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`row ${y}: filter ${filter} is not a PNG filter`);
      out[x] = v & 0xff;
    }
  }
  return { width, height, channels, bytesPerSample, pixels };
}

/**
 * The share of the pixels (0–1) that the majority colour covers, of a decoded image: exact whenever one colour covers
 * more than half of them (the only case the check asks about), and a lower bound otherwise. One pass finds the only
 * colour that can be a majority (Boyer–Moore), a second counts it — no table of colours.
 */
export function dominantShare({ width, height, channels, bytesPerSample, pixels }) {
  const n = width * height;
  if (!n) return 1;
  const bpp = channels * bytesPerSample;
  const same = (i, j) => {
    for (let k = 0; k < bpp; k++) if (pixels[i + k] !== pixels[j + k]) return false;
    return true;
  };
  let candidate = 0;
  let votes = 0;
  for (let i = 0; i < pixels.length; i += bpp) {
    if (votes === 0) {
      candidate = i;
      votes = 1;
    } else if (same(i, candidate)) votes++;
    else votes--;
  }
  let count = 0;
  for (let i = 0; i < pixels.length; i += bpp) if (same(i, candidate)) count++;
  return count / n;
}

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const lines = (text) => text.split('\n').filter(Boolean);
export const isBaseline = (rel) => rel.endsWith('.png') && BASELINE_DIRS.some((d) => d.test(rel));

/** The merge base with the default branch, or null when there is none to read (a shallow clone without it). */
export function mergeBase(root = REPO_ROOT) {
  for (const ref of ['origin/main', 'main']) {
    try {
      return git(['merge-base', 'HEAD', ref], root).trim();
    } catch {
      // try the next
    }
  }
  return null;
}

/**
 * The baselines a change adds, from `root`: { files, base } — added in the index under the pre-commit hook, else added
 * since the merge base with main (committed, staged or not) and untracked. base is null when no merge base was found:
 * then only untracked and staged additions are seen.
 */
export function addedBaselines(root = REPO_ROOT, { staged = STAGED } = {}) {
  if (staged) return { files: lines(git(['diff', '--cached', '--name-only', '--diff-filter=A'], root)).filter(isBaseline), base: 'index' };
  const base = mergeBase(root);
  const added = new Set(lines(git(['ls-files', '--others', '--exclude-standard', '--', '*.png'], root)));
  for (const f of lines(git(['diff', '--cached', '--name-only', '--diff-filter=A'], root))) added.add(f);
  if (base) for (const f of lines(git(['diff', '--name-only', '--diff-filter=A', base], root))) added.add(f);
  return { files: [...added].filter(isBaseline).sort(), base };
}

/** The listed blank fixtures: path → reason. */
export function blankList(root = REPO_ROOT) {
  const file = path.join(root, BLANK_LIST);
  if (!fs.existsSync(file)) return new Map();
  return new Map(JSON.parse(fs.readFileSync(file, 'utf8')).baselines.map((b) => [b.path, b.reason]));
}

/** Reads a file from the working tree, or from the git index when `staged`; null when it is not there. */
export function reader(root = REPO_ROOT, { staged = STAGED } = {}) {
  return (rel) => {
    if (staged) {
      try {
        return execFileSync('git', ['cat-file', 'blob', `:${rel}`], { cwd: root, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        return null;
      }
    }
    const file = path.join(root, rel);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  };
}

/** The share of `buffer`'s majority colour, or the Error that kept it from being read. */
function shareOf(buffer) {
  try {
    return dominantShare(decodePng(buffer));
  } catch (error) {
    return error;
  }
}

/**
 * Problems with the baselines `files` (paths from `root`): one near-uniform that is not listed blank, one that cannot be
 * read, a listed one that is gone or no longer near-uniform, and a list entry without a reason. The list holds only
 * what is true.
 */
export function blankBaselineProblems(files, root = REPO_ROOT, { listed = blankList(root), read = reader(root) } = {}) {
  const problems = [];
  for (const rel of files) {
    const buffer = read(rel);
    if (!buffer) continue;
    const share = shareOf(buffer);
    if (share instanceof Error) problems.push(`${rel}: cannot be read as a baseline (${share.message})`);
    else if (share > UNIFORM_SHARE && !listed.has(rel)) {
      problems.push(`${rel}: one colour covers ${(share * 100).toFixed(2)} % of it — a blank capture? Open it; if the fixture is meant to show nothing, list it in ${BLANK_LIST} with the reason`);
    }
  }
  for (const [rel, reason] of listed) {
    if (typeof reason !== 'string' || reason.length < 12) problems.push(`${BLANK_LIST}: ${rel} needs a reason (why the fixture shows nothing)`);
    const buffer = read(rel);
    if (!buffer) {
      problems.push(`${BLANK_LIST}: ${rel} does not exist — remove it from the list`);
      continue;
    }
    const share = shareOf(buffer);
    if (share instanceof Error) problems.push(`${BLANK_LIST}: ${rel} cannot be read (${share.message})`);
    else if (share <= UNIFORM_SHARE) problems.push(`${BLANK_LIST}: ${rel} is not near-uniform any more (${(share * 100).toFixed(2)} %) — remove it from the list`);
  }
  return problems;
}

/** The check `validate` runs: the baselines this change adds. */
export const addedBaselineProblems = (root = REPO_ROOT, { staged = STAGED } = {}) =>
  blankBaselineProblems(addedBaselines(root, { staged }).files, root, { read: reader(root, { staged }) });

/**
 * Whether a missing baseline of a fixture new on the branch may wait: only under a local git hook
 * (TANREI_LOCAL_HOOK=1, set in lefthook.yml), never on CI. A web baseline is recorded on CI's machine by the
 * record-baselines workflow, which needs the fixture pushed first; CI keeps refusing the branch until it is recorded.
 */
export const baselinesMayWait = (env = process.env) => env.TANREI_LOCAL_HOOK === '1' && !env.CI;

/**
 * `isNew(file, platform, fixtureId)` for `parityFindings`: the fixture's baseline was not required where the branch
 * left main (`newFixtures`). With no merge base to read, nothing is new.
 */
export function newOnBranch(root = REPO_ROOT, base = mergeBase(root)) {
  if (!base) return () => false;
  const specs = new Map();
  const baseSpec = (file) => {
    if (!specs.has(file)) {
      let spec = null;
      try {
        spec = JSON.parse(git(['show', `${base}:${file}`], root));
      } catch {
        // The spec is new on the branch.
      }
      specs.set(file, spec);
    }
    return specs.get(file);
  };
  return (file, platform, id) => newFixtures(baseSpec(file), { fixtures: [{ id }] }, platform).has(id);
}

/** The lines a local hook prints for the baselines still to record, with the command that records them. */
export function toRecordLines(toRecord, branch = '<branch>') {
  if (!toRecord.length) return [];
  const platforms = [...new Set(toRecord.map((r) => r.platform))].sort().join(',');
  const filter = [...new Set(toRecord.map((r) => r.component))].sort().join(',');
  return [
    `⚠ baselines to record: ${toRecord.length} fixture(s) new on this branch have none; CI fails until they are recorded. After the push:`,
    `  gh workflow run record-baselines.yml --ref ${branch} -f platforms=${platforms} -f filter=${filter} -f reason="<what changed and why>"`,
    ...toRecord.map((r) => `  - ${r.file} [${r.platform}]: fixture "${r.fixture}" (${r.snapshot})`),
  ];
}
