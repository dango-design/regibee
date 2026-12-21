// Server-only: tells whoever wrote a comment that someone replied to it, by
// push and by email, whether they're a guest or a host.
//
// - The push goes at once, for every reply, to anyone with the app.
// - The email goes once a day per event at most (claim_comment_reply_email in
//   20261217205312_reply_emails_and_opens.sql). Replies that come after it
//   wait (event_comments.reply_notice), and the hourly job
//   (/api/cron/gift-holds) sends them together when the day is over, unless
//   a guest has opened their invitation since and seen them.
//
// Nobody else hears about a reply, except the hosts, who hear about every
// guest's comment (src/lib/actions/event-comments.ts). Nobody hears about a
// reply a block hides from them (src/lib/comment-blocks.ts): those are saved
// with no notice, and the email leaves out any from someone blocked since.
//
// Both are logged, with whether they were opened: push_sends and
// comment_reply_emails. supabase/reports/replies.sql counts them.

import { commentsBySuspended, isSuspended } from "@/lib/suspensions-server";
import { visitorEmailAllowance } from "@/lib/email-budget";
import { sendCommentRepliesEmail } from "@/lib/email";
import { withoutStopped } from "@/lib/email-bounces-server";
import { REPLY_EMAIL_EVERY_MS } from "@/lib/event-guest-list";
import { isRequest } from "@/lib/event-rsvp-rules";
import { eventHostIds } from "@/lib/events-server";
import type { EventDetails } from "@/lib/events";
import { accountsByEmail } from "@/lib/guest-follows";
import { hiddenWriters, loadViewerBlocks } from "@/lib/comment-blocks-server";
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
}

const GUEST_COLUMNS = "id, name, email, token, profile_id, rsvp_status, last_opened_at";

/** Who wrote the comment that was answered. */
type Writer = { guest: GuestRow } | { hostId: string };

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
 * Tells the writer of `answered` about this reply, which was saved as
 * waiting. Never throws. Returns the hosts told here, so the push about every
 * comment can leave them out.
 */
export async function tellAboutReply(opts: {
  event: EventDetails;
  reply: { id: string; name: string; body: string };
  answered: { guest_id: string | null; author_id: string | null };
}): Promise<string[]> {
  const { event, reply, answered } = opts;
  let told: string[] = [];
  try {
    const hostIds = await eventHostIds(event);
    if (answered.author_id) {
      // Someone who stopped hosting can't open the event's page.
      if (!hostIds.includes(answered.author_id)) {
        await setNotice([reply.id], "done");
        return [];
      }
      told = [answered.author_id];
      await sendPush(told, commentReplyPush(event, reply.name, reply.body, "host"), "comment_reply", { toHost: true });
      await emailWaitingReplies(event, { hostId: answered.author_id });
      return told;
    }
    if (!answered.guest_id) return [];
    const { data } = await supabaseAdmin.from("event_guests").select(GUEST_COLUMNS).eq("id", answered.guest_id).maybeSingle();
    const guest = data as GuestRow | null;
    if (!guest) return [];
    const account = await accountOf(guest);
    if (account) {
      const isHost = hostIds.includes(account);
      if (isHost) told = [account];
      await sendPush(
        [account],
        commentReplyPush(event, reply.name, reply.body, isHost ? "host" : "guest"),
        "comment_reply",
        { toHost: isHost },
      );
    }
    await emailWaitingReplies(event, { guest });
  } catch (err) {
    console.error("[comment replies] Failed to tell someone about a reply:", err);
  }
  return told;
}

/** Where to email the person, and their account if they have one. No address when they can't be emailed. */
async function reach(event: EventDetails, writer: Writer): Promise<{ email: string | null; account: string | null }> {
  if ("hostId" in writer) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(writer.hostId);
    return { email: data?.user?.email ?? null, account: writer.hostId };
  }
  const email = writer.guest.email?.trim();
  if (!email || isRequest(writer.guest.rsvp_status)) return { email: null, account: null };
  if ((await withoutStopped(event, [email], (address) => address)).length === 0) return { email: null, account: null };
  return { email, account: await accountOf(writer.guest) };
}

/**
 * Emails someone the replies waiting for them, unless they had such an email
 * in the last day. True when one went out.
 */
async function emailWaitingReplies(event: EventDetails, writer: Writer): Promise<boolean> {
  const [column, writerId] = "guest" in writer ? ["guest_id", writer.guest.id] : ["author_id", writer.hostId];
  const { data: theirs } = await supabaseAdmin.from("event_comments").select("id, body").eq("event_id", event.id).eq(column, writerId);
  const commentOf = new Map((theirs ?? []).map((row) => [row.id as string, row.body as string]));
  if (commentOf.size === 0) return false;
  const { data: rows } = await supabaseAdmin
    .from("event_comments")
    .select("id, name, body, answers_id, guest_id, author_id")
    .eq("event_id", event.id)
    .eq("reply_notice", "waiting")
    .in("answers_id", [...commentOf.keys()])
    .order("created_at", { ascending: true });
  let waiting = (rows ?? []) as {
    id: string;
    name: string;
    body: string;
    answers_id: string;
    guest_id: string | null;
    author_id: string | null;
  }[];
  if (waiting.length === 0) return false;

  const { email, account } = await reach(event, writer);
  // Replies from someone either side blocked since they were posted aren't sent.
  // When they can't be read, the replies wait for the next run.
  if (account) {
    let hidden: (row: (typeof waiting)[number]) => boolean;
    try {
      hidden = await hiddenWriters(await loadViewerBlocks({ accountId: account, hostsEvent: "hostId" in writer }), waiting);
    } catch (err) {
      console.error("[comment replies] Failed to load blocks:", err);
      return false;
    }
    const gone = waiting.filter(hidden).map((row) => row.id);
    if (gone.length > 0) {
      await setNotice(gone, "done");
      waiting = waiting.filter((row) => !gone.includes(row.id));
      if (waiting.length === 0) return false;
    }
  }
  const waitingIds = waiting.map((row) => row.id);
  if (!email) {
    await setNotice(waitingIds, "done");
    return false;
  }

  // Claimed first, so two replies at once, or a reply and the job, send one email.
  const { data: replyEmailId, error } = await supabaseAdmin.rpc("claim_comment_reply_email", {
    p_event: event.id,
    p_guest: "guest" in writer ? writer.guest.id : null,
    p_host: "hostId" in writer ? writer.hostId : null,
    p_replies: waiting.length,
    p_has_app: account !== null && (await hasPhone(account)),
    p_since: new Date(Date.now() - REPLY_EMAIL_EVERY_MS).toISOString(),
  });
  if (error || !replyEmailId) {
    if (error) console.error("[comment replies] Failed to claim an email:", error);
    return false;
  }
  const unclaim = () => supabaseAdmin.from("comment_reply_emails").delete().eq("id", replyEmailId);

  // With none left today, the replies wait and the job tries again. Only a
  // guest's address was typed in by someone, so only it has a limit of its own.
  const allow = visitorEmailAllowance({ pageId: event.id, ownerId: event.owner_id }, "comment_reply");
  if ((await allow(1, "guest" in writer ? email : undefined)) < 1) {
    await unclaim();
    return false;
  }

  await setNotice(waitingIds, "done");
  const sent = await sendCommentRepliesEmail({
    event,
    email,
    guestToken: "guest" in writer ? writer.guest.token : null,
    replyEmailId: replyEmailId as string,
    replies: waiting.map((row) => ({ name: row.name, body: row.body, comment: commentOf.get(row.answers_id) ?? "" })),
  });
  // An email that never went shouldn't count as one nobody opened.
  if (!sent) await unclaim();
  return sent;
}

/** The hourly job: emails the replies still waiting for someone whose day is over. */
export async function processWaitingReplies(): Promise<{ sent: number }> {
  const result = { sent: 0 };
  const { data, error } = await supabaseAdmin
    .from("event_comments")
    .select("id, event_id, answers_id, created_at, guest_id, author_id")
    .eq("reply_notice", "waiting")
    .order("created_at", { ascending: true })
    .limit(BATCH);
  if (error) {
    // 42703: the migration hasn't run, so there are no replies yet.
    if (error.code !== "42703") console.error("[comment replies] Failed to read waiting replies:", error);
    return result;
  }
  const waiting = (data ?? []) as {
    id: string;
    event_id: string;
    answers_id: string | null;
    created_at: string;
    guest_id: string | null;
    author_id: string | null;
  }[];
  if (waiting.length === 0) return result;
  // A suspended account's replies, and replies on a suspended host's event,
  // aren't emailed (see "Support actions" in .claude/rules/support-view.md).
  const bySuspended = await commentsBySuspended(waiting);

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
      await inChunks<{ id: string; guest_id: string | null; author_id: string | null }>(
        unique(waiting.map((row) => row.answers_id)),
        (part) => supabaseAdmin.from("event_comments").select("id, guest_id, author_id").in("id", part),
      )
    ).map((row) => [row.id, row]),
  );
  const guests = new Map(
    (
      await inChunks<GuestRow>(unique([...answered.values()].map((row) => row.guest_id)), (part) =>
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
  const hostsOf = new Map<string, string[]>();
  const stillHosts = async (event: EventDetails, hostId: string) => {
    if (!hostsOf.has(event.id)) hostsOf.set(event.id, await eventHostIds(event));
    return hostsOf.get(event.id)!.includes(hostId);
  };

  const oldest = Date.now() - GIVE_UP_MS;
  const finished: string[] = [];
  const toEmail = new Map<string, { event: EventDetails; writer: Writer }>();
  for (const row of waiting) {
    const comment = row.answers_id ? answered.get(row.answers_id) : undefined;
    const guest = comment?.guest_id ? guests.get(comment.guest_id) : undefined;
    const hostId = comment?.author_id ?? null;
    const event = events.get(row.event_id);
    const at = Date.parse(row.created_at);
    if (!event || !event.allow_comments || event.cancelled_at || at < oldest) {
      finished.push(row.id);
    } else if (bySuspended.has(row.id) || (await isSuspended(event.owner_id))) {
      finished.push(row.id);
    } else if (guest) {
      const seen = guest.last_opened_at ? Date.parse(guest.last_opened_at) > at : false;
      if (seen) finished.push(row.id);
      else toEmail.set(guest.id, { event, writer: { guest } });
    } else if (hostId && (await stillHosts(event, hostId))) {
      toEmail.set(`${event.id}:${hostId}`, { event, writer: { hostId } });
    } else {
      finished.push(row.id);
    }
  }
  for (let start = 0; start < finished.length; start += 100) await setNotice(finished.slice(start, start + 100), "done");
  for (const { event, writer } of toEmail.values()) {
    if (await emailWaitingReplies(event, writer)) result.sent += 1;
  }
  return result;
}
