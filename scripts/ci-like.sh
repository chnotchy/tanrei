#!/usr/bin/env bash
# Runs the web package's Playwright tests as CI runs them: in a Linux container on the image ci.yml pins, as the
# runner's user, with CI's two workers on a CPU budget capped to what a runner gives one shard, CI=1 (one retry,
# failOnFlakyTests). A test that is fast and green on a Mac but slow or flaky on a runner shows it here first.
#
#   bash scripts/ci-like.sh [playwright arguments and files…]
#   bash scripts/ci-like.sh src/components/select --project=chromium --grep-invert "snapshot: "
#   TANREI_HARSH=1 bash scripts/ci-like.sh src/components/tabs --project=webkit      # harsh mode inside (test/harsh.ts)
#   pnpm --filter @tanrei/web test:ci-like src/components/tabs --project=chromium      # the same, from the package
#
# Paths are relative to packages/web (as Playwright's own are). Settings, by environment variable:
#   CI_LIKE_CPUS     the container's CPUs (`docker run --cpus`), default 4 — a runner's four vCPUs, which one shard's
#                    two workers share; a lower number is harsher. Measured against CI: CONTRIBUTING.md.
#   CI_LIKE_WORKERS  Playwright's workers, default 2 (CI's: half of a runner's four CPUs).
#   CI_LIKE_OUT      where test-results/ is copied when the run fails (default: a new temporary folder, printed).
#   CI_LIKE_KEEP=1   keep the container afterwards (its name is printed); remove it with `docker rm -f <name>`.
#   TANREI_HARSH, TANREI_HARSH_*, PLAYWRIGHT_*   passed in as given (`--reporter=list,json` with
#                    PLAYWRIGHT_JSON_OUTPUT_NAME=test-results/run.json keeps a JSON report in the copied test-results).
#   CI_LIKE_ALWAYS_COPY=1  copy test-results/ out whatever the result.
#
# What cannot match a runner: the CPU architecture (a Mac's Docker runs arm64 Linux; a runner is x86_64 — the same
# image, but other builds of the browsers), the Mac's own load (other containers and processes share the VM's CPUs,
# where a runner's are its own), and GitHub's host (its disk, network and noisy neighbours). Pixel baselines are
# recorded on x86_64: a `snapshot:` test may differ here by a pixel and says nothing — leave them out with
# --grep-invert "snapshot: " unless that is what you are looking at.
#
# The repository is copied in without .git (tracked and untracked files that git does not ignore, so work not yet
# committed is included), made a repository of one commit there, installed and built from scratch: the Mac's
# node_modules never enter the container. pnpm's store is kept in a Docker volume (tanrei-ci-like-pnpm-store), so a
# second run does not download it again. The container is removed when the run ends, whatever its result, and when
# the run is stopped: on SIGINT, SIGTERM or SIGHUP at once (the long steps are waited on so that a signal is not held
# until they end), and on a kill no shell can trap (SIGKILL of the script or of its process group, as a tool that
# stops a command may send) by a watchdog in a process group of its own, which removes the container once the
# script's process is gone. Only this run's container is removed: by its name while the script runs, and by the id
# `docker run` gave it once the script is gone (a later run could be given the same process id, and so the same name).
#
# The docs site's browser tests (apps/docs/test/browser, node:test driving Playwright) run the same way with `--docs`
# first, as a docs-browser job of ci.yml runs them, in the same container setup:
#
#   bash scripts/ci-like.sh --docs [test files…] [node --test flags…]
#   bash scripts/ci-like.sh --docs test/browser/appearance.test.mjs
#   DOCS_ENGINES=webkit bash scripts/ci-like.sh --docs test/browser/appearance.test.mjs     # one engine of a file that runs in each
#   TEST_SHARD=3/14 bash scripts/ci-like.sh --docs                                          # one CI job's share of every file
#   pnpm --filter @tanrei/docs test:ci-like test/browser/appearance.test.mjs                # the same, from the app
#
# Paths are relative to apps/docs; with no file named, every file of test/browser runs. A node --test flag is written
# `--flag=value` (`--test-name-pattern=<regex>` runs some of a file's tests). There it installs the docs app and what it
# depends on, builds the web package and its gallery and then the site (`pnpm --filter @tanrei/docs build`, as the
# docs-build job does: a few minutes; the Mac's apps/docs/dist never enters the container, as the tests refuse a site
# older than its sources), checks the site is built (test/browser/site-built.mjs), and runs the files through
# packages/tools/src/run-node-tests.js with `--test-force-exit` and the weights of test/browser/durations.json, as
# `test:browser` does. Settings, besides CI_LIKE_CPUS, CI_LIKE_OUT, CI_LIKE_KEEP and CI_LIKE_ALWAYS_COPY above:
#   CI_LIKE_WORKERS  the files run at once (`--test-concurrency`), default the CPUs less one — node --test's default on
#                    a runner's four cores, which a container capped with --cpus does not see (it counts the VM's).
#   DOCS_ENGINES, TEST_SHARD, TANREI_*, PLAYWRIGHT_*   passed in as given. TEST_SHARD splits the named files (or all of
#                    them) by the weights, as CI's matrix does: TEST_SHARD=<n>/14 runs the files CI's job n ran.
# The report is test-results/docs-browser.tap (a TAP report of every test, beside the spec output printed), copied out
# as test-results/ is above. What differs from CI besides the above: the copy is a repository of one commit, where CI
# builds and tests with the whole history (the sitemap and the pages' "last updated" dates come from git), and the
# site is built by the same container that tests it, where CI builds it once, in another job.
set -euo pipefail

mode=web
if [ "${1:-}" = --docs ]; then mode=docs; shift; fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cpus="${CI_LIKE_CPUS:-4}"
if [ "$mode" = docs ]; then workers="${CI_LIKE_WORKERS:-$((cpus > 1 ? cpus - 1 : 1))}"; else workers="${CI_LIKE_WORKERS:-2}"; fi
image="$(grep -oE 'mcr\.microsoft\.com/playwright:v[0-9.]+-[a-z]+' "$root/.github/workflows/ci.yml" | head -n 1)"
pnpm_version="$(node -p "require('$root/package.json').packageManager.split('@')[1]")"
[ -n "$image" ] || { echo "ci-like: no Playwright image named in .github/workflows/ci.yml" >&2; exit 2; }
command -v docker >/dev/null || { echo "ci-like: docker is not installed" >&2; exit 2; }

name="tanrei-ci-like-$$"
home=/home/pwuser
repo="$home/repo"
archive=
cleanup() {
  [ -z "$archive" ] || rm -f "$archive"
  if [ "${CI_LIKE_KEEP:-}" = 1 ]; then echo "ci-like: kept the container $name"; else docker rm -f "$name" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
# A trapped signal ends the run through the EXIT trap. Bash runs a trap only once the foreground command has ended,
# so the long steps go through `waited`: started in the background and waited on, a wait a signal interrupts.
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
waited() {
  "$@" &
  wait "$!"
}

step() { echo "ci-like: $(date +%H:%M:%S) $*"; }
step "$mode: $image, --cpus=$cpus, $workers workers${TANREI_HARSH:+, harsh mode}${TEST_SHARD:+, shard $TEST_SHARD}${DOCS_ENGINES:+, $DOCS_ENGINES}"
# --ipc=host: Chromium runs out of shared memory in a container without it (as ci.yml runs it).
id="$(docker run -d --name "$name" --cpus "$cpus" --ipc=host --init \
  -v tanrei-ci-like-pnpm-store:/pnpm-store "$image" sleep infinity)"
# The watchdog: SIGKILL cannot be trapped, so a process outside the script's process group (`set -m` gives the
# background job one of its own; the subshell's exit leaves it to init, outside the script's process tree) polls the
# script's process and removes this run's container, by id, once it is gone.
if [ "${CI_LIKE_KEEP:-}" != 1 ]; then
  launcher=$$
  (
    set -m
    (
      trap '' INT HUP
      while kill -0 "$launcher" 2>/dev/null; do sleep 2; done
      docker rm -f "$id" >/dev/null 2>&1 || true
    ) </dev/null >/dev/null 2>&1 &
  )
fi

step "copying the repository in"
# The files git would commit (tracked, and untracked ones it does not ignore), as one tar file; not .git.
archive="$(mktemp "${TMPDIR:-/tmp}/ci-like.XXXXXX")"
(cd "$root" && git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' file; do
  [ -e "$file" ] && printf '%s\0' "$file"
done | COPYFILE_DISABLE=1 tar --no-xattrs --null -T - -cf "$archive")
waited docker cp "$archive" "$name:/tmp/repo.tar" >/dev/null
rm -f "$archive"
waited docker exec "$name" sh -c "mkdir -p $repo && tar -xf /tmp/repo.tar -C $repo && rm /tmp/repo.tar && chown -R pwuser:pwuser $repo /pnpm-store && npm install -g --silent pnpm@$pnpm_version >/dev/null"

as_user=(waited docker exec -u pwuser -e HOME="$home" -e CI=1)
passed='^(TANREI_HARSH|PLAYWRIGHT_)'
[ "$mode" = docs ] && passed='^(TANREI_|PLAYWRIGHT_|DOCS_ENGINES$|TEST_SHARD$)'
for var in $(compgen -e | grep -E "$passed" || true); do as_user+=(-e "$var=${!var}"); done

"${as_user[@]}" -w "$repo" "$name" sh -c 'git init -q && git add -A && git -c user.name=ci-like -c user.email=ci-like@localhost commit -qm "ci-like copy" --no-gpg-sign'
if [ "$mode" = web ]; then
  # Only the web package, the gallery package (the presets' stylesheets the tests draw under) and what they depend on (CI installs
  # every package; the others change nothing these tests run).
  step "installing and building @tanrei/web and @tanrei/web-gallery"
  "${as_user[@]}" -w "$repo" "$name" sh -c 'pnpm config set store-dir /pnpm-store >/dev/null && pnpm install --frozen-lockfile --reporter=silent --filter "@tanrei/web..." --filter "@tanrei/web-gallery..." && pnpm --filter @tanrei/web --filter @tanrei/web-gallery build >/dev/null'

  step "running Playwright"
  status=0
  "${as_user[@]}" -w "$repo/packages/web" "$name" pnpm exec playwright test --workers="$workers" --reporter=list "$@" || status=$?
  results="$repo/packages/web/test-results"
else
  # The docs app and what it depends on (CI installs every package; the others change nothing these tests run), then
  # the docs-build job's builds: the web package and its gallery, whose builds the site loads, and the site.
  step "installing @tanrei/docs and building the web package, its gallery and the site"
  "${as_user[@]}" -w "$repo" "$name" sh -c 'pnpm config set store-dir /pnpm-store >/dev/null && pnpm install --frozen-lockfile --reporter=silent --filter "@tanrei/docs..." && pnpm --filter @tanrei/web --filter @tanrei/web-gallery build >/dev/null && pnpm --filter @tanrei/docs build >/dev/null'
  step "running the docs browser tests"
  files=() flags=()
  for arg in "$@"; do case "$arg" in -*) flags+=("$arg") ;; *) files+=("$arg") ;; esac; done
  [ "${#files[@]}" -gt 0 ] || files=("test/browser/*.test.mjs")
  results="$repo/apps/docs/test-results"
  status=0
  "${as_user[@]}" -w "$repo/apps/docs" "$name" sh -c 'mkdir -p test-results && node test/browser/site-built.mjs && exec node ../../packages/tools/src/run-node-tests.js --shard-weights=test/browser/durations.json --test-force-exit "$@"' sh \
    "--test-concurrency=$workers" --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=tap --test-reporter-destination=test-results/docs-browser.tap "${flags[@]+"${flags[@]}"}" "${files[@]}" || status=$?
fi

if [ "$status" != 0 ] || [ "${CI_LIKE_ALWAYS_COPY:-}" = 1 ]; then
  out="${CI_LIKE_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/ci-like.XXXXXX")}"
  mkdir -p "$out"
  waited docker cp "$name:$results" "$out/" >/dev/null 2>&1 && echo "ci-like: test-results copied to $out/test-results"
fi
step "done (exit $status)"
exit "$status"
