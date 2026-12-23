-- ============================================================================
-- Helpers on a plan, and the hosts' weekly planning email
-- ============================================================================
-- What this adds:
--
-- 1. event_plans.handed_out: who a host has sent their part of the plan to
--    from the Planning tab's Summary, by their key ("host:<account id>",
--    "guest:<guest id>" or a typed name), like
--      { "Maria": { "on": "2027-03-01", "mark": "1f3k9..." } }
--    `mark` is a short mark of what the text covered, so the Summary can say
--    when it has changed since (src/lib/event-planning-helper.ts). The text
--    itself isn't kept.
--
-- 2. event_plans.todos_emailed_for: the Monday the hosts' weekly email about
--    this plan's to-dos last went out for, so two runs can't both send it
--    (src/lib/plan-email-server.ts). It's here and not on events, since
--    guests' loaders read that table.
--
-- 3. profiles.plan_emails: whether the account gets that weekly email. On by
--    default. Set on the Account page, and the email links there.
--
-- Access:
-- - event_plans has no policies and no grants: guests never see it, and only
--   the server reaches it with the service-role key.
-- - The new profiles column follows the table's existing rules: a signed-in
--   session can read its own row but only update full_name and avatar_url,
--   so the server saves it (setPlanEmails).
--
-- Run this before deploying the code that uses it. It only adds columns, so
-- the live code keeps working. It is safe to run twice.

begin;

alter table public.event_plans
  add column if not exists handed_out jsonb not null default '{}'::jsonb check (pg_column_size(handed_out) <= 16384),
  add column if not exists todos_emailed_for date;

alter table public.profiles
  add column if not exists plan_emails boolean not null default true;

commit;
