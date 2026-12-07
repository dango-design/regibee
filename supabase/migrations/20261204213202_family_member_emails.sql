-- ============================================================================
-- An email address for each person in a family invitation
-- ============================================================================
-- A family invitation (event_guests.members, 20261204114237) has one email
-- address, event_guests.email. This lets a host give any person in the family
-- their own address too. Each one gets a copy of every email the family gets
-- (src/lib/family-emails.ts).
--
-- What this adds:
--
-- 1. event_guest_emails: one row per person with their own address. member_id
--    is the person's id in event_guests.members ("m2"). The tracking columns
--    match event_guests', so each address is tracked on its own: Resend's
--    webhook sets delivered and bounced, the image in an invitation sets
--    opened, and after two bounces in a row Regibee stops emailing it
--    (src/lib/email-bounces.ts).
--
--    The addresses aren't in event_guests.members on purpose: that list goes
--    to the family's invitation page, and event_guests is read with
--    select("*") in places that serve guests. Only hosts and the support team
--    see these addresses, through the server. Like the guest tags tables, RLS
--    is on with no policies, and anon and authenticated have no grants.
--
--    The row has no foreign key to events. A table with keys to both events
--    and event_guests would give Supabase's API a second route between them
--    (error PGRST201, see CLAUDE.md "Database changes"). It points at the
--    guest with the two-column key event_guests (id, event_id) instead.
--
-- 2. One address per guest on an event, across both tables. event_guests
--    already has one guest per address (event_guests_event_email_key). Here,
--    one person per address, and a trigger on each table refuses an address
--    the other table has on the event. The trigger raises Postgres's
--    unique_violation (23505), the same error a second guest with the
--    address gets, so every "already on the guest list" path works as before.
--
-- 3. The tracking trigger from 20261204090940: changing a person's address
--    clears what the old one's emails did.
--
-- Run this before deploying the code that uses it. It only adds a table and
-- triggers, so the live code keeps working.

begin;

create table if not exists public.event_guest_emails (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  guest_id uuid not null,
  member_id text not null check (member_id ~ '^m[0-9]{1,4}$'),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  email_delivered_at timestamptz,
  email_bounced_at timestamptz,
  email_opened_at timestamptz,
  email_bounces integer not null default 0,
  email_last_bounce_id text,
  created_at timestamptz not null default now(),
  foreign key (guest_id, event_id) references public.event_guests (id, event_id) on delete cascade,
  unique (guest_id, member_id),
  unique (event_id, email)
);

create index if not exists event_guest_emails_guest_id_idx on public.event_guest_emails (guest_id);

alter table public.event_guest_emails enable row level security;
revoke all on public.event_guest_emails from anon, authenticated;

-- A person's address can't be a guest's address on the same event.
create or replace function public.refuse_guest_email_taken_by_member()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.email is not null and exists (
    select 1 from public.event_guest_emails e
    where e.event_id = new.event_id and e.email = lower(btrim(new.email))
  ) then
    raise exception 'That email address is already on the guest list'
      using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists event_guests_email_not_a_member_email on public.event_guests;
create trigger event_guests_email_not_a_member_email
  before insert or update of email on public.event_guests
  for each row
  execute function public.refuse_guest_email_taken_by_member();

-- And a guest's address can't be a person's address on the same event.
create or replace function public.refuse_member_email_taken_by_guest()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from public.event_guests g
    where g.event_id = new.event_id and lower(g.email) = new.email
  ) then
    raise exception 'That email address is already on the guest list'
      using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists event_guest_emails_not_a_guest_email on public.event_guest_emails;
create trigger event_guest_emails_not_a_guest_email
  before insert or update of email on public.event_guest_emails
  for each row
  execute function public.refuse_member_email_taken_by_guest();

-- A new address starts with no tracking (reset_guest_email_tracking is from
-- 20261204090940 and sets columns this table shares).
drop trigger if exists event_guest_emails_reset_email_tracking on public.event_guest_emails;
create trigger event_guest_emails_reset_email_tracking
  before update of email on public.event_guest_emails
  for each row
  when (old.email is distinct from new.email)
  execute function public.reset_guest_email_tracking();

commit;
