// Reads what the event form sends (EventForm, and the phone app's form) into
// the event's columns. createEvent, updateEvent and updateEventSettings
// (src/lib/actions/events.ts) save what it returns. The demo's event page uses
// it too, to show a changed setting without saving it.

import { normalizeThemeColor } from "@/lib/event-colors";
import { readEventDesign, readEventPattern, readTitleFont } from "@/lib/event-design";
import { cleanGuestListGroups, groupsFromShows, isGuestListShows, legacyGuestListShows } from "@/lib/event-guest-list";
import { addressViewersColumns, cleanVideoUrl, isAddressViewers, isJoinMode, joinModeColumns, readCapacity } from "@/lib/event-rsvp-rules";
import { SETTING_COLUMNS, settingFieldsIn } from "@/lib/event-setting-fields";
import { isEventType, isTimeZone, MAX_GIFT_NOTE_LENGTH, MAX_PARTY_SIZE_LIMIT, type EventDetails } from "@/lib/events";
import { cleanPlaceId } from "@/lib/place-search";
import { cleanQuestions } from "@/lib/rsvp-questions";
import { readEmailName, readShownHosts, shownHostsProblem, type ShownHost } from "@/lib/shown-hosts";

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function text(formData: FormData, name: string, max: number): string | null {
  const value = (formData.get(name) as string | null)?.trim() ?? "";
  return value ? value.slice(0, max) : null;
}

export function dateField(formData: FormData, name: string): string | null | "invalid" {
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

export type EventFields = Omit<
  EventDetails,
  "id" | "owner_id" | "slug" | "image_url" | "repeated_from" | "created_at" | "updated_at" | "cancelled_at" | "cancel_note"
>;

export function readEventForm(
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
  // Who sees the full address. Older app builds send only hideAddress, as a
  // boolean. Turning it on keeps what's saved for waiting until guests RSVP.
  const rawViewers = formData.get("addressViewers");
  const hideAddress = flag("hideAddress");
  const addressColumns = isAddressViewers(rawViewers)
    ? addressViewersColumns(rawViewers)
    : hideAddress === undefined
      ? {}
      : hideAddress
        ? { hide_address: true }
        : addressViewersColumns("anyone");
  // Who can RSVP from the plain link. Older app builds send only openRsvp, as
  // a boolean, and keep what's saved for asking to join.
  const rawJoin = formData.get("joinMode");
  const join = isJoinMode(rawJoin) ? joinModeColumns(rawJoin) : null;
  const showGuestList = flag("showGuestList");
  const allowComments = flag("allowComments");
  // Only the Settings tab sends it (src/lib/event-photos.ts).
  const allowPhotos = flag("allowPhotos");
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
      // Missing, as from an older app build, keeps what's saved.
      ...(formData.has("emailName") && { email_name: readEmailName(formData.get("emailName")) }),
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
      ...addressColumns,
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
      ...(allowPhotos !== undefined && { allow_photos: allowPhotos }),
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
export function olderBuildGroups(fields: EventFields, saved: Pick<EventDetails, "guest_list_shows"> | null): Partial<EventFields> {
  const shows = fields.guest_list_shows;
  if (fields.guest_list_groups !== undefined || !isGuestListShows(shows)) return {};
  if (saved ? saved.guest_list_shows === shows : shows === "going_maybe") return {};
  return { guest_list_groups: groupsFromShows(shows) };
}

/**
 * What a form with only some of the event's fields changes: the settings
 * rows on the event's page send just the ones someone edited
 * (src/lib/event-setting-fields.ts). Fields it doesn't know are ignored.
 */
export function readEventSettings(
  formData: FormData,
  event: Pick<EventDetails, "title">,
): { changes: Partial<EventFields>; hostsShown: ShownHost[] | null } | { error: string } {
  const names = settingFieldsIn([...formData.keys()]);
  if (names.length === 0) return { error: "Nothing was sent to save. Try again." };
  const sent = new FormData();
  for (const name of names) sent.set(name, formData.get(name) as string);
  // The reader needs a name. The saved one isn't written back.
  if (!sent.has("title")) sent.set("title", event.title);
  const form = readEventForm(sent);
  if ("error" in form) return { error: form.error };
  const changes: Record<string, unknown> = {};
  for (const name of names) {
    for (const column of SETTING_COLUMNS[name]) {
      if (column in form.fields) changes[column] = form.fields[column as keyof EventFields];
    }
  }
  // Without a date there's nothing to close RSVPs after.
  if (names.includes("rsvpBy") && !form.fields.rsvp_by) changes.close_at_rsvp_by = false;
  return { changes: changes as Partial<EventFields>, hostsShown: form.hostsShown };
}
