// Server-only: sends push notifications to the phone app through Expo's push
// service, next to the emails in mailer.ts. See push.ts for the rules.
//
// Pushes don't count against the email limits (src/lib/account-levels.ts):
// Expo doesn't charge for them, and they only go to accounts that turned
// them on in the app, never to an address someone typed in.
//
// Each push leaves a row in push_sends (src/lib/push-log.ts), and
// checkPushReceipts fills in whether it arrived.

import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin";
import { expoMessages, unregisteredTokens, type ExpoPushMessage, type ExpoPushTicket, type PushNotice } from "./push";
import {
  pushSendRows,
  summarizeReceipts,
  RECEIPT_GIVE_UP_HOURS,
  RECEIPT_WAIT_MINUTES,
  type BatchResult,
  type ExpoPushReceipt,
  type PendingTicket,
  type PushKind,
} from "./push-log";

// The end-to-end tests catch pushes on this computer instead (e2e/push-catcher.mjs).
const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL || "https://exp.host/--/api/v2/push/send";
const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";

/** Expo answers at most 1,000 receipts in one request. */
const RECEIPT_BATCH = 1000;

function expoHeaders(): Record<string, string> {
  return {
    accept: "application/json",
    "content-type": "application/json",
    // Only needed if "enhanced push security" is turned on for the Expo project.
    ...(process.env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
  };
}

async function removeTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  const { error } = await supabaseAdmin.from("push_tokens").delete().in("token", tokens);
  if (error) console.error("[push] Couldn't remove old push tokens:", error.message);
}

/**
 * Sends one notice to every phone the accounts turned notifications on for.
 * Never throws: a push that fails is logged and skipped, like an email.
 */
export async function sendPush(
  userIds: string[],
  notice: PushNotice,
  kind: PushKind,
  /** For a push about a reply: whether it goes to a host or a guest (push_sends.to_host). */
  { toHost }: { toHost?: boolean } = {},
): Promise<void> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return;
  try {
    const { data, error } = await supabaseAdmin.from("push_tokens").select("token, user_id").in("user_id", ids);
    if (error) {
      // Before the push_tokens migration runs, there's nothing to send to.
      console.error("[push] Couldn't read push tokens:", error.message);
      return;
    }
    const owners = new Map((data ?? []).map((row) => [row.token as string, row.user_id as string]));
    if (owners.size === 0) return;

    // One id for each account's push, so a tap on any of its phones counts.
    const refs = new Map([...new Set(owners.values())].map((id) => [id, randomUUID() as string]));

    const gone: string[] = [];
    const sent: { messages: ExpoPushMessage[]; result: BatchResult }[] = [];
    for (const batch of expoMessages([...owners.keys()], notice)) {
      for (const message of batch) message.data.ref = refs.get(owners.get(message.to) ?? "");
      let result: BatchResult;
      try {
        const response = await fetch(EXPO_PUSH_URL, { method: "POST", headers: expoHeaders(), body: JSON.stringify(batch) });
        if (!response.ok) {
          console.error(`[push] Expo answered ${response.status}:`, await response.text().catch(() => ""));
          result = { failure: `HTTP${response.status}` };
        } else {
          const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
          const tickets = (Array.isArray(body?.data) ? body.data : []) as ExpoPushTicket[];
          for (const ticket of tickets) {
            if (ticket.status === "error" && ticket.details?.error !== "DeviceNotRegistered") {
              console.error("[push] Expo refused a push:", ticket.details?.error ?? ticket.message);
            }
          }
          gone.push(...unregisteredTokens(batch, tickets));
          result = { tickets };
        }
      } catch (err) {
        console.error("[push] Failed to send:", err);
        result = { failure: "SendFailed" };
      }
      sent.push({ messages: batch, result });
    }

    await removeTokens(gone);

    const rows = pushSendRows(kind, owners, sent, new Date().toISOString()).map((row) => ({
      ...row,
      ref: refs.get(row.user_id),
      ...(toHost === undefined ? {} : { to_host: toHost }),
    }));
    if (rows.length > 0) {
      const { error: logError } = await supabaseAdmin.from("push_sends").insert(rows);
      // Before the push_sends migration runs, the push still goes.
      if (logError) console.error("[push] Couldn't log a push:", logError.message);
    }
  } catch (err) {
    console.error("[push] Failed to send:", err);
  }
}

/**
 * Asks Expo whether the pushes it accepted reached Apple or Google, and
 * records the answer on their push_sends rows. A pg_cron job calls it every
 * 15 minutes through /api/cron/push-receipts. Rows still waiting after
 * RECEIPT_GIVE_UP_HOURS are closed with what came back.
 */
export async function checkPushReceipts(): Promise<{ checked: number; delivered: number; failed: number; removedTokens: number }> {
  const result = { checked: 0, delivered: 0, failed: 0, removedTokens: 0 };
  const waitUntil = new Date(Date.now() - RECEIPT_WAIT_MINUTES * 60_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("push_sends")
    .select("id, sent_at, tickets")
    .is("checked_at", null)
    .lte("sent_at", waitUntil)
    .order("sent_at", { ascending: true })
    .limit(500);
  if (error) {
    console.error("[push] Couldn't read pushes waiting for receipts:", error.message);
    return result;
  }
  const rows = (data ?? []) as { id: number; sent_at: string; tickets: PendingTicket[] | null }[];
  if (rows.length === 0) return result;

  const ids = rows.flatMap((row) => (row.tickets ?? []).map((ticket) => ticket.id));
  const receipts: Record<string, ExpoPushReceipt | undefined> = {};
  for (let start = 0; start < ids.length; start += RECEIPT_BATCH) {
    try {
      const response = await fetch(EXPO_RECEIPTS_URL, {
        method: "POST",
        headers: expoHeaders(),
        body: JSON.stringify({ ids: ids.slice(start, start + RECEIPT_BATCH) }),
      });
      if (!response.ok) {
        console.error(`[push] Expo answered ${response.status} for receipts:`, await response.text().catch(() => ""));
        return result;
      }
      const body = (await response.json().catch(() => null)) as { data?: Record<string, ExpoPushReceipt> } | null;
      Object.assign(receipts, body?.data ?? {});
    } catch (err) {
      console.error("[push] Failed to read receipts:", err);
      return result;
    }
  }

  const giveUp = Date.now() - RECEIPT_GIVE_UP_HOURS * 3_600_000;
  const now = new Date().toISOString();
  const gone: string[] = [];
  for (const row of rows) {
    const summary = summarizeReceipts(row.tickets ?? [], receipts);
    // Wait for the rest, unless Expo won't have them any more.
    if (summary.waiting > 0 && new Date(row.sent_at).getTime() > giveUp) continue;
    const { error: updateError } = await supabaseAdmin
      .from("push_sends")
      .update({
        delivered: summary.delivered,
        failed: summary.failed,
        receipt_errors: summary.receipt_errors,
        // The tokens are only kept for this check.
        tickets: null,
        checked_at: now,
      })
      .eq("id", row.id);
    if (updateError) {
      console.error("[push] Couldn't save a push's receipts:", updateError.message);
      continue;
    }
    result.checked += 1;
    result.delivered += summary.delivered;
    result.failed += summary.failed;
    gone.push(...summary.gone);
  }

  await removeTokens([...new Set(gone)]);
  result.removedTokens = new Set(gone).size;
  return result;
}
