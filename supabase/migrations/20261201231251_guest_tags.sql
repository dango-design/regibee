-- ============================================================================
-- Guest tags: labels a host puts on guests, such as "Family" or "Kids table"
-- ============================================================================
-- A host (the owner or a co-host) tags guests on the event's guest list,
-- filters the list by tag, and messages the guests with a tag. Tags belong to
-- one event. Renaming or deleting a tag changes it for every guest on that
-- event. The rules are in src/lib/guest-tags.ts.
--
-- Guests never see their tags. Both tables have row level security on and no
-- grants, like event_guests, so only the server reaches them with the
-- service-role key, after it has checked the viewer hosts the event. A
-- guest's anonymous session or another account gets nothing through the anon
-- key. The guest-facing loaders never read these tables.
--
-- The tags are kept apart from event_guests on purpose: event_guests is read
-- with select("*") in many places, some of them for guests. A column there
-- would reach those pages unless every one of them left it out.
--
-- event_guest_tags has no foreign key to events. A table with keys to both
-- events and event_guests would give Supabase's API a second route between
-- them (error PGRST201, see CLAUDE.md "Database changes"). Instead each row
-- carries the event's id in two-column keys to the guest and to the tag, so
-- a guest can only get a tag from their own event.
--
-- event_messages.tag_name records the tag a host's message went to. A message
-- to a tag is emailed only: the invitation, which anyone with its link sees,
-- leaves it out.
--
-- Run this before deploying the code that uses it. It only adds tables, a
-- unique key and a column, so the live code keeps working.

create table public.event_tags (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30 and name = btrim(name)),
  created_at timestamptz not null default now(),
  unique (id, event_id)
);

-- One tag per name on an event, whatever its capitals.
create unique index event_tags_event_name_key on public.event_tags (event_id, lower(name));

alter table public.event_tags enable row level security;
revoke all on public.event_tags from anon, authenticated;

-- The two-column key event_guest_tags points at.
alter table public.event_guests
  add constraint event_guests_id_event_id_key unique (id, event_id);

create table public.event_guest_tags (
  guest_id uuid not null,
  tag_id uuid not null,
  event_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (guest_id, tag_id),
  foreign key (guest_id, event_id) references public.event_guests (id, event_id) on delete cascade,
  foreign key (tag_id, event_id) references public.event_tags (id, event_id) on delete cascade
);

create index event_guest_tags_tag_id_idx on public.event_guest_tags (tag_id);
create index event_guest_tags_event_id_idx on public.event_guest_tags (event_id);

alter table public.event_guest_tags enable row level security;
revoke all on public.event_guest_tags from anon, authenticated;

alter table public.event_messages
  add column tag_name text;
