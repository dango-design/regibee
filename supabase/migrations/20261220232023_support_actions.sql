-- ============================================================================
-- Support actions: handled reports and suspended accounts
-- ============================================================================
-- The support team's first two actions (see "Support actions" in
-- .claude/rules/support-view.md):
--
-- 1. Marking a report handled. Three columns on content_reports say who
--    handled it, when, and an optional note. A report with handled_at set is
--    handled; reopening it clears all three. They go with the report when it's
--    deleted after a year.
--
-- 2. Suspending an account. account_suspensions holds one row for each
--    suspended account: why, when, and who on the team did it. Lifting the
--    suspension deletes the row. The website also bans the account in
--    Supabase Auth (ban_duration), which stops it signing in. This table is
--    what hides its profile, lists and invitations from everyone else.
--
-- support_actions records each of these, like support_views records each
-- look. Only people with access to the Supabase project can read it, in the
-- SQL Editor:
--
--   select a.created_at, u.email as support, a.what, a.note
--     from public.support_actions a
--     left join auth.users u on u.id = a.support_user_id
--    where a.account_id = '<account id>'
--    order by a.created_at desc;
--
-- Only the server reads or writes these: RLS is on with no policies.
--
-- It adds a table, columns and an index, and changes no rows, so the live
-- code keeps working. Run it before merging the PR that adds it. Until it
-- runs, the reports page and account pages fail to load for the support team,
-- and every other page works: the code treats a missing table as nobody
-- suspended.
--
-- Safe to run more than once.

begin;

-- ----------------------------------------------------------------------------
-- 1. Handled reports
-- ----------------------------------------------------------------------------

alter table public.content_reports
  add column if not exists handled_at   timestamptz,
  add column if not exists handled_by   uuid references auth.users(id) on delete set null,
  add column if not exists handled_note text check (char_length(handled_note) between 1 and 500);

create index if not exists idx_content_reports_open on public.content_reports(created_at desc)
  where handled_at is null;

-- ----------------------------------------------------------------------------
-- 2. Suspended accounts
-- ----------------------------------------------------------------------------

create table if not exists public.account_suspensions (
  -- The row goes when the account is deleted.
  user_id      uuid primary key references auth.users(id) on delete cascade,
  reason       text not null check (char_length(btrim(reason)) between 1 and 500),
  suspended_at timestamptz not null default now(),
  -- Null once that support account is deleted. The row stays.
  suspended_by uuid references auth.users(id) on delete set null
);

alter table public.account_suspensions enable row level security;
revoke all on public.account_suspensions from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. A record of what the support team did
-- ----------------------------------------------------------------------------

create table if not exists public.support_actions (
  id              bigint generated always as identity primary key,
  -- Null once that support account is deleted. The row stays.
  support_user_id uuid references auth.users(id) on delete set null,
  what            text not null check (what in ('suspend', 'unsuspend', 'report_handled', 'report_reopened')),
  -- The account acted on: the suspended account, or the account a report was
  -- about. The row goes when that account is deleted, with the rest of its
  -- data, as in support_views. Null for a report about no account.
  account_id      uuid references auth.users(id) on delete cascade,
  -- The report handled or reopened. Null once the report is deleted.
  report_id       uuid references public.content_reports(id) on delete set null,
  -- The reason for a suspension, or the note on a handled report.
  note            text check (char_length(note) <= 500),
  created_at      timestamptz not null default now()
);

create index if not exists idx_support_actions_account on public.support_actions(account_id, created_at)
  where account_id is not null;
create index if not exists idx_support_actions_report on public.support_actions(report_id)
  where report_id is not null;
create index if not exists idx_support_actions_support_user on public.support_actions(support_user_id);

alter table public.support_actions enable row level security;
revoke all on public.support_actions from anon, authenticated;

commit;
