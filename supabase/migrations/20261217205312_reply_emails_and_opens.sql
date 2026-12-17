-- ============================================================================
-- Replies to comments: an email for everyone, and whether notices get opened
-- ============================================================================
-- Someone whose comment on an invitation gets a reply now hears by push and by
-- email, whether they're a guest or a host. Until now a guest with the app got
-- only the push, and a host never got an email.
--
-- 1. comment_reply_emails has one row for each of those emails: who it went to
--    (a guest or a host), how many replies it held, whether they have the app
--    too, and when it was delivered and first opened. It never holds an
--    address or anyone's words. Rows go after 30 days, like push_sends.
--    It's also how the limit of one email a day works, per person and event.
--    event_guests.reply_emailed_at did that for guests. Nothing uses it once
--    the new code is live.
--
-- 2. claim_comment_reply_email adds a row, unless that person had one since
--    p_since for the same event. It takes a lock first, so two replies at
--    once, or a reply and the hourly job, send one email.
--
-- 3. push_sends gets `ref`, a random id the push carries, and `opened_at`, the
--    first time the person tapped it. The app sends the ref back. Both stay
--    null on rows from before this, and opened_at on a phone whose app is too
--    old to say.
--
-- 4. push_sends.to_host says whether a push about a reply went to a host or a
--    guest. It's null on every other kind. It's a column, not a new kind, so
--    this file leaves the table's check on `kind` alone.
--
-- comment_reply_emails has one foreign key to a public table (events), so it
-- gives Supabase's API no second route between two tables. guest_id has no
-- key for that reason.
--
-- supabase/reports/replies.sql reads all of this.
--
-- The live code keeps working with it. Run it before merging the PR that adds
-- it. Until it runs, replies are saved and pushes go out, but no reply is
-- emailed and no push is logged.
--
-- Safe to run more than once.

begin;

create table if not exists public.comment_reply_emails (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events(id) on delete cascade,
  -- Exactly one of these: the guest (event_guests.id) or the host's account.
  guest_id     uuid,
  host_id      uuid references auth.users(id) on delete cascade,
  replies      integer not null check (replies > 0),
  -- They had notifications on in the app when it went, so a push went too.
  has_app      boolean not null,
  sent_at      timestamptz not null default now(),
  delivered_at timestamptz,
  bounced_at   timestamptz,
  opened_at    timestamptz,
  constraint comment_reply_emails_one_person check (num_nonnulls(guest_id, host_id) = 1)
);

create index if not exists idx_comment_reply_emails_event on public.comment_reply_emails (event_id, sent_at);
create index if not exists idx_comment_reply_emails_host on public.comment_reply_emails (host_id) where host_id is not null;
create index if not exists idx_comment_reply_emails_sent on public.comment_reply_emails (sent_at);

-- Server only.
alter table public.comment_reply_emails enable row level security;
revoke all on public.comment_reply_emails from anon, authenticated;

create or replace function public.claim_comment_reply_email(
  p_event   uuid,
  p_guest   uuid,
  p_host    uuid,
  p_replies integer,
  p_has_app boolean,
  p_since   timestamptz
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('comment_reply_emails:' || p_event || ':' || coalesce(p_guest, p_host), 0)
  );

  if exists (
    select 1 from public.comment_reply_emails e
     where e.event_id = p_event
       and (e.guest_id = p_guest or e.host_id = p_host)
       and e.sent_at > p_since
  ) then
    return null;
  end if;

  insert into public.comment_reply_emails (event_id, guest_id, host_id, replies, has_app)
  values (p_event, p_guest, p_host, p_replies, p_has_app)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.claim_comment_reply_email(uuid, uuid, uuid, integer, boolean, timestamptz)
  from public, anon, authenticated;
grant execute on function public.claim_comment_reply_email(uuid, uuid, uuid, integer, boolean, timestamptz)
  to service_role;

alter table public.push_sends
  add column if not exists ref uuid,
  add column if not exists opened_at timestamptz,
  add column if not exists to_host boolean;

create unique index if not exists push_sends_ref_idx on public.push_sends (ref) where ref is not null;

-- cron.schedule replaces a job of the same name.
select cron.schedule(
  'comment-reply-emails-cleanup',
  '50 3 * * *',
  $job$ delete from public.comment_reply_emails where sent_at < now() - interval '30 days' $job$
);

commit;

-- Tells Supabase's API about the new table, columns and function.
notify pgrst, 'reload schema';
