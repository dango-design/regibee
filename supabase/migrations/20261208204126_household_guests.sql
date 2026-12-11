-- ============================================================================
-- Families as one guest per person
-- ============================================================================
-- Until now a family was one event_guests row with its people in `members`,
-- the people a guest brought in `party`, and each person's own address in
-- event_guest_emails. Now every person is their own guest row, with their own
-- link, address, RSVP, answers and tags. Guests who share a household_id are
-- one family: any of them can answer for all of them (src/lib/households.ts).
-- Saved groups work the same way.
--
-- What this adds:
--
-- 1. event_guests.household_id: the family. Null for a guest on their own.
--    It's the id of one of the family's rows, but nothing depends on that, so
--    it has no foreign key. A key to event_guests would also add a second
--    route between events and event_guests for Supabase's API (PGRST201, see
--    CLAUDE.md "Database changes").
-- 2. event_guests.is_kid: the person is a child. kids_count follows it.
-- 3. event_guests.unnamed: a person a guest added without a name. Their name
--    is "Maria's guest" until a host or the guest gives one.
-- 4. The same household_id and is_kid on group_members.
-- 5. gift_exchanges.family_can_draw: in a name draw, whether people in one
--    family can draw each other. Off by default.
--
-- Existing families aren't split here. The server splits each event's and
-- group's families into rows the first time it reads them, with the same
-- rules the website uses (src/lib/household-split.ts). members, party,
-- event_guest_emails and group_member_emails stay until a later migration
-- drops them; nothing writes them any more.
--
-- 6. The triggers that kept an address from being on both event_guests and
--    event_guest_emails go: moving a person's address from one to the other
--    is what the split does. event_guests keeps its own unique index on
--    (event_id, lower(email)).
--
-- Run this before deploying the code that uses it. It only adds columns and
-- drops two triggers, so the live code keeps working.

begin;

alter table public.event_guests
  add column if not exists household_id uuid,
  add column if not exists is_kid boolean not null default false,
  add column if not exists unnamed boolean not null default false;

create index if not exists event_guests_household_idx
  on public.event_guests (event_id, household_id)
  where household_id is not null;

alter table public.group_members
  add column if not exists household_id uuid,
  add column if not exists is_kid boolean not null default false;

create index if not exists group_members_household_idx
  on public.group_members (group_id, household_id)
  where household_id is not null;

alter table public.gift_exchanges
  add column if not exists family_can_draw boolean not null default false;

drop trigger if exists event_guests_email_not_a_member_email on public.event_guests;
drop trigger if exists event_guest_emails_not_a_guest_email on public.event_guest_emails;

commit;
