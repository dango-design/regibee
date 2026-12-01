-- ============================================================================
-- Seeing who opened their invitation, and messaging more groups of guests
-- ============================================================================
-- What this adds:
--
-- 1. event_guests.first_opened_at and last_opened_at: the first and the
--    latest time a guest opened their own invitation link (`/e/<slug>?g=`),
--    on the website or in the phone app. loadInvitationPage
--    (src/lib/invitation-page.ts) sets them. It skips the event's hosts, the
--    support team and link previews. Only hosts see them, on their guest
--    list. Nothing reads emails: there are no tracking pixels.
--
-- 2. More audiences for a host's message: 'pending' (no reply yet),
--    'maybe', 'waitlist' and 'declined', and 'guest' for a message to one
--    guest. The old check listed the three audiences there were. It's now a
--    plain length check, so the next audience needs no migration. Only the
--    server writes this table, and isMessageAudience (src/lib/event-updates.ts)
--    checks the value first.
--
-- 3. event_messages.guest_id: for a message to one guest, who it went to.
--    The invitation shows that message only on that guest's own link. It has
--    no foreign key on purpose: event_messages already links to events, and
--    a second link to event_guests would give Supabase's API another route
--    between events and event_guests (error PGRST201, see "Database changes"
--    in CLAUDE.md). A removed guest leaves an id that matches nobody, so the
--    message shows to no one.
--
-- Like the other event tables, these have RLS on with no policies for the
-- API roles, so only the server reads or writes them.
--
-- Run this before deploying the code that uses it. It only adds columns and
-- loosens a check, so the live code keeps working.

begin;

alter table public.event_guests
  add column if not exists first_opened_at timestamptz,
  add column if not exists last_opened_at  timestamptz;

alter table public.event_messages
  drop constraint if exists event_messages_audience_check;

alter table public.event_messages
  add constraint event_messages_audience_check check (char_length(audience) between 1 and 80),
  add column if not exists guest_id uuid;

commit;
