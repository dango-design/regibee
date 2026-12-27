// What a profile shows its viewer, for the website's page (/u/<profile>) and
// the phone app's profile screen (through /api/app/data). Both show the same
// thing to the same person.
//
// Every choice about who sees what is made here: the lists (profileAudience),
// the gift profile (visibleGiftProfile), and a person who blocked the viewer,
// whose profile isn't found. The result holds only what the viewer may see.
// It never holds the person's email or account id, the lists' ids or who
// else a list is for. Anyone can call it, signed in or not, like the page.

import { isSuspended } from "@/lib/suspensions-server";
import { cache } from "react";
import { loadFriendsInCommon } from "@/lib/friends-in-common-server";
import { giftsBetween, type GiftsBetween } from "@/lib/gift-history";
import { historyViewer, loadGiftHistory } from "@/lib/gift-history-server";
import { reminderOf, savedIdeasFor } from "@/lib/gift-idea-people-server";
import { cleanPublicNote, parseGiftProfile, visibleGiftProfile } from "@/lib/gift-profile";
import { sharedRegistrySlugsFrom } from "@/lib/groups-server";
import { profileAudience, profileViewer, seesOnProfile } from "@/lib/list-access";
import { headerChoice, profileHeader } from "@/lib/list-headers";
import { orderProfileLists } from "@/lib/list-order";
import { profilePath, publicIdFromPath } from "@/lib/profile-link";
import type { ProfilePageData } from "@/lib/profile-page-types";
import { profilePhotoUrl } from "@/lib/profile-photos";
import {
  LISTED_REGISTRY_COLUMNS,
  PROFILE_AUDIENCE_COLUMNS,
  listedFor,
  type ListedRegistry,
  type ProfileAudienceRow,
} from "@/lib/registry-listing";
import { listSharedEvents } from "@/lib/shared-events-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer, getViewerRelation, giftProfileViewer } from "@/lib/viewer";
import { viewerToday } from "@/lib/viewer-today";

type Profile = { id: string; public_id: string; full_name: string | null; avatar_url: string | null };
/** The profile, and its account's email once confirmed. The email is for matching guest rows and stays on the server. */
type FoundProfile = Profile & { confirmedEmail: string | null };

// Old links used usernames, which had this format (see 011_public_profiles.sql).
const OLD_USERNAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

// `profiles` is only readable by its owner, so this reads with the service-role
// client, always filtered by the id in the URL. The id is random, so a profile
// is only reachable by people who were given its link or found it in search.
// Links from before usernames were removed are looked up by username, and the
// page redirects them to the current link. Cached, since the page's metadata
// reads it too.
export const findProfile = cache(async (segment: string): Promise<FoundProfile | null> => {
  const value = segment.toLowerCase();
  const columns = "id, public_id, full_name, avatar_url";

  let profile: Profile | null = null;
  const publicId = publicIdFromPath(value);
  if (publicId) {
    const { data } = await supabaseAdmin.from("profiles").select(columns).eq("public_id", publicId).maybeSingle();
    profile = data as Profile | null;
  }
  if (!profile && OLD_USERNAME_PATTERN.test(value)) {
    const { data } = await supabaseAdmin.from("profiles").select(columns).eq("username", value).maybeSingle();
    profile = data as Profile | null;
  }
  if (!profile) return null;

  // Guests have profile rows too, from the anonymous sessions created when
  // someone reserves a gift. They don't get a profile page.
  const { data: account } = await supabaseAdmin.auth.admin.getUserById(profile.id);
  if (!account?.user || account.user.is_anonymous) return null;
  // A suspended account's profile shows to nobody (see "Support actions" in
  // .claude/rules/support-view.md).
  if (await isSuspended(profile.id)) return null;

  return { ...profile, confirmedEmail: account.user.email_confirmed_at ? (account.user.email ?? null) : null };
});

/**
 * The band they picked, or null. Separate from findProfile: it errors until
 * 20261212054712_profile_header.sql has run, which counts as no choice.
 */
export const savedProfileHeader = cache(async (profileId: string): Promise<unknown> => {
  const { data, error } = await supabaseAdmin.from("profiles").select("profile_header").eq("id", profileId).maybeSingle();
  return error ? null : (data?.profile_header ?? null);
});

/**
 * The profile behind a link, as this viewer sees it. `segment` is the part of
 * the link after /u/. Null when there's no such profile, or its owner
 * blocked the viewer.
 */
export async function loadProfilePage(segment: string): Promise<ProfilePageData | null> {
  const profile = await findProfile(segment);
  if (!profile) return null;

  // Someone this person blocked doesn't see their profile while signed in.
  const relation = await getViewerRelation(profile.id);
  const { state: followState, isOwner: isOwnProfile, hidden } = relation;
  if (hidden) return null;

  // The owner chooses who sees each list here: friends, followers or everyone
  // (profileAudience). A list also shows to people in a group the owner
  // shared it with (by a confirmed email), whatever that choice is. Someone
  // who blocked the owner doesn't get the group's lists.
  const viewerKind = profileViewer({
    isOwner: isOwnProfile,
    follows: followState === "approved",
    followedBack: relation.followsYou,
  });
  // The signed-in viewer, for the group's lists and the events they share
  // with this person. Neither is for the owner or for someone who blocked them.
  const viewer = isOwnProfile || followState === "blocked" ? null : await getViewer();
  const today = await viewerToday();
  const [{ data: listed }, sharedSlugs, giftRow, noteRow, sharedEvents, orderRow, savedHeader, friendsInCommon, saved, between] = await Promise.all([
    supabaseAdmin
      .from("registries")
      .select(`id, ${LISTED_REGISTRY_COLUMNS}, ${PROFILE_AUDIENCE_COLUMNS}`)
      .eq("owner_id", profile.id)
      .eq("listed_on_profile", true),
    viewer
      ? sharedRegistrySlugsFrom(profile.id, { id: viewer.id, email: viewer.email_confirmed_at ? viewer.email : null })
      : Promise.resolve(new Set<string>()),
    // Separate from findProfile, so the page still works before
    // 20261112062844_gift_profiles_and_birthday_reminders.sql has run.
    supabaseAdmin.from("profiles").select("gift_profile").eq("id", profile.id).maybeSingle(),
    // Separate too. It errors until 20261124084611_profile_public_note.sql
    // has run, which counts as no note.
    supabaseAdmin.from("profiles").select("public_note").eq("id", profile.id).maybeSingle(),
    viewer
      ? listSharedEvents(
          { id: viewer.id, email: viewer.email_confirmed_at ? (viewer.email ?? null) : null },
          { id: profile.id, email: profile.confirmedEmail },
          today,
        )
      : Promise.resolve([]),
    // The order the owner chose. Separate too: it errors until
    // 20261128085244_list_order.sql has run, which counts as no order.
    supabaseAdmin.from("profiles").select("profile_list_order").eq("id", profile.id).maybeSingle(),
    savedProfileHeader(profile.id),
    // Only a friend sees who else is friends with both of them.
    viewer && viewerKind === "friend" ? loadFriendsInCommon(viewer.id, profile.id) : Promise.resolve([]),
    // The viewer's own, never the person's. `viewer` is null on your own profile.
    viewer ? savedIdeasFor(viewer.id) : Promise.resolve([]),
    // Also the viewer's own. An extra, so the profile still opens without it.
    viewer ? readGiftsBetween(historyViewer(viewer), profile.public_id) : Promise.resolve(null),
  ]);
  const savedIdeas = reminderOf(saved.find((person) => person.personId === profile.id));
  // The person chooses who sees their birthday, their sizes, and their likes
  // and dislikes (src/lib/gift-profile.ts). The parts this viewer may not see
  // never leave the server.
  const giftProfile = visibleGiftProfile(
    parseGiftProfile(giftRow.error ? null : giftRow.data?.gift_profile),
    giftProfileViewer(relation),
  );
  // The public note is for everyone who opens the profile.
  const publicNote = cleanPublicNote(noteRow.error ? null : noteRow.data?.public_note);
  // In the owner's order (src/lib/list-order.ts), or soonest first. The id
  // and the audience columns are only for choosing and ordering; they aren't
  // sent on.
  const visible = ((listed || []) as unknown as (ListedRegistry & ProfileAudienceRow & { id: string })[]).filter(
    (registry) => seesOnProfile(profileAudience(registry), viewerKind) || sharedSlugs.has(registry.slug),
  );
  const order = orderRow.error ? null : ((orderRow.data?.profile_list_order as string[] | null) ?? null);
  const registries: ListedRegistry[] = orderProfileLists(visible, order, today).map(
    ({ id: _id, is_private, listed_on_profile, profile_audience, ...registry }) => {
      const audience = profileAudience({ ...registry, is_private, listed_on_profile, profile_audience });
      return { ...registry, listed_for: listedFor(audience, !seesOnProfile(audience, viewerKind)) };
    },
  );

  const header = profileHeader(headerChoice({ header: savedHeader }), profile.public_id);
  return {
    path: profilePath(profile),
    publicId: profile.public_id,
    fullName: profile.full_name,
    photoUrl: profilePhotoUrl(profile),
    header: { color: header.color.id, pattern: header.pattern.id },
    publicNote,
    registries,
    sharedEvents,
    friendsInCommon,
    giftProfile,
    ...(savedIdeas ? { savedIdeas } : {}),
    ...(between ? { giftsBetween: between } : {}),
    isOwnProfile,
    relation: { state: followState, followsYou: relation.followsYou },
    today,
  };
}

async function readGiftsBetween(viewer: ReturnType<typeof historyViewer>, publicId: string): Promise<GiftsBetween | null> {
  try {
    return giftsBetween(await loadGiftHistory(viewer.id, viewer.email), publicId);
  } catch (error) {
    console.error("[profile] Failed to read the gift history:", error);
    return null;
  }
}
