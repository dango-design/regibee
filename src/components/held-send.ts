"use client";

// A host's message or change notice after they confirm it: it waits
// SEND_UNDO_SECONDS on the server (src/lib/held-emails-server.ts) with a
// toast and Undo, then the page asks the server to send it. If the page
// closes during the wait, the hourly job sends it. The composer's
// invitations work the same way (startUndoableSend).

import { toast } from "sonner";
import { answerFrom } from "@/lib/action-answer";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import { sendingLine } from "@/lib/send-confirm";
import { checkEventMessage, deliverHeldEmail, holdEventMessage, undoHeldEmail } from "@/lib/actions/event-messages";
import { checkEventChange, holdEventChange } from "@/lib/actions/events";
import type { ChangeAudience, MessageAudience, PendingChange } from "@/lib/event-updates";

type Answer<T = object> = Promise<({ error: null } & T) | { error: string }>;

export interface MessageInput {
  audience: MessageAudience;
  subject: string;
  body: string;
  guestId?: string | null;
  tagId?: string | null;
}

export interface ChangeInput {
  before: PendingChange["before"];
  audience: ChangeAudience;
}

/** Asking, holding, sending and undoing one kind of email. The demo and stories pass their own. */
export interface HeldSendActions<I> {
  /** Who it reaches now: one name per email ("Maria & Sofia"). A change says its subject too. */
  check: (eventId: string, input: I) => Answer<{ names: string[]; emails: number; subject?: string }>;
  hold: (eventId: string, input: I) => Answer<{ heldId: string; emails: number }>;
  deliver: (eventId: string, heldId: string) => Answer<{ sent: number; posted?: boolean; waiting?: boolean }>;
  undo: (eventId: string, heldId: string) => Answer;
}

export const MESSAGE_ACTIONS: HeldSendActions<MessageInput> = {
  check: checkEventMessage,
  hold: holdEventMessage,
  deliver: deliverHeldEmail,
  undo: undoHeldEmail,
};

export const CHANGE_ACTIONS: HeldSendActions<ChangeInput> = {
  check: checkEventChange,
  hold: holdEventChange,
  deliver: deliverHeldEmail,
  undo: undoHeldEmail,
};

/**
 * Held actions that keep the email in the page and run `send` when the wait
 * is over, for the demo and stories, which have no server.
 */
export function heldInPage<I>(
  send: (eventId: string, input: I) => Promise<{ error: string | null; sent?: number; posted?: boolean }>,
  check: HeldSendActions<I>["check"],
): HeldSendActions<I> {
  const held = new Map<string, I>();
  let next = 0;
  return {
    check,
    hold: async (eventId, input) => {
      const answer = await check(eventId, input);
      if (answer.error !== null) return answer;
      const heldId = `held-${(next += 1)}`;
      held.set(heldId, input);
      return { error: null, heldId, emails: answer.emails };
    },
    deliver: async (eventId, heldId) => {
      const input = held.get(heldId);
      if (input === undefined) return { error: "That was undone." };
      held.delete(heldId);
      const result = await send(eventId, input);
      return result.error ? { error: result.error } : { error: null, sent: result.sent ?? 0, posted: result.posted };
    },
    undo: async (_eventId, heldId) => {
      held.delete(heldId);
      return { error: null };
    },
  };
}

/**
 * Shows "Sending to 4 guests…" with Undo for the wait, then sends. It runs
 * outside the dialog, so closing it doesn't stop it. `sentLine` words the
 * toast once it went; `onDone` runs after it went or was undone.
 */
export function startHeldSend<I>(opts: {
  eventId: string;
  heldId: string;
  emails: number;
  guest?: string | null;
  actions: Pick<HeldSendActions<I>, "deliver" | "undo">;
  sentLine: (result: { sent: number; posted?: boolean }) => string;
  onDone?: () => void;
}) {
  const { eventId, heldId, emails, guest, actions, sentLine, onDone } = opts;
  let undone = false;
  const toastId = toast(sendingLine(emails, guest), {
    duration: SEND_UNDO_SECONDS * 1000,
    action: {
      label: "Undo",
      onClick: async () => {
        undone = true;
        clearTimeout(timer);
        const result = await answerFrom(
          actions.undo(eventId, heldId),
          "We couldn't undo that. Reload the page and look in Messages.",
          "We couldn't undo that. Reload the page and look in Messages.",
        );
        if (result.error) toast.error(result.error);
        else toast.success("Undone. Nothing was sent.");
        onDone?.();
      },
    },
  });
  const timer = setTimeout(async () => {
    if (undone) return;
    toast.dismiss(toastId);
    const result = await answerFrom(
      actions.deliver(eventId, heldId),
      "We couldn't check that it sent. Reload the page and look in Messages.",
      "We couldn't check that it sent. Reload the page and look in Messages.",
    );
    if (result.error !== null) toast.error(result.error);
    else if (result.waiting) toast.success("It'll go out within the hour.");
    else toast.success(sentLine({ sent: result.sent ?? 0, posted: result.posted }));
    onDone?.();
  }, SEND_UNDO_SECONDS * 1000 + 300);
}
