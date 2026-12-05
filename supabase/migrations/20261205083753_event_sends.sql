-- ============================================================================
-- Event sends: each email a host sends to chosen guests, and who got it
-- ============================================================================
-- A host picks guests on the guest list and sends them an invitation, a save
-- the date or a reminder, now or at a set time. Each send keeps its own
-- wording, so the November invitation can say something different from the
-- October save the date. The Messages tab lists every send: drafts, scheduled
-- and sent. The rules are in src/lib/event-sends.ts; sending is in
-- src/lib/event-sends-server.ts.
--
-- event_sends is one row per send. `content` is the host's choices for the
-- email (subject, message, which picture leads it, which lines show, the
-- button), read with cleanSendContent. `guest_ids` is who the host picked.
-- A send to go now waits a few seconds (send_at), so the host can undo it.
-- The hourly cron job sends anything that's due (processDueSends).
--
-- event_send_guests is one row per guest a send reached, with how that
-- guest's email went, from Resend's webhook and the open image
-- (src/lib/email-tracking.ts). The guest list still reads the latest state
-- from event_guests, as before; these rows are the history.
--
-- Both tables are server-only, like event_guest_tags: row level security on,
-- no policies and no grants. event_send_guests has no key to events: like
-- event_guest_tags, it carries the event's id in two-column keys to the send
-- and to the guest, so a send only reaches guests of its own event, and
-- Supabase's API gets no second route between events and event_guests
-- (error PGRST201, see CLAUDE.md "Database changes").
--
-- event_guests gets two columns:
-- - save_the_date_at: when the guest was last sent a save the date. A guest
--   with one and no invitation yet sees "invitation coming" on their link.
-- - invite_method: 'in_person' or 'mail' when the host invites them that
--   way. They count as invited, and sends skip them.
--
-- Run this before deploying the code that uses it. It only adds tables and
-- columns, so the live code keeps working.

alter table public.event_guests
  add column if not exists save_the_date_at timestamptz,
  add column if not exists invite_method text check (invite_method in ('in_person', 'mail'));

create table public.event_sends (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('invitation', 'save_the_date', 'reminder')),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent')),
  content jsonb not null default '{}'::jsonb,
  guest_ids uuid[] not null default '{}',
  -- When a scheduled send goes. Null for a draft.
  send_at timestamptz,
  sent_at timestamptz,
  -- Guests it reached, and emails sent, family copies included.
  sent_count integer not null default 0,
  email_count integer not null default 0,
  -- Why some or all of it didn't go, such as today's email limit.
  error text,
  -- Sent by Regibee on its own, like the reminder before the reply-by date.
  automatic boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, event_id)
);

create index event_sends_event_id_idx on public.event_sends (event_id, created_at desc);
create index event_sends_due_idx on public.event_sends (send_at) where status = 'scheduled';

alter table public.event_sends enable row level security;
revoke all on public.event_sends from anon, authenticated;

create table public.event_send_guests (
  send_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  sent_at timestamptz not null default now(),
  delivered_at timestamptz,
  opened_at timestamptz,
  bounced_at timestamptz,
  primary key (send_id, guest_id),
  foreign key (send_id, event_id) references public.event_sends (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.event_guests (id, event_id) on delete cascade
);

create index event_send_guests_guest_id_idx on public.event_send_guests (guest_id);

alter table public.event_send_guests enable row level security;
revoke all on public.event_send_guests from anon, authenticated;
