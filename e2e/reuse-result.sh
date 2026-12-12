#!/usr/bin/env bash
# Decides whether a pull request's push needs the end-to-end tests to run,
# for .github/workflows/e2e.yml. It writes run=true, run=false (the check
# passes without running them) or run=stale to $GITHUB_OUTPUT.
#
# The workflow starts on every pull request, so the check always reports and
# can be required. It passes without running the tests when:
#
# 1. The pull request changes none of the files the tests depend on
#    (`matters` below). A pull request that only changes docs or stories gets
#    a passing check in a few seconds.
#
# 2. The push changes none of those files, adds commits on top of the previous
#    one (no force push or rebase), and the previous commit's run passed. When
#    that run is still going, this waits for it to finish.
#
# Anything else, including any error here, runs the tests.
#
# Reads GH_TOKEN, REPO, PR, BRANCH, ACTION, BASE, BEFORE and AFTER from the
# environment. Needs the gh CLI and jq, which GitHub's runners have.

# -E so a failure inside a function also reaches the ERR trap.
set -Euo pipefail

out() { echo "$1=$2" >> "$GITHUB_OUTPUT"; }
summary() { echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
run_tests() {
  echo "Running the tests: $1."
  summary "Ran the tests: $1."
  out run true
  exit 0
}
trap 'run_tests "a step of the reuse check failed"' ERR

# Files that can change what the tests do. Keep in step with `paths` in e2e.yml,
# which decides the same thing for pushes to main.
matters() {
  case "$1" in
    src/*.stories.tsx | src/stories/*) return 1 ;;
    src/* | e2e/* | supabase/* | package.json | package-lock.json | next.config.ts | .github/workflows/e2e.yml) return 0 ;;
    *) return 1 ;;
  esac
}

# Compares two commits. Sets `status` to how the second relates to the first
# ("ahead" when it only adds commits) and `relevant` to the first changed file
# that matters, or to nothing. A moved file counts under its old name too.
# GitHub lists at most 300 files, so a longer list runs the tests.
compare_commits() {
  local compare count files file
  compare=$(gh api "repos/$REPO/compare/$1...$2")
  status=$(jq -r .status <<<"$compare")
  count=$(jq '.files | length' <<<"$compare")
  [ "$count" -lt 300 ] || run_tests "too many files changed to check"
  files=$(jq -r '.files[] | .filename, (.previous_filename // empty)' <<<"$compare")
  relevant=
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    if matters "$file"; then relevant=$file; break; fi
  done <<<"$files"
}

# 1. Nothing in the pull request matters.
compare_commits "$BASE" "$AFTER"
if [ -z "$relevant" ]; then
  echo "This pull request changes none of the files the tests depend on, so there is nothing to test."
  summary "This pull request changes none of the files the end-to-end tests depend on, so there is nothing to test."
  out run false
  exit 0
fi

# 2. Nothing in the push matters, and the previous commit passed.
[ "$ACTION" = synchronize ] || run_tests "the pull request was opened or reopened"

compare_commits "$BEFORE" "$AFTER"
[ "$status" = ahead ] || run_tests "the push rewrote the branch instead of adding to it ($status)"
[ -z "$relevant" ] || run_tests "the push changes $relevant"

previous=$(gh run list -R "$REPO" --workflow e2e.yml --branch "$BRANCH" --commit "$BEFORE" --event pull_request \
  --json databaseId --jq '.[0].databaseId // empty')
[ -n "$previous" ] || run_tests "the previous commit has no end-to-end run"

echo "The push changes none of the files the tests depend on. Waiting for run $previous on the previous commit to finish."
gh run watch "$previous" -R "$REPO" --interval 30 > /dev/null || true
conclusion=$(gh run view "$previous" -R "$REPO" --json conclusion --jq .conclusion)

if [ "$conclusion" = success ]; then
  url="https://github.com/$REPO/actions/runs/$previous"
  echo "Reusing the passing result of $url."
  summary "Reused the passing result of [run $previous]($url) on the previous commit. This push changes none of the files the end-to-end tests depend on."
  out run false
  exit 0
fi

# The tests have to run. While this waited, a newer push may have replaced this
# commit. Its run is already testing, and starting here would cancel it.
head=$(gh api "repos/$REPO/pulls/$PR" --jq .head.sha)
if [ "$head" != "$AFTER" ]; then
  echo "A newer commit replaced this one while it waited, so this run tests nothing."
  out run stale
  exit 0
fi
run_tests "the previous commit's run ended as $conclusion"
