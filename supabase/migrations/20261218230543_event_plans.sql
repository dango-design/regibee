-- ============================================================================
-- Event plans: the hosts' Planning tab
-- ============================================================================
-- Hosts plan the party on the event's Planning tab: a theme, the places they
-- are considering, to-dos, supplies, the day's schedule, rental quotes and
-- costs. The rules are in src/lib/event-planning.ts.
--
-- What this adds:
--
-- 1. event_plans: one per event, made when a host starts planning. It holds
--    what isn't a list: the theme's name, colors and note, which place and
--    which rental company were picked, who pays for the rentals, who splits
--    the costs, and the supplies' headings.
-- 2. event_plan_rows: one row per thing on the plan. `kind` says what it is
--    (a to-do, a supply, a time, a place, a rental company, a cost, a note or
--    a picture) and `data` holds it as JSON. The server cleans `data` every
--    time it writes or reads a row (cleanPlanRow), as it does for RSVP
--    questions and an email's wording.
--
-- Each thing is its own row so two hosts changing different things at the
-- same time don't undo each other. The page sends only the rows that changed.
--
-- A row links to other rows by id inside `data`: a to-do names the supplies
-- it covers, a place the supplies it comes with. A link to a row that's gone
-- is dropped when the plan is read (planFromSaved). A supply or a to-do that
-- asks guests keeps the id of its row on the sign-up sheet the same way, with
-- no foreign key, so signup_items gets no second route to events.
--
-- Guests never see a plan. Both tables are like event_guest_tags: row level
-- security on, no policies and no grants, so only the server reaches them
-- with the service-role key, after it has checked the viewer hosts the event.
-- No guest-facing loader reads them.
--
-- Run this before deploying the code that uses it. It only adds tables, so
-- the live code keeps working. It is safe to run twice.

begin;

create table if not exists public.event_plans (
  event_id       uuid primary key references public.events(id) on delete cascade,
  -- { "name": "...", "colors": ["#aabbcc"], "note": "..." }
  theme          jsonb not null default '{}'::jsonb,
  -- Ids of rows in event_plan_rows. Not foreign keys: a pick whose row is
  -- gone reads as nothing picked.
  picked_venue   uuid,
  picked_quote   uuid,
  -- A person's key: "host:<account id>", "guest:<guest id>" or a typed name.
  quote_paid_by  text check (char_length(quote_paid_by) <= 80),
  -- A list of those keys. Null means every host splits the costs.
  split_between  jsonb,
  -- The supplies' headings, in order: ["Seating", "Games"].
  supply_groups  jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists set_event_plans_updated_at on public.event_plans;
create trigger set_event_plans_updated_at
  before update on public.event_plans
  for each row execute function public.set_updated_at();

alter table public.event_plans enable row level security;
revoke all on public.event_plans from anon, authenticated;

create table if not exists public.event_plan_rows (
  -- The page makes the id, so a new to-do can name a new supply in one save.
  id         uuid primary key,
  event_id   uuid not null references public.event_plans(event_id) on delete cascade,
  kind       text not null check (kind in ('todo', 'supply', 'time', 'venue', 'quote', 'cost', 'note', 'picture')),
  -- Its place among the rows of its kind. New rows go last.
  position   integer not null default 0,
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 16384),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_event_plan_rows_event_id on public.event_plan_rows(event_id);

drop trigger if exists set_event_plan_rows_updated_at on public.event_plan_rows;
create trigger set_event_plan_rows_updated_at
  before update on public.event_plan_rows
  for each row execute function public.set_updated_at();

alter table public.event_plan_rows enable row level security;
revoke all on public.event_plan_rows from anon, authenticated;

commit;
