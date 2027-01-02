-- ============================================================================
-- Photo albums on events
-- ============================================================================
-- Guests on their own link, and the event's hosts, add photos to an event and
-- see everyone's. See .claude/rules/event-photos.md.
--
-- 1. events.allow_photos: the host's choice. Off for the events that exist now.
--    The site turns it on for new ones.
-- 2. event_photos: one row per photo. guest_id or author_id says who added it,
--    like event_comments. The files are in the event-albums bucket, at
--    <event id>/<photo id>.jpg and <event id>/<photo id>-small.jpg.
-- 3. The event-albums bucket is private, unlike the others. It has no access
--    rules, so only the server reads and writes it, and the page gets links
--    that expire.
-- 4. content_reports takes a report about a photo.
--
-- BEFORE RUNNING THIS: merge the regibee-backups change that leaves
-- event-albums out of the nightly copy. Without it, that job stops as soon as
-- it finds a private bucket, and no backup is made.
--
-- Run this before merging the PR that adds it. Without allow_photos, making an
-- event fails. It changes no rows, so the live code keeps working.
--
-- Safe to run more than once.

begin;

alter table public.events
  add column if not exists allow_photos boolean not null default false;

create table if not exists public.event_photos (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  -- A guest taken off the list leaves their photos, under the name below.
  guest_id   uuid references public.event_guests(id) on delete set null,
  author_id  uuid references auth.users(id) on delete set null,
  -- The name shown with the photo, as it was when it was added.
  name       text not null check (char_length(name) between 1 and 100),
  width      integer not null check (width > 0),
  height     integer not null check (height > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_event_photos_event_id on public.event_photos(event_id, created_at desc);
create index if not exists idx_event_photos_guest_id on public.event_photos(guest_id) where guest_id is not null;
create index if not exists idx_event_photos_author_id on public.event_photos(author_id) where author_id is not null;

-- Server only.
alter table public.event_photos enable row level security;
revoke all on public.event_photos from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-albums', 'event-albums', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports
  add constraint content_reports_kind_check check (kind in ('profile', 'comment', 'photo', 'event', 'list'));
-- No foreign key, like comment_id: the report outlives the photo.
alter table public.content_reports add column if not exists photo_id uuid;

commit;
