-- ============================================================================
-- A family's name and the order of its people
-- ============================================================================
-- A family is the guests who share a household_id (src/lib/households.ts).
-- Until now its name was always made from its people, and its people showed
-- in the order they were added. Now a host can give the family a name and
-- put its people in order.
--
-- 1. event_guests.household_name: the name the host gave the family. The same
--    on every person in it. Null uses the name made from its people
--    ("Maria & Luis", "Maria Garcia & family").
-- 2. event_guests.household_position: the person's place in their family,
--    from 0. Null goes after the people with a place, in the order they were
--    added.
--
-- Only the server writes them, like household_id. Run this before deploying
-- the code that uses it. It only adds columns, so the live code keeps working.

begin;

alter table public.event_guests
  add column if not exists household_name text
    check (household_name is null or char_length(household_name) between 1 and 100),
  add column if not exists household_position smallint
    check (household_position is null or household_position between 0 and 99);

commit;
