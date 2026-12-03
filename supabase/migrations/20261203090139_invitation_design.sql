-- More of an invitation's design, in one column: the page behind the
-- invitation, the band's shape and frame, the font of its other words,
-- whether the band shows a countdown, and the order of the sections under
-- the band. It holds only what differs from the defaults, and null means
-- the invitation looks as it always has. src/lib/event-design.ts reads it
-- and skips anything it doesn't know, so the values aren't checked here.
--
-- Run it before merging the pull request that uses it. It only adds a
-- column, so the live code keeps working before the new code is deployed.

alter table public.events
  add column if not exists design jsonb
    constraint events_design_check check (jsonb_typeof(design) = 'object' and pg_column_size(design) <= 2000);
