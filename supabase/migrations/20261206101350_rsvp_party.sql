-- ============================================================================
-- RSVP party: the people an RSVP brings, by name
-- ============================================================================
-- The RSVP form lists everyone coming, one card each (src/lib/rsvp-party.ts).
-- event_guests.party holds the people a guest brings besides themselves, or,
-- for a family (event_guests.members), besides its people who are going:
--   [{ "name": "Sam Ortiz", "kid": true }]
-- `name` can be empty when the guest didn't give one, and `kid` is left out
-- when false. Answers asked "for each person" (event_guests.answers) follow
-- the same order: the guest or the family's people going first, then these.
--
-- party_size and kids_count still hold the totals, so counts, limits and
-- waitlists work unchanged. Null is an RSVP from before this, or one sent by
-- an older phone app build, which sends only the totals.
--
-- Only the server reads and writes event_guests (015_events.sql revoked it
-- from anon and authenticated), so this needs no access rules.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working.

alter table public.event_guests
  add column party jsonb
    check (party is null or (jsonb_typeof(party) = 'array' and jsonb_array_length(party) <= 20));
