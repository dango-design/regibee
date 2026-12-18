-- ============================================================================
-- Guests left out of the reminders Regibee sends by itself
-- ============================================================================
-- A host can untick guests in the reminder to reply and the day-before
-- reminder (automaticGuests in src/lib/message-timeline.ts). Each list holds
-- event_guests ids. Everyone else is still worked out on the day it goes, so a
-- guest added later gets it.
--
-- They're plain ids, not foreign keys: an id whose guest was removed matches
-- nobody. Copying an event with "Plan it again" leaves them out, since its
-- guests get new ids.
--
-- Run this before merging the code that uses it. It only adds columns, so the
-- live code keeps working.

alter table public.events
  add column if not exists rsvp_reminder_skip uuid[] not null default '{}',
  add column if not exists day_before_skip uuid[] not null default '{}';
