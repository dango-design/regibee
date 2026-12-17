"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { copyGuestTags, getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { guestsWithTag } from "@/lib/guest-tags";
import { eventImageUrlPrefix } from "@/lib/event-images";
import { normalizeThemeColor } from "@/lib/event-colors";
import { noEmailsMessage, reserveEmails, settleEmails, takenAllowance, visitorEmailAllowance } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import {
  eventHostIds,
  canManageRegistry,
  getEventForEditor,
  getEventForGuestManager,
  getEventForManager,
  guestsHostCanChange,
  getEventGuests,
  getEventHosts,
  getEventRegistries,
  getExchangeExclusions,
  getGiftExchange,
  getGuestMoreListIds,
  getSignupSheet,
  registrySlugFromLink,
  resolveRegistryLink,
} from "@/lib/events-server";
import { copySignupSheet, insertSignupSheet } from "@/lib/signups-server";
import { track } from "@/lib/analytics-server";
import { reminderFromInvitation, sendAudience } from "@/lib/event-sends";
import { latestSendContent, sendRightAway } from "@/lib/event-sends-server";
import {
  MAX_CLAIM_NOTE_LENGTH,
  claimsByGuest,
  describeClaim,
  formatSlotDate,
  hidesAddressUntilSignup,
  rowsForDays,
  signupRowsForGuest,
  type GuestClaim,
} from "@/lib/signups";
import {
  eventHasPassed,
  exchangeKind,
  formatEventDate,
  formatEventTime,
  isEmail,
  isEventType,
  isExchangeKind,
  isTimeZone,
  MAX_GIFT_NOTE_LENGTH,
  MAX_GUESTS_PER_EVENT,
  MAX_MORE_LISTS,
  MAX_PARTY_SIZE_LIMIT,
  MIN_EXCHANGE_PARTICIPANTS,
  summarizeRsvps,
  type EventDetails,
  type EventGuest,
  type ExchangeKind,
  type GiftExchange,
  type ParsedGuest,
  type RsvpStatus,
} from "@/lib/events";
import { isAddressAudience, type AddressAudience } from "@/lib/exchange-addresses";
import { drawNames, orderedPair, type Pair } from "@/lib/gift-exchange";
import {
  admitFamily,
  admitRsvp,
  approvedStatus,
  cleanVideoUrl,
  isJoinMode,
  isRequest,
  joinMode,
  joinModeColumns,
  readCapacity,
  rsvpClosedReason,
  waitlistToAdmit,
} from "@/lib/event-rsvp-rules";
import { readEventDesign, readEventPattern, readTitleFont } from "@/lib/event-design";
import { parseDropTarget } from "@/lib/manual-order";
import { MAX_GUEST_ORDER, moveFamilyInOrder, orderGuests } from "@/lib/guest-order";
import { cleanPhone } from "@/lib/text-invites";
import { dateIn, emailedGuestIds } from "@/lib/event-updates";
import { PLAN_PARTS, dateMover, readPlanOptions, yearLater, type PlanAgainOptions, type PlanPart } from "@/lib/plan-again";
import {
  cleanComment,
  cleanGuestListGroups,
  commentAnswer,
  groupsFromShows,
  isGuestListShows,
  legacyGuestListShows,
} from "@/lib/event-guest-list";
import { postRsvpComment } from "@/lib/event-comments-server";
import { emailStopped, withStopped } from "@/lib/email-bounces";
import { cleanPlaceId } from "@/lib/place-search";
import { applyEventHolds, applyEventHoldsForEvent } from "@/lib/event-holds-server";
import { isUuid } from "@/lib/extension";
import { newGuestIds, newHouseholdIds, newPeople, personKey, type GroupMember, type Person } from "@/lib/groups";
import {
  MAX_FAMILY,
  cleanHouseholdName,
  cleanPersonName,
  defaultHouseholdName,
  familyLimit,
  familyOf,
  familyPositions,
  householdKey,
  parseHouseholdName,
  planCombine,
  type MemberInput,
} from "@/lib/households";
import { legacyEntries, planFamilyRsvp, type FamilyEntry, type FamilyPlan, type PlannedPerson } from "@/lib/family-rsvp";
import { splitEventFamilies } from "@/lib/household-split-server";
import { addPeopleToGroup, createGroupFor, getGroupForOwner, getGroupMembers, listGroupEvents } from "@/lib/groups-server";
import { listFollowedAccounts } from "@/lib/follows";
import { displayName } from "@/lib/profile-link";
import { getSessionUser } from "@/lib/viewer";
import {
  confirmRsvpToGuest,
  joinRequestHeadline,
  emailChangeHeadline,
  notifyHostsOfEmailChange,
  notifyHostOfRsvp,
  notifyHostsOfJoinRequest,
  notifyJoinApproved,
  notifyJoinDeclined,
  notifyWaitlistAdmitted,
  rsvpHeadline,
  sendEventCancelledEmails,
  sendEventChangeEmails,
  stillEmailed,
} from "@/lib/email";
import { rsvpPushBody } from "@/lib/push";
import { sendPush } from "@/lib/push-server";
import {
  DEFAULT_CHANGE_AUDIENCE,
  cancellationRecipients,
  changeAudienceCounts,
  changeAudienceStopped,
  changeNotice,
  changeRecipients,
  changeSummary,
  changedParts,
  cleanReminderNote,
  familyEmails,
  isChangeAudience,
  readWhenAndWhere,
  remindableGuests,
  someoneHasInvitation,
  type ChangeAudience,
  type PendingChange,
} from "@/lib/event-updates";
import {
  answerLines,
  cleanQuestions,
  defaultQuestions,
  isNamesQuestion,
  readAnswers,
  storedAnswers,
  storedQuestions,
  type RsvpAnswers,
} from "@/lib/rsvp-questions";
import {
  notifyGiverOfWishlist,
  notifyRegistryLinked,
  sendCoHostInvite,
  sendEventHandedOff,
  sendExchangeAssignments,
  sendListMade,
  sendListRequest,
} from "@/lib/event-email";
import {
  giftPlansFor,
  isOccasionId,
  listTitleFor,
  nameLabelFor,
  occasionFor,
  type Audience,
  type GiftPlan,
} from "@/lib/occasions";
import { findEventBySlug, slugForTitle } from "@/lib/event-links";
import { EVENT_LINK, linkSlug } from "@/lib/link-names";
import { findListBySlug } from "@/lib/list-links";
import type { PhotoAsk } from "@/lib/photo-ask";
import { photoAskFor } from "@/lib/photo-ask-server";
import { DEFAULT_LIST_VISIBILITY } from "@/lib/list-access";
import { insertRegistry } from "@/lib/registry-create";
import { keepOnlyHosts, readShownHosts, shownHostsColumns, shownHostsProblem, type ShownHost } from "@/lib/shown-hosts";
import {
  NOT_YOUR_GUEST_ERROR,
  canAddGuests,
  canEditEvent,
  canHandOffTo,
  canManageGuests,
  isCoHostRole,
  readCoHostRole,
  roleError,
  weakerRoles,
  type CoHostRole,
} from "@/lib/event-host-roles";
import { canAskForEmailChange, emailChangeProblem, readRequestedEmail } from "@/lib/guest-email-change";

type Result<T = object> = ({ error: null } & T) | { error: string };

// ── Access ───────────────────────────────────────────────────

/**
 * The signed-in account and the event, when they host it. Every action that
 * changes an event goes through here. By default it's for hosts who can edit
 * the event (src/lib/event-host-roles.ts). Pass "guests" for what a co-host
 * who manages guests may do, and "add" for what one who adds guests may do,
 * such as adding them. For changing guests, use requireGuestChange, which
 * also checks whose they are. Pass "view" only for what a view-only co-host
 * may do: leaving the event.
 */
async function requireEventManager(eventId: string, need: "edit" | "guests" | "add" | "view" = "edit") {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  const allowed =
    need === "view" ||
    (need === "add" ? canAddGuests(found.role) : need === "guests" ? canManageGuests(found.role) : canEditEvent(found.role));
  if (!allowed) return { error: roleError(found.role) } as const;
  return { error: null, user, ...found } as const;
}

/**
 * The same, for changing these guests: a co-host who can only add guests may
 * change the ones they added, with their families (changeableGuestIds in
 * src/lib/event-host-roles.ts).
 */
async function requireGuestChange(eventId: string, guestIds: string[]) {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return access;
  const canChange = await guestsHostCanChange(eventId, access.role, access.user.id);
  if (!guestIds.every(canChange)) return { error: NOT_YOUR_GUEST_ERROR } as const;
  return access;
}

function revalidateEvent(event: Pick<EventDetails, "id" | "slug">) {
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/events/${event.id}`);
  revalidatePath(`/e/${event.slug}`);
}

/**
 * A new guest row. The account link comes along only when there is one, for
 * someone invited from a follow (src/lib/guest-emails.ts), so the email
 * stays private on the copy too. `invitedBy` is the host adding them: a
 * co-host who can only add guests may change the ones they added.
 */
function guestRow(eventId: string, person: Person, invitedBy: string | null, households: Map<string, string> = new Map()) {
  return {
    event_id: eventId,
    invited_by: invitedBy,
    name: person.name,
    email: person.email,
    token: generateGuestToken(),
    ...(person.profile_id ? { profile_id: person.profile_id } : {}),
    // A family stays together, with a household id of its own (newHouseholdIds).
    household_id: (person.household && households.get(person.household)) || null,
    is_kid: Boolean(person.is_kid),
  };
}

/** Every guest address on the event, in lower case. */
async function takenAddresses(eventId: string): Promise<Set<string>> {
  const { data } = await supabaseAdmin.from("event_guests").select("email").eq("event_id", eventId).not("email", "is", null);
  return new Set(((data || []) as { email: string }[]).map((g) => g.email.trim().toLowerCase()));
}

/** A guest to copy somewhere else: their name, address, account and family. */
function asPerson(guest: Pick<EventGuest, "name" | "email" | "profile_id" | "household_id" | "is_kid">): Person {
  return {
    name: guest.name,
    email: guest.email,
    ...(guest.profile_id ? { profile_id: guest.profile_id } : {}),
    household: guest.household_id ?? null,
    is_kid: Boolean(guest.is_kid),
  };
}

/** Someone in a saved group, to put on a guest list: with their family. */
function groupPerson(member: Pick<GroupMember, "name" | "email" | "profile_id" | "household_id" | "is_kid">): Person {
  return {
    name: member.name,
    email: member.email,
    ...(member.profile_id ? { profile_id: member.profile_id } : {}),
    household: member.household_id ?? null,
    is_kid: Boolean(member.is_kid),
  };
}

/** A new household id, for a family copied or made now. */
function newHouseholdId(): string {
  return crypto.randomUUID();
}

// ── Reading the event form ───────────────────────────────────

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function text(formData: FormData, name: string, max: number): string | null {
  const value = (formData.get(name) as string | null)?.trim() ?? "";
  return value ? value.slice(0, max) : null;
}

function dateField(formData: FormData, name: string): string | null | "invalid" {
  const value = (formData.get(name) as string | null)?.trim() ?? "";
  if (!value) return null;
  if (!DATE_PATTERN.test(value) || Number(value.slice(0, 4)) < 1000) return "invalid";
  return value;
}

function timeField(formData: FormData, name: string): string | null | "invalid" {
  const value = (formData.get(name) as string | null)?.trim() ?? "";
  if (!value) return null;
  const short = value.slice(0, 5);
  return TIME_PATTERN.test(short) ? short : "invalid";
}

type EventFields = Omit<
  EventDetails,
  "id" | "owner_id" | "slug" | "image_url" | "repeated_from" | "created_at" | "updated_at" | "cancelled_at" | "cancel_note"
>;

function readEventForm(
  formData: FormData,
): { fields: EventFields; hostsShown: ShownHost[] | null } | { error: string } {
  const title = text(formData, "title", 120);
  if (!title) return { error: "Give your event a name." };

  // Who the "Hosted by" line names (src/lib/shown-hosts.ts). Older app builds
  // send only the line as text, in hostedBy (shownHostsColumns).
  let hostsShown: ShownHost[] | null = null;
  const rawHosts = formData.get("hostsShown");
  if (rawHosts !== null) {
    try {
      hostsShown = readShownHosts(JSON.parse(String(rawHosts))) ?? [];
    } catch {
      return { error: "Hosted by didn't come through. Try again." };
    }
    const problem = shownHostsProblem(hostsShown);
    if (problem) return { error: problem };
  }

  // The RSVP questions, when the form sent them. Missing leaves them as they are.
  let questions: EventFields["rsvp_questions"];
  const rawQuestions = formData.get("rsvpQuestions");
  if (rawQuestions !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(rawQuestions));
    } catch {
      return { error: "The RSVP questions didn't come through. Try again." };
    }
    const cleaned = cleanQuestions(parsed);
    if ("error" in cleaned) return { error: cleaned.error };
    questions = cleaned.questions;
  }
  const rawRemind = formData.get("remindDayBefore");
  // Missing, as from an older app, keeps what's saved.
  const rawAutoRsvp = formData.get("autoRsvpReminder");
  const rawRetryBounced = formData.get("retryBouncedEmails");
  // The invitation's color: "" for none. Missing, as from an older app, keeps it.
  const rawTheme = formData.get("themeColor");
  const themeColor = rawTheme === null || String(rawTheme).trim() === "" ? null : normalizeThemeColor(rawTheme);
  if (rawTheme !== null && String(rawTheme).trim() !== "" && !themeColor) {
    return { error: "That color doesn't look right. Pick another." };
  }

  const rawType = formData.get("eventType");
  const eventDate = dateField(formData, "eventDate");
  const rsvpBy = dateField(formData, "rsvpBy");
  const startTime = timeField(formData, "startTime");
  const endTime = timeField(formData, "endTime");
  if (eventDate === "invalid") return { error: "That date doesn't look right." };
  if (rsvpBy === "invalid") return { error: "The RSVP date doesn't look right." };
  if (startTime === "invalid" || endTime === "invalid") return { error: "That time doesn't look right." };
  if (endTime && !startTime) return { error: "Add a start time, or clear the end time." };

  const rawZone = (formData.get("timeZone") as string | null)?.trim() ?? "";
  const timeZone = rawZone && isTimeZone(rawZone) ? rawZone : null;

  // The fields below came after the phone app's first builds. A field an
  // older build doesn't send keeps what's saved.
  const rawCapacity = formData.get("capacity");
  const capacity = rawCapacity === null ? undefined : readCapacity(rawCapacity);
  if (capacity === "invalid") return { error: "The guest limit should be a number of people." };
  const rawVideo = formData.get("videoUrl");
  const videoUrl = rawVideo === null ? undefined : cleanVideoUrl(rawVideo);
  if (videoUrl === "invalid") return { error: "The link for joining online doesn't look right. Paste the whole link." };
  const flag = (name: string) => {
    const raw = formData.get(name);
    return raw === null ? undefined : raw === "true";
  };
  const closeAtRsvpBy = flag("closeAtRsvpBy");
  const hideAddress = flag("hideAddress");
  // Who can RSVP from the plain link. Older app builds send only openRsvp, as
  // a boolean, and keep what's saved for asking to join.
  const rawJoin = formData.get("joinMode");
  const join = isJoinMode(rawJoin) ? joinModeColumns(rawJoin) : null;
  const showGuestList = flag("showGuestList");
  const allowComments = flag("allowComments");
  // Who the guest list shows and what the comments show
  // (src/lib/event-guest-list.ts). Older app builds don't send these, which
  // keeps what's saved. The groups come as "yes,maybe,invited". An older
  // build sends only the single choice, guestListShows, which createEvent
  // and updateEvent turn into groups (guestListColumns). The single choice
  // is kept in step with the groups, for older builds' forms.
  const rawGroups = formData.get("guestListGroups");
  const groups = rawGroups === null ? undefined : cleanGuestListGroups(String(rawGroups));
  if (groups === null) return { error: "Pick at least one group for the guest list to show." };
  const rawShows = formData.get("guestListShows");
  const guestListAfterRsvp = flag("guestListAfterRsvp");
  const feedRsvps = flag("feedRsvps");
  const feedTimes = flag("feedTimes");
  // Hide gifts from the people they're for (src/lib/event-holds-server.ts).
  // Older app builds don't send it, which keeps what's saved.
  const hideGifts = flag("hideGifts");
  const rawPattern = formData.get("headerPattern");
  const rawFont = formData.get("titleFont");
  // The rest of the design (src/lib/event-design.ts), as JSON. Older app builds
  // don't send it, which keeps what's saved.
  const rawDesign = formData.get("design");
  const locationAddress = text(formData, "locationAddress", 300);
  // Google's id for a place picked from the suggestions. It only means
  // something with an address. Missing, as from an older app, keeps what's
  // saved unless the place changed (updateEvent).
  const rawPlaceId = formData.get("locationPlaceId");
  const placeId = rawPlaceId === null ? undefined : locationAddress ? cleanPlaceId(rawPlaceId) : null;

  const rawPartySize = Number(formData.get("maxPartySize") ?? 2);
  const maxPartySize = Number.isInteger(rawPartySize)
    ? Math.min(Math.max(rawPartySize, 1), MAX_PARTY_SIZE_LIMIT)
    : 2;

  return {
    hostsShown,
    fields: {
      event_type: isEventType(rawType) ? rawType : "other",
      title,
      hosted_by: text(formData, "hostedBy", 120),
      event_date: eventDate,
      start_time: startTime,
      end_time: endTime,
      time_zone: timeZone,
      location_name: text(formData, "locationName", 120),
      location_address: locationAddress,
      ...(placeId !== undefined && { location_place_id: placeId }),
      message: text(formData, "message", 2000),
      rsvp_by: rsvpBy,
      max_party_size: maxPartySize,
      ...(join ?? { open_rsvp: formData.get("openRsvp") !== "false" }),
      ...(hideAddress !== undefined && { hide_address: hideAddress }),
      email_host_on_rsvp: formData.get("emailHostOnRsvp") !== "false",
      // Missing, as from an older app build, keeps what's saved.
      ...(rawRetryBounced !== null && { retry_bounced_emails: rawRetryBounced === "true" }),
      gift_note: text(formData, "giftNote", MAX_GIFT_NOTE_LENGTH),
      ask_kids: formData.get("askKids") === "true",
      ...(questions !== undefined && { rsvp_questions: questions }),
      ...(rawRemind !== null && { remind_day_before: rawRemind !== "false" }),
      ...(rawAutoRsvp !== null && { auto_rsvp_reminder: rawAutoRsvp !== "false" }),
      ...(rawTheme !== null && { theme_color: themeColor }),
      ...(capacity !== undefined && { capacity }),
      ...(videoUrl !== undefined && { video_url: videoUrl }),
      ...(closeAtRsvpBy !== undefined && { close_at_rsvp_by: closeAtRsvpBy }),
      ...(showGuestList !== undefined && { show_guest_list: showGuestList }),
      ...(allowComments !== undefined && { allow_comments: allowComments }),
      ...(groups
        ? { guest_list_groups: groups, guest_list_shows: legacyGuestListShows(groups) }
        : isGuestListShows(rawShows) && { guest_list_shows: rawShows }),
      ...(guestListAfterRsvp !== undefined && { guest_list_after_rsvp: guestListAfterRsvp }),
      ...(feedRsvps !== undefined && { feed_rsvps: feedRsvps }),
      ...(feedTimes !== undefined && { feed_times: feedTimes }),
      ...(hideGifts !== undefined && { hide_gifts: hideGifts }),
      ...(rawPattern !== null && { header_pattern: readEventPattern(rawPattern) }),
      ...(rawFont !== null && { title_font: readTitleFont(rawFont) }),
      ...(rawDesign !== null && { design: readEventDesign(String(rawDesign)) }),
    },
  };
}

/**
 * The guest list's groups when an older app build saves the form. It sends
 * only the single choice (guest_list_shows) and shows the nearest one to the
 * saved groups, so a saved event keeps its groups unless the build changed
 * the choice. A new event left on the build's default gets the database's
 * default groups.
 */
function olderBuildGroups(fields: EventFields, saved: Pick<EventDetails, "guest_list_shows"> | null): Partial<EventFields> {
  const shows = fields.guest_list_shows;
  if (fields.guest_list_groups !== undefined || !isGuestListShows(shows)) return {};
  if (saved ? saved.guest_list_shows === shows : shows === "going_maybe") return {};
  return { guest_list_groups: groupsFromShows(shows) };
}

type ExchangeForm =
  | { enabled: false }
  | {
      enabled: true;
      kind: ExchangeKind;
      budget: string | null;
      draw_by: string | null;
      mailed: boolean;
      /** Everyone gives everyone, with mailed gifts: who sees each address. */
      address_audience?: AddressAudience;
      /** A name draw: whether people in one family can draw each other. Missing keeps it. */
      family_can_draw?: boolean;
    };

// The gift exchange settings. Missing fields mean the form didn't include
// them, which leaves the exchange as it is.
function readExchangeForm(formData: FormData): ExchangeForm | null | { error: string } {
  const enabled = formData.get("exchangeEnabled");
  if (enabled === null) return null;
  if (enabled !== "true") return { enabled: false };
  const rawKind = formData.get("exchangeKind");
  const kind: ExchangeKind = isExchangeKind(rawKind) ? rawKind : "draw";
  const drawBy = dateField(formData, "exchangeDrawBy");
  if (drawBy === "invalid") return { error: "The draw date doesn't look right." };
  // Everyone gives everyone has no draw. Either kind can mail its gifts.
  const mailed = formData.get("exchangeMailed") === "true";
  const rawAudience = formData.get("exchangeAddresses");
  const familyCanDraw = formData.get("exchangeFamilyCanDraw");
  return {
    enabled: true,
    kind,
    budget: text(formData, "exchangeBudget", 40),
    draw_by: kind === "draw" ? drawBy : null,
    mailed,
    ...(kind === "everyone" && mailed && isAddressAudience(rawAudience) ? { address_audience: rawAudience } : {}),
    // Older app builds don't send it, which keeps what's saved.
    ...(familyCanDraw !== null ? { family_can_draw: familyCanDraw === "true" } : {}),
  };
}

// ── Linked registries ────────────────────────────────────────

const MAX_LINKED_REGISTRIES = 10;

/**
 * Everyone gives everyone: each guest's wishlist is a Regibee list, so
 * adding one takes an account. A Secret Santa's wishlist can still be any link.
 */
const ACCOUNT_FOR_WISH_LIST = "Make a free account or log in to add your wishlist.";

/**
 * The registries the event form asks to link, in order. Each is either one
 * the host manages (by id), one already linked (by id), or any registry by
 * its share link. Null when the form didn't send a list, which leaves the
 * links as they are.
 */
async function readRegistryLinks(
  formData: FormData,
  userId: string,
  alreadyLinked: Set<string>,
): Promise<{ ids: string[] | null } | { error: string }> {
  const raw = formData.get("registryLinks");
  if (raw === null) return { ids: null };
  let entries: unknown;
  try {
    entries = JSON.parse(String(raw));
  } catch {
    return { error: "The registry list didn't come through. Try again." };
  }
  if (!Array.isArray(entries)) return { error: "The registry list didn't come through. Try again." };

  const ids: string[] = [];
  for (const entry of entries.slice(0, MAX_LINKED_REGISTRIES)) {
    const id = typeof entry?.id === "string" ? entry.id : null;
    const link = typeof entry?.link === "string" ? entry.link : null;
    if (id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "One of those registries wasn't found." };
      if (!alreadyLinked.has(id) && !(await canManageRegistry(userId, id))) {
        return { error: "Pick one of your registries, or paste the link to someone else's." };
      }
      if (!ids.includes(id)) ids.push(id);
    } else if (link) {
      const found = await resolveRegistryLink(link);
      if (!found) return { error: `"${link.slice(0, 80)}" isn't a link to a Regibee registry.` };
      if (!ids.includes(found.id)) ids.push(found.id);
    }
  }
  return { ids };
}

/**
 * Makes the event's links match `ids`, in that order. Registries the host
 * manages bring their other managers in as co-hosts, the way a registry's
 * managers could manage its events before co-hosts existed. Owners of
 * registries the host doesn't manage get an email saying their registry was
 * linked.
 */
async function saveRegistryLinks(event: Pick<EventDetails, "id" | "owner_id" | "title" | "slug">, ids: string[], userId: string) {
  const { data: rows } = await supabaseAdmin.from("event_registries").select("registry_id").eq("event_id", event.id);
  const current = new Set((rows || []).map((r) => r.registry_id as string));
  const removed = [...current].filter((id) => !ids.includes(id));
  const added = ids.filter((id) => !current.has(id));

  if (removed.length > 0) {
    await supabaseAdmin.from("event_registries").delete().eq("event_id", event.id).in("registry_id", removed);
  }
  if (added.length > 0) {
    const { error } = await supabaseAdmin.from("event_registries").insert(
      added.map((registryId) => ({
        event_id: event.id,
        registry_id: registryId,
        linked_by: userId,
        sort_order: ids.indexOf(registryId),
      })),
    );
    if (error) {
      console.error("[events] Failed to link registries:", error);
      return { error: "The registries weren't linked. Try again." };
    }
  }
  for (const [index, registryId] of ids.entries()) {
    if (current.has(registryId)) {
      await supabaseAdmin
        .from("event_registries")
        .update({ sort_order: index })
        .eq("event_id", event.id)
        .eq("registry_id", registryId);
    }
  }

  const notifyIds: string[] = [];
  for (const registryId of added) {
    if (await canManageRegistry(userId, registryId)) {
      const { data: managers } = await supabaseAdmin
        .from("registry_managers")
        .select("user_id")
        .eq("registry_id", registryId);
      const coHosts = (managers || [])
        .map((m) => m.user_id as string)
        .filter((id) => id !== event.owner_id);
      if (coHosts.length > 0) {
        await supabaseAdmin
          .from("event_hosts")
          .upsert(coHosts.map((id) => ({ event_id: event.id, user_id: id })), { ignoreDuplicates: true });
      }
    } else {
      notifyIds.push(registryId);
    }
  }
  if (notifyIds.length > 0) {
    after(() => notifyRegistryLinked({ event, registryIds: notifyIds, linkedBy: userId }));
  }

  for (const registryId of [...removed, ...added]) revalidatePath(`/dashboard/registry/${registryId}`);
  return { error: null };
}

/** What a new event of this occasion starts with (src/lib/occasions.ts). */
function occasionDefaults(eventType: string) {
  return isOccasionId(eventType) ? occasionFor(eventType).defaults : undefined;
}

/** The sign-up sheet a new event of this occasion starts with, if any. */
function occasionSignupPreset(eventType: string) {
  return occasionDefaults(eventType)?.signup ?? null;
}

async function saveExchange(eventId: string, form: ExchangeForm): Promise<{ error: string | null }> {
  const existing = await getGiftExchange(eventId);
  if (!form.enabled) {
    if (!existing) return { error: null };
    if (existing.drawn_at) {
      return { error: "Names have been drawn. To turn the gift exchange off, undo the draw first." };
    }
    await supabaseAdmin.from("gift_exchanges").delete().eq("event_id", eventId);
    return { error: null };
  }
  if (existing?.drawn_at && exchangeKind(existing) !== form.kind) {
    return { error: "Names have been drawn. To change how gifts work, undo the draw first." };
  }
  // kind is only sent when it matters, so a draw still saves on a database
  // the 20261114035445 migration hasn't reached yet.
  const values = {
    budget: form.budget,
    draw_by: form.draw_by,
    mailed: form.mailed,
    ...(form.kind !== "draw" || existing?.kind !== undefined ? { kind: form.kind } : {}),
    // Only sent when the host chose it, so other saves work on a database
    // the 20261129093316 migration hasn't reached yet.
    ...(form.address_audience ? { address_audience: form.address_audience } : {}),
    ...(form.family_can_draw !== undefined ? { family_can_draw: form.family_can_draw } : {}),
  };
  const { error } = existing
    ? await supabaseAdmin.from("gift_exchanges").update(values).eq("event_id", eventId)
    : await supabaseAdmin.from("gift_exchanges").insert({ event_id: eventId, ...values });
  if (error) {
    console.error("[events] Failed to save the gift exchange:", error);
    return { error: "The gift exchange settings weren't saved. Try again." };
  }
  return { error: null };
}

/**
 * Holds the lists on an event at hidden, when the event hides gifts from the
 * people they're for (src/lib/event-holds-server.ts says which lists). Run
 * it after the links and the event are saved. The hourly job does the same
 * for every event coming up, so this only makes it happen at once.
 */
async function hideReservationsOnLinkedLists(eventId: string, _userId: string) {
  const changed = await applyEventHoldsForEvent(eventId).catch((err) => {
    console.error("[events] Failed to hold the event's lists:", err);
    return [] as string[];
  });
  for (const id of changed) revalidatePath(`/dashboard/registry/${id}`);
  if (changed.length > 0) revalidatePath("/dashboard");
}

/** Finds a registry from a pasted link, so the event form can show its name before saving. */
export async function lookupRegistryLink(
  link: string,
): Promise<Result<{ registry: { id: string; title: string; honoree: string | null; eventCanHide: boolean } }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  if (!registrySlugFromLink(link)) return { error: "Paste a registry link, like regibee.com/r/remi-and-max-1a2b." };
  const found = await resolveRegistryLink(link);
  if (!found) return { error: "No registry has that link. Check it and try again." };
  return { error: null, registry: { id: found.id, title: found.title, honoree: found.honoree, eventCanHide: found.eventCanHide } };
}

/**
 * Removes a registry from an event. The event's hosts can do it, and so can
 * the registry's own managers: a registry shows up on someone else's
 * invitation only as long as its owners are happy with that.
 */
export async function unlinkRegistryFromEvent(eventId: string, registryId: string): Promise<Result> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  const managesEvent = await getEventForEditor(eventId, user.id);
  if (!managesEvent && !(await canManageRegistry(user.id, registryId))) {
    return { error: "You can't change this event's registries." };
  }
  const { data: event } = await supabaseAdmin.from("events").select("id, slug").eq("id", eventId).maybeSingle();
  if (!event) return { error: "That event wasn't found." };
  const { error: deleteError } = await supabaseAdmin
    .from("event_registries")
    .delete()
    .eq("event_id", eventId)
    .eq("registry_id", registryId);
  if (deleteError) return { error: "The registry wasn't unlinked. Try again." };
  revalidateEvent(event);
  revalidatePath(`/dashboard/registry/${registryId}`);
  revalidatePath("/dashboard/events");
  return { error: null };
}

// Event links are shared like registry links, but an event page can show a
// home address, so the random part is longer than a registry slug's.
const SLUG_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

function generateEventSlug(title: string): string {
  const random = [...crypto.randomBytes(8)].map((b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join("");
  return linkSlug(title, random, EVENT_LINK);
}

function generateGuestToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

// ── Events ───────────────────────────────────────────────────

/** Creates an event and returns its id. The browser uploads the picture next, if there is one. */
export async function createEvent(formData: FormData): Promise<Result<{ id: string }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };

  const form = readEventForm(formData);
  if ("error" in form) return { error: form.error };
  const links = await readRegistryLinks(formData, user.id, new Set());
  if ("error" in links) return { error: links.error };
  const exchange = readExchangeForm(formData);
  if (exchange && "error" in exchange) return { error: exchange.error };

  // A form that didn't send questions gets the occasion's.
  const questions = form.fields.rsvp_questions ?? defaultQuestions(occasionDefaults(form.fields.event_type)?.questions);
  // A new event has one host: whoever made it. Anyone else on the line is a name.
  const sentHosts = form.hostsShown && keepOnlyHosts(form.hostsShown, new Set([user.id]));
  const { data, error } = await supabaseAdmin
    .from("events")
    .insert({
      ...form.fields,
      ...shownHostsColumns(sentHosts, form.fields.hosted_by, null),
      ...olderBuildGroups(form.fields, null),
      rsvp_questions: questions,
      owner_id: user.id,
      slug: generateEventSlug(form.fields.title),
    })
    .select("id, slug, owner_id, title")
    .single();
  if (error || !data) {
    console.error("[events] Failed to create event:", error);
    return { error: "The event wasn't saved. Try again." };
  }

  // The event is saved from here on. If a link or the exchange fails to
  // save, the event page shows it missing and the host adds it from Edit,
  // which beats a second copy of the event from trying again.
  if (links.ids && links.ids.length > 0) await saveRegistryLinks(data, links.ids, user.id);
  if (exchange?.enabled) await saveExchange(data.id, exchange);
  await hideReservationsOnLinkedLists(data.id, user.id);
  // A potluck or a meal train starts with its sign-up sheet.
  const signupPreset = occasionSignupPreset(form.fields.event_type);
  if (signupPreset) await insertSignupSheet(data.id, signupPreset);

  track("event_created", { userId: user.id }, { occasion: form.fields.event_type ?? "other" });
  revalidateEvent(data);
  return { error: null, id: data.id };
}

/**
 * Saves the event form. A new date, time or place isn't emailed from here:
 * the website and the app send `notifyGuests` as "ask", and when someone
 * already has the invitation this hands back `change`, so the page can ask
 * the host whether to tell guests, and whom (sendEventChange). An older app
 * build sends "true" or "false" from a box on its form instead, and "true"
 * still emails right away.
 */
export async function updateEvent(
  eventId: string,
  formData: FormData,
): Promise<Result<{ change?: PendingChange | null }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };

  const form = readEventForm(formData);
  if ("error" in form) return { error: form.error };
  const exchange = readExchangeForm(formData);
  if (exchange && "error" in exchange) return { error: exchange.error };

  const linked = new Set((await getEventRegistries(eventId)).map((r) => r.id));
  const links = await readRegistryLinks(formData, access.user.id, linked);
  if ("error" in links) return { error: links.error };

  // Only the event's hosts stay on the "Hosted by" line as accounts.
  const sentHosts =
    form.hostsShown &&
    keepOnlyHosts(form.hostsShown, new Set((await getEventHosts(access.event)).map((h) => h.userId)));
  const changes: Record<string, unknown> = {
    ...form.fields,
    ...olderBuildGroups(form.fields, access.event),
    ...shownHostsColumns(sentHosts, form.fields.hosted_by, access.event.hosts_shown),
    // The link follows the title. The old one redirects (src/lib/event-links.ts).
    slug: await slugForTitle(access.event, form.fields.title),
  };
  // An older app build doesn't send the place id. If it changed the place,
  // the saved id points at the old one, so drop it.
  if (
    form.fields.location_place_id === undefined &&
    ((access.event.location_name ?? null) !== form.fields.location_name ||
      (access.event.location_address ?? null) !== form.fields.location_address)
  ) {
    changes.location_place_id = null;
  }
  const imageUrl = formData.get("imageUrl");
  if (typeof imageUrl === "string") {
    if (imageUrl && !imageUrl.startsWith(eventImageUrlPrefix(eventId))) {
      return { error: "That picture wasn't uploaded to this event. Upload it again." };
    }
    changes.image_url = imageUrl || null;
  }

  if (exchange) {
    const saved = await saveExchange(eventId, exchange);
    if (saved.error) return { error: saved.error };
  }

  const { error } = await supabaseAdmin.from("events").update(changes).eq("id", eventId);
  if (error) {
    console.error("[events] Failed to update event:", error);
    return { error: "Your changes weren't saved. Try again." };
  }

  // A cancelled event tells nobody about a change.
  const nextEvent = { ...access.event, ...changes } as EventDetails;
  const parts = changedParts(access.event, nextEvent);
  let change: PendingChange | null = null;
  if (parts.length > 0 && !access.event.cancelled_at) {
    const notify = formData.get("notifyGuests");
    if (notify === "ask") {
      const guests = withStopped(await getEventGuests(eventId), nextEvent);
      // Nobody has the invitation yet, so there's no old version to correct.
      if (someoneHasInvitation(guests)) {
        change = {
          parts,
          before: whenAndWhere(access.event),
          counts: changeAudienceCounts(guests),
          stopped: changeAudienceStopped(guests),
        };
      }
    } else if (notify !== "false") {
      const before = access.event;
      const sender = { id: access.user.id, email: access.user.email ?? null };
      after(async () => {
        if (!someoneHasInvitation(await getEventGuests(eventId))) return;
        await sendChangeNotice(before, nextEvent, parts, sender, DEFAULT_CHANGE_AUDIENCE, "skip");
      });
    }
  }

  if (links.ids) {
    const saved = await saveRegistryLinks(access.event, links.ids, access.user.id);
    if (saved.error) return { error: saved.error };
  }
  await hideReservationsOnLinkedLists(eventId, access.user.id);
  // A higher limit, or none, makes room for people on the waitlist.
  if (form.fields.capacity !== undefined && form.fields.capacity !== access.event.capacity) {
    await admitFromWaitlist(nextEvent);
  }

  revalidateEvent(nextEvent);
  return { error: null, change };
}

function whenAndWhere(event: EventDetails) {
  return {
    event_date: event.event_date,
    start_time: event.start_time,
    end_time: event.end_time,
    time_zone: event.time_zone,
    location_name: event.location_name,
    location_address: event.location_address,
  };
}

/**
 * Tells guests about a new date, time or place, after the host saved it and
 * chose to (updateEvent hands the page what it needs to ask). `before` is
 * the old date, time and place from that answer. The email goes to the
 * guests in `audience` (changeRecipients), and a line about the change goes
 * on the invitation for everyone with its link, guests with no email
 * included.
 */
export async function sendEventChange(
  eventId: string,
  input: { before: unknown; audience: ChangeAudience },
): Promise<Result<{ sent: number }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };
  if (!isChangeAudience(input?.audience)) return { error: "Choose who gets it." };
  const before = readWhenAndWhere(input?.before);
  if (!before) return { error: "That didn't come through. Try again." };
  const parts = changedParts(before, access.event);
  if (parts.length === 0) return { error: "The date, time and place are the same as before." };
  const result = await sendChangeNotice(
    { ...access.event, ...before },
    access.event,
    parts,
    { id: access.user.id, email: access.user.email ?? null },
    input.audience,
    "refuse",
  );
  revalidateEvent(access.event);
  return result;
}

// ── Waitlists ────────────────────────────────────────────────

/**
 * Moves waitlisted guests to "yes" while there are spots (waitlistToAdmit in
 * src/lib/event-rsvp-rules.ts), and emails each one with an address that
 * they're in. Run it after anything that can open a spot: a guest saying no
 * or bringing fewer people, a host removing a guest, or a higher limit.
 * The emails count against the event's visitor email limit, like RSVP
 * confirmations.
 */
async function admitFromWaitlist(event: EventDetails) {
  if (event.cancelled_at) return;
  const guests = await getEventGuests(event.id);
  const admitted = waitlistToAdmit(event.capacity, guests);
  if (admitted.length === 0) return;
  const { data: moved, error } = await supabaseAdmin
    .from("event_guests")
    .update({ rsvp_status: "yes" })
    .eq("event_id", event.id)
    .eq("rsvp_status", "waitlist")
    .in(
      "id",
      admitted.map((g) => g.id),
    )
    .select("id");
  if (error) {
    console.error("[events] Failed to admit guests from the waitlist:", error);
    return;
  }
  const movedIds = new Set((moved || []).map((row) => row.id as string));
  // Each person admitted hears it, a kid with no address through their family.
  const toEmail = familyEmails(
    admitted.filter((g) => movedIds.has(g.id)),
    guests,
  );
  if (toEmail.length === 0) return;
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
  after(async () => {
    for (const email of toEmail) {
      await notifyWaitlistAdmitted({
        allow,
        event,
        guest: { name: email.greeting, email: email.email, token: email.token },
        partySize: email.covers.length,
      });
    }
  });
}

// ── Cancelling ───────────────────────────────────────────────

const MAX_CANCEL_NOTE_LENGTH = 1000;

/**
 * Cancels an event without deleting it: its page stays up and says it's
 * cancelled, with the host's note, and it takes no more RSVPs, reminders or
 * invitations. Guests who were sent the invitation or answered it, and
 * haven't said no, get an email (cancellationRecipients). Only the event's
 * owner can cancel it, as only they can delete it.
 */
export async function cancelEvent(eventId: string, note: string): Promise<Result<{ emailed: number }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.isOwner) return { error: "Only the person who made this event can cancel it." };
  if (access.event.cancelled_at) return { error: "This event is already cancelled." };

  const cancelNote = typeof note === "string" ? note.trim().slice(0, MAX_CANCEL_NOTE_LENGTH) || null : null;
  const { error } = await supabaseAdmin
    .from("events")
    .update({ cancelled_at: new Date().toISOString(), cancel_note: cancelNote })
    .eq("id", eventId);
  if (error) {
    console.error("[events] Failed to cancel event:", error);
    return { error: "The event wasn't cancelled. Try again." };
  }

  const [guests, hostName] = await Promise.all([getEventGuests(eventId), hostNameFor(access.event, access.user.id)]);
  // A kid with no address hears through their family (familyEmails).
  const toTell = cancellationRecipients(access.event, withStopped(guests, access.event));
  let emailed = 0;
  if (toTell.length > 0) {
    // Addresses the host typed count against the host's daily allowance. Past
    // it, the event is still cancelled, and its page says so.
    const reservation = await reserveEmails(access.user.id, "cancellation", toTell.length);
    const { sent, emails } = await sendEventCancelledEmails({
      event: { ...access.event, cancel_note: cancelNote },
      hostName,
      replyTo: access.user.email ?? null,
      guests: toTell.slice(0, reservation.granted).map((g) => ({ name: g.greeting, email: g.email, token: g.token, profile_id: g.profile_id })),
      pageStaysUp: true,
    });
    await settleEmails(reservation, emails);
    emailed = sent;
  }
  track("event_cancelled", { userId: access.user.id }, { emailed });
  revalidateEvent(access.event);
  return { error: null, emailed };
}

/** Takes back a cancellation. Nobody is emailed: the host can message guests if they want. */
export async function uncancelEvent(eventId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.isOwner) return { error: "Only the person who made this event can do this." };
  const { error } = await supabaseAdmin.from("events").update({ cancelled_at: null, cancel_note: null }).eq("id", eventId);
  if (error) return { error: "That didn't save. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

/** The error for an action a cancelled event doesn't allow. */
const CANCELLED = "This event is cancelled. Undo the cancellation first.";

/**
 * Emails the guests in `audience` that the date, time or place changed, and
 * logs it on the event's messages, which puts a line about it on the
 * invitation. Guests with no email address see that line instead (#129).
 *
 * Everyone or no one: a notice to only some guests would leave the rest with
 * the old details. Past today's email limit, "refuse" sends nothing and says
 * why, so the host can try again later. "skip", for an older app build's
 * save, posts the line on the invitation without emailing.
 */
async function sendChangeNotice(
  before: EventDetails,
  nextEvent: EventDetails,
  parts: ReturnType<typeof changedParts>,
  sender: { id: string; email: string | null },
  audience: ChangeAudience,
  overLimit: "refuse" | "skip",
): Promise<Result<{ sent: number }>> {
  const [guests, sheet, hostName] = await Promise.all([
    getEventGuests(nextEvent.id),
    getSignupSheet(nextEvent.id),
    hostNameFor(nextEvent, sender.id),
  ]);
  const signedUp = sheet ? claimsByGuest(sheet) : new Map();
  // A kid with no address hears through their family (familyEmails).
  let recipients = changeRecipients(withStopped(guests, nextEvent), audience);
  const emailCount = recipients.length;
  const reservation = await reserveEmails(sender.id, "change", emailCount, { allOrNothing: true });
  if (reservation.granted === 0 && recipients.length > 0) {
    if (overLimit === "refuse") {
      return {
        error: reservation.failed
          ? noEmailsMessage(reservation)
          : notEnoughLeftMessage(emailCount, reservation.left, "message"),
      };
    }
    console.warn(`[events] Didn't email a change to ${recipients.length} guests: over the email limit or the check failed.`);
    recipients = [];
  }
  const { sent, emails, error } =
    recipients.length > 0
      ? await sendEventChangeEmails({
          before,
          after: nextEvent,
          parts,
          hostName,
          replyTo: sender.email,
          guests: recipients.map((g) => ({
            name: g.greeting,
            email: g.email,
            token: g.token,
            profile_id: g.profile_id,
            signedUp: g.covers.some((c) => signedUp.has(c.id)),
          })),
        })
      : { sent: 0, emails: 0, error: null };
  await settleEmails(reservation, emails);
  // Nothing went out, so the host tries again rather than posting it twice.
  if (overLimit === "refuse" && sent === 0 && error) return { error };
  const when = nextEvent.event_date
    ? [formatEventDate(nextEvent.event_date), formatEventTime(nextEvent)].filter(Boolean).join(", ")
    : formatEventTime(nextEvent);
  // A meal train's new place is emailed only to guests who signed up
  // (eventChangeEmail), so the others aren't named as reached.
  const helpersOnly = hidesAddressUntilSignup(nextEvent.event_type) && parts.every((part) => part === "place");
  const reached = helpersOnly ? recipients.filter((g) => g.covers.some((c) => signedUp.has(c.id))) : recipients;
  const { error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: nextEvent.id,
    sent_by: sender.id,
    kind: "change",
    audience,
    subject: `${changeSummary(parts)}: ${nextEvent.title}`.slice(0, 150),
    body: changeNotice(parts, when),
    recipients: sent,
    guest_ids: emailedGuestIds(reached, sent),
  });
  if (saveError) {
    console.error("[events] Failed to save a change notice:", saveError);
    if (sent > 0) return { error: `Emailed to ${sent}, but it couldn't be posted on the invitation.` };
    return { error: "It wasn't posted. Try again." };
  }
  if (error) return { error: `${error} ${sent} sent.` };
  return { error: null, sent };
}

/** Sets or clears the invitation picture. The browser uploads it first. */
export async function setEventImage(eventId: string, imageUrl: string | null): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (imageUrl !== null && !imageUrl.startsWith(eventImageUrlPrefix(eventId))) {
    return { error: "That picture wasn't uploaded to this event. Upload it again." };
  }
  const { error } = await supabaseAdmin.from("events").update({ image_url: imageUrl }).eq("id", eventId);
  if (error) return { error: "The picture wasn't saved. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

export async function deleteEvent(eventId: string): Promise<{ error: string } | never> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.isOwner) return { error: "Only the person who made this event can delete it." };

  // Guests who were invited and haven't said no hear it's cancelled. Read
  // them first: deleting the event deletes the guest list.
  const [registries, guests, hostName] = await Promise.all([
    getEventRegistries(eventId),
    getEventGuests(eventId),
    hostNameFor(access.event, access.user.id),
  ]);
  // A cancelled event already told them.
  const toTell = access.event.cancelled_at ? [] : cancellationRecipients(access.event, withStopped(guests, access.event));

  const { error } = await supabaseAdmin.from("events").delete().eq("id", eventId);
  if (error) return { error: "The event wasn't deleted. Try again." };

  if (toTell.length > 0) {
    // These are addresses the host typed, so they count against the host's
    // daily allowance. Past it, the event is still deleted.
    const reservation = await reserveEmails(access.user.id, "cancellation", toTell.length);
    const recipients = toTell.slice(0, reservation.granted).map((g) => ({ name: g.greeting, email: g.email, token: g.token, profile_id: g.profile_id }));
    const { emails } = await sendEventCancelledEmails({
      event: access.event,
      hostName,
      replyTo: access.user.email ?? null,
      guests: recipients,
    });
    await settleEmails(reservation, emails);
  }

  revalidateEvent(access.event);
  for (const registry of registries) revalidatePath(`/dashboard/registry/${registry.id}`);
  redirect("/dashboard/events");
}

// ── Guests ───────────────────────────────────────────────────

export async function addEventGuests(
  eventId: string,
  // Older app builds send null for a contact with no phone number.
  guests: (Omit<ParsedGuest, "phone"> & { phone?: string | null })[],
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };

  // Each person is a guest. A family typed as one ("Maria & Luis Garcia",
  // or with "Add a family") is a guest for each of its people, who share a
  // household id (src/lib/households.ts). The family's address goes to its
  // first person without one of their own.
  type NewGuest = { name: string; email: string | null; phone: string | null; kid: boolean; family: number | null; familyName?: string | null };
  const cleaned: NewGuest[] = [];
  let families = 0;
  for (const guest of guests.slice(0, MAX_GUESTS_PER_EVENT)) {
    const name = cleanPersonName(guest.name);
    const email = typeof guest.email === "string" && guest.email.trim() ? guest.email.trim().toLowerCase() : null;
    // For texting the guest their link. Typed, pasted, or from the phone's contacts.
    const phone = cleanPhone(guest.phone);
    if (phone === "invalid") return { error: `${name || "A guest"}'s phone number doesn't look right.` };
    const people = (Array.isArray(guest.members) ? guest.members : [])
      .map((m: MemberInput) => ({
        name: cleanPersonName(m?.name),
        email: typeof m?.email === "string" && m.email.trim() ? m.email.trim().toLowerCase() : null,
        kid: m?.kid === true,
      }))
      .filter((m) => m.name);
    if (people.length >= 2) {
      if (people.length > MAX_FAMILY) return { error: `A family can have up to ${MAX_FAMILY} people.` };
      const family = families++;
      // A name the host typed that doesn't just list the people, like "The
      // Garcias", is the family's own name (householdName).
      const familyName =
        name && parseHouseholdName(name).length === 0 && name !== defaultHouseholdName(people) ? cleanHouseholdName(name) : null;
      let familyEmail = email && !people.some((p) => p.email === email) ? email : null;
      for (const [i, person] of people.entries()) {
        if (person.email && !isEmail(person.email)) return { error: `${person.name}'s email doesn't look right.` };
        const own = person.email ?? (!person.kid && familyEmail ? familyEmail : null);
        if (own === familyEmail) familyEmail = null;
        cleaned.push({ name: person.name, email: own, phone: i === 0 ? phone : null, kid: person.kid, family, familyName });
      }
      continue;
    }
    if (!name) continue;
    if (email && !isEmail(email)) return { error: `"${email}" isn't an email address.` };
    cleaned.push({ name, email, phone, kid: false, family: null });
  }
  if (cleaned.length === 0) return { error: "Add a name for each guest." };

  // Someone who asked to join already has a row with their email: the host
  // approves them in Requests instead.
  const existing = await getEventGuests(eventId, { withRequests: true });
  const knownEmails = new Set(existing.map((g) => g.email?.toLowerCase()).filter((e): e is string => Boolean(e)));
  const toAdd: NewGuest[] = [];
  let alreadyListed = 0;
  for (const guest of cleaned) {
    if (guest.email && knownEmails.has(guest.email)) {
      // Someone in a family who's already on the list stays where they are.
      alreadyListed += 1;
      continue;
    }
    if (guest.email) knownEmails.add(guest.email);
    toAdd.push(guest);
  }

  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }

  if (toAdd.length > 0) {
    // A family with only one person left to add is someone on their own.
    const sizes = new Map<number, number>();
    for (const g of toAdd) if (g.family !== null) sizes.set(g.family, (sizes.get(g.family) ?? 0) + 1);
    const householdIds = new Map([...sizes].filter(([, n]) => n >= 2).map(([family]) => [family, newHouseholdId()]));
    // Each family's people keep the order they were typed in.
    const placed = new Map<number, number>();
    const position = (family: number | null) => {
      if (family === null || !householdIds.has(family)) return null;
      const next = placed.get(family) ?? 0;
      placed.set(family, next + 1);
      return next;
    };
    const { error } = await supabaseAdmin.from("event_guests").insert(
      toAdd.map((guest) => ({
        event_id: eventId,
        invited_by: access.user.id,
        name: guest.name,
        email: guest.email,
        // Sent only when there is one, so adding guests still works on a
        // database the 20261129072350 migration hasn't reached.
        ...(guest.phone ? { phone: guest.phone } : {}),
        is_kid: guest.kid,
        household_id: guest.family !== null ? (householdIds.get(guest.family) ?? null) : null,
        ...withPosition(position(guest.family)),
        ...(guest.familyName && householdIds.has(guest.family!) ? { household_name: guest.familyName } : {}),
        token: generateGuestToken(),
      })),
    );
    if (error) {
      console.error("[events] Failed to add guests:", error);
      return { error: "The guests weren't added. Try again." };
    }
  }

  revalidateEvent(access.event);
  return { error: null, added: toAdd.length, alreadyListed };
}

/**
 * "Invite people you follow": adds people who approved the host's follow to
 * the guest list, with the email on each one's account, so the host doesn't
 * type it. The host sees that email only when the two follow each other
 * (src/lib/guest-emails.ts). Skips anyone already on the list. Like adding
 * guests, it sends nothing: "Send invitations" does.
 */
export async function inviteFollowedPeople(
  eventId: string,
  publicIds: string[],
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  const wanted = new Set(
    (Array.isArray(publicIds) ? publicIds : []).filter((id) => typeof id === "string").slice(0, MAX_GUESTS_PER_EVENT),
  );
  if (wanted.size === 0) return { error: "Choose someone to invite." };

  // Only people who approved this host's follow, whatever the browser sent.
  const people = (await listFollowedAccounts(access.user.id)).filter((person) => wanted.has(person.public_id));
  if (people.length === 0) return { error: "You can only invite people you follow." };

  const [existing, accounts, knownEmails] = await Promise.all([
    getEventGuests(eventId, { withRequests: true }),
    Promise.all(people.map((person) => supabaseAdmin.auth.admin.getUserById(person.id))),
    takenAddresses(eventId),
  ]);
  const knownAccounts = new Set(existing.map((g) => g.profile_id).filter(Boolean));
  const toAdd: Person[] = [];
  let alreadyListed = 0;
  people.forEach((person, index) => {
    const email = accounts[index].data.user?.email?.trim().toLowerCase() || null;
    if (knownAccounts.has(person.id) || (email && knownEmails.has(email))) {
      alreadyListed += 1;
      return;
    }
    knownAccounts.add(person.id);
    if (email) knownEmails.add(email);
    toAdd.push({ name: displayName(person).slice(0, 100), email, profile_id: person.id });
  });

  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }
  if (toAdd.length > 0) {
    const { error } = await supabaseAdmin.from("event_guests").insert(toAdd.map((g) => guestRow(eventId, g, access.user.id)));
    if (error) {
      console.error("[events] Failed to invite people they follow:", error);
      return { error: "Those people weren't added. Try again." };
    }
  }

  revalidateEvent(access.event);
  return { error: null, added: toAdd.length, alreadyListed };
}

export async function updateEventGuest(
  eventId: string,
  guestId: string,
  changes: {
    name: string;
    email: string | null;
    phone?: string | null;
    /**
     * How many people the guest's family can grow to on the RSVP form. Null
     * uses the family's size, or the event's limit for someone on their own.
     * It's the whole family's, so it saves on everyone in it.
     */
    maxPartySize?: number | null;
    /** The guest is a child. Missing keeps it. */
    kid?: boolean;
    /**
     * Older phone app builds send a family's people here, from when a family
     * was one guest. Each person is their own guest now, so it's ignored.
     */
    members?: MemberInput[] | null;
  },
): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };

  const name = cleanPersonName(changes.name);
  const email = changes.email?.trim().toLowerCase() || null;
  if (!name) return { error: "Add a name." };
  // Missing, as from an older phone app, keeps the saved number.
  const phone = changes.phone === undefined ? undefined : cleanPhone(changes.phone);
  if (phone === "invalid") return { error: "That phone number doesn't look right." };
  // Missing, as from an older phone app, keeps the saved limit too.
  const partyLimit = changes.maxPartySize === undefined ? undefined : readPartyLimit(changes.maxPartySize);
  if (partyLimit === "invalid") return { error: `Choose from 1 to ${MAX_PARTY_SIZE_LIMIT} people.` };

  // An email from the guest's account is theirs: the host can rename them,
  // but not change or see it (src/lib/guest-emails.ts).
  const { data: current } = await supabaseAdmin
    .from("event_guests")
    .select("profile_id, email, name, unnamed, household_id, rsvp_status")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  const saved = current as Pick<EventGuest, "profile_id" | "email" | "name" | "unnamed" | "household_id" | "rsvp_status"> | null;
  if (!saved) return { error: "That guest isn't on the list anymore." };
  const fromAccount = Boolean(saved.profile_id);
  // A new address hasn't been sent anything, so what the old one's emails
  // did no longer applies (src/lib/guest-opens.ts).
  const newAddress = !fromAccount && (saved.email ?? null) !== email;
  if (!fromAccount && email && !isEmail(email)) return { error: "That email address doesn't look right." };
  const kid = typeof changes.kid === "boolean" ? changes.kid : undefined;
  const coming = ["yes", "maybe", "waitlist", "requested"].includes(saved.rsvp_status);

  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({
      ...(fromAccount ? { name } : { name, email }),
      // A host who names someone added without a name gives them one.
      ...(saved.unnamed && name !== saved.name ? { unnamed: false } : {}),
      ...(newAddress && { email_delivered_at: null, email_bounced_at: null, email_opened_at: null }),
      ...(phone !== undefined && { phone }),
      ...(kid !== undefined && { is_kid: kid, kids_count: kid && coming ? 1 : 0 }),
      ...(partyLimit !== undefined && !saved.household_id && { max_party_size: partyLimit }),
    })
    .eq("id", guestId)
    .eq("event_id", eventId);
  if (error) {
    return { error: error.code === "23505" ? "Another guest already has that email address." : "The guest wasn't saved. Try again." };
  }
  // The family's limit is the same on everyone in it.
  if (partyLimit !== undefined && saved.household_id) {
    await supabaseAdmin
      .from("event_guests")
      .update({ max_party_size: partyLimit })
      .eq("event_id", eventId)
      .eq("household_id", saved.household_id);
  }
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * Adds people to a guest's family: new guests who can answer for each other
 * (src/lib/households.ts). A guest on their own becomes a family. Each person
 * can have their own email. Sends nothing.
 */
export async function addToFamily(eventId: string, guestId: string, people: MemberInput[]): Promise<Result<{ added: number }>> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const { data: found } = await supabaseAdmin
    .from("event_guests")
    .select("id, household_id, invited_at, invite_method, max_party_size, rsvp_status, invited_by")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!found) return { error: "That guest isn't on the list anymore." };
  if (isRequest(found.rsvp_status as string)) return { error: "Approve or decline this request first." };
  const cleaned = (Array.isArray(people) ? people : [])
    .map((p) => ({
      name: cleanPersonName(p?.name),
      email: typeof p?.email === "string" && p.email.trim() ? p.email.trim().toLowerCase() : null,
      kid: p?.kid === true,
    }))
    .filter((p) => p.name);
  if (cleaned.length === 0) return { error: "Add a name for each person." };
  for (const p of cleaned) if (p.email && !isEmail(p.email)) return { error: `${p.name}'s email doesn't look right.` };

  const all = await getEventGuests(eventId, { withRequests: true });
  const householdId = (found.household_id as string | null) ?? guestId;
  const me = all.find((g) => g.id === guestId);
  if (!me) return { error: "That guest isn't on the list anymore." };
  const family = familyOf(me, all);
  const familySize = family.length;
  if (familySize + cleaned.length > MAX_FAMILY) return { error: `A family can have up to ${MAX_FAMILY} people.` };
  if (all.length + cleaned.length > MAX_GUESTS_PER_EVENT) return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  const taken = new Set(all.map((g) => g.email?.toLowerCase()).filter(Boolean));
  for (const p of cleaned) {
    if (p.email && taken.has(p.email)) return { error: `${p.email} is already on the guest list.` };
    if (p.email) taken.add(p.email);
  }
  if (!found.household_id) {
    await supabaseAdmin.from("event_guests").update({ household_id: householdId, household_position: 0 }).eq("id", guestId);
  }
  // The new people go at the end of the family, with its name.
  const familyName = family.find((g) => g.household_name)?.household_name ?? null;
  const { error } = await supabaseAdmin.from("event_guests").insert(
    cleaned.map((p, i) => ({
      event_id: eventId,
      // Still the family of whoever added it, whichever host adds someone.
      invited_by: found.invited_by ?? null,
      name: p.name,
      email: p.email,
      is_kid: p.kid,
      household_id: householdId,
      household_name: familyName,
      household_position: Math.min(familySize + i, 99),
      token: generateGuestToken(),
      // They're invited the way their family was, so nobody shows as not invited yet.
      invited_at: found.invited_at ?? null,
      invite_method: found.invite_method ?? null,
      max_party_size: found.max_party_size ?? null,
    })),
  );
  if (error) {
    console.error("[events] Failed to add people to a family:", error);
    return { error: error.code === "23505" ? "Someone's email is already on the guest list." : "They weren't added. Try again." };
  }
  revalidateEvent(access.event);
  return { error: null, added: cleaned.length };
}

/**
 * Takes a guest out of their family: they stay on the guest list, with their
 * own link and answer, and can no longer answer for the others. A family left
 * with one person is someone on their own again.
 */
export async function leaveFamily(eventId: string, guestId: string): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const { data: found } = await supabaseAdmin
    .from("event_guests")
    .select("id, household_id")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!found?.household_id) return { error: null };
  const householdId = found.household_id as string;
  const onTheirOwn = { household_id: null, household_name: null, household_position: null };
  await supabaseAdmin.from("event_guests").update(onTheirOwn).eq("id", guestId);
  const { data: rest } = await supabaseAdmin
    .from("event_guests")
    .select("id")
    .eq("event_id", eventId)
    .eq("household_id", householdId);
  if ((rest || []).length === 1) {
    await supabaseAdmin.from("event_guests").update(onTheirOwn).eq("id", rest![0].id);
  }
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * A typed family's person's place, sent only when there is one, so adding
 * someone on their own works before the 20261209064220 migration runs.
 */
function withPosition(position: number | null) {
  return position === null ? {} : { household_position: position };
}

/** Saves each guest's place in their family (familyPositions in src/lib/households.ts). */
async function savePositions(eventId: string, positions: { id: string; position: number }[]) {
  await Promise.all(
    positions.map(({ id, position }) =>
      supabaseAdmin
        .from("event_guests")
        .update({ household_position: Math.min(position, 99) })
        .eq("id", id)
        .eq("event_id", eventId),
    ),
  );
}

/**
 * Changes a guest's family: its name, or null for the name made from its
 * people (householdName in src/lib/households.ts), and the order of its
 * people, as guest ids. Missing keeps either. Sends nothing.
 */
export async function updateFamily(
  eventId: string,
  guestId: string,
  changes: { name?: string | null; order?: string[] },
): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const all = await getEventGuests(eventId, { withRequests: true });
  const guest = all.find((g) => g.id === guestId);
  if (!guest) return { error: "That guest isn't on the list anymore." };
  if (!guest.household_id) return { error: "They aren't in a family." };
  const family = familyOf(guest, all);

  if (changes.name !== undefined) {
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({ household_name: cleanHouseholdName(changes.name) })
      .eq("event_id", eventId)
      .eq("household_id", guest.household_id);
    if (error) return { error: "The family's name wasn't saved. Try again." };
  }
  if (Array.isArray(changes.order)) {
    await savePositions(eventId, familyPositions(family, changes.order.filter((id) => typeof id === "string")));
  }
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * Moves a guest, with their whole family, on the guest list: where the host
 * dropped them on the Guests tab (src/lib/guest-order.ts). `target` says
 * where they landed: `{ before: guestId }`, `{ after: guestId }` or
 * `{ end: true }`. The server works out the new order from the list as it is
 * now, so a page that's a little out of date still moves only this family.
 * Moving people inside a family is updateFamily's `order`.
 */
export async function moveGuestInList(eventId: string, guestId: string, target: unknown): Promise<Result> {
  const drop = parseDropTarget(target);
  if (!drop || typeof guestId !== "string") return { error: "That move didn't save. Try again." };
  const access = await requireEventManager(eventId, "guests");
  if (access.error !== null) return { error: access.error };
  const guests = await getEventGuests(eventId);
  if (!guests.some((g) => g.id === guestId)) return { error: "That guest isn't on the list anymore." };
  const order = moveFamilyInOrder(orderGuests(guests, access.event.guest_order), guestId, drop).slice(0, MAX_GUEST_ORDER);
  const { error } = await supabaseAdmin.from("events").update({ guest_order: order }).eq("id", eventId);
  if (error) return { error: "That move didn't save. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

/** A guest's own party limit as a host sent it: null for the event's, or 1 to 20. */
function readPartyLimit(value: unknown): number | null | "invalid" {
  if (value === null) return null;
  const limit = Number(value);
  return Number.isInteger(limit) && limit >= 1 && limit <= MAX_PARTY_SIZE_LIMIT ? limit : "invalid";
}

/**
 * For a host who heard back by phone or in person: one guest's answer. Sends
 * no email. Each person in a family is their own guest, so a host sets each
 * one's answer. Older phone app builds also send a party size and, for a
 * family saved the old way, who's going; neither applies any more.
 */
export async function setGuestRsvp(
  eventId: string,
  guestId: string,
  status: RsvpStatus,
  _partySize?: number,
  _goingIds?: string[] | null,
): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  if (!["pending", "yes", "no", "maybe"].includes(status)) return { error: "Choose an answer." };
  // The guest limit is the event's, so going over it by hand is for hosts who
  // manage every guest.
  if (status === "yes" && access.event.capacity && !canManageGuests(access.role)) {
    const all = await getEventGuests(eventId);
    const [fits] = admitFamily({
      capacity: access.event.capacity,
      others: all.filter((g) => g.id !== guestId),
      people: [{ status, current: all.find((g) => g.id === guestId)?.rsvp_status ?? null }],
    });
    if (fits === "waitlist") return { error: "The event is full. Ask the host to add them." };
  }

  // A request to join is approved or declined, never set by hand: approving
  // tells the person they're in.
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({
      rsvp_status: status,
      party_size: status === "no" ? 0 : 1,
      responded_at: status === "pending" ? null : new Date().toISOString(),
    })
    .eq("id", guestId)
    .eq("event_id", eventId)
    .not("rsvp_status", "in", "(requested,declined)")
    .select("id, is_kid");
  if (error) return { error: "The RSVP wasn't saved. Try again." };
  if (!saved || saved.length === 0) return { error: "Approve or decline this request instead." };
  await supabaseAdmin
    .from("event_guests")
    .update({ kids_count: saved[0].is_kid && status !== "no" ? 1 : 0 })
    .eq("id", guestId);
  // Someone who isn't coming isn't bringing anything: free their spots.
  if (status === "no") await releaseSignups(eventId, guestId);
  // A host can set "yes" over the limit. Anything else may open a spot.
  if (status !== "yes") await admitFromWaitlist(access.event);
  revalidateEvent(access.event);
  return { error: null };
}

// ── Requests to join ─────────────────────────────────────────

/**
 * A host lets in someone who asked to join. Their answer is saved as if they
 * had RSVPed now, through the event's limit: a "yes" that doesn't fit goes on
 * the waitlist. A declined request can be approved too. Emails the person
 * their own link.
 */
export async function approveJoinRequest(eventId: string, guestId: string): Promise<Result<{ status: "yes" | "maybe" | "waitlist" }>> {
  const access = await requireEventManager(eventId, "guests");
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };
  const event = access.event;

  const { data: row } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, email, token, rsvp_status, requested_status, party_size, responded_at, household_id")
    .eq("id", guestId)
    .eq("event_id", event.id)
    .maybeSingle();
  if (!row || !isRequest(row.rsvp_status as string)) return { error: "That request wasn't found. It may have been answered already." };
  const request = row as Pick<EventGuest, "id" | "name" | "email" | "token" | "rsvp_status" | "requested_status" | "party_size" | "household_id">;

  // A request is for everyone the person asked for: their family's requests too.
  const [all, exchange] = await Promise.all([getEventGuests(event.id, { withRequests: true }), getGiftExchange(event.id)]);
  const family = all.filter(
    (g) => g.id === request.id || (request.household_id && g.household_id === request.household_id && isRequest(g.rsvp_status)),
  );
  const familyIds = new Set(family.map((g) => g.id));
  const others = all.filter((g) => !familyIds.has(g.id) && !isRequest(g.rsvp_status));
  const statuses = admitFamily({
    capacity: event.capacity,
    others,
    people: family.map((g) => ({ status: g.requested_status === "maybe" ? "maybe" : "yes", current: null })),
  });
  const now = new Date().toISOString();
  // Everyone gives everyone: every guest who's coming takes part.
  const inExchange = exchange && exchangeKind(exchange) === "everyone" ? { in_exchange: true } : {};
  for (const [i, guest] of family.entries()) {
    await supabaseAdmin
      .from("event_guests")
      .update({ rsvp_status: statuses[i], responded_at: now, ...inExchange })
      .eq("id", guest.id)
      .in("rsvp_status", ["requested", "declined"]);
  }
  const status = statuses[family.findIndex((g) => g.id === request.id)] as "yes" | "maybe" | "waitlist";

  // Each person with an address hears it, a kid with none through their family.
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
  const toTell = familyEmails(
    family.map((g, i) => ({ ...g, rsvp_status: statuses[i] })),
    family.map((g, i) => ({ ...g, rsvp_status: statuses[i] })),
  );
  after(async () => {
    for (const email of toTell) {
      const first = email.covers[0];
      await notifyJoinApproved({
        allow,
        event,
        guest: { name: email.greeting, email: email.email, token: email.token },
        status: statuses[family.findIndex((g) => g.id === first.id)] as "yes" | "maybe" | "waitlist",
        partySize: email.covers.length,
      });
    }
  });
  revalidateEvent(event);
  return { error: null, status };
}

/**
 * A host turns down a request to join, with everyone it asked for. The rows
 * stay as 'declined', so the same email can't ask again and a host can still
 * approve it later. Sends the person a short email.
 */
export async function declineJoinRequest(eventId: string, guestId: string): Promise<Result> {
  const access = await requireEventManager(eventId, "guests");
  if (access.error !== null) return { error: access.error };
  const event = access.event;
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({ rsvp_status: "declined" })
    .eq("id", guestId)
    .eq("event_id", event.id)
    .eq("rsvp_status", "requested")
    .select("name, email, household_id");
  if (error) return { error: "The request wasn't declined. Try again." };
  const declined = saved?.[0] as { name: string; email: string | null; household_id: string | null } | undefined;
  if (!declined) return { error: "That request wasn't found. It may have been answered already." };
  if (declined.household_id) {
    await supabaseAdmin
      .from("event_guests")
      .update({ rsvp_status: "declined" })
      .eq("event_id", event.id)
      .eq("household_id", declined.household_id)
      .eq("rsvp_status", "requested");
  }

  // A cancelled event already says so on its page: no second email.
  if (declined.email && !event.cancelled_at) {
    const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
    const guest = { name: declined.name, email: declined.email };
    after(() => notifyJoinDeclined({ allow, event, guest }));
  }
  revalidateEvent(event);
  return { error: null };
}

// ── Guests asking to change their email ──────────────────────
// A guest on their own link can't change their email, since anyone holding
// the link could. They send a new one, and a host approves or declines it
// (src/lib/guest-email-change.ts).

const STALE_LINK = "This RSVP link no longer works. Ask the host for a new one.";

export interface EmailChangeInput {
  slug: string;
  /** The guest's own token, from their link. */
  token: string;
  email: string;
}

/**
 * A guest on their own link asks for a new email. It waits on their row for
 * a host. The first one tells the hosts; sending another in its place
 * doesn't, so a guest fixing a typo doesn't email them twice.
 */
export async function requestEmailChange(input: EmailChangeInput): Promise<Result> {
  if (typeof input?.slug !== "string") return { error: "This event wasn't found." };
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  if (event.cancelled_at) return { error: "This event is cancelled." };
  if (typeof input.token !== "string" || !input.token) return { error: STALE_LINK };

  const { data: found } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, email, profile_id, rsvp_status, requested_email")
    .eq("event_id", event.id)
    .eq("token", input.token)
    .maybeSingle();
  if (!found) return { error: STALE_LINK };
  const guest = found as Pick<EventGuest, "id" | "name" | "email" | "profile_id" | "rsvp_status" | "requested_email">;
  if (!canAskForEmailChange({ status: guest.rsvp_status, emailFromAccount: Boolean(guest.profile_id) })) {
    return { error: "Get in touch with the host to change your email." };
  }
  const problem = emailChangeProblem(guest.email, input.email);
  if (problem) return { error: problem };
  const email = readRequestedEmail(input.email);
  if (email === guest.requested_email) return { error: null };

  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ requested_email: email, email_requested_at: new Date().toISOString() })
    .eq("id", guest.id);
  if (error) {
    console.error("[events] Failed to save an email change request:", error);
    return { error: "Your request wasn't sent. Try again." };
  }

  if (!guest.requested_email) {
    after(async () => {
      const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
      const hostIds = await eventHostIds(event);
      await Promise.all([
        sendPush(hostIds, { title: emailChangeHeadline(guest.name), path: `/events/${event.id}` }, "email_change"),
        notifyHostsOfEmailChange({ allow, event, hostIds, guestName: guest.name, oldEmail: guest.email, newEmail: email }),
      ]);
    });
  }
  revalidateEvent(event);
  return { error: null };
}

/**
 * A host makes the email a guest asked for their email. Changing it clears
 * the request and the old address's delivery tracking, by trigger. Nobody is
 * emailed: the guest's next email from the event goes to the new address.
 */
export async function approveEmailChange(eventId: string, guestId: string): Promise<Result<{ email: string }>> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const event = access.event;
  const { data: found } = await supabaseAdmin
    .from("event_guests")
    .select("requested_email")
    .eq("id", guestId)
    .eq("event_id", event.id)
    .maybeSingle();
  const email = (found?.requested_email as string | null | undefined) ?? null;
  if (!email) return { error: "That request wasn't found. It may have been answered already." };

  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({ email })
    .eq("id", guestId)
    .eq("event_id", event.id)
    .eq("requested_email", email)
    .select("id");
  // The same unique error as adding a second guest with the address, from a
  // guest or a family person's own address on the event.
  if (error?.code === "23505") return { error: `Another guest on this event already has ${email}.` };
  if (error) return { error: "The email wasn't changed. Try again." };
  if (!saved || saved.length === 0) return { error: "That request wasn't found. It may have been answered already." };
  revalidateEvent(event);
  return { error: null, email };
}

/** A host turns down a guest's new email. The guest keeps the one they had, and isn't emailed. */
export async function declineEmailChange(eventId: string, guestId: string): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const event = access.event;
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({ requested_email: null, email_requested_at: null })
    .eq("id", guestId)
    .eq("event_id", event.id)
    .not("requested_email", "is", null)
    .select("id");
  if (error) return { error: "The request wasn't declined. Try again." };
  if (!saved || saved.length === 0) return { error: "That request wasn't found. It may have been answered already." };
  revalidateEvent(event);
  return { error: null };
}

/**
 * Someone asking to join from the plain link, or changing a request they
 * already sent (with its token). Saves the answer they asked with, their
 * party, answers and note as a request, and tells the hosts. Sign-ups and
 * the gift exchange wait until they're approved: then their own link lets
 * them change their RSVP like any guest.
 */
async function submitJoinRequest(
  event: EventDetails,
  input: RsvpInput,
  request: {
    existing: FamilyRow | null;
    plan: FamilyPlan;
    note: string | null;
    questions: ReturnType<typeof storedQuestions>;
  },
): Promise<Result<{ token: string; requested: true }>> {
  const { existing, plan } = request;
  const mine = plan.people.find((p) => p.id === (existing?.id ?? ""))!;
  const others = plan.people.filter((p) => p !== mine);
  if (mine.status === "no") {
    return { error: existing ? "Your request is with the host. Get in touch with them to take it back." : "Choose an answer." };
  }
  const now = new Date().toISOString();
  // Everyone the request is for waits for a host, each with the answer they asked with.
  const rowFor = (person: PlannedPerson) => ({
    rsvp_status: person.status === "no" ? "no" : "requested",
    requested_status: person.status === "no" ? null : person.status,
    party_size: person.status === "no" ? 0 : 1,
    kids_count: person.status !== "no" && person.kid ? 1 : 0,
    is_kid: person.kid,
    answers: person.answers,
    responded_at: now,
  });
  const row = { ...rowFor(mine), rsvp_note: request.note };

  let guest: { id: string; name: string; token: string; household_id: string | null };
  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .update(row)
      .eq("id", existing.id)
      .eq("rsvp_status", "requested")
      .select("id, name, token, household_id")
      .maybeSingle();
    if (error || !data) return { error: "Your request wasn't saved. Try again." };
    guest = data;
  } else {
    const name = cleanPersonName(input.name);
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!name) return { error: "Add your name." };
    if (!isEmail(email)) return { error: "Add your email address, so the host can reach you." };
    const { count } = await supabaseAdmin
      .from("event_guests")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);
    if ((count ?? 0) + others.length >= MAX_GUESTS_PER_EVENT) {
      return { error: "This guest list is full. Get in touch with the host." };
    }
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .insert({ ...row, event_id: event.id, name, email, token: generateGuestToken(), added_by_guest: true })
      .select("id, name, token, household_id")
      .single();
    if (error?.code === "23505") {
      return {
        error:
          "That email has already asked or is on the guest list. Open the link in your invitation email, or get in touch with the host.",
      };
    }
    if (error || !data) return { error: "Your request wasn't sent. Try again." };
    guest = data;
  }

  // The people the request brings, as part of the guest's family.
  const householdId = guest.household_id ?? guest.id;
  for (const person of others.filter((o) => o.id)) {
    await supabaseAdmin
      .from("event_guests")
      .update({ ...rowFor(person), name: person.name, unnamed: person.unnamed, ...(person.email !== undefined ? { email: person.email } : {}) })
      .eq("id", person.id!)
      .eq("event_id", event.id)
      .eq("rsvp_status", "requested");
  }
  const newPeople = others.filter((o) => !o.id);
  if (newPeople.length > 0) {
    await insertFamilyPeople(
      event.id,
      newPeople.map((person) => ({ ...rowFor(person), household_id: householdId, name: person.name, unnamed: person.unnamed, email: person.email ?? null })),
    );
  }
  if (plan.removeIds.length > 0) {
    await supabaseAdmin
      .from("event_guests")
      .delete()
      .eq("event_id", event.id)
      .in("id", plan.removeIds)
      .eq("rsvp_status", "requested");
  }
  if (!guest.household_id && others.length > 0) {
    await supabaseAdmin.from("event_guests").update({ household_id: householdId }).eq("id", guest.id);
  }

  // Only a new request tells the hosts. Changing one that's waiting doesn't.
  const coming = plan.people.filter((p) => p.status !== "no").length;
  if (!existing) {
    after(async () => {
      const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
      const hostIds = await eventHostIds(event);
      const { count: waiting } = await supabaseAdmin
        .from("event_guests")
        .select("id", { count: "exact", head: true })
        .eq("event_id", event.id)
        .eq("rsvp_status", "requested");
      await Promise.all([
        sendPush(hostIds, {
          title: joinRequestHeadline(event, guest.name),
          body: rsvpPushBody({ people: hidesAddressUntilSignup(event.event_type) ? 1 : coming, message: request.note }),
          path: `/events/${event.id}`,
        }, "join_request"),
        notifyHostsOfJoinRequest({
          allow,
          event,
          hostIds,
          guestName: guest.name,
          answer: mine.status as "yes" | "maybe",
          partySize: coming,
          note: request.note,
          waiting: waiting ?? 1,
          answers: plan.people.flatMap((person) =>
            answerLines(request.questions, person.answers).map((line) => ({
              ...line,
              label: plan.people.length > 1 ? `${person.name}: ${line.label}` : line.label,
            })),
          ),
        }),
      ]);
    });
  }

  track("rsvp_submitted", { guest: true }, { answer: "requested" });
  revalidateEvent(event);
  return { error: null, token: guest.token, requested: true };
}

/**
 * The host texted a guest their link from their own phone (src/lib/text-invites.ts).
 * Regibee can't see the text, so the tap counts as sent: the guest shows as
 * invited, and "Send invitations" doesn't email them too.
 */
export async function markTextInvited(eventId: string, guestId: string): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ invited_at: new Date().toISOString() })
    .eq("id", guestId)
    .eq("event_id", eventId)
    .is("invited_at", null);
  if (error) return { error: "That didn't save. Try again." };
  track("event_invites_texted", { userId: access.user.id }, { count: 1 });
  revalidateEvent(access.event);
  return { error: null };
}

/** Takes a guest off every row of the event's sign-up sheet. */
async function releaseSignups(eventId: string, guestId: string) {
  const { data: items } = await supabaseAdmin.from("signup_items").select("id").eq("event_id", eventId);
  const ids = (items || []).map((i) => i.id as string);
  if (ids.length > 0) await supabaseAdmin.from("signup_claims").delete().eq("guest_id", guestId).in("item_id", ids);
}

export async function removeEventGuest(eventId: string, guestId: string): Promise<Result> {
  const access = await requireGuestChange(eventId, [guestId]);
  if (access.error !== null) return { error: access.error };
  const { error } = await supabaseAdmin.from("event_guests").delete().eq("id", guestId).eq("event_id", eventId);
  if (error) return { error: "The guest wasn't removed. Try again." };
  await admitFromWaitlist(access.event);
  revalidateEvent(access.event);
  return { error: null };
}

// ── Sending ──────────────────────────────────────────────────

/**
 * "Make a family": puts guests the host picked in one family
 * (planCombine in src/lib/households.ts), so any of them can answer for all
 * of them. Each keeps their own link, answer, address and tags. A guest
 * already in a family brings it along. Sends nothing.
 */
export async function combineGuests(eventId: string, guestIds: string[]): Promise<Result<{ guestId: string }>> {
  const ids = [...new Set((Array.isArray(guestIds) ? guestIds : []).filter((id) => isUuid(id)))];
  const access = await requireGuestChange(eventId, ids);
  if (access.error !== null) return { error: access.error };
  if (ids.length < 2) return { error: "Pick two or more guests to combine." };

  const all = await getEventGuests(eventId, { withRequests: true });
  const picked = all.filter((g) => ids.includes(g.id));
  if (picked.length !== ids.length) return { error: "Some of those guests were removed. Reload the page and try again." };
  const plan = planCombine(picked, all);
  if (plan.error !== null) return { error: plan.error };

  // The family keeps its name and order. People joining it go after the
  // people already in it, in the order they're listed.
  const kept = all.filter((g) => g.household_id === plan.householdId);
  const keptName = kept.find((g) => g.household_name)?.household_name ?? null;
  const order = [...familyOf(kept[0] ?? picked[0], kept.length > 0 ? kept : picked).map((g) => g.id), ...plan.ids];
  const joined = all.filter((g) => plan.ids.includes(g.id));
  const positions = familyPositions(joined, order);
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ household_id: plan.householdId, household_name: keptName })
    .eq("event_id", eventId)
    .in("id", plan.ids);
  if (error) {
    console.error("[events] Failed to combine guests:", error);
    return { error: "The guests weren't combined. Try again." };
  }
  await savePositions(eventId, positions);
  revalidateEvent(access.event);
  return { error: null, guestId: picked[0].id };
}

async function hostNameFor(event: EventDetails, userId: string): Promise<string> {
  if (event.hosted_by) return event.hosted_by;
  const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", userId).single();
  return profile?.full_name?.trim() || "Your host";
}

/**
 * Emails invitations, right away. With guest ids, to those guests (sending
 * again to any already invited). Without, to every guest with an email
 * address who hasn't been invited or replied yet. People who RSVPed from the
 * event link have replied, so they're left out, and so are guests invited in
 * person or by mail. It's saved as a send (src/lib/event-sends.ts), with the
 * look and words of the event's latest invitation, so a guest added late gets
 * the same email. The website's composer uses sendEventEmail instead; a
 * guest's own "Send invitation" and older app builds use this.
 */
export async function sendEventInvites(eventId: string, guestIds?: string[]): Promise<Result<{ sent: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };

  const guests = withStopped(await getEventGuests(eventId), access.event);
  const chosen = guestIds ? new Set(guestIds) : null;
  const canChange = await guestsHostCanChange(eventId, access.role, access.user.id);
  const picked = guests.filter(
    (g) =>
      canChange(g.id) &&
      (chosen ? chosen.has(g.id) : !g.invited_at && !g.invite_method && g.rsvp_status === "pending"),
  );
  const audience = sendAudience("invitation", picked, Date.now(), guests);
  if (audience.send.length === 0) {
    const stopped = audience.skipped.stopped;
    return {
      error:
        stopped > 0
          ? stopped === 1
            ? "That email bounced twice, so Regibee stopped sending to it. Check the address."
            : "Those emails bounced twice, so Regibee stopped sending to them. Check the addresses."
          : "There's no one to send it to. Add guests with email addresses.",
    };
  }

  const result = await sendRightAway(access.event, {
    kind: "invitation",
    content: (await latestSendContent(eventId, "invitation", access.user.id)) ?? {},
    guestIds: audience.send.map((g) => g.id),
    userId: access.user.id,
    ownGuestsOnly: !canManageGuests(access.role),
    replyTo: access.user.email ?? null,
  });
  if (result.sent > 0) revalidateEvent(access.event);
  if (result.error) return { error: result.error };
  return { error: null, sent: result.sent };
}

/**
 * Emails a reminder to invited guests who haven't replied, at most once a day
 * each: the invitation again, with the host's own note on top when they wrote
 * one. Older app builds send no note. Saved as a send, with the look of the
 * event's latest invitation.
 */
export async function sendEventReminders(
  eventId: string,
  input?: { note?: string | null },
): Promise<Result<{ sent: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };

  const note = cleanReminderNote(input?.note);
  const canChange = await guestsHostCanChange(eventId, access.role, access.user.id);
  const guests = (await getEventGuests(eventId)).filter((g) => canChange(g.id));
  // Addresses that bounced twice in a row aren't emailed (src/lib/email-bounces.ts).
  const recipients = remindableGuests(guests, Date.now(), (g) => Boolean(g.email) && !emailStopped(g, access.event));
  if (recipients.length === 0) {
    return { error: "Everyone invited has replied or got a reminder in the last day." };
  }

  const result = await sendRightAway(access.event, {
    kind: "reminder",
    content: reminderFromInvitation(await latestSendContent(eventId, "invitation", access.user.id), note ?? undefined),
    guestIds: recipients.map((g) => g.id),
    userId: access.user.id,
    ownGuestsOnly: !canManageGuests(access.role),
    replyTo: access.user.email ?? null,
  });
  if (result.sent > 0) revalidateEvent(access.event);
  if (result.error) return { error: result.error };
  return { error: null, sent: result.sent };
}

// ── RSVPs from guests ────────────────────────────────────────

/** One person on a family's RSVP, with their own gift exchange choice. */
export type FamilyEntryInput = FamilyEntry & { exchange?: RsvpInput["exchange"] };

export interface RsvpInput {
  slug: string;
  /** The guest's personal token, from their invitation link. */
  token?: string | null;
  /** Name and email, for someone RSVPing from the event link without a token. */
  name?: string;
  email?: string;
  /**
   * The answer of the guest whose link it is. With `family`, it's their
   * entry's answer, and the server reads that.
   */
  status: "yes" | "no" | "maybe";
  /**
   * One answer for each person in the guest's family, the guest first
   * (src/lib/family-rsvp.ts). The guest's entry has their own id, or "" for
   * someone new from the event link. People being added have no id. Anyone
   * in the family left out keeps their answer, except people the family
   * added, who are taken off. Older app builds leave it out and send
   * `going`, `people` or `partySize` instead.
   */
  family?: FamilyEntryInput[];
  /** Older app builds: how many people are coming. */
  partySize?: number;
  /** Older app builds: of partySize, how many are kids. */
  kidsCount?: number;
  /** Older app builds: for a family, the ids of its people who are going. */
  going?: string[];
  /** Older app builds: the people the guest brings, by name. */
  people?: { name: string; kid?: boolean; email?: string }[];
  /** A private note to the hosts. */
  note?: string;
  /**
   * A message for everyone, posted to the comments with the guest's answer
   * ("Congrats, see you there!"). Only when the host allows comments, and not
   * for someone asking to join. Older app builds leave it out.
   */
  publicMessage?: string;
  /** For an event with a gift exchange. */
  exchange?: {
    join: boolean;
    wishlistUrl?: string;
    giftIdeas?: string;
    shippingAddress?: string;
  };
  /**
   * For an event with a sign-up sheet: every row the guest wants, with what
   * they're bringing. Rows left out are released. Leave it out to keep the
   * guest's sign-ups as they are.
   */
  signups?: { itemId: string; note?: string }[];
  /**
   * Answers to the event's RSVP questions asked once, by question id
   * (src/lib/rsvp-questions.ts). Older app builds send everyone's answers
   * here, with a list for each question asked for each person.
   */
  answers?: RsvpAnswers;
}

type SignupRequest = { claims: { item_id: string; note: string | null }[] } | { error: string };

/**
 * Checks a guest's sign-up choices against the sheet. Someone who can't go
 * gives up their spots. A row whose day is over can be kept, not newly taken.
 */
function readSignups(
  input: RsvpInput,
  sheet: NonNullable<Awaited<ReturnType<typeof getSignupSheet>>>,
  guestId: string | null,
  eventType: string,
): SignupRequest {
  if (input.status === "no") return { claims: [] };
  const requested = input.signups ?? [];
  // The event's time zone could be a day behind UTC, so a day counts as over
  // once yesterday in UTC is past it, like the event page.
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const rows = new Map(signupRowsForGuest(sheet, guestId, yesterday).map((row) => [row.id, row]));
  const claims = new Map<string, string | null>();
  for (const choice of requested.slice(0, rows.size)) {
    const row = typeof choice?.itemId === "string" ? rows.get(choice.itemId) : undefined;
    if (!row) return { error: "The sign-up sheet changed. Refresh the page and pick again." };
    if (row.passed && !row.mine) return { error: `${row.slotDate ? formatSlotDate(row.slotDate) : row.label} has passed. Pick another.` };
    const note = typeof choice.note === "string" ? choice.note.trim().slice(0, MAX_CLAIM_NOTE_LENGTH) : "";
    claims.set(row.id, note || null);
  }
  if (hidesAddressUntilSignup(eventType) && input.status === "yes" && claims.size === 0) {
    return { error: "Pick at least one day you can help." };
  }
  return { claims: [...claims].map(([item_id, note]) => ({ item_id, note })) };
}

/**
 * Saves a guest's sign-ups. Null when saved; otherwise what to tell them,
 * such as which row filled up while they were choosing.
 */
async function saveSignups(
  eventId: string,
  guestId: string,
  claims: { item_id: string; note: string | null }[],
  sheet: NonNullable<Awaited<ReturnType<typeof getSignupSheet>>>,
): Promise<string | null> {
  const { data: fullId, error } = await supabaseAdmin.rpc("save_signup_claims", {
    p_event_id: eventId,
    p_guest_id: guestId,
    p_claims: claims,
  });
  if (error) {
    console.error("[events] Failed to save sign-ups:", error);
    return "Your sign-ups weren't saved. Try again.";
  }
  if (fullId) {
    const row = sheet.items.find((item) => item.id === fullId);
    const name = row ? (row.slot_date ? `${formatSlotDate(row.slot_date)}: ${row.label}` : row.label) : "One of those";
    return `${name} just filled up. Pick something else.`;
  }
  return null;
}

/**
 * A wishlist link as a guest typed it, cleaned up: a Regibee registry link
 * becomes a full link to this site, anything else must be a web address.
 */
function readWishlistUrl(value: string | undefined): { url: string | null } | { error: string } {
  const text = value?.trim() ?? "";
  if (!text) return { url: null };
  if (text.length > 500) return { error: "That wishlist link is too long." };
  const slug = registrySlugFromLink(text);
  if (slug && (text.includes("/r/") || !text.includes("."))) {
    return { url: `${siteUrl()}/r/${slug}` };
  }
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".")) throw new Error("no host");
    return { url: url.toString() };
  } catch {
    return { error: "That wishlist link doesn't look right. Paste the whole link from your browser." };
  }
}

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/** The Regibee list a cleaned-up wishlist link points to, or null for any other link. */
async function wishlistRegistryId(url: string | null): Promise<string | null> {
  if (!url?.startsWith(`${siteUrl()}/r/`)) return null;
  return (await resolveRegistryLink(url))?.id ?? null;
}

/**
 * When a guest adds their own Regibee wishlist on their RSVP, an event that
 * hides gifts holds it at hidden (src/lib/event-holds-server.ts), so their
 * gifts stay a surprise. It's their own list when the account they're signed
 * in with, or the email on their RSVP, is the list owner's. Anyone else's
 * list is left alone, since a share link can be pasted by anyone.
 */
async function hideReservationsOnOwnWishlist(wishlistUrl: string | null, _guestEmail: string | null) {
  if (!wishlistUrl?.startsWith(`${siteUrl()}/r/`)) return;
  const slug = registrySlugFromLink(wishlistUrl);
  if (!slug) return;
  const registry = await findListBySlug(slug);
  if (!registry) return;
  const changed = await applyEventHolds([registry.id]);
  if (changed.length === 0) return;
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/registry/${registry.id}`);
}

/** A family's people as the RSVP reads them. */
const FAMILY_COLUMNS =
  "id, name, email, token, unnamed, is_kid, rsvp_status, added_by_guest, household_id, max_party_size, in_exchange, wishlist_url, gift_ideas, shipping_address, invited_at, responded_at, answers, invited_by";

type FamilyRow = Pick<
  EventGuest,
  | "id"
  | "name"
  | "email"
  | "token"
  | "unnamed"
  | "is_kid"
  | "rsvp_status"
  | "added_by_guest"
  | "household_id"
  | "max_party_size"
  | "in_exchange"
  | "wishlist_url"
  | "gift_ideas"
  | "shipping_address"
  | "invited_at"
  | "responded_at"
  | "answers"
  | "invited_by"
>;

/** Everyone in a guest's family, them first. */
async function familyRows(eventId: string, guest: FamilyRow): Promise<FamilyRow[]> {
  if (!guest.household_id) return [guest];
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select(FAMILY_COLUMNS)
    .eq("event_id", eventId)
    .eq("household_id", guest.household_id)
    .order("created_at");
  const rows = (data || []) as FamilyRow[];
  return [guest, ...rows.filter((r) => r.id !== guest.id)];
}

type ExchangeChoice = NonNullable<RsvpInput["exchange"]>;

/**
 * What one person's RSVP saves about the gift exchange: whether they're in
 * it, with their wishlist, gift ideas and (when gifts are mailed) shipping
 * address. Empty when the event has no exchange or the RSVP didn't say.
 */
async function exchangeFields(
  exchange: GiftExchange | null,
  status: "yes" | "no" | "maybe",
  given: ExchangeChoice | undefined,
  existing: Pick<EventGuest, "in_exchange"> | null,
): Promise<{ fields: Record<string, unknown> } | { error: string }> {
  if (!exchange || !given) return { fields: {} };
  const fields: Record<string, unknown> = {};
  // Everyone gives everyone: every guest who's coming takes part, with no
  // draw to close it. A draw: guests choose, until names are drawn.
  const everyone = exchangeKind(exchange) === "everyone";
  const wantsIn = everyone ? status !== "no" : exchange.mailed ? status === "yes" : given.join && status !== "no";
  const inExchange = !everyone && exchange.drawn_at ? Boolean(existing?.in_exchange) : wantsIn;
  if (everyone || !exchange.drawn_at) fields.in_exchange = inExchange;
  // A wishlist here is a Regibee list, added after the RSVP, so it takes
  // an account. A Secret Santa's can still be any link.
  if (everyone && (given.wishlistUrl?.trim() || given.giftIdeas?.trim())) return { error: ACCOUNT_FOR_WISH_LIST };
  // When everyone gives everyone, guests add their wishlist after they
  // RSVP (saveEventWishlist), so an RSVP without one keeps what's saved.
  if (inExchange && (!everyone || given.wishlistUrl !== undefined)) {
    const wishlist = readWishlistUrl(given.wishlistUrl);
    if ("error" in wishlist) return { error: wishlist.error };
    fields.wishlist_url = wishlist.url;
    fields.wishlist_registry_id = await wishlistRegistryId(wishlist.url);
  }
  if (inExchange && (!everyone || given.giftIdeas !== undefined)) {
    fields.gift_ideas = given.giftIdeas?.trim().slice(0, 1000) || null;
  }
  // Everyone gives everyone, with mailed gifts: the address comes with the
  // RSVP. Older app builds don't send one, so a missing one keeps what's saved.
  if (inExchange && everyone && exchange.mailed && given.shippingAddress !== undefined) {
    const address = given.shippingAddress.trim().slice(0, 300) || null;
    if (!address) return { error: "Add a shipping address, so the others can mail your gifts." };
    fields.shipping_address = address;
  }
  if (inExchange && !everyone) {
    const address = given.shippingAddress?.trim().slice(0, 300) || null;
    if (exchange.mailed && !address) return { error: "Add a shipping address, so your Secret Santa can mail your gift." };
    fields.shipping_address = exchange.mailed ? address : null;
  }
  return { fields };
}

/**
 * Adds people a family's RSVP added, in their family. An address another
 * guest on the event already has is dropped without a word, so a guest
 * can't find out who else is invited.
 */
async function insertFamilyPeople(
  eventId: string,
  rows: Record<string, unknown>[],
): Promise<{ id: string; name: string; email: string | null; token: string }[]> {
  const added: { id: string; name: string; email: string | null; token: string }[] = [];
  for (const row of rows) {
    let { data, error } = await supabaseAdmin
      .from("event_guests")
      .insert({ ...row, event_id: eventId, token: generateGuestToken(), added_by_guest: true })
      .select("id, name, email, token")
      .single();
    if (error?.code === "23505" && row.email) {
      ({ data, error } = await supabaseAdmin
        .from("event_guests")
        .insert({ ...row, email: null, event_id: eventId, token: generateGuestToken(), added_by_guest: true })
        .select("id, name, email, token")
        .single());
    }
    if (error || !data) {
      console.error("[events] Failed to add someone to a family:", error);
      continue;
    }
    added.push(data);
  }
  return added;
}

/**
 * A guest's RSVP. Needs no account: a guest with a personal link is found by
 * its token, and anyone else can add themselves when the host left open RSVPs
 * on. Returns the guest's token, so the page can show their own link. On an
 * event set to "Ask to join", someone on the plain link sends a request
 * instead (submitJoinRequest), and `requested` says so.
 *
 * Anyone in a family answers for all of them (src/lib/family-rsvp.ts): the
 * form sends `family`, one answer for each person, and can add people to the
 * family or take off people the family added. Each person is their own guest,
 * with their own answer and answers to the questions. Older app builds send
 * one answer with `going`, `people` or `partySize`, which legacyEntries reads.
 *
 * With a gift exchange, the RSVP also says whether each person is in it, with
 * their wishlist, gift ideas and (when gifts are mailed) shipping address.
 * Once names are drawn, nobody joins or leaves from here; the host handles
 * that. Guests can still update their wishlist and address.
 *
 * `confirmationSkipped` says the guest's own confirmation email was over a
 * limit, so none is coming.
 */
export async function submitRsvp(
  input: RsvpInput,
): Promise<Result<{ token: string; waitlisted?: boolean; requested?: boolean; confirmationSkipped?: true }>> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  // A cancelled event, or one whose host closed RSVPs on the reply-by date,
  // takes no answers. The form says so first; this is for a stale page.
  const closed = rsvpClosedReason(event, dateIn(event.time_zone), false);
  if (closed === "cancelled") return { error: "This event is cancelled." };
  if (closed === "deadline") {
    return { error: `RSVPs closed on ${formatEventDate(event.rsvp_by!)}. Get in touch with the host.` };
  }
  const [exchange, sheet] = await Promise.all([getGiftExchange(event.id), getSignupSheet(event.id)]);
  // A meal train has no get-together either: "yes" means "I can help".
  const mealTrain = hidesAddressUntilSignup(event.event_type);
  // A mailed exchange has no get-together: nobody brings anyone.
  const noParty = Boolean(exchange?.mailed) || mealTrain;

  // The guest as they are now, and their family.
  let existing: FamilyRow | null = null;
  if (input.token) {
    await splitEventFamilies(event.id);
    const { data } = await supabaseAdmin
      .from("event_guests")
      .select(FAMILY_COLUMNS)
      .eq("event_id", event.id)
      .eq("token", input.token)
      .maybeSingle();
    if (!data) return { error: "This RSVP link no longer works. Ask the host for a new one." };
    existing = data as FamilyRow;
  }
  if (existing?.rsvp_status === "declined") return { error: "The host couldn't add you to this event." };
  const family = existing ? await familyRows(event.id, existing) : [];
  // Someone new from the plain link stands in as themselves until they're saved.
  const newName = cleanPersonName(input.name);
  const owner: FamilyRow =
    existing ??
    ({
      id: "",
      name: newName || "You",
      email: null,
      token: "",
      unnamed: false,
      is_kid: false,
      rsvp_status: "pending",
      added_by_guest: true,
      household_id: null,
      max_party_size: null,
      in_exchange: false,
      wishlist_url: null,
      gift_ideas: null,
      shipping_address: null,
      invited_at: null,
      responded_at: null,
    } as FamilyRow);
  const people = existing ? family : [owner];

  // Each person's answer, the new way or an older build's.
  const questions = storedQuestions(event.rsvp_questions);
  const sent = Array.isArray(input.family)
    ? input.family.map((e) => (e && typeof e === "object" && e.id === null ? { ...e, id: undefined } : e))
    : null;
  if (!sent && !["yes", "no", "maybe"].includes(input.status)) return { error: "Choose an answer." };
  const entries: FamilyEntry[] = sent
    ? sent.map((e) => (e?.id === "" ? { ...e, id: owner.id } : e)) as FamilyEntry[]
    : legacyEntries({
        owner,
        family: people,
        status: input.status,
        going: input.going,
        people: input.people,
        partySize: input.partySize,
        kidsCount: input.kidsCount,
        answers: input.answers,
        questions,
      });
  const plan = planFamilyRsvp({
    owner,
    family: people,
    entries,
    answers: input.answers,
    questions,
    eventLimit: event.max_party_size,
    askKids: Boolean(event.ask_kids),
    noParty,
  });
  if ("error" in plan) return { error: plan.error };
  const mine = plan.people.find((p) => p.id === owner.id)!;
  const status = mine.status;
  const others = plan.people.filter((p) => p !== mine);
  const exchangeOf = (entry: FamilyEntry | undefined) => (entry as FamilyEntryInput | undefined)?.exchange;
  const entryFor = (person: (typeof plan.people)[number]) =>
    person.id ? entries.find((e) => e.id === person.id) : entries.filter((e) => e.id === undefined)[others.filter((o) => !o.id).indexOf(person)];

  const note = input.note?.trim().slice(0, 1000) || null;
  // The public message is checked before anything is saved, and posted after.
  let publicMessage: string | null = null;
  if (input.publicMessage?.trim()) {
    const cleaned = cleanComment(input.publicMessage);
    if ("error" in cleaned) return { error: cleaned.error };
    publicMessage = event.allow_comments && !event.cancelled_at ? cleaned.body : null;
  }

  // "Ask to join": someone on the plain link asks, and a host approves them.
  // A guest with their own link isn't affected, unless that link is their
  // request's.
  if (existing ? existing.rsvp_status === "requested" : joinMode(event) === "ask") {
    if (!existing && exchange?.drawn_at && exchange.mailed) {
      return { error: "Names for the gift exchange have been drawn, so it's closed to new people. Ask the host." };
    }
    return submitJoinRequest(event, input, { existing, plan, note, questions });
  }

  // With a limit on how many come, a family's "yes" answers fit together or
  // wait together (src/lib/event-rsvp-rules.ts). Someone already waiting
  // keeps their place in line when they answer again.
  const familyIds = new Set(people.map((p) => p.id).filter(Boolean));
  const statuses = event.capacity
    ? admitFamily({
        capacity: event.capacity,
        others: (await getEventGuests(event.id)).filter((g) => !familyIds.has(g.id)),
        people: plan.people.map((p) => ({ status: p.status, current: people.find((r) => r.id === p.id)?.rsvp_status ?? null })),
      })
    : plan.people.map((p) => p.status);
  const savedStatusOf = (person: (typeof plan.people)[number]) => statuses[plan.people.indexOf(person)];
  const savedStatus = savedStatusOf(mine);
  const waitlisted = savedStatus === "waitlist";

  // Sign-ups are the RSVP's, on the guest whose link it is. They're checked
  // before anything is saved. A guest who sent none keeps theirs, unless they
  // can't go.
  const signups =
    sheet && (input.signups !== undefined || status === "no")
      ? readSignups({ ...input, status }, sheet, existing?.id ?? null, event.event_type)
      : null;
  if (signups && "error" in signups) return { error: signups.error };

  // The gift exchange, for each person. The guest whose link it is may send
  // it the older way, as `exchange`.
  const exchangeByPerson = new Map<(typeof plan.people)[number], Record<string, unknown>>();
  for (const person of plan.people) {
    const given = exchangeOf(entryFor(person)) ?? (person === mine ? input.exchange : undefined);
    const saved = people.find((r) => r.id === person.id) ?? null;
    const read = await exchangeFields(exchange, person.status, given, saved);
    if ("error" in read) return { error: plan.people.length > 1 ? `${read.error} (${person.name})` : read.error };
    exchangeByPerson.set(person, read.fields);
  }

  const now = new Date().toISOString();
  const rowFor = (person: (typeof plan.people)[number]): Record<string, unknown> => {
    const saved = savedStatusOf(person);
    const before = people.find((r) => r.id === person.id);
    return {
      rsvp_status: saved,
      party_size: saved === "no" ? 0 : 1,
      kids_count: saved !== "no" && person.kid ? 1 : 0,
      is_kid: person.kid,
      answers: person.answers,
      // Someone already waiting keeps their place in line.
      ...(saved === "waitlist" && before?.rsvp_status === "waitlist" ? {} : { responded_at: now }),
      ...exchangeByPerson.get(person),
    };
  };

  // Everything else is checked. A guest with a link takes their spots before
  // their answer is saved, so a row that filled up meanwhile stops the whole
  // RSVP and nothing changes.
  if (signups && existing) {
    const problem = await saveSignups(event.id, existing.id, signups.claims, sheet!);
    if (problem) return { error: problem };
  }

  let guest: { id: string; name: string; email: string | null; token: string; in_exchange: boolean; wishlist_url: string | null; gift_ideas: string | null };
  let newGuest = false;
  const response: Record<string, unknown> = { ...rowFor(mine), rsvp_note: note };

  if (existing) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .update(response)
      .eq("id", existing.id)
      .select("id, name, email, token, in_exchange, wishlist_url, gift_ideas")
      .maybeSingle();
    if (error || !data) return { error: "This RSVP link no longer works. Ask the host for a new one." };
    guest = data;
  } else {
    if (!event.open_rsvp) {
      return { error: "This event takes RSVPs from the link in your invitation email." };
    }
    // With no get-together, the exchange is the whole event, and it's closed once names are drawn.
    if (exchange?.drawn_at && exchange.mailed) {
      return { error: "Names for the gift exchange have been drawn, so it's closed to new people. Ask the host." };
    }
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!newName) return { error: "Add your name." };
    if (!isEmail(email)) return { error: "Add your email address, so the host can reach you." };

    const { count } = await supabaseAdmin
      .from("event_guests")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);
    if ((count ?? 0) + others.length >= MAX_GUESTS_PER_EVENT) {
      return { error: "This guest list is full. Get in touch with the host." };
    }

    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .insert({ ...response, event_id: event.id, name: newName, email, token: generateGuestToken(), added_by_guest: true })
      .select("id, name, email, token, in_exchange, wishlist_url, gift_ideas")
      .single();
    if (error?.code === "23505") {
      return {
        error:
          "That email is already on the guest list. Open the link in your invitation email to RSVP, or ask the host to send it again.",
      };
    }
    if (error || !data) return { error: "Your RSVP wasn't saved. Try again." };
    // A new guest needs a row before taking spots. If a spot is gone, the
    // row goes too, so trying again starts clean.
    if (signups && signups.claims.length > 0) {
      const problem = await saveSignups(event.id, data.id, signups.claims, sheet!);
      if (problem) {
        await supabaseAdmin.from("event_guests").delete().eq("id", data.id);
        return { error: problem };
      }
    }
    guest = data;
    newGuest = true;
  }

  // The rest of the family: each person's own answer, the people added and
  // the people taken off (src/lib/family-rsvp.ts).
  const householdId = existing?.household_id ?? guest.id;
  const total = people.length - plan.removeIds.length + others.filter((o) => !o.id).length;
  const limit = familyLimit(event.max_party_size, owner.max_party_size, people.length);
  const familyColumns = total >= 2 ? { household_id: householdId, max_party_size: limit > total ? limit : null } : {};
  for (const person of others.filter((o) => o.id)) {
    const editable = people.find((r) => r.id === person.id)?.added_by_guest;
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({
        ...rowFor(person),
        ...familyColumns,
        ...(editable ? { name: person.name, unnamed: person.unnamed } : {}),
        ...(editable && person.email !== undefined ? { email: person.email } : {}),
      })
      .eq("id", person.id!)
      .eq("event_id", event.id);
    // An address another guest has already is dropped: see insertFamilyPeople.
    if (error?.code === "23505" && editable) {
      await supabaseAdmin
        .from("event_guests")
        .update({ ...rowFor(person), ...familyColumns, name: person.name, unnamed: person.unnamed })
        .eq("id", person.id!);
    } else if (error) {
      console.error("[events] Failed to save a family member's RSVP:", error);
    }
  }
  const added = await insertFamilyPeople(
    event.id,
    others
      .filter((o) => !o.id)
      .map((person) => ({
        ...rowFor(person),
        ...familyColumns,
        household_id: householdId,
        name: person.name,
        unnamed: person.unnamed,
        email: person.email ?? null,
        // They came with the family's invitation, so they're its host's guests too.
        invited_at: existing?.invited_at ?? null,
        invited_by: existing?.invited_by ?? null,
      })),
  );
  if (plan.removeIds.length > 0) {
    await supabaseAdmin.from("event_guests").delete().eq("event_id", event.id).in("id", plan.removeIds);
  }
  // The guest whose link it is joins the family too, and its limit.
  if (total >= 2 && (!existing?.household_id || familyColumns.max_party_size !== owner.max_party_size)) {
    await supabaseAdmin.from("event_guests").update(familyColumns).eq("id", guest.id);
  }

  if (publicMessage) await postRsvpComment(event, guest, publicMessage, commentAnswer(savedStatus));

  // A Secret Santa whose person just added a wishlist or gift ideas hears so.
  if (existing && guest.in_exchange && (guest.wishlist_url || guest.gift_ideas)) {
    const before = existing;
    const guestId = guest.id;
    after(() => notifyGiverOfWishlist(event.id, guestId, before));
  }

  if (guest.in_exchange && typeof response.wishlist_url === "string") {
    await hideReservationsOnOwnWishlist(response.wishlist_url, guest.email).catch((err) =>
      console.error("[events] Failed to hide reservations on a wishlist:", err),
    );
  }

  // Someone who was going and isn't now, or a person taken off, may open a
  // spot for someone waiting.
  const wasGoing = people.some(
    (r) => r.rsvp_status === "yes" && (plan.removeIds.includes(r.id) || plan.people.find((p) => p.id === r.id && savedStatusOf(p) !== "yes")),
  );
  if (event.capacity && wasGoing) await admitFromWaitlist(event);

  const coming = plan.people.filter((p) => savedStatusOf(p) !== "no").length;
  // Every email counts against the event's visitor email limit. The guest's
  // own is taken now, so the page can say when none is coming.
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
  const ownEmail = guest.email && (await stillEmailed(event, guest.email)) ? guest.email : null;
  const confirmed = ownEmail ? (await allow(1, ownEmail)) > 0 : false;
  after(async () => {
    const savedSheet = await getSignupSheet(event.id);
    // What the guest signed up for, as it stands after this RSVP.
    const claims: GuestClaim[] = savedSheet ? (claimsByGuest(savedSheet).get(guest.id) ?? []) : [];
    const tasks: Promise<void>[] = [];
    // Each person with an address hears what was saved for them: the guest
    // who answered, and anyone in the family they answered for.
    const toConfirm = [
      ...(guest.email ? [{ person: mine, row: guest }] : []),
      ...others.flatMap((person) => {
        const row = person.id ? people.find((r) => r.id === person.id) : added[others.filter((o) => !o.id).indexOf(person)];
        const email = person.email !== undefined ? person.email : row?.email;
        return row && email && row.token ? [{ person, row: { ...row, email } }] : [];
      }),
    ];
    for (const { person, row } of toConfirm) {
      const fields = exchangeByPerson.get(person) ?? {};
      tasks.push(
        confirmRsvpToGuest({
          allow: person === mine ? takenAllowance(confirmed) : allow,
          event,
          exchange,
          inExchange: fields.in_exchange === true || (person === mine && guest.in_exchange),
          hasWishlist: Boolean(fields.wishlist_url || fields.gift_ideas || (person === mine && (guest.wishlist_url || guest.gift_ideas))),
          guest: { name: person.name, email: row.email as string, token: row.token, unnamed: person.unnamed },
          status: savedStatusOf(person),
          partySize: 1,
          signups: person === mine && savedSheet ? { title: savedSheet.sheet.title, claims: claims.map(describeClaim) } : null,
          answers: answerLines(questions, person.answers),
        }),
      );
    }
    // A push to the event's hosts on phones with notifications on. The
    // event's "Email hosts when someone RSVPs" is only about the email.
    const hostIds = await eventHostIds(event);
    tasks.push(
      sendPush(hostIds, {
        title: rsvpHeadline(event, guest.name, savedStatus),
        // A meal train's helpers don't bring anyone. The message shows here,
        // so one posted to the comments gets no push of its own.
        body: rsvpPushBody({ people: mealTrain ? 1 : coming, message: publicMessage ?? note }),
        path: `/events/${event.id}`,
      }, "rsvp"),
    );
    if (event.email_host_on_rsvp) {
      const summary = summarizeRsvps(await getEventGuests(event.id));
      tasks.push(
        notifyHostOfRsvp({
          allow,
          event,
          hostIds,
          guestName: guest.name,
          status: savedStatus,
          partySize: Math.max(coming, savedStatus === "no" ? 0 : 1),
          note,
          attending: summary.attending,
          pending: summary.pending,
          newGuest,
          signups: claims.map(describeClaim),
          answers: plan.people.flatMap((person) =>
            answerLines(questions, person.answers).map((line) => ({
              ...line,
              label: plan.people.length > 1 ? `${person.name}: ${line.label}` : line.label,
            })),
          ),
        }),
      );
    }
    await Promise.all(tasks);
  });

  track("rsvp_submitted", { guest: true }, { answer: savedStatus });
  revalidateEvent(event);
  return { error: null, token: guest.token, waitlisted, ...(ownEmail && !confirmed ? { confirmationSkipped: true } : {}) };
}

export interface RsvpAnswersInput {
  slug: string;
  /** The guest's personal token, from their invitation link or their RSVP. */
  token: string;
  /**
   * Answers to the questions asked once, by question id. For the guest
   * themselves, also their answers to the questions asked for each person,
   * as a list of one (as older app builds send them). Questions left out are
   * cleared.
   */
  answers: RsvpAnswers;
  /**
   * Each person's own answers to the questions asked for each person, by
   * their guest id: the guest themselves and anyone in their family who's
   * coming. Older app builds leave it out.
   */
  people?: { id: string; answers: RsvpAnswers }[];
}

/**
 * A family's answers to the host's RSVP questions, changed after they RSVP'd:
 * ones they skipped, ones the host added later, or a different meal. Only the
 * answers change. Each person's RSVP and place on the waitlist stay as they
 * are, and nobody is emailed: hosts see the new answers on the guest list.
 * The guest is found by their token, like submitRsvp, and can answer for
 * anyone in their family who's coming.
 */
export async function saveRsvpAnswers(input: RsvpAnswersInput): Promise<Result> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const closed = rsvpClosedReason(event, dateIn(event.time_zone), eventHasPassed(event, yesterday));
  if (closed === "cancelled") return { error: "This event is cancelled." };
  if (closed === "passed") return { error: "This event has passed." };
  if (closed === "deadline") {
    return { error: `RSVPs closed on ${formatEventDate(event.rsvp_by!)}. Get in touch with the host.` };
  }
  if (typeof input.token !== "string" || !input.token) {
    return { error: "This RSVP link no longer works. Ask the host for a new one." };
  }

  const { data: found } = await supabaseAdmin
    .from("event_guests")
    .select(FAMILY_COLUMNS)
    .eq("event_id", event.id)
    .eq("token", input.token)
    .maybeSingle();
  if (!found) return { error: "This RSVP link no longer works. Ask the host for a new one." };
  const guest = found as FamilyRow;
  const isComing = (status: string) => ["yes", "maybe", "waitlist"].includes(status);
  // Someone who can't come, or hasn't answered yet, has no questions to answer.
  if (!isComing(guest.rsvp_status)) return { error: "RSVP first, then answer the questions." };

  const questions = storedQuestions(event.rsvp_questions);
  const once = readAnswers(
    questions.filter((q) => q.per !== "person"),
    input.answers,
    1,
  );
  if ("error" in once) return { error: once.error };
  const family = (await familyRows(event.id, guest)).filter((r) => isComing(r.rsvp_status));
  const given = new Map((Array.isArray(input.people) ? input.people : []).map((p) => [p?.id, p?.answers]));
  for (const person of family) {
    // The guest's own answers can come the older way, with the rest.
    const raw = given.get(person.id) ?? (person.id === guest.id ? input.answers : undefined);
    if (raw === undefined && person.id !== guest.id) {
      // Someone not sent keeps their own answers, with the family's new ones to the questions asked once.
      const keep = Object.fromEntries(
        Object.entries(storedAnswers(person.answers)).filter(([id]) => questions.find((q) => q.id === id)?.per === "person"),
      );
      await supabaseAdmin
        .from("event_guests")
        .update({ answers: { ...once.answers, ...keep } })
        .eq("id", person.id);
      continue;
    }
    const own = readAnswers(
      questions.filter((q) => q.per === "person"),
      raw,
      1,
    );
    if ("error" in own) return { error: family.length > 1 ? `${own.error.replace(/\.$/, "")} for ${person.name}.` : own.error };
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({ answers: { ...once.answers, ...own.answers } })
      .eq("id", person.id);
    if (error) {
      console.error("[events] Failed to save RSVP answers:", error);
      return { error: "Your answers weren't saved. Try again." };
    }
  }
  revalidateEvent(event);
  return { error: null };
}

export interface EventWishlistInput {
  slug: string;
  /** The guest's personal token, from their invitation link or their RSVP. */
  token: string;
  /** One of the signed-in account's own lists. */
  registryId?: string;
  /** Make a new list for the signed-in account, and use it. */
  makeNew?: boolean;
  /**
   * Only "", to take off a link saved before wishlists here needed an
   * account. A link to a list is refused: pick or make a Regibee list.
   */
  url?: string;
  /** Only "", to clear gift ideas saved before. New ones are refused, like a link. */
  giftIdeas?: string;
  /**
   * Another of the signed-in account's own lists to add beside the
   * wishlist, like a list they keep for their child.
   */
  addRegistryId?: string;
  /** One of the guest's other lists to take off the event. */
  removeRegistryId?: string;
}

/**
 * A guest's wishlist on an everyone-gives-everyone event, added after they
 * RSVP: one of their own Regibee lists, or a new one made here. Either needs
 * an account, since the list is theirs. A pasted link or gift ideas are
 * refused; only clearing ones saved before still works. The guest is found
 * by their token, like submitRsvp. Nobody is emailed. Returns the Regibee
 * list now linked, if any.
 *
 * A guest with a wishlist can add more of their own lists beside it
 * (addRegistryId), such as one they keep for their child, and take them off
 * again (removeRegistryId). Those are saved in event_guest_lists.
 */
export async function saveEventWishlist(input: EventWishlistInput): Promise<Result<{ registryId: string | null }>> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  const exchange = await getGiftExchange(event.id);
  if (!exchange || exchangeKind(exchange) !== "everyone") return { error: "This event doesn't use wishlists." };
  if (eventHasPassed(event, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10))) {
    return { error: "This event has passed." };
  }

  const { data: guest } = input.token
    ? await supabaseAdmin
        .from("event_guests")
        .select("id, name, email, in_exchange, wishlist_registry_id, wishlist_url, gift_ideas")
        .eq("event_id", event.id)
        .eq("token", input.token)
        .maybeSingle()
    : { data: null };
  if (!guest) return { error: "This RSVP link no longer works. Ask the host for a new one." };
  if (!guest.in_exchange) return { error: "RSVP that you're coming first, then add your wishlist." };
  // A wishlist here is a Regibee list, so it takes an account.
  if (input.url?.trim() || input.giftIdeas?.trim()) return { error: ACCOUNT_FOR_WISH_LIST };

  // Their other lists. The token is enough to take one off, as it is to
  // clear a wishlist. Adding one takes the account that owns it.
  if (input.removeRegistryId) {
    if (!isUuid(input.removeRegistryId)) return { error: "That list wasn't found. Refresh the page and try again." };
    const { error } = await supabaseAdmin
      .from("event_guest_lists")
      .delete()
      .eq("guest_id", guest.id)
      .eq("registry_id", input.removeRegistryId);
    if (error) {
      console.error("[events] Failed to take off a guest's list:", error);
      return { error: "That list wasn't taken off. Try again." };
    }
    revalidateEvent(event);
    return { error: null, registryId: null };
  }
  if (input.addRegistryId) {
    const { user } = await requireAccount();
    if (!user) return { error: "Log in to use a Regibee list." };
    if (!guest.wishlist_registry_id) return { error: "Add your own wishlist first, then add another list." };
    const { data: list } = isUuid(input.addRegistryId)
      ? await supabaseAdmin
          .from("registries")
          .select("id, slug, owner_id, is_private")
          .eq("id", input.addRegistryId)
          .maybeSingle()
      : { data: null };
    if (!list || list.owner_id !== user.id) return { error: "That list wasn't found. Refresh the page and pick again." };
    if (list.is_private) {
      return { error: "That list is private, so nobody else can open it. Make it link-only in its settings first." };
    }
    if (list.id === guest.wishlist_registry_id) return { error: null, registryId: list.id };
    const existing = await getGuestMoreListIds(guest.id as string);
    if (!existing.includes(list.id) && existing.length >= MAX_MORE_LISTS) {
      return { error: `You can add up to ${MAX_MORE_LISTS} more lists. Take one off first.` };
    }
    const { error } = await supabaseAdmin
      .from("event_guest_lists")
      .upsert({ guest_id: guest.id, registry_id: list.id }, { onConflict: "guest_id,registry_id", ignoreDuplicates: true });
    if (error) {
      console.error("[events] Failed to add a guest's list:", error);
      return { error: "That list wasn't added. Try again." };
    }
    // Like their wishlist, a personal list of their own starts hiding what's
    // been reserved from them. A list kept for a child doesn't.
    await hideReservationsOnOwnWishlist(`${siteUrl()}/r/${list.slug}`, guest.email as string | null).catch((err) =>
      console.error("[events] Failed to hide reservations on a guest's list:", err),
    );
    revalidateEvent(event);
    return { error: null, registryId: list.id };
  }

  const changes: Record<string, unknown> = {};
  let registryId: string | null = null;
  if (input.registryId || input.makeNew) {
    const { user, supabase } = await requireAccount();
    if (!user) return { error: "Log in to use a Regibee list." };
    let list: { id: string; slug: string };
    if (input.makeNew) {
      const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      const firstName = ((profile?.full_name as string | null)?.trim() || (guest.name as string)).split(/\s+/)[0];
      const occasion = occasionFor(event.event_type);
      const made = await insertRegistry(supabase, {
        ownerId: user.id,
        title: listTitleFor(occasion, firstName).slice(0, 120),
        registryType: occasion.list.registryType,
        eventType: occasion.list.eventType,
        eventDate: event.event_date,
        settings: { tax_enabled: false },
      });
      if ("error" in made) {
        console.error("[events] Failed to make a guest's wishlist:", made.error);
        return { error: "Your wishlist wasn't made. Try again." };
      }
      trackListCreated(user.id, occasion.list);
      list = made;
      revalidatePath("/dashboard");
    } else {
      const { data } = await supabaseAdmin
        .from("registries")
        .select("id, slug, owner_id, is_private")
        .eq("id", input.registryId!)
        .maybeSingle();
      if (!data || data.owner_id !== user.id) return { error: "That list wasn't found. Refresh the page and pick again." };
      if (data.is_private) {
        return { error: "That list is private, so nobody else can open it. Make it link-only in its settings first." };
      }
      list = data;
    }
    changes.wishlist_url = `${siteUrl()}/r/${list.slug}`;
    changes.wishlist_registry_id = list.id;
    registryId = list.id;
  } else if (input.url !== undefined) {
    const wishlist = readWishlistUrl(input.url);
    if ("error" in wishlist) return { error: wishlist.error };
    registryId = await wishlistRegistryId(wishlist.url);
    changes.wishlist_url = wishlist.url;
    changes.wishlist_registry_id = registryId;
  }
  if (input.giftIdeas !== undefined) changes.gift_ideas = input.giftIdeas.trim().slice(0, 1000) || null;
  if (Object.keys(changes).length === 0) return { error: null, registryId: null };

  const { error } = await supabaseAdmin.from("event_guests").update(changes).eq("id", guest.id);
  if (error) {
    console.error("[events] Failed to save a guest's wishlist:", error);
    return { error: "Your wishlist wasn't saved. Try again." };
  }
  // Only sends for drawn names, when this is the guest's first wishlist.
  const before = { wishlist_url: guest.wishlist_url as string | null, gift_ideas: guest.gift_ideas as string | null };
  after(() => notifyGiverOfWishlist(event.id, guest.id as string, before));
  // A list that's now the wishlist isn't also one of their other lists.
  if (registryId) {
    await supabaseAdmin.from("event_guest_lists").delete().eq("guest_id", guest.id).eq("registry_id", registryId);
  }
  // Their own list starts hiding what's been reserved from them.
  if (typeof changes.wishlist_url === "string") {
    await hideReservationsOnOwnWishlist(changes.wishlist_url, guest.email as string | null).catch((err) =>
      console.error("[events] Failed to hide reservations on a wishlist:", err),
    );
  }
  revalidateEvent(event);
  return { error: null, registryId };
}

// ── Co-hosts ─────────────────────────────────────────────────

function generateInviteToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

/** A role sent by the page. Older app builds send none, and their co-hosts can edit, as before roles. */
function roleArg(role: unknown): CoHostRole | { error: string } {
  if (role === undefined || role === null) return "edit";
  return isCoHostRole(role) ? role : { error: "Choose what they can do." };
}

/** Emails someone an invitation to co-host, with the role they'll get. */
export async function inviteCoHost(eventId: string, email: string, role?: CoHostRole): Promise<Result<{ photoAsk?: PhotoAsk }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const address = email.trim().toLowerCase();
  if (!isEmail(address)) return { error: "That email address doesn't look right." };
  const chosen = roleArg(role);
  if (typeof chosen !== "string") return chosen;

  const reservation = await reserveEmails(access.user.id, "co_host_invite", 1);
  if (reservation.granted === 0) return { error: noEmailsMessage(reservation) };

  const token = generateInviteToken();
  const { error } = await supabaseAdmin
    .from("event_host_invites")
    .insert({ event_id: eventId, invited_by: access.user.id, email: address, token, role: chosen });
  if (error) {
    await settleEmails(reservation, 0);
    return { error: "The invitation wasn't saved. Try again." };
  }

  const hostName = await hostNameFor(access.event, access.user.id);
  after(() =>
    sendCoHostInvite({ toEmail: address, inviterName: hostName, eventTitle: access.event.title, token, role: chosen }),
  );
  revalidateEvent(access.event);
  return { error: null, ...(await photoAskFor(access.user.id)) };
}

/** A co-host link the host sends themselves. Anyone who opens it before it expires co-hosts with its role. */
export async function createCoHostLink(eventId: string, role?: CoHostRole): Promise<Result<{ token: string; photoAsk?: PhotoAsk }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const chosen = roleArg(role);
  if (typeof chosen !== "string") return chosen;
  const token = generateInviteToken();
  const { error } = await supabaseAdmin
    .from("event_host_invites")
    .insert({ event_id: eventId, invited_by: access.user.id, email: null, token, role: chosen });
  if (error) return { error: "The link wasn't made. Try again." };
  revalidateEvent(access.event);
  return { error: null, token, ...(await photoAskFor(access.user.id)) };
}

export async function revokeCoHostInvite(eventId: string, inviteId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  await supabaseAdmin.from("event_host_invites").delete().eq("id", inviteId).eq("event_id", eventId);
  revalidateEvent(access.event);
  return { error: null };
}

/** The owner removes a co-host, or a co-host of any role leaves. Nobody removes the owner. */
export async function removeCoHost(eventId: string, userId: string): Promise<Result> {
  // A co-host who can only view may leave. Only the owner, who can always
  // edit, removes anyone else.
  const access = await requireEventManager(eventId, "view");
  if (access.error !== null) return { error: access.error };
  if (userId === access.event.owner_id) return { error: "The person who made the event can't be removed." };
  if (!access.isOwner && userId !== access.user.id) {
    return { error: "Only the event's owner can remove other co-hosts." };
  }
  const { error } = await supabaseAdmin.from("event_hosts").delete().eq("event_id", eventId).eq("user_id", userId);
  if (error) return { error: "That didn't work. Try again." };
  revalidateEvent(access.event);
  if (userId === access.user.id) redirect("/dashboard/events");
  return { error: null };
}

/** The owner changes what a co-host can do. */
export async function setCoHostRole(eventId: string, userId: string, role: CoHostRole): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.isOwner) return { error: "Only the event's owner can change what co-hosts can do." };
  if (!isCoHostRole(role)) return { error: "Choose what they can do." };
  if (userId === access.event.owner_id) return { error: "The owner can always edit." };
  const { data, error } = await supabaseAdmin
    .from("event_hosts")
    .update({ role })
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return { error: "That didn't work. Try again." };
  if (!data || data.length === 0) return { error: "They aren't a co-host anymore. Refresh the page." };
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * The owner makes a co-host the event's owner. The old owner stays on as a
 * co-host who can edit. Emails the new owner. Only the owner can cancel or
 * delete an event, so the page asks first.
 */
export async function handOffEvent(eventId: string, userId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.isOwner) return { error: "Only the event's owner can hand it to someone else." };
  if (!canHandOffTo(access.role, { isOwner: userId === access.event.owner_id, isViewer: userId === access.user.id })) {
    return { error: "Choose a co-host to hand it to." };
  }

  const { data: changed, error } = await supabaseAdmin.rpc("hand_off_event", {
    p_event_id: eventId,
    p_from: access.user.id,
    p_to: userId,
  });
  if (error) {
    console.error("[events] Failed to hand off an event:", error);
    return { error: "That didn't work. Refresh the page and try again." };
  }
  if (!changed) return { error: "They aren't a co-host anymore. Refresh the page." };

  const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", access.user.id).maybeSingle();
  const fromName = (profile?.full_name as string | null)?.trim() || "The host";
  const event = access.event;
  after(async () => {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    const toEmail = data.user?.email;
    if (!toEmail) return;
    await sendEventHandedOff({
      toEmail,
      fromName,
      eventId: event.id,
      eventTitle: event.title,
      eventDate: event.event_date,
    });
  });
  revalidateEvent(access.event);
  return { error: null };
}

/** Accepts a co-host invitation for the signed-in person. */
export async function acceptCoHostInvite(token: string): Promise<Result<{ eventId: string }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };

  const { data: invite } = await supabaseAdmin
    .from("event_host_invites")
    .select("id, event_id, email, expires_at, role")
    .eq("token", token)
    .maybeSingle();
  if (!invite || Date.parse(invite.expires_at) < Date.now()) {
    return { error: "This invitation has expired or was taken back. Ask the host for a new one." };
  }
  const { data: event } = await supabaseAdmin.from("events").select("id, slug, owner_id").eq("id", invite.event_id).maybeSingle();
  if (!event) return { error: "That event doesn't exist anymore." };

  if (event.owner_id !== user.id) {
    const role = readCoHostRole(invite.role);
    // Someone who already co-hosts keeps their role, unless the invitation
    // lets them do more. An invitation never takes away what someone could do.
    const { error: insertError } = await supabaseAdmin
      .from("event_hosts")
      .upsert({ event_id: event.id, user_id: user.id, role }, { ignoreDuplicates: true });
    if (insertError) return { error: "That didn't work. Try again." };
    const { error: raiseError } = await supabaseAdmin
      .from("event_hosts")
      .update({ role })
      .eq("event_id", event.id)
      .eq("user_id", user.id)
      .in("role", weakerRoles(role));
    if (raiseError) return { error: "That didn't work. Try again." };
  }
  // An emailed invitation is for one person. A shared link keeps working until it expires.
  if (invite.email) await supabaseAdmin.from("event_host_invites").delete().eq("id", invite.id);

  revalidateEvent(event);
  return { error: null, eventId: event.id };
}

// ── Reusing guests and events ────────────────────────────────

/** Adds the guests of another event the user hosts, skipping anyone already on the list. */
export async function copyGuestsFromEvent(
  eventId: string,
  sourceEventId: string,
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  if (!(await getEventForGuestManager(sourceEventId, access.user.id))) {
    return { error: "You can only copy guests from an event whose guests you manage." };
  }
  // Someone a guest added without a name was their answer, not a guest to invite again.
  const source = (await getEventGuests(sourceEventId)).filter((g) => !g.unnamed);
  const existing = await getEventGuests(eventId, { withRequests: true });
  const emails = await takenAddresses(eventId);
  const names = new Set(existing.filter((g) => !g.email).map((g) => g.name.toLowerCase()));
  const accounts = new Set(existing.map((g) => g.profile_id).filter(Boolean));

  const toAdd = source.filter((g) =>
    g.profile_id && accounts.has(g.profile_id)
      ? false
      : g.email
        ? !emails.has(g.email.toLowerCase())
        : !names.has(g.name.toLowerCase()),
  );
  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }
  if (toAdd.length > 0) {
    // Families stay families, each with a new household id.
    const people = toAdd.map(asPerson);
    const households = newHouseholdIds(people, newHouseholdId);
    const { data: inserted, error } = await supabaseAdmin
      .from("event_guests")
      .insert(people.map((g) => guestRow(eventId, g, access.user.id, households)))
      .select("id");
    if (error) return { error: "The guests weren't added. Try again." };
    // Copied guests keep their tags (src/lib/guest-tags.ts). Rows come back
    // in insert order.
    const newIds = new Map<string, string>();
    (inserted || []).forEach((row, index) => toAdd[index] && newIds.set(toAdd[index].id, row.id as string));
    await copyGuestTags(sourceEventId, eventId, newIds);
  }
  revalidateEvent(access.event);
  return { error: null, added: toAdd.length, alreadyListed: source.length - toAdd.length };
}

/** The "Hosted by" line without the co-hosts who aren't coming along. Names with no account stay. */
function hostsLineFor(old: EventDetails, ownerId: string) {
  const shown = readShownHosts(old.hosts_shown);
  if (!shown) return { hosted_by: old.hosted_by, hosts_shown: null };
  return shownHostsColumns(shown.filter((h) => !h.user_id || h.user_id === ownerId), null, null);
}

/** Counts a list made along with an event, or from one. These start with the default access. */
function trackListCreated(userId: string, list: { registryType: string; eventType: string | null }) {
  track(
    "list_created",
    { userId },
    { occasion: list.eventType ?? list.registryType, access: DEFAULT_LIST_VISIBILITY },
  );
}

/**
 * A copy of an event, owned by `ownerId`. `plan` is the new date and what
 * comes along (src/lib/plan-again.ts). Without one, it's a year later with
 * everything. The guests are `guests` (their answers cleared), or the old
 * event's unless given. Its other dates move as far as the event does. A gift
 * exchange keeps its exclusions between people who are still invited, and
 * avoids this time's pairs when it draws next time (repeated_from).
 */
async function copyEvent(
  old: EventDetails,
  ownerId: string,
  opts: { guests?: GroupMember[]; groupId?: string | null; plan?: PlanAgainOptions | null } = {},
): Promise<Result<{ id: string }>> {
  const bring = new Set<PlanPart>(opts.plan?.bring ?? PLAN_PARTS);
  // The copy keeps its group only when its new owner owns that group, and
  // only with its guests.
  const groupId =
    opts.groupId !== undefined
      ? opts.groupId
      : old.group_id && bring.has("guests") && (await getGroupForOwner(old.group_id, ownerId))
        ? old.group_id
        : null;

  // A meal train can have no day of its own, only its sign-up sheet's. Then
  // the date picked is the first of those.
  const firstSlot = old.event_date
    ? null
    : ((await getSignupSheet(old.id))?.items.map((i) => i.slot_date).filter((d): d is string => Boolean(d)).sort()[0] ?? null);
  const oldDate = old.event_date ?? firstSlot;
  const newDate = opts.plan ? opts.plan.date : yearLater(oldDate);
  // A mailed gift exchange can have only a day for the draw, which moves a year with the rest.
  const move = oldDate || opts.plan ? dateMover(oldDate, newDate) : (date: string | null) => yearLater(date);

  const rsvpSettings = {
    rsvp_by: move(old.rsvp_by),
    max_party_size: old.max_party_size,
    open_rsvp: old.open_rsvp,
    capacity: old.capacity ?? null,
    close_at_rsvp_by: old.close_at_rsvp_by ?? false,
    ...(old.ask_to_join && { ask_to_join: true }),
    email_host_on_rsvp: old.email_host_on_rsvp,
    ...(old.retry_bounced_emails && { retry_bounced_emails: true }),
    ask_kids: old.ask_kids,
    rsvp_questions: storedQuestions(old.rsvp_questions),
    remind_day_before: old.remind_day_before ?? true,
    auto_rsvp_reminder: old.auto_rsvp_reminder ?? true,
    show_guest_list: old.show_guest_list ?? false,
    allow_comments: old.allow_comments ?? false,
    ...(old.guest_list_shows && old.guest_list_shows !== "going_maybe" && { guest_list_shows: old.guest_list_shows }),
    // Null keeps the single choice above.
    guest_list_groups: old.guest_list_groups ?? null,
    ...(old.guest_list_after_rsvp && { guest_list_after_rsvp: true }),
    ...(old.feed_rsvps === false && { feed_rsvps: false }),
    ...(old.feed_times === false && { feed_times: false }),
  };
  // What a new event starts with (createEvent and the event form).
  const newRsvpSettings = {
    rsvp_questions: defaultQuestions(occasionDefaults(old.event_type)?.questions),
    ask_kids: occasionDefaults(old.event_type)?.askKids ?? false,
    show_guest_list: true,
    allow_comments: true,
  };

  const { data: copy, error } = await supabaseAdmin
    .from("events")
    .insert({
      owner_id: ownerId,
      slug: generateEventSlug(old.title),
      event_type: old.event_type,
      title: old.title,
      // Someone on it who doesn't host the copy shows by name, with no link (src/lib/shown-hosts.ts).
      ...(bring.has("co_hosts") ? { hosted_by: old.hosted_by, hosts_shown: old.hosts_shown ?? null } : hostsLineFor(old, ownerId)),
      event_date: firstSlot ? null : newDate,
      start_time: old.start_time,
      end_time: old.end_time,
      time_zone: old.time_zone,
      ...(bring.has("place") && {
        location_name: old.location_name,
        location_address: old.location_address,
        location_place_id: old.location_place_id ?? null,
        video_url: old.video_url ?? null,
        ...(old.hide_address && { hide_address: true }),
      }),
      ...(bring.has("message") && { message: old.message }),
      ...(bring.has("design") && {
        image_url: old.image_url,
        theme_color: old.theme_color ?? null,
        header_pattern: old.header_pattern ?? null,
        title_font: old.title_font ?? null,
        ...(old.design && { design: old.design }),
      }),
      ...(bring.has("rsvps") ? rsvpSettings : newRsvpSettings),
      ...(bring.has("gifts") && {
        gift_note: old.gift_note,
        ...(old.hide_gifts === false && { hide_gifts: false }),
      }),
      repeated_from: old.id,
      group_id: groupId,
    })
    .select("id, slug")
    .single();
  if (error || !copy) {
    console.error("[events] Failed to copy event:", error);
    return { error: "The new event wasn't made. Try again." };
  }

  const [oldGuests, registries, exchange, exclusions, hostRows] = await Promise.all([
    getEventGuests(old.id),
    getEventRegistries(old.id),
    getGiftExchange(old.id),
    getExchangeExclusions(old.id),
    supabaseAdmin.from("event_hosts").select("user_id, role").eq("event_id", old.id),
  ]);

  // The new guest ids for the old guests, to carry exclusions over. Copied
  // guests match by position. A new list matches by email, or by name.
  // Someone a guest added without a name was their answer, not a guest to invite again.
  const carried = bring.has("guests") ? oldGuests.filter((g) => !g.unnamed) : [];
  const people: Person[] = opts.guests ? newPeople([], opts.guests.map(groupPerson)) : carried.map(asPerson);
  const newIds = new Map<string, string>();
  if (people.length > 0) {
    // Families stay families, each with a new household id.
    const households = newHouseholdIds(people, newHouseholdId);
    const { data: inserted } = await supabaseAdmin
      .from("event_guests")
      .insert(
        // Each guest stays with whoever added them, so a co-host who comes
        // along can still change the ones they added.
        people.map((g, i) => guestRow(copy.id, g, opts.guests ? ownerId : (carried[i].invited_by ?? null), households)),
      )
      .select("id, name, email");
    const rows = (inserted || []) as { id: string; name: string; email: string | null }[];
    if (opts.guests) {
      const byKey = new Map(rows.map((row) => [personKey(row), row.id]));
      for (const guest of oldGuests) {
        const id = byKey.get(personKey(guest));
        if (id) newIds.set(guest.id, id);
      }
    } else {
      // Rows come back in insert order.
      rows.forEach((row, index) => newIds.set(carried[index].id, row.id));
    }
  }
  const newIdFor = (oldId: string) => newIds.get(oldId);
  // The guests who carry over keep their tags (src/lib/guest-tags.ts).
  await copyGuestTags(old.id, copy.id, newIds);

  // Co-hosts carry over, each with their role. Whoever made the copy owns it;
  // if that was a co-host, the old owner becomes a co-host of the new one.
  if (bring.has("co_hosts")) {
    const roles = new Map((hostRows.data || []).map((h) => [h.user_id as string, h.role as string]));
    roles.set(old.owner_id, "edit");
    roles.delete(ownerId);
    if (roles.size > 0) {
      await supabaseAdmin
        .from("event_hosts")
        .insert([...roles].map(([id, role]) => ({ event_id: copy.id, user_id: id, role })));
    }
  }

  if (bring.has("gifts") && registries.length > 0) {
    await supabaseAdmin.from("event_registries").insert(
      registries.map((r, index) => ({ event_id: copy.id, registry_id: r.id, linked_by: ownerId, sort_order: index })),
    );
  }

  // With no date picked, the sheet's own days move a year, so they aren't in the past.
  if (bring.has("signups")) await copySignupSheet(old.id, copy.id, newDate ? move : (date) => yearLater(date));

  if (bring.has("exchange") && exchange) {
    await supabaseAdmin.from("gift_exchanges").insert({
      event_id: copy.id,
      budget: exchange.budget,
      draw_by: move(exchange.draw_by),
      mailed: exchange.mailed,
      ...(exchange.family_can_draw ? { family_can_draw: true } : {}),
      ...(exchange.kind ? { kind: exchange.kind } : {}),
      ...(exchange.address_audience ? { address_audience: exchange.address_audience } : {}),
    });
    const pairs = exclusions
      .map((x) => [newIdFor(x.guest_a), newIdFor(x.guest_b)] as const)
      .filter((pair): pair is readonly [string, string] => Boolean(pair[0] && pair[1]))
      .map(([a, b]) => orderedPair(a, b));
    if (pairs.length > 0) {
      await supabaseAdmin
        .from("exchange_exclusions")
        .insert(pairs.map(([a, b]) => ({ event_id: copy.id, guest_a: a, guest_b: b })));
    }
  }

  await hideReservationsOnLinkedLists(copy.id, ownerId);

  track("event_created", { userId: ownerId }, { occasion: old.event_type });
  revalidatePath("/dashboard/events");
  return { error: null, id: copy.id };
}

/**
 * "Plan it again": a copy of the event on the date the host picked, with the
 * parts they ticked (src/lib/plan-again.ts). Guests' answers are cleared, and
 * a gift exchange avoids this time's pairs when it draws next time. Older app
 * builds send no options: a year later, with everything.
 */
export async function planEventAgain(eventId: string, options?: PlanAgainOptions): Promise<Result<{ id: string }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const plan = readPlanOptions(options);
  if (plan && "error" in plan) return { error: plan.error };
  return copyEvent(access.event, access.user.id, { plan });
}

// ── Groups ───────────────────────────────────────────────────

/**
 * "Save as a group": a new group with this event's guests in it. The event
 * remembers the group, so the group's page lists it. With a tag, only the
 * guests who have it go in the group, such as "Family". Groups don't keep
 * tags: they're the event's.
 */
export async function saveGuestListAsGroup(
  eventId: string,
  name: string,
  tagId?: string | null,
): Promise<Result<{ groupId: string }>> {
  const access = await requireEventManager(eventId, "guests");
  if (access.error !== null) return { error: access.error };
  let guests = await getEventGuests(eventId);
  if (typeof tagId === "string" && tagId) {
    const { tags, byGuest } = await getEventTags(eventId);
    if (!tags.some((tag) => tag.id === tagId)) return { error: "That tag wasn't found." };
    guests = guestsWithTag(withTagIds(guests, byGuest), tagId);
    if (guests.length === 0) return { error: "Nobody has that tag." };
  }
  if (guests.length === 0) return { error: "Add guests first." };
  const created = await createGroupFor(access.user.id, name, guestsAsPeople(guests));
  if (created.error !== null) return { error: created.error };
  revalidatePath(`/dashboard/groups/${created.id}`);
  // The event remembers the group only when its owner made it, so a
  // co-host's group never gets a hold on someone else's event.
  if (!access.event.group_id && access.event.owner_id === access.user.id) {
    await supabaseAdmin.from("events").update({ group_id: created.id }).eq("id", eventId);
  }
  revalidateEvent(access.event);
  return { error: null, groupId: created.id };
}

/**
 * Guests as people for a group, each with their family and own address.
 * People added without a name stay behind: they were a guest's answer.
 * Each guest's account link comes along, so an email the host can't see on
 * the guest list stays private on the group's page too.
 */
function guestsAsPeople(guests: EventGuest[]): Person[] {
  return guests.filter((g) => !g.unnamed).map(asPerson);
}

/**
 * "Save to a group": puts the chosen guests in one of the host's groups, or a
 * new one named `newGroupName`, so they're quick to invite next time.
 * Families go in as families, and anyone already in the group is skipped.
 * Unlike "Save as a group", the event doesn't remember the group: only some
 * of its guests are in it.
 */
export async function addGuestsToGroup(
  eventId: string,
  guestIds: string[],
  groupId: string | null,
  newGroupName?: string | null,
): Promise<Result<{ groupId: string; added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  const wanted = new Set(Array.isArray(guestIds) ? guestIds.filter((id) => typeof id === "string") : []);
  const canChange = await guestsHostCanChange(eventId, access.role, access.user.id);
  const guests = (await getEventGuests(eventId)).filter((g) => wanted.has(g.id) && canChange(g.id));
  if (guests.length === 0) return { error: "Choose guests first." };
  const people = guestsAsPeople(guests);

  if (typeof groupId === "string" && groupId) {
    const group = await getGroupForOwner(groupId, access.user.id);
    if (!group) return { error: "You can only add to your own groups." };
    const result = await addPeopleToGroup(groupId, people);
    if (result.error !== null) return { error: result.error };
    revalidatePath(`/dashboard/groups/${groupId}`);
    revalidatePath("/dashboard/events");
    return { error: null, groupId, added: result.added, alreadyListed: result.alreadyListed };
  }

  const created = await createGroupFor(access.user.id, newGroupName ?? "", people);
  if (created.error !== null) return { error: created.error };
  revalidatePath(`/dashboard/groups/${created.id}`);
  revalidatePath("/dashboard/events");
  const added = newPeople([], people).length;
  return { error: null, groupId: created.id, added, alreadyListed: people.length - added };
}

/** "Invite a group": adds a group's people to the guest list, skipping anyone already on it. */
export async function inviteGroupToEvent(
  eventId: string,
  groupId: string,
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId, "add");
  if (access.error !== null) return { error: access.error };
  const group = await getGroupForOwner(groupId, access.user.id);
  if (!group) return { error: "You can only invite your own groups." };

  const [members, existing] = await Promise.all([getGroupMembers(groupId), getEventGuests(eventId, { withRequests: true })]);
  const toAdd = newPeople(existing, members.map(groupPerson));
  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }
  if (toAdd.length > 0) {
    // Families stay families, each with a new household id.
    const households = newHouseholdIds(toAdd, newHouseholdId);
    const { error } = await supabaseAdmin.from("event_guests").insert(toAdd.map((g) => guestRow(eventId, g, access.user.id, households)));
    if (error) return { error: "The guests weren't added. Try again." };
  }
  if (!access.event.group_id && access.event.owner_id === access.user.id) {
    await supabaseAdmin.from("events").update({ group_id: groupId }).eq("id", eventId);
  }
  revalidateEvent(access.event);
  revalidatePath(`/dashboard/groups/${groupId}`);
  return { error: null, added: toAdd.length, alreadyListed: members.length - toAdd.length };
}

/**
 * Starts this year's gift exchange inside a group: an event with the group's
 * people as guests and a gift exchange turned on. When the group had an
 * exchange before, this copies the newest one a year later, so it keeps its
 * budget, exclusions and co-hosts and avoids last year's pairs. The guests
 * are whoever is in the group now. Returns the new event's id.
 *
 * `kind` is how a first exchange works: "draw" names or "everyone" gives
 * everyone. Anything else, or nothing, draws names, which is what older
 * phone app builds expect. A copy keeps last year's kind instead.
 */
export async function startGroupExchange(groupId: string, kind?: unknown): Promise<Result<{ id: string }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const group = await getGroupForOwner(groupId, user.id);
  if (!group) return { error: "That group wasn't found." };
  const members = await getGroupMembers(groupId);
  if (members.length === 0) return { error: "Add people to the group first." };

  // The group's newest exchange that this person still hosts. One that isn't
  // over yet is this year's: open it instead of starting another.
  let last: EventDetails | null = null;
  for (const candidate of (await listGroupEvents(groupId)).filter((e) => e.hasExchange)) {
    const found = await getEventForManager(candidate.id, user.id);
    if (!found) continue;
    if (!candidate.finished) return { error: null, id: candidate.id };
    last = found.event;
    break;
  }
  if (last) {
    const copied = await copyEvent(last, user.id, { guests: members, groupId });
    if (copied.error === null) revalidatePath(`/dashboard/groups/${groupId}`);
    return copied;
  }

  const title = `${group.name} gift exchange`.slice(0, 120);
  const { data: event, error } = await supabaseAdmin
    .from("events")
    .insert({
      owner_id: user.id,
      slug: generateEventSlug(title),
      event_type: "gift_exchange",
      title,
      group_id: groupId,
      // The group is the guest list, so only invited people can RSVP.
      open_rsvp: false,
    })
    .select("id")
    .single();
  if (error || !event) {
    console.error("[events] Failed to start a group exchange:", error);
    return { error: "The gift exchange wasn't made. Try again." };
  }
  // The column's default is "draw", so only "everyone" needs sending.
  await supabaseAdmin
    .from("gift_exchanges")
    .insert({ event_id: event.id, ...(kind === "everyone" ? { kind: "everyone" } : {}) });
  const people = newPeople([], members.map(groupPerson));
  const households = newHouseholdIds(people, newHouseholdId);
  await supabaseAdmin.from("event_guests").insert(people.map((m) => guestRow(event.id, m, user.id, households)));
  track("event_created", { userId: user.id }, { occasion: "gift_exchange" });
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/groups/${groupId}`);
  return { error: null, id: event.id };
}

// ── Gift exchange ────────────────────────────────────────────

async function requireExchange(eventId: string) {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error } as const;
  const exchange = await getGiftExchange(eventId);
  if (!exchange) return { error: "This event doesn't have a gift exchange. Turn it on from Edit." } as const;
  return { ...access, exchange } as const;
}

/** The host puts a guest in the exchange or takes them out, before names are drawn. */
export async function setExchangeParticipant(eventId: string, guestId: string, inExchange: boolean): Promise<Result> {
  const access = await requireExchange(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.exchange.drawn_at) {
    return { error: "Names have been drawn. Undo the draw to change who's in." };
  }
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ in_exchange: inExchange })
    .eq("id", guestId)
    .eq("event_id", eventId);
  if (error) return { error: "That didn't save. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

/** Two guests who won't draw each other, such as partners. */
export async function addExchangeExclusion(eventId: string, guestA: string, guestB: string): Promise<Result> {
  const access = await requireExchange(eventId);
  if (access.error !== null) return { error: access.error };
  if (guestA === guestB) return { error: "Pick two different people." };
  const guests = await getEventGuests(eventId);
  if (!guests.some((g) => g.id === guestA) || !guests.some((g) => g.id === guestB)) {
    return { error: "Those people aren't both on the guest list." };
  }
  const [a, b] = orderedPair(guestA, guestB);
  const { error } = await supabaseAdmin
    .from("exchange_exclusions")
    .upsert({ event_id: eventId, guest_a: a, guest_b: b }, { ignoreDuplicates: true });
  if (error) return { error: "That didn't save. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

export async function removeExchangeExclusion(eventId: string, guestA: string, guestB: string): Promise<Result> {
  const access = await requireExchange(eventId);
  if (access.error !== null) return { error: access.error };
  const [a, b] = orderedPair(guestA, guestB);
  await supabaseAdmin.from("exchange_exclusions").delete().eq("event_id", eventId).eq("guest_a", a).eq("guest_b", b);
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * Last time's pairs, from the event this one was copied from, matched to
 * this event's guests by email address, or by name for guests without one.
 */
async function previousPairs(event: EventDetails, participants: EventGuest[]): Promise<Pair[]> {
  if (!event.repeated_from) return [];
  const before = await getEventGuests(event.repeated_from);
  const keyOf = (g: Pick<EventGuest, "email" | "name">) => (g.email ? `e:${g.email.toLowerCase()}` : `n:${g.name.toLowerCase()}`);
  const now = new Map(participants.map((g) => [keyOf(g), g.id]));
  const byId = new Map(before.map((g) => [g.id, g]));
  const pairs: Pair[] = [];
  for (const giver of before) {
    const receiver = giver.giftee_id ? byId.get(giver.giftee_id) : null;
    if (!receiver) continue;
    const giverNow = now.get(keyOf(giver));
    const receiverNow = now.get(keyOf(receiver));
    if (giverNow && receiverNow) pairs.push([giverNow, receiverNow]);
  }
  return pairs;
}

async function clearDraw(eventId: string) {
  await supabaseAdmin.from("event_guests").update({ giftee_id: null }).eq("event_id", eventId).not("giftee_id", "is", null);
  await supabaseAdmin.from("gift_exchanges").update({ drawn_at: null }).eq("event_id", eventId);
}

/**
 * Draws names and emails each person who they're giving to. The host never
 * sees who drew whom: each person sees only their own on their RSVP link.
 * With `again`, it clears the last draw first, for when people joined or
 * left afterwards.
 */
export async function drawExchangeNames(
  eventId: string,
  { again = false }: { again?: boolean } = {},
): Promise<Result<{ emailed: number; withoutEmail: number }>> {
  const access = await requireExchange(eventId);
  if (access.error !== null) return { error: access.error };
  if (exchangeKind(access.exchange) === "everyone") {
    return { error: "Everyone gives everyone, so there are no names to draw." };
  }
  if (access.exchange.drawn_at && !again) return { error: "Names have already been drawn." };

  const guests = await getEventGuests(eventId);
  const participants = guests.filter((g) => g.in_exchange);
  if (participants.length < MIN_EXCHANGE_PARTICIPANTS) {
    return { error: `A gift exchange needs at least ${MIN_EXCHANGE_PARTICIPANTS} people. ${participants.length} have joined so far.` };
  }
  const ids = new Set(participants.map((g) => g.id));
  const exclusions = (await getExchangeExclusions(eventId))
    .filter((x) => ids.has(x.guest_a) && ids.has(x.guest_b))
    .map((x) => [x.guest_a, x.guest_b] as Pair);
  // People in one family don't draw each other, unless the host lets them.
  if (!access.exchange.family_can_draw) {
    for (const a of participants) {
      for (const b of participants) {
        if (a.id < b.id && a.household_id && a.household_id === b.household_id) exclusions.push([a.id, b.id]);
      }
    }
  }
  const result = drawNames({
    people: participants.map((g) => g.id),
    exclusions,
    previous: await previousPairs(access.event, participants),
  });
  if (!result.ok) {
    return {
      error:
        result.reason === "too_few"
          ? `A gift exchange needs at least ${MIN_EXCHANGE_PARTICIPANTS} people.`
          : "These exclusions leave someone with nobody to draw. Remove one and try again.",
    };
  }

  // Everyone with an email gets theirs, or nobody does: a half-emailed draw
  // leaves some people without a name to buy for. A kid with no address gets
  // theirs at each address in their family, with their own link.
  const live = withStopped(guests, access.event);
  const sendTo = participants.flatMap((giver) => {
    const self = live.find((g) => g.id === giver.id);
    if (self?.email && !self.email_stopped) return [{ giver, email: self.email }];
    return familyOf(giver, live)
      .filter((g) => g.id !== giver.id && g.email && !g.email_stopped)
      .map((g) => ({ giver, email: g.email as string }));
  });
  const withEmail = sendTo.length;
  const reservation = await reserveEmails(access.user.id, "exchange", withEmail, { allOrNothing: true });
  if (withEmail > 0 && reservation.granted === 0) {
    return {
      error: reservation.failed ? noEmailsMessage(reservation) : notEnoughLeftMessage(withEmail, reservation.left, "draw"),
    };
  }

  // Claim the draw against the drawn_at this request read, so two hosts
  // pressing the button at once can't both draw, or clear each other's draw
  // after its emails went out.
  const claim = supabaseAdmin
    .from("gift_exchanges")
    .update({ drawn_at: new Date().toISOString() })
    .eq("event_id", eventId);
  const { data: claimed } = await (access.exchange.drawn_at
    ? claim.eq("drawn_at", access.exchange.drawn_at)
    : claim.is("drawn_at", null)
  ).select("event_id");
  if (!claimed || claimed.length === 0) {
    await settleEmails(reservation, 0);
    return { error: "Names were just drawn. Refresh the page." };
  }

  // Each person is drawn once (a unique index), so the old pairs go first.
  await supabaseAdmin.from("event_guests").update({ giftee_id: null }).eq("event_id", eventId).not("giftee_id", "is", null);
  for (const [giverId, receiverId] of result.matches) {
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({ giftee_id: receiverId })
      .eq("id", giverId)
      .eq("event_id", eventId);
    if (error) {
      console.error("[events] Failed to save a draw:", error);
      await clearDraw(eventId);
      await settleEmails(reservation, 0);
      return { error: "The draw wasn't saved. Try again." };
    }
  }

  const byId = new Map(participants.map((g) => [g.id, g]));
  const recipients = sendTo.map(({ giver, email }) => ({
    giver: { ...giver, email },
    giftee: byId.get(result.matches.get(giver.id)!)!,
  }));
  const reached = new Set(sendTo.map((r) => r.giver.id));
  const exchange = { ...access.exchange, drawn_at: new Date().toISOString() } as GiftExchange;
  const hostName = await hostNameFor(access.event, access.user.id);
  after(() =>
    sendExchangeAssignments({
      event: access.event,
      exchange,
      hostName,
      replyTo: access.user.email ?? null,
      redraw: again,
      pairs: recipients,
    }),
  );

  revalidateEvent(access.event);
  return { error: null, emailed: reached.size, withoutEmail: participants.length - reached.size };
}

/** Clears the draw, so the host can change who's in and draw again. */
export async function undoExchangeDraw(eventId: string): Promise<Result> {
  const access = await requireExchange(eventId);
  if (access.error !== null) return { error: access.error };
  await clearDraw(eventId);
  revalidateEvent(access.event);
  return { error: null };
}

// ── "What are you planning?" ─────────────────────────────────

/** How many days a meal train from the picker starts with. */
const MEAL_TRAIN_DAYS = 7;

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export interface PlanInput {
  /** An occasion id from src/lib/occasions.ts. */
  occasion: string;
  audience: Audience;
  /** Who it's for: "Remi", "Alex & Sam". Not asked for everyone or no one. */
  name?: string;
  gifts: GiftPlan;
  /**
   * With a new gift list: false makes only the list, with no event. The New
   * pickers always make an event and no longer send it. Making a list from
   * the Saved tab (src/lib/actions/saved.ts) and older app builds send false.
   */
  invitation?: boolean;
  /** The share link to link, for "link". */
  linkUrl?: string;
  /** For "link": one of your own lists, picked instead of pasting its link. */
  registryId?: string;
  /** Who to ask, for "ask". */
  askEmail?: string;
  /**
   * The list the picker was opened from ("Plan an event" on a list's page).
   * It's linked to the event whatever the gift plan. Older app builds don't
   * send it.
   */
  fromListId?: string;
  /** The event's title, or the list's when there's no event. */
  title: string;
  /** YYYY-MM-DD, or empty. */
  date?: string;
}

/**
 * The picker's last step: makes everything a plan needs in one go. That's an
 * event, a gift list, or both, linked together, with the gift plan set up: a
 * linked list, an emailed request for the honoree's list, a name draw, or a
 * "No gifts" note. Returns where to go next: the event's page, or the list's
 * when there's no event.
 */
export async function startPlan(input: PlanInput): Promise<Result<{ href: string }>> {
  const { user, supabase, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };

  if (!isOccasionId(input.occasion)) return { error: "Choose what you're planning." };
  const occasion = occasionFor(input.occasion);
  if (!(occasion.audiences as readonly Audience[]).includes(input.audience)) return { error: "Choose who it's for." };
  if (!giftPlansFor(input.audience, occasion).includes(input.gifts)) return { error: "Choose how gifts work." };

  const name = input.name?.trim().slice(0, 100) ?? "";
  if (nameLabelFor(input.audience) && !name && input.gifts === "ask") return { error: "Add their name." };
  const title = input.title.trim().slice(0, 120);
  if (!title) return { error: "Give it a name." };
  const date = input.date?.trim() ?? "";
  if (date && (!DATE_PATTERN.test(date) || Number(date.slice(0, 4)) < 1000)) {
    return { error: "That date doesn't look right." };
  }
  const withEvent = input.gifts !== "new_list" || input.invitation !== false;

  // Check what can fail before anything is saved.
  let linked: { id: string } | null = null;
  if (input.gifts === "link" && input.registryId) {
    if (!(await canManageRegistry(user.id, input.registryId))) return { error: "Pick one of your lists, or paste a link." };
    linked = { id: input.registryId };
  } else if (input.gifts === "link") {
    const link = input.linkUrl?.trim() ?? "";
    if (!registrySlugFromLink(link)) return { error: "Paste a registry link, like regibee.com/r/remi-and-max-1a2b." };
    linked = await resolveRegistryLink(link);
    if (!linked) return { error: "No registry has that link. Check it and try again." };
  }
  const askEmail = input.askEmail?.trim().toLowerCase() ?? "";
  if (input.gifts === "ask" && !isEmail(askEmail)) return { error: "Add their email address, so we can ask them." };
  const fromList = input.fromListId ? { id: input.fromListId } : null;
  if (fromList && !(await canManageRegistry(user.id, fromList.id))) return { error: "That list isn't one of yours." };

  // A new gift list, owned by whoever is making the plan.
  let list: { id: string } | null = null;
  if (input.gifts === "new_list") {
    const settings: Record<string, unknown> = { tax_enabled: false };
    // A parent keeps their child's list and sees what's been reserved (#97).
    if (input.audience === "child") settings.for_child = true;
    const made = await insertRegistry(supabase, {
      ownerId: user.id,
      title: withEvent ? listTitleFor(occasion, name).slice(0, 120) : title,
      registryType: occasion.list.registryType,
      eventType: occasion.list.eventType,
      eventDate: date || null,
      honoreeNames: name || null,
      settings,
    });
    if ("error" in made) {
      console.error("[plan] Failed to make a list:", made.error);
      return { error: "Your list wasn't made. Try again." };
    }
    list = made;
    trackListCreated(user.id, occasion.list);
    revalidatePath("/dashboard");
    if (!withEvent) return { error: null, href: `/dashboard/registry/${made.id}` };
  }

  const defaults = "defaults" in occasion ? occasion.defaults : undefined;
  // A meal train has no day of its own: the date is its first drop-off day.
  const mealTrain = hidesAddressUntilSignup(occasion.id);
  const { data: event, error } = await supabaseAdmin
    .from("events")
    .insert({
      owner_id: user.id,
      slug: generateEventSlug(title),
      event_type: occasion.id,
      title,
      event_date: mealTrain ? null : date || null,
      ask_kids: Boolean(defaults?.askKids),
      rsvp_questions: defaultQuestions(defaults?.questions),
      // "No gifts" puts nothing about gifts on the invitation, not even the occasion's note.
      gift_note: input.gifts === "no_gifts" ? null : (defaults?.giftNote ?? null),
    })
    .select("*")
    .single();
  if (error || !event) {
    console.error("[plan] Failed to make an event:", error);
    return { error: list ? "Your list was made, but the event wasn't. Plan the event from the list's page." : "The event wasn't made. Try again." };
  }
  const saved = event as EventDetails;
  track("event_created", { userId: user.id }, { occasion: occasion.id });

  // From here the event exists. Anything that fails to save shows as missing
  // on its page, where the host can add it from Edit.
  const linkIds = [...new Set([fromList?.id, list?.id, linked?.id].filter((id): id is string => Boolean(id)))];
  if (linkIds.length > 0) await saveRegistryLinks(saved, linkIds, user.id);
  if (input.gifts === "everyone") {
    await saveExchange(saved.id, { enabled: true, kind: "everyone", budget: null, draw_by: null, mailed: false });
  } else if (input.gifts === "exchange" || defaults?.exchange === "draw") {
    await saveExchange(saved.id, { enabled: true, kind: "draw", budget: null, draw_by: null, mailed: false });
  }
  await hideReservationsOnLinkedLists(saved.id, user.id);
  // A potluck or a meal train always starts with its sheet, like a gift exchange with its draw.
  if (input.gifts === "signup" || defaults?.signup) {
    // A meal train with a first day starts with a dinner each day for a week.
    const week = mealTrain && date ? rowsForDays(date, addDays(date, MEAL_TRAIN_DAYS - 1), "Dinner") : null;
    await insertSignupSheet(saved.id, defaults?.signup ?? "potluck", week ?? []);
  }
  // The event is made either way. Over today's email limit, the request to
  // make a list isn't saved or sent.
  const askReservation = input.gifts === "ask" ? await reserveEmails(user.id, "list_request", 1) : null;
  if (askReservation && askReservation.granted === 0) {
    console.warn("[plan] Didn't ask for a list: over the email limit or the check failed.");
  }
  if (askReservation && askReservation.granted > 0) {
    const token = crypto.randomBytes(24).toString("hex");
    const { error: requestError } = await supabaseAdmin.from("event_list_requests").insert({
      event_id: saved.id,
      requested_by: user.id,
      name: name || askEmail,
      email: askEmail,
      token,
    });
    if (requestError) {
      console.error("[plan] Failed to save a list request:", requestError);
      await settleEmails(askReservation, 0);
    } else {
      const hostName = await hostNameFor(saved, user.id);
      after(() =>
        sendListRequest({
          toEmail: askEmail,
          honoreeName: name || "there",
          hostName,
          eventTitle: saved.title,
          eventDate: saved.event_date,
          listNoun: occasion.list.noun,
          token,
          replyTo: user.email ?? null,
        }),
      );
    }
  }

  revalidateEvent(saved);
  return { error: null, href: `/dashboard/events/${saved.id}` };
}

/**
 * Emails the person an event is for again, with the same link to make their
 * list. It counts against the host's daily emails, like the first one.
 */
export async function resendListRequest(eventId: string, requestId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };
  const { data: request } = await supabaseAdmin
    .from("event_list_requests")
    .select("name, email, token, fulfilled_at")
    .eq("id", requestId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!request) return { error: "That request was cancelled." };
  if (request.fulfilled_at) return { error: `${request.name} already made their list.` };

  const reservation = await reserveEmails(access.user.id, "list_request", 1);
  if (reservation.granted === 0) return { error: noEmailsMessage(reservation) };
  const hostName = await hostNameFor(access.event, access.user.id);
  after(() =>
    sendListRequest({
      toEmail: request.email,
      // With no name given, the request is saved under their address.
      honoreeName: request.name === request.email ? "there" : request.name,
      hostName,
      eventTitle: access.event.title,
      eventDate: access.event.event_date,
      listNoun: occasionFor(access.event.event_type).list.noun,
      token: request.token,
      replyTo: access.user.email ?? null,
    }),
  );
  return { error: null };
}

/** Takes back a request that's still waiting. The emailed link stops working. */
export async function cancelListRequest(eventId: string, requestId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  // Only while it's waiting: once they've made a list, it stays on the event.
  const { data: deleted, error } = await supabaseAdmin
    .from("event_list_requests")
    .delete()
    .eq("id", requestId)
    .eq("event_id", eventId)
    .is("fulfilled_at", null)
    .select("id");
  if (error) return { error: "That didn't work. Try again." };
  revalidateEvent(access.event);
  if (!deleted || deleted.length === 0) return { error: "That request isn't waiting anymore. Reload the page." };
  return { error: null };
}

/**
 * Someone an event is for makes the gift list its host asked for. The list is
 * theirs, of the kind the occasion calls for, and it's linked to the event at
 * once, and the host gets an email. Each request makes one list. Returns the
 * new list's id.
 */
export async function acceptListRequest(token: string): Promise<Result<{ registryId: string }>> {
  const { user, supabase, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };

  const { data: request } = await supabaseAdmin
    .from("event_list_requests")
    .select("id, event_id, requested_by, name, registry_id, fulfilled_at")
    .eq("token", token)
    .maybeSingle();
  if (!request) return { error: "This link doesn't work anymore. Ask the host to send it again." };
  if (request.fulfilled_at) return { error: "A list was already made from this link." };

  const { data: eventRow } = await supabaseAdmin.from("events").select("*").eq("id", request.event_id).maybeSingle();
  if (!eventRow) return { error: "That event isn't on Regibee anymore." };
  const event = eventRow as EventDetails;
  const occasion = occasionFor(event.event_type);

  // Claim the request first, so two clicks can't make two lists.
  const { data: claimed } = await supabaseAdmin
    .from("event_list_requests")
    .update({ fulfilled_at: new Date().toISOString() })
    .eq("id", request.id)
    .is("fulfilled_at", null)
    .select("id");
  if (!claimed || claimed.length === 0) return { error: "A list was already made from this link." };

  const made = await insertRegistry(supabase, {
    ownerId: user.id,
    title: listTitleFor(occasion, request.name).slice(0, 120),
    registryType: occasion.list.registryType,
    eventType: occasion.list.eventType,
    eventDate: event.event_date,
    honoreeNames: request.name,
    settings: { tax_enabled: false },
  });
  if ("error" in made) {
    console.error("[plan] Failed to make a requested list:", made.error);
    await supabaseAdmin.from("event_list_requests").update({ fulfilled_at: null }).eq("id", request.id);
    return { error: "Your list wasn't made. Try again." };
  }
  trackListCreated(user.id, occasion.list);

  const { count } = await supabaseAdmin
    .from("event_registries")
    .select("registry_id", { count: "exact", head: true })
    .eq("event_id", event.id);
  const { error: linkError } = await supabaseAdmin.from("event_registries").insert({
    event_id: event.id,
    registry_id: made.id,
    linked_by: request.requested_by,
    sort_order: count ?? 0,
  });
  if (linkError) console.error("[plan] Failed to link a requested list:", linkError);
  await supabaseAdmin.from("event_list_requests").update({ registry_id: made.id }).eq("id", request.id);
  await hideReservationsOnLinkedLists(event.id, user.id);

  // Tell whoever asked, or the owner when they don't host it anymore. The
  // email says the list is on the invitation, so it only goes when it is.
  if (!linkError && !event.cancelled_at) {
    const asker = request.requested_by as string | null;
    const hostId = asker && (await getEventForManager(event.id, asker)) ? asker : event.owner_id;
    if (hostId !== user.id) {
      after(() =>
        sendListMade({
          hostId,
          honoreeName: request.name,
          listNoun: occasion.list.noun,
          eventId: event.id,
          eventTitle: event.title,
        }),
      );
    }
  }

  revalidateEvent(event);
  revalidatePath("/dashboard");
  return { error: null, registryId: made.id };
}
