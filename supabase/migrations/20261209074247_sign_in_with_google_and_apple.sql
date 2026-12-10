-- Signing in with Google or Apple.
--
-- An account made with Google or Apple gets its profile from the same
-- handle_new_user trigger as one made with an email and password. This
-- changes two things the trigger reads from the user metadata:
--
-- * The name: `full_name`, or else `name`. Google sends both. The sign-up
--   form, and the phone app's Apple sign-in, send `full_name`.
-- * The photo: no longer copied. Google sends `avatar_url`, a link to the
--   person's Google photo. Showing it would load it from Google for everyone
--   who opens their profile, which the privacy policy doesn't cover. Nothing
--   else ever set it, so email sign-ups are unchanged. People add a photo on
--   the Account page, as before.
--
-- Run this before turning on Google in Supabase. Until it runs, a Google
-- account's profile shows the Google photo.
--
-- Everything else matches 017_profile_links_and_email_search.sql.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  findable boolean := coalesce(new.raw_user_meta_data ->> 'findable', '') = 'true';
begin
  insert into public.profiles (id, full_name, avatar_url, discoverable, findable_by_email)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      ''
    ),
    '',
    findable,
    findable
  );
  return new;
end;
$$;
