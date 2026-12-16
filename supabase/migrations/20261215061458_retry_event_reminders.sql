-- ============================================================================
-- Keep automatic event reminders that Resend refused, to send them later
-- ============================================================================
-- The daily job marks an event as reminded before it emails anyone, so two
-- runs can't both send. When Resend refuses the emails, at its daily limit
-- for example, those reminders were lost. Now the app saves who didn't get
-- one here, and the hourly job (/api/cron/gift-holds) tries again while the
-- reminder is still useful (src/lib/event-reminder-retries.ts).
--
-- A run deletes a row before it sends, so two runs can't both send it. If
-- Resend refuses again, the app puts the row back.
--
-- guest_ids holds only the guests whose email certainly didn't go.
--
-- Server only: the app reads and writes it with the service-role client.
--
-- Safe to run before or after deploying the app code. Until this table
-- exists, a refused reminder is lost, as before.
--
-- Safe to run more than once.

begin;

create table if not exists public.event_reminder_retries (
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('day_before', 'rsvp', 'exchange')),
  -- The date the reminder is for: the event's, or its reply-by date for 'rsvp'.
  for_date date not null,
  guest_ids uuid[] not null,
  created_at timestamptz not null default now(),
  primary key (event_id, kind, for_date)
);

alter table public.event_reminder_retries enable row level security;
revoke all on public.event_reminder_retries from anon, authenticated;

commit;
