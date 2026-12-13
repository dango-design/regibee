-- ============================================================================
-- Cap how many test emails one account sends itself in a day
-- ============================================================================
-- "Send me a test" in the composer (src/components/event-send-composer.tsx)
-- emails an invitation to the host's own address. Those don't count against
-- the account's daily emails (email_sends), so this counts them on their own.
-- The app allows 20 in 24 hours (underTestLimit in
-- src/lib/event-sends-server.ts). It keeps only who sent one and when, and
-- the app deletes rows older than a day.
--
-- Server only, like name_searches: the app reads and writes it with the
-- service-role client.
--
-- Safe to run before or after deploying the app code. Until this table
-- exists, the app can't count test emails, so it doesn't limit them.
--
-- Safe to run more than once.

begin;

create table if not exists public.test_email_sends (
  user_id uuid not null references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now()
);

create index if not exists idx_test_email_sends_user
  on public.test_email_sends(user_id, sent_at);

alter table public.test_email_sends enable row level security;
revoke all on public.test_email_sends from anon, authenticated;

commit;
