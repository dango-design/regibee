-- ============================================================================
-- Gift ideas: who a name stands for
-- ============================================================================
-- Gift ideas are saved under a name the owner typed, like "Mom". Now the owner
-- can say which account Mom is, among the people they follow. Regibee then
-- reminds the owner of those ideas where Mom's occasions come up: her
-- birthday, her profile and her invitations (#197).
--
-- What this adds:
--
-- 1. gift_idea_people: one row per name the owner linked. `recipient_key` is
--    the name as recipientKey (src/lib/gift-ideas.ts) writes it, without case
--    or extra spaces, so it matches every idea saved for that name.
--
-- A row says that ideas exist for someone, so nobody but the server can read
-- it. There are no access rules on purpose: the browser, the extension and
-- the phone app can't reach the table with the anon key, not even as the
-- owner, since `person_id` is another account's id. The server reads it with
-- the service-role client, always for the signed-in owner
-- (src/lib/gift-idea-people-server.ts).
--
-- Run this before merging the PR that uses it. It only adds a table. Until
-- it has run, the site finds no links and shows no reminders.

begin;

create table public.gift_idea_people (
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  recipient_key text not null check (char_length(recipient_key) between 1 and 200),
  person_id     uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (owner_id, recipient_key),
  check (owner_id <> person_id)
);

-- Deleting an account deletes the rows that point at it.
create index idx_gift_idea_people_person on public.gift_idea_people(person_id);

alter table public.gift_idea_people enable row level security;
revoke all on public.gift_idea_people from anon, authenticated;

commit;
