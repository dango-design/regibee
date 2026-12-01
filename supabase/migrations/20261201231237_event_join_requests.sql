-- "Ask to join": a third choice for who can RSVP from an event's plain link.
--
-- 1. events.ask_to_join. With open_rsvp on, someone who RSVPs from the plain
--    link is saved as a request (rsvp_status 'requested'), and a host
--    approves or declines it. With open_rsvp off, only guests with their own
--    link can RSVP, as before, and this is ignored. Older app builds send
--    open_rsvp alone, so the choice stays in two columns
--    (joinMode in src/lib/event-rsvp-rules.ts).
-- 2. event_guests.requested_status: the answer a request asked with, "yes"
--    or "maybe". Approving saves it as the guest's answer, through the same
--    limit and waitlist rules as an RSVP.
-- 3. rsvp_status 'declined': a request the host said no to. The row stays,
--    so the same email can't ask again and the host can still approve it.
-- 4. events.hide_address: the address, the map place and the link for
--    joining online show only to people who are in (hosts, and guests on
--    their own link who aren't a request).
--
-- Run it before merging the pull request that uses it. Everything here adds
-- something, so the live code keeps working before the new code is deployed.

begin;

alter table public.events
  add column if not exists ask_to_join boolean not null default false,
  add column if not exists hide_address boolean not null default false;

alter table public.event_guests
  add column if not exists requested_status text check (requested_status in ('yes', 'maybe'));

alter table public.event_guests drop constraint if exists event_guests_rsvp_status_check;
alter table public.event_guests
  add constraint event_guests_rsvp_status_check
  check (rsvp_status in ('pending', 'yes', 'no', 'maybe', 'waitlist', 'requested', 'declined'));

commit;
