-- ============================================================================
-- Ready-made plans
-- ============================================================================
-- The Planning tab can fill a baby shower's plan in at once
-- (src/lib/shower-plan.ts). A host picks a few things first, such as how many
-- people are coming and what there is to eat.
--
-- event_plans.starter keeps what they picked, like
--   { "kind": "baby_shower", "people": 20, "place": "home", ... }
-- so they can change it later. The plan then changes what it filled in, and
-- leaves what the hosts changed themselves. Null means nobody used one.
--
-- Guests never see it: event_plans has no policies and no grants.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working. It is safe to run twice.

alter table public.event_plans
  add column if not exists starter jsonb check (pg_column_size(starter) <= 4096);
