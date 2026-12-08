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
import { noEmailsMessage, reserveEmails, settleEmails, visitorEmailAllowance } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import {
  canManageRegistry,
  getEventForEditor,
  getEventForManager,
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
import { sendAudience } from "@/lib/event-sends";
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
import { cleanPhone } from "@/lib/text-invites";
import { dateIn } from "@/lib/event-updates";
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
import { settingsAfterJoiningExchange } from "@/lib/gifts";
import { isUuid } from "@/lib/extension";
import { newGuestIds, newPeople, personKey, type GroupMember, type Person } from "@/lib/groups";
import {
  cleanMembers,
  membersToStore,
  extraSpots,
  goingMembers,
  householdLimit,
  householdParty,
  isHousehold,
  planCombine,
  storedMembers,
  withGoing,
  type HouseholdMember,
  type MemberInput,
} from "@/lib/households";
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
} from "@/lib/email";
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
  storedQuestions,
  type RsvpAnswers,
} from "@/lib/rsvp-questions";
import { cleanParty, partyKids, partyNames, partyToSave, storedParty, type PartyPerson } from "@/lib/rsvp-party";
import {
  notifyGiverOfWishlist,
  notifyRegistryLinked,
  sendCoHostInvite,
  sendEventHandedOff,
  sendExchangeAssignments,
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
import { insertRegistry } from "@/lib/registry-create";
import {
  copyFamilyEmails,
  copyGroupFamilyEmails,
  getFamilyEmailRows,
  rowsByGuest,
  saveFamilyEmails,
  savePartyEmails,
  takenAddresses,
  withCopies,
} from "@/lib/family-emails-server";
import {
  addressCount,
  fitAddresses,
  memberEmailProblem,
  membersForHost,
  partyEmailProblem,
  withoutFamilyEmail,
} from "@/lib/family-emails";
import { keepOnlyHosts, readShownHosts, shownHostsColumns, shownHostsProblem, type ShownHost } from "@/lib/shown-hosts";
import { VIEW_ONLY_ERROR, canHandOffTo, isCoHostRole, readCoHostRole, type CoHostRole } from "@/lib/event-host-roles";
import { canAskForEmailChange, emailChangeProblem, readRequestedEmail } from "@/lib/guest-email-change";

type Result<T = object> = ({ error: null } & T) | { error: string };

// ── Access ───────────────────────────────────────────────────

/**
 * The signed-in account and the event, when they host it. Every action that
 * changes an event goes through here. By default it refuses a co-host who
 * can only view (src/lib/event-host-roles.ts). Pass "view" only for what a
 * view-only co-host may do: leaving the event.
 */
async function requireEventManager(eventId: string, need: "edit" | "view" = "edit") {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  if (need === "edit" && !found.canEdit) return { error: VIEW_ONLY_ERROR } as const;
  return { error: null, user, ...found } as const;
}

function revalidateEvent(event: Pick<EventDetails, "id" | "slug">) {
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/events/${event.id}`);
  revalidatePath(`/e/${event.slug}`);
}

/**
 * A new guest row. The account link comes along only when there is one, for
 * someone invited from a follow (src/lib/guest-emails.ts), so the email
 * stays private on the copy too.
 */
function guestRow(eventId: string, person: Person) {
  const members = storedMembers(person.members);
  return {
    event_id: eventId,
    name: person.name,
    email: person.email,
    token: generateGuestToken(),
    ...(person.profile_id ? { profile_id: person.profile_id } : {}),
    // A family stays one invitation, with nobody's answer carried over.
    ...(isHousehold(members) ? { members: members.map(({ going: _going, ...m }) => m) } : {}),
  };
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
  return {
    enabled: true,
    kind,
    budget: text(formData, "exchangeBudget", 40),
    draw_by: kind === "draw" ? drawBy : null,
    mailed,
    ...(kind === "everyone" && mailed && isAddressAudience(rawAudience) ? { address_audience: rawAudience } : {}),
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
 * On an everyone-gives-everyone event, the lists linked to it start hiding
 * what's been reserved from their owners, the same as a guest's own wishlist
 * (hideReservationsOnOwnWishlist). Guests are told nobody sees what's been
 * reserved from their own list until the day after. Only lists `userId` owns
 * change: whoever links a list, or switches the event to everyone gives
 * everyone, decides only for their own lists. Run it after the links and the
 * exchange are saved.
 */
async function hideReservationsOnLinkedLists(eventId: string, userId: string) {
  const exchange = await getGiftExchange(eventId);
  if (!exchange || exchangeKind(exchange) !== "everyone") return;
  const { data: links } = await supabaseAdmin.from("event_registries").select("registry_id").eq("event_id", eventId);
  const ids = (links || []).map((l) => l.registry_id as string);
  if (ids.length === 0) return;
  const { data: lists } = await supabaseAdmin
    .from("registries")
    .select("id, registry_type, settings")
    .in("id", ids)
    .eq("owner_id", userId);
  let changed = false;
  for (const list of lists || []) {
    const settings = settingsAfterJoiningExchange(list);
    if (!settings) continue;
    const { error } = await supabaseAdmin.from("registries").update({ settings }).eq("id", list.id);
    if (error) {
      console.error("[events] Failed to hide reservations on a linked list:", error);
      continue;
    }
    changed = true;
    revalidatePath(`/dashboard/registry/${list.id}`);
  }
  if (changed) revalidatePath("/dashboard");
}

/** Finds a registry from a pasted link, so the event form can show its name before saving. */
export async function lookupRegistryLink(
  link: string,
): Promise<Result<{ registry: { id: string; title: string; honoree: string | null } }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  if (!registrySlugFromLink(link)) return { error: "Paste a registry link, like regibee.com/r/remi-and-max-1a2b." };
  const found = await resolveRegistryLink(link);
  if (!found) return { error: "No registry has that link. Check it and try again." };
  return { error: null, registry: { id: found.id, title: found.title, honoree: found.honoree } };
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
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
  const random = [...crypto.randomBytes(8)].map((b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join("");
  return base ? `${base}-${random}` : random;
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

  revalidateEvent(access.event);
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
  const toEmail = admitted.filter((g) => movedIds.has(g.id) && g.email);
  if (toEmail.length === 0) return;
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
  after(async () => {
    // A family's people with their own address hear it too (src/lib/family-emails.ts).
    for (const guest of await withCopies(event, toEmail)) {
      await notifyWaitlistAdmitted({
        allow,
        event,
        guest: { name: guest.name, email: guest.email!, token: guest.token, copies: guest.copies },
        partySize: guest.party_size,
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
  // A family's people with their own address hear it too (src/lib/family-emails.ts).
  const toTell = await withCopies(access.event, cancellationRecipients(access.event, withStopped(guests, access.event)));
  let emailed = 0;
  if (toTell.length > 0) {
    // Addresses the host typed count against the host's daily allowance. Past
    // it, the event is still cancelled, and its page says so.
    const reservation = await reserveEmails(access.user.id, "cancellation", addressCount(toTell));
    const { sent, emails } = await sendEventCancelledEmails({
      event: { ...access.event, cancel_note: cancelNote },
      hostName,
      replyTo: access.user.email ?? null,
      guests: fitAddresses(toTell, reservation.granted).map((g) => ({
        name: g.name,
        email: g.email!,
        token: g.token,
        copies: g.copies,
      })),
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
  // A family's people with their own address get it too (src/lib/family-emails.ts).
  let recipients = await withCopies(nextEvent, changeRecipients(withStopped(guests, nextEvent), audience));
  const emailCount = addressCount(recipients);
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
            name: g.name,
            email: g.email,
            token: g.token,
            signedUp: signedUp.has(g.id),
            copies: g.copies,
          })),
        })
      : { sent: 0, emails: 0, error: null };
  await settleEmails(reservation, emails);
  // Nothing went out, so the host tries again rather than posting it twice.
  if (overLimit === "refuse" && sent === 0 && error) return { error };
  const when = nextEvent.event_date
    ? [formatEventDate(nextEvent.event_date), formatEventTime(nextEvent)].filter(Boolean).join(", ")
    : formatEventTime(nextEvent);
  const { error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: nextEvent.id,
    sent_by: sender.id,
    kind: "change",
    audience,
    subject: `${changeSummary(parts)}: ${nextEvent.title}`.slice(0, 150),
    body: changeNotice(parts, when),
    recipients: sent,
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
  // A cancelled event already told them. A family's people with their own
  // address hear it too, read now since they go with the event.
  const toTell = access.event.cancelled_at
    ? []
    : await withCopies(access.event, cancellationRecipients(access.event, withStopped(guests, access.event)));

  const { error } = await supabaseAdmin.from("events").delete().eq("id", eventId);
  if (error) return { error: "The event wasn't deleted. Try again." };

  if (toTell.length > 0) {
    // These are addresses the host typed, so they count against the host's
    // daily allowance. Past it, the event is still deleted.
    const reservation = await reserveEmails(access.user.id, "cancellation", addressCount(toTell));
    const recipients = fitAddresses(toTell, reservation.granted).map((g) => ({
      name: g.name,
      email: g.email!,
      token: g.token,
      copies: g.copies,
    }));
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
  guests: (ParsedGuest & { phone?: string | null })[],
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };

  const cleaned: { name: string; email: string | null; phone: string | null; members: HouseholdMember[] }[] = [];
  for (const guest of guests.slice(0, MAX_GUESTS_PER_EVENT)) {
    const name = typeof guest.name === "string" ? guest.name.trim().slice(0, 100) : "";
    const email = typeof guest.email === "string" && guest.email.trim() ? guest.email.trim().toLowerCase() : null;
    // A number from the phone's contacts, for texting the guest their link.
    const phone = cleanPhone(guest.phone);
    if (!name) continue;
    if (email && !isEmail(email)) return { error: `"${email}" isn't an email address.` };
    if (phone === "invalid") return { error: `${name}'s phone number doesn't look right.` };
    // A family: one invitation naming each person (src/lib/households.ts),
    // and any person's own address (src/lib/family-emails.ts).
    const members = cleanMembers(Array.isArray(guest.members) ? guest.members : null);
    if ("error" in members) return { error: members.error };
    cleaned.push({ name, email, phone, members: withoutFamilyEmail(members.members, email) });
  }
  if (cleaned.length === 0) return { error: "Add a name for each guest." };

  // Someone who asked to join already has a row with their email: the host
  // approves them in Requests instead. A family person's own address counts
  // as on the list too.
  const [existing, familyRows] = await Promise.all([getEventGuests(eventId, { withRequests: true }), getFamilyEmailRows(eventId)]);
  const knownEmails = new Set(
    [...existing.map((g) => g.email?.toLowerCase()), ...familyRows.map((row) => row.email)].filter((e): e is string => Boolean(e)),
  );
  const toAdd: ((typeof cleaned)[number] & { token: string })[] = [];
  let alreadyListed = 0;
  for (const guest of cleaned) {
    if (guest.email && knownEmails.has(guest.email)) {
      alreadyListed += 1;
      continue;
    }
    const problem = memberEmailProblem(guest.members, guest.email, knownEmails);
    if (problem) return { error: problem };
    if (guest.email) knownEmails.add(guest.email);
    for (const m of guest.members) if (m.email) knownEmails.add(m.email);
    toAdd.push({ ...guest, token: generateGuestToken() });
  }

  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }

  if (toAdd.length > 0) {
    const { data: added, error } = await supabaseAdmin
      .from("event_guests")
      .insert(
        toAdd.map((guest) => ({
          event_id: eventId,
          name: guest.name,
          email: guest.email,
          // Sent only when there is one, so adding guests still works on a
          // database the 20261129072350 migration hasn't reached.
          ...(guest.phone ? { phone: guest.phone } : {}),
          ...(guest.members.length > 0 ? { members: membersToStore(guest.members) } : {}),
          token: guest.token,
        })),
      )
      .select("id, token");
    if (error) {
      console.error("[events] Failed to add guests:", error);
      return { error: "The guests weren't added. Try again." };
    }
    const idByToken = new Map(((added || []) as { id: string; token: string }[]).map((g) => [g.token, g.id]));
    for (const guest of toAdd) {
      const guestId = idByToken.get(guest.token);
      if (!guestId || !guest.members.some((m) => m.email)) continue;
      const saved = await saveFamilyEmails(eventId, guestId, guest.members);
      if (saved.error) return { error: `${guest.name} was added, but not everyone's email. Open them to try again.` };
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
  const access = await requireEventManager(eventId);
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
    // Guests' addresses and their family's people's (src/lib/family-emails.ts).
    takenAddresses(eventId, null),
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
    const { error } = await supabaseAdmin.from("event_guests").insert(toAdd.map((g) => guestRow(eventId, g)));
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
    /** How many people this guest can RSVP for. Null uses the event's limit. */
    maxPartySize?: number | null;
    /**
     * The people on a family's invitation (src/lib/households.ts), with the
     * ids they came with. Null or fewer than two makes it one guest again.
     * Missing, as from an older phone app, keeps them.
     */
    members?: MemberInput[] | null;
  },
): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };

  const name = changes.name.trim().slice(0, 100);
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
    .select(changes.members === undefined ? "profile_id, email" : "profile_id, email, members, rsvp_status, party_size, kids_count")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  const saved = current as unknown as Pick<EventGuest, "profile_id" | "email" | "members" | "rsvp_status" | "party_size" | "kids_count"> | null;
  // A family's people keep their answers when renamed. Someone taken off
  // who said they're going takes their place in the party with them.
  let household: Record<string, unknown> = {};
  // The family's people as saved, with their own addresses (src/lib/family-emails.ts).
  let familyMembers: HouseholdMember[] | null = null;
  if (changes.members !== undefined && saved) {
    const rows = await getFamilyEmailRows(eventId, [guestId]);
    const emailOf = new Map(rows.map((row) => [row.member_id, row.email]));
    const before = storedMembers(saved.members).map((m) => (emailOf.has(m.id) ? { ...m, email: emailOf.get(m.id) } : m));
    const cleaned = cleanMembers(changes.members, before);
    if ("error" in cleaned) return { error: cleaned.error };
    // A person whose address is the family's gets everything already.
    const familyEmail = saved.profile_id ? saved.email : email;
    const after = withoutFamilyEmail(cleaned.members, familyEmail);
    if (after.some((m) => m.email)) {
      const problem = memberEmailProblem(after, familyEmail, await takenAddresses(eventId, guestId));
      if (problem) return { error: problem };
    }
    familyMembers = after;
    household = { members: after.length > 0 ? membersToStore(after) : null };
    const counted = saved.rsvp_status === "yes" || saved.rsvp_status === "maybe" || saved.rsvp_status === "waitlist";
    if (counted && before.some((m) => typeof m.going === "boolean")) {
      const extras = Math.max(saved.party_size - goingMembers(before).length, 0);
      const extraKids = Math.max(saved.kids_count - goingMembers(before).filter((m) => m.kid).length, 0);
      const party = after.length > 0 ? householdParty(after, extras, extraKids) : { partySize: Math.max(extras, 1), kidsCount: extraKids };
      household.party_size = Math.max(party.partySize, 1);
      household.kids_count = Math.min(party.kidsCount, household.party_size as number);
    }
  }
  const fromAccount = Boolean(saved?.profile_id);
  // A new address hasn't been sent anything, so what the old one's emails
  // did no longer applies (src/lib/guest-opens.ts).
  const newAddress = !fromAccount && Boolean(saved) && (saved?.email ?? null) !== email;
  if (!fromAccount && email && !isEmail(email)) return { error: "That email address doesn't look right." };

  const saveGuest = async (): Promise<{ error: string | null }> => {
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({
        ...(fromAccount ? { name } : { name, email }),
        ...(newAddress && { email_delivered_at: null, email_bounced_at: null, email_opened_at: null }),
        ...(phone !== undefined && { phone }),
        ...(partyLimit !== undefined && { max_party_size: partyLimit }),
        ...household,
      })
      .eq("id", guestId)
      .eq("event_id", eventId);
    if (!error) return { error: null };
    return {
      error: error.code === "23505" ? "Another guest already has that email address." : "The guest wasn't saved. Try again.",
    };
  };
  // The people's own addresses save around the guest's, so one can move
  // between a person and the family in one save.
  const { error } = familyMembers ? await saveFamilyEmails(eventId, guestId, familyMembers, saveGuest) : await saveGuest();
  if (error) return { error };
  revalidateEvent(access.event);
  return { error: null };
}

/** A guest's own party limit as a host sent it: null for the event's, or 1 to 20. */
function readPartyLimit(value: unknown): number | null | "invalid" {
  if (value === null) return null;
  const limit = Number(value);
  return Number.isInteger(limit) && limit >= 1 && limit <= MAX_PARTY_SIZE_LIMIT ? limit : "invalid";
}

/** For a host who heard back by phone or in person. Sends no email. */
export async function setGuestRsvp(
  eventId: string,
  guestId: string,
  status: RsvpStatus,
  partySize: number,
  /**
   * For a family: the ids of the people going. partySize then counts them
   * and any others. Missing, as from an older phone app, keeps who's going.
   */
  goingIds?: string[] | null,
): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!["pending", "yes", "no", "maybe"].includes(status)) return { error: "Choose an answer." };

  let size =
    status === "no" ? 0 : Math.min(Math.max(Math.round(partySize) || 1, 1), MAX_PARTY_SIZE_LIMIT);
  // A family: who's going decides the party. A host can still add others.
  const household: Record<string, unknown> = {};
  const { data: current } = await supabaseAdmin
    .from("event_guests")
    .select("members, kids_count, party")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  const members = storedMembers((current as { members?: unknown } | null)?.members);
  if (isHousehold(members)) {
    const ids = Array.isArray(goingIds) ? goingIds.filter((id): id is string => typeof id === "string") : null;
    const after = withGoing(members, ids, status);
    if ((status === "yes" || status === "maybe") && ids && goingMembers(after).length === 0) {
      return { error: "Pick who's coming, or choose Can't go." };
    }
    household.members = after;
    if ((status === "yes" || status === "maybe") && ids) {
      const going = goingMembers(after);
      const party = householdParty(after, Math.max(size - going.length, 0), 0);
      size = Math.min(Math.max(party.partySize, 1), MAX_PARTY_SIZE_LIMIT);
      household.kids_count = Math.min(party.kidsCount, size);
    }
  }
  // The people the guest named stay, as far as the new size has room for them
  // (src/lib/rsvp-party.ts).
  const base = Array.isArray(household.members) ? Math.max(goingMembers(household.members as HouseholdMember[]).length, 1) : 1;
  const party = storedParty((current as { party?: unknown } | null)?.party).slice(0, Math.max(size - base, 0));
  // A request to join is approved or declined, never set by hand: approving
  // tells the person they're in.
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({
      rsvp_status: status,
      party_size: status === "pending" ? 1 : size,
      responded_at: status === "pending" ? null : new Date().toISOString(),
      party: status === "yes" || status === "maybe" ? (party.length > 0 ? party : null) : null,
      ...household,
    })
    .eq("id", guestId)
    .eq("event_id", eventId)
    .not("rsvp_status", "in", "(requested,declined)")
    .select("id");
  if (error) return { error: "The RSVP wasn't saved. Try again." };
  if (!saved || saved.length === 0) return { error: "Approve or decline this request instead." };
  // The people still in the party keep their own addresses; the rest lose them.
  await savePartyEmails({
    eventId,
    guestId,
    guestEmail: null,
    party: status === "yes" || status === "maybe" ? party : [],
    keep: true,
  });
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };
  const event = access.event;

  const { data: row } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, email, token, rsvp_status, requested_status, party_size, responded_at")
    .eq("id", guestId)
    .eq("event_id", event.id)
    .maybeSingle();
  if (!row || !isRequest(row.rsvp_status as string)) return { error: "That request wasn't found. It may have been answered already." };
  const request = row as Pick<EventGuest, "id" | "name" | "email" | "token" | "rsvp_status" | "requested_status" | "party_size">;

  const [guests, exchange] = await Promise.all([getEventGuests(event.id), getGiftExchange(event.id)]);
  const status = approvedStatus({ capacity: event.capacity, guests, request });
  const update: Record<string, unknown> = { rsvp_status: status, responded_at: new Date().toISOString() };
  // Everyone gives everyone: every guest who's coming takes part.
  if (exchange && exchangeKind(exchange) === "everyone") update.in_exchange = true;
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update(update)
    .eq("id", request.id)
    .in("rsvp_status", ["requested", "declined"])
    .select("id");
  if (error || !saved || saved.length === 0) return { error: "The request wasn't approved. Try again." };

  if (request.email) {
    const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
    const guest = { name: request.name, email: request.email, token: request.token };
    after(() => notifyJoinApproved({ allow, event, guest, status, partySize: request.party_size }));
  }
  revalidateEvent(event);
  return { error: null, status };
}

/**
 * A host turns down a request to join. The row stays as 'declined', so the
 * same email can't ask again and a host can still approve it later. Sends
 * the person a short email.
 */
export async function declineJoinRequest(eventId: string, guestId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const event = access.event;
  const { data: saved, error } = await supabaseAdmin
    .from("event_guests")
    .update({ rsvp_status: "declined" })
    .eq("id", guestId)
    .eq("event_id", event.id)
    .eq("rsvp_status", "requested")
    .select("name, email");
  if (error) return { error: "The request wasn't declined. Try again." };
  const declined = saved?.[0] as { name: string; email: string | null } | undefined;
  if (!declined) return { error: "That request wasn't found. It may have been answered already." };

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
  const { data: eventRow } = await supabaseAdmin.from("events").select("*").eq("slug", input.slug).maybeSingle();
  if (!eventRow) return { error: "This event wasn't found." };
  const event = eventRow as EventDetails;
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
  const access = await requireEventManager(eventId);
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
  const access = await requireEventManager(eventId);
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
    existingId: string | null;
    partySize: number;
    kidsCount: number;
    party: PartyPerson[] | null;
    note: string | null;
    answers: RsvpAnswers;
    questions: ReturnType<typeof storedQuestions>;
  },
): Promise<Result<{ token: string; requested: true }>> {
  if (input.status === "no") {
    return { error: request.existingId ? "Your request is with the host. Get in touch with them to take it back." : "Choose an answer." };
  }
  const answer = input.status;
  const row = {
    rsvp_status: "requested",
    requested_status: answer,
    party_size: request.partySize,
    kids_count: request.kidsCount,
    party: request.party && request.party.length > 0 ? partyToSave(request.party) : null,
    rsvp_note: request.note,
    answers: request.answers,
    responded_at: new Date().toISOString(),
  };

  let guest: { id: string; name: string; token: string };
  if (request.existingId) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .update(row)
      .eq("id", request.existingId)
      .eq("rsvp_status", "requested")
      .select("id, name, token")
      .maybeSingle();
    if (error || !data) return { error: "Your request wasn't saved. Try again." };
    guest = data;
  } else {
    const name = input.name?.trim().slice(0, 100) ?? "";
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!name) return { error: "Add your name." };
    if (!isEmail(email)) return { error: "Add your email address, so the host can reach you." };
    const { count } = await supabaseAdmin
      .from("event_guests")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);
    if ((count ?? 0) >= MAX_GUESTS_PER_EVENT) {
      return { error: "This guest list is full. Get in touch with the host." };
    }
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .insert({ ...row, event_id: event.id, name, email, token: generateGuestToken(), added_by_guest: true })
      .select("id, name, token")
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

  // Only a new request tells the hosts. Changing one that's waiting doesn't.
  if (!request.existingId) {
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
          body: request.partySize > 1 && !hidesAddressUntilSignup(event.event_type) ? `${request.partySize} people` : undefined,
          path: `/events/${event.id}`,
        }, "join_request"),
        notifyHostsOfJoinRequest({
          allow,
          event,
          hostIds,
          guestName: guest.name,
          answer,
          partySize: request.partySize,
          note: request.note,
          waiting: waiting ?? 1,
          answers: answerLines(request.questions, request.answers, guest.name, [], request.party ? partyNames(request.party) : null),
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
  const access = await requireEventManager(eventId);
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const { error } = await supabaseAdmin.from("event_guests").delete().eq("id", guestId).eq("event_id", eventId);
  if (error) return { error: "The guest wasn't removed. Try again." };
  await admitFromWaitlist(access.event);
  revalidateEvent(access.event);
  return { error: null };
}

// ── Sending ──────────────────────────────────────────────────

/**
 * "Combine into one invitation": makes one family out of guests the host
 * picked (planCombine in src/lib/households.ts). The family keeps one guest's
 * row, with its link, answer and tags, and gets the others' tags and people.
 * The others are removed, so a link one of them was sent stops working; the
 * page says so before the host confirms. Everyone's address comes along: a
 * removed guest's becomes their person's own (src/lib/family-emails.ts).
 * Sends nothing.
 */
export async function combineGuests(eventId: string, guestIds: string[]): Promise<Result<{ guestId: string }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const ids = [...new Set((Array.isArray(guestIds) ? guestIds : []).filter((id) => isUuid(id)))];
  if (ids.length < 2) return { error: "Pick two or more guests to combine." };

  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, email, rsvp_status, invited_at, in_exchange, members, created_at")
    .eq("event_id", eventId)
    .in("id", ids)
    .order("created_at");
  const guests = (data || []) as (Pick<EventGuest, "id" | "name" | "email" | "rsvp_status" | "invited_at" | "in_exchange" | "members">)[];
  if (guests.length !== ids.length) return { error: "Some of those guests were removed. Reload the page and try again." };
  const familyRows = rowsByGuest(await getFamilyEmailRows(eventId, ids));
  const plan = planCombine(
    guests.map((g) => ({
      ...g,
      memberEmails: Object.fromEntries((familyRows.get(g.id) ?? []).map((row) => [row.member_id, row.email])),
    })),
  );
  if (plan.error !== null) return { error: plan.error };

  // The others' tags move to the family before their rows go.
  const { data: tagRows } = await supabaseAdmin
    .from("event_guest_tags")
    .select("tag_id")
    .eq("event_id", eventId)
    .in("guest_id", plan.removeIds);
  const moved = [...new Set((tagRows || []).map((row) => row.tag_id as string))];
  if (moved.length > 0) {
    await supabaseAdmin
      .from("event_guest_tags")
      .upsert(
        moved.map((tagId) => ({ guest_id: plan.keepId, tag_id: tagId, event_id: eventId })),
        { onConflict: "guest_id,tag_id", ignoreDuplicates: true },
      );
  }

  const { error: removeError } = await supabaseAdmin
    .from("event_guests")
    .delete()
    .eq("event_id", eventId)
    .in("id", plan.removeIds);
  if (removeError) return { error: "The guests weren't combined. Try again." };

  const kept = guests.find((g) => g.id === plan.keepId)!;
  const saveFamily = async (): Promise<{ error: string | null }> => {
    const { error } = await supabaseAdmin
      .from("event_guests")
      .update({
        name: plan.name,
        members: membersToStore(plan.members),
        // An address that came from a removed guest hasn't been sent anything yet.
        ...(plan.email !== kept.email ? { email: plan.email, email_delivered_at: null, email_bounced_at: null, email_opened_at: null } : {}),
      })
      .eq("id", plan.keepId)
      .eq("event_id", eventId);
    if (error) console.error("[events] Failed to save a combined family:", error);
    return { error: error ? "The guests weren't combined. Try again." : null };
  };
  const { error } = await saveFamilyEmails(eventId, plan.keepId, plan.members, saveFamily);
  if (error) return { error };
  revalidateEvent(access.event);
  return { error: null, guestId: plan.keepId };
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };

  const guests = withStopped(await getEventGuests(eventId), access.event);
  const chosen = guestIds ? new Set(guestIds) : null;
  const picked = guests.filter((g) =>
    chosen ? chosen.has(g.id) : !g.invited_at && !g.invite_method && g.rsvp_status === "pending",
  );
  const audience = sendAudience("invitation", picked);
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
    content: (await latestSendContent(eventId, "invitation")) ?? {},
    guestIds: audience.send.map((g) => g.id),
    userId: access.user.id,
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: CANCELLED };

  const note = cleanReminderNote(input?.note);
  const guests = await getEventGuests(eventId);
  // Addresses that bounced twice in a row aren't emailed (src/lib/email-bounces.ts).
  const recipients = remindableGuests(guests, Date.now(), (g) => Boolean(g.email) && !emailStopped(g, access.event));
  if (recipients.length === 0) {
    return { error: "Everyone invited has replied or got a reminder in the last day." };
  }

  const look = await latestSendContent(eventId, "invitation");
  const result = await sendRightAway(access.event, {
    kind: "reminder",
    content: { ...(look && typeof look === "object" ? look : {}), subject: "", message: note ?? "" },
    guestIds: recipients.map((g) => g.id),
    userId: access.user.id,
    replyTo: access.user.email ?? null,
  });
  if (result.sent > 0) revalidateEvent(access.event);
  if (result.error) return { error: result.error };
  return { error: null, sent: result.sent };
}

// ── RSVPs from guests ────────────────────────────────────────

export interface RsvpInput {
  slug: string;
  /** The guest's personal token, from their invitation link. */
  token?: string | null;
  /** Name and email, for someone RSVPing from the event link without a token. */
  name?: string;
  email?: string;
  status: "yes" | "no" | "maybe";
  partySize: number;
  /** Of partySize, how many are kids. Read only when the event asks. */
  kidsCount?: number;
  /**
   * For a family's invitation: the ids of its people who are going
   * (src/lib/households.ts). partySize then counts them plus any others they
   * bring, and kidsCount the kids among the others. Older app builds leave it
   * out and send only partySize.
   */
  going?: string[];
  /**
   * The people the guest brings, by name, after the guest themselves or the
   * family's people going (src/lib/rsvp-party.ts). When sent, it sets the
   * party size and the kids. Older app builds leave it out and send only
   * partySize and kidsCount.
   *
   * Each person can have their own `email`, which then gets a copy of every
   * email the guest gets (src/lib/rsvp-party.ts). Send "" for none. App
   * builds from before addresses send no `email` at all, which keeps the
   * saved ones.
   */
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
  /** Answers to the event's RSVP questions, by question id (src/lib/rsvp-questions.ts). */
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
 * When a guest adds their own Regibee wishlist to a gift exchange, the list
 * starts hiding what's been reserved from them, so their gifts stay a
 * surprise (settingsAfterJoiningExchange in src/lib/gifts.ts says which lists
 * qualify). It's their own list when the account they're signed in with, or
 * the email on their RSVP, is the list owner's. Anyone else's list is left
 * alone, since a share link can be pasted by anyone.
 */
async function hideReservationsOnOwnWishlist(wishlistUrl: string | null, guestEmail: string | null) {
  if (!wishlistUrl?.startsWith(`${siteUrl()}/r/`)) return;
  const slug = registrySlugFromLink(wishlistUrl);
  if (!slug) return;
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("id, owner_id, registry_type, settings")
    .eq("slug", slug)
    .maybeSingle();
  if (!registry) return;
  const settings = settingsAfterJoiningExchange(registry);
  if (!settings) return;

  const viewer = await getSessionUser();
  let isOwner = viewer?.id === registry.owner_id;
  if (!isOwner && guestEmail) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(registry.owner_id);
    isOwner = data.user?.email?.toLowerCase() === guestEmail.toLowerCase();
  }
  if (!isOwner) return;

  await supabaseAdmin.from("registries").update({ settings }).eq("id", registry.id);
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/registry/${registry.id}`);
}

/**
 * A guest's RSVP. Needs no account: a guest with a personal link is found by
 * its token, and anyone else can add themselves when the host left open RSVPs
 * on. Returns the guest's token, so the page can show their own link. On an
 * event set to "Ask to join", someone on the plain link sends a request
 * instead (submitJoinRequest), and `requested` says so.
 *
 * With a gift exchange, the RSVP also says whether the guest is in it, with
 * their wishlist, gift ideas and (when gifts are mailed) shipping address.
 * Once names are drawn, nobody joins or leaves from here; the host handles
 * that. Guests can still update their wishlist and address.
 */
export async function submitRsvp(
  input: RsvpInput,
): Promise<Result<{ token: string; waitlisted?: boolean; requested?: boolean }>> {
  if (!["yes", "no", "maybe"].includes(input.status)) return { error: "Choose an answer." };

  const { data: eventRow } = await supabaseAdmin.from("events").select("*").eq("slug", input.slug).maybeSingle();
  if (!eventRow) return { error: "This event wasn't found." };
  const event = eventRow as EventDetails;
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

  // The guest as they are now, for their party limit and the exchange rules below.
  let existing: Pick<
    EventGuest,
    "id" | "email" | "in_exchange" | "wishlist_url" | "gift_ideas" | "rsvp_status" | "max_party_size" | "members"
  > | null = null;
  if (input.token) {
    const { data } = await supabaseAdmin
      .from("event_guests")
      .select("id, email, in_exchange, wishlist_url, gift_ideas, rsvp_status, max_party_size, members")
      .eq("event_id", event.id)
      .eq("token", input.token)
      .maybeSingle();
    if (!data) return { error: "This RSVP link no longer works. Ask the host for a new one." };
    existing = data;
  }

  // A mailed exchange has no get-together: "yes" means "I'm in", for one person.
  // A host can give one guest a limit of their own (partyLimitFor), and a
  // family can answer for its people (householdLimit).
  const noParty = Boolean(exchange?.mailed) || mealTrain;
  const savedMembers = noParty ? [] : storedMembers(existing?.members);
  const household = isHousehold(savedMembers);
  const limit = householdLimit(event.max_party_size, existing?.max_party_size, household ? savedMembers.length : 0);
  let partySize =
    input.status === "no"
      ? 0
      : noParty
        ? 1
        : Math.min(Math.max(Math.round(Number(input.partySize)) || 1, 1), limit);
  let kidsCount =
    event.ask_kids && input.status !== "no"
      ? Math.min(Math.max(Math.round(Number(input.kidsCount)) || 0, 0), partySize)
      : 0;
  // A family picks who's coming. The people picked, plus any others the host
  // lets them bring, make the party, and the kids among them count as kids.
  let members: HouseholdMember[] | null = null;
  if (household) {
    const ids = Array.isArray(input.going) ? input.going.filter((id): id is string => typeof id === "string") : null;
    members = withGoing(savedMembers, ids, input.status);
    if (input.status !== "no" && ids) {
      const going = goingMembers(members);
      if (going.length === 0) return { error: "Pick who's coming, or choose Can't go." };
      const extras = Math.min(Math.max(partySize - going.length, 0), extraSpots(limit, savedMembers.length));
      const extraKids = event.ask_kids ? Math.max((Math.round(Number(input.kidsCount)) || 0) - going.filter((m) => m.kid).length, 0) : 0;
      const party = householdParty(members, extras, extraKids);
      partySize = party.partySize;
      kidsCount = party.kidsCount;
    }
  }
  // The people brought, by name. They set the party size and the kids: the
  // guest or the family's people going come first, then these.
  let party: PartyPerson[] | null = null;
  if (input.status !== "no" && !noParty && input.people !== undefined) {
    const base = members && input.going ? goingMembers(members).length : 1;
    const room = household ? extraSpots(limit, savedMembers.length) : limit - 1;
    party = cleanParty(input.people, Math.max(room, 0)) ?? [];
    partySize = base + party.length;
    const baseKids = members && input.going ? goingMembers(members).filter((m) => m.kid).length : 0;
    // A family's own kids always count. The people added are kids only when the event asks.
    kidsCount = Math.min(baseKids + (event.ask_kids ? partyKids(party) : 0), partySize);
    // Their own addresses get copies of the guest's emails, so they need the
    // guest's own address to follow (src/lib/family-emails.ts).
    const own = existing ? existing.email : (input.email?.trim().toLowerCase() ?? null);
    const problem = own ? partyEmailProblem(party, own, base) : null;
    if (problem) return { error: problem };
  }
  // App builds from before addresses send names only: the saved addresses stay.
  const keepPartyEmails =
    Array.isArray(input.people) && input.people.every((p) => !p || typeof p !== "object" || !("email" in p));
  const named = members && input.going ? goingMembers(members).map((m) => m.name) : [];
  const note = input.note?.trim().slice(0, 1000) || null;
  // The public message is checked before anything is saved, and posted after.
  let publicMessage: string | null = null;
  if (input.publicMessage?.trim()) {
    const cleaned = cleanComment(input.publicMessage);
    if ("error" in cleaned) return { error: cleaned.error };
    publicMessage = event.allow_comments && !event.cancelled_at ? cleaned.body : null;
  }
  // Someone who can't come answers no questions. Everyone else answers the
  // host's, with a meal for each person coming and a name for each plus-one.
  const questions = storedQuestions(event.rsvp_questions);
  let answers: RsvpAnswers = {};
  if (input.status !== "no" && questions.length > 0) {
    // An event that asks for plus-ones' names gets them from the party, so
    // older app builds showing the names question still see them.
    const namesQuestion = questions.find(isNamesQuestion);
    const given =
      party && namesQuestion ? { ...(input.answers ?? {}), [namesQuestion.id]: partyNames(party) } : input.answers;
    const read = readAnswers(questions, given, partySize, named);
    if ("error" in read) return { error: read.error };
    answers = read.answers;
  }
  const response: Record<string, unknown> = {
    rsvp_status: input.status,
    party_size: partySize,
    kids_count: kidsCount,
    rsvp_note: note,
    answers,
    responded_at: new Date().toISOString(),
    ...(members ? { members } : {}),
    // Saying no, or an older app build's totals, leaves no names to keep.
    // Addresses never go in this column (savePartyEmails keeps them).
    party: party && party.length > 0 ? partyToSave(party) : null,
  };

  // "Ask to join": someone on the plain link asks, and a host approves them.
  // A guest with their own link isn't affected, unless that link is their
  // request's.
  if (existing?.rsvp_status === "declined") return { error: "The host couldn't add you to this event." };
  if (existing ? existing.rsvp_status === "requested" : joinMode(event) === "ask") {
    if (!existing && exchange?.drawn_at && exchange.mailed) {
      return { error: "Names for the gift exchange have been drawn, so it's closed to new people. Ask the host." };
    }
    return submitJoinRequest(event, input, {
      existingId: existing?.id ?? null,
      partySize,
      kidsCount,
      party,
      note,
      answers,
      questions,
    });
  }

  // With a limit on how many come, a "yes" that doesn't fit waits for a spot
  // (src/lib/event-rsvp-rules.ts). Someone already waiting keeps their place
  // in line when they answer again.
  if (event.capacity && input.status === "yes") {
    const admitted = admitRsvp({
      capacity: event.capacity,
      guests: await getEventGuests(event.id),
      guestId: existing?.id ?? null,
      status: input.status,
      partySize,
    });
    if ("error" in admitted) return { error: admitted.error };
    response.rsvp_status = admitted.status;
    if (admitted.status === "waitlist" && existing?.rsvp_status === "waitlist") delete response.responded_at;
  }
  const savedStatus = response.rsvp_status as "yes" | "no" | "maybe" | "waitlist";
  const waitlisted = savedStatus === "waitlist";

  // Sign-ups are checked before anything is saved. A guest who sent none
  // keeps theirs, unless they can't go.
  const signups =
    sheet && (input.signups !== undefined || input.status === "no")
      ? readSignups(input, sheet, existing?.id ?? null, event.event_type)
      : null;
  if (signups && "error" in signups) return { error: signups.error };

  if (exchange && input.exchange) {
    // Everyone gives everyone: every guest who's coming takes part, with no
    // draw to close it. A draw: guests choose, until names are drawn.
    const everyone = exchangeKind(exchange) === "everyone";
    const wantsIn = everyone
      ? input.status !== "no"
      : exchange.mailed
        ? input.status === "yes"
        : input.exchange.join && input.status !== "no";
    const inExchange = !everyone && exchange.drawn_at ? Boolean(existing?.in_exchange) : wantsIn;
    if (everyone || !exchange.drawn_at) response.in_exchange = inExchange;
    // A wishlist here is a Regibee list, added after the RSVP, so it takes
    // an account. A Secret Santa's can still be any link.
    if (everyone && (input.exchange.wishlistUrl?.trim() || input.exchange.giftIdeas?.trim())) {
      return { error: ACCOUNT_FOR_WISH_LIST };
    }
    // When everyone gives everyone, guests add their wishlist after they
    // RSVP (saveEventWishlist), so an RSVP without one keeps what's saved.
    if (inExchange && (!everyone || input.exchange.wishlistUrl !== undefined)) {
      const wishlist = readWishlistUrl(input.exchange.wishlistUrl);
      if ("error" in wishlist) return { error: wishlist.error };
      response.wishlist_url = wishlist.url;
      response.wishlist_registry_id = await wishlistRegistryId(wishlist.url);
    }
    if (inExchange && (!everyone || input.exchange.giftIdeas !== undefined)) {
      response.gift_ideas = input.exchange.giftIdeas?.trim().slice(0, 1000) || null;
    }
    // Everyone gives everyone, with mailed gifts: the address comes with the
    // RSVP. Older app builds don't send one, so a missing one keeps what's saved.
    if (inExchange && everyone && exchange.mailed && input.exchange.shippingAddress !== undefined) {
      const address = input.exchange.shippingAddress.trim().slice(0, 300) || null;
      if (!address) return { error: "Add a shipping address, so the others can mail your gifts." };
      response.shipping_address = address;
    }
    if (inExchange && !everyone) {
      const address = input.exchange.shippingAddress?.trim().slice(0, 300) || null;
      if (exchange.mailed && !address) {
        return { error: "Add a shipping address, so your Secret Santa can mail your gift." };
      }
      response.shipping_address = exchange.mailed ? address : null;
    }
  }

  // Everything else is checked. A guest with a link takes their spots before
  // their answer is saved, so a row that filled up meanwhile stops the whole
  // RSVP and nothing changes.
  if (signups && existing) {
    const problem = await saveSignups(event.id, existing.id, signups.claims, sheet!);
    if (problem) return { error: problem };
  }

  let guest: {
    id: string;
    name: string;
    email: string | null;
    token: string;
    in_exchange: boolean;
    wishlist_url: string | null;
    gift_ideas: string | null;
  };
  let newGuest = false;

  if (input.token) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .update(response)
      .eq("event_id", event.id)
      .eq("token", input.token)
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
    const name = input.name?.trim().slice(0, 100) ?? "";
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!name) return { error: "Add your name." };
    if (!isEmail(email)) return { error: "Add your email address, so the host can reach you." };

    const { count } = await supabaseAdmin
      .from("event_guests")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);
    if ((count ?? 0) >= MAX_GUESTS_PER_EVENT) {
      return { error: "This guest list is full. Get in touch with the host." };
    }

    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .insert({ ...response, event_id: event.id, name, email, token: generateGuestToken(), added_by_guest: true })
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

  // The people brought with their own address get copies of the guest's
  // emails, starting with the confirmation below (src/lib/rsvp-party.ts).
  await savePartyEmails({
    eventId: event.id,
    guestId: guest.id,
    guestEmail: guest.email,
    party: party ?? [],
    keep: keepPartyEmails && Boolean(party),
  });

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

  // A guest who was going and isn't now, or brings fewer people, may open a
  // spot for someone waiting.
  if (event.capacity && existing?.rsvp_status === "yes") await admitFromWaitlist(event);

  after(async () => {
    const savedSheet = await getSignupSheet(event.id);
    // Both emails count against the event's visitor email limit.
    const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "rsvp");
    // What the guest signed up for, as it stands after this RSVP.
    const claims: GuestClaim[] = savedSheet ? (claimsByGuest(savedSheet).get(guest.id) ?? []) : [];
    const tasks: Promise<void>[] = [];
    if (guest.email) {
      // A family shares one link, so its people with their own address get
      // the confirmation too (src/lib/family-emails.ts).
      const [{ copies }] = await withCopies(event, [guest]);
      tasks.push(
        confirmRsvpToGuest({
          allow,
          event,
          exchange,
          inExchange: guest.in_exchange,
          hasWishlist: Boolean(guest.wishlist_url || guest.gift_ideas),
          guest: { name: guest.name, email: guest.email, token: guest.token, copies },
          status: savedStatus,
          partySize,
          signups: savedSheet ? { title: savedSheet.sheet.title, claims: claims.map(describeClaim) } : null,
          answers: answerLines(questions, answers, "You", named, party ? partyNames(party) : null),
        }),
      );
    }
    // A push to the event's hosts on phones with notifications on. The
    // event's "Email hosts when someone RSVPs" is only about the email.
    const hostIds = await eventHostIds(event);
    tasks.push(
      sendPush(hostIds, {
        title: rsvpHeadline(event, guest.name, savedStatus),
        // A meal train's helpers don't bring a party.
        body:
          input.status !== "no" && partySize > 1 && !hidesAddressUntilSignup(event.event_type) ? `${partySize} people` : undefined,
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
          partySize,
          note,
          attending: summary.attending,
          pending: summary.pending,
          newGuest,
          signups: claims.map(describeClaim),
          answers: answerLines(questions, answers, guest.name, named, party ? partyNames(party) : null),
        }),
      );
    }
    await Promise.all(tasks);
  });

  track("rsvp_submitted", { guest: true }, { answer: savedStatus });
  revalidateEvent(event);
  return { error: null, token: guest.token, waitlisted };
}

export interface RsvpAnswersInput {
  slug: string;
  /** The guest's personal token, from their invitation link or their RSVP. */
  token: string;
  /** Every answer, by question id. Questions left out are cleared. */
  answers: RsvpAnswers;
}

/**
 * A guest's answers to the host's RSVP questions, changed after they RSVP'd:
 * ones they skipped, ones the host added later, or a different meal. Only the
 * answers change. The guest's RSVP, party size and place on the waitlist stay
 * as they are, and nobody is emailed: hosts see the new answers on the guest
 * list. The guest is found by their token, like submitRsvp.
 */
export async function saveRsvpAnswers(input: RsvpAnswersInput): Promise<Result> {
  const { data: eventRow } = await supabaseAdmin.from("events").select("*").eq("slug", input.slug).maybeSingle();
  if (!eventRow) return { error: "This event wasn't found." };
  const event = eventRow as EventDetails;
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

  const { data: guest } = await supabaseAdmin
    .from("event_guests")
    .select("id, rsvp_status, party_size, members")
    .eq("event_id", event.id)
    .eq("token", input.token)
    .maybeSingle();
  if (!guest) return { error: "This RSVP link no longer works. Ask the host for a new one." };
  // A family's meals are for its people going, by name.
  const named = goingMembers(storedMembers(guest.members)).map((m) => m.name);
  // Someone who can't come, or hasn't answered yet, has no questions to answer.
  if (!["yes", "maybe", "waitlist"].includes(guest.rsvp_status)) {
    return { error: "RSVP first, then answer the questions." };
  }

  const questions = storedQuestions(event.rsvp_questions);
  const read = readAnswers(questions, input.answers, Math.max(guest.party_size ?? 1, 1), named);
  if ("error" in read) return { error: read.error };

  const { error } = await supabaseAdmin.from("event_guests").update({ answers: read.answers }).eq("id", guest.id);
  if (error) {
    console.error("[events] Failed to save RSVP answers:", error);
    return { error: "Your answers weren't saved. Try again." };
  }
  revalidateEvent(event);
  return { error: null };
}

/** The event's owner first, then its co-hosts: everyone who hears about RSVPs. */
async function eventHostIds(event: Pick<EventDetails, "id" | "owner_id">): Promise<string[]> {
  const { data } = await supabaseAdmin.from("event_hosts").select("user_id").eq("event_id", event.id);
  const coHosts = (data || []).map((row) => row.user_id as string).filter((id) => id !== event.owner_id);
  return [event.owner_id, ...coHosts];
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
  const { data: eventRow } = await supabaseAdmin.from("events").select("*").eq("slug", input.slug).maybeSingle();
  if (!eventRow) return { error: "This event wasn't found." };
  const event = eventRow as EventDetails;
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
export async function inviteCoHost(eventId: string, email: string, role?: CoHostRole): Promise<Result> {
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
  return { error: null };
}

/** A co-host link the host sends themselves. Anyone who opens it before it expires co-hosts with its role. */
export async function createCoHostLink(eventId: string, role?: CoHostRole): Promise<Result<{ token: string }>> {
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
  return { error: null, token };
}

export async function revokeCoHostInvite(eventId: string, inviteId: string): Promise<Result> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  await supabaseAdmin.from("event_host_invites").delete().eq("id", inviteId).eq("event_id", eventId);
  revalidateEvent(access.event);
  return { error: null };
}

/** The owner removes a co-host, or a co-host of either role leaves. Nobody removes the owner. */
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
    // Someone who already co-hosts keeps their role, except that an
    // invitation to edit lets a co-host who could only view edit. An
    // invitation never takes away what someone could do.
    const { error: insertError } =
      role === "edit"
        ? await supabaseAdmin.from("event_hosts").upsert({ event_id: event.id, user_id: user.id, role: "edit" })
        : await supabaseAdmin
            .from("event_hosts")
            .upsert({ event_id: event.id, user_id: user.id, role: "view" }, { ignoreDuplicates: true });
    if (insertError) return { error: "That didn't work. Try again." };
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  if (!(await getEventForEditor(sourceEventId, access.user.id))) {
    return { error: "You can only copy guests from an event you host." };
  }
  const source = await getEventGuests(sourceEventId);
  const existing = await getEventGuests(eventId, { withRequests: true });
  // A family person's own address on this event counts as on the list (src/lib/family-emails.ts).
  const emails = await takenAddresses(eventId, null);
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
    const { data: inserted, error } = await supabaseAdmin
      .from("event_guests")
      .insert(toAdd.map((g) => guestRow(eventId, g)))
      .select("id");
    if (error) return { error: "The guests weren't added. Try again." };
    // Copied guests keep their tags (src/lib/guest-tags.ts). Rows come back
    // in insert order.
    const newIds = new Map<string, string>();
    (inserted || []).forEach((row, index) => toAdd[index] && newIds.set(toAdd[index].id, row.id as string));
    await copyGuestTags(sourceEventId, eventId, newIds);
    // And each family person's own address (src/lib/family-emails.ts).
    await copyFamilyEmails(sourceEventId, eventId, newIds);
  }
  revalidateEvent(access.event);
  return { error: null, added: toAdd.length, alreadyListed: source.length - toAdd.length };
}

function nextYear(date: string | null): string | null {
  if (!date) return null;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next.toISOString().slice(0, 10);
}

/**
 * A copy of an event a year later, owned by `ownerId`, with the same co-hosts,
 * registries and gift exchange settings. Its guests are `guests` (their
 * answers cleared), the old event's guests unless given. A gift exchange
 * keeps its exclusions between people who are still invited, and avoids this
 * time's pairs when it draws next time (repeated_from).
 */
async function copyEventForNextYear(
  old: EventDetails,
  ownerId: string,
  opts: { guests?: GroupMember[]; groupId?: string | null } = {},
): Promise<Result<{ id: string }>> {
  // The copy keeps its group only when its new owner owns that group.
  const groupId =
    opts.groupId !== undefined
      ? opts.groupId
      : old.group_id && (await getGroupForOwner(old.group_id, ownerId))
        ? old.group_id
        : null;
  const { data: copy, error } = await supabaseAdmin
    .from("events")
    .insert({
      owner_id: ownerId,
      slug: generateEventSlug(old.title),
      event_type: old.event_type,
      title: old.title,
      hosted_by: old.hosted_by,
      // Someone on it who doesn't host the copy shows by name, with no link (src/lib/shown-hosts.ts).
      hosts_shown: old.hosts_shown ?? null,
      event_date: nextYear(old.event_date),
      start_time: old.start_time,
      end_time: old.end_time,
      time_zone: old.time_zone,
      location_name: old.location_name,
      location_address: old.location_address,
      location_place_id: old.location_place_id ?? null,
      message: old.message,
      image_url: old.image_url,
      rsvp_by: nextYear(old.rsvp_by),
      max_party_size: old.max_party_size,
      open_rsvp: old.open_rsvp,
      // Sent only when on, so a copy still works before the migration runs.
      ...(old.ask_to_join && { ask_to_join: true }),
      ...(old.hide_address && { hide_address: true }),
      email_host_on_rsvp: old.email_host_on_rsvp,
      // Sent only when on, so a copy still works before the migration runs.
      ...(old.retry_bounced_emails && { retry_bounced_emails: true }),
      gift_note: old.gift_note,
      ask_kids: old.ask_kids,
      rsvp_questions: storedQuestions(old.rsvp_questions),
      remind_day_before: old.remind_day_before ?? true,
      auto_rsvp_reminder: old.auto_rsvp_reminder ?? true,
      theme_color: old.theme_color ?? null,
      header_pattern: old.header_pattern ?? null,
      title_font: old.title_font ?? null,
      // Sent only when there's one, so a copy still works before the migration runs.
      ...(old.design && { design: old.design }),
      // Sent only when not the default, so a copy still works before the migration runs.
      ...(old.guest_list_shows && old.guest_list_shows !== "going_maybe" && { guest_list_shows: old.guest_list_shows }),
      // Null keeps the single choice above.
      guest_list_groups: old.guest_list_groups ?? null,
      ...(old.guest_list_after_rsvp && { guest_list_after_rsvp: true }),
      ...(old.feed_rsvps === false && { feed_rsvps: false }),
      ...(old.feed_times === false && { feed_times: false }),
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
    supabaseAdmin.from("event_hosts").select("user_id").eq("event_id", old.id),
  ]);

  // The new guest ids for the old guests, to carry exclusions over. Copied
  // guests match by position. A new list matches by email, or by name.
  const people: Person[] = opts.guests
    ? newPeople([], opts.guests)
    : oldGuests.map((g) => ({ name: g.name, email: g.email, profile_id: g.profile_id, members: g.members }));
  const newIds = new Map<string, string>();
  if (people.length > 0) {
    const { data: inserted } = await supabaseAdmin
      .from("event_guests")
      .insert(people.map((g) => guestRow(copy.id, g)))
      .select("id, name, email");
    const rows = (inserted || []) as { id: string; name: string; email: string | null }[];
    if (opts.guests) {
      // A group's families keep the addresses saved with the group first
      // (src/lib/family-emails.ts). Last time's fill in for groups saved before.
      if (opts.groupId) await copyGroupFamilyEmails(opts.groupId, copy.id, newGuestIds(opts.guests, rows));
      const byKey = new Map(rows.map((row) => [personKey(row), row.id]));
      for (const guest of oldGuests) {
        const id = byKey.get(personKey(guest));
        if (id) newIds.set(guest.id, id);
      }
    } else {
      // Rows come back in insert order.
      rows.forEach((row, index) => newIds.set(oldGuests[index].id, row.id));
    }
  }
  // A family's people keep their own addresses (src/lib/family-emails.ts).
  await copyFamilyEmails(old.id, copy.id, newIds);
  const newIdFor = (oldId: string) => newIds.get(oldId);
  // The guests who carry over keep their tags (src/lib/guest-tags.ts).
  await copyGuestTags(old.id, copy.id, newIds);

  // Co-hosts carry over. Whoever made the copy owns it; if that was a
  // co-host, the old owner becomes a co-host of the new one.
  const hostIds = new Set((hostRows.data || []).map((h) => h.user_id as string));
  hostIds.add(old.owner_id);
  hostIds.delete(ownerId);
  if (hostIds.size > 0) {
    await supabaseAdmin.from("event_hosts").insert([...hostIds].map((id) => ({ event_id: copy.id, user_id: id })));
  }

  if (registries.length > 0) {
    await supabaseAdmin.from("event_registries").insert(
      registries.map((r, index) => ({ event_id: copy.id, registry_id: r.id, linked_by: ownerId, sort_order: index })),
    );
  }

  await copySignupSheet(old.id, copy.id, 1);

  if (exchange) {
    await supabaseAdmin.from("gift_exchanges").insert({
      event_id: copy.id,
      budget: exchange.budget,
      draw_by: nextYear(exchange.draw_by),
      mailed: exchange.mailed,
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

  revalidatePath("/dashboard/events");
  return { error: null, id: copy.id };
}

/**
 * "Plan it again": a copy of the event a year later, with the same guests
 * (their answers cleared), co-hosts, registries and gift exchange settings.
 * A gift exchange avoids this time's pairs when it draws next time.
 */
export async function planEventAgain(eventId: string): Promise<Result<{ id: string }>> {
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  return copyEventForNextYear(access.event, access.user.id);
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  let guests = await getEventGuests(eventId);
  if (typeof tagId === "string" && tagId) {
    const { tags, byGuest } = await getEventTags(eventId);
    if (!tags.some((tag) => tag.id === tagId)) return { error: "That tag wasn't found." };
    guests = guestsWithTag(withTagIds(guests, byGuest), tagId);
    if (guests.length === 0) return { error: "Nobody has that tag." };
  }
  if (guests.length === 0) return { error: "Add guests first." };
  const created = await createGroupFor(access.user.id, name, await guestsAsPeople(eventId, guests, access.event));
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
 * Guests as people for a group. A family keeps its people and each one's own
 * address (src/lib/family-emails.ts). Each guest's account link comes along,
 * so an email the host can't see on the guest list stays private on the
 * group's page too.
 */
async function guestsAsPeople(
  eventId: string,
  guests: EventGuest[],
  event: { retry_bounced_emails?: boolean | null },
): Promise<Person[]> {
  const familyRows = rowsByGuest(
    await getFamilyEmailRows(
      eventId,
      guests.filter((g) => isHousehold(storedMembers(g.members))).map((g) => g.id),
    ),
  );
  return guests.map((g) => ({
    name: g.name,
    email: g.email,
    profile_id: g.profile_id,
    members: membersForHost(g.members, familyRows.get(g.id) ?? [], event),
  }));
}

/**
 * "Add to a group": puts the chosen guests in one of the host's groups, or a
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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const wanted = new Set(Array.isArray(guestIds) ? guestIds.filter((id) => typeof id === "string") : []);
  const guests = (await getEventGuests(eventId)).filter((g) => wanted.has(g.id));
  if (guests.length === 0) return { error: "Choose guests first." };
  const people = await guestsAsPeople(eventId, guests, access.event);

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
  const access = await requireEventManager(eventId);
  if (access.error !== null) return { error: access.error };
  const group = await getGroupForOwner(groupId, access.user.id);
  if (!group) return { error: "You can only invite your own groups." };

  const [members, existing, familyRows] = await Promise.all([
    getGroupMembers(groupId),
    getEventGuests(eventId, { withRequests: true }),
    getFamilyEmailRows(eventId),
  ]);
  // A family person's own address counts as on the list (src/lib/family-emails.ts).
  const toAdd = newPeople([...existing, ...familyRows.map((row) => ({ name: "", email: row.email }))], members);
  if (existing.length + toAdd.length > MAX_GUESTS_PER_EVENT) {
    return { error: `An event can have up to ${MAX_GUESTS_PER_EVENT} guests.` };
  }
  if (toAdd.length > 0) {
    const { data: inserted, error } = await supabaseAdmin
      .from("event_guests")
      .insert(toAdd.map((g) => guestRow(eventId, g)))
      .select("id, name, email");
    if (error) return { error: "The guests weren't added. Try again." };
    // A family's people keep their own addresses (src/lib/family-emails.ts).
    await copyGroupFamilyEmails(groupId, eventId, newGuestIds(members, inserted || []));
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
    const copied = await copyEventForNextYear(last, user.id, { guests: members, groupId });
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
  const { data: inserted } = await supabaseAdmin
    .from("event_guests")
    .insert(newPeople([], members).map((m) => guestRow(event.id, m)))
    .select("id, name, email");
  // A family's people keep their own addresses (src/lib/family-emails.ts).
  await copyGroupFamilyEmails(groupId, event.id, newGuestIds(members, inserted || []));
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
  // leaves some people without a name to buy for.
  // A family's people with their own address get a copy (src/lib/family-emails.ts).
  const withEmail = addressCount(await withCopies(access.event, participants.filter((g) => g.email)));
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
  const recipients = participants
    .filter((g): g is EventGuest & { email: string } => Boolean(g.email))
    .map((giver) => ({ giver, giftee: byId.get(result.matches.get(giver.id)!)! }));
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
  return { error: null, emailed: recipients.length, withoutEmail: participants.length - recipients.length };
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
 * Someone an event is for makes the gift list its host asked for. The list is
 * theirs, of the kind the occasion calls for, and it's linked to the event at
 * once. Each request makes one list. Returns the new list's id.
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

  const { count } = await supabaseAdmin
    .from("event_registries")
    .select("registry_id", { count: "exact", head: true })
    .eq("event_id", event.id);
  await supabaseAdmin.from("event_registries").insert({
    event_id: event.id,
    registry_id: made.id,
    linked_by: request.requested_by,
    sort_order: count ?? 0,
  });
  await supabaseAdmin.from("event_list_requests").update({ registry_id: made.id }).eq("id", request.id);
  await hideReservationsOnLinkedLists(event.id, user.id);

  revalidateEvent(event);
  revalidatePath("/dashboard");
  return { error: null, registryId: made.id };
}
