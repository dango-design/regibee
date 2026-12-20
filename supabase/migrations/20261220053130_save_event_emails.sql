-- ============================================================================
-- Each email to an event's guests, kept as it was sent
-- ============================================================================
-- The host's page drew a sent email again each time a host opened it, from
-- the event as it is now. After a host changed the date, an old invitation
-- showed the new one. These tables keep the finished email instead (#801).
-- Saving and reading them is in src/lib/sent-emails-server.ts.
--
-- event_email_copies has one row for each different version of an email.
-- Guests who got the same words share a row. Guests whose email differed by
-- more than their name, such as one without the full address, have another.
-- - send_id or message_id: the send (event_sends) or the message
--   (event_messages) it came from. One of the two, never both.
-- - html: the email, with "#" for every link of the guest's own and without
--   the image that records an open. It never holds a guest's RSVP link.
-- - greeting_slot: the random text that stands for the greeting's name in
--   html, or null when the email greets nobody by name.
--
-- event_email_copy_guests says which version each guest got, and the name it
-- greeted them by.
--
-- Deleting the send, the message or the event deletes its copies, and
-- deleting a guest deletes the guest's row.
--
-- Both tables are server-only, like event_sends: row level security on, no
-- policies and no grants. Neither has a key to events, so Supabase's API gets
-- no second route between tables that already link (error PGRST201, see
-- CLAUDE.md "Database changes"). The server checks the event through the send
-- or the message.
--
-- Run this before deploying the code that uses it. It only adds tables, so
-- the live code keeps working.

create table if not exists public.event_email_copies (
  id uuid primary key default gen_random_uuid(),
  send_id uuid references public.event_sends (id) on delete cascade,
  message_id uuid references public.event_messages (id) on delete cascade,
  subject text not null,
  from_name text not null,
  html text not null,
  greeting_slot text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(send_id, message_id) = 1)
);

create index if not exists event_email_copies_send_id_idx on public.event_email_copies (send_id) where send_id is not null;
create index if not exists event_email_copies_message_id_idx on public.event_email_copies (message_id) where message_id is not null;

alter table public.event_email_copies enable row level security;
revoke all on public.event_email_copies from anon, authenticated;

create table if not exists public.event_email_copy_guests (
  copy_id uuid not null references public.event_email_copies (id) on delete cascade,
  guest_id uuid not null references public.event_guests (id) on delete cascade,
  greeting text,
  primary key (copy_id, guest_id)
);

create index if not exists event_email_copy_guests_guest_id_idx on public.event_email_copy_guests (guest_id);

alter table public.event_email_copy_guests enable row level security;
revoke all on public.event_email_copy_guests from anon, authenticated;
