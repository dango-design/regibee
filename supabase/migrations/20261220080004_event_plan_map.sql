-- ============================================================================
-- The Planning tab's map
-- ============================================================================
-- Hosts draw the place where the party is and put things on it, such as tables
-- and the cake, and say where each one is as the day goes
-- (src/lib/event-planning-map.ts).
--
-- It's two more kinds of row in event_plan_rows: an area of the map ("area")
-- and a thing on it ("thing"). `data` holds each one as JSON, cleaned by the
-- server like every other kind (cleanPlanRow). A time on the schedule keeps the
-- area it happens in inside its own `data`.
--
-- Guests never see it: event_plan_rows has no policies and no grants.
--
-- The list also has 'activity', a kind that 20261220053125_event_plan_activities
-- adds, so running this after that one doesn't take it away.
--
-- Run this before deploying the code that uses it. It only allows more kinds,
-- so the live code keeps working, and skips a kind it doesn't know. It is safe
-- to run twice.

begin;

alter table public.event_plan_rows drop constraint if exists event_plan_rows_kind_check;
alter table public.event_plan_rows add constraint event_plan_rows_kind_check
  check (kind in ('todo', 'supply', 'time', 'venue', 'quote', 'cost', 'note', 'picture', 'activity', 'area', 'thing'));

commit;
