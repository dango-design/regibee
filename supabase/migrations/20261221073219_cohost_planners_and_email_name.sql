-- ============================================================================
-- Co-hosts who plan, and the name a host's emails come from
-- ============================================================================
-- What this adds:
--
-- 1. A co-host role between 'view' and 'add_guests', for co-hosts and co-host
--    invitations (src/lib/event-host-roles.ts): 'plan' changes the Planning
--    tab, but not the guests or the event. Nobody's role changes.
-- 2. can_manage_event, which decides who can upload a picture to the event's
--    folder with the anon key, now takes every co-host who can plan, since the
--    plan's board has pictures. That means every role but 'view'. Uploading
--    only stores the file: putting it on the invitation still takes the server,
--    which checks for 'edit'.
-- 3. events.email_name, the name a host's emails to guests come from ("<name>
--    via Regibee"). Null means the server works it out from the "Hosted by"
--    line (emailName in src/lib/shown-hosts.ts).
--
-- Run this before merging the PR that uses it. It only adds and widens
-- things. The live code never saves the new role or the new column.
--
-- Safe to run more than once.

begin;

-- --------------------------------------------------------------------------
-- 1. Roles
-- --------------------------------------------------------------------------

alter table public.event_hosts drop constraint if exists event_hosts_role_check;
alter table public.event_hosts
  add constraint event_hosts_role_check check (role in ('view', 'plan', 'add_guests', 'manage_guests', 'edit'));

alter table public.event_host_invites drop constraint if exists event_host_invites_role_check;
alter table public.event_host_invites
  add constraint event_host_invites_role_check check (role in ('view', 'plan', 'add_guests', 'manage_guests', 'edit'));

-- --------------------------------------------------------------------------
-- 2. Who can upload a picture: the owner, or a co-host who can plan or more.
--    The storage policy "Event managers can upload event images" calls this.
-- --------------------------------------------------------------------------

create or replace function public.can_manage_event(p_event_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
      from public.events e
     where e.id = p_event_id
       and (
         e.owner_id = (select auth.uid())
         or exists (
           select 1
             from public.event_hosts h
            where h.event_id = e.id
              and h.user_id = (select auth.uid())
              and h.role in ('plan', 'add_guests', 'manage_guests', 'edit')
         )
       )
  );
$$;

revoke execute on function public.can_manage_event(uuid) from public, anon;
grant execute on function public.can_manage_event(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- 3. The name emails come from
-- --------------------------------------------------------------------------

alter table public.events
  add column if not exists email_name text check (char_length(email_name) <= 60);

commit;
