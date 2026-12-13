-- ============================================================================
-- "Not now" on the line that asks for a profile photo
-- ============================================================================
-- profiles.photo_ask_closed_at: when the person said "Not now" to adding a
-- profile photo, or took their photo off. The website and the phone app ask
-- someone without a photo after they follow someone, let someone follow them
-- or invite someone (src/lib/photo-ask.ts). Once this is set, they don't ask
-- again, on any device. Null means they never said no.
--
-- Signed-in sessions can't update this column: 011_public_profiles.sql took
-- away update on profiles and gave back only full_name. The server writes it
-- with the service-role client, after checking who's asking (closePhotoAsk
-- in src/lib/actions/profile.ts).
--
-- It only adds a column, so the code that's deployed now keeps working. Run
-- it BEFORE deploying the code that reads it. Until it runs, nobody is asked.
-- It's safe to run twice.

alter table public.profiles
  add column if not exists photo_ask_closed_at timestamptz;
