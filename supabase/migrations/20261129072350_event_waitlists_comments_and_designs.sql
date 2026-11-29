-- Events catch up with other invitation apps:
--
-- 1. A limit on how many people can come, with a waitlist. A "yes" that
--    doesn't fit is saved as 'waitlist', and the server moves waitlisted
--    guests to 'yes' when a spot opens (src/lib/event-rsvp-rules.ts).
-- 2. RSVPs that close on the reply-by date, when the host asks for it.
-- 3. Cancelling an event without deleting it. The page stays up and says
--    it's cancelled, with the host's note.
-- 4. A link for joining online, like a video call.
-- 5. Guests who see who else is coming, and a comment wall on the
--    invitation. Both are the host's choice, and both are off for events
--    made before this.
-- 6. A guest's phone number, so the host can text them their invitation
--    from the phone app. Only the event's hosts see it.
-- 7. The invitation's design: a pattern on its band and a font for its name.
--
-- Run it before merging the pull request that uses it. Everything here adds
-- something, so the live code keeps working before the new code is deployed.

begin;

alter table public.events
  -- Most people who can say yes, counting each party. Null means no limit.
  add column if not exists capacity smallint check (capacity between 1 and 2000),
  -- Stop taking RSVPs after rsvp_by, in the event's time zone.
  add column if not exists close_at_rsvp_by boolean not null default false,
  -- Set when a host cancels the event. The invitation says it's cancelled.
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_note text check (char_length(cancel_note) <= 1000),
  -- A link for joining online, such as a video call. Shown to anyone with the event link.
  add column if not exists video_url text check (char_length(video_url) <= 500),
  -- Guests on their own link see who's coming.
  add column if not exists show_guest_list boolean not null default false,
  -- Guests on their own link can post on the invitation.
  add column if not exists allow_comments boolean not null default false,
  -- The pattern on the invitation's band and the font of its name. Unknown
  -- values fall back to the defaults (src/lib/event-design.ts), so these
  -- aren't checked against a list here.
  add column if not exists header_pattern text check (char_length(header_pattern) <= 40),
  add column if not exists title_font text check (char_length(title_font) <= 40);

alter table public.event_guests
  add column if not exists phone text check (char_length(phone) <= 40);

-- A guest whose "yes" didn't fit under the event's limit waits for a spot.
alter table public.event_guests drop constraint if exists event_guests_rsvp_status_check;
alter table public.event_guests
  add constraint event_guests_rsvp_status_check
  check (rsvp_status in ('pending', 'yes', 'no', 'maybe', 'waitlist'));

-- Comments on an invitation. A guest posts from their own link (guest_id),
-- and a host from their account (author_id). Only the server reads and
-- writes them, with the service-role client, always filtered by the event.
-- author_id points at auth.users, not profiles, so the API gets no new
-- route between events and profiles.
create table if not exists public.event_comments (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  guest_id   uuid references public.event_guests(id) on delete cascade,
  author_id  uuid references auth.users(id) on delete cascade,
  -- The name shown with the comment, as it was when it was posted.
  name       text not null check (char_length(name) between 1 and 100),
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (guest_id is not null or author_id is not null)
);

create index if not exists idx_event_comments_event_id on public.event_comments(event_id, created_at desc);
create index if not exists idx_event_comments_guest_id on public.event_comments(guest_id) where guest_id is not null;

alter table public.event_comments enable row level security;
revoke all on public.event_comments from anon, authenticated;

commit;
