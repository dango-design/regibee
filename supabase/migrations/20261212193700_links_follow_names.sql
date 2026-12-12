-- ============================================================================
-- Links follow the names of lists and events
-- ============================================================================
-- The readable part of a list's or an event's link comes from its title. It
-- used to stay as it was when the title changed. Now the website changes it
-- with the title, keeps the random code at the end, and redirects old links
-- (src/lib/link-names.ts, src/lib/list-links.ts, src/lib/event-links.ts).
--
-- 1. event_old_links keeps an event's old links, as registry_old_links
--    (20261114100553_list_links.sql) does for lists. Only the server reads it.
-- 2. Links that already don't match their list's or event's title are updated
--    once. The old ones redirect.
--
-- Run this AFTER the code that goes with it is live on regibee.com. The code
-- before it doesn't redirect old links, so part 2 would break every link it
-- updates. Until this runs, renaming a list changes its link and renaming an
-- event doesn't.
--
-- Safe to run more than once.

begin;

-- --------------------------------------------------------------------------
-- 1. Old event links
-- --------------------------------------------------------------------------

create table if not exists public.event_old_links (
  slug        text primary key,
  event_id    uuid not null references public.events(id) on delete cascade,
  replaced_at timestamptz not null default now()
);

create index if not exists idx_event_old_links_event_id on public.event_old_links(event_id);

-- No policies: only the service role reads or writes it.
alter table public.event_old_links enable row level security;
revoke all on public.event_old_links from anon, authenticated;

create or replace function public.record_event_old_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_old_links (slug, event_id)
  values (old.slug, old.id)
  on conflict (slug) do nothing;
  return new;
end;
$$;

revoke all on function public.record_event_old_link() from public, anon, authenticated;

drop trigger if exists record_event_old_link on public.events;
create trigger record_event_old_link
  before update of slug on public.events
  for each row
  when (old.slug is distinct from new.slug)
  execute function public.record_event_old_link();

-- --------------------------------------------------------------------------
-- 2. Links that don't match their title
-- --------------------------------------------------------------------------
-- The same shape linkSlug makes in src/lib/link-names.ts: up to 50 characters
-- of a list's title or 40 of an event's, then the code the link already has.
-- Triggers record each old link.

update public.registries as r
   set slug = renamed.slug
  from (
    select id,
           coalesce(nullif(trim(both '-' from left(
             trim(both '-' from regexp_replace(lower(coalesce(title, '')), '[^a-z0-9]+', '-', 'g')), 50)), ''), 'list')
             || '-' || substring(slug from '[^-]+$') as slug
      from public.registries
  ) as renamed
 where renamed.id = r.id
   and renamed.slug <> r.slug;

update public.events as e
   set slug = renamed.slug
  from (
    select id,
           coalesce(nullif(trim(both '-' from left(
             trim(both '-' from regexp_replace(lower(coalesce(title, '')), '[^a-z0-9]+', '-', 'g')), 40)), '') || '-', '')
             || substring(slug from '[^-]+$') as slug
      from public.events
  ) as renamed
 where renamed.id = e.id
   and renamed.slug <> e.slug;

-- Gift exchange guests keep their wishlist's link on their RSVP.
update public.event_guests as g
   set wishlist_url = regexp_replace(g.wishlist_url, '/r/.*$', '/r/' || r.slug)
  from public.registries as r
 where r.id = g.wishlist_registry_id
   and g.wishlist_url ~ '/r/'
   and g.wishlist_url <> regexp_replace(g.wishlist_url, '/r/.*$', '/r/' || r.slug);

commit;
