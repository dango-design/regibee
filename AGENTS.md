# Regibee Agent Instructions

[`CLAUDE.md`](CLAUDE.md) is the canonical reference for Regibee's live services, safety rules, and workflows. The rules for each feature are in [`.claude/rules/`](.claude/rules), one file per area. Read `CLAUDE.md`, then the files for what you are changing, before changing code. Only Claude Code loads those files by itself. See [`README.md`](README.md) for local setup and [`mobile/AGENTS.md`](mobile/AGENTS.md) when working in `mobile/`.

This file repeats some rules from `CLAUDE.md`. When you change a rule here, make the same change in `CLAUDE.md` in the same pull request, and the other way round.

## Feature rules by area

Each file is in `.claude/rules/`. "Rules by area" in `CLAUDE.md` lists the sections in each one.

- **Events:** `event-hosting.md`, `event-rsvps.md`, `event-guest-list.md`, `event-families-and-groups.md`, `event-messages-and-sends.md`, `event-sent-emails.md`, `event-invitation-design.md`, `event-photos.md`, `event-planning.md`
- **Lists and gifts:** `lists.md`, `gifts.md`, `gift-ideas.md`, `inspiration.md`, `gift-history.md`, `products.md`
- **People and accounts:** `home-and-profiles.md`, `sign-in.md`, `emails.md`, `support-view.md`, `reports.md`
- **Website:** `website-ui.md`, `search-engines.md`, `analytics.md`
- **Phone app and extension:** `mobile-app.md`, `browser-extension.md`
- **Tests:** `visual-tests.md`, `end-to-end-tests.md`

A change that shows a list, a gift or a guest's details somewhere new needs the file for that data, not only the one for the page.

## Production and data safety

- **Single database:** Supabase `regibee` (`ibfvmgpfwhhyrhnxaxig`) is the only hosted database; preview deploys and `.env.local` pulled from Vercel talk to it too. Use `/demo` (no writes) or local Docker Supabase (`npm run e2e:db`) for testing instead of mutating production data.
- **Keys and RLS:** The anon key ships in the browser, so table RLS is the boundary for client/app/extension queries. Use `SUPABASE_SERVICE_ROLE_KEY` only in server code, and always authorize or filter by an ID or slug the viewer may access.

## Public-repo privacy guardrails

This repository is public (`dango-design/regibee`). Anyone can read commits, branches, PRs, issues, and files. Keep out anything that might not be public:

- Registry, user, purchase, or event IDs, slugs, or invite tokens
- Names, email addresses (including support team emails), or anything else about owners, guests, or other accounts
- Real user data (such as gift counts or registry contents)
- Preview/deployment URLs or links to Vercel, Supabase, Resend, or Chromatic dashboards
- Keys, tokens, or env values (even partial ones)
- Screenshots of real pages, text copied from them, or saved store pages (`~/.regibee/extension-test-pages`)

Describe problems through the code and pages instead. If you aren't sure whether something is public, leave it out. Track follow-up work as GitHub Issues (`gh issue create`), and put `Fixes #N` in PR descriptions that close an issue.

## Database migration safety

- Migrations live in `supabase/migrations/`. **Nothing runs them automatically on deploy**, and production has no migration history table — inspect production before running any file.
- Create new migrations with `supabase migration new <name>` (UTC timestamp prefix; never pick a number by hand) and verify with `npm run check:migrations`.
- There is no staging database: read new SQL closely before running on production (`supabase db query --remote -f supabase/migrations/<file>.sql`, or inspect first with `supabase db query --remote=ibfvmgpfwhhyrhnxaxig --read-only ...`).
- **Deploy order:**
  - Migrations that add schema, functions, triggers, or policies used by new code must run **before** merging the PR.
  - Migrations that restrict access or drop schema still used by live code must run **after** the new code deploys.
  - So must migrations that change data only the new code handles. `20261212193700_links_follow_names.sql` is one: it changes links that the older code doesn't redirect.
- **Avoid `PGRST201` ambiguous joins:** Adding a table with foreign keys to two tables that already link creates a second PostgREST route and breaks unadorned joins. Explicitly name the relationship in every join across the website and `mobile/src/lib/data.ts` before running the migration.
- Test RLS on production without persisting changes by wrapping queries in a `DO` block (`set local role`, `request.jwt.claims`) ending in `raise exception`.

## Pre-PR verification commands

Always run before opening a PR:

- `npx tsc --noEmit`
- `npm run build`

Run additional checks matching what changed:

- **Components or stories:** `npm run build-storybook`. Do not add `chromatic: { disableSnapshot: false }` to new stories unless requested (Chromatic stays around ~40 snapshots). Never commit macOS screenshots to `story-screenshots/baselines` (baselines must come from CI's Ubuntu runner via `npm run screenshots:accept`).
- **Migrations (`supabase/migrations`):** `npm run check:migrations`.
- **`src/lib/`, `supabase/` or `scripts/`:** `npm test` (Node test runner).
- **`src/lib/auth-email-templates.ts`:** `npm run auth-emails`, and copy any new subject into `supabase/config.toml` (update production templates after merging).
- **E2E flows / emails / `supabase/migrations` / `e2e/`:** if Docker is running, run relevant specs with `npm run test:e2e -- e2e/<file>.spec.ts` (run `npm run e2e:db` first only after adding a migration). Both wait while another worktree is testing and start by themselves, so run them in the background. Do not stop another session's test run, and do not copy `e2e/` to another port to skip the wait. Otherwise let CI run **End-to-end tests**.
- **`extension/` or shared extension libs (`extension.ts`, `clean-link.ts`, `gtin.ts`, `item-categories.ts`, `item-match.ts`, `retailers.ts`, `store-item-name.ts`, `wishlist-import.ts`):** `npm run extension:build` and `npm run test:extension` (skips if saved store pages are absent).
- **`mobile/`, `extension/src/product-reader.ts`, `@shared/*` files, or app-called loaders/actions:** run `npm run lint`, `npm run check` and `npm test` in `mobile/` (run `npm run product-reader` in `mobile/` first if `extension/src/product-reader.ts` changed; add new `@shared/*` files to `.github/workflows/mobile-update.yml` paths).

*(Note: root `npm run lint` currently fails because `eslint.config.mjs` imports `eslint-plugin-storybook`, which is not in `package.json`.)*

## Post-PR review page workflow

After opening a PR, wait for checks to finish (`chromatic` when active, `Website build`, `Story screenshots`, and `End-to-end tests`; the last three report on every PR and pass in seconds when it changes nothing they test; while Chromatic is paused / `isLimited: true`, skip waiting on `chromatic`, `UI Tests`, and `UI Review` and use `Story screenshots` instead). There is no `Vercel` check to wait for: only `main` deploys, because the Vercel plan allows 100 deploys a day. "Previews" in `CLAUDE.md` says how to get a preview URL when someone needs one.

Publish a review page using the `pr-review-page` skill ([`.agents/skills/pr-review-page/SKILL.md`](.agents/skills/pr-review-page/SKILL.md) / [`.claude/skills/pr-review-page/SKILL.md`](.claude/skills/pr-review-page/SKILL.md)):

- Summarize what changed, why it is safe to merge, check results, visual diffs (if UI/stories changed), and whether any PR migrations are already applied on production (verify read-only; never assume a migration ran).
- Merge without asking, and skip the review page, only when "Merging without asking" in `CLAUDE.md` allows it. Otherwise don't accept Chromatic or screenshot changes, run migrations or merge: share the review page link and end the turn asking the user to confirm.
- `main` only takes a PR once its required checks pass (`gh pr checks <n> --required` lists them). Don't merge past a failing one with admin rights unless the user asks for it on that PR. A workflow with a required check must have no `paths` under `pull_request`, or a PR it skips can never merge. Never require `Vercel`: PRs don't deploy, so it never reports on them.
- Every push starts the checks again, and GitHub runs only 20 machines at once for the whole repo. Finish and check the work before the first push, let the checks finish and then send every fix in one push, and merge `main` into the branch only to fix a conflict or when it needs something new on `main`. Being behind `main` doesn't block a merge.
- Merge pull requests with squash (`gh pr merge <n> --squash`), so each lands on `main` as one commit. When a branch does need updating, merge `main` into it; never rebase, since that needs a force-push.
- Turn on auto-merge (`gh pr merge <n> --squash --auto`) only when the user asked to merge that PR, and never on one that adds a migration. It waits only for the required checks, so make sure the others have passed first.
