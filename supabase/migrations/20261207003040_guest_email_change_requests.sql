-- ============================================================================
-- Guests ask to change their email
-- ============================================================================
-- A guest on their own RSVP link sees their name and email filled in and
-- can't change them. Under the email, "Wrong email?" lets them send a new
-- address. It waits here until a host approves it, which copies it to
-- event_guests.email, or declines it, which clears it
-- (src/lib/guest-email-change.ts).
--
--   requested_email     the address the guest asked for, lowercased
--   email_requested_at  when they asked
--
-- A change to the guest's email by any path (a host editing it, or approving
-- the request) clears the request, so a stale one never shows.
--
-- Only the server reads and writes event_guests (015_events.sql revoked it
-- from anon and authenticated), so this needs no access rules.
--
-- Run this before deploying the code that uses it. It only adds columns and
-- a trigger, so the live code keeps working.

alter table public.event_guests
  add column requested_email text check (requested_email is null or char_length(requested_email) <= 254),
  add column email_requested_at timestamptz;

create or replace function public.clear_guest_email_request()
returns trigger
language plpgsql
as $$
begin
  if new.email is distinct from old.email then
    new.requested_email := null;
    new.email_requested_at := null;
  end if;
  return new;
end;
$$;

create trigger clear_guest_email_request
  before update of email on public.event_guests
  for each row execute function public.clear_guest_email_request();
