// A build another package's tests read is written when stale, and once when two runs start at once
// (src/built-before-tests.js).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { acquireLock, buildWhenStale, lockDirFor, staleReason } from '../src/built-before-tests.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after);

const helper = pathToFileURL(path.resolve(import.meta.dirname, '../src/built-before-tests.js')).href;
const quiet = (fn) => {
  const log = console.log;
  console.log = () => {};
  try {
    return fn();
  } finally {
    console.log = log;
  }
};

/** A package's input and an output dir holding one file, the input `inputAge` ms older than the output. */
function tree({ built = true, inputAge = 60_000 } = {}) {
  const root = tempDir('built-before-tests');
  const input = path.join(root, 'src/input.txt');
  const out = path.join(root, 'dist');
  fs.mkdirSync(path.dirname(input), { recursive: true });
  fs.writeFileSync(input, 'source');
  if (built) {
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'output.txt'), 'built');
    const now = Date.now() / 1000;
    fs.utimesSync(input, now - inputAge / 1000, now - inputAge / 1000);
  }
  return { root, input, out };
}

test('a current output is not built again, and the lock is gone afterwards', () => {
  const { root, input, out } = tree();
  let builds = 0;
  const result = quiet(() => buildWhenStale({ name: 't', outputDir: out, inputs: () => [input], root, build: () => builds++ }));
  assert.deepEqual(result, { built: false, reason: null });
  assert.equal(builds, 0);
  assert.equal(fs.existsSync(lockDirFor(out)), false);
});

test('a missing output, a missing expected file or a newer input makes it stale', () => {
  const { root, input, out } = tree({ built: false });
  assert.equal(staleReason({ outputDir: out, inputs: [input], root }), 'dist does not exist');
  const fresh = tree();
  assert.equal(staleReason({ outputDir: fresh.out, inputs: [fresh.input], expected: [path.join(fresh.out, 'other.css')], root: fresh.root }), 'dist/other.css does not exist');
  const now = Date.now() / 1000;
  fs.utimesSync(fresh.input, now + 60, now + 60);
  assert.equal(staleReason({ outputDir: fresh.out, inputs: [fresh.input], root: fresh.root }), 'src/input.txt is newer than dist');
});

test('a build that fails throws, and leaves the lock free', () => {
  const { root, input, out } = tree({ built: false });
  assert.throws(() => quiet(() => buildWhenStale({ name: 't', outputDir: out, inputs: () => [input], root, build: () => { throw new Error('exit 2'); } })), /exit 2/);
  assert.equal(fs.existsSync(lockDirFor(out)), false);
});

/** Run buildWhenStale in a process of its own; its build takes `ms`, counts itself in `count` and writes the output. */
function caller({ out, input, root, count, ms }) {
  const code = `
    import fs from 'node:fs';
    import { buildWhenStale } from ${JSON.stringify(helper)};
    const result = buildWhenStale({ name: 'child', outputDir: ${JSON.stringify(out)}, inputs: () => [${JSON.stringify(input)}], root: ${JSON.stringify(root)},
      lock: { pollMs: 20 },
      build: () => {
        fs.appendFileSync(${JSON.stringify(count)}, process.pid + '\\n');
        fs.rmSync(${JSON.stringify(out)}, { recursive: true, force: true });
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms});
        fs.mkdirSync(${JSON.stringify(out)});
        fs.writeFileSync(${JSON.stringify(out)} + '/output.txt', 'built');
      } });
    console.log('result ' + JSON.stringify(result));`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

test('two callers started at once: one builds, the other waits and finds the output current', async () => {
  const { root, input, out } = tree({ built: false });
  const count = path.join(root, 'builds.txt');
  const runs = await Promise.all([caller({ out, input, root, count, ms: 400 }), caller({ out, input, root, count, ms: 400 })]);
  for (const run of runs) assert.equal(run.status, 0, run.stderr);
  assert.equal(fs.readFileSync(count, 'utf8').trim().split('\n').length, 1, 'the build ran once');
  const results = runs.map((run) => JSON.parse(/^result (.*)$/m.exec(run.stdout)[1]).built).sort();
  assert.deepEqual(results, [false, true]);
  assert.match(runs.find((run) => /result \{"built":false/.test(run.stdout)).stdout, /child: waiting for .*dist\.lock/);
  assert.equal(fs.existsSync(lockDirFor(out)), false);
});

test('a lock left by a process that is no longer running is taken over', () => {
  const { root, input, out } = tree({ built: false });
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  const lock = lockDirFor(out);
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: dead, host: os.hostname(), at: Date.now() }));
  const messages = [];
  const log = console.log;
  console.log = (message) => messages.push(message);
  let builds = 0;
  try {
    const result = buildWhenStale({ name: 't', outputDir: out, inputs: () => [input], root, lock: { timeoutMs: 2_000, pollMs: 20 }, build: () => builds++ });
    assert.equal(result.built, true);
  } finally {
    console.log = log;
  }
  assert.equal(builds, 1);
  assert.ok(messages.some((message) => message.includes(`pid ${dead} is no longer running`)), messages.join('\n'));
  assert.equal(fs.existsSync(lock), false);
  assert.deepEqual(fs.readdirSync(root).filter((name) => name.includes('abandoned')), []);
});

test('a lock held by a live process is waited for, up to the limit, and the error names its owner', () => {
  const { out } = tree({ built: false });
  const lock = lockDirFor(out);
  const release = acquireLock(lock);
  try {
    assert.throws(() => acquireLock(lock, { timeoutMs: 100, pollMs: 20 }), new RegExp(`waited 0 s for .*held by .*"pid":${process.pid}`));
  } finally {
    release();
  }
  assert.equal(fs.existsSync(lock), false);
});

test('a lock older than any build takes is taken over even when its pid is alive', () => {
  const { out } = tree({ built: false });
  const lock = lockDirFor(out);
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, host: os.hostname(), at: Date.now() - 120_000 }));
  const release = acquireLock(lock, { timeoutMs: 1_000, pollMs: 20, staleMs: 60_000 });
  assert.equal(JSON.parse(fs.readFileSync(path.join(lock, 'owner.json'), 'utf8')).at > Date.now() - 10_000, true);
  release();
  assert.equal(fs.existsSync(lock), false);
});
