-- ============================================================================
-- Push log: pushes about a gift exchange and the sign-up sheet
-- ============================================================================
-- The server now also sends a push next to four more emails to an event's
-- guests: the name they drew, the reminder to get that gift, word that the
-- person they drew added a wishlist, and being taken off the sign-up sheet.
-- push_sends (20261207081433_push_sends.sql) only takes the kinds in its
-- check, so this adds the four new ones. src/lib/push-log.ts lists the same
-- kinds.
--
-- It keeps the kinds from 20261217084404_replies_to_notes_and_comments.sql, so
-- run that file first. Run after this one, it would take the four new kinds
-- out again.
--
-- It changes no rows, and every kind allowed before still is, so the live
-- code keeps working.
--
-- Run this before merging the PR that adds it. Until it runs, the new pushes
-- still go out, but saving their rows fails and is logged.
--
-- Safe to run more than once.

begin;

alter table public.push_sends drop constraint if exists push_sends_kind_check;

alter table public.push_sends add constraint push_sends_kind_check check (kind in (
  'follow_request', 'rsvp', 'join_request', 'email_change', 'comment',
  'item_given', 'item_covered', 'fund_contribution', 'suggestion',
  'address_request',
  'invitation', 'save_the_date', 'rsvp_reminder', 'day_before',
  'event_message', 'event_change', 'event_cancelled',
  'comment_reply', 'gift_thanks',
  'exchange_draw', 'exchange_reminder', 'exchange_wishlist', 'signup_removed'
));

commit;
