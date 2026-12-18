-- ============================================================================
-- One timeline for an event's messages
-- ============================================================================
-- The Messages tab shows every email to guests in the order they go: sent,
-- scheduled, the reminders Regibee sends by itself, and suggestions
-- (src/lib/message-timeline.ts). This adds what it needs.
--
-- event_sends:
-- - kind 'message': a host's own message, written in the same composer as
--   the invitation, so it can be scheduled and kept as a draft. Once it goes,
--   it's also saved in event_messages, which the invitation reads.
-- - send_to: the group a send goes to, as {"group": "going", "tagId": null}
--   (SendTo in src/lib/event-sends.ts). The guests in it are worked out when
--   the send goes, so a scheduled one follows the replies. Null means the
--   guests in guest_ids.
--
-- event_messages.send_id: the send a message came from, so the timeline shows
-- it once. It has no foreign key on purpose: a key would give Supabase's API
-- a second route between events and event_sends (error PGRST201, see
-- "Database changes" in CLAUDE.md). Both rows go with their event.
--
-- events, for the two reminders Regibee sends by itself:
-- - rsvp_reminder_days: how many days before the reply-by date the reminder
--   to reply goes. It was always 3.
-- - rsvp_reminder_content: the host's own words for it (SendContent). Null
--   takes the latest invitation's look, as before.
-- - day_before_note: a note from the host in the day-before reminder.
-- and dismissed_suggestions: the timeline's suggestions the host turned down.
--
-- Run this before merging the code that uses it. It only adds columns and
-- loosens a check, so the live code keeps working.

alter table public.event_sends drop constraint if exists event_sends_kind_check;
alter table public.event_sends
  add constraint event_sends_kind_check check (kind in ('invitation', 'save_the_date', 'reminder', 'message')),
  add column if not exists send_to jsonb check (send_to is null or jsonb_typeof(send_to) = 'object');

alter table public.event_messages
  add column if not exists send_id uuid;

alter table public.events
  add column if not exists rsvp_reminder_days smallint not null default 3 check (rsvp_reminder_days between 1 and 60),
  add column if not exists rsvp_reminder_content jsonb,
  add column if not exists day_before_note text check (char_length(day_before_note) <= 1000),
  add column if not exists dismissed_suggestions text[] not null default '{}';
