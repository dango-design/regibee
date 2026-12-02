-- ============================================================================
-- Support view: events
-- ============================================================================
-- The support team can now open an event's page at /support/events/<id>, as
-- its owner sees it. Each time they do, the page saves a row in
-- support_views with what = 'event' and the event's id, like it does for
-- lists. See "Support view" in CLAUDE.md and 20261123064207_support_view.sql.
--
-- Run this before merging the PR that adds /support/events. Without it, the
-- row can't be saved, so the event page fails instead of showing the event.
-- The account and list pages keep working either way.
--
-- Safe to run more than once.

-- The event looked at. Null for other rows, and once the event is deleted.
alter table public.support_views
  add column if not exists event_id uuid references public.events(id) on delete set null;

create index if not exists idx_support_views_event on public.support_views(event_id, viewed_at);

-- 'event': an event's page.
alter table public.support_views drop constraint if exists support_views_what_check;
alter table public.support_views
  add constraint support_views_what_check check (what in ('account', 'list', 'hidden_gifts', 'event'));
