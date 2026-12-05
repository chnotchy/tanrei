// Scans of the hand-written sources: names the project retired (docs/governance/retired-terms.json), work markers
// that point somewhere instead of saying what is missing, and the marks of backward-compatibility code.
//
// A scan reads what the repository publishes: the files git lists — tracked, or untracked and not ignored — less those
// marked `export-ignore` (in .gitattributes or a checkout's own .git/info/attributes), which `git archive` leaves out
// too. A path the repository ignores (a nested checkout, an agent's worktree, local notes) is never read.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, STAGED, read as readSource, stagedFiles } from './conventions.js';

const RETIRED = 'docs/governance/retired-terms.json';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-app', 'build', '.build', '.turbo', '.swiftpm', '.gradle', '.dart_tool', '.astro', '.idea', 'Pods', 'DerivedData', 'coverage', 'test-results', 'playwright-report']);
const BINARY = /\.(png|jpe?g|gif|webp|ico|icns|woff2?|ttf|otf|jar|zip|gz|pdf|keystore|lock)$/i;
const CODE = /\.(m?js|cjs|tsx?|swift|kts?|dart|css|astro|sh|py|rb|gradle)$/;

const git = (args) => execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const lines0 = (text) => text.split('\0').filter(Boolean);
const readable = (rel) => !rel.split('/').some((part) => SKIP_DIRS.has(part)) && !BINARY.test(rel) && !rel.endsWith('pnpm-lock.yaml');

/** The files among `files` whose `export-ignore` attribute is set: not part of what the repository publishes. */
function exportIgnored(files) {
  if (!files.length) return new Set();
  const out = execFileSync('git', ['check-attr', '--stdin', '-z', 'export-ignore'], { cwd: REPO_ROOT, input: files.join('\0'), encoding: 'utf8', maxBuffer: 1 << 28 });
  const parts = lines0(out);
  const set = new Set();
  for (let i = 0; i + 2 < parts.length + 1; i += 3) if (parts[i + 2] === 'set') set.add(parts[i]);
  return set;
}

/** The files of the repository's working tree, from git; null when this is not a git checkout. */
function repositoryFiles() {
  try {
    const listed = lines0(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])).filter(readable);
    const skip = exportIgnored(listed);
    return listed
      .filter((rel) => !skip.has(rel))
      .filter((rel) => {
        try {
          return fs.statSync(path.join(REPO_ROOT, rel)).isFile();
        } catch {
          return false; // deleted in the working tree, not yet in the index
        }
      });
  } catch {
    return null;
  }
}

function* walk(root, rel = '') {
  for (const item of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const next = rel ? `${rel}/${item.name}` : item.name;
    if (item.isDirectory()) {
      if (!SKIP_DIRS.has(item.name)) yield* walk(root, next);
    } else if (item.isFile() && readable(next)) yield next;
  }
}

/**
 * The files a source scan reads, and how. In the working tree by default; with TANREI_CHECK_STAGED=1 (the pre-commit
 * hook) the files in the git index, read from the index, so another agent's unstaged work neither blocks nor passes
 * a commit it is not part of. A root other than this repository's (a test's sandbox) is walked as it is.
 */
function sources(root, needles) {
  if (root !== REPO_ROOT) return { files: [...walk(root)], text: (rel) => fs.readFileSync(path.join(root, rel), 'utf8') };
  if (STAGED) {
    // Only files that contain one of the needles (case-insensitive, a superset of the real matches) are read.
    let hits;
    try {
      hits = new Set(lines0(git(['grep', '--cached', '-l', '-I', '-i', '-F', '-z', ...needles.flatMap((n) => ['-e', n])])));
    } catch (e) {
      if (e.status === 1) hits = new Set(); // git grep: no match
      else throw e;
    }
    const candidates = [...stagedFiles()].filter((rel) => hits.has(rel) && readable(rel));
    const skip = exportIgnored(candidates);
    const files = candidates.filter((rel) => !skip.has(rel));
    return { files, text: (rel) => readSource(rel) };
  }
  return { files: repositoryFiles() ?? [...walk(root)], text: (rel) => fs.readFileSync(path.join(root, rel), 'utf8') };
}

const MARKER = /\b(TODO|FIXME|HACK)\(([a-z0-9][a-z0-9-]*)\)/g;
/** The files that implement and test this very rule. */
const MARKER_EXEMPT = new Set(['packages/tools/src/scans.js', 'packages/tools/test/scans.test.js']);

/**
 * A work marker in source says in words what is missing: `TODO: …`. A tag in its place (`TODO(<tag>)`) points a reader
 * at something they may not be able to open, and says nothing on its own, so it is refused.
 */
export function checkWorkMarkers(root = REPO_ROOT) {
  const problems = [];
  const src = sources(root, ['TODO(', 'FIXME(', 'HACK(']);
  for (const rel of src.files) {
    if (!CODE.test(rel) || MARKER_EXEMPT.has(rel)) continue;
    src.text(rel).split('\n').forEach((line, i) => {
      for (const [, word, tag] of line.matchAll(MARKER)) problems.push(`${rel}:${i + 1}: ${word}(${tag}) — write what is missing instead of a tag`);
    });
  }
  return problems;
}

// `notFollowedBy` (a regular expression) spares a longer name that a retired one is a prefix of: `-` is a word break,
// so retiring `tanrei-fab` would otherwise also flag `tanrei-fab-menu`. `notPrecededBy` does the same for a name that
// ends with the retired one (such as `list-absorbs-icon-button`).
const termPattern = (t) => new RegExp(`${t.notPrecededBy ? `(?<!${t.notPrecededBy})` : ''}\\b${t.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b${t.notFollowedBy ? `(?!${t.notFollowedBy})` : ''}`, t.caseSensitive === false ? 'i' : '');

/** A name the project stopped using must not survive in hand-written files (a NOTICE, a README, a comment). */
export function checkRetiredTerms(root = REPO_ROOT) {
  if (!fs.existsSync(path.join(root, RETIRED))) return [];
  const { terms } = JSON.parse(fs.readFileSync(path.join(root, RETIRED), 'utf8'));
  const problems = [];
  const compiled = terms.map((t) => ({ ...t, pattern: termPattern(t) }));
  const src = sources(root, terms.map((t) => t.term));
  for (const rel of src.files) {
    if (rel === RETIRED) continue;
    const active = compiled.filter((t) => !(t.allow ?? []).some((a) => rel === a || rel.startsWith(a) || rel.endsWith(`/${a}`)));
    if (!active.length) continue;
    const text = src.text(rel);
    for (const t of active) {
      if (!t.pattern.test(text)) continue;
      const line = text.split('\n').findIndex((l) => t.pattern.test(l)) + 1;
      problems.push(`${rel}:${line}: "${t.term}" was retired on ${t.since} (${t.reason}) — now: ${t.replacedBy}`);
    }
  }
  return problems;
}

const RENAMES = 'design/figma/renames.json';
/** A Figma name of a collection of the renames file → the token name the sources write. */
const TOKEN_PREFIX = { 'tanrei/sys': 'sys.', 'tanrei/comp': 'comp.', 'tanrei/comp.color': 'comp.' };
const tokenName = (collection, figma) => (collection === 'textStyles' ? figma.replace(/^tanrei\//, '') : `${TOKEN_PREFIX[collection] ?? ''}${figma}`).replaceAll('/', '.');

/**
 * Every token the vocabulary renamed (the Figma renames file records each, for the sync) is a retired name too, so a
 * term of the retired list must catch its old name. Two old names are living: one that a later rename gave to another
 * token, and one that a rename only added a step to (`gap` → `gap/medium`), which still names the family of steps.
 */
export function checkRenamesRetired(root = REPO_ROOT) {
  if (!fs.existsSync(path.join(root, RENAMES)) || !fs.existsSync(path.join(root, RETIRED))) return [];
  const renames = JSON.parse(fs.readFileSync(path.join(root, RENAMES), 'utf8'));
  const patterns = JSON.parse(fs.readFileSync(path.join(root, RETIRED), 'utf8')).terms.map(termPattern);
  const problems = [];
  for (const [collection, map] of Object.entries(renames)) {
    if (collection.startsWith('$')) continue;
    const living = new Set(Object.values(map));
    for (const [old, now] of Object.entries(map)) {
      if (living.has(old) || now.startsWith(`${old}/`)) continue;
      const name = tokenName(collection, old);
      if (!patterns.some((p) => p.test(name))) problems.push(`${RENAMES}: ${collection} "${old}" was renamed to "${now}", but ${RETIRED} has no term for ${name}`);
    }
  }
  return problems;
}

/**
 * The marks of backward-compatibility code. During the 0.x prereleases nothing is kept for an old name or shape: no
 * deprecated alias, shim or fallback (AGENTS.md); what is renamed or removed goes everywhere at once and the changeset
 * says what broke. What is not a mark: a bare "legacy", which is the platforms' own word for what they still support
 * (React Native's shadow props for the old architecture, CSS's legacy color syntax, axe's legacy mode); a bare "alias
 * for", which is the token system's own word; "old name", which the tests use to prove an old name is gone; "for
 * compatibility", which Unicode uses (compatibility decomposition).
 */
export const COMPAT_MARKS = [
  { pattern: /@deprecated\b/i, what: 'a deprecation annotation' },
  { pattern: /@available\([^)]*\bdeprecated\b/, what: 'a Swift deprecation' },
  { pattern: /\bbackwards?[- ]compat/i, what: '"backward compatibility"' },
  { pattern: /\b(kept|left|retained) (for|as) (a )?compat/i, what: '"kept for compatibility"' },
  { pattern: /\b(alias|fallback|shim) for (the |an? )?(old|former|previous|renamed|retired|removed|deprecated)\b/i, what: 'an alias, fallback or shim for an old name' },
];

/**
 * Lines that name the rule rather than break it, each with why. Only a line that matches `line` in that file is
 * spared: compatibility code added beside it is still refused.
 */
export const COMPAT_ALLOWED = [
  { file: 'packages/tools/src/readme.js', line: /no backward compatibility|backward compatibility is not kept/, reason: "writes the packages' prerelease note, which states that 0.x keeps no backward compatibility" },
  { file: 'packages/tools/test/readme.test.js', line: /backward compatibility/, reason: 'tests that prerelease note' },
  { file: 'packages/tools/src/scans.js', line: /./, reason: 'this check' },
  { file: 'packages/tools/test/scans.test.js', line: /./, reason: "this check's tests" },
];

const COMPAT_SCOPE = (rel) => (rel.startsWith('packages/') && (CODE.test(rel) || rel.endsWith('.json'))) || (rel.startsWith('specs/') && rel.endsWith('.json'));

/** Backward-compatibility code in the packages' code and the specs: one problem per marked line. */
export function checkCompatCode(root = REPO_ROOT) {
  const problems = [];
  const src = sources(root, ['deprecated', 'compat', 'alias for', 'fallback for', 'shim for']);
  for (const rel of src.files) {
    if (!COMPAT_SCOPE(rel)) continue;
    const spared = COMPAT_ALLOWED.filter((a) => a.file === rel);
    src.text(rel).split('\n').forEach((line, i) => {
      const mark = COMPAT_MARKS.find((m) => m.pattern.test(line));
      if (!mark || spared.some((a) => a.line.test(line))) return;
      problems.push(`${rel}:${i + 1}: ${mark.what} — during 0.x nothing is kept for an old name or shape: remove it, change every reader at once, and say in the changeset what broke`);
    });
  }
  // An exception that spares nothing any more is removed: the list holds only what is still true.
  if (root === REPO_ROOT && !STAGED) {
    for (const a of COMPAT_ALLOWED) {
      const file = path.join(root, a.file);
      const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
      if (!lines.some((l) => a.line.test(l) && COMPAT_MARKS.some((m) => m.pattern.test(l)))) problems.push(`scans.js COMPAT_ALLOWED: ${a.file} spares no marked line any more — remove the entry`);
    }
  }
  return problems;
}
