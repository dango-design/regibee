-- ============================================================================
-- Friends in common on a profile
-- ============================================================================
-- profiles.show_friends_in_common: whether the account is part of "Friends
-- with Glinda and Oz" on profiles. A friend who opens someone's profile sees
-- the people who are friends with both of them. Off takes the line off the
-- account's own profile, and stops the account from being named on anyone
-- else's. Friends are two accounts that follow each other, both approved.
--
-- Null means the person never chose, and the app decides what that means
-- (SHOW_BY_DEFAULT in src/lib/friends-in-common.ts). There's no default here,
-- so that choice lives in one place and can change without a migration.
--
-- Signed-in sessions can't update this column: 011_public_profiles.sql took
-- away update on profiles and gave back only full_name. The server writes it
-- with the service-role client, after checking who's asking (saveProfile in
-- src/lib/actions/profile.ts). Only its owner can read it, like the rest of
-- the row.
--
-- It only adds a column, so the code that's deployed now keeps working. Run
-- it BEFORE deploying the code that reads it. Until it runs, no profile shows
-- friends in common and the setting is left out, since nobody could turn it
-- off. It's safe to run twice.

alter table public.profiles
  add column if not exists show_friends_in_common boolean;
