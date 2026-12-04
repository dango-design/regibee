-- ============================================================================
-- Stop emailing a guest's address after it bounces twice in a row
-- ============================================================================
-- What this adds:
--
-- 1. event_guests.email_bounces: how many emails to the guest's address
--    bounced in a row. Resend's webhook (/api/webhooks/resend) adds one for
--    each bounce and sets it back to 0 when an email is delivered. At 2,
--    Regibee stops emailing the address (src/lib/email-bounces.ts).
--
-- 2. event_guests.email_last_bounce_id: Resend's id for the email that
--    bounced last, so a webhook Resend sends twice counts once.
--
-- 3. events.retry_bounced_emails: the host's choice to keep emailing
--    addresses that bounced. Off by default.
--
-- 4. A trigger that clears a guest's delivery, bounce and open tracking when
--    their email address changes, on every path: a host's edit, an RSVP or a
--    request to join. The old address's bounces say nothing about the new one.
--
-- Like the rest of event_guests and events, only the server reads or writes
-- these. Run this before deploying the code that uses it. It only adds
-- columns and a trigger, so the live code keeps working.

begin;

alter table public.event_guests
  add column if not exists email_bounces        integer not null default 0,
  add column if not exists email_last_bounce_id text;

alter table public.events
  add column if not exists retry_bounced_emails boolean not null default false;

create or replace function public.reset_guest_email_tracking()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.email_bounces := 0;
  new.email_last_bounce_id := null;
  new.email_bounced_at := null;
  new.email_delivered_at := null;
  new.email_opened_at := null;
  return new;
end;
$$;

drop trigger if exists event_guests_reset_email_tracking on public.event_guests;
create trigger event_guests_reset_email_tracking
  before update of email on public.event_guests
  for each row
  when (lower(coalesce(old.email, '')) is distinct from lower(coalesce(new.email, '')))
  execute function public.reset_guest_email_tracking();

commit;
