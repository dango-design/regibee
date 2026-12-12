-- ============================================================================
-- The band at the top of a profile
-- ============================================================================
-- profiles.profile_header: the color and pattern the person picked for the
-- band on their profile page (/u/<id>), as {"color": "...", "pattern": "..."}.
-- The ids are the ones lists' headers use (src/lib/list-headers.ts). Null
-- means they never picked, and the page gives them a color made from their
-- profile's id.
--
-- Signed-in sessions can't update this column: 011_public_profiles.sql took
-- away update on profiles and gave back only full_name. The server writes it
-- with the service-role client, after checking who's asking
-- (setProfileHeader in src/lib/actions/profile.ts).
--
-- It only adds a column, so the code that's deployed now keeps working. Run
-- it BEFORE deploying the code that reads it. It's safe to run twice.

alter table public.profiles
  add column if not exists profile_header jsonb;
