#!/usr/bin/env bash
# Decides whether a pull request's push needs the end-to-end tests to run
# again, for .github/workflows/e2e.yml. It writes run=true, run=false (reuse
# the previous commit's passing result) or run=stale to $GITHUB_OUTPUT.
#
# A push reuses the previous commit's result only when all of these hold:
# - it adds commits on top of the previous one (no force push or rebase),
# - it changes none of the files that start these tests on their own (the
#   same list as the workflow's `paths`),
# - the previous commit's run passed. When that run is still going, this
#   waits for it to finish.
# Anything else, including any error here, runs the tests.
#
# Reads GH_TOKEN, REPO, PR, BRANCH, ACTION, BEFORE and AFTER from the
# environment. Needs the gh CLI and jq, which GitHub's runners have.

set -uo pipefail

out() { echo "$1=$2" >> "$GITHUB_OUTPUT"; }
summary() { echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
run_tests() {
  echo "Running the tests: $1."
  summary "Ran the tests: $1."
  out run true
  exit 0
}
trap 'run_tests "a step of the reuse check failed"' ERR

# Files that can change what the tests do. Keep in step with `paths` in e2e.yml.
matters() {
  case "$1" in
    src/*.stories.tsx | src/stories/*) return 1 ;;
    src/* | e2e/* | supabase/* | package.json | package-lock.json | next.config.ts | .github/workflows/e2e.yml) return 0 ;;
    *) return 1 ;;
  esac
}

[ "$ACTION" = synchronize ] || run_tests "the pull request was opened or reopened"

compare=$(gh api "repos/$REPO/compare/$BEFORE...$AFTER")
status=$(jq -r .status <<<"$compare")
[ "$status" = ahead ] || run_tests "the push rewrote the branch instead of adding to it ($status)"
count=$(jq '.files | length' <<<"$compare")
# GitHub lists at most 300 files.
[ "$count" -lt 300 ] || run_tests "the push changes too many files to check"
while IFS= read -r file; do
  [ -n "$file" ] || continue
  if matters "$file"; then run_tests "the push changes $file"; fi
done < <(jq -r '.files[].filename' <<<"$compare")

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
  out reused_run "$previous"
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
