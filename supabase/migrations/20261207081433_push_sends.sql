-- ============================================================================
-- Push log: which pushes went out, and whether they arrived
-- ============================================================================
-- The server sends pushes through Expo (src/lib/push-server.ts), and until
-- now kept no record of them. A push that went nowhere looked the same as
-- one that arrived. This keeps a short record, for checking that
-- notifications work.
--
-- What this adds:
--
-- 1. push_sends: one row for each push the server sends to an account. It
--    says which account, what kind of push (src/lib/push-log.ts lists the
--    kinds), how many of its phones it went to, and what Expo answered. It
--    never holds the push's text, which can name a guest or a gift.
--    `tickets` holds Expo's ids for the pushes it accepted, with each
--    phone's token, until the receipts are checked. Then it's cleared.
--    Only the server reads and writes it, with the service-role key. To
--    look, in the SQL Editor:
--
--      select sent_at, kind, phones, accepted, refused, send_errors,
--             delivered, failed, receipt_errors
--      from public.push_sends order by sent_at desc limit 50;
--
-- 2. A pg_cron job that calls the site's /api/cron/push-receipts every 15
--    minutes. That route asks Expo whether the pushes it accepted reached
--    Apple or Google, fills in `delivered` and `failed`, and removes tokens
--    Expo says are gone. It reads site_url and cron_secret from Vault, like
--    the auth-email-limit job (20261116074313_auth_email_alerts.sql), and
--    does nothing until both are there.
--
-- 3. A daily job that deletes rows after 30 days.
--
-- Run this before merging the PR that adds it. Until it runs, sending a push
-- still works: saving its row fails and is logged.
--
-- Safe to run more than once.

begin;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 1. The log --------------------------------------------------------------------

create table if not exists public.push_sends (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  kind           text not null check (kind in (
                   'follow_request', 'rsvp', 'join_request', 'email_change',
                   'item_given', 'item_covered', 'fund_contribution'
                 )),
  sent_at        timestamptz not null default now(),
  -- The account's phones it went to, and how many Expo accepted or refused.
  phones         integer not null check (phones >= 0),
  accepted       integer not null check (accepted >= 0),
  refused        integer not null check (refused >= 0),
  -- Expo's error codes for the refused ones, like DeviceNotRegistered.
  send_errors    text[] not null default '{}',
  -- [{ "id": <Expo ticket id>, "token": <push token> }], until checked.
  tickets        jsonb,
  -- Filled in from Expo's receipts: delivered to Apple or Google, or not.
  delivered      integer check (delivered >= 0),
  failed         integer check (failed >= 0),
  receipt_errors text[] not null default '{}',
  checked_at     timestamptz
);

create index if not exists push_sends_sent_at_idx on public.push_sends (sent_at);
create index if not exists push_sends_user_id_idx on public.push_sends (user_id);
-- The receipts job reads the rows still waiting.
create index if not exists push_sends_waiting_idx on public.push_sends (sent_at) where checked_at is null;

alter table public.push_sends enable row level security;
revoke all on public.push_sends from anon, authenticated;

-- 2 and 3. The jobs ---------------------------------------------------------------
-- cron.schedule replaces a job of the same name, so running this file again
-- leaves one of each.

select cron.schedule(
  'push-receipts',
  '*/15 * * * *',
  $job$
    select net.http_get(
      url := rtrim(site.url, '/') || '/api/cron/push-receipts',
      headers := jsonb_build_object('Authorization', 'Bearer ' || site.secret),
      timeout_milliseconds := 10000
    )
    from (
      select
        (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') as url,
        (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret') as secret
    ) as site
    where site.url is not null and site.secret is not null
  $job$
);

select cron.schedule(
  'push-sends-cleanup',
  '45 3 * * *',
  $job$ delete from public.push_sends where sent_at < now() - interval '30 days' $job$
);

commit;
