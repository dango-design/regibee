-- ============================================================================
-- Reservations held for a number of hours each list picks
-- ============================================================================
-- A list's managers now pick how long a reservation holds an item: 12 hours,
-- 24 hours, 2 days, 3 days or a week (GIFT_HOLD_CHOICES in src/lib/gifts.ts).
-- The choice is saved in registries.settings.gift_hold_hours, and lists that
-- haven't picked hold for 24 hours. The site reads the choice and passes it
-- to reserve_registry_item as p_hold_hours.
--
-- What this changes:
--
-- 1. reserve_registry_item gains p_hold_hours, from 1 to 720 (30 days). It
--    keeps p_hold_days, which the code live today sends, so this can run
--    before the new code is deployed. A call sends one or the other, never
--    both. Adding a parameter makes a new function, so the old one is
--    dropped first: two versions would leave Postgres unable to choose
--    between them. Its body is otherwise the one in
--    20261128070237_elfster_sync.sql.
--
-- 2. A pg_cron job that calls the site's /api/cron/gift-holds every hour, at
--    five past. That route releases reservations that ran out and sends each
--    one's reminder (processGiftReservations in
--    src/lib/gift-reservations-server.ts). A 12-hour hold needs more than the
--    daily Vercel cron, which allows one run a day on the free plan. The job
--    reads site_url and cron_secret from Supabase Vault, the same secrets as
--    the auth-email-limit job in 20261116074313_auth_email_alerts.sql, and
--    does nothing until both are there. Until the route is deployed, its calls
--    get a 404, and the daily cron still runs the same work.

begin;

-- 1. reserve_registry_item ------------------------------------------------------

drop function if exists public.reserve_registry_item(uuid, text, text, int, text, int);

create function public.reserve_registry_item(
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
  select (ri.quantity_needed - ri.quantity_fulfilled - coalesce(ew.given, 0))
    into v_available
    from public.registry_items ri
    left join public.elfster_wishes ew on ew.item_id = ri.id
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

-- Guests call it with the anon key, signed in or with an anonymous session,
-- as they could the version it replaces.
grant execute on function public.reserve_registry_item(uuid, text, text, int, text, int, int)
  to anon, authenticated, service_role;

-- 2. The hourly job ---------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- cron.schedule replaces a job of the same name, so running this file again
-- leaves one.
select cron.schedule(
  'gift-holds',
  '5 * * * *',
  $job$
    select net.http_get(
      url := rtrim(site.url, '/') || '/api/cron/gift-holds',
      headers := jsonb_build_object('Authorization', 'Bearer ' || site.secret),
      timeout_milliseconds := 30000
    )
    from (
      select
        (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') as url,
        (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret') as secret
    ) as site
    where site.url is not null and site.secret is not null
  $job$
);

commit;
