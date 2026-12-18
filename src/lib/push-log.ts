// The push log: one row in push_sends for each push the server sends to an
// account, so we can tell whether notifications go out and arrive. These are
// the parts with no server code, so the unit tests can run them.
// push-server.ts writes the rows, and /api/cron/push-receipts fills in
// whether each push was delivered.
//
// A row says which account got which kind of push, and what Expo answered.
// It never holds the push's text, which can name a guest or a gift. It holds
// the phones' tokens only until the receipts are checked, at most a day, so
// the check can remove a token Expo says is gone. It also has a random id that
// the push carries (`ref`). When someone taps the push, the app sends it back
// (recordPushOpen in src/lib/actions/pushes.ts). Rows go after 30 days
// (supabase/migrations/20261207081433_push_sends.sql).
//
// A new kind also needs a migration that adds it to the table's check, like
// 20261218225743_push_exchange_and_signups.sql. Until that runs, the push still goes but leaves no row.

import type { ExpoPushMessage, ExpoPushTicket } from "./push";

/** Every kind of push the server sends. The migration's check lists the same. */
export const PUSH_KINDS = [
  "follow_request",
  "rsvp",
  "join_request",
  "email_change",
  "comment",
  "item_given",
  "item_covered",
  "fund_contribution",
  "suggestion",
  "address_request",
  // To an event's guests (src/lib/guest-push-server.ts).
  "invitation",
  "save_the_date",
  "rsvp_reminder",
  "day_before",
  "event_message",
  "event_change",
  "event_cancelled",
  "exchange_draw",
  "exchange_reminder",
  "exchange_wishlist",
  "signup_removed",
  // To whoever wrote the comment someone replied to, and whoever gave a gift.
  "comment_reply",
  "gift_thanks",
] as const;

export type PushKind = (typeof PUSH_KINDS)[number];

/** A push Expo accepted, until its receipt is checked. */
export interface PendingTicket {
  id: string;
  token: string;
}

/** One push_sends row, before it's saved. */
export interface PushSendRow {
  user_id: string;
  kind: PushKind;
  phones: number;
  accepted: number;
  refused: number;
  send_errors: string[];
  /** Null when Expo accepted none, so there's no receipt to check. */
  tickets: PendingTicket[] | null;
  /** Set now when there's nothing to check later. */
  checked_at: string | null;
  delivered: number | null;
  failed: number | null;
}

/** What Expo answered for one batch: its tickets, or why the request failed. */
export type BatchResult = { tickets: ExpoPushTicket[] } | { failure: string };

/**
 * One row per account the push went to. `owners` maps each token to its
 * account. A message with no ticket counts as refused.
 */
export function pushSendRows(
  kind: PushKind,
  owners: Map<string, string>,
  batches: { messages: ExpoPushMessage[]; result: BatchResult }[],
  now: string
): PushSendRow[] {
  const rows = new Map<string, PushSendRow>();
  for (const { messages, result } of batches) {
    messages.forEach((message, index) => {
      const userId = owners.get(message.to);
      if (!userId) return;
      let row = rows.get(userId);
      if (!row) {
        row = { user_id: userId, kind, phones: 0, accepted: 0, refused: 0, send_errors: [], tickets: [], checked_at: null, delivered: null, failed: null };
        rows.set(userId, row);
      }
      row.phones += 1;
      const ticket = "tickets" in result ? result.tickets[index] : undefined;
      if (ticket?.status === "ok") {
        row.accepted += 1;
        row.tickets!.push({ id: ticket.id, token: message.to });
      } else {
        row.refused += 1;
        const error = "failure" in result ? result.failure : (ticket?.details?.error ?? "NoTicket");
        if (!row.send_errors.includes(error)) row.send_errors.push(error);
      }
    });
  }
  for (const row of rows.values()) {
    if (row.tickets!.length === 0) {
      row.tickets = null;
      row.checked_at = now;
      row.delivered = 0;
      row.failed = 0;
    }
  }
  return [...rows.values()];
}

/** Expo's receipt for one accepted push. */
export type ExpoPushReceipt = { status: "ok" } | { status: "error"; message?: string; details?: { error?: string } };

export interface ReceiptSummary {
  delivered: number;
  failed: number;
  receipt_errors: string[];
  /** Tokens Expo says no longer reach a phone. */
  gone: string[];
  /** Tickets with no receipt yet. */
  waiting: number;
}

/** What the receipts say about one row's pushes. */
export function summarizeReceipts(tickets: PendingTicket[], receipts: Record<string, ExpoPushReceipt | undefined>): ReceiptSummary {
  const summary: ReceiptSummary = { delivered: 0, failed: 0, receipt_errors: [], gone: [], waiting: 0 };
  for (const ticket of tickets) {
    const receipt = receipts[ticket.id];
    if (!receipt) {
      summary.waiting += 1;
    } else if (receipt.status === "ok") {
      summary.delivered += 1;
    } else {
      summary.failed += 1;
      const error = receipt.details?.error ?? "Unknown";
      if (!summary.receipt_errors.includes(error)) summary.receipt_errors.push(error);
      if (error === "DeviceNotRegistered") summary.gone.push(ticket.token);
    }
  }
  return summary;
}

/** Expo keeps receipts for 24 hours. Past this, a missing one won't come. */
export const RECEIPT_GIVE_UP_HOURS = 23;

/** Expo says to wait about 15 minutes before asking for receipts. */
export const RECEIPT_WAIT_MINUTES = 15;
