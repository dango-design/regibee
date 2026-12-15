#!/usr/bin/env bash
# Decides whether a pull request's push needs the story screenshots taken,
# for .github/workflows/story-screenshots.yml. It writes run=true, run=false
# (the check passes without taking them) or run=stale to $GITHUB_OUTPUT.
#
# The workflow starts on every pull request, so the check always reports and
# can be required. It passes without taking the screenshots when:
#
# 1. The pull request changes nothing the stories use (`matters` below). A
#    pull request that only changes docs or the end-to-end tests gets a
#    passing check in a few seconds.
#
# 2. The push only changes files the stories don't use, such as docs, and
#    the previous commit's run passed. When that run is still going, this
#    waits for it to finish.
#
# 3. The push only accepts screenshots: every file it changes is a PNG in
#    story-screenshots/baselines, and
#    - the previous commit's run finished, compared every story the pull
#      request can affect (select.mjs), and found none that failed without a
#      picture,
#    - the pictures the push adds or changes are byte for byte the ones that
#      run offered, and the baselines it deletes are the ones that run said to
#      delete.
#    The stories haven't changed since that run took the pictures, so taking
#    them again would only compare each picture with itself. The stories that
#    run left out are still ones the pull request can't affect.
#
# Every push must add commits on top of the previous one (no force push or
# rebase). Anything else, including any error here, takes the screenshots.
#
# Reads GH_TOKEN, REPO, PR, ACTION, BASE, BEFORE and AFTER from the
# environment. Needs the gh CLI, jq and git, which GitHub's runners have.

# -E so a failure inside a function also reaches the ERR trap.
set -Euo pipefail

out() { echo "$1=$2" >> "$GITHUB_OUTPUT"; }
summary() { echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
take_screenshots() {
  echo "Taking the screenshots: $1."
  summary "Took the screenshots: $1."
  out run true
  exit 0
}
pass() {
  echo "$1"
  summary "$1"
  out run false
  exit 0
}
trap 'take_screenshots "a step of the reuse check failed"' ERR

# Files that can change what the stories look like. Keep in step with
# `affectsEveryStory` in select.mjs and the list in story-screenshots/README.md.
matters() {
  case "$1" in
    *.md) return 1 ;;
    src/* | public/* | .storybook/* | story-screenshots/* | package.json | package-lock.json) return 0 ;;
    next.config.ts | postcss.config.mjs | tsconfig.json | chromatic.config.json) return 0 ;;
    scripts/affected-stories.mjs | .github/workflows/story-screenshots.yml) return 0 ;;
    *) return 1 ;;
  esac
}

# Sets `files` to each file changed between two commits, as
# "<status> <blob sha> <path>" lines, and `ahead` to whether the second only
# adds commits on top of the first. GitHub lists at most 300 files, so a
# longer list takes the screenshots.
changed_files() {
  local compare count
  compare=$(gh api "repos/$REPO/compare/$1...$2")
  count=$(jq '.files | length' <<<"$compare")
  [ "$count" -lt 300 ] || take_screenshots "too many files changed to check"
  files=$(jq -r '.files[] | "\(.status) \(.sha // "-") \(.filename)"' <<<"$compare")
  ahead=$([ "$(jq -r .status <<<"$compare")" = ahead ] && echo true || echo false)
}

# 1. Nothing in the pull request matters.
changed_files "$BASE" "$AFTER"
relevant=false
while read -r _ _ file; do
  [ -n "$file" ] || continue
  if matters "$file"; then relevant=true; break; fi
done <<<"$files"
[ "$relevant" = true ] || pass "This pull request changes nothing the stories use, so there are no screenshots to take."

[ "$ACTION" = synchronize ] || take_screenshots "the pull request was opened or reopened"

changed_files "$BEFORE" "$AFTER"
[ "$ahead" = true ] || take_screenshots "the push rewrote the branch instead of adding to it"
push=$files
[ -n "$push" ] || take_screenshots "the push changes no files"

mode=unrelated
while read -r file_status _ file; do
  case "$file" in
    story-screenshots/baselines/*.png)
      mode=accept
      case "$file_status" in
        added | modified | removed) ;;
        *) take_screenshots "the push changes $file in a way this check doesn't follow ($file_status)" ;;
      esac
      ;;
    *) if matters "$file"; then take_screenshots "the push changes $file"; fi ;;
  esac
done <<<"$push"
# A push that accepts screenshots and also changes a file the stories don't
# use, such as a doc, still counts as accepting.

previous=$(gh run list -R "$REPO" --workflow story-screenshots.yml --commit "$BEFORE" --event pull_request \
  --json databaseId --jq '.[0].databaseId // empty')
[ -n "$previous" ] || take_screenshots "the previous commit has no Story screenshots run"
echo "Waiting for run $previous on the previous commit to finish."
gh run watch "$previous" -R "$REPO" --interval 30 > /dev/null || true
url="https://github.com/$REPO/actions/runs/$previous"

# The screenshots have to be taken. While this waited, a newer push may have
# replaced this commit. Its run is already taking them, and starting here
# would cancel it.
must_take() {
  head=$(gh api "repos/$REPO/pulls/$PR" --jq .head.sha)
  if [ "$head" != "$AFTER" ]; then
    echo "A newer commit replaced this one while it waited, so this run takes nothing."
    out run stale
    exit 0
  fi
  take_screenshots "$1"
}

# 2. The push changes only files the stories don't use.
if [ "$mode" = unrelated ]; then
  conclusion=$(gh run view "$previous" -R "$REPO" --json conclusion --jq .conclusion)
  [ "$conclusion" = success ] || must_take "the previous commit's run ended as $conclusion"
  out reused_run "$previous"
  pass "Reused the passing result of [run $previous]($url) on the previous commit. This push changes nothing the stories use."
fi

# 3. The push accepts screenshots.
dir=$(mktemp -d)
gh run download "$previous" -R "$REPO" --name story-screenshots-new-baselines --dir "$dir" > /dev/null 2>&1 ||
  must_take "run $previous has no new pictures to compare with"
manifest="$dir/manifest.json"
[ -f "$manifest" ] || must_take "run $previous has no manifest"

[ "$(jq -r .commit "$manifest")" = "$BEFORE" ] || must_take "run $previous took its pictures of another commit"
[ "$(jq -r .complete "$manifest")" = true ] || must_take "run $previous didn't compare every story it had to"
[ "$(jq -r '.broken | type' "$manifest")" = array ] || must_take "run $previous predates this check"
[ "$(jq '.broken | length' "$manifest")" = 0 ] || must_take "run $previous had stories that failed without a picture"

# What the push did to the baselines, and what the run offered, as sorted
# file names.
baselines=$(grep ' story-screenshots/baselines/' <<<"$push" || true)
pushed_update=$(awk '$1 != "removed" { sub(".*/", "", $3); print $3 }' <<<"$baselines" | sort)
pushed_remove=$(awk '$1 == "removed" { sub(".*/", "", $3); print $3 }' <<<"$baselines" | sort)
offered_update=$(jq -r '.update[]' "$manifest" | sort)
offered_remove=$(jq -r '.remove[]' "$manifest" | sort)
[ "$pushed_update" = "$offered_update" ] || must_take "the pictures the push adds or changes aren't the ones run $previous offered"
[ "$pushed_remove" = "$offered_remove" ] || must_take "the baselines the push deletes aren't the ones run $previous said to delete"

while read -r file_status sha file; do
  [ "$file_status" != removed ] || continue
  name=${file##*/}
  [ "$(git hash-object "$dir/$name")" = "$sha" ] || must_take "$file isn't the picture run $previous took"
done <<<"$baselines"

out reused_run "$previous"
pass "Reused [run $previous]($url) on the previous commit. This push only accepts the pictures that run took, so every story it compared now matches its baseline."
