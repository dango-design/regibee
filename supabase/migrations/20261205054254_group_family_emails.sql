-- ============================================================================
-- Each family person's own email address in a saved group
-- ============================================================================
-- A host can give each person in a family invitation their own email address
-- (event_guest_emails, 20261204213202_family_member_emails.sql). A family
-- saved in a group keeps its people in group_members.members
-- (20261204114237_household_invitations.sql). This keeps their addresses too,
-- so inviting the group to a later event brings each person's address back
-- (src/lib/family-emails.ts).
--
-- group_member_emails: one row per person with their own address. member_id
-- is the person's id in group_members.members ("m2"). Like
-- event_guest_emails, the addresses aren't in the members list, so a list of
-- people never carries anyone's address. Only the group's owner and the
-- support team see them, through the server. RLS is on with no policies, and
-- anon and authenticated have no grants, like group_members.
--
-- The row has no foreign key to groups. A table with keys to both groups and
-- group_members would give Supabase's API a second route between them (error
-- PGRST201, see CLAUDE.md "Database changes"). It points at the group member
-- with the two-column key group_members (id, group_id) instead, which this
-- adds. Deleting the member, or the group, deletes their rows.
--
-- One person per address in a group, as on an event.
--
-- Run this before deploying the code that uses it. It only adds a table and a
-- unique key on a primary key plus another column, so the live code keeps
-- working.

begin;

alter table public.group_members
  drop constraint if exists group_members_id_group_id_key;
alter table public.group_members
  add constraint group_members_id_group_id_key unique (id, group_id);

create table if not exists public.group_member_emails (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  group_member_id uuid not null,
  member_id text not null check (member_id ~ '^m[0-9]{1,4}$'),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  foreign key (group_member_id, group_id) references public.group_members (id, group_id) on delete cascade,
  unique (group_member_id, member_id),
  unique (group_id, email)
);

create index if not exists group_member_emails_group_member_id_idx on public.group_member_emails (group_member_id);

alter table public.group_member_emails enable row level security;
revoke all on public.group_member_emails from anon, authenticated;

commit;
