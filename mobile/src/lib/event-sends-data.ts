// Sends in the app: an invitation, a save the date or a reminder that a host
// emails to the guests they picked, now or later (@shared/event-sends). The
// composer is src/app/event-send.tsx, and the list of sends on the Messages
// tab is src/components/event/sends-panel.tsx. Both run the website's server
// actions in src/lib/actions/event-sends.ts, as module `eventSends`.
//
// A send to go now waits UNDO_SECONDS so the host can undo it. The app shows
// a toast with Undo, then asks the server to send it. If the app closes
// during the wait, the website's hourly job sends it.

import { router } from "expo-router";
import { Alert } from "react-native";

import {
  UNDO_SECONDS,
  type EventSendSummary,
  type SendKind,
} from "@shared/event-sends";
import type { EventGuest } from "@shared/events";
import { isMessageAudience, MESSAGE_AUDIENCES, type EventMessage } from "@shared/event-updates";
import { namesOf, recipientsLine, sendRecipients } from "@shared/recipients";
import { sendingLine, type SendConfirm } from "@shared/send-confirm";

import { showToast } from "@/components/toast";
import { runAction } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { queryClient } from "@/lib/query";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** "3 invitations", "3 save the dates" or "3 reminders", for the toasts. The website's words. */
export function kindCount(kind: SendKind, n: number): string {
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

/** Who a send is for or went to, in a few words: "Maria, Luis and 3 others". */
export function sendTo(send: EventSendSummary, guests: EventGuest[]): string {
  const names = sendRecipients(send, guests)
    .filter((r) => r.result !== "Skipped")
    .map((r) => r.name);
  if (send.status === "sent") return recipientsLine(names, send.sentCount);
  return send.guestIds.length === 0 ? "no guests yet" : recipientsLine(names, send.guestIds.length);
}

/**
 * What each entry under "Messages to guests" is, in the website's words. An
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

/** Who a sent message went to, as the website's list says it. */
export function messageTo(message: EventMessage, guests: EventGuest[]): string {
  if (message.audience === "guest" && message.guest_name) return message.guest_name;
  if (message.recipients === 0 && message.kind !== "reminder") return "nobody by email";
  const names = namesOf(guests, message.guest_ids ?? []);
  if (names.length > 0) return recipientsLine(names, message.recipients);
  // From before names were kept: the group, and how many.
  return [audienceLabel(message), recipientsLine([], message.recipients)].filter(Boolean).join(" · ");
}

/**
 * Opens the composer with these guests ticked, or with none, to write the
 * email first. `draftId` opens a saved draft, with
 * its own content and guests.
 */
export function openComposer(eventId: string, kind: SendKind, guestIds: string[], draftId?: string | null) {
  router.push({
    pathname: "/event-send",
    params: { eventId, kind, guests: guestIds.join(","), ...(draftId ? { draftId } : {}) },
  });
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
      else showToast(`Sent ${kindCount(kind, result?.sent ?? 0)}`);
    } catch (e) {
      Alert.alert("It wasn't sent", errorMessage(e));
    } finally {
      refreshEvents();
    }
  }, UNDO_SECONDS * 1000 + 300);

  showToast({
    message: `Sending ${kindCount(kind, guests)}…`,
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
