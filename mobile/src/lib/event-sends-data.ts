// Sends in the app: an invitation, a save the date, a reminder or a message
// that a host emails to guests, now or later (@shared/event-sends). The
// composer is src/app/event-send.tsx, and the Messages tab's timeline is
// src/components/event/message-timeline.tsx. Both run the website's server
// actions in src/lib/actions/event-sends.ts, as module `eventSends`.
//
// A send to go now waits UNDO_SECONDS so the host can undo it. The app shows
// a toast with Undo, then asks the server to send it. If the app closes
// during the wait, the website's hourly job sends it.

import { router } from "expo-router";
import { Alert } from "react-native";

import { joinMode } from "@shared/event-rsvp-rules";
import {
  UNDO_SECONDS,
  guestsInGroup,
  readSendTo,
  type EventSendSummary,
  type SendKind,
  type SendTo,
} from "@shared/event-sends";
import type { EventGuest } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { isMessageAudience, MESSAGE_AUDIENCES, updateReach, updateReachText, type EventMessage } from "@shared/event-updates";
import { sendToLabel } from "@shared/message-timeline";
import { namesOf, recipientsLine, sendRecipients } from "@shared/recipients";
import { sendingLine, type SendConfirm } from "@shared/send-confirm";

import { showToast } from "@/components/toast";
import { runAction } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { queryClient } from "@/lib/query";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** Every send, messages included. The server keeps messages apart, since older app builds only know the other kinds. */
export function allSends(data: Pick<EventPageData, "sends" | "messageSends">): EventSendSummary[] {
  return [...(data.sends ?? []), ...(data.messageSends ?? [])];
}

/**
 * Whether the composer can write a message, send to a group and change what's
 * scheduled, and whether the reminders' days and words can change. A server
 * from before `messageSends` can do none of it. There the app keeps the older
 * message form (src/components/event/message-guests.tsx).
 */
export function canComposeMessages(data: Pick<EventPageData, "sendSetup" | "messageSends">): boolean {
  return Boolean(data.sendSetup && data.messageSends);
}

/**
 * The sign-up sheet, for a nudge to sign up: who signed up, and whether
 * anything is left. A meal train's RSVP is its sign-up, so it has none.
 */
export function timelineSignup(
  data: Pick<EventPageData, "signupSheet" | "mealTrain">,
): { signedUp: ReadonlySet<string>; open: boolean } | null {
  if (!data.signupSheet || data.mealTrain) return null;
  const { rows } = data.signupSheet;
  return {
    signedUp: new Set(rows.flatMap((row) => row.claims.map((claim) => claim.guestId))),
    open: rows.some((row) => row.claims.length < row.needed),
  };
}

/** Whether the server can leave guests out of the reminders Regibee sends by itself, and draw the day-before one. */
export function canLeaveOutGuests(data: Pick<EventPageData, "event">): boolean {
  return Array.isArray(data.event.day_before_skip);
}

/** The guests a send's group holds now. */
export function groupNow(to: SendTo, data: EventPageData): EventGuest[] {
  return guestsInGroup(to, data.guests, timelineSignup(data)?.signedUp ?? new Set());
}

/** "Everyone going", or "Family, everyone going" with a tag. */
export function groupLabel(to: SendTo, data: Pick<EventPageData, "tags">): string {
  return sendToLabel(to, (data.tags ?? []).find((t) => t.id === to.tagId)?.name);
}

/**
 * Who sees an update on the invitation now. The plain link shows none on an
 * event that asks people to join or hides its address.
 */
export function messageReach(message: EventMessage, data: Pick<EventPageData, "event" | "guests">) {
  const { event, guests } = data;
  return updateReach(message, guests, { guestsOnly: joinMode(event) === "ask" || Boolean(event.hide_address) });
}

/** Where a message shows now, and whether its words changed after the email went, for the open email. */
export function messageNotes(message: EventMessage, data: Pick<EventPageData, "event" | "guests">): string[] {
  const reach = messageReach(message, data);
  return [
    reach ? `${updateReachText(reach)}.` : "",
    message.edited_at && message.recipients > 0
      ? `Edited on the invitation ${formatDay(message.edited_at)}. The email guests got has the earlier words.`
      : "",
  ].filter(Boolean);
}

/** "3 invitations", "3 save the dates", "3 reminders" or "message to 3 guests", for the toasts. The website's words. */
export function kindCount(kind: SendKind, n: number): string {
  if (kind === "message") return `message to ${plural(n, "1 guest", "# guests")}`;
  if (kind === "save_the_date") return plural(n, "1 save the date", "# save the dates");
  if (kind === "reminder") return plural(n, "1 reminder", "# reminders");
  return plural(n, "1 invitation", "# invitations");
}

/** "Fri, Nov 15, 9:00 AM". */
export function formatSendTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** When a send went or goes: "Sent Dec 6". `full` adds the day and the time, for the open email. The website's sendWhen. */
export function sendWhen(send: EventSendSummary, full = false): string {
  if (send.status === "draft") return "Draft";
  if (send.status === "scheduled") return send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : "Scheduled";
  if (send.status === "sending") return "Sending…";
  const at = send.sentAt ?? send.createdAt;
  return `${send.automatic ? "Sent by Regibee" : "Sent"} ${full ? formatSendTime(at) : formatDay(at)}`;
}

/** Who a send is for or went to: "Maria, Luis and 3 others", or "Everyone going, 12 now" for a group. */
export function sendWho(send: EventSendSummary, data: EventPageData): string {
  const names = sendRecipients(send, data.guests)
    .filter((r) => r.result !== "Skipped")
    .map((r) => r.name);
  const label = send.to && groupLabel(send.to, data);
  if (send.status === "sent") {
    const who = send.sentCount === 0 ? "Nobody by email" : recipientsLine(names, send.sentCount);
    return label ? `${label}: ${who}` : who;
  }
  if (send.to) return `${label}, ${groupNow(send.to, data).length} now`;
  return send.guestIds.length === 0 ? "No guests yet" : recipientsLine(names, send.guestIds.length);
}

/**
 * What each entry that isn't a send is, in the website's words. An
 * "Automatic update" is the line Regibee writes when the date, time or place
 * changes, so it isn't taken for a message the host wrote.
 */
export const MESSAGE_KIND_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "Automatic update",
  reminder: "Day-before reminder",
};

/** "Everyone going", or "Family, everyone going" for a message to a tag. */
export function audienceLabel(message: EventMessage): string | null {
  const label = isMessageAudience(message.audience) ? MESSAGE_AUDIENCES[message.audience].label : null;
  if (!message.tag_name) return label;
  return label ? `${message.tag_name}, ${label.toLowerCase()}` : message.tag_name;
}

/** Who a message that isn't a send went to, as the website's row says it. */
export function messageTo(message: EventMessage, guests: EventGuest[]): string {
  if (message.audience === "guest" && message.guest_name) return message.guest_name;
  if (message.recipients === 0 && message.kind !== "reminder") return "nobody by email";
  const names = namesOf(guests, message.guest_ids ?? []);
  if (names.length > 0) return recipientsLine(names, message.recipients);
  // From before names were kept: the group, and how many.
  return [audienceLabel(message), recipientsLine([], message.recipients)].filter(Boolean).join(" · ");
}

/** What the composer opens with, besides the kind and the guests ticked. */
export interface ComposerOptions {
  /** A saved draft or a scheduled send, opened with its own content and guests. */
  draftId?: string;
  /** The group it goes to, instead of guests picked by name. */
  to?: SendTo | null;
  /** The day to suggest, as YYYY-MM-DD. Without it, the email goes now. */
  sendOn?: string | null;
  /** Starts with the words for a nudge to sign up. */
  signup?: boolean;
  /** Changes the reminder Regibee sends before the reply-by date, instead of writing a send. */
  automatic?: boolean;
}

/** Opens the composer with these guests ticked, or with none, to write the email first. */
export function openComposer(eventId: string, kind: SendKind, guestIds: string[], options: ComposerOptions = {}) {
  const { draftId, to, sendOn, signup, automatic } = options;
  router.push({
    pathname: "/event-send",
    params: {
      eventId,
      kind,
      guests: guestIds.join(","),
      ...(draftId && { draftId }),
      ...(to && { group: to.group, ...(to.tagId && { tag: to.tagId }) }),
      ...(sendOn && { sendOn }),
      ...(signup && { signup: "1" }),
      ...(automatic && { automatic: "1" }),
    },
  });
}

/** The group in the composer's address, or null for guests picked by name. */
export function groupFromParams(params: { group?: string; tag?: string }): SendTo | null {
  return readSendTo({ group: params.group, tagId: params.tag ?? null });
}

/** Reloads everything about events, as the event actions do. */
function refreshEvents() {
  return queryClient.invalidateQueries({ queryKey: ["events"] });
}

/**
 * Sends after the undo wait: a toast with Undo, then the delivery. It runs
 * outside the composer, so closing the composer doesn't stop it. Errors show
 * as alerts, since a toast is for good news only.
 */
export function startUndoableSend({
  eventId,
  sendId,
  kind,
  guests,
}: {
  eventId: string;
  sendId: string;
  kind: SendKind;
  guests: number;
}) {
  let undone = false;
  const timer = setTimeout(async () => {
    if (undone) return;
    try {
      const { result } = await runAction<{ sent?: number; waiting?: boolean; problem?: string | null }>(
        "eventSends.deliverEventSend",
        eventId,
        sendId,
      );
      if (result?.waiting) showToast({ message: "It'll go out within the hour.", icon: "clock" });
      else if (result?.problem) Alert.alert("Not everyone got it", result.problem);
      // A message with nobody to email is only posted.
      else if (guests === 0 && !result?.sent) showToast("Posted on the invitation");
      else showToast(`Sent ${kindCount(kind, result?.sent ?? 0)}`);
    } catch (e) {
      Alert.alert("It wasn't sent", errorMessage(e));
    } finally {
      refreshEvents();
    }
  }, UNDO_SECONDS * 1000 + 300);

  showToast({
    message: guests === 0 ? "Posting…" : `Sending ${kindCount(kind, guests)}…`,
    icon: "send",
    durationMs: UNDO_SECONDS * 1000,
    action: {
      label: "Undo",
      onPress: async () => {
        undone = true;
        clearTimeout(timer);
        try {
          await runAction("eventSends.cancelEventSend", eventId, sendId, { undo: true });
          showToast("Undone. Nothing was sent.");
        } catch (e) {
          Alert.alert("It wasn't undone", errorMessage(e));
        } finally {
          refreshEvents();
        }
      },
    },
  });
}

/**
 * The host's last look before an email to guests goes: who gets it and what
 * it's called (@shared/send-confirm), as an alert. Resolves true for Send.
 * The website shows the same in SendConfirmDialog.
 */
export function askToSend(confirm: SendConfirm): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(confirm.title, confirm.rows.map((row) => `${row.label}: ${row.value}`).join("\n"), [
      { text: "Go back", style: "cancel", onPress: () => resolve(false) },
      { text: confirm.confirmLabel, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/**
 * A message or a change notice after the host confirmed it: it waits on the
 * server for UNDO_SECONDS with a toast and Undo, then the app asks the
 * server to send it (eventMessages.deliverHeldEmail). If the app closes
 * during the wait, the website's hourly job sends it. Like
 * startUndoableSend, it runs outside the screen that started it.
 */
export function startHeldSend({
  eventId,
  heldId,
  emails,
  guest,
  sentLine,
}: {
  eventId: string;
  heldId: string;
  emails: number;
  guest?: string | null;
  sentLine: (result: { sent: number; posted?: boolean }) => string;
}) {
  let undone = false;
  const timer = setTimeout(async () => {
    if (undone) return;
    try {
      const { result } = await runAction<{ sent?: number; posted?: boolean; waiting?: boolean }>(
        "eventMessages.deliverHeldEmail",
        eventId,
        heldId,
      );
      if (result?.waiting) showToast({ message: "It'll go out within the hour.", icon: "clock" });
      else showToast(sentLine({ sent: result?.sent ?? 0, posted: result?.posted }));
    } catch (e) {
      Alert.alert("It wasn't sent", errorMessage(e));
    } finally {
      refreshEvents();
    }
  }, UNDO_SECONDS * 1000 + 300);

  showToast({
    message: sendingLine(emails, guest),
    icon: "send",
    durationMs: UNDO_SECONDS * 1000,
    action: {
      label: "Undo",
      onPress: async () => {
        undone = true;
        clearTimeout(timer);
        try {
          await runAction("eventMessages.undoHeldEmail", eventId, heldId);
          showToast("Undone. Nothing was sent.");
        } catch (e) {
          Alert.alert("It wasn't undone", errorMessage(e));
        } finally {
          refreshEvents();
        }
      },
    },
  });
}
