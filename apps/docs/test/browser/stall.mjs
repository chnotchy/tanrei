// What a page and the machine report once a wait for frames has run out (`settle` and `settlePage` in launch.mjs).
//
// In CI's WebKit (Linux, x86_64) a settle wait now and then fails with "frames not drawn in 5 s" while the page's
// thread is free: its timers run, nothing it asked for is outstanding, and no frame comes. It has not been seen on an
// arm64 container, nor in WebKit on a Mac, so what the page and the machine were doing is read where it happens: the
// failure's message says it.
//
// - the machine: its load, its busiest threads at that moment (`top -H`) and its processes (`ps`), to tell a browser
//   whose other threads hold the CPU from one that is idle;
// - the page: how long the next frame asked from it takes, with a 20 ms timer's beats (is its thread free?) and the
//   animation timeline beside it (does it move without frames?), its visibility, focus, scroll and size;
// - a screenshot's time, then a frame asked after it: whether drawing the page from the browser's side lets its frames
//   come again.
//
// It runs only after such a wait has failed, and changes nothing of the wait or of the test's result: the test fails
// with the same error, the report appended. It never throws: a tool the machine lacks, a page that does not answer and
// a screenshot that fails are each said in a line, or left out, and the report keeps what it read.

import { execFileSync } from 'node:child_process';

/** How long the frame asked after the failed wait is waited for, and the one asked after the screenshot. */
export const STALL_READS = { frame: 15_000, afterShot: 5_000, screenshot: 15_000, answer: 5_000 };

/**
 * The output of a command of the machine, or null where it is not there or fails (a Mac's `top` takes no `-H`, a
 * slim image has no `ps`).
 * @param {string} command
 * @param {string[]} args
 * @returns {string | null}
 */
export function runTool(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', timeout: 10_000, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/**
 * The machine's load, its busiest threads now and its processes, each where the machine has the tool for it.
 * @param {typeof runTool} run
 * @returns {string[]}
 */
export function machineState(run = runTool) {
  const lines = [];
  const load = run('cat', ['/proc/loadavg']);
  if (load) lines.push(`load average: ${load.trim()}`);
  const top = run('top', ['-H', '-b', '-n', '1', '-w', '220', '-o', '%CPU'])?.split('\n');
  if (top?.length > 6) lines.push(...top.slice(0, 5), 'busiest threads now:', ...top.slice(6).filter((line) => line.trim()).slice(0, 30));
  const ps = run('ps', ['-eo', 'pid,ppid,etimes,pcpu,rss,nlwp,comm', '--sort=-pcpu']);
  if (ps) lines.push('processes (%cpu over their lifetime):', ...ps.split('\n').filter((line) => line.trim()).slice(0, 25));
  return lines;
}

/**
 * In the page: how long the next frame takes (at most `ms`), with a 20 ms timer's beats and the animation timeline
 * beside it. Self-contained: Playwright sends its source to the page.
 * @param {number} ms
 */
export async function nextFrame(ms) {
  const start = performance.now();
  const beats = [];
  const timer = setInterval(() => beats.push(performance.now() - start), 20);
  const timeline = () => (document.timeline?.currentTime == null ? null : Math.round(document.timeline.currentTime));
  const before = timeline();
  const frame = await Promise.race([
    new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now() - start))),
    new Promise((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
  clearInterval(timer);
  const gaps = beats.map((at, i) => at - (i ? beats[i - 1] : 0));
  return {
    frameAfter: frame === null ? `none in ${ms} ms` : `${Math.round(frame)} ms`,
    beats: beats.length,
    longestBeatGap: Math.round(Math.max(0, ...gaps)),
    timeline: `${before} → ${timeline()}`,
    visibility: document.visibilityState,
    focus: document.hasFocus?.() ?? null,
    readyState: document.readyState,
    scrollY: Math.round(globalThis.scrollY ?? 0),
    size: `${globalThis.innerWidth}x${globalThis.innerHeight}`,
    elements: document.getElementsByTagName?.('*').length ?? null,
    animations: document.getAnimations?.().length ?? null,
  };
}

/** `promise`, or `otherwise` once `ms` have passed. */
async function within(ms, promise, otherwise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((resolve) => (timer = setTimeout(() => resolve(otherwise), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * For a settle wait that failed with `lost`: where it says frames were not drawn, the report (a newline first, to be
 * appended to the failure's message); for any other failure, nothing.
 * @param {{ evaluate: Function, screenshot: Function }} page
 * @param {string} lost what the wait said did not come
 * @param {{ run?: typeof runTool, reads?: typeof STALL_READS }} [options]
 * @returns {Promise<string>}
 */
export async function stallReport(page, lost, { run = runTool, reads = STALL_READS } = {}) {
  if (!/not drawn/.test(lost)) return '';
  const lines = ['', '--- what the page and the machine reported once the frames did not come ---', `at ${new Date().toISOString()}`];
  const machine = () => {
    try {
      lines.push(...machineState(run));
    } catch (cause) {
      lines.push(`the machine not read: ${String(cause).split('\n')[0]}`);
    }
  };
  const ask = async (label, ms) => {
    try {
      const answer = await within(ms + reads.answer, page.evaluate(nextFrame, ms), null);
      lines.push(`${label}: ${answer === null ? `no answer from the page in ${(ms + reads.answer) / 1000} s` : JSON.stringify(answer)}`);
    } catch (cause) {
      lines.push(`${label}: not read: ${String(cause).split('\n')[0]}`);
    }
  };
  machine();
  await ask('the frame asked after the failed wait', reads.frame);
  machine();
  const shot = Date.now();
  try {
    await page.screenshot({ timeout: reads.screenshot });
    lines.push(`a screenshot took ${Date.now() - shot} ms`);
  } catch (cause) {
    lines.push(`a screenshot failed after ${Date.now() - shot} ms: ${String(cause).split('\n')[0]}`);
  }
  await ask('the frame asked after the screenshot', reads.afterShot);
  lines.push('--- end of the report ---');
  return lines.join('\n');
}
