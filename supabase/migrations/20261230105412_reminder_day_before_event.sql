-- ============================================================================
-- The host picks when the reminder before an event goes
-- ============================================================================
-- Regibee emails guests a reminder the day before an event
-- (src/lib/event-reminders-server.ts). It could only go that day.
--
-- events.day_before_days: how many days before the event it goes. The default,
-- 1, is what every event had, so nothing changes for events hosts have already
-- made. When the day it names has passed, the site sends the reminder the day
-- before instead (dayBeforeDays in src/lib/event-updates.ts).
--
-- Run this before merging the code that uses it. Until it runs, saving another
-- day fails, and every reminder still goes the day before. It only adds a
-- column, so the live code keeps working.
--
-- Safe to run more than once.

alter table public.events
  add column if not exists day_before_days smallint not null default 1 check (day_before_days between 1 and 30);
