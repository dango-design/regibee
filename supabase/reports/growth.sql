-- How Regibee is growing: one row per week for the last 12 weeks, then one for
-- all time. It only reads, and it returns only counts: no names, emails, ids,
-- titles or links. Keep it that way, since Claude runs it every week for the
-- growth brief and has no need for anyone's details. See "The weekly growth
-- brief" in .claude/rules/analytics.md.
--
--   supabase db query --remote=<project ref> --read-only -f supabase/reports/growth.sql
--
-- Weeks start on Monday, Pacific time. The newest one isn't over yet.
--
-- "Team" is the support team (support_emails) and the people we know who test
-- Regibee (star_emails). Their accounts, lists and events are left out, except
-- in the two team_ columns: guests who reply to a team member's event are real
-- guests, but they don't show that anyone else is using Regibee.
--
-- An account, list or event that was deleted isn't counted, so an old week can
-- go down.
--
--   new_accounts          accounts made that week, with a confirmed email
--   from_guests           of those, how many had already replied to an event or
--                         given a gift with the same email
--   made_something        of those accounts, how many have made a list or event since
--   got_response          of those accounts, how many have had an RSVP or a gift since
--   guests_made_something of from_guests, how many have made a list or event since
--   new_lists, new_events made that week
--   rsvps                 guests whose newest answer came that week
--   gifts                 gifts and gift fund payments that week, not cancelled
--   hosts_with_response   people whose list or event got an RSVP or a gift that
--                         week. This is the main number.
--   responding_guests     different emails behind those RSVPs and gifts
--   team_rsvps, team_gifts the same two counts for the team's events and lists

with accounts as (
  select
    u.id,
    lower(u.email) as email,
    u.created_at,
    exists (select 1 from public.support_emails s where lower(s.email) = lower(u.email))
      or exists (select 1 from public.star_emails s where lower(s.email) = lower(u.email)) as team
  from auth.users u
  where not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null
),
made as (
  select r.owner_id, 'list' as kind, r.created_at, a.team
  from public.registries r join accounts a on a.id = r.owner_id
  union all
  select e.owner_id, 'event', e.created_at, a.team
  from public.events e join accounts a on a.id = e.owner_id
),
responses as (
  select e.owner_id, 'rsvp' as kind, g.responded_at as at, lower(g.email) as email, a.team
  from public.event_guests g
  join public.events e on e.id = g.event_id
  join accounts a on a.id = e.owner_id
  where g.responded_at is not null and g.rsvp_status in ('yes', 'no', 'maybe', 'waitlist')
  union all
  -- A gift a manager wrote down themselves (recorded_by) isn't a guest's doing.
  select r.owner_id, 'gift', p.created_at, lower(p.buyer_email), a.team
  from public.purchases p
  left join public.registry_items i on i.id = p.registry_item_id
  left join public.cash_funds f on f.id = p.cash_fund_id
  join public.registries r on r.id = coalesce(i.registry_id, f.registry_id)
  join accounts a on a.id = r.owner_id
  where p.status <> 'cancelled' and p.recorded_by is null
),
first_response as (
  select email, min(at) as at from responses where email is not null group by email
),
cohort as (
  select
    a.created_at,
    f.at is not null as from_guest,
    exists (select 1 from made m where m.owner_id = a.id) as made_something,
    exists (select 1 from responses r where r.owner_id = a.id) as got_response
  from accounts a
  left join first_response f on f.email = a.email and f.at < a.created_at
  where not a.team
),
periods as (
  select
    to_char(monday, 'YYYY-MM-DD') as week,
    monday at time zone 'America/Los_Angeles' as starts,
    (monday + interval '7 days') at time zone 'America/Los_Angeles' as ends
  from generate_series(
    date_trunc('week', now() at time zone 'America/Los_Angeles') - interval '11 weeks',
    date_trunc('week', now() at time zone 'America/Los_Angeles'),
    interval '7 days'
  ) as monday
  union all
  select 'all time', '-infinity'::timestamptz, 'infinity'::timestamptz
)
select
  p.week,
  c.*,
  m.*,
  r.*
from periods p
cross join lateral (
  select
    count(*) as new_accounts,
    count(*) filter (where from_guest) as from_guests,
    count(*) filter (where made_something) as made_something,
    count(*) filter (where got_response) as got_response,
    count(*) filter (where from_guest and made_something) as guests_made_something
  from cohort where created_at >= p.starts and created_at < p.ends
) c
cross join lateral (
  select
    count(*) filter (where kind = 'list') as new_lists,
    count(*) filter (where kind = 'event') as new_events
  from made where not team and created_at >= p.starts and created_at < p.ends
) m
cross join lateral (
  select
    count(*) filter (where not team and kind = 'rsvp') as rsvps,
    count(*) filter (where not team and kind = 'gift') as gifts,
    count(distinct owner_id) filter (where not team) as hosts_with_response,
    count(distinct email) filter (where not team) as responding_guests,
    count(*) filter (where team and kind = 'rsvp') as team_rsvps,
    count(*) filter (where team and kind = 'gift') as team_gifts
  from responses where at >= p.starts and at < p.ends
) r
order by p.week
