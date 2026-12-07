-- Emoji reactions on an invitation's comments.
--
-- Anyone who can post a comment (a guest on their own link, or a host who can
-- edit) can react to any comment, their own included, with one of a few emoji
-- (COMMENT_REACTIONS in src/lib/event-guest-list.ts). Each person can add
-- each emoji once per comment. Reactions go with their comment, and with the
-- guest or account that added them.
--
-- Like event_comments, only the server reads and writes this table
-- (src/lib/event-comments-server.ts and src/lib/actions/event-comments.ts),
-- so access rules are on with no grants.
--
-- There's no event_id column on purpose. A table with foreign keys to both
-- events and event_guests would give Supabase's API a second route between
-- them, and every join between the two that doesn't name its link would fail
-- (PGRST201). The comment already says which event it's on.

begin;

create table if not exists public.event_comment_reactions (
  id         uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.event_comments(id) on delete cascade,
  guest_id   uuid references public.event_guests(id) on delete cascade,
  author_id  uuid references auth.users(id) on delete cascade,
  -- The name shown for the reaction, as it was when it was added.
  name       text not null check (char_length(name) between 1 and 100),
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  -- Added by a guest or by a host, never both.
  check ((guest_id is null) <> (author_id is null))
);

create unique index if not exists event_comment_reactions_guest_unique
  on public.event_comment_reactions(comment_id, guest_id, emoji) where guest_id is not null;
create unique index if not exists event_comment_reactions_author_unique
  on public.event_comment_reactions(comment_id, author_id, emoji) where author_id is not null;
create index if not exists idx_event_comment_reactions_guest_id
  on public.event_comment_reactions(guest_id) where guest_id is not null;
create index if not exists idx_event_comment_reactions_author_id
  on public.event_comment_reactions(author_id) where author_id is not null;

alter table public.event_comment_reactions enable row level security;
revoke all on public.event_comment_reactions from anon, authenticated;

commit;
