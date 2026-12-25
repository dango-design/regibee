// What the Following tab and the Account page show
// (src/app/(protected)/dashboard/(tabs)/following/page.tsx and
// src/app/(protected)/dashboard/account/page.tsx). The website's pages and
// the phone app (src/app/api/app/data) both load them here.

import { getSavedAddress } from "@/lib/address-requests-server";
import { countFollowRequests, listFollowingFeed, listFollows } from "@/lib/follows";
import { showsFriendsInCommon } from "@/lib/friends-in-common";
import { loadFriendsPosts } from "@/lib/friends-feed-server";
import { loadFollowRequests } from "@/lib/home-feed-server";
import { parseGiftEmails } from "./gift-emails";
import { accountEmail, type AccountEmail } from "./account-email";
import { listUpcomingBirthdays } from "@/lib/birthdays-server";
import { listRegistriesSharedWithViewer } from "@/lib/groups-server";
import { cleanPublicNote, parseGiftProfile } from "@/lib/gift-profile";
import { profilePath } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { listLook } from "@/lib/list-look";
import { listNextEventsTogether } from "@/lib/shared-events-server";
import { orderProfileLists } from "@/lib/list-order";
import { getViewer } from "@/lib/viewer";
import { viewerToday } from "@/lib/viewer-today";
import { getSupportViewer } from "@/lib/support";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createClient } from "@/utils/supabase/server";
import type { AccountPageData, AccountRegistry, FollowingTabData } from "@/lib/people-page-types";

export type * from "@/lib/people-page-types";

/** The Following tab. Null for guests and people who aren't signed in. */
export async function loadFollowingTab(): Promise<FollowingTabData | null> {
  // Only real accounts can follow people.
  const user = await getViewer();
  if (!user) return null;

  const today = await viewerToday();
  // An email counts for group membership and invitations only once it's confirmed.
  const account = { id: user.id, email: user.email_confirmed_at ? (user.email ?? null) : null };
  const [feed, shared, birthdays, followRequests, followRequestCount, { data: profile }] = await Promise.all([
    listFollowingFeed(user.id).then(async ({ people, registries, feedLists, friends, friendAccounts }) => {
      const [posts, eventsTogether] = await Promise.all([
        loadFriendsPosts(feedLists, friends),
        listNextEventsTogether(account, friendAccounts, today),
      ]);
      return { people, registries, posts, eventsTogether };
    }),
    listRegistriesSharedWithViewer(account),
    listUpcomingBirthdays(user.id, today),
    loadFollowRequests(user.id),
    countFollowRequests(user.id),
    supabaseAdmin.from("profiles").select("public_id, full_name").eq("id", user.id).maybeSingle(),
  ]);
  return {
    ...feed,
    shared,
    birthdays,
    followRequests,
    followRequestCount,
    profilePath: profile ? profilePath(profile) : undefined,
    today,
  };
}

/** The Account page. Null for guests and people who aren't signed in. */
export async function loadAccountPage(): Promise<AccountPageData | null> {
  // Only real accounts have a profile.
  const [supabase, user] = await Promise.all([createClient(), getViewer()]);
  if (!user) return null;
  // getViewer asks Supabase's auth server, so this is the address as it is
  // now, not the one in the session's token.
  return buildAccountPage(supabase, user.id, accountEmail(user));
}

/**
 * Someone's Account page as they see it, for the support team
 * (/support/users/[userId]/settings). Read with the service-role client,
 * since the support account's own session can't read their profile. Null
 * for anyone not on the support team, and for an account with no profile.
 * See "Support view" in CLAUDE.md.
 */
export async function loadAccountPageForSupport(userId: string): Promise<AccountPageData | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (!profile) return null;
  const { data: account } = await supabaseAdmin.auth.admin.getUserById(userId);
  return buildAccountPage(supabaseAdmin, userId, account.user ? accountEmail(account.user) : undefined);
}

/** The Account page for one account, with a client allowed to read its profile and lists. */
async function buildAccountPage(
  supabase: Awaited<ReturnType<typeof createClient>> | typeof supabaseAdmin,
  userId: string,
  email: AccountEmail | undefined,
): Promise<AccountPageData> {
  const user = { id: userId };
  const [{ data: profile }, { data: registries }, follows, giftRow, noteRow] = await Promise.all([
    supabase
      .from("profiles")
      .select("public_id, full_name, avatar_url, discoverable, findable_by_email, email_follow_requests")
      .eq("id", user.id)
      .single(),
    supabase
      .from("registries")
      .select(
        "id, slug, title, event_date, is_public, is_private, listed_on_profile, profile_audience, registry_type, event_type, photo_url, settings",
      )
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    listFollows(user.id),
    // Separate, so the page still works before
    // 20261112062844_gift_profiles_and_birthday_reminders.sql has run. Until
    // then this errors, which counts as an empty profile with emails on.
    supabase.from("profiles").select("gift_profile, email_birthday_reminders").eq("id", user.id).maybeSingle(),
    // Separate too. It errors until 20261124084611_profile_public_note.sql
    // has run, which counts as no note.
    supabase.from("profiles").select("public_note").eq("id", user.id).maybeSingle(),
  ]);
  // Separate too: it errors until 20261127205241_email_settings_and_new_emails.sql
  // has run, which counts as one email per gift.
  // So does the profile's order of lists, until 20261128085244_list_order.sql
  // has run, which counts as no order. And so does the friends in common
  // setting, until 20261214023336_friends_in_common.sql has run: it's left out.
  // Whether it has a password errors until 20261218214609_account_has_password.sql
  // has run, and then the Password section is left out. Only the service role may ask.
  // So does the weekly planning email's switch, until
  // 20261223064756_plan_helpers_and_weekly_email.sql has run: it's left out.
  const [{ data: giftEmailsRow }, orderRow, commonRow, shippingAddress, passwordRow, planEmailsRow] = await Promise.all([
    supabase.from("profiles").select("gift_emails").eq("id", user.id).maybeSingle(),
    supabase.from("profiles").select("profile_list_order").eq("id", user.id).maybeSingle(),
    supabase.from("profiles").select("show_friends_in_common").eq("id", user.id).maybeSingle(),
    getSavedAddress(user.id),
    supabaseAdmin.rpc("account_has_password", { p_user_id: user.id }),
    supabase.from("profiles").select("plan_emails").eq("id", user.id).maybeSingle(),
  ]);
  const gift = giftRow.error ? null : giftRow.data;
  const profileOrder = orderRow.error ? null : ((orderRow.data?.profile_list_order as string[] | null) ?? null);

  // In the order their profile shows them (src/lib/list-order.ts).
  const today = await viewerToday();
  const accountRegistries: AccountRegistry[] = orderProfileLists(registries || [], profileOrder, today).map(
    ({ settings, photo_url, slug: _slug, event_date: _date, ...registry }) => ({
      ...registry,
      look: listLook({ ...registry, settings, photo_url }),
      has_shipping_address: Boolean(settings?.shipping_address),
    }),
  );

  return {
    profile: {
      public_id: profile?.public_id ?? "",
      full_name: profile?.full_name ?? null,
      avatar_url: profile ? profilePhotoUrl(profile) : null,
      discoverable: profile?.discoverable ?? false,
      findable_by_email: profile?.findable_by_email ?? false,
      email_follow_requests: profile?.email_follow_requests ?? true,
      show_friends_in_common: commonRow.error
        ? undefined
        : showsFriendsInCommon(commonRow.data?.show_friends_in_common as boolean | null | undefined),
      public_note: cleanPublicNote(noteRow.error ? null : noteRow.data?.public_note),
    },
    registries: accountRegistries,
    follows,
    giftProfile: parseGiftProfile(gift?.gift_profile),
    birthdayEmails: gift?.email_birthday_reminders ?? true,
    giftEmails: parseGiftEmails(giftEmailsRow?.gift_emails),
    planEmails: planEmailsRow.error ? undefined : planEmailsRow.data?.plan_emails !== false,
    shippingAddress,
    email,
    hasPassword: passwordRow.error ? undefined : Boolean(passwordRow.data),
  };
}
