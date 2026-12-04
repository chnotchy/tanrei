// A fixture's missing baseline: CI refuses it; a local git hook lets a fixture new on the branch wait for the
// record-baselines workflow, which can run only after the push, and lists it with the command that records it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { baselinesMayWait, newOnBranch, toRecordLines } from '../src/baselines.js';
import { baselineFindings, newFixtures } from '../src/checks.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after);

const spec = (status, ...ids) => ({ name: 'list', platforms: { web: { status } }, fixtures: ids.map((id) => ({ id })) });
const snapshot = (name, id) => `packages/web/snapshots/${name}/${id}.png`;
const has = (rel) => rel.endsWith('/old.png');

test('CI: every missing baseline is a problem, a fixture new on the branch too', () => {
  const found = baselineFindings(spec('alpha', 'old', 'new'), 'web', { snapshot, has });
  assert.deepEqual(found.toRecord, []);
  assert.deepEqual(found.problems, ['specs/list.spec.json [web]: baseline for fixture "new" is missing (packages/web/snapshots/list/new.png)']);
});

test('local hook: a fixture new on the branch is one to record; an older fixture without its baseline is still a problem', () => {
  const isNew = (file, platform, id) => file === 'specs/list.spec.json' && platform === 'web' && id === 'new';
  const found = baselineFindings(spec('alpha', 'old', 'new', 'lost'), 'web', { snapshot, has, isNew });
  assert.deepEqual(found.problems, ['specs/list.spec.json [web]: baseline for fixture "lost" is missing (packages/web/snapshots/list/lost.png)']);
  assert.deepEqual(found.toRecord, [{ file: 'specs/list.spec.json', platform: 'web', component: 'list', fixture: 'new', snapshot: 'packages/web/snapshots/list/new.png' }]);
  const lines = toRecordLines(found.toRecord, 'fix/x');
  assert.match(lines[0], /^⚠ baselines to record: 1 fixture/);
  assert.match(lines[1], /gh workflow run record-baselines\.yml --ref fix\/x -f platforms=web -f filter=list /);
});

test('what is new: fixtures the base did not have, and every fixture of a platform the base did not implement', () => {
  const current = spec('alpha', 'a', 'b');
  assert.deepEqual([...newFixtures(spec('alpha', 'a'), current, 'web')], ['b']);
  assert.deepEqual([...newFixtures(spec('lagging', 'a'), current, 'web')], ['a', 'b']);
  assert.deepEqual([...newFixtures(null, current, 'web')], ['a', 'b']);
});

test('only a local hook lets a baseline wait, never CI', () => {
  assert.equal(baselinesMayWait({}), false);
  assert.equal(baselinesMayWait({ TANREI_LOCAL_HOOK: '1' }), true);
  assert.equal(baselinesMayWait({ TANREI_LOCAL_HOOK: '1', CI: 'true' }), false);
});

test('new on the branch is read against the merge base with main', () => {
  const root = tempDir('baselines-to-record');
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  const write = (s) => fs.writeFileSync(path.join(root, 'specs/list.spec.json'), JSON.stringify(s));
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  fs.mkdirSync(path.join(root, 'specs'));
  write(spec('alpha', 'a'));
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'change');
  write(spec('alpha', 'a', 'b'));
  git('add', '-A');
  git('commit', '-q', '-m', 'a new fixture');
  const isNew = newOnBranch(root);
  assert.equal(isNew('specs/list.spec.json', 'web', 'a'), false);
  assert.equal(isNew('specs/list.spec.json', 'web', 'b'), true);
  assert.equal(isNew('specs/other.spec.json', 'web', 'a'), true);
  assert.equal(newOnBranch(root, null)('specs/list.spec.json', 'web', 'b'), false);
});
