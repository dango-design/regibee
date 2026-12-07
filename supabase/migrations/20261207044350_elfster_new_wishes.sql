-- ============================================================================
-- Elfster sync: add new wishes to the list
-- ============================================================================
-- A list kept in sync with an Elfster wishlist (20261128070237_elfster_sync.sql)
-- only carried over what's been bought there. Now each sync also adds the
-- wishes the owner put on Elfster since the last one (syncWishlist in
-- src/lib/elfster-sync-server.ts).
--
-- A sync must not add a wish the owner already decided about: one they left
-- unticked when they imported, or one whose item they later deleted or took
-- off the list. So the server remembers every wish each list has seen, and
-- adds only wishes it hasn't.
--
-- What this adds:
--
-- 1. elfster_seen_wishes: every wish a list has seen from a wishlist. A wish
--    is added once, when a sync first sees it. Its rows go when the list
--    stops syncing with the wishlist, or when the list is deleted.
--
-- 2. elfster_wishlists.adds_new_wishes: false until the server has recorded
--    the wishes the list had already seen. The first sync after this runs,
--    and the first sync of a new link, record every wish on the wishlist as
--    seen and add none, since the owner already picked from those at import.
--    After that it's true, and new wishes are added.
--
-- Like the other sync tables, only the website's server reads and writes
-- these, with the service-role key. No API role can read them.
--
-- elfster_seen_wishes links only to elfster_wishlists, so it adds no second
-- route between registries and registry_items for Supabase's API (see
-- "Database changes" in CLAUDE.md).
--
-- Run this before merging the PR that adds it. Until it runs, every sync
-- fails with an error.
--
-- Safe to run more than once.

begin;

alter table public.elfster_wishlists
  add column if not exists adds_new_wishes boolean not null default false;

create table if not exists public.elfster_seen_wishes (
  registry_id uuid not null,
  wishlist_id uuid not null,
  -- Elfster's id for the wish.
  wish_id     text not null check (length(wish_id) between 1 and 100),
  seen_at     timestamptz not null default now(),
  primary key (registry_id, wishlist_id, wish_id),
  foreign key (registry_id, wishlist_id)
    references public.elfster_wishlists(registry_id, wishlist_id) on delete cascade
);

alter table public.elfster_seen_wishes enable row level security;
revoke all on public.elfster_seen_wishes from anon, authenticated;

commit;
