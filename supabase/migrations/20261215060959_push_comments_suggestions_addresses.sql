-- ============================================================================
-- Push log: comments, suggestions and address requests
-- ============================================================================
-- The server now also sends a push when a guest comments on an event's
-- invitation, suggests an item for a list, or asks for a list owner's
-- address. push_sends (20261207081433_push_sends.sql) only takes the kinds in
-- its check, so this adds the three new ones. src/lib/push-log.ts lists the
-- same kinds.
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
  'address_request'
));

commit;
