-- ============================================================================
-- Co-host roles, and handing an event to a co-host
-- ============================================================================
-- What this adds:
--
-- 1. A role on each co-host and each co-host invitation: 'edit' (what every
--    co-host could do until now) or 'view' (sees the event's page and guest
--    list, changes nothing). Every co-host and invitation that exists now
--    gets 'edit', so nobody loses access.
-- 2. can_manage_event, which decides who can upload an invitation picture
--    with the anon key, now leaves out co-hosts who can only view.
-- 3. hand_off_event, which makes a co-host the event's owner and the old
--    owner a co-host who can edit, in one step. Only the server calls it,
--    after checking that the signed-in account owns the event.
--
-- event_hosts, event_host_invites and events stay server-only: RLS on, no
-- policies and no grants to anon or authenticated. The server checks the
-- role in every action (src/lib/actions/events.ts).
--
-- Run this before merging the PR that uses it. It only adds things, and the
-- live code doesn't read the new column, so it's safe to run first.
--
-- Safe to run more than once.

begin;

-- --------------------------------------------------------------------------
-- 1. Roles
-- --------------------------------------------------------------------------

alter table public.event_hosts
  add column if not exists role text not null default 'edit';

alter table public.event_hosts drop constraint if exists event_hosts_role_check;
alter table public.event_hosts
  add constraint event_hosts_role_check check (role in ('edit', 'view'));

alter table public.event_host_invites
  add column if not exists role text not null default 'edit';

alter table public.event_host_invites drop constraint if exists event_host_invites_role_check;
alter table public.event_host_invites
  add constraint event_host_invites_role_check check (role in ('edit', 'view'));

-- --------------------------------------------------------------------------
-- 2. Who can upload an invitation picture: the owner or a co-host who can
--    edit. The storage policy "Event managers can upload event images" calls
--    this.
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
              and h.role = 'edit'
         )
       )
  );
$$;

revoke execute on function public.can_manage_event(uuid) from public, anon;
grant execute on function public.can_manage_event(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- 3. Handing an event to a co-host
-- --------------------------------------------------------------------------
-- Returns true when it changed the owner. It changes nothing, and returns
-- false, when the event's owner isn't p_from (someone handed it off first)
-- or p_to isn't a co-host of the event.

create or replace function public.hand_off_event(p_event_id uuid, p_from uuid, p_to uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_from = p_to then
    return false;
  end if;

  -- The new owner must be a co-host now. Taking the row also takes them off
  -- the co-host list, since the owner isn't on it.
  delete from public.event_hosts
   where event_id = p_event_id
     and user_id = p_to;
  if not found then
    return false;
  end if;

  update public.events
     set owner_id = p_to
   where id = p_event_id
     and owner_id = p_from;
  if not found then
    -- Puts the co-host row back by rolling back the whole call.
    raise exception 'hand_off_event: % is not the owner of %', p_from, p_event_id;
  end if;

  insert into public.event_hosts (event_id, user_id, role)
  values (p_event_id, p_from, 'edit')
  on conflict (event_id, user_id) do update set role = 'edit';

  return true;
end;
$$;

revoke execute on function public.hand_off_event(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.hand_off_event(uuid, uuid, uuid) to service_role;

commit;
