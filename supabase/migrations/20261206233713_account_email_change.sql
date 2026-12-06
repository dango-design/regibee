-- ============================================================================
-- Changing an account's email address
-- ============================================================================
-- An account changes its email address through Supabase Auth: it emails a
-- link to the new address, and the address changes when the link is opened.
--
-- 1. Cancelling. Supabase has no way to take that request back. Until the link runs out, an
-- hour later, whoever has the new address's inbox can still open it. So
-- someone who mistyped their address couldn't stop the link.
--
-- cancel_email_change(p_user_id): forgets the address the account is waiting
-- on, and the link sent to it. Only the service role can call it. The site's
-- cancelEmailChange action (src/lib/actions/account-email.ts) calls it for
-- the signed-in account.
--
-- It clears what Supabase Auth keeps for a waiting change: the columns on
-- auth.users, and the link's row in auth.one_time_tokens, which is where
-- Auth looks a link up. The columns are set to '', not null: Auth reads them
-- as text and fails on a null. email_change_sent_at stays, since the email
-- still counts toward the hourly limit (auth_emails_sent_since).
--
-- 2. Copies of the address. Three tables keep a copy of an account's address
-- next to the account's id, and Regibee emails the copy: a guest invited from
-- the people a host follows (event_guests.profile_id), a group member saved
-- from such a guest (group_members.profile_id), and a signed-in person's
-- pledge to a group gift (group_gift_pledges.user_id). Without this, their
-- invitations, reminders and group gift emails would keep going to the old
-- address. A trigger on auth.users moves each copy that still holds the old
-- address to the new one when the address changes.
--
-- Rows are moved one at a time, and one that can't move is left as it is:
-- say, the event already has another guest with the new address. Nothing
-- here may fail the change itself.
--
-- A guest's gift (purchases.buyer_email) has no account id, so it keeps the
-- address it was made with.
--
-- It only adds things, so run it before merging the code that calls it.
-- Until then, Cancel on the Account page answers with an error, and the
-- copies keep the old address.

begin;

create or replace function public.cancel_email_change(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users
     set email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_confirm_status = 0
   where id = p_user_id;

  delete from auth.one_time_tokens
   where user_id = p_user_id
     and token_type in ('email_change_token_new', 'email_change_token_current');
end;
$$;

-- Supabase grants new functions to anon and authenticated by name, so
-- revoking from public alone would leave them able to call it.
revoke all on function public.cancel_email_change(uuid) from public, anon, authenticated;
grant execute on function public.cancel_email_change(uuid) to service_role;

-- 2. Copies of the address ------------------------------------------------------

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

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.move_account_email_copies() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.move_account_email_copies();

commit;
