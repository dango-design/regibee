-- How often people reply to comments on invitations, and whether the person
-- they replied to opens the push and the email about it. It's for deciding
-- whether replies need both. It only reads, and it returns only counts: no
-- names, emails, ids or words. Keep it that way. See "Replies to comments" in
-- .claude/rules/analytics.md.
--
--   supabase db query --remote=<project ref> --read-only -f supabase/reports/replies.sql
--
-- One row per week (Monday, Pacific time) and one for the last 30 days, each
-- split into replies to guests and replies to hosts. The log of emails and
-- pushes goes back 30 days, so this does too, and the oldest week is cut short.
--
--   whose            'everyone', or 'without team', which leaves out people on
--                    the support team (support_emails). Testers (star_emails)
--                    count in both, as they do in growth.sql.
--   replies          replies someone should hear about, not to their own comment
--   people           different people who got one
--   emails           emails sent. One can hold several replies, and each person
--                    gets one a day per event at most, so it's lower than replies.
--   emails_opened    emails whose image loaded. It runs high: Apple Mail loads
--                    images by itself, opened or not.
--   app_emails       of those emails, the ones to someone who has the app too
--   app_emails_opened  of app_emails, how many were opened. If this is low while
--                    pushes_opened is high, app users may not need the email.
--   pushes           pushes sent that carry an id, so a tap can be counted
--   pushes_opened    pushes tapped. It runs low: an app from before 17 December
--                    2026 doesn't report taps, and reading one on the lock
--                    screen isn't a tap.

with team as (
  select lower(email) as email from public.support_emails
),
replies as (
  select
    case when a.author_id is null then 'guests' else 'hosts' end as to_whom,
    coalesce(a.guest_id, a.author_id) as person,
    r.created_at as at,
    lower(coalesce(g.email, u.email)) as email
  from public.event_comments r
  join public.event_comments a on a.id = r.answers_id
  left join public.event_guests g on g.id = a.guest_id
  left join auth.users u on u.id = a.author_id
  where coalesce(a.guest_id, a.author_id) is not null
    and not (a.guest_id is not null and a.guest_id is not distinct from r.guest_id)
    and not (a.author_id is not null and a.author_id is not distinct from r.author_id)
),
emails as (
  select
    case when e.host_id is null then 'guests' else 'hosts' end as to_whom,
    e.sent_at as at, e.delivered_at, e.opened_at, e.has_app,
    lower(coalesce(g.email, u.email)) as email
  from public.comment_reply_emails e
  left join public.event_guests g on g.id = e.guest_id
  left join auth.users u on u.id = e.host_id
),
pushes as (
  select
    case when p.to_host then 'hosts' else 'guests' end as to_whom,
    p.sent_at as at, p.delivered, p.opened_at, lower(u.email) as email
  from public.push_sends p
  join auth.users u on u.id = p.user_id
  where p.kind = 'comment_reply' and p.ref is not null
),
periods as (
  select
    to_char(monday, 'YYYY-MM-DD') as week,
    greatest(monday at time zone 'America/Los_Angeles', now() - interval '30 days') as starts,
    (monday + interval '7 days') at time zone 'America/Los_Angeles' as ends
  from generate_series(
    date_trunc('week', now() at time zone 'America/Los_Angeles') - interval '4 weeks',
    date_trunc('week', now() at time zone 'America/Los_Angeles'),
    interval '7 days'
  ) as monday
  union all
  select 'last 30 days', now() - interval '30 days', 'infinity'::timestamptz
)
select p.week, s.whose, t.to_whom, r.*, e.*, n.*
from periods p
cross join (values ('everyone'), ('without team')) as s(whose)
cross join (values ('guests'), ('hosts')) as t(to_whom)
cross join lateral (
  select count(*) as replies, count(distinct person) as people
  from replies x
  where x.to_whom = t.to_whom and x.at >= p.starts and x.at < p.ends
    and (s.whose = 'everyone' or not exists (select 1 from team where team.email = x.email))
) r
cross join lateral (
  select
    count(*) as emails,
    count(delivered_at) as emails_delivered,
    count(opened_at) as emails_opened,
    count(*) filter (where has_app) as app_emails,
    count(opened_at) filter (where has_app) as app_emails_opened
  from emails x
  where x.to_whom = t.to_whom and x.at >= p.starts and x.at < p.ends
    and (s.whose = 'everyone' or not exists (select 1 from team where team.email = x.email))
) e
cross join lateral (
  select
    count(*) as pushes,
    count(*) filter (where delivered > 0) as pushes_delivered,
    count(opened_at) as pushes_opened
  from pushes x
  where x.to_whom = t.to_whom and x.at >= p.starts and x.at < p.ends
    and (s.whose = 'everyone' or not exists (select 1 from team where team.email = x.email))
) n
order by p.week, s.whose, t.to_whom
