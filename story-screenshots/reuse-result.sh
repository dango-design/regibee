#!/usr/bin/env bash
# Decides whether a pull request's push needs the story screenshots taken
# again, for .github/workflows/story-screenshots.yml. It writes run=true or
# run=false (the previous commit's run already settles it) to $GITHUB_OUTPUT.
#
# The usual case is accepting screenshots: the check fails, someone runs
# `npm run screenshots:accept` and pushes the new baselines. The stories
# haven't changed since the run that took those pictures, so taking them
# again would only compare each picture with itself.
#
# A push reuses the previous commit's run only when all of these hold:
# - it adds commits on top of the previous one (no force push or rebase),
# - every file it changes is a PNG in story-screenshots/baselines,
# - the previous commit's run finished, compared every story, and found none
#   that failed without a picture,
# - the pictures the push adds or changes are byte for byte the ones that run
#   offered, and the baselines it deletes are the ones that run said to delete.
# Anything else, including any error here, takes the screenshots.
#
# Reads GH_TOKEN, REPO, ACTION, BEFORE and AFTER from the environment. Needs
# the gh CLI, jq and git, which GitHub's runners have.

set -uo pipefail

out() { echo "$1=$2" >> "$GITHUB_OUTPUT"; }
summary() { echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
take_screenshots() {
  echo "Taking the screenshots: $1."
  summary "Took the screenshots: $1."
  out run true
  exit 0
}
trap 'take_screenshots "a step of the reuse check failed"' ERR

[ "$ACTION" = synchronize ] || take_screenshots "the pull request was opened or reopened"

compare=$(gh api "repos/$REPO/compare/$BEFORE...$AFTER")
status=$(jq -r .status <<<"$compare")
[ "$status" = ahead ] || take_screenshots "the push rewrote the branch instead of adding to it ($status)"
count=$(jq '.files | length' <<<"$compare")
# GitHub lists at most 300 files.
[ "$count" -lt 300 ] || take_screenshots "the push changes too many files to check"
[ "$count" -gt 0 ] || take_screenshots "the push changes no files"

# Each changed file as "<status> <blob sha> <path>".
changed=$(jq -r '.files[] | "\(.status) \(.sha // "-") \(.filename)"' <<<"$compare")
while read -r file_status _ file; do
  case "$file" in
    story-screenshots/baselines/*.png) ;;
    *) take_screenshots "the push changes $file" ;;
  esac
  case "$file_status" in
    added | modified | removed) ;;
    *) take_screenshots "the push changes $file in a way this check doesn't follow ($file_status)" ;;
  esac
done <<<"$changed"

previous=$(gh run list -R "$REPO" --workflow story-screenshots.yml --commit "$BEFORE" \
  --json databaseId,status --jq '.[0] | select(.status == "completed") | .databaseId')
[ -n "$previous" ] || take_screenshots "the previous commit has no finished Story screenshots run"

dir=$(mktemp -d)
gh run download "$previous" -R "$REPO" --name story-screenshots-new-baselines --dir "$dir" ||
  take_screenshots "run $previous has no new pictures to compare with"
manifest="$dir/manifest.json"
[ -f "$manifest" ] || take_screenshots "run $previous has no manifest"

[ "$(jq -r .commit "$manifest")" = "$BEFORE" ] || take_screenshots "run $previous took its pictures of another commit"
[ "$(jq -r .complete "$manifest")" = true ] || take_screenshots "run $previous didn't compare every story"
[ "$(jq -r '.broken | type' "$manifest")" = array ] || take_screenshots "run $previous predates this check"
[ "$(jq '.broken | length' "$manifest")" = 0 ] || take_screenshots "run $previous had stories that failed without a picture"

# What the push did, and what the run offered, as sorted file names.
pushed_update=$(awk '$1 != "removed" { sub(".*/", "", $3); print $3 }' <<<"$changed" | sort)
pushed_remove=$(awk '$1 == "removed" { sub(".*/", "", $3); print $3 }' <<<"$changed" | sort)
offered_update=$(jq -r '.update[]' "$manifest" | sort)
offered_remove=$(jq -r '.remove[]' "$manifest" | sort)
[ "$pushed_update" = "$offered_update" ] || take_screenshots "the pictures the push adds or changes aren't the ones run $previous offered"
[ "$pushed_remove" = "$offered_remove" ] || take_screenshots "the baselines the push deletes aren't the ones run $previous said to delete"

while read -r file_status sha file; do
  [ "$file_status" != removed ] || continue
  name=${file##*/}
  [ "$(git hash-object "$dir/$name")" = "$sha" ] || take_screenshots "$file isn't the picture run $previous took"
done <<<"$changed"

url="https://github.com/$REPO/actions/runs/$previous"
echo "This push accepts exactly the pictures $url took, so it reuses that run."
summary "Reused [run $previous]($url) on the previous commit. This push only accepts the pictures that run took, so every story now matches its baseline."
out run false
out reused_run "$previous"
