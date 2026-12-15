#!/usr/bin/env bash
# Reports the daily full run on main, for .github/workflows/story-screenshots.yml.
#
# GitHub only emails a failed scheduled run to whoever last changed its
# schedule, so this opens an issue instead. While the issue is open, another
# failed run adds a comment to it. A passing run closes it.
#
# Reads GH_TOKEN, REPO, RESULT (the last job's result) and RUN_URL from the
# environment. Needs the gh CLI.
set -euo pipefail

title="Story screenshots: the daily run on main failed"
# Only an issue this workflow opened, in case someone else's has the same title.
open=$(gh issue list -R "$REPO" --app github-actions --state open --limit 100 --json number,title \
  --jq "[.[] | select(.title == \"$title\")][0].number // empty")

if [ "$RESULT" = success ]; then
  [ -z "$open" ] || gh issue close "$open" -R "$REPO" --comment "The daily run passed: $RUN_URL"
  exit 0
fi

if [ -n "$open" ]; then
  gh issue comment "$open" -R "$REPO" --body "The daily run failed again: $RUN_URL"
  exit 0
fi

gh issue create -R "$REPO" --title "$title" --body "The daily run of every story on \`main\` failed: $RUN_URL

Its summary page lists the stories. \`npm run screenshots:view -- --run ${RUN_URL##*/}\` shows the pictures, for 7 days.

A pull request only takes the stories its changes can affect, so this run finds what those runs left out. See \"The daily run\" in [story-screenshots/README.md](https://github.com/$REPO/blob/main/story-screenshots/README.md)."
