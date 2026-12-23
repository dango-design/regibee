-- ============================================================================
-- Gift history: what people gave you, and what you gave them
-- ============================================================================
-- An account can write down gifts that happened outside Regibee, such as "Dutch
-- oven from Glinda & Fiyero for Christmas", and look back at them by person or
-- couple. Gifts given on Regibee show there too. They aren't copied here: the
-- server works them out from the lists each time (src/lib/gift-history-server.ts),
-- so a list that hides its gifts from its owner keeps hiding them.
--
-- What this adds:
--
-- 1. gift_history_people: the people in one account's history, one row each.
--    People with the same `household_id` are a couple or a family and show as
--    one entry. `person_id` is the Regibee account they are, when the owner
--    says so. `also_names` are other names for the same person, without case
--    or extra spaces, so "Rose Chen" on a gift finds "Aunt Rose". `is_partner`
--    marks the one person the owner gives and gets gifts with.
-- 2. gift_history_gifts: the gifts written down. `way` is "in" for one they
--    got and "out" for one they gave. `ours` says whose it was on the owner's
--    side: both of them, the owner alone, or the partner alone. People often
--    remember only the year, so the month is optional and there's no day.
-- 3. gift_history_gift_people: who each gift was from or for.
-- 4. gift_history_roundups: what the owner answered in "Who gave you what this
--    Christmas?": the people they said "Nothing" for, the gifts they've already
--    said thanks for, and whether they're done or don't want to be asked.
--
-- This is private to the owner. The people in it aren't told, and `person_id`
-- is another account's id, so only the server can reach these tables. There
-- are no access rules on purpose: the browser, the extension and the phone app
-- can't read them with the anon key, not even as the owner. The server reads
-- and writes them with the service-role client, always for the signed-in owner.
--
-- Run this before merging the PR that uses it. It only adds tables. Until it
-- has run, the Gifts view shows only gifts from Regibee, and saving fails.

begin;

create table public.gift_history_people (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references public.profiles(id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 100),
  person_id          uuid references public.profiles(id) on delete set null,
  household_id       uuid,
  household_position smallint,
  also_names         text[] not null default '{}' check (cardinality(also_names) <= 50),
  is_partner         boolean not null default false,
  created_at         timestamptz not null default now(),
  check (person_id is null or person_id <> owner_id),
  -- Lets the gifts' links below check that both sides have one owner.
  unique (id, owner_id)
);

create index idx_gift_history_people_owner on public.gift_history_people(owner_id);

-- An account is one person in a history, and a history has one partner.
create unique index gift_history_people_account_key
  on public.gift_history_people(owner_id, person_id)
  where person_id is not null;
create unique index gift_history_people_partner_key
  on public.gift_history_people(owner_id)
  where is_partner;

-- Deleting an account clears the rows that point at it.
create index idx_gift_history_people_person
  on public.gift_history_people(person_id)
  where person_id is not null;

create table public.gift_history_gifts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  way         text not null check (way in ('in', 'out')),
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  note        text check (char_length(note) <= 500),
  -- "Christmas", "Baby shower" or the owner's own words. Null for no occasion.
  occasion    text check (char_length(btrim(occasion)) between 1 and 60),
  given_year  smallint not null check (given_year between 1900 and 2200),
  given_month smallint check (given_month between 1 and 12),
  ours        text not null default 'me' check (ours in ('both', 'me', 'partner')),
  thanked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, owner_id)
);

-- Every read is "this account's gifts".
create index idx_gift_history_gifts_owner on public.gift_history_gifts(owner_id, created_at desc);

create trigger set_gift_history_gifts_updated_at
  before update on public.gift_history_gifts
  for each row execute function public.set_updated_at();

create table public.gift_history_gift_people (
  gift_id   uuid not null,
  person_id uuid not null,
  owner_id  uuid not null,
  primary key (gift_id, person_id),
  -- Both links name the owner, so a gift can never point at someone in
  -- another account's history.
  foreign key (gift_id, owner_id) references public.gift_history_gifts(id, owner_id) on delete cascade,
  foreign key (person_id, owner_id) references public.gift_history_people(id, owner_id) on delete cascade
);

create index idx_gift_history_gift_people_person on public.gift_history_gift_people(person_id, owner_id);
create index idx_gift_history_gift_people_owner on public.gift_history_gift_people(owner_id);

create table public.gift_history_roundups (
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  -- "christmas-2026", or "event-" and the event's id (src/lib/gift-roundup.ts).
  occasion_key text not null check (char_length(occasion_key) between 1 and 80),
  -- Who they said "Nothing" for: "in:" or "out:" and the person's key.
  nothing      text[] not null default '{}' check (cardinality(nothing) <= 400),
  -- Gifts from Regibee they thanked someone for in person, by the gift's id.
  thanked      uuid[] not null default '{}' check (cardinality(thanked) <= 400),
  hidden_at    timestamptz,
  done_at      timestamptz,
  created_at   timestamptz not null default now(),
  primary key (owner_id, occasion_key)
);

-- Saves a gift and who it's from or for in one go, so a failure part way never
-- leaves a gift with nobody on it. With p_gift_id it changes that gift. Returns
-- the gift's id, or null when the gift to change isn't this owner's.
create function public.save_gift_history_gift(
  p_owner_id    uuid,
  p_gift_id     uuid,
  p_way         text,
  p_title       text,
  p_note        text,
  p_occasion    text,
  p_given_year  integer,
  p_given_month integer,
  p_ours        text,
  p_person_ids  uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(cardinality(p_person_ids), 0) = 0 then
    raise exception 'A gift needs someone it is from or for';
  end if;

  if p_gift_id is null then
    insert into public.gift_history_gifts (owner_id, way, title, note, occasion, given_year, given_month, ours)
    values (p_owner_id, p_way, p_title, p_note, p_occasion, p_given_year, p_given_month, p_ours)
    returning id into v_id;
  else
    update public.gift_history_gifts
       set way = p_way, title = p_title, note = p_note, occasion = p_occasion,
           given_year = p_given_year, given_month = p_given_month, ours = p_ours
     where id = p_gift_id and owner_id = p_owner_id
    returning id into v_id;
    if v_id is null then
      return null;
    end if;
    delete from public.gift_history_gift_people where gift_id = v_id;
  end if;

  insert into public.gift_history_gift_people (gift_id, person_id, owner_id)
  select v_id, person_id, p_owner_id
    from (select distinct unnest(p_person_ids) as person_id) as people;
  return v_id;
end;
$$;

-- Makes one person in the history the same as another: their gifts move, and
-- their names keep finding the person who stays. Returns false when either
-- isn't this owner's.
create function public.merge_gift_history_people(p_owner_id uuid, p_from uuid, p_into uuid, p_names text[])
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_from public.gift_history_people;
begin
  if p_from = p_into then
    return false;
  end if;
  select * into v_from from public.gift_history_people where id = p_from and owner_id = p_owner_id for update;
  if v_from.id is null
     or not exists (select 1 from public.gift_history_people where id = p_into and owner_id = p_owner_id) then
    return false;
  end if;

  insert into public.gift_history_gift_people (gift_id, person_id, owner_id)
  select gift_id, p_into, p_owner_id
    from public.gift_history_gift_people
   where person_id = p_from and owner_id = p_owner_id
  on conflict do nothing;

  -- The account link moves only when the one who stays has none. Deleting
  -- first frees the unique key on it.
  delete from public.gift_history_people where id = p_from and owner_id = p_owner_id;
  update public.gift_history_people
     set also_names = (
           select coalesce(array_agg(distinct name), '{}')
             from unnest(also_names || v_from.also_names || p_names) as name
         ),
         person_id  = coalesce(person_id, v_from.person_id),
         is_partner = is_partner or v_from.is_partner
   where id = p_into and owner_id = p_owner_id;
  return true;
end;
$$;

alter table public.gift_history_people enable row level security;
alter table public.gift_history_gifts enable row level security;
alter table public.gift_history_gift_people enable row level security;
alter table public.gift_history_roundups enable row level security;
revoke all on public.gift_history_people from anon, authenticated;
revoke all on public.gift_history_gifts from anon, authenticated;
revoke all on public.gift_history_gift_people from anon, authenticated;
revoke all on public.gift_history_roundups from anon, authenticated;

revoke execute on function public.save_gift_history_gift(uuid, uuid, text, text, text, text, integer, integer, text, uuid[])
  from public, anon, authenticated;
revoke execute on function public.merge_gift_history_people(uuid, uuid, uuid, text[])
  from public, anon, authenticated;
grant execute on function public.save_gift_history_gift(uuid, uuid, text, text, text, text, integer, integer, text, uuid[])
  to service_role;
grant execute on function public.merge_gift_history_people(uuid, uuid, uuid, text[])
  to service_role;

commit;
