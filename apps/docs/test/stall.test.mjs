// What a settle wait's failure reports once frames were not drawn (test/browser/stall.mjs), without a browser: the
// page is a stand-in whose `evaluate` runs the function against stand-ins of the page's globals, and whose frames
// never come. The report is read on a stalled page, says nothing for another failure, and never throws: not where the
// machine lacks the tools it reads, nor where the page and its screenshot fail.
//
//   node --test test/stall.test.mjs
import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { machineState, runTool, stallReport } from './browser/stall.mjs';

const READS = { frame: 40, afterShot: 40, screenshot: 40, answer: 200 };
const GLOBALS = ['document', 'requestAnimationFrame', 'innerWidth', 'innerHeight', 'scrollY'];
const saved = Object.fromEntries(GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

afterEach(() => {
  for (const name of GLOBALS) {
    if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
    else delete globalThis[name];
  }
});

/** A page whose frames never come (or do, after `frameAfter` ms), its screenshot as `screenshot` makes it. */
function stalledPage({ frameAfter = null, screenshot = async () => {} } = {}) {
  let time = 1_000;
  globalThis.document = {
    visibilityState: 'visible',
    readyState: 'complete',
    hasFocus: () => true,
    timeline: { get currentTime() { return (time += 1); } },
    getElementsByTagName: () => ({ length: 1234 }),
    getAnimations: () => [],
  };
  globalThis.requestAnimationFrame = (callback) => (frameAfter === null ? 0 : setTimeout(() => callback(performance.now()), frameAfter));
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900, scrollY: 4321 });
  const shots = [];
  return {
    shots,
    evaluate: async (fn, arg) => fn(arg),
    screenshot: async (options) => {
      shots.push(options);
      return screenshot(options);
    },
  };
}

/** A machine whose tools all answer with a line of their own. */
const tools = (command) => ({ cat: '1.00 2.00 3.00 4/500 99\n', top: ['top - head', 'Threads', '%Cpu', 'MiB Mem', 'MiB Swap', '', '  PID USER COMMAND', '  10 pw WPEWebProcess', '  11 pw CompositingRunLoop'].join('\n'), ps: '  PID COMMAND\n   10 WPEWebProcess\n' })[command] ?? null;

describe('stallReport', () => {
  test('on a page whose frames stopped, it reads the machine, the next frame that does not come, a screenshot and a frame after it', async () => {
    const page = stalledPage();
    const report = await stallReport(page, '4 frames not drawn in 5 s (the document visible)', { run: tools, reads: READS });
    assert.match(report, /^\n--- what the page and the machine reported once the frames did not come ---/);
    assert.match(report, /load average: 1\.00 2\.00 3\.00/);
    assert.match(report, /busiest threads now:\n {2}PID USER COMMAND\n {2}10 pw WPEWebProcess/);
    assert.match(report, /processes \(%cpu over their lifetime\):\n {2}PID COMMAND/);
    assert.match(report, /the frame asked after the failed wait: \{"frameAfter":"none in 40 ms","beats":\d+,"longestBeatGap":\d+,"timeline":"\d+ → \d+","visibility":"visible","focus":true,"readyState":"complete","scrollY":4321,"size":"1440x900","elements":1234,"animations":0\}/);
    assert.match(report, /a screenshot took \d+ ms/);
    assert.match(report, /the frame asked after the screenshot: \{"frameAfter":"none in 40 ms"/);
    assert.match(report, /--- end of the report ---$/);
    assert.deepEqual(page.shots, [{ timeout: 40 }]);
  });

  test('says when the frame comes after all', async () => {
    const report = await stallReport(stalledPage({ frameAfter: 5 }), '2 frames not drawn in 5 s (the document visible)', { run: tools, reads: READS });
    assert.match(report, /the frame asked after the failed wait: \{"frameAfter":"\d+ ms"/);
  });

  test('says nothing for a wait that failed on something else than frames', async () => {
    const page = stalledPage();
    assert.equal(await stallReport(page, 'document.fonts.ready not resolved after 10 s', { run: tools, reads: READS }), '');
    assert.deepEqual(page.shots, []);
  });

  test('leaves out what the machine has no tool for, and does not throw', async () => {
    const report = await stallReport(stalledPage(), '2 frames not drawn in 5 s (the document visible)', { run: () => null, reads: READS });
    assert.doesNotMatch(report, /load average|busiest threads|processes/);
    assert.match(report, /the frame asked after the failed wait: \{"frameAfter":"none in 40 ms"/);
  });

  test('does not throw where reading the machine throws, the page does not answer and the screenshot fails', async () => {
    const page = stalledPage({ screenshot: async () => { throw new Error('Target page, context or browser has been closed'); } });
    page.evaluate = async () => { throw new Error('Execution context was destroyed'); };
    const report = await stallReport(page, '2 frames not drawn in 5 s (the document visible)', { run: () => { throw new Error('spawn top ENOENT'); }, reads: READS });
    assert.match(report, /the machine not read: Error: spawn top ENOENT/);
    assert.match(report, /the frame asked after the failed wait: not read: Error: Execution context was destroyed/);
    assert.match(report, /a screenshot failed after \d+ ms: Error: Target page, context or browser has been closed/);
  });

  test('says when the page gives no answer in its time', async () => {
    const page = stalledPage();
    page.evaluate = () => new Promise(() => {});
    const report = await stallReport(page, '2 frames not drawn in 5 s (the document visible)', { run: () => null, reads: { ...READS, answer: 10 } });
    assert.match(report, /the frame asked after the failed wait: no answer from the page in 0\.05 s/);
  });
});

describe('the machine', () => {
  test('a command the machine does not have reads as nothing, and does not throw', () => {
    assert.equal(runTool('tanrei-no-such-command', ['-H']), null);
    assert.deepEqual(machineState((command) => runTool(`tanrei-no-such-${command}`, [])), []);
  });

  test('a command that fails reads as nothing', () => {
    assert.equal(runTool(process.execPath, ['-e', 'process.exit(3)']), null);
  });
});
