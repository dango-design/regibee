-- ============================================================================
-- An account's tester level and support access follow its email address
-- ============================================================================
-- star_emails (20261116074752_account_levels.sql) and support_emails
-- (20261123064207_support_view.sql) hold email addresses, not account ids.
-- When a tester or a support person changed their account's address
-- (20261206233713_account_email_change.sql), the row stayed on the old one,
-- so the account quietly became basic and lost /support until someone added
-- the new address by hand.
--
-- This adds both tables to move_account_email_copies, the trigger function
-- that runs when an account's address changes. If the old address is in
-- either table, the new address takes its place there, keeping the date it
-- was added. The old address comes out, so whoever has it next gets nothing
-- from it.
--
-- It only moves an address the account had confirmed. That is the same rule
-- account_level and is_support use, so an address that never counted for
-- the account can't be carried to another one. Supabase Auth changes an
-- address only once the new one is confirmed, so the new address counts
-- straight away.
--
-- Everything else in the function is as it was. As before, a row that can't
-- move is left as it is, and nothing here may fail the change itself.
--
-- It only replaces a function, so it can run before or after the PR merges.

begin;

create or replace function public.move_account_email_copies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text := lower(btrim(coalesce(old.email, '')));
  v_new text := lower(btrim(coalesce(new.email, '')));
  v_id  uuid;
begin
  if v_old = '' or v_new = '' or v_old = v_new then
    return new;
  end if;

  for v_id in
    select g.id from public.event_guests as g
     where g.profile_id = new.id and lower(g.email) = v_old
  loop
    begin
      update public.event_guests set email = v_new where id = v_id;
    exception when others then
      null;
    end;
  end loop;

  for v_id in
    select m.id from public.group_members as m
     where m.profile_id = new.id and lower(m.email) = v_old
  loop
    begin
      update public.group_members set email = v_new where id = v_id;
    exception when others then
      null;
    end;
  end loop;

  for v_id in
    select p.id from public.group_gift_pledges as p
     where p.user_id = new.id and lower(p.email) = v_old
  loop
    begin
      update public.group_gift_pledges set email = v_new where id = v_id;
    exception when others then
      null;
    end;
  end loop;

  -- Tester level and support access. Only an address the account had
  -- confirmed counted for it, so only that one moves.
  if old.email_confirmed_at is not null then
    begin
      insert into public.star_emails (email, added_at)
      select v_new, s.added_at from public.star_emails as s where s.email = v_old
      on conflict (email) do nothing;
      delete from public.star_emails where email = v_old;
    exception when others then
      null;
    end;

    begin
      insert into public.support_emails (email, added_at)
      select v_new, s.added_at from public.support_emails as s where s.email = v_old
      on conflict (email) do nothing;
      delete from public.support_emails where email = v_old;
    exception when others then
      null;
    end;
  end if;

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.move_account_email_copies() from public, anon, authenticated;

commit;
