---
name: pr-review-page
description: Publish a review page for a Regibee pull request once its checks finish. The page says what changed, why it is safe to merge, and shows before and after pictures of the snapshots the PR changed in Chromatic. Use after opening a PR when its checks complete, or when the user asks for a review, a summary of what a PR changed visually, or whether a PR is good to merge.
---

# PR review page

The canonical instructions and supporting files for this skill live in
[`.claude/skills/pr-review-page/`](../../../.claude/skills/pr-review-page/SKILL.md)
(kept as the single source of truth so all agents stay in sync).

Before proceeding, read:
- [`.claude/skills/pr-review-page/SKILL.md`](../../../.claude/skills/pr-review-page/SKILL.md)
- [`.claude/skills/pr-review-page/example.html`](../../../.claude/skills/pr-review-page/example.html)

Use `.claude/skills/pr-review-page/review_images.py` for image comparison and
diff rendering as documented in that skill.

## Cross-agent tool notes

When running outside Claude Code (for example in Antigravity or Codex):
- **Publishing the page**: write the HTML review page and any local diff images
  to the agent's user-facing artifact directory (with relative paths to images
  stored alongside the HTML file) instead of using a Claude-only `Artifact`
  tool.
- **Chromatic vs. Story screenshots**: if Chromatic MCP tools
  (`chromatic_get_latest_build`, `chromatic_mutate`,
  `chromatic_list_accessibility_changes`) are unavailable or Chromatic is paused
  (`isLimited: true`), follow the **When Chromatic is paused** path using `gh`
  CLI and the `Story screenshots` workflow artifacts (`npm run screenshots:accept`
  when accepting visual updates).
- **Accept and merge prompt**: where the canonical skill mentions `wrap_up`, end
  the turn with the review page link, a concise summary of the verdict/checks,
  and a direct confirmation question asking whether to run any pending
  pre-merge migration, accept changes, and merge. Never run migrations, accept
  baselines/Chromatic tests, or merge without explicit user confirmation, except
  where "Merging without asking" in `CLAUDE.md` allows it.
