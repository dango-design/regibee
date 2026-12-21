-- ============================================================================
-- While an event holds a list, its co-managers don't see its gifts either
-- ============================================================================
-- An event that hides gifts holds each wishlist on it at Hidden (event_hold in
-- registries.settings, src/lib/event-holds-server.ts). Until now that only hid
-- gifts from the list's owner. A shared wishlist is often a couple's, and both
-- are at the event, so the co-managers are kept from its gifts too, until the
-- hold ends. The website does the same (heldFromManagers in src/lib/gifts.ts).
--
-- 1. held_from_managers: whether a list's settings say an event holds it.
-- 2. gift_hidden_from_owner: a co-manager of a held list is treated like the
--    owner.
-- 3. item_gift_hidden_from_owner: the same, across every list an item is on.
--
-- The access rule on purchases already calls both functions, so it needs no
-- change. This only narrows what co-managers can read. The website filters
-- gifts itself, so this can run before or after its pull request is merged.

begin;

-- --------------------------------------------------------------------------
-- 1. Whether an event holds a list
-- --------------------------------------------------------------------------

-- The same test as heldFromManagers in src/lib/gifts.ts: an event hold that
-- the owner hasn't overridden, on a list at Hidden that isn't kept for a child.
create or replace function public.held_from_managers(p_settings jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_settings -> 'event_hold') = 'object'
    and p_settings -> 'event_hold' ->> 'before' in ('hidden', 'gifted', 'full')
    and jsonb_typeof(p_settings -> 'event_hold' -> 'since') = 'string'
    and coalesce(jsonb_typeof(p_settings -> 'event_hold' -> 'overridden_at'), '') <> 'string'
    and not coalesce(p_settings -> 'for_child' = 'true'::jsonb, false)
    and (
      p_settings ->> 'gift_visibility' = 'hidden'
      or (p_settings -> 'gift_visibility' is null and p_settings -> 'hide_reservations' = 'true'::jsonb)
    ),
    false
  );
$$;

-- --------------------------------------------------------------------------
-- 2. A gift on one list
-- --------------------------------------------------------------------------

-- As in 20261211075739_gift_check_ins.sql, but a co-manager of a held list is
-- treated like its owner. A gift the person asking recorded always shows.
create or replace function public.gift_hidden_from_owner(
  p_registry_id    uuid,
  p_created_at     timestamptz,
  p_event_guest_id uuid,
  p_recorded_by    uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user       uuid := (select auth.uid());
  v_owner      uuid;
  v_settings   jsonb;
  v_through    timestamptz;
  v_event_date date;
  v_reveal     timestamptz;
begin
  if v_user is null then
    return false;
  end if;
  select r.owner_id, r.settings into v_owner, v_settings
    from public.registries r
   where r.id = p_registry_id;
  if v_owner is null then
    return false;
  end if;
  if v_owner = v_user then
    if not public.hides_reservations(v_settings) then
      return false;
    end if;
  elsif not (
    public.held_from_managers(v_settings)
    and public.is_registry_manager(p_registry_id, v_user)
  ) then
    return false;
  end if;
  if p_recorded_by is not null and p_recorded_by = v_user then
    return false;
  end if;
  if p_event_guest_id is not null then
    select e.event_date into v_event_date
      from public.event_guests g
      join public.events e on e.id = g.event_id
     where g.id = p_event_guest_id;
    if v_event_date is not null then
      v_reveal := ((v_event_date + 1)::timestamp + interval '12 hours') at time zone 'UTC';
      if p_created_at < v_reveal then
        return v_reveal > now();
      end if;
    end if;
  end if;
  v_through := public.gifts_revealed_through(p_registry_id);
  return v_through is null or p_created_at >= v_through;
end;
$$;

revoke execute on function public.gift_hidden_from_owner(uuid, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.gift_hidden_from_owner(uuid, timestamptz, uuid, uuid) to authenticated, service_role;

-- --------------------------------------------------------------------------
-- 3. A gift on an item, across its lists
-- --------------------------------------------------------------------------

-- As in 20261212103718_hide_gifts_on_shared_items.sql, but the lists that hide
-- the gift also include held lists the person asking co-manages.
create or replace function public.item_gift_hidden_from_owner(
  p_item_id        uuid,
  p_created_at     timestamptz,
  p_event_guest_id uuid,
  p_recorded_by    uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user       uuid := (select auth.uid());
  v_lists      uuid[];
  v_event_date date;
  v_reveal     timestamptz;
begin
  if v_user is null then
    return false;
  end if;

  select array_agg(r.id) into v_lists
    from public.registries r
   where (
       (r.owner_id = v_user and public.hides_reservations(r.settings))
       or (
         r.owner_id <> v_user
         and public.held_from_managers(r.settings)
         and public.is_registry_manager(r.id, v_user)
       )
     )
     and (
       r.id = (select i.registry_id from public.registry_items i where i.id = p_item_id)
       or r.id in (select p.registry_id from public.registry_item_placements p where p.item_id = p_item_id)
     );
  if v_lists is null or p_recorded_by = v_user then
    return false;
  end if;

  if p_event_guest_id is not null then
    select e.event_date into v_event_date
      from public.event_guests g
      join public.events e on e.id = g.event_id
     where g.id = p_event_guest_id;
    if v_event_date is not null then
      v_reveal := ((v_event_date + 1)::timestamp + interval '12 hours') at time zone 'UTC';
      if p_created_at < v_reveal then
        return v_reveal > now();
      end if;
    end if;
  end if;

  return not exists (
    select 1
      from unnest(v_lists) as this_list(id)
     cross join lateral (select public.gifts_revealed_through(this_list.id) as moment) through
     where p_created_at < through.moment
       and not exists (
         select 1
           from unnest(v_lists) as other_list(id)
          cross join lateral public.registry_event_ids(other_list.id) as linked(event_id)
           join public.events e on e.id = linked.event_id
          where other_list.id <> this_list.id
            and e.cancelled_at is null
            and e.event_date is not null
            and ((e.event_date + 1)::timestamp + interval '12 hours') at time zone 'UTC' > now()
            and e.created_at < through.moment
       )
  );
end;
$$;

revoke execute on function public.item_gift_hidden_from_owner(uuid, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.item_gift_hidden_from_owner(uuid, timestamptz, uuid, uuid) to authenticated, service_role;

commit;
