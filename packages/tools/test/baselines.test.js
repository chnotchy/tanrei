// Blank baselines: the PNG reader undoes every filter and colour type the platforms write, a one-colour image is
// refused unless it is listed with a reason, the list holds only what is true, and only the baselines a change adds are
// read (staged ones from the index).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { after, test } from 'node:test';
import { BLANK_LIST, UNIFORM_SHARE, addedBaselines, blankBaselineProblems, blankList, decodePng, dominantShare, isBaseline } from '../src/baselines.js';
import { REPO_ROOT } from '../src/conventions.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after);

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(type, 'latin1'), body])), 0);
  return Buffer.concat([head, body, crc]);
}

/**
 * A PNG of `width` × `height` whose pixel (x, y) is `pixel(x, y)` (an array of samples), written with colour type
 * `colorType` and each row filtered by `filter(y)` — so the reader is proven against all five filters.
 */
function png(width, height, pixel, { colorType = 6, filter = (y) => y % 5, palette } = {}) {
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const stride = width * channels;
  const rows = [];
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const line = Buffer.from(Array.from({ length: width }, (_, x) => pixel(x, y)).flat());
    const f = filter(y);
    const out = Buffer.alloc(stride + 1);
    out[0] = f;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][f];
      out[i + 1] = (line[i] - predictor) & 0xff;
    }
    rows.push(out);
    prev = line;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    ...(palette ? [chunk('PLTE', Buffer.from(palette))] : []),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const WHITE = [255, 255, 255, 255];
const blank = (w = 40, h = 20) => png(w, h, () => WHITE);
/** A 40 × 20 image with a 4 × 4 square: 2 % of it drawn. */
const drawn = () => png(40, 20, (x, y) => (x >= 10 && x < 14 && y >= 8 && y < 12 ? [20, 40, 200, 255] : WHITE));

test('the reader undoes every filter and colour type: the pixels come back as written', () => {
  const pixel = (x, y) => [(x * 37 + y * 11) & 0xff, (x * 5) & 0xff, (y * 90) & 0xff, 255 - x];
  for (const filter of [0, 1, 2, 3, 4]) {
    const image = decodePng(png(13, 7, pixel, { filter: () => filter }));
    assert.deepEqual([...image.pixels.subarray(0, 8)], [...pixel(0, 0), ...pixel(1, 0)], `filter ${filter}`);
    assert.deepEqual([...image.pixels.subarray(image.pixels.length - 4)], pixel(12, 6), `filter ${filter}`);
  }
  assert.equal(decodePng(png(5, 5, () => [9, 9, 9], { colorType: 2 })).channels, 3);
  assert.equal(decodePng(png(5, 5, () => [9], { colorType: 0 })).channels, 1);
  assert.equal(decodePng(png(5, 5, () => [9, 200], { colorType: 4 })).channels, 2);
  assert.equal(decodePng(png(5, 5, () => [0], { colorType: 3, palette: [1, 2, 3] })).channels, 1);
  assert.throws(() => decodePng(Buffer.from('not a png')), /not a PNG/);
  const interlaced = png(4, 4, () => WHITE);
  interlaced[8 + 8 + 12] = 1; // IHDR's interlace byte (the CRC is not checked)
  assert.throws(() => decodePng(interlaced), /interlaced/);
});

test('the share of the majority colour: 100 % for a blank image, the measured threshold between', () => {
  assert.equal(dominantShare(decodePng(blank())), 1);
  assert.equal(dominantShare(decodePng(drawn())), 1 - 16 / 800);
  assert.equal(UNIFORM_SHARE, 0.999);
  // One pixel of 1,200 drawn is 99.92 %: above the threshold. Two are 99.83 %: below it.
  const dots = (n) => png(40, 30, (x, y) => (y === 0 && x < n ? [0, 0, 0, 255] : WHITE));
  assert.ok(dominantShare(decodePng(dots(1))) > UNIFORM_SHARE);
  assert.ok(dominantShare(decodePng(dots(2))) <= UNIFORM_SHARE);
});

function sandbox(files) {
  const root = tempDir('baselines');
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  }
  return root;
}

test('a blank baseline is refused unless listed with a reason; the list holds only what is true', () => {
  const root = sandbox({
    'packages/web/snapshots/a/blank.png': blank(),
    'packages/web/snapshots/a/drawn.png': drawn(),
    'packages/web/snapshots/a/meant.png': blank(),
    'packages/web/snapshots/a/broken.png': Buffer.from('nope'),
  });
  const read = (rel) => (fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel)) : null);
  const files = ['packages/web/snapshots/a/blank.png', 'packages/web/snapshots/a/drawn.png', 'packages/web/snapshots/a/meant.png', 'packages/web/snapshots/a/broken.png'];
  const listed = new Map([['packages/web/snapshots/a/meant.png', 'The fixture waits and draws nothing, by its spec.']]);
  const problems = blankBaselineProblems(files, root, { listed, read });
  assert.equal(problems.length, 2, problems.join('\n'));
  assert.match(problems[0], /^packages\/web\/snapshots\/a\/blank\.png: one colour covers 100\.00 % of it — a blank capture\? Open it/);
  assert.match(problems[1], /^packages\/web\/snapshots\/a\/broken\.png: cannot be read as a baseline \(not a PNG\)/);

  const stale = blankBaselineProblems([], root, { read, listed: new Map([['packages/web/snapshots/a/drawn.png', 'It used to show nothing at all.'], ['packages/web/snapshots/a/gone.png', 'A fixture that was removed.'], ['packages/web/snapshots/a/meant.png', 'short']]) });
  assert.deepEqual(stale, [
    `${BLANK_LIST}: packages/web/snapshots/a/drawn.png is not near-uniform any more (98.00 %) — remove it from the list`,
    `${BLANK_LIST}: packages/web/snapshots/a/gone.png does not exist — remove it from the list`,
    `${BLANK_LIST}: packages/web/snapshots/a/meant.png needs a reason (why the fixture shows nothing)`,
  ]);
});

test("this repository's list is true: each listed baseline exists, is near-uniform and says why", () => {
  const listed = blankList();
  assert.ok(listed.size >= 1);
  assert.deepEqual(blankBaselineProblems([], REPO_ROOT, { listed }), []);
});

test('only baselines are read: the four platforms\' snapshot directories, PNG files', () => {
  for (const rel of ['packages/web/snapshots/button/filled.png', 'packages/compose/tanrei/src/test/snapshots/chip/x.png', 'packages/flutter/test/components/goldens/menu/x.png', 'packages/swiftui/Tests/TanreiTests/__Snapshots__/TanreiMenuTests/x.png'])
    assert.ok(isBaseline(rel), rel);
  for (const rel of ['packages/web/test/fixtures/x.png', 'design/brand/mark.png', 'packages/web/snapshots/button/notes.md']) assert.ok(!isBaseline(rel), rel);
});

test('the baselines a change adds: committed since the merge base, staged, untracked; the index under the pre-commit hook', () => {
  const root = tempDir('baselines-git');
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  const put = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  put('packages/web/snapshots/a/old.png', blank());
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'change');
  put('packages/web/snapshots/a/committed.png', drawn());
  git('add', '-A');
  git('commit', '-q', '-m', 'a committed baseline');
  put('packages/web/snapshots/a/staged.png', blank());
  git('add', 'packages/web/snapshots/a/staged.png');
  put('packages/web/snapshots/a/untracked.png', blank());
  put('packages/web/snapshots/a/old.png', drawn()); // changed, not added
  const all = addedBaselines(root, { staged: false });
  assert.deepEqual(all.files, ['packages/web/snapshots/a/committed.png', 'packages/web/snapshots/a/staged.png', 'packages/web/snapshots/a/untracked.png']);
  assert.match(all.base, /^[0-9a-f]{40}$/);
  assert.deepEqual(addedBaselines(root, { staged: true }).files, ['packages/web/snapshots/a/staged.png']);
});
