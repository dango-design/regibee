-- ============================================================================
-- Google's id for an event's place
-- ============================================================================
-- The event form now suggests places from Google as the host types. When the
-- host picks one, the form saves Google's id for that place here. Maps links
-- then open that exact place, with its name, such as a Costco. Without an id,
-- the links search for the address alone, so a name like "Sandra and Chris'"
-- doesn't send Google Maps looking for a business.
--
-- The server clears it when the host changes the place or address by hand.
-- Google's terms allow keeping place ids.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working.

alter table public.events
  add column location_place_id text;
