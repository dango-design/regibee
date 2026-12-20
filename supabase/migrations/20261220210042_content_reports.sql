-- ============================================================================
-- Reports
-- ============================================================================
-- Anyone can report a profile, a comment on an invitation, an invitation or a
-- list (src/lib/reports.ts). Each report is a row here, and an email to the
-- support team. The support team reads them at /support/reports.
--
-- - kind and reason are what was reported and why.
-- - note is what the reporter wrote, if anything.
-- - reporter_id is the account that reported it. Null for someone signed out,
--   and once that account is deleted.
-- - reported_user_id is the account behind what was reported: the profile's,
--   the comment's writer, the event's or the list's owner. Null when there is
--   none, such as a guest without an account, and once that account is
--   deleted.
-- - registry_id, event_id and comment_id say which list, event or comment.
--   They have no foreign keys, so the table gives Supabase's API no second
--   route between those tables (see "Database changes" in CLAUDE.md). A report
--   keeps its id after the thing is deleted.
-- - copy is what the reporter saw when they reported it: the comment's words,
--   the list's or event's title, the person's name. The thing may change or
--   go before anyone reads the report.
-- - address_hash is a keyed hash of a signed-out reporter's internet address,
--   used only to count their reports. The daily gift job clears it after a
--   day, and deletes reports after a year (src/lib/reports-server.ts). The
--   privacy policy says both.
--
-- Only the server reads or writes it: RLS is on with no policies.
--
-- It adds a table and changes no rows, so the live code keeps working.
--
-- Run this before merging the PR that adds it. Until it runs, sending a report
-- fails with an error, and the rest of the site works.
--
-- Safe to run more than once.

begin;

create table if not exists public.content_reports (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  kind             text not null check (kind in ('profile', 'comment', 'event', 'list')),
  reason           text not null check (reason in ('sexual', 'harassment', 'scam', 'other')),
  note             text check (char_length(note) between 1 and 1000),
  reporter_id      uuid references auth.users(id) on delete set null,
  reported_user_id uuid references auth.users(id) on delete set null,
  registry_id      uuid,
  event_id         uuid,
  comment_id       uuid,
  copy             jsonb not null default '{}'::jsonb,
  address_hash     text
);

create index if not exists idx_content_reports_created_at on public.content_reports(created_at desc);
create index if not exists idx_content_reports_reporter on public.content_reports(reporter_id, created_at)
  where reporter_id is not null;
create index if not exists idx_content_reports_address on public.content_reports(address_hash, created_at)
  where address_hash is not null;

-- Server only.
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;

commit;
