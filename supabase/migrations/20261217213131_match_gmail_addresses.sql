-- ============================================================================
-- Gmail addresses match whatever their dots
-- ============================================================================
-- Gmail ignores dots before the @, so be.linda@gmail.com and
-- belinda@gmail.com are one inbox. Regibee compared them letter by letter. A
-- guest invited at one who signed up with the other didn't count as having an
-- account: no pushes, no Follow button, not named among friends going.
--
-- The two lookups from an address to its account now match a Gmail address
-- with its dots anywhere, and googlemail.com as gmail.com. sameEmail in
-- src/lib/email-address.ts has the same rule. Change both together. The
-- website finds an account's own invitations and gifts with that one, without
-- this migration.
--
-- Two accounts can have one inbox. The one with exactly the address asked for
-- comes first, then the older one.
--
-- star_emails and support_emails still need the exact address: they say what
-- an account may do.
--
-- Both functions keep their arguments and results, so this can run before or
-- after the code is deployed.

-- The form of an address that's the same for every spelling of one inbox. A
-- +tag stays: people add one to keep accounts apart.
create or replace function public.email_match_key(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(btrim(p_email)) ~ '^[^@]*[^.@][^@]*@(gmail|googlemail)[.]com$'
      then replace(split_part(lower(btrim(p_email)), '@', 1), '.', '') || '@gmail.com'
    else lower(btrim(p_email))
  end;
$$;

revoke execute on function public.email_match_key(text) from public, anon, authenticated;
grant execute on function public.email_match_key(text) to service_role;

create or replace function public.account_id_for_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
    from auth.users as u
   where public.email_match_key(u.email) = public.email_match_key(p_email)
     and u.email_confirmed_at is not null
     and not u.is_anonymous
   order by (lower(u.email) = lower(btrim(p_email))) desc, u.created_at, u.id
   limit 1;
$$;

-- `email` is now the address that was asked about, in lowercase, not the
-- account's own. They were always the same before.
create or replace function public.account_ids_for_emails(p_emails text[])
returns table (email text, account_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (asked.address) asked.address, u.id
    from (select distinct lower(btrim(e)) as address from unnest(p_emails) as e) as asked
    join auth.users as u
      on public.email_match_key(u.email) = public.email_match_key(asked.address)
   where u.email_confirmed_at is not null
     and not u.is_anonymous
   order by asked.address, (lower(u.email) = asked.address) desc, u.created_at, u.id;
$$;

-- Replacing a function keeps who may run it. Said again here, since either
-- one would tell anyone which addresses have accounts.
revoke execute on function public.account_id_for_email(text) from public, anon, authenticated;
grant execute on function public.account_id_for_email(text) to service_role;
revoke execute on function public.account_ids_for_emails(text[]) from public, anon, authenticated;
grant execute on function public.account_ids_for_emails(text[]) to service_role;
