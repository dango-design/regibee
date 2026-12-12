-- ============================================================================
-- A gift stays hidden in the database while another of the owner's lists hides it
-- ============================================================================
-- An item can be on several of an owner's lists (registry_item_placements).
-- The website and the app hide its gifts from the owner while any of those
-- lists does (src/lib/reveal.ts, otherHidingLists in src/lib/events-server.ts).
-- The access rule on purchases checked only the item's home list, so an owner
-- who asked the API directly could read a gift early.
--
-- 1. registry_event_ids: the events a list is on, the same ones
--    gifts_revealed_through reads.
-- 2. item_gift_hidden_from_owner: gift_hidden_from_owner for an item, across
--    every list it's on.
-- 3. The access rule uses it for gifts on items. Gift funds are on one list,
--    so they keep gift_hidden_from_owner.
--
-- It only narrows what an owner who hides gifts can read, to what the pages
-- already show them. The live code filters gifts itself, so this can run
-- before or after its pull request is merged.

begin;

-- --------------------------------------------------------------------------
-- 1. The events a list is on
-- --------------------------------------------------------------------------

-- By the event's own links, as a guest's wishlist, or as one of a guest's
-- other lists. The same events as eventIdsForRegistry in src/lib/events-server.ts.
create or replace function public.registry_event_ids(p_registry_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select er.event_id from public.event_registries er where er.registry_id = p_registry_id
  union
  select g.event_id from public.event_guests g where g.wishlist_registry_id = p_registry_id
  union
  select g.event_id
    from public.event_guest_lists l
    join public.event_guests g on g.id = l.guest_id
   where l.registry_id = p_registry_id;
$$;

-- It answers anyone who can call it, so only the function below may.
revoke execute on function public.registry_event_ids(uuid) from public, anon, authenticated;
grant execute on function public.registry_event_ids(uuid) to service_role;

-- --------------------------------------------------------------------------
-- 2. A gift on an item, across its lists
-- --------------------------------------------------------------------------

-- Whether a gift on an item is hidden from the person asking: they own a list
-- the item is on that hides who gave what, and none of those lists reveals it.
--
-- A list reveals a gift from its own link once its reveal moment passes the
-- gift, unless another of those lists is on an event that's still coming: the
-- gift could be for that event, so it waits. An event made after the reveal
-- moment doesn't hide the gift again. The same rule as revealedThroughForItem
-- in src/lib/reveal.ts, and as isGiftRevealed in src/lib/gifts.ts for the
-- owner's own records and gifts from an event's invitation.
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
   where r.owner_id = v_user
     and public.hides_reservations(r.settings)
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

-- --------------------------------------------------------------------------
-- 3. Which purchases a manager reads
-- --------------------------------------------------------------------------

drop policy if exists "Managers can view purchases" on public.purchases;
create policy "Managers can view purchases"
  on public.purchases for select
  using (
    exists (
      select 1 from public.registry_items ri
       where ri.id = purchases.registry_item_id
         and public.is_registry_manager(ri.registry_id, (select auth.uid()))
         and not public.item_gift_hidden_from_owner(
           ri.id, purchases.created_at, purchases.event_guest_id, purchases.recorded_by
         )
    )
    or
    exists (
      select 1 from public.cash_funds cf
       where cf.id = purchases.cash_fund_id
         and public.is_registry_manager(cf.registry_id, (select auth.uid()))
         and not public.gift_hidden_from_owner(
           cf.registry_id, purchases.created_at, purchases.event_guest_id, purchases.recorded_by
         )
    )
  );

commit;
