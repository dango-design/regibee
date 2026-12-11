#!/usr/bin/env bash
# Vercel's Ignored Build Step (`ignoreCommand` in vercel.json). Vercel skips
# the build when this exits 0 and builds when it exits 1.
#
# It skips a preview build when every file changed since the branch's last
# deployment is one the site never builds from: docs, accepted story
# screenshots, CI workflows, Claude's own files and the phone app. Accepting
# screenshots and fixing docs then don't use up a deploy (Hobby allows 100 a
# day) or hold up the preview queue.
#
# Production always builds. So does any doubt: the first deployment of a
# branch, a previous deployment that isn't in Vercel's shallow clone, a
# redeploy of the same commit, or any error.
#
# `next build` type-checks every .ts file the root tsconfig.json includes,
# e2e/ and extension/ among them, so those still build: a type error there
# would otherwise first show when main deploys.

set -u
build() {
  echo "Building: $1."
  exit 1
}

[ "${VERCEL_ENV:-}" = preview ] || build "this is not a preview deployment"
base=${VERCEL_GIT_PREVIOUS_SHA:-}
[ -n "$base" ] || build "this branch has no earlier deployment"
git cat-file -e "$base^{commit}" 2>/dev/null || build "the last deployed commit isn't in the clone"
files=$(git diff --name-only "$base" HEAD) || build "the comparison with the last deployed commit failed"
[ -n "$files" ] || build "nothing changed since the last deployment, so this is a redeploy"

while IFS= read -r file; do
  case "$file" in
    *.md | story-screenshots/baselines/* | .github/* | mobile/*) ;;
    .claude/*.ts | .claude/*.tsx | .claude/*.mts) build "$file changed" ;;
    .claude/*) ;;
    *) build "$file changed" ;;
  esac
done <<<"$files"

echo "Skipping the build: nothing the site builds from changed since $base."
exit 0
