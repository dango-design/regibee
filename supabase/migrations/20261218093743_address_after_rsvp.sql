-- "Only after they RSVP": a third choice for who sees an event's full address
-- and its link for joining online.
--
-- events.address_after_rsvp: with hide_address on, invited guests who haven't
-- answered don't see them either. With hide_address off, this is ignored.
-- The choice stays in two columns because older app builds send hide_address
-- alone (addressViewers in src/lib/event-rsvp-rules.ts).
--
-- Run it before merging the pull request that uses it. It only adds a column,
-- so the live code keeps working before the new code is deployed.

alter table public.events
  add column if not exists address_after_rsvp boolean not null default false;
