-- ============================================================================
-- Who each message to guests went to
-- ============================================================================
-- event_messages kept only how many guests a message was emailed to. The
-- host's Messages tab now names them.
--
-- 1. guest_ids: the guests it reached by email, a child with no address of
--    their own included. Null for rows from before this column: the page
--    shows their count. No foreign key on purpose, like guest_id:
--    event_messages already links to events, and a second route to
--    event_guests would break joins that don't name theirs. A guest who's
--    deleted later drops off the page's list and stays in the count.
-- 2. edited_at: when a host last changed an update's words. The email guests
--    got still has the old words, and the page says so.
--
-- Access doesn't change: event_messages has RLS on with no policies, so only
-- the server reads it, and these two columns go only to the event's hosts.
--
-- Run this before deploying the code that uses it. It only adds columns, so
-- the live code keeps working.

alter table public.event_messages
  add column if not exists guest_ids uuid[],
  add column if not exists edited_at timestamptz;
