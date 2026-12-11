-- ============================================================================
-- Events that hide gifts, three levels of seeing them, and gift check-ins
-- ============================================================================
-- A list's owner can hide what's been reserved from themselves
-- (20261114035445_everyone_gives_everyone.sql). This changes five things.
--
-- 1. events.hide_gifts: whether the event hides gifts from the people
--    they're for. On by default, for events already made too. While a list
--    is on such an event, the website holds it at hidden
--    (src/lib/event-holds-server.ts) and puts the owner's choice back the
--    day after the last one.
-- 2. Three levels instead of on and off, in registries.settings.gift_visibility:
--    "hidden", "gifted" (what's taken, not who gave it) or "full".
--    hides_reservations() now reads it. hide_reservations stays in step for
--    older app builds, and decides for lists saved before.
-- 3. A gift from the list's own link waits for the last event the list is
--    on: an event's day after reveals gifts only once no other event the
--    list is on is still coming. Reveals already logged in gift_reveals,
--    including gift check-ins (a row with no event), keep their place.
-- 4. A gift reserved through an event's invitation (purchases.event_guest_id)
--    shows the day after that event, whatever other events the list is on.
--    A gift the owner recorded themselves always shows to them.
-- 5. Lists already on an event coming up that hides gifts are held now, the
--    same as the website does for new links.
--
-- Run it before merging the code that uses it. Parts 2 to 4 only change
-- which purchases an owner who hides them can read; the live code filters
-- what it shows itself. Part 5 changes list settings: those owners stop
-- seeing what's been reserved until the day after their event, and live code
-- ignores the hold it saves, so their choice only comes back once this
-- branch's code is deployed.

begin;

-- --------------------------------------------------------------------------
-- 1. Events that hide gifts
-- --------------------------------------------------------------------------

alter table public.events
  add column if not exists hide_gifts boolean not null default true;

comment on column public.events.hide_gifts is
  'Hide gifts from the people they''re for: their wishlists on the event hide what''s been reserved from them until the day after (src/lib/event-holds-server.ts).';

-- --------------------------------------------------------------------------
-- 2. Three levels
-- --------------------------------------------------------------------------

-- Whether the owner doesn't see who gave what: "hidden" or "gifted". The same
-- test as hidesReservations in src/lib/gifts.ts.
create or replace function public.hides_reservations(p_settings jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_settings -> 'for_child' = 'true'::jsonb, false) then false
    when p_settings ->> 'gift_visibility' in ('hidden', 'gifted') then true
    when p_settings ->> 'gift_visibility' = 'full' then false
    else coalesce(p_settings -> 'hide_reservations' = 'true'::jsonb, false)
  end;
$$;

-- --------------------------------------------------------------------------
-- 3. The list's reveal moment
-- --------------------------------------------------------------------------

-- The latest reveal moment that has passed for a list: a reveal logged in
-- gift_reveals (by the daily job, or a check-in), or the day after the last
-- event it's on, at 12:00 UTC, once no event it's on is still coming.
-- Cancelled events don't count. Gifts from the list's own link reserved
-- before it are revealed. Only the list's managers and the server get an answer.
create or replace function public.gifts_revealed_through(p_registry_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  with linked as (
    select er.event_id from public.event_registries er where er.registry_id = p_registry_id
    union
    select g.event_id from public.event_guests g where g.wishlist_registry_id = p_registry_id
    union
    select g.event_id
      from public.event_guest_lists l
      join public.event_guests g on g.id = l.guest_id
     where l.registry_id = p_registry_id
  ),
  event_moments as (
    select ((e.event_date + 1)::timestamp + interval '12 hours') at time zone 'UTC' as reveal_at
      from public.events e
      join linked l on l.event_id = e.id
     where e.event_date is not null
       and e.cancelled_at is null
  ),
  moments as (
    select m.reveal_at
      from event_moments m
     where not exists (select 1 from event_moments coming where coming.reveal_at > now())
    union all
    select r.revealed_at from public.gift_reveals r where r.registry_id = p_registry_id
  )
  select max(m.reveal_at)
    from moments m
   where m.reveal_at <= now()
     and (
       public.is_registry_manager(p_registry_id, (select auth.uid()))
       or (select auth.role()) = 'service_role'
     );
$$;

-- --------------------------------------------------------------------------
-- 4. Which purchases the owner reads
-- --------------------------------------------------------------------------

-- Whether a purchase is hidden from the person asking: they own the list, it
-- hides who gave what, and the gift hasn't been revealed. The same rule as
-- isGiftRevealed in src/lib/gifts.ts.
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
  v_owner      uuid;
  v_settings   jsonb;
  v_through    timestamptz;
  v_event_date date;
  v_reveal     timestamptz;
begin
  select r.owner_id, r.settings into v_owner, v_settings
    from public.registries r
   where r.id = p_registry_id;
  if (select auth.uid()) is null
     or v_owner is distinct from (select auth.uid())
     or not public.hides_reservations(v_settings) then
    return false;
  end if;
  if p_recorded_by is not null and p_recorded_by = v_owner then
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

drop policy if exists "Managers can view purchases" on public.purchases;
create policy "Managers can view purchases"
  on public.purchases for select
  using (
    exists (
      select 1 from public.registry_items ri
       where ri.id = purchases.registry_item_id
         and public.is_registry_manager(ri.registry_id, (select auth.uid()))
         and not public.gift_hidden_from_owner(
           ri.registry_id, purchases.created_at, purchases.event_guest_id, purchases.recorded_by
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

-- Nothing else calls the old one.
drop function if exists public.gift_hidden_from_owner(uuid, timestamptz);

-- --------------------------------------------------------------------------
-- 5. Holding lists already on an event that hides gifts
-- --------------------------------------------------------------------------

-- The same lists ownerEventsForLists in src/lib/event-holds-server.ts finds:
-- personal wishlists not kept for a child, on an event that hides gifts,
-- isn't cancelled and is still coming (or has no date yet), put there by
-- their owner.
with owner_links as (
  select er.registry_id, er.event_id
    from public.event_registries er
    join public.registries r on r.id = er.registry_id
    join public.events e on e.id = er.event_id
   where er.linked_by = r.owner_id
      or e.owner_id = r.owner_id
      or exists (select 1 from public.event_hosts h where h.event_id = e.id and h.user_id = r.owner_id)
      or exists (
        select 1 from public.event_list_requests q where q.registry_id = r.id and q.event_id = e.id
      )
  union
  select g.wishlist_registry_id, g.event_id
    from public.event_guests g
    join public.registries r on r.id = g.wishlist_registry_id
    left join auth.users u on u.id = r.owner_id
   where g.profile_id = r.owner_id or lower(g.email) = lower(u.email)
  union
  select l.registry_id, g.event_id
    from public.event_guest_lists l
    join public.event_guests g on g.id = l.guest_id
    join public.registries r on r.id = l.registry_id
    left join auth.users u on u.id = r.owner_id
   where g.profile_id = r.owner_id or lower(g.email) = lower(u.email)
),
holding as (
  select o.registry_id, jsonb_agg(distinct o.event_id) as events
    from owner_links o
    join public.events e on e.id = o.event_id
   where e.hide_gifts
     and e.cancelled_at is null
     and (
       e.event_date is null
       or ((e.event_date + 1)::timestamp + interval '12 hours') at time zone 'UTC' > now()
     )
   group by o.registry_id
),
lists as (
  select r.id,
         coalesce(r.settings, '{}'::jsonb) as settings,
         h.events,
         case
           when r.settings ->> 'gift_visibility' in ('hidden', 'gifted', 'full') then r.settings ->> 'gift_visibility'
           when coalesce(r.settings -> 'hide_reservations' = 'true'::jsonb, false) then 'hidden'
           else 'full'
         end as before
    from public.registries r
    join holding h on h.registry_id = r.id
   where r.registry_type = 'personal'
     and not coalesce(r.settings -> 'for_child' = 'true'::jsonb, false)
     and not coalesce(r.settings ? 'event_hold', false)
)
update public.registries r
   set settings = l.settings
       || jsonb_build_object(
            'gift_visibility', 'hidden',
            'hide_reservations', true,
            'event_hold', jsonb_build_object('before', l.before, 'since', to_jsonb(now()), 'events', l.events)
          )
       || case when l.before = 'hidden' then '{}'::jsonb
               else jsonb_build_object('hide_reservations_source', 'event') end
       || case when l.before = 'full' then jsonb_build_object('hidden_since', to_jsonb(now()))
               else '{}'::jsonb end
  from lists l
 where r.id = l.id;

commit;
