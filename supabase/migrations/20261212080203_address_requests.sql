-- ============================================================================
-- Asking a list's owner for their address
-- ============================================================================
-- A guest on a list with no shipping address can ask for it. They give their
-- name and email, and the list's owner gets an email about it. The owner
-- answers on /address-request/<id>: they send an address, which goes to the
-- guest's email, or they don't. The address never shows on the site, and no
-- row here holds it. The rules are in src/lib/address-requests.ts.
--
-- profiles.shipping_address is the owner's saved address, which fills in the
-- answer. A signed-in session can read only its own profile row
-- (001_initial_schema.sql) and can't write this column (011_public_profiles.sql
-- grants updates column by column), so the server saves it.
--
-- Run this BEFORE deploying the code that uses it. It only adds a column and
-- a table, so the live code keeps working.

alter table public.profiles
  add column if not exists shipping_address text
    constraint profiles_shipping_address_length check (char_length(shipping_address) <= 300);

-- One row per list and guest's email. Asking again reuses the row.
create table if not exists public.address_requests (
  id           uuid primary key default gen_random_uuid(),
  registry_id  uuid not null references public.registries(id) on delete cascade,
  -- What the guest typed. The owner sees both.
  name         text not null check (char_length(name) between 1 and 80),
  email        text not null check (email = lower(btrim(email)) and char_length(email) <= 254),
  status       text not null default 'open' check (status in ('open', 'sent', 'declined')),
  -- When the owner was last emailed about it.
  asked_at     timestamptz not null default now(),
  answered_at  timestamptz,
  -- Its index also finds a list's requests.
  constraint address_requests_one_per_email unique (registry_id, email)
);

-- Server only.
alter table public.address_requests enable row level security;
revoke all on public.address_requests from anon, authenticated;
