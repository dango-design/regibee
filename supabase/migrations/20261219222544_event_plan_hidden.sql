-- ============================================================================
-- Event plans: hiding the Planning tab
-- ============================================================================
-- A host who can edit the event can hide its Planning tab from Settings, for
-- every host. The plan and everything on it stay saved, and come back when
-- the tab is shown again.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working. It is safe to run twice.

alter table public.event_plans
  add column if not exists hidden boolean not null default false;
