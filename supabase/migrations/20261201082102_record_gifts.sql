-- ============================================================================
-- Managers record gifts themselves
-- ============================================================================
-- A list's manager can mark any item as gifted, such as a gift handed over at
-- a shower or sent from a store's registry. They say who gave it, and can add
-- the giver's email, a note and how many. It's saved as a gift in purchases,
-- like a guest's, so it shows in Gift Activity, in the progress bar and in
-- the thank-you reminder, and guests see the item as gifted.
--
-- 1. purchases.recorded_by: the manager who recorded the gift. Null for a
--    guest's gift. The website reads it to send no email about these gifts:
--    the giver's address was typed in by the manager, not by the giver.
--
-- 2. record_registry_gift saves one. On an item the managers bought
--    themselves, the gift covers it, the same as a guest's cover, and the
--    item's count doesn't change. On any other item, it adds to the count.
--    It takes at most what's still open: for an item the managers bought,
--    what isn't covered yet; for any other item, what isn't given or
--    reserved yet. What's been given on Elfster doesn't count here, since
--    managers never see it and the gift may be the same one.
--
--    Only the website's server calls it, with the service-role key, after
--    checking that the signed-in person manages a list the item is on.
--
-- Removing a recorded gift uses cancel_reservation, as for any gift.
--
-- Run this before merging the PR that adds it. Until it runs, marking an
-- item as gifted fails with an error, and the rest of the site works.
--
-- Safe to run more than once.

begin;

alter table public.purchases
  add column if not exists recorded_by uuid references auth.users(id) on delete set null;

comment on column public.purchases.recorded_by is
  'The list manager who recorded this gift themselves. Null for a guest''s gift. No email goes to the giver of a recorded gift.';

create or replace function public.record_registry_gift(
  p_item_id      uuid,
  p_recorded_by  uuid,
  p_buyer_name   text,
  p_buyer_email  text default null,
  p_quantity     int  default 1,
  p_message      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item        record;
  v_open        int;
  v_purchase_id uuid;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1';
  end if;

  if coalesce(btrim(p_buyer_name), '') = '' then
    raise exception 'Add who gave it';
  end if;

  select ri.id, ri.quantity_needed, ri.quantity_fulfilled, ri.is_parent_purchased, ri.marked_gifted
    into v_item
    from public.registry_items ri
   where ri.id = p_item_id
   for update;

  if not found then
    raise exception 'Registry item not found';
  end if;

  if v_item.is_parent_purchased then
    if v_item.marked_gifted then
      v_open := 0;
    else
      select v_item.quantity_needed - coalesce(sum(p.quantity), 0)
        into v_open
        from public.purchases p
       where p.registry_item_id = p_item_id
         and p.status <> 'cancelled';
    end if;
  else
    v_open := v_item.quantity_needed - v_item.quantity_fulfilled;
  end if;

  if p_quantity > v_open then
    raise exception 'Only % left to give', greatest(v_open, 0);
  end if;

  -- An item the managers bought keeps its count, as a guest's cover does
  -- (cover_parent_item).
  if not v_item.is_parent_purchased then
    update public.registry_items
       set quantity_fulfilled = quantity_fulfilled + p_quantity,
           version = version + 1,
           updated_at = now()
     where id = p_item_id;
  end if;

  insert into public.purchases
    (registry_item_id, buyer_name, buyer_email, quantity, status, message, recorded_by)
  values
    (p_item_id, btrim(p_buyer_name), nullif(btrim(p_buyer_email), ''), p_quantity, 'purchased',
     nullif(btrim(p_message), ''), p_recorded_by)
  returning id into v_purchase_id;

  return v_purchase_id;
end;
$$;

comment on function public.record_registry_gift(uuid, uuid, text, text, int, text) is
  'A list manager records a gift themselves. Only the website''s server calls it, after checking that p_recorded_by manages a list the item is on.';

revoke execute on function public.record_registry_gift(uuid, uuid, text, text, int, text) from public, anon, authenticated;
grant execute on function public.record_registry_gift(uuid, uuid, text, text, int, text) to service_role;

commit;
