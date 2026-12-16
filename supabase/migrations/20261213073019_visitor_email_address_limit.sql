-- ============================================================================
-- A limit on visitors' emails to one address
-- ============================================================================
-- 20261117085323_visitor_email_limits.sql limits the emails visitors set off
-- on each list, event and group gift. It doesn't limit how many go to one
-- address: someone with a few links could type another person's address over
-- and over, and send them each page's whole day of emails.
--
-- So an email to an address a visitor typed also counts against that address,
-- across every page, for 24 hours. The number is DAILY_EMAILS_TO_ADDRESS in
-- src/lib/account-levels.ts. Emails to a page's owners don't count here.
--
-- The address itself isn't kept. address_hash is a keyed hash the website
-- makes (src/lib/email-budget.ts), and the daily gift job clears it once it's
-- more than a day old.
--
-- Run it before merging the code that uses it. It adds a column and a
-- function that the live code doesn't use. Until it runs, the new code still
-- sends, with only the page's limit.
--
-- Safe to run more than once.

alter table public.visitor_email_sends
  add column if not exists address_hash text;

comment on column public.visitor_email_sends.address_hash is
  'Keyed hash of the address a visitor typed, to limit emails to one address. Cleared after a day.';

create index if not exists idx_visitor_email_sends_address
  on public.visitor_email_sends(address_hash, sent_at)
  where address_hash is not null;

-- Takes one email to an address a visitor typed, when both the address and
-- the page have room for it. The page's part is reserve_visitor_emails.
-- Returns the same columns: the new row's id (null when nothing was taken)
-- and how many emails were taken, 1 or 0.
create or replace function public.reserve_visitor_email_to(
  p_address_hash text,
  p_address_daily integer,
  p_page uuid,
  p_owner uuid,
  p_kind text,
  p_basic_daily integer,
  p_star_daily integer,
  p_basic_site_daily integer
)
returns table (reservation bigint, granted integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sent integer;
  v_id bigint;
  v_granted integer;
begin
  -- One send at a time per address. It's taken before the page's locks every
  -- time, so two sends can't wait on each other.
  perform pg_advisory_xact_lock(hashtextextended('visitor_email_sends:to:' || p_address_hash, 0));

  select coalesce(sum(s.emails), 0)
    into v_sent
    from public.visitor_email_sends s
   where s.address_hash = p_address_hash
     and s.sent_at > now() - interval '1 day';

  if v_sent >= p_address_daily then
    return query select null::bigint, 0;
    return;
  end if;

  select r.reservation, r.granted
    into v_id, v_granted
    from public.reserve_visitor_emails(
      p_page, p_owner, p_kind, 1, p_basic_daily, p_star_daily, p_basic_site_daily
    ) r;

  if v_id is not null then
    update public.visitor_email_sends s set address_hash = p_address_hash where s.id = v_id;
  end if;

  return query select v_id, v_granted;
end;
$$;

revoke execute on function public.reserve_visitor_email_to(text, integer, uuid, uuid, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_visitor_email_to(text, integer, uuid, uuid, text, integer, integer, integer)
  to service_role;
