// scripts/ci-like.sh removes the container it started when the run ends, and when the run is stopped: on SIGINT,
// SIGTERM or SIGHUP at once, even while a long step runs in the foreground, and through its watchdog when the script
// is killed with SIGKILL. It removes only its own container (by its name or the id `docker run` gave it) and never
// looks for others. Docker here is a stub on PATH that records its calls: no container is started.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { leavesNothingBehind, tempDir, throwawayGitEnv } from '../src/test-tmp.js';

leavesNothingBehind(after);
const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../scripts/ci-like.sh');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The stub's long-running processes (the "Playwright" step), killed when the file ends whatever happened. */
const sleepers = new Set();
after(() => {
  for (const pid of sleepers) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  }
});

/** A repository of the few files the script reads, with a stub `docker` first on PATH. */
function fakeRepository() {
  const dir = tempDir('ci-like');
  for (const sub of ['scripts', '.github/workflows', 'bin', 'tmp']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.copyFileSync(SCRIPT, path.join(dir, 'scripts/ci-like.sh'));
  fs.writeFileSync(path.join(dir, '.github/workflows/ci.yml'), 'container: mcr.microsoft.com/playwright:v1.0.0-noble\n');
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "packageManager": "pnpm@9.0.0" }\n');
  execFileSync('git', ['init', '-q'], { cwd: dir, env: throwawayGitEnv() });
  const log = path.join(dir, 'docker.log');
  const pids = path.join(dir, 'sleepers');
  // `run -d` prints an id; the Playwright step sleeps (STUB_SLEEP seconds) and exits with STUB_STATUS.
  fs.writeFileSync(
    path.join(dir, 'bin/docker'),
    `#!/bin/bash
printf '%s\\n' "$*" >> ${JSON.stringify(log)}
case "$1" in
  run) echo "c0ffee-$4" ;;
  exec) case "$*" in *playwright*) sleep "\${STUB_SLEEP:-30}" & echo $! >> ${JSON.stringify(pids)}; wait $!; exit "\${STUB_STATUS:-0}" ;; esac ;;
esac
exit 0
`,
    { mode: 0o755 },
  );
  return { dir, log, pids };
}

/** Starts the script in its own process group; resolves once its Playwright step is running. */
async function start(env = {}) {
  const repo = fakeRepository();
  const child = spawn('bash', ['scripts/ci-like.sh', 'src/x.test.ts'], {
    cwd: repo.dir,
    detached: true,
    stdio: 'ignore',
    env: { ...throwawayGitEnv(), PATH: `${repo.dir}/bin:${process.env.PATH}`, TMPDIR: path.join(repo.dir, 'tmp'), ...env },
  });
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));
  const calls = () => (fs.existsSync(repo.log) ? fs.readFileSync(repo.log, 'utf8').split('\n').filter(Boolean) : []);
  const running = () => fs.existsSync(repo.pids) && fs.readFileSync(repo.pids, 'utf8').trim() !== '';
  for (let i = 0; i < 200 && !running(); i++) await sleep(50);
  assert.ok(running(), `the run reached its Playwright step:\n${calls().join('\n')}`);
  for (const pid of fs.readFileSync(repo.pids, 'utf8').split('\n').filter(Boolean)) sleepers.add(Number(pid));
  const name = `tanrei-ci-like-${child.pid}`;
  return { child, exited, calls, name, id: `c0ffee-${name}` };
}

/** Waits up to `ms` for `done()`; the watchdog polls every two seconds. */
async function until(done, ms = 8000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms && !done(); ) await sleep(100);
  return done();
}

/** Every docker call that removes, stops or lists containers names this run's container (and nothing lists others). */
function onlyOwnContainer(calls, { name, id }) {
  const touching = calls.filter((c) => /^(rm|stop|kill|container|ps|prune|system)\b/.test(c));
  for (const call of touching) assert.match(call, /^rm -f \S+$/, `only \`docker rm -f <this run's container>\`: ${call}`);
  for (const call of touching) assert.ok([name, id].includes(call.split(' ')[2]), `${call} names this run's container (${name} / ${id})`);
}

for (const [signal, status] of [
  ['SIGTERM', 143],
  ['SIGHUP', 129],
  ['SIGINT', 130],
]) {
  test(`${signal} to the script while a step runs: it ends at once and removes its own container`, async () => {
    const run = await start();
    const t0 = Date.now();
    process.kill(run.child.pid, signal);
    const ended = await Promise.race([run.exited, sleep(5000).then(() => null)]);
    assert.deepEqual(ended, { code: status, signal: null }, `ended by ${signal} without waiting for the step (it sleeps 30 s)`);
    assert.ok(Date.now() - t0 < 5000);
    assert.ok(run.calls().includes(`rm -f ${run.name}`), `the EXIT trap removed ${run.name}:\n${run.calls().join('\n')}`);
    // The watchdog, too, finds the script gone and removes the same container by id.
    assert.ok(await until(() => run.calls().includes(`rm -f ${run.id}`)), 'the watchdog removed the container by id');
    onlyOwnContainer(run.calls(), run);
  });
}

test('SIGKILL of the whole process group (no trap runs): the watchdog removes the container by id', async () => {
  const run = await start();
  process.kill(-run.child.pid, 'SIGKILL');
  assert.deepEqual(await run.exited, { code: null, signal: 'SIGKILL' });
  assert.ok(await until(() => run.calls().includes(`rm -f ${run.id}`)), `the watchdog removed ${run.id}:\n${run.calls().join('\n')}`);
  assert.ok(!run.calls().includes(`rm -f ${run.name}`), 'no trap ran');
  onlyOwnContainer(run.calls(), run);
});

test('a run that ends by itself returns the tests’ status and removes its own container', async () => {
  const run = await start({ STUB_SLEEP: '0.5', STUB_STATUS: '3' });
  assert.deepEqual(await run.exited, { code: 3, signal: null });
  assert.ok(run.calls().includes(`rm -f ${run.name}`));
  assert.ok(await until(() => run.calls().includes(`rm -f ${run.id}`)));
  onlyOwnContainer(run.calls(), run);
});

test('CI_LIKE_KEEP=1 keeps the container: no trap and no watchdog removes it, even on a signal', async () => {
  const run = await start({ CI_LIKE_KEEP: '1' });
  process.kill(run.child.pid, 'SIGTERM');
  assert.deepEqual(await run.exited, { code: 143, signal: null });
  await sleep(2500);
  assert.deepEqual(
    run.calls().filter((c) => c.startsWith('rm')),
    [],
  );
});
