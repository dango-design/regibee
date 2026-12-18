-- ============================================================================
-- Held guest emails: a host's message or change notice waits 15 seconds
-- ============================================================================
-- A host confirms a message to guests, or an email about a new date, time or
-- place, and then has 15 seconds to undo it, as invitations already do
-- (event_sends.send_at). This table holds each one during that wait. The
-- page sends it when the wait is over (deliverHeldEmail in
-- src/lib/actions/event-messages.ts), and the hourly job sends any left
-- waiting because the page closed (processDueHeldEmails in
-- src/lib/held-emails-server.ts). Undo deletes the row.
--
-- `kind` is 'message' or 'change'. `input` is what the host chose: for a
-- message its audience, subject, body and the guest or tag; for a change the
-- old date, time and place and the audience. The guests it reaches are
-- worked out again when it goes.
--
-- `status` goes from 'waiting' to 'sending' when something claims the row to
-- send it, so nothing goes twice. The row is deleted once it's sent.
--
-- Server-only, like event_sends: row level security on, no policies and no
-- grants. It has a key to events only, so Supabase's API gets no second
-- route between two tables (see "Database changes" in CLAUDE.md).
--
-- Run this before merging the code that uses it. It only adds a table, so
-- the live code keeps working.

create table public.held_guest_emails (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('message', 'change')),
  input jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'sending')),
  send_at timestamptz not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index held_guest_emails_due on public.held_guest_emails (status, send_at);
create index held_guest_emails_event on public.held_guest_emails (event_id);

alter table public.held_guest_emails enable row level security;
revoke all on public.held_guest_emails from anon, authenticated;
