-- ============================================================================
-- The list a guest gave a gift through
-- ============================================================================
-- An item can be on several of an owner's lists (registry_item_placements),
-- each with its own title, link, address and store registries. A gift belongs
-- to the item, so nothing said which list the guest was on, and their emails
-- used the item's home list.
--
-- purchases.given_on_list keeps the list's id, so the emails that go out
-- later, like the reminder, name the same list. Null for gifts made before
-- this, gifts a manager recorded, and gift funds, which are on one list.
--
-- It has no foreign key on purpose. A list can be deleted, made private or
-- lose the item after the gift, so the server checks it each time and falls
-- back to another list the item is on (giftListId in
-- src/lib/gift-reservations-server.ts). A foreign key would also give
-- Supabase's API a second way to join purchases to registries.
--
-- Run it before merging the code that uses it. It only adds a column.

alter table public.purchases add column if not exists given_on_list uuid;

comment on column public.purchases.given_on_list is
  'The list the guest was on when they gave this, for their emails. Checked each time it is used: the item may no longer be on it.';
