// Running the package's lint rules (lint/) from a Node test, as `pnpm --filter @tanrei/web lint` runs them: oxlint from
// the package's directory, its JSON report. `fixture()` lints sources of a test's own with one rule's plugin alone.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from '../../tools/src/test-tmp.js';

export const pkg = fileURLToPath(new URL('..', import.meta.url));
const oxlint = path.join(pkg, 'node_modules/.bin/oxlint');

/** Runs oxlint from the package's directory with `args`; its exit status, its report and its diagnostics. */
export function lint(args) {
  const run = spawnSync(oxlint, ['--format', 'json', ...args], { cwd: pkg, encoding: 'utf8' });
  assert.equal(run.error, undefined, String(run.error));
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    assert.fail(`oxlint printed no report (exit ${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
  return { status: run.status, report, diagnostics: report.diagnostics };
}

/** The package's own run (`pnpm --filter @tanrei/web lint`: every rule over src/), made once per test file. */
let packageRun;
export const lintPackage = () => (packageRun ??= lint(['--deny-warnings', 'src']));

/**
 * A directory of components (`components/<name>/<name>.ts`) linted by one rule of lint/ alone: `rule` is the rule's
 * module (`timers`), `name` its id in the plugin (default the same), `allowlist` the text of its own allowlist where
 * the rule takes one (omit it for a rule that takes no options).
 */
export function fixture(rule, sources, { allowlist, name = rule } = {}) {
  const dir = tempDir(`lint-${rule}`);
  const root = path.join(dir, 'components');
  for (const [file, source] of Object.entries(sources)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), source);
  }
  let setting = 'error';
  if (allowlist !== undefined) {
    fs.writeFileSync(path.join(dir, 'allowlist'), allowlist);
    setting = ['error', { root, allowlist: path.join(dir, 'allowlist') }];
  }
  const config = path.join(dir, 'oxlintrc.json');
  fs.writeFileSync(config, JSON.stringify({ plugins: [], categories: { correctness: 'off' }, jsPlugins: [path.join(pkg, `lint/${rule}.js`)], rules: { [`tanrei/${name}`]: setting } }));
  return { dir, root, run: () => lint(['-c', config, root]) };
}

/** A diagnostic's file relative to `root`, `/`-separated. */
export const fileOf = (diagnostic, root) => path.relative(root, path.resolve(pkg, diagnostic.filename)).split(path.sep).join('/');
