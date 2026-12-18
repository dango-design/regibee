-- ============================================================================
-- Two more co-host roles, and who added each guest
-- ============================================================================
-- What this adds:
--
-- 1. Two roles between 'view' and 'edit' for co-hosts and co-host invitations
--    (src/lib/event-host-roles.ts): 'add_guests' adds guests and changes only
--    the ones they added, and 'manage_guests' changes every guest but not the
--    event. Nobody's role changes.
-- 2. event_guests.invited_by, the host who added the guest. People a guest
--    brings get the same one. Null for guests added before this, guests who
--    RSVPed from the event's link, and guests whose host deleted their
--    account: only hosts who manage every guest can change those.
-- 3. event_sends.own_guests_only, true for an email sent by a co-host who
--    could only change the guests they added. The event's next emails and its
--    automatic reminder don't start from one of those.
--
-- can_manage_event, which decides who can upload an invitation picture with
-- the anon key, already asks for the 'edit' role, so it stays as it is.
--
-- These tables stay server-only: RLS on, no policies and no grants to anon or
-- authenticated. The server checks the role in every action.
--
-- event_guests already links to profiles once (profile_id). No query joins
-- the two, so a second link makes none of them ambiguous. A later one has to
-- name the link, as in profiles!event_guests_invited_by_fkey(...).
--
-- Run this before merging the PR that uses it. It only adds things. The live
-- code can't save the new roles, so nobody has one until the new code is out.
--
-- Safe to run more than once.

begin;

-- --------------------------------------------------------------------------
-- 1. Roles
-- --------------------------------------------------------------------------

alter table public.event_hosts drop constraint if exists event_hosts_role_check;
alter table public.event_hosts
  add constraint event_hosts_role_check check (role in ('view', 'add_guests', 'manage_guests', 'edit'));

alter table public.event_host_invites drop constraint if exists event_host_invites_role_check;
alter table public.event_host_invites
  add constraint event_host_invites_role_check check (role in ('view', 'add_guests', 'manage_guests', 'edit'));

-- --------------------------------------------------------------------------
-- 2. Who added each guest
-- --------------------------------------------------------------------------

alter table public.event_guests
  add column if not exists invited_by uuid references public.profiles(id) on delete set null;

-- Deleting an account looks up the guests it added.
create index if not exists idx_event_guests_invited_by
  on public.event_guests(invited_by)
  where invited_by is not null;

-- --------------------------------------------------------------------------
-- 3. Emails from a co-host to the guests they added
-- --------------------------------------------------------------------------

alter table public.event_sends
  add column if not exists own_guests_only boolean not null default false;

commit;
