// Server-only: tells whoever wrote a comment that someone replied to it.
//
// - A host gets a push. They see every comment on the event's page anyway.
// - A guest with the app gets a push. It's the only notice they get.
// - Any other guest gets an email, once a day per event at most. Replies that
//   come after it wait (event_comments.reply_notice), and the hourly job
//   (/api/cron/gift-holds) sends them together when the day is over, unless
//   the guest has opened their invitation since and seen them.
//
// Nobody else hears about a reply, except the hosts, who hear about every
// guest's comment (src/lib/actions/event-comments.ts).

import { visitorEmailAllowance } from "@/lib/email-budget";
import { sendCommentRepliesEmail } from "@/lib/email";
import { withoutStopped } from "@/lib/email-bounces-server";
import { REPLY_EMAIL_EVERY_MS, replyEmailDue } from "@/lib/event-guest-list";
import { isRequest } from "@/lib/event-rsvp-rules";
import { eventHostIds } from "@/lib/events-server";
import type { EventDetails } from "@/lib/events";
import { accountsByEmail } from "@/lib/guest-follows";
import { commentReplyPush } from "@/lib/push";
import { sendPush } from "@/lib/push-server";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** A reply still waiting after this long is old news, so it isn't emailed. */
const GIVE_UP_MS = 7 * 24 * 60 * 60 * 1000;
/** How many waiting replies one run of the job reads. */
const BATCH = 500;

interface GuestRow {
  id: string;
  name: string;
  email: string | null;
  token: string;
  profile_id: string | null;
  rsvp_status: string;
  last_opened_at: string | null;
  reply_emailed_at: string | null;
}

const GUEST_COLUMNS = "id, name, email, token, profile_id, rsvp_status, last_opened_at, reply_emailed_at";

async function setNotice(replyIds: string[], notice: "waiting" | "done"): Promise<void> {
  if (replyIds.length === 0) return;
  const { error } = await supabaseAdmin.from("event_comments").update({ reply_notice: notice }).in("id", replyIds);
  if (error) console.error("[comment replies] Failed to save who was told:", error);
}

/** The account a guest row belongs to: the one it's linked to, or the one with its confirmed address. */
async function accountOf(guest: Pick<GuestRow, "email" | "profile_id">): Promise<string | null> {
  if (guest.profile_id) return guest.profile_id;
  const address = guest.email?.trim().toLowerCase();
  return address ? ((await accountsByEmail([address])).get(address) ?? null) : null;
}

async function hasPhone(accountId: string): Promise<boolean> {
  const { count } = await supabaseAdmin
    .from("push_tokens")
    .select("token", { count: "exact", head: true })
    .eq("user_id", accountId);
  return (count ?? 0) > 0;
}

/**
 * Tells the writer of `answered` about this reply, which was saved as waiting
 * when that's a guest. Never throws. Returns the hosts told here, so the push
 * about every comment can leave them out.
 */
export async function tellAboutReply(opts: {
  event: EventDetails;
  reply: { id: string; name: string; body: string };
  answered: { guest_id: string | null; author_id: string | null };
}): Promise<string[]> {
  const { event, reply, answered } = opts;
  try {
    const hostIds = await eventHostIds(event);
    if (answered.author_id) {
      // Someone who stopped hosting can't open the event's page.
      if (!hostIds.includes(answered.author_id)) return [];
      await sendPush([answered.author_id], commentReplyPush(event, reply.name, reply.body, "host"), "comment_reply");
      return [answered.author_id];
    }
    if (!answered.guest_id) return [];
    const { data } = await supabaseAdmin.from("event_guests").select(GUEST_COLUMNS).eq("id", answered.guest_id).maybeSingle();
    const guest = data as GuestRow | null;
    if (!guest) return [];
    const account = await accountOf(guest);
    const isHost = account !== null && hostIds.includes(account);
    if (account && (isHost || (await hasPhone(account)))) {
      await setNotice([reply.id], "done");
      await sendPush([account], commentReplyPush(event, reply.name, reply.body, isHost ? "host" : "guest"), "comment_reply");
      return isHost ? [account] : [];
    }
    await emailWaitingReplies(event, guest);
  } catch (err) {
    console.error("[comment replies] Failed to tell someone about a reply:", err);
  }
  return [];
}

/**
 * Emails a guest the replies waiting for them, unless they had such an email
 * in the last day. True when one went out.
 */
async function emailWaitingReplies(event: EventDetails, guest: GuestRow): Promise<boolean> {
  if (!replyEmailDue(guest.reply_emailed_at)) return false;

  const { data: theirs } = await supabaseAdmin.from("event_comments").select("id, body").eq("event_id", event.id).eq("guest_id", guest.id);
  const commentOf = new Map((theirs ?? []).map((row) => [row.id as string, row.body as string]));
  if (commentOf.size === 0) return false;
  const { data: rows } = await supabaseAdmin
    .from("event_comments")
    .select("id, name, body, answers_id")
    .eq("event_id", event.id)
    .eq("reply_notice", "waiting")
    .in("answers_id", [...commentOf.keys()])
    .order("created_at", { ascending: true });
  const waiting = (rows ?? []) as { id: string; name: string; body: string; answers_id: string }[];
  if (waiting.length === 0) return false;

  const email = guest.email?.trim();
  const reachable = email && !isRequest(guest.rsvp_status) && (await withoutStopped(event, [email], (address) => address)).length > 0;
  if (!reachable) {
    await setNotice(waiting.map((row) => row.id), "done");
    return false;
  }

  // Claimed first, so two replies at once, or a reply and the job, send one email.
  const now = new Date();
  const { data: claimed, error } = await supabaseAdmin
    .from("event_guests")
    .update({ reply_emailed_at: now.toISOString() })
    .eq("id", guest.id)
    .or(`reply_emailed_at.is.null,reply_emailed_at.lte."${new Date(now.getTime() - REPLY_EMAIL_EVERY_MS).toISOString()}"`)
    .select("id");
  if (error || !claimed?.length) {
    if (error) console.error("[comment replies] Failed to claim an email:", error);
    return false;
  }

  // With none left today, the replies wait and the job tries again.
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "comment_reply");
  if ((await allow(1, email)) < 1) {
    await supabaseAdmin.from("event_guests").update({ reply_emailed_at: guest.reply_emailed_at }).eq("id", guest.id);
    return false;
  }

  await setNotice(waiting.map((row) => row.id), "done");
  return sendCommentRepliesEmail({
    event,
    guest: { email, token: guest.token },
    replies: waiting.map((row) => ({ name: row.name, body: row.body, comment: commentOf.get(row.answers_id) ?? "" })),
  });
}

/** The hourly job: emails the replies still waiting for a guest whose day is over. */
export async function processWaitingReplies(): Promise<{ sent: number }> {
  const result = { sent: 0 };
  const { data, error } = await supabaseAdmin
    .from("event_comments")
    .select("id, event_id, answers_id, created_at")
    .eq("reply_notice", "waiting")
    .order("created_at", { ascending: true })
    .limit(BATCH);
  if (error) {
    // 42703: the migration hasn't run, so there are no replies yet.
    if (error.code !== "42703") console.error("[comment replies] Failed to read waiting replies:", error);
    return result;
  }
  const waiting = (data ?? []) as { id: string; event_id: string; answers_id: string | null; created_at: string }[];
  if (waiting.length === 0) return result;

  const inChunks = async <T>(ids: string[], read: (part: string[]) => PromiseLike<{ data: unknown }>): Promise<T[]> => {
    const rows: T[] = [];
    for (let start = 0; start < ids.length; start += 100) {
      rows.push(...(((await read(ids.slice(start, start + 100))).data ?? []) as T[]));
    }
    return rows;
  };
  const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const answered = new Map(
    (
      await inChunks<{ id: string; guest_id: string | null }>(unique(waiting.map((row) => row.answers_id)), (part) =>
        supabaseAdmin.from("event_comments").select("id, guest_id").in("id", part),
      )
    ).map((row) => [row.id, row.guest_id]),
  );
  const guests = new Map(
    (
      await inChunks<GuestRow>(unique([...answered.values()]), (part) =>
        supabaseAdmin.from("event_guests").select(GUEST_COLUMNS).in("id", part),
      )
    ).map((guest) => [guest.id, guest]),
  );
  const events = new Map(
    (
      await inChunks<EventDetails>(unique(waiting.map((row) => row.event_id)), (part) =>
        supabaseAdmin.from("events").select("*").in("id", part),
      )
    ).map((event) => [event.id, event]),
  );

  const oldest = Date.now() - GIVE_UP_MS;
  const finished: string[] = [];
  const toEmail = new Map<string, { event: EventDetails; guest: GuestRow }>();
  for (const row of waiting) {
    const guestId = row.answers_id ? answered.get(row.answers_id) : null;
    const guest = guestId ? guests.get(guestId) : undefined;
    const event = events.get(row.event_id);
    const at = Date.parse(row.created_at);
    const seen = guest?.last_opened_at ? Date.parse(guest.last_opened_at) > at : false;
    if (!guest || !event || !event.allow_comments || event.cancelled_at || seen || at < oldest) finished.push(row.id);
    else toEmail.set(guest.id, { event, guest });
  }
  for (let start = 0; start < finished.length; start += 100) await setNotice(finished.slice(start, start + 100), "done");
  for (const { event, guest } of toEmail.values()) {
    if (await emailWaitingReplies(event, guest)) result.sent += 1;
  }
  return result;
}
