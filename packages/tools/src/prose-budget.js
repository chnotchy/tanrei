// The prose budget: every file of instructions and notes — each AGENTS.md, CLAUDE.md, CONTRIBUTING.md,
// IMPLEMENTATION.md and README.md, each skill's SKILL.md and each agent under .claude/ — has a size in bytes it may not
// pass (packages/tools/prose-budget.json). A rule written as more text is a rule that gets skipped: a rule becomes a
// check or a change to the code, and the text that held it is cut. So the budget only goes down. `pnpm validate` fails
// when a file has grown past its budget, when such a file has no budget, and when a file has shrunk and its budget has
// not followed it; `node packages/tools/src/cli.js prose-budget --lower` takes each budget down to its file's size and
// never raises one.
//
// A file is measured without the blocks `pnpm generate` writes into it (readme.js), which are not prose anyone adds.
// The files are those git lists — tracked, or untracked and not ignored — so a nested checkout, an agent's worktree
// or a link to files outside the repository is never counted.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BEGIN, END } from './readme.js';

export const BUDGET_FILE = 'packages/tools/prose-budget.json';
export const LOWER_COMMAND = 'node packages/tools/src/cli.js prose-budget --lower';

const NAMES = new Set(['AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'IMPLEMENTATION.md', 'README.md']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.build', '.dart_tool', '.gradle', '.turbo', '.astro']);

/** Whether a path (relative to the root, with `/`) is a file the budget holds. */
export function isProse(rel) {
  const parts = rel.split('/');
  if (parts.some((part) => SKIP_DIRS.has(part))) return false;
  if (/^\.claude\/skills\/.+\/SKILL\.md$/.test(rel) || /^\.claude\/agents\/[^/]+\.md$/.test(rel)) return true;
  return parts[0] !== '.claude' && NAMES.has(parts.at(-1));
}

/** A file's size in bytes, less what lies between the markers of a generated block. */
export function measure(text) {
  let rest = text;
  for (let from = rest.indexOf(BEGIN); from !== -1; from = rest.indexOf(BEGIN, from + BEGIN.length)) {
    const to = rest.indexOf(END, from);
    if (to === -1) break;
    rest = rest.slice(0, from + BEGIN.length) + rest.slice(to);
  }
  return Buffer.byteLength(rest, 'utf8');
}

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });

/**
 * The size of each prose file, by path. `staged` reads the git index (what is being committed) instead of the
 * working tree.
 * @param {{ root: string, staged?: boolean }} options
 * @returns {Record<string, number>}
 */
export function measureAll({ root, staged = false }) {
  const listed = git(root, staged ? ['ls-files', '-z', '--cached'] : ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter((rel) => rel && isProse(rel));
  const sizes = {};
  for (const rel of [...new Set(listed)].sort()) {
    if (staged) {
      sizes[rel] = measure(git(root, ['show', `:${rel}`]));
      continue;
    }
    const file = path.join(root, rel);
    let stat;
    try {
      stat = fs.lstatSync(file);
    } catch {
      continue; // deleted in the working tree, not yet in the index
    }
    if (stat.isFile()) sizes[rel] = measure(fs.readFileSync(file, 'utf8'));
  }
  return sizes;
}

/** @param {string} root @param {boolean} [staged] read the budget from the git index */
export function readBudget(root, staged = false) {
  return JSON.parse(staged ? git(root, ['show', `:${BUDGET_FILE}`]) : fs.readFileSync(path.join(root, BUDGET_FILE), 'utf8')).files;
}

/** @param {string} root @param {Record<string, number>} files */
export function writeBudget(root, files) {
  const sorted = Object.fromEntries(Object.keys(files).sort().map((rel) => [rel, files[rel]]));
  const text = {
    $comment: `The most bytes each file of instructions and notes may hold (packages/tools/src/prose-budget.js). It only goes down: move a rule into a check or the code instead of adding text, and after cutting text run \`${LOWER_COMMAND}\`.`,
    files: sorted,
  };
  fs.writeFileSync(path.join(root, BUDGET_FILE), `${JSON.stringify(text, null, 2)}\n`);
}

/**
 * What is wrong between the files and their budget: one line each, saying what to do.
 * @param {Record<string, number>} sizes
 * @param {Record<string, number>} budget
 * @returns {string[]}
 */
export function budgetProblems(sizes, budget) {
  const problems = [];
  for (const [rel, size] of Object.entries(sizes)) {
    const limit = budget[rel];
    if (limit === undefined) {
      problems.push(`${rel} (${size} bytes) has no budget in ${BUDGET_FILE}: move the rule into a check or the code before writing a new file of text; a file that must exist gets an entry at its size, raised by no one later`);
    } else if (size > limit) {
      problems.push(`${rel} is ${size} bytes, ${size - limit} over its budget of ${limit}: move a rule into a check or the code before adding text, and cut what the check now holds (the budget only goes down)`);
    } else if (size < limit) {
      problems.push(`${rel} is ${size} bytes, under its budget of ${limit}: lower the budget with \`${LOWER_COMMAND}\` (the budget only goes down)`);
    }
  }
  for (const rel of Object.keys(budget)) {
    if (!(rel in sizes)) problems.push(`${rel} has a budget but no file: remove its entry with \`${LOWER_COMMAND}\``);
  }
  return problems;
}

/**
 * The budget lowered to the files' sizes: an entry only ever goes down, and an entry whose file is gone is dropped.
 * A file with no entry gets none.
 * @param {Record<string, number>} sizes
 * @param {Record<string, number>} budget
 */
export function lowered(sizes, budget) {
  const out = {};
  for (const [rel, limit] of Object.entries(budget)) if (rel in sizes) out[rel] = Math.min(limit, sizes[rel]);
  return out;
}

/** The check `pnpm validate` runs. @param {{ root: string, staged?: boolean }} options */
export function proseBudgetProblems(options) {
  return budgetProblems(measureAll(options), readBudget(options.root, options.staged));
}

/** `prose-budget --lower`: rewrite the budget, lowered; returns the entries it changed. @param {string} root */
export function lowerBudget(root) {
  const budget = readBudget(root);
  const next = lowered(measureAll({ root }), budget);
  const changed = Object.keys(budget).filter((rel) => next[rel] !== budget[rel]);
  if (changed.length) writeBudget(root, next);
  return changed.map((rel) => (rel in next ? `${rel}: ${budget[rel]} → ${next[rel]}` : `${rel}: removed`));
}
