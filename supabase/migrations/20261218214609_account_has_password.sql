-- ============================================================================
-- Whether an account has a password
-- ============================================================================
-- The Account page and the app's Password screen change an account's password.
-- They ask for the current one first, unless the account has none, as when it
-- was made with Google or Apple (src/lib/account-password.ts).
--
-- account_has_password(p_user_id): true when the account has a password.
-- Supabase's user doesn't say. Its list of identities looks as if it does, but
-- an account made with Google that later sets a password still lists only
-- Google.
--
-- It returns only yes or no, never the password's hash. Only the service role
-- can call it. The Account page's loader (src/lib/people-page.ts) calls it for
-- the signed-in account, and for the support team's copy of the page.
--
-- It only adds a function, so run it before merging the code that calls it.
-- Until then, the Password section is left out.

begin;

create or replace function public.account_has_password(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from auth.users
     where id = p_user_id
       and encrypted_password <> ''
  );
$$;

-- Supabase grants new functions to anon and authenticated by name, so
-- revoking from public alone would leave them able to call it.
revoke all on function public.account_has_password(uuid) from public, anon, authenticated;
grant execute on function public.account_has_password(uuid) to service_role;

commit;
