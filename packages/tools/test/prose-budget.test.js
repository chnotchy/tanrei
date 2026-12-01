// The prose budget (src/prose-budget.js): a file that grows past its budget fails, a new file with no budget fails, a
// file that shrinks while its budget stays fails and names the command that lowers it, and that command never raises
// a budget. `pnpm validate` holds the repository's own files to theirs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { BEGIN, END } from '../src/readme.js';
import { BUDGET_FILE, LOWER_COMMAND, isProse, lowerBudget, measure, proseBudgetProblems, readBudget, writeBudget } from '../src/prose-budget.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after);

/** A git working tree holding `files`, and a budget of `budget`. */
function repository(files, budget) {
  const root = tempDir('prose-budget');
  execFileSync('git', ['init', '-q'], { cwd: root });
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  fs.mkdirSync(path.dirname(path.join(root, BUDGET_FILE)), { recursive: true });
  writeBudget(root, budget);
  return root;
}

const FILES = { 'AGENTS.md': 'x'.repeat(10), 'packages/a/README.md': 'y'.repeat(20), '.claude/skills/s/SKILL.md': 'z'.repeat(5) };
const BUDGET = { 'AGENTS.md': 10, 'packages/a/README.md': 20, '.claude/skills/s/SKILL.md': 5 };

test('files at their budget pass', () => {
  assert.deepEqual(proseBudgetProblems({ root: repository(FILES, BUDGET) }), []);
});

test('a file that grows past its budget fails, and says to move a rule into a check or the code', () => {
  const root = repository({ ...FILES, 'AGENTS.md': 'x'.repeat(11) }, BUDGET);
  const problems = proseBudgetProblems({ root });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^AGENTS\.md is 11 bytes, 1 over its budget of 10: move a rule into a check or the code/);
});

test('a new file with no budget fails', () => {
  const root = repository({ ...FILES, 'packages/b/IMPLEMENTATION.md': 'n', '.claude/agents/a.md': 'm' }, BUDGET);
  const problems = proseBudgetProblems({ root });
  assert.equal(problems.length, 2);
  for (const problem of problems) assert.match(problem, /has no budget in packages\/tools\/prose-budget\.json: move the rule into a check or the code/);
});

test('a file that shrinks while its budget stays fails, naming the command that lowers it', () => {
  const root = repository({ ...FILES, 'packages/a/README.md': 'y'.repeat(12) }, BUDGET);
  const problems = proseBudgetProblems({ root });
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes(`under its budget of 20: lower the budget with \`${LOWER_COMMAND}\``), problems[0]);
});

test('a budget whose file is gone fails, naming the same command', () => {
  const { 'AGENTS.md': _gone, ...rest } = FILES;
  const [problem] = proseBudgetProblems({ root: repository(rest, BUDGET) });
  assert.ok(problem.startsWith('AGENTS.md has a budget but no file') && problem.includes(LOWER_COMMAND), problem);
});

test('--lower takes each budget down to its file, drops a gone file, and never raises one or adds one', () => {
  const { 'AGENTS.md': _gone, ...rest } = FILES;
  const files = { ...rest, 'packages/a/README.md': 'y'.repeat(12), '.claude/skills/s/SKILL.md': 'z'.repeat(9), 'CONTRIBUTING.md': 'new' };
  const root = repository(files, BUDGET);
  lowerBudget(root);
  assert.deepEqual(readBudget(root), { 'packages/a/README.md': 12, '.claude/skills/s/SKILL.md': 5 });
  // What is still wrong after lowering is what only text cut or a check can fix: the grown file and the new one.
  const problems = proseBudgetProblems({ root });
  assert.equal(problems.length, 2);
  assert.ok(problems.some((p) => p.startsWith('.claude/skills/s/SKILL.md is 9 bytes, 4 over')));
  assert.ok(problems.some((p) => p.startsWith('CONTRIBUTING.md (3 bytes) has no budget')));
});

test('the block `pnpm generate` writes into a README is not counted; ignored files and other markdown are not held', () => {
  assert.equal(measure(`a${BEGIN}\nwhatever the generator writes\n${END}b`), measure(`a${BEGIN}${END}b`));
  const root = repository({ ...FILES, '.gitignore': 'notes/\n', 'notes/AGENTS.md': 'ignored', 'docs/guide.md': 'not a prose file', 'node_modules/p/README.md': 'dependency' }, BUDGET);
  assert.deepEqual(proseBudgetProblems({ root }), []);
  assert.equal(isProse('.claude/settings.md'), false);
  assert.equal(isProse('.claude/agents/x.md'), true);
  assert.equal(isProse('specs/AGENTS.md'), true);
});
