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
  type SendContent,
  type SendKind,
} from "@shared/event-sends";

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

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The line under a send on the Messages tab: who it's for, when, and how it went. The website's sendLine. */
export function sendLine(send: EventSendSummary): string {
  if (send.status === "draft") return `Draft · ${send.guestIds.length === 0 ? "No guests yet" : plural(send.guestIds.length, "1 guest", "# guests")}`;
  if (send.status === "scheduled") {
    return `${send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : "Scheduled"} · ${plural(send.guestIds.length, "1 guest", "# guests")}`;
  }
  if (send.status === "sending") return "Sending…";
  const parts = [
    `${send.automatic ? "Sent by Regibee" : "Sent"} ${formatDay(send.sentAt ?? send.createdAt)}`,
    plural(send.sentCount, "to 1 guest", "to # guests"),
  ];
  if (send.delivered > 0) parts.push(`${send.delivered} delivered`);
  if (send.opened > 0) parts.push(`${send.opened} opened`);
  if (send.bounced > 0) parts.push(plural(send.bounced, "1 bounced", "# bounced"));
  return parts.join(" · ");
}

/** The latest content the host sent of each kind, to start the next one from. Automatic sends don't count. */
export function latestSendContent(sends: EventSendSummary[]): Partial<Record<SendKind, SendContent>> {
  const latest: Partial<Record<SendKind, SendContent>> = {};
  for (const send of sends) {
    if (send.status === "sent" && !send.automatic && !latest[send.kind]) latest[send.kind] = send.content;
  }
  return latest;
}

/**
 * Opens the composer for these guests, or to write the email first with none,
 * which then offers every guest. `draftId` opens a saved draft, with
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
