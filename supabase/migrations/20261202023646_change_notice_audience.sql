-- After a host saves a new date, time or place, the website and the app ask
-- whether to tell guests, and whom. One choice is everyone invited,
-- including people who said no, saved on the change's row as 'everyone'.
--
-- The old check listed the three audiences there were. It becomes a plain
-- length check, the same one 20261201231413_guest_opens_and_message_audiences.sql
-- (pull request 455) sets for its new message audiences, so either file can
-- run first and both end with the same check. Only the server writes this
-- table, and it checks the value first (isMessageAudience and
-- isChangeAudience in src/lib/event-updates.ts).

alter table public.event_messages drop constraint if exists event_messages_audience_check;

alter table public.event_messages
  add constraint event_messages_audience_check check (char_length(audience) between 1 and 80);
