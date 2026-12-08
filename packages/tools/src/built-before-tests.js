// A package's build output, written before another package's tests read it, and written once when runs overlap.
//
//   import { buildWhenStale, filesIn, runPackageScript } from '../../tools/src/built-before-tests.js';
//   buildWhenStale({ name: 'gallery-built', outputDir, inputs: () => [...], expected: () => [...], build: () => runPackageScript(dir, 'build') });
//
// A package's own test scripts (`playwright test`, `pnpm --filter <package> test`) run no turbo task, so a package
// whose tests read another package's build checks it first: when that build's output is missing, lacks a file it
// should hold, or is older than anything the build reads, it runs the build, before any test starts. Where the output
// is current it reads modification times and does nothing. A build that fails throws: no test is skipped for want of
// it.
//
// Two runs started at once in one checkout (a Playwright run and a Node test run, two agents) would both find the
// output stale, and one build would clean the directory the other is writing. So the check and the build run under an
// exclusive lock: a directory `<outputDir>.lock` beside the output, made with one `mkdir` (atomic: exactly one caller
// makes it), holding `owner.json` (pid, host, when). A caller that finds it taken waits, then checks again, and finds
// the output the first one built. A lock whose owner is gone (a run killed before it could remove it) is taken over:
// its pid is not alive on this host, or it is older than any build takes. The wait is bounded and its error names the
// owner. Everything is synchronous: Playwright's config calls this while it loads, before any test file does.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Every file under `dir` (recursively), or none where it does not exist. */
export const filesIn = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
    : [];

/**
 * Why `outputDir` must be built again, or null where it is current: it is empty or missing, a file of `expected` is
 * absent, or a file of `inputs` is newer than its oldest file. Paths in the reason are relative to `root`.
 * @param {{ outputDir: string, inputs: string[], expected?: string[], root?: string }} options
 * @returns {string | null}
 */
export function staleReason({ outputDir, inputs, expected = [], root = process.cwd() }) {
  const rel = (file) => path.relative(root, file);
  const outputs = filesIn(outputDir);
  if (outputs.length === 0) return `${rel(outputDir)} does not exist`;
  const absent = expected.find((file) => !fs.existsSync(file));
  if (absent) return `${rel(absent)} does not exist`;
  const oldest = Math.min(...outputs.map((file) => fs.statSync(file).mtimeMs));
  const newer = inputs.find((file) => fs.existsSync(file) && fs.statSync(file).mtimeMs > oldest);
  return newer ? `${rel(newer)} is newer than ${rel(outputDir)}` : null;
}

/** The lock directory for `outputDir`: beside it, so a build that removes the output leaves the lock alone. */
export const lockDirFor = (outputDir) => `${outputDir}.lock`;

const OWNER = 'owner.json';
/** How long a lock directory may stand without its owner file (the moment between `mkdir` and the write) before it is judged abandoned. */
const UNWRITTEN_MS = 10_000;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Whether a process with this id is alive on this host (EPERM: it is, and belongs to someone else). */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function readOwner(lock) {
  try {
    return fs.readFileSync(path.join(lock, OWNER), 'utf8');
  } catch {
    return null;
  }
}

/**
 * Why the lock at `lock` is abandoned, or null where its owner may still be at work (or the lock is gone).
 * @param {string} lock
 * @param {{ staleMs: number, now?: number }} options
 */
export function abandoned(lock, { staleMs, now = Date.now() }) {
  let since;
  try {
    since = fs.statSync(lock).mtimeMs;
  } catch {
    return null;
  }
  const text = readOwner(lock);
  if (text === null) return now - since > UNWRITTEN_MS ? `it has had no ${OWNER} for ${Math.round((now - since) / 1000)} s` : null;
  let owner;
  try {
    owner = JSON.parse(text);
  } catch {
    return now - since > UNWRITTEN_MS ? `its ${OWNER} is not JSON` : null;
  }
  if (owner.host === os.hostname() && Number.isInteger(owner.pid) && !alive(owner.pid)) return `pid ${owner.pid} is no longer running`;
  if (now - (owner.at ?? since) > staleMs) return `it was taken ${Math.round((now - (owner.at ?? since)) / 1000)} s ago, longer than any build takes`;
  return null;
}

/**
 * Take the lock at `lock`, waiting up to `timeoutMs` while another process holds it, and taking over one that is
 * abandoned. Returns the function that releases it.
 * @param {string} lock
 * @param {{ timeoutMs?: number, pollMs?: number, staleMs?: number, log?: (message: string) => void }} [options]
 * @returns {() => void}
 */
export function acquireLock(lock, { timeoutMs = 15 * 60_000, pollMs = 250, staleMs = 60 * 60_000, log = () => {} } = {}) {
  const deadline = Date.now() + timeoutMs;
  let told = false;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      const mine = JSON.stringify({ pid: process.pid, host: os.hostname(), at: Date.now() });
      fs.writeFileSync(path.join(lock, OWNER), mine);
      return () => {
        // Only a lock that is still this process's: one taken over as abandoned is another's now.
        if (readOwner(lock) === mine) fs.rmSync(lock, { recursive: true, force: true });
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const seen = readOwner(lock);
    const why = abandoned(lock, { staleMs });
    // Taken over by renaming it aside (one rename wins), and only while it still holds what was judged abandoned.
    if (why && readOwner(lock) === seen) {
      const aside = `${lock}.abandoned-${process.pid}-${Date.now()}`;
      try {
        fs.renameSync(lock, aside);
        fs.rmSync(aside, { recursive: true, force: true });
        log(`took over ${lock}: ${why}`);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      continue;
    }
    if (Date.now() >= deadline) throw new Error(`waited ${Math.round(timeoutMs / 1000)} s for ${lock}, held by ${seen ?? 'a process that has not written its owner yet'}; remove it if no build is running`);
    if (!told) {
      log(`waiting for ${lock}, held by ${seen ?? 'another process'}`);
      told = true;
    }
    sleep(pollMs);
  }
}

/**
 * Build `outputDir` when it is stale (`staleReason`), under its lock (above): the check runs again once the lock is
 * held, so a run that waited for another's build finds the output current and builds nothing.
 * @param {{
 *   name: string,                    // what the messages start with
 *   outputDir: string,
 *   inputs: () => string[],          // what the build reads (read under the lock)
 *   expected?: () => string[],       // files the output must hold
 *   build: () => void,               // runs the build; throws when it fails
 *   root?: string,
 *   lock?: Parameters<typeof acquireLock>[1],
 * }} options
 * @returns {{ built: boolean, reason: string | null }}
 */
export function buildWhenStale({ name, outputDir, inputs, expected = () => [], build, root = process.cwd(), lock = {} }) {
  const log = (message) => console.log(`${name}: ${message}`);
  const release = acquireLock(lockDirFor(outputDir), { log, ...lock });
  try {
    const reason = staleReason({ outputDir, inputs: inputs(), expected: expected(), root });
    if (!reason) return { built: false, reason: null };
    log(`${reason}; building`);
    build();
    return { built: true, reason };
  } finally {
    release();
  }
}

/**
 * Run a package's script by its text from package.json, in the package's folder with its node_modules/.bin first on
 * PATH, rather than through a package manager, so the pnpm found first on PATH (whatever its version) plays no part.
 * Throws when it fails.
 */
export function runPackageScript(packageDir, script) {
  const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  const text = manifest.scripts?.[script];
  if (!text) throw new Error(`${manifest.name} has no "${script}" script`);
  console.log(`running ${manifest.name}'s ${script}: ${text}`);
  const env = { ...process.env, PATH: [path.join(packageDir, 'node_modules/.bin'), process.env.PATH].join(path.delimiter) };
  const result = spawnSync(text, { cwd: packageDir, env, shell: true, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${manifest.name}'s ${script} failed (exit ${result.status ?? result.signal})`);
}
