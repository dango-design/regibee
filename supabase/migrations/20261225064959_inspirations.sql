-- ============================================================================
-- Inspiration: private saves to come back to, such as a reel or a TikTok
-- ============================================================================
-- Someone scrolling sees something they like, which may be a look and not a
-- product, and saves it for later. It isn't a list item: it has no list, no
-- price and no reservations, and only the account that saved it can read it.
-- When they find a product they want, they add that to a wishlist by itself.
--
-- What this adds:
--
-- 1. inspirations: one row per save. A link, a name and a note are each
--    optional, but a row has at least one of them.
-- 2. One row per link for each account, so sharing the same video twice finds
--    the first save.
--
-- Like gift_ideas, the access rules let each account reach only its own rows.
-- Guests' anonymous sessions can't save any.
--
-- It only adds things. Run it before the code that uses it is deployed.

begin;

create table public.inspirations (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  url        text check (char_length(url) <= 2048 and url ~* '^https?://'),
  title      text check (char_length(btrim(title)) between 1 and 300),
  note       text check (char_length(btrim(note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inspirations_not_empty check (url is not null or title is not null or note is not null)
);

-- Every read is "this account's saves, newest first".
create index idx_inspirations_owner_created on public.inspirations(owner_id, created_at desc);

-- Rows with no link don't clash: nulls are distinct.
create unique index inspirations_owner_url_key on public.inspirations(owner_id, url);

create trigger set_inspirations_updated_at
  before update on public.inspirations
  for each row execute function public.set_updated_at();

alter table public.inspirations enable row level security;

-- Signed-out visitors get nothing. Signed-in accounts get the four plain
-- operations, limited to their own rows by the rules below.
revoke all on public.inspirations from anon, authenticated;
grant select, insert, update, delete on public.inspirations to authenticated;

create policy "Owners can read their inspiration"
  on public.inspirations for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Guests who reserved a gift have an anonymous session. That isn't an account.
create policy "Accounts can save inspiration"
  on public.inspirations for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

create policy "Owners can change their inspiration"
  on public.inspirations for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Owners can delete their inspiration"
  on public.inspirations for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

commit;
