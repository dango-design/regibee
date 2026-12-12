-- ============================================================================
-- Managers fix a gift's details
-- ============================================================================
-- A guest can ask a list's manager to fix a mistake in their gift: a wrong
-- name or email address, the wrong number, or the wrong day. A manager can
-- also fix a gift they recorded themselves (20261201082102_record_gifts.sql).
--
-- update_registry_gift saves the whole set of details. When the number
-- changes, the item's count changes with it, in the same transaction. On an
-- item the managers bought themselves, gifts cover it and its count stays as
-- it is, the same as in record_registry_gift and cancel_reservation.
--
-- It refuses a Secret Santa's gift (hide_giver): the managers don't know who
-- gave it. It also refuses a cancelled gift, and a gift to a gift fund.
--
-- Only the website's server calls it, with the service-role key, after
-- checking that the signed-in person manages a list the item is on and can
-- see the gift. Nobody is emailed.
--
-- Removing a gift still uses cancel_reservation.
--
-- Run this before merging the PR that adds it. Until it runs, saving an
-- edited gift fails with an error, and the rest of the site works.
--
-- Safe to run more than once.

begin;

create or replace function public.update_registry_gift(
  p_purchase_id  uuid,
  p_buyer_name   text,
  p_buyer_email  text,
  p_quantity     int,
  p_message      text,
  -- When it was given. Null leaves it as it is.
  p_created_at   timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase record;
  v_item     record;
  v_open     int;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1';
  end if;

  if coalesce(btrim(p_buyer_name), '') = '' then
    raise exception 'Add who gave it';
  end if;

  -- The gift first, then its item: the order cancel_reservation locks them in.
  select p.id, p.registry_item_id, p.quantity, p.hide_giver
    into v_purchase
    from public.purchases p
   where p.id = p_purchase_id
     and p.status in ('reserved', 'purchased')
   for update;

  if not found or v_purchase.registry_item_id is null then
    raise exception 'Gift not found or already cancelled';
  end if;

  if v_purchase.hide_giver then
    raise exception 'A secret giver''s gift can''t be changed';
  end if;

  select ri.id, ri.quantity_needed, ri.quantity_fulfilled, ri.is_parent_purchased
    into v_item
    from public.registry_items ri
   where ri.id = v_purchase.registry_item_id
   for update;

  -- Only a bigger number needs room. A smaller one always fits, even on an
  -- item whose manager has since asked for fewer.
  if p_quantity > v_purchase.quantity then
    if v_item.is_parent_purchased then
      select v_item.quantity_needed - coalesce(sum(p.quantity), 0)
        into v_open
        from public.purchases p
       where p.registry_item_id = v_item.id
         and p.id <> p_purchase_id
         and p.status <> 'cancelled';
    else
      v_open := v_item.quantity_needed - v_item.quantity_fulfilled + v_purchase.quantity;
    end if;

    if p_quantity > v_open then
      raise exception 'Only % left to give', greatest(v_open, 0);
    end if;
  end if;

  if p_quantity <> v_purchase.quantity and not v_item.is_parent_purchased then
    update public.registry_items
       set quantity_fulfilled = greatest(0, quantity_fulfilled - v_purchase.quantity + p_quantity),
           version = version + 1,
           updated_at = now()
     where id = v_item.id;
  end if;

  update public.purchases
     set buyer_name  = btrim(p_buyer_name),
         buyer_email = nullif(btrim(p_buyer_email), ''),
         quantity    = p_quantity,
         message     = nullif(btrim(p_message), ''),
         created_at  = coalesce(p_created_at, created_at),
         updated_at  = now()
   where id = p_purchase_id;
end;
$$;

comment on function public.update_registry_gift(uuid, text, text, int, text, timestamptz) is
  'A list manager fixes a gift''s details, and the item''s count with them. Only the website''s server calls it, after checking that the person manages a list the item is on and can see the gift.';

revoke execute on function public.update_registry_gift(uuid, text, text, int, text, timestamptz) from public, anon, authenticated;
grant execute on function public.update_registry_gift(uuid, text, text, int, text, timestamptz) to service_role;

commit;
