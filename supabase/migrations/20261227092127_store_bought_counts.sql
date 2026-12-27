-- ============================================================================
-- What's been bought from the owner's Amazon registry
-- ============================================================================
-- A gift bought straight from the owner's Amazon registry never reached
-- Regibee, so a second guest could buy the same thing. Amazon shows guests how
-- many of each item have been bought. The browser extension now reads those
-- counts and sends them here (src/lib/store-purchases-server.ts).
--
-- What this adds:
--
-- 1. store_bought_counts: how many of each item the store says were bought.
--    Guests see those as taken. The list's managers see them too, unless the
--    list hides what's been reserved from them. The site decides that when it
--    loads a page, so no API role can read the table.
--
-- 2. reserve_registry_item counts them, so a guest can't reserve an item
--    that's been bought at the store, even from a page that was already open.
--    A guest who reserves on Regibee and buys through the registry link is
--    counted by both, so it uses the higher of the two counts, not the sum.
--    Its arguments and result don't change. The rest of its body is the one in
--    20261201233703_gift_hold_hours.sql.
--
-- The table links only to registry_items, so it adds no second route between
-- two tables for Supabase's API (see "Database changes" in CLAUDE.md).
--
-- Run this before merging the PR that adds it. Until it runs, pages load
-- without the counts, and saving them fails.
--
-- Safe to run more than once.

begin;

create table if not exists public.store_bought_counts (
  item_id           uuid primary key references public.registry_items(id) on delete cascade,
  store             text not null check (store in ('amazon')),
  -- The store's id for the owner's registry, from the item's registry link.
  store_registry_id text not null check (length(store_registry_id) between 1 and 40),
  bought            int not null default 0 check (bought between 0 and 99),
  synced_at         timestamptz not null default now()
);

alter table public.store_bought_counts enable row level security;
revoke all on public.store_bought_counts from anon, authenticated;

create or replace function public.reserve_registry_item(
  p_item_id       uuid,
  p_buyer_name    text,
  p_buyer_email   text default null,
  p_quantity      int  default 1,
  p_message       text default null,
  p_hold_days     int  default null,
  p_hold_hours    int  default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_available   int;
  v_purchase_id uuid;
  v_hold        interval;
begin
  -- Anyone can call this function, so a zero or negative quantity must not
  -- lower the item's fulfilled count.
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1';
  end if;

  if p_hold_days is not null and p_hold_hours is not null then
    raise exception 'Send the hold in days or hours, not both';
  end if;
  if p_hold_days is not null and (p_hold_days < 1 or p_hold_days > 30) then
    raise exception 'A reservation is held for 1 to 30 days';
  end if;
  if p_hold_hours is not null and (p_hold_hours < 1 or p_hold_hours > 720) then
    raise exception 'A reservation is held for 1 to 720 hours';
  end if;

  -- No hold means the guest already bought it: the gift never runs out.
  v_hold := case
    when p_hold_hours is not null then make_interval(hours => p_hold_hours)
    when p_hold_days is not null then make_interval(days => p_hold_days)
  end;

  -- Lock the row to prevent concurrent over-reservation
  select (ri.quantity_needed - greatest(ri.quantity_fulfilled + coalesce(ew.given, 0), coalesce(sb.bought, 0)))
    into v_available
    from public.registry_items ri
    left join public.elfster_wishes ew on ew.item_id = ri.id
    left join public.store_bought_counts sb on sb.item_id = ri.id
   where ri.id = p_item_id
   for update of ri;

  if v_available is null then
    raise exception 'Registry item not found';
  end if;

  if p_quantity > v_available then
    raise exception 'Not enough quantity available. Requested: %, Available: %', p_quantity, greatest(v_available, 0);
  end if;

  update public.registry_items
     set quantity_fulfilled = quantity_fulfilled + p_quantity,
         version = version + 1,
         updated_at = now()
   where id = p_item_id;

  insert into public.purchases
    (registry_item_id, buyer_name, buyer_email, quantity, status, message, reserved_until)
  values
    (p_item_id, p_buyer_name, p_buyer_email, p_quantity, 'reserved', p_message,
     case when v_hold is null then null else now() + v_hold end)
  returning id into v_purchase_id;

  return v_purchase_id;
end;
$$;

commit;
