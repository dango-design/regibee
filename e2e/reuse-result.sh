#!/usr/bin/env bash
# Decides whether a pull request's push or a merge to main needs the end-to-end
# tests to run, for .github/workflows/e2e.yml. It writes run=true, run=false (the
# check passes without running them) or run=stale to $GITHUB_OUTPUT. The daily run
# on main and runs started by hand always test, so they don't use this.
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
# After a merge to main, it skips the tests when:
#
# 1. None of those files changed since the last run on main that tested, and
#    that run passed.
#
# 2. That run started less than an hour ago, whatever its result. The first
#    merge after the hour, or the daily run, tests everything merged since. So
#    after a failure main is tested again, at most hourly, until a run passes.
#
# Anything else, including any error here, runs the tests.
#
# Reads GH_TOKEN, REPO and EVENT from the environment, SHA and GITHUB_RUN_ID on
# main, and PR, BRANCH, ACTION, BASE, BEFORE and AFTER on a pull request. Needs
# the gh CLI and jq, which GitHub's runners have.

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
# Inside $(...), the failure only ends that part, so the line around it fails and
# decides once. Deciding in there would let the script carry on.
trap '[ "$BASH_SUBSHELL" -eq 0 ] || exit 1; run_tests "a step of the reuse check failed"' ERR

# Files that can change what the tests do.
matters() {
  case "$1" in
    src/*.stories.tsx | src/stories/* | e2e/*.md) return 1 ;;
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

# Finds the last run on main that tested, and sets `tested` to it as JSON, or to
# nothing. A run that skipped the tests passes too, so a run's result alone
# doesn't say whether it tested: this looks for its four test machines. Pull
# requests are left out, since a fork's branch can also be called main, and so
# is a cancelled run, which may not have finished its tests.
find_last_tested() {
  local runs run id machines
  runs=$(gh run list -R "$REPO" --workflow e2e.yml --branch main --limit 50 \
    --json databaseId,headSha,event,conclusion,startedAt)
  runs=$(jq -c '.[] | select(.event != "pull_request" and .conclusion != "cancelled")' <<<"$runs")
  tested=
  while IFS= read -r run; do
    [ -n "$run" ] || continue
    id=$(jq -r .databaseId <<<"$run")
    [ "$id" != "$GITHUB_RUN_ID" ] || continue
    machines=$(gh api "repos/$REPO/actions/runs/$id/jobs?per_page=100" \
      --jq '[.jobs[] | select((.name | test("^End-to-end tests \\([0-9]+/[0-9]+\\)$")) and .conclusion != "skipped")] | length')
    if [ "$machines" -gt 0 ]; then tested=$run; break; fi
  done <<<"$runs"
}

# Main, after a merge.
if [ "$EVENT" = push ]; then
  find_last_tested
  [ -n "$tested" ] || run_tests "no recent run on main tested anything"
  url="https://github.com/$REPO/actions/runs/$(jq -r .databaseId <<<"$tested")"
  result=$(jq -r '.conclusion // ""' <<<"$tested")
  minutes=$(jq '(now - (.startedAt | fromdateiso8601)) / 60 | floor' <<<"$tested")

  reason="the last run on main that tested ended as ${result:-unfinished}"
  if [ "$result" = success ]; then
    compare_commits "$(jq -r .headSha <<<"$tested")" "$SHA"
    [ "$status" = ahead ] || [ "$status" = identical ] || run_tests "main no longer follows on from the last commit tested ($status)"
    if [ -z "$relevant" ]; then
      echo "Nothing the tests depend on changed on main since $url passed."
      summary "Nothing the end-to-end tests depend on changed on main since [the last run]($url) passed, so there is nothing to test."
      out run false
      exit 0
    fi
    reason="$relevant changed on main since the tests last passed"
  fi

  if [ "$minutes" -lt 60 ]; then
    echo "Not tested: $url started testing main $minutes minutes ago. The first merge an hour after it, or the daily run, tests this commit too."
    summary "**This commit isn't tested yet.** [The last run]($url) started testing main $minutes minutes ago, and main is tested at most once an hour after merges. The first merge an hour after it, or the daily run, tests this commit too."
    out run false
    exit 0
  fi
  run_tests "$reason"
fi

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
