-- ============================================================================
-- Hosts can delete an update from the invitation
-- ============================================================================
-- "Updates from the host" on an invitation are rows in event_messages: the
-- messages a host wrote and the line for each new date, time or place. A host
-- can now edit an update's words or delete it.
--
-- Deleting sets removed_at instead of removing the row. The row still counts
-- toward the five messages a host can send in a day, so deleting one doesn't
-- give a send back, and it still records what was emailed. Nothing shows a
-- removed row: not the invitation, and not the host's page.
--
-- Editing changes subject and body in place and needs no new column.
--
-- Run this before deploying the code that uses it. It only adds a column, so
-- the live code keeps working.

alter table public.event_messages
  add column removed_at timestamptz;
