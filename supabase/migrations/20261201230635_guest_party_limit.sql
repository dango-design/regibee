-- ============================================================================
-- How many people one guest can RSVP for
-- ============================================================================
-- An event has one limit on how many people each RSVP can count
-- (events.max_party_size). A host can now give one guest a different limit,
-- such as a plus-one for one friend at an event where everyone else comes
-- alone, or room for a family of five.
--
-- Null means the guest uses the event's limit. Only the server reads and
-- writes event_guests (015_events.sql revoked it from anon and authenticated),
-- so this needs no access rules.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working.

alter table public.event_guests
  add column max_party_size smallint check (max_party_size between 1 and 20);
