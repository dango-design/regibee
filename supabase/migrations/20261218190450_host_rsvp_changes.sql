-- ============================================================================
-- Who changed a guest's RSVP, when it was a host
-- ============================================================================
-- A host can set a guest's answer by hand, after a call or a text. It saved
-- exactly like the guest's own reply, so nobody could tell the two apart. Each
-- change a host makes now gets a row here: the answer before and when it was
-- given, the new answer, and which host made it. A guest's own replies aren't
-- saved here. The page works them out from event_guests.responded_at and these
-- rows (src/lib/rsvp-changes.ts).
--
-- Only hosts see it. The table has row level security on and no grants, so
-- only the server reads it. It isn't a column on event_guests because that
-- table is read with select("*") in places that serve guests.
--
-- It has no event_id: a table with keys to both events and event_guests would
-- give Supabase's API a second route between them (error PGRST201, see
-- "Database changes" in CLAUDE.md). host_id points at auth.users, which the
-- API doesn't show, so it adds no route to profiles either. It goes blank when
-- the host deletes their account.
--
-- Run this before merging the code that uses it. It only adds a table. RSVPs
-- hosts changed before it stay shown as the guest's own replies.

create table if not exists public.event_rsvp_changes (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.event_guests (id) on delete cascade,
  host_id uuid references auth.users (id) on delete set null,
  from_status text not null check (from_status in ('pending', 'yes', 'no', 'maybe', 'waitlist')),
  -- When the answer before was given. Null when there was none.
  from_at timestamptz,
  to_status text not null check (to_status in ('pending', 'yes', 'no', 'maybe')),
  -- The same time as the guest's responded_at, which is how the page knows
  -- the answer they have now is this one.
  created_at timestamptz not null default now()
);

create index if not exists event_rsvp_changes_guest_id_idx on public.event_rsvp_changes (guest_id, created_at);
-- Deleting an account looks up the changes it made.
create index if not exists event_rsvp_changes_host_id_idx on public.event_rsvp_changes (host_id) where host_id is not null;

alter table public.event_rsvp_changes enable row level security;
revoke all on public.event_rsvp_changes from anon, authenticated;
