-- ============================================================================
-- Remembering links the extension swapped
-- ============================================================================
-- When a list's manager opens their registry at a store, the browser extension
-- gives items already on Regibee the store's registry link in place of their
-- plain one, so gifts bought through them count toward that registry
-- (PATCH /api/extension/items). The old link was lost, and only a short notice
-- on the store's page said so.
--
-- What this adds:
--
-- 1. item_link_swaps: one row per item, for the last time its link was swapped
--    this way. It keeps the link before and after, so the list's page can show
--    what changed and put an old link back. It also tells the server when an
--    old link was put back, so the next visit to the store doesn't swap it
--    again (src/lib/link-swaps.ts).
--
-- Only the website's server reads and writes it, with the service-role key,
-- after checking that the person manages a list the item is on. No API role
-- can read it.
--
-- A row goes when its item does.
--
-- Run this before merging the PR that adds it. Until it runs, links are still
-- swapped, but the list's page doesn't show which ones.
--
-- Safe to run more than once.

begin;

create table if not exists public.item_link_swaps (
  item_id     uuid primary key references public.registry_items(id) on delete cascade,
  -- The item's link before the swap, and the registry link that replaced it.
  from_url    text not null,
  to_url      text not null,
  swapped_at  timestamptz not null default now(),
  -- When someone finished reviewing the swap. Null until then.
  reviewed_at timestamptz
);

alter table public.item_link_swaps enable row level security;
revoke all on public.item_link_swaps from anon, authenticated;

commit;
