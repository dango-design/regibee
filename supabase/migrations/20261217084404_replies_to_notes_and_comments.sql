-- ============================================================================
-- Replies: thanks for a gift, and answers to a comment
-- ============================================================================
-- 1. gift_thanks holds the thank-you a list's manager sends for a gift. Each
--    gift gets one. It goes to the giver by email, and shows beside the gift
--    on Saved -> Given (src/lib/gift-thanks.ts).
--
-- 2. A comment on an invitation can answer another one
--    (src/lib/event-guest-list.ts).
--    - thread_id is the comment at the top of the thread. Every reply in a
--      thread has the same one, so threads are one level deep.
--    - answers_id is the comment it answers, whose writer is told about it.
--    - reply_notice is 'waiting' while that writer is a guest who still has to
--      be told, and 'done' after. Null for a comment that answers nobody.
--    Deleting a comment keeps the replies to it, as comments of their own.
--
-- 3. event_guests.reply_emailed_at is when a guest was last emailed about
--    replies. They get one such email a day at most, and the hourly job
--    (/api/cron/gift-holds) sends what's still waiting after that.
--
-- 4. push_sends takes two new kinds, 'comment_reply' and 'gift_thanks'. It
--    keeps the ones from 20261217013620_push_to_guests.sql, so run that file
--    first. Run after this one, it would take the two new kinds out again.
--
-- gift_thanks has one foreign key to a public table, so it gives Supabase's
-- API no second route between two tables. The two new keys on event_comments
-- point at event_comments itself, and nothing joins that table to itself.
--
-- It changes no rows, so the live code keeps working.
--
-- Run this before merging the PR that adds it. Until it runs, saying thanks
-- and replying fail with an error, and the rest of the site works.
--
-- Safe to run more than once.

begin;

create table if not exists public.gift_thanks (
  purchase_id uuid primary key references public.purchases(id) on delete cascade,
  -- Who sent it. It goes when their account does.
  author_id   uuid not null references auth.users(id) on delete cascade,
  -- Their name as the giver saw it.
  name        text not null check (char_length(name) between 1 and 100),
  -- Null when they sent only a heart.
  body        text check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);

create index if not exists idx_gift_thanks_author_id on public.gift_thanks(author_id);

-- Server only.
alter table public.gift_thanks enable row level security;
revoke all on public.gift_thanks from anon, authenticated;

alter table public.event_comments
  add column if not exists thread_id uuid references public.event_comments(id) on delete set null,
  add column if not exists answers_id uuid references public.event_comments(id) on delete set null,
  add column if not exists reply_notice text
    constraint event_comments_reply_notice_check check (reply_notice in ('waiting', 'done'));

create index if not exists idx_event_comments_thread_id
  on public.event_comments(thread_id) where thread_id is not null;
create index if not exists idx_event_comments_answers_id
  on public.event_comments(answers_id) where answers_id is not null;
create index if not exists idx_event_comments_reply_waiting
  on public.event_comments(created_at) where reply_notice = 'waiting';

alter table public.event_guests
  add column if not exists reply_emailed_at timestamptz;

alter table public.push_sends drop constraint if exists push_sends_kind_check;

alter table public.push_sends add constraint push_sends_kind_check check (kind in (
  'follow_request', 'rsvp', 'join_request', 'email_change', 'comment',
  'item_given', 'item_covered', 'fund_contribution', 'suggestion',
  'address_request',
  'invitation', 'save_the_date', 'rsvp_reminder', 'day_before',
  'event_message', 'event_change', 'event_cancelled',
  'comment_reply', 'gift_thanks'
));

commit;
