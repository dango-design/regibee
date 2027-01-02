// What an event's invitation loads, for the website's page (/e/<slug>) and
// the phone app's invitation screen (through /api/app/data). Both show the
// same thing to the same person.
//
// Event pages are read with the service-role client, always filtered by the
// slug in the link (and a guest's token). The event tables have no access
// rules for the API roles, so the anon key can't list events or guests. The
// result holds only what the invitation shows: no owner, guest emails or
// account ids.

import { isSuspended } from "@/lib/suspensions-server";
import { splitEventFamilies } from "@/lib/household-split-server";
import { canManageGuests } from "@/lib/event-host-roles";
import { eventDesign, giftListsColor } from "@/lib/event-design";
import { waitingForInvitation } from "@/lib/event-sends";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { groupGiftsForEvent, listsOfViewer } from "@/lib/group-gifts-server";
import {
  eventHostIds,
  getEventForManager,
  getEventRegistries,
  getHostedByPeople,
  getGifteeFor,
  getGiftExchange,
  getGuestWishLists,
  guestAddressesFor,
  ownGuestToken,
  getInvitationUpdates,
  getSignupSheet,
  registrySlugFromLink,
  withGuestsLinkedLists,
  type EventRegistry,
} from "@/lib/events-server";
import { hidesAddressUntilSignup, signupRowsForGuest, withAddressFor } from "@/lib/signups";
import { storedAnswers, storedQuestions } from "@/lib/rsvp-questions";
import { familyLimit } from "@/lib/households";
import {
  eventHasPassed,
  exchangeKind,
  googleCalendarUrl,
  type EventDetails,
  type EventGuest,
} from "@/lib/events";
import { addressAudience } from "@/lib/exchange-addresses";
import { getViewer, getViewerRelation } from "@/lib/viewer";
import {
  isIn,
  isRequest,
  joinMode,
  privateDetailsHidden,
  seesFullAddress,
  rsvpClosedReason,
  spotsLeft,
  withPrivateDetailsFor,
} from "@/lib/event-rsvp-rules";
import { guestListGroups, invitationGuestList, seesFriendsGoing, seesGuestNames } from "@/lib/event-guest-list";
import { loadFriendsGoing } from "@/lib/friends-going-server";
import { loadInvitationComments } from "@/lib/event-comments-server";
import { loadEventAlbum } from "@/lib/event-photos-server";
import { dateIn, updateShowsTo, updatesForGuest } from "@/lib/event-updates";
import { countsAsOpen } from "@/lib/guest-opens";
import { recordGuestOpen, requestSource } from "@/lib/guest-opens-server";
import { isSupportAccount } from "@/lib/support";
import { after } from "next/server";
import { guestFollowsFor } from "@/lib/guest-follows";
import type {
  InvitationEvent,
  InvitationPageData,
  RsvpPerson,
  InvitationRegistry,
  RsvpWishlistData,
} from "@/lib/invitation-page-types";
import { findEventBySlug } from "@/lib/event-links";
import { reminderOf, savedIdeasFor, type SavedIdeasForPerson } from "@/lib/gift-idea-people-server";
import type { SavedIdeas } from "@/lib/gift-ideas";
import { publicIdFromPath } from "@/lib/profile-link";
import type { HostedByPerson } from "@/lib/shown-hosts";

/**
 * The event this link opens, also by a link from before it was renamed
 * (src/lib/event-links.ts), so its `slug` can differ from the one asked for.
 * Cached, so the page's metadata and the page share one read.
 */
export const getEventBySlug = cache(findEventBySlug);

/**
 * An invitation whose host is suspended shows only to its hosts, who still
 * manage the event. Everyone else gets the not-found page, like a deleted
 * event (see "Support actions" in .claude/rules/support-view.md).
 */
export const invitationHiddenFromViewer = cache(
  async (event: Pick<EventDetails, "id" | "owner_id">): Promise<boolean> => {
    if (!(await isSuspended(event.owner_id))) return false;
    const viewer = await getViewer();
    return !(viewer && (await eventHostIds(event)).includes(viewer.id));
  },
);

/** The fields of an event its invitation shows. */
function invitationEvent(event: EventDetails): InvitationEvent {
  return {
    event_type: event.event_type,
    title: event.title,
    hosted_by: event.hosted_by,
    event_date: event.event_date,
    start_time: event.start_time,
    end_time: event.end_time,
    time_zone: event.time_zone,
    location_name: event.location_name,
    location_address: event.location_address,
    location_place_id: event.location_place_id ?? null,
    message: event.message,
    image_url: event.image_url,
    rsvp_by: event.rsvp_by,
    gift_note: event.gift_note,
    theme_color: event.theme_color,
    video_url: event.video_url ?? null,
    cancelled_at: event.cancelled_at ?? null,
    cancel_note: event.cancel_note ?? null,
    header_pattern: event.header_pattern ?? null,
    title_font: event.title_font ?? null,
    design: event.design ?? null,
  };
}

/**
 * The viewer's own gift ideas for the people this event is for: the owners of
 * its linked lists, or, with no list, the people its "Hosted by" line links
 * to. Only people the invitation already names, so a reminder never gives
 * away whose list or event it is. Not for a list kept for a child, whose
 * gifts aren't for the parent.
 */
function ideasForEvent(
  saved: SavedIdeasForPerson[],
  registries: EventRegistry[],
  hostedBy: HostedByPerson[] | null,
): SavedIdeas[] {
  if (saved.length === 0) return [];
  const owners = new Set(registries.flatMap(({ owner }) => (owner?.name && !owner.forChild ? [owner.id] : [])));
  const hosts = new Set(
    (hostedBy ?? [])
      .flatMap((name) => name.people?.map((person) => person.href) ?? [name.href])
      .flatMap((href) => (href ? (publicIdFromPath(href.split("/").pop() ?? "") ?? []) : [])),
  );
  return saved
    .filter((person) => (registries.length > 0 ? owners.has(person.personId) : hosts.has(person.publicId)))
    .flatMap((person) => reminderOf(person) ?? []);
}

type InvitationGuest = Pick<
  EventGuest,
  | "id"
  | "name"
  | "unnamed"
  | "email"
  | "profile_id"
  | "requested_email"
  | "rsvp_status"
  | "requested_status"
  | "party_size"
  | "max_party_size"
  | "kids_count"
  | "household_id"
  | "is_kid"
  | "rsvp_note"
  | "token"
  | "in_exchange"
  | "wishlist_url"
  | "gift_ideas"
  | "shipping_address"
  | "giftee_id"
  | "answers"
  | "invited_at"
  | "save_the_date_at"
  | "responded_at"
  | "created_at"
  | "last_opened_at"
>;

/**
 * Everyone else in a guest's family, for their RSVP form. Only the people
 * the family added themselves come with an address: the one the family gave
 * them. Requests that the host declined aren't on it.
 */
async function familyOnForm(eventId: string, guest: Pick<EventGuest, "id" | "household_id">): Promise<RsvpPerson[]> {
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, unnamed, is_kid, rsvp_status, answers, added_by_guest, email, in_exchange, wishlist_url, gift_ideas, shipping_address")
    .eq("event_id", eventId)
    .eq("household_id", guest.household_id!)
    .neq("id", guest.id)
    .neq("rsvp_status", "declined")
    // In the host's order for the family (inFamilyOrder in src/lib/households.ts).
    .order("household_position", { ascending: true, nullsFirst: false })
    .order("created_at");
  return ((data || []) as (Pick<
    EventGuest,
    "id" | "name" | "unnamed" | "is_kid" | "rsvp_status" | "answers" | "added_by_guest" | "email" | "in_exchange" | "wishlist_url" | "gift_ideas" | "shipping_address"
  >)[]).map((p) => ({
    id: p.id,
    name: p.name,
    ...(p.unnamed ? { unnamed: true } : {}),
    ...(p.is_kid ? { kid: true } : {}),
    status: p.rsvp_status,
    answers: storedAnswers(p.answers),
    ...(p.added_by_guest ? { addedByFamily: true, email: p.email } : {}),
    inExchange: p.in_exchange,
    wishlistUrl: p.wishlist_url,
    giftIdeas: p.gift_ideas,
    shippingAddress: p.shipping_address,
  }));
}

/**
 * The invitation for the event with this slug, as the viewer sees it.
 * `linkToken` is the guest's own RSVP token from their link (`?g=`), or null
 * for the plain event link. Null when there's no such event.
 *
 * On the plain link, someone signed in who is on the guest list gets their
 * own invitation, as if they'd opened their own link: the row linked to their
 * account, or the one with their confirmed email (ownGuestToken). The address
 * stays the plain link, so copying it never shares their token. A tap on a
 * push opens the plain link too (ownInvitationPath in src/lib/push.ts).
 */
export async function loadInvitationPage(slug: string, linkToken: string | null): Promise<InvitationPageData | null> {
  const [event, viewer] = await Promise.all([getEventBySlug(slug), getViewer()]);
  if (!event || (await invitationHiddenFromViewer(event))) return null;
  // The viewer's own row, also read on a guest's link, so the form can tell
  // whether the guest on it is the viewer ("Not you?" makes no sense then).
  const ownTokenRead: Promise<string | null> = viewer
    ? ownGuestToken({ id: viewer.id, email: viewer.email_confirmed_at ? (viewer.email ?? null) : null }, event.id)
    : Promise.resolve(null);
  const token = linkToken ?? (await ownTokenRead);
  // A family saved the old way becomes a guest per person first (src/lib/household-split.ts).
  if (token) await splitEventFamilies(event.id);

  const guestRead: Promise<InvitationGuest | null> = token
    ? Promise.resolve(
        supabaseAdmin
          .from("event_guests")
          .select(
            "id, name, unnamed, email, profile_id, requested_email, rsvp_status, requested_status, party_size, max_party_size, kids_count, household_id, is_kid, rsvp_note, token, in_exchange, wishlist_url, gift_ideas, shipping_address, giftee_id, answers, invited_at, save_the_date_at, responded_at, created_at, last_opened_at",
          )
          .eq("event_id", event.id)
          .eq("token", token)
          .maybeSingle(),
      ).then(({ data }) => (data as InvitationGuest | null) ?? null)
    : Promise.resolve(null);
  // The linked lists the person looking manages: as the signed-in viewer, or
  // as the account with the guest's email. Their group gifts stay hidden from
  // them, and so do gifts bought on a synced Elfster wishlist. Both callers
  // pass the event's linked lists, so the first answer serves both.
  let ownLists: Promise<string[]> | null = null;
  const managedByViewer = (registryIds: string[]) =>
    (ownLists ??= guestRead.then((guest) =>
      viewer || guest?.email
        ? listsOfViewer(registryIds, { viewerId: viewer?.id ?? null, guestEmail: guest?.email ?? null })
        : [],
    ));

  // Whether the person looking hosts the event. Hosts see everyone's
  // wishlists, the guest list and the comments, like a guest on their link.
  // A co-host who can't manage the guests reads the comments but can't delete them.
  const hostAccess = viewer ? getEventForManager(event.id, viewer.id) : Promise.resolve(null);
  const hostCheck: Promise<boolean> = hostAccess.then(Boolean);

  const [registries, exchange, signupSheet, allUpdates, linkGuest, viewerIsHost, familyPeople, hostedBy, ownToken, saved] = await Promise.all([
    getEventRegistries(event.id, { withItems: true, managedByViewer, viewerId: viewer?.id }),
    getGiftExchange(event.id),
    getSignupSheet(event.id),
    // The host's messages and changes, for anyone with the link (#129).
    getInvitationUpdates(event.id),
    guestRead,
    hostCheck,
    // Everyone else in the guest's family, who they can answer for (src/lib/family-rsvp.ts).
    guestRead.then((g) => (g?.household_id ? familyOnForm(event.id, g) : [])),
    // The "Hosted by" line's links to hosts' profiles (src/lib/shown-hosts.ts).
    getHostedByPeople(event, viewer?.id ?? null),
    ownTokenRead,
    viewer ? savedIdeasFor(viewer.id) : [],
  ]);
  // Someone who asked to join has a link of their own, but isn't a guest
  // until a host approves them: they see their request and nothing a guest
  // sees. `guest` is the guest on the link only when they're in.
  const request = linkGuest && isRequest(linkGuest.rsvp_status) ? linkGuest : null;
  const guest = request ? null : linkGuest;
  // The family's limit, and what older app builds read: a family as one RSVP.
  const familySize = 1 + familyPeople.length;
  const isComing = (status: string) => ["yes", "maybe", "waitlist"].includes(status);
  const linkComing = Boolean(linkGuest && isComing(linkGuest.rsvp_status));
  const familyComing = familyPeople.filter((p) => isComing(p.status));
  const viewerIsIn = isIn({ isHost: viewerIsHost, guestStatus: linkGuest?.rsvp_status ?? null });
  // A change to the date, time or place shows only on the link of a guest
  // who answered before it, and an update the guest saw on an earlier visit
  // is folded away (updatesForGuest). On an event that asks people to join,
  // or hides its address, the updates are for people who are in. A request
  // never sees them.
  // A message to a narrower audience, or to one guest, shows only on the
  // links of the guests it's for. Who it was for stays on the server. A guest
  // looking at their own link has the invitation, whether or not the host
  // sent it, so a note to "No reply yet" reaches them.
  const updatesForAnyone = joinMode(event) !== "ask" && !event.hide_address;
  const viewing = guest ? { ...guest, first_opened_at: guest.created_at } : null;
  const updates =
    request || (!updatesForAnyone && !viewerIsIn)
      ? []
      : updatesForGuest(
          allUpdates.filter((u) => updateShowsTo(u, viewing)),
          guest,
        ).map(({ audience: _audience, guest_id: _guestId, guest_ids: _guestIds, ...update }) => update);

  // Group gifts started from this event, on a guest's own link only. Gifts
  // for lists the guest manages stay hidden, so their surprise holds.
  const groupGifts = guest
    ? await managedByViewer(registries.map((r) => r.id))
        .then((own) => groupGiftsForEvent(event.id, { hideRegistryIds: own }))
        .catch((err) => {
          console.error("[event] Failed to load group gifts:", err);
          return [];
        })
    : [];

  // Who this guest drew, once names are drawn. Only their own link shows it.
  const giftee = exchange?.drawn_at && guest ? await getGifteeFor(event.id, guest.giftee_id) : null;
  const gifteeWishlistSlug = giftee?.wishlistUrl ? registrySlugFromLink(giftee.wishlistUrl) : null;
  const gifteeWishlistHref = giftee?.wishlistUrl
    ? giftee.wishlistTitle && gifteeWishlistSlug && guest
      ? `/e/${event.slug}/gifts?g=${encodeURIComponent(guest.token)}&to=${encodeURIComponent(gifteeWishlistSlug)}`
      : giftee.wishlistUrl
    : null;

  // The guest opened their own link: their host sees "Opened" on the guest
  // list (src/lib/guest-opens.ts). Not when a host or the support team opens
  // it, not for a link preview, and not for someone still asking to join.
  // Recorded after the page is sent.
  if (guest) {
    const guestId = guest.id;
    const source = await requestSource();
    after(async () => {
      const [isHost, isSupport] = await Promise.all([hostCheck, viewer ? isSupportAccount(viewer.id) : false]);
      if (countsAsOpen({ hasGuest: true, isHost, isSupport, ...source })) await recordGuestOpen(guestId);
    });
  }

  // Who's coming, when the host shows it, and the comments. Names go to
  // hosts, and to guests on their own link unless the host waits for their
  // answer. Comments go to guests on their own link and hosts. Anyone else
  // on the plain link sees how many are going.
  const you = guest?.id ?? null;
  const [guestList, comments, album] = await Promise.all([
    event.show_guest_list || event.capacity
      ? Promise.all([
          supabaseAdmin
            .from("event_guests")
            .select("id, name, unnamed, household_id, email, profile_id, rsvp_status, party_size, invited_at, first_opened_at")
            .eq("event_id", event.id)
            .order("created_at")
            .then(({ data }) =>
              (
                (data || []) as {
                  id: string;
                  name: string;
                  unnamed: boolean | null;
                  household_id: string | null;
                  email: string | null;
                  profile_id: string | null;
                  rsvp_status: string;
                  party_size: number;
                  invited_at: string | null;
                  first_opened_at: string | null;
                }[]
              ).filter(
                (row) => !isRequest(row.rsvp_status),
              ),
            ),
          hostCheck,
        ]).then(async ([rows, isHost]) => {
          const showNames = seesGuestNames({
            isHost,
            guestStatus: guest?.rsvp_status ?? null,
            afterRsvp: Boolean(event.guest_list_after_rsvp),
          });
          // A signed-in viewer who sees the names can open the profile of each
          // guest who has an account they may be shown
          // (src/lib/guest-follow-rules.ts). The guests' emails and account
          // ids are read here and stay on the server.
          const follows =
            viewer && event.show_guest_list && showNames
              ? await guestFollowsFor(
                  viewer.id,
                  rows.filter((row) => row.id !== you),
                  "guest",
                )
              : null;
          return { rows, isHost, showNames, follows };
        })
      : null,
    hostAccess.then((host) =>
      loadInvitationComments(event, {
        guestId: guest?.id ?? null,
        guestStatus: guest?.rsvp_status ?? null,
        hostId: host && viewer ? viewer.id : null,
        readOnly: Boolean(host && !canManageGuests(host.role)),
        accountId: viewer?.id ?? null,
        guest: guest ? { email: guest.email ?? null, profile_id: guest.profile_id ?? null } : null,
      }),
    ),
    hostAccess.then((host) =>
      loadEventAlbum(event, {
        guestId: guest?.id ?? null,
        hostId: host && viewer ? viewer.id : null,
        readOnly: Boolean(host && !canManageGuests(host.role)),
        accountId: viewer?.id ?? null,
        guest: guest ? { email: guest.email ?? null, profile_id: guest.profile_id ?? null } : null,
      }),
    ),
  ]);
  const shownGuestList =
    guestList && event.show_guest_list
      ? invitationGuestList(guestList.rows, {
          you,
          showNames: guestList.showNames,
          groups: guestListGroups(event),
          afterRsvp: Boolean(guest) && Boolean(event.guest_list_after_rsvp),
          profiles: new Map([...(guestList.follows ?? [])].map(([id, follow]) => [id, follow.path])),
        })
      : null;
  // Which of a signed-in guest's friends are going, only where the guest list
  // names them. The guests' emails and account ids stay on the server.
  if (
    shownGuestList &&
    guestList &&
    viewer &&
    seesFriendsGoing({
      signedIn: true,
      guestStatus: guest?.rsvp_status ?? null,
      isHost: guestList.isHost,
      showGuestList: Boolean(event.show_guest_list),
      groups: guestListGroups(event),
      afterRsvp: Boolean(event.guest_list_after_rsvp),
      cancelled: Boolean(event.cancelled_at),
    })
  ) {
    const friends = await loadFriendsGoing(viewer.id, guestList.rows, guest?.id ?? null).catch((err) => {
      console.error("[event] Failed to load friends going:", err);
      return [];
    });
    if (friends.length > 0) shownGuestList.friendsGoing = friends;
  }
  const spots = guestList && event.capacity ? spotsLeft(event.capacity, guestList.rows) : null;

  // Everyone gives everyone: the event's guests and hosts see everyone's
  // wishlists. A signed-in guest can pick one of their own lists after they
  // RSVP. Private lists are left out, since nobody else can open them.
  const everyone = exchangeKind(exchange) === "everyone";
  const [isHost, guestLists, waiting, myLists] = everyone
    ? await Promise.all([
        hostCheck,
        // A list the host linked that belongs to a guest without a wishlist
        // is theirs, on their row and in their wishlist step.
        getGuestWishLists(event.id, guest?.id ?? null).then((lists) => withGuestsLinkedLists(lists, registries)),
        supabaseAdmin
          .from("event_guests")
          .select("id", { count: "exact", head: true })
          .eq("event_id", event.id)
          .eq("rsvp_status", "pending")
          .then(({ count }) => count ?? 0),
        viewer
          ? supabaseAdmin
              .from("registries")
              .select("id, title, slug")
              .eq("owner_id", viewer.id)
              .eq("is_private", false)
              .order("created_at", { ascending: false })
              .then(({ data }) => (data || []) as { id: string; title: string; slug: string }[])
          : [],
      ])
    : [false, [], 0, []];
  const showGuestLists = everyone && (Boolean(guest) || isHost);
  // Everyone gives everyone: each list the host linked shows whose it is,
  // like a guest's. Its owner sees their own name. Anyone else sees the
  // owner's name only when the list's own page shows it (on their profile,
  // and they haven't blocked the viewer), or else the names written on the
  // list. The owner's id and account name stay on the server.
  // Only the fields the invitation shows: not who linked the list.
  const invitationRegistries: InvitationRegistry[] = await Promise.all(
    registries.map(async ({ owner, id, title, slug, honoree, look, items, itemsLeft }) => {
      const list: InvitationRegistry = {
        id,
        title,
        slug,
        honoree,
        look,
        items: items?.map((item) => ({ id: item.id, title: item.title, image_url: item.image_url, price: item.price })),
        itemsLeft,
      };
      if (!everyone || !owner) return list;
      const isYours = viewer?.id === owner.id;
      const named = isYours
        ? owner.accountName
        : owner.name && !(await getViewerRelation(owner.id)).hidden
          ? owner.name
          : null;
      return { ...list, ownerName: named ?? list.honoree, isYours };
    }),
  );
  // The guest's own wishlist, for the step after their RSVP: the one they
  // added, or else their own list the host linked.
  const ownEntry = guestLists.find((entry) => entry.isYou) ?? null;
  const ownList = ownEntry?.registry ? myLists.find((list) => list.slug === ownEntry.registry!.slug) : undefined;
  const ownUrl = guest?.wishlist_url || ownEntry?.url || null;
  // A signed-in guest or host gets a Follow button beside each other guest
  // who has an account they may be shown (src/lib/guest-follow-rules.ts).
  // The guests' emails and account ids are read here and stay on the server.
  // The guest list above already looked everyone up when it shows names.
  const guestFollows =
    showGuestLists && viewer && guestLists.some((entry) => !entry.isYou)
      ? guestList?.follows ?? await supabaseAdmin
          .from("event_guests")
          .select("id, email, profile_id")
          .eq("event_id", event.id)
          .eq("in_exchange", true)
          .then(({ data }) =>
            guestFollowsFor(
              viewer.id,
              ((data || []) as { id: string; email: string | null; profile_id: string | null }[]).filter(
                (row) => row.id !== guest?.id,
              ),
              "guest",
            ),
          )
      : null;
  // Their row in everyone's wishlists opens their own page for that list.
  // Only a list their account owns: the owner's page hides what the list
  // hides from its owner, and a co-manager's shows everything.
  // The same goes for their other lists, like one they keep for their child.
  const ownMore = (ownEntry?.more ?? []).map((list) => ({
    ...list,
    ownListId: myLists.find((mine) => mine.slug === list.slug)?.id ?? null,
  }));
  // Mailed gifts: each guest's address, only where the host's rule lets this
  // viewer see it. Nobody without their own guest link sees any.
  const audience = addressAudience(exchange);
  const addresses =
    showGuestLists && exchange?.mailed
      ? await guestAddressesFor(
          event.id,
          guest ? { id: guest.id, in_exchange: guest.in_exchange } : null,
          audience,
          guestLists,
        )
      : new Map<string, string>();
  const wishLists = guestLists.map((entry) => ({
    ...entry,
    ...(addresses.has(entry.guestId) ? { shippingAddress: addresses.get(entry.guestId) } : {}),
    ...(ownList && entry === ownEntry ? { ownListId: ownList.id } : {}),
    ...(entry === ownEntry && ownMore.length > 0 ? { more: ownMore } : {}),
    ...(guestFollows?.has(entry.guestId) ? { follow: guestFollows.get(entry.guestId) } : {}),
  }));
  const wishlist: RsvpWishlistData | null = everyone
    ? {
        current: ownUrl
          ? { url: ownUrl, title: ownEntry?.registry?.title ?? null, ownListId: ownList?.id ?? null }
          : null,
        giftIdeas: guest?.gift_ideas ?? null,
        more: ownMore.flatMap(({ id, title, ownListId }) => (id ? [{ id, title, ownListId }] : [])),
        account: viewer ? { lists: myLists.map(({ id, title }) => ({ id, title })) } : null,
        // The accent, or the cover's color while the invitation has a colored cover.
        themeColor: giftListsColor(eventDesign(event.design), event.theme_color, event.image_url),
      }
    : null;
  // The event's own time zone could be a day behind UTC, so it counts as over
  // only once yesterday in UTC is past it. Sign-up days work the same way.
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const signupRows = signupSheet ? signupRowsForGuest(signupSheet, guest?.id ?? null, yesterday) : [];
  // A meal train's drop-off address shows only to guests who signed up for a day.
  const signedUp = signupRows.some((row) => row.mine);
  const forSignup = withAddressFor(event, signedUp);
  const addressHidden = forSignup !== event && Boolean(event.location_name || event.location_address);
  // The host can hide the full address and the link for joining online. They're
  // taken out here, so they never leave the server.
  const seesAddress = seesFullAddress(event, { isHost: viewerIsHost, guestStatus: linkGuest?.rsvp_status ?? null });
  const shown = withPrivateDetailsFor(forSignup, seesAddress);
  const detailsHidden = privateDetailsHidden(forSignup, seesAddress);
  // Answering is all it takes for an invited guest, or for anyone when the link is open to all.
  const addressAfterRsvp = linkGuest ? !request : joinMode(event) === "open";
  const mealTrain = hidesAddressUntilSignup(event.event_type);
  // Once it's over or called off, there's nothing to buy for.
  const over = Boolean(event.cancelled_at) || Boolean(event.event_date && event.event_date < yesterday);
  const savedIdeas = over ? [] : ideasForEvent(saved, registries, hostedBy);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const eventUrl = `${siteUrl}/e/${event.slug}`;
  // The .ics file has no guest, so it never has a meal train's address.
  const google = googleCalendarUrl(shown, eventUrl);

  return {
    slug: event.slug,
    event: { ...invitationEvent(shown), ...(hostedBy && { hosted_by_people: hostedBy }) },
    registries: invitationRegistries,
    ...(savedIdeas.length > 0 ? { savedIdeas } : {}),
    exchange: exchange
      ? {
          kind: exchange.kind,
          budget: exchange.budget,
          draw_by: exchange.draw_by,
          mailed: exchange.mailed,
          drawn_at: exchange.drawn_at,
          ...(everyone && exchange.mailed ? { address_audience: audience } : {}),
        }
      : null,
    wishLists: showGuestLists ? { lists: wishLists, waitingCount: waiting } : null,
    guestToken: linkGuest?.token ?? null,
    staleToken: Boolean(linkToken) && !linkGuest,
    viewerIsHost,
    // A guest's own calendar file has what they may see, like a hidden address.
    calendar: google
      ? { google, ics: `/e/${event.slug}/calendar${guest ? `?g=${encodeURIComponent(guest.token)}` : ""}` }
      : null,
    signup: signupSheet
      ? { title: signupSheet.sheet.title, note: signupSheet.sheet.note, rows: signupRows, mealTrain }
      : null,
    addressHidden,
    detailsHidden,
    addressAfterRsvp,
    updates,
    santa:
      giftee && exchange
        ? { giftee, budget: exchange.budget, mailed: exchange.mailed, wishlistHref: gifteeWishlistHref }
        : null,
    rsvp: {
      guest: linkGuest
        ? {
            id: linkGuest.id,
            name: linkGuest.name,
            ...(linkGuest.unnamed ? { unnamed: true } : {}),
            email: linkGuest.email,
            ...(linkGuest.profile_id ? { emailFromAccount: true } : {}),
            ...(ownToken && linkGuest.token === ownToken ? { yours: true } : {}),
            requestedEmail: linkGuest.requested_email ?? null,
            status: linkGuest.rsvp_status,
            // A request shows the answer it asked with.
            ...(request ? { requestedStatus: linkGuest.requested_status === "maybe" ? "maybe" : "yes" } : {}),
            note: linkGuest.rsvp_note,
            inExchange: linkGuest.in_exchange,
            wishlistUrl: linkGuest.wishlist_url,
            giftIdeas: linkGuest.gift_ideas,
            shippingAddress: linkGuest.shipping_address,
            answers: storedAnswers(linkGuest.answers),
            ...(linkGuest.is_kid ? { kid: true } : {}),
            family: request ? [] : familyPeople,
            // What older app builds read: the family as one RSVP.
            partySize: Math.max(Number(linkComing) + familyComing.length, 1),
            kidsCount: Number(linkComing && Boolean(linkGuest.is_kid)) + familyComing.filter((p) => p.kid).length,
            ...(familySize >= 2 && !request
              ? {
                  members: [
                    { id: linkGuest.id, name: linkGuest.name, ...(linkGuest.is_kid ? { kid: true } : {}), going: linkComing },
                    ...familyPeople.map((p) => ({
                      id: p.id,
                      name: p.name,
                      ...(p.kid ? { kid: true } : {}),
                      ...(p.status !== "pending" ? { going: ["yes", "maybe", "waitlist"].includes(p.status) } : {}),
                    })),
                  ],
                }
              : {}),
            party: [],
            hasEmail: Boolean(linkGuest.email),
          }
        : null,
      waitingForInvitation: Boolean(guest) && waitingForInvitation(guest!),
      openRsvp: event.open_rsvp && !(exchange?.drawn_at && exchange.mailed),
      askToJoin: joinMode(event) === "ask",
      // The form can post a public message to the comments with the RSVP.
      // Not for someone asking to join, who posts once a host lets them in.
      publicMessage:
        Boolean(event.allow_comments) && !event.cancelled_at && !request && (Boolean(guest) || joinMode(event) !== "ask"),
      // How many people the guest's family can grow to (src/lib/households.ts).
      // Older app builds read it as how many one RSVP can count.
      maxPartySize: familyLimit(event.max_party_size, linkGuest?.max_party_size, familySize),
      askKids: event.ask_kids,
      exchange: exchange
        ? {
            kind: exchangeKind(exchange),
            mailed: exchange.mailed,
            drawn: Boolean(exchange.drawn_at),
            ...(everyone && exchange.mailed ? { addresses: audience } : {}),
          }
        : null,
      wishlist,
      passed: eventHasPassed(event, yesterday),
      signup: signupSheet ? { title: signupSheet.sheet.title, rows: signupRows } : null,
      mealTrain,
      questions: storedQuestions(event.rsvp_questions),
      closed: (() => {
        const reason = rsvpClosedReason(event, dateIn(event.time_zone), false);
        return reason === "passed" ? null : reason;
      })(),
      spotsLeft: spots,
    },
    groupGifts,
    guestList: shownGuestList,
    comments,
    album,
  };
}
