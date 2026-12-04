-- ============================================================================
-- Households: one invitation for a family
-- ============================================================================
-- A host can invite a family or a couple as one guest: one link, one email
-- address and one RSVP, with each person named. The guest then picks who's
-- coming (src/lib/households.ts).
--
-- event_guests.members holds the people, as a list of
--   { "id": "m1", "name": "Maria Garcia", "kid": true, "going": true }
-- `kid` and `going` are left out when false or unknown. Null, or fewer than
-- two people, is a guest on their own, as before. party_size and kids_count
-- still hold the totals, so counts, limits and waitlists work unchanged.
--
-- group_members.members keeps a family together in a saved group, so
-- inviting the group adds it as one invitation again.
--
-- Only the server reads and writes both tables (015_events.sql and
-- 20261111223600_groups.sql revoked them from anon and authenticated), so
-- this needs no access rules.
--
-- Run this before deploying the code that uses it. It only adds columns, so
-- the live code keeps working.

alter table public.event_guests
  add column members jsonb
    check (members is null or (jsonb_typeof(members) = 'array' and jsonb_array_length(members) <= 12));

alter table public.group_members
  add column members jsonb
    check (members is null or (jsonb_typeof(members) = 'array' and jsonb_array_length(members) <= 12));
