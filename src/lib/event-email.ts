import { getMailer, sendEmail } from "./mailer";
import { refusedForLimit } from "./email-failure";
import { supabaseAdmin } from "./supabase-admin";
import { withoutStopped } from "./email-bounces-server";
import { guestEmailTags } from "./email-tracking";
import type { CoHostRole } from "./event-host-roles";
import { formatEventDate, type EventDetails, type EventGuest, type GiftExchange } from "./events";
import {
  coHostInviteHtml,
  coHostInviteSubject,
  eventHandedOffHtml,
  exchangeAssignmentHtml,
  exchangeDrawSubject,
  listMadeHtml,
  listRequestHtml,
  listRequestSubject,
  registryLinkedHtml,
} from "./event-email-templates";
import { resolveRegistryLink } from "./events-server";
import { FROM, fromHost, hostReplyTo } from "./email-senders";
import { pushToGuests, type GuestPush, type PushGuest } from "./guest-push-server";
import { exchangeDrawPush, exchangeReminderPush, exchangeWishlistPush } from "./push";
import { emailName } from "@/lib/shown-hosts";

// Emails about co-hosts, linked registries and gift exchanges. The invitation
// and RSVP emails are in email.ts. Both send through mailer.ts, which uses
// Resend, or Mailpit in the end-to-end tests.

// Resend's free testing sender can only deliver to the account email.
const TEST_RECIPIENT_OVERRIDE = process.env.RESEND_TEST_RECIPIENT;

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | null)?.trim() || "Someone";
}

/**
 * Tells the managers of each registry that someone who doesn't manage it
 * linked it to their event. The person who linked it is left out.
 */
export async function notifyRegistryLinked(opts: {
  event: Pick<EventDetails, "id" | "slug" | "title"> & { event_date?: string | null };
  registryIds: string[];
  linkedBy: string;
}) {
  try {
    const [linkedByName, { data: event }] = await Promise.all([
      nameOf(opts.linkedBy),
      supabaseAdmin.from("events").select("event_date").eq("id", opts.event.id).maybeSingle(),
    ]);
    for (const registryId of opts.registryIds) {
      const [{ data: registry }, { data: managers }] = await Promise.all([
        supabaseAdmin.from("registries").select("id, title, owner_id").eq("id", registryId).maybeSingle(),
        supabaseAdmin.from("registry_managers").select("user_id").eq("registry_id", registryId),
      ]);
      if (!registry) continue;
      const userIds = [...new Set([registry.owner_id as string, ...(managers || []).map((m) => m.user_id as string)])].filter(
        (id) => id !== opts.linkedBy,
      );
      for (const userId of userIds) {
        const [{ data: user }, ownerName] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(userId),
          nameOf(userId),
        ]);
        const email = user?.user?.email;
        if (!email) continue;
        await sendEmail({
          from: FROM,
          to: TEST_RECIPIENT_OVERRIDE || email,
          subject: `${linkedByName} linked your registry to ${opts.event.title}`,
          html: registryLinkedHtml({
            ownerName: ownerName === "Someone" ? "there" : ownerName,
            linkedByName,
            registryTitle: registry.title,
            eventTitle: opts.event.title,
            eventDate: event?.event_date ? formatEventDate(event.event_date) : null,
            eventUrl: `${siteUrl()}/e/${opts.event.slug}`,
            registryDashboardUrl: `${siteUrl()}/dashboard/registry/${registry.id}`,
          }),
        });
      }
    }
  } catch (err) {
    console.error("[email] Failed to send registry linked email:", err);
  }
}

export async function sendCoHostInvite(opts: {
  toEmail: string;
  inviterName: string;
  eventTitle: string;
  token: string;
  role?: CoHostRole;
}) {
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: coHostInviteSubject(opts.inviterName, opts.eventTitle),
      html: coHostInviteHtml({
        inviterName: opts.inviterName,
        eventTitle: opts.eventTitle,
        inviteUrl: `${siteUrl()}/host-invite/${opts.token}`,
        role: opts.role,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send co-host invite:", err);
  }
}

/** Tells the new owner of an event that it was handed to them. */
export async function sendEventHandedOff(opts: {
  toEmail: string;
  fromName: string;
  eventId: string;
  eventTitle: string;
  eventDate: string | null;
}) {
  try {
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      subject: `${opts.fromName} made you the host of ${opts.eventTitle}`,
      html: eventHandedOffHtml({
        fromName: opts.fromName,
        eventTitle: opts.eventTitle,
        eventDate: opts.eventDate ? formatEventDate(opts.eventDate) : null,
        eventUrl: `${siteUrl()}/dashboard/events/${opts.eventId}`,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send the hand-off email:", err);
  }
}

/** Asks the person an event is for to make a gift list (see acceptListRequest). */
export async function sendListRequest(opts: {
  toEmail: string;
  honoreeName: string;
  hostName: string;
  eventTitle: string;
  eventDate: string | null;
  listNoun: string;
  token: string;
  replyTo: string | null;
}) {
  try {
    await sendEmail({
      from: fromHost(opts.hostName),
      to: TEST_RECIPIENT_OVERRIDE || opts.toEmail,
      replyTo: hostReplyTo(opts.replyTo),
      subject: listRequestSubject(opts.hostName, opts.listNoun, opts.eventTitle),
      html: listRequestHtml({
        honoreeName: opts.honoreeName,
        hostName: opts.hostName,
        eventTitle: opts.eventTitle,
        eventDate: opts.eventDate ? formatEventDate(opts.eventDate) : null,
        listNoun: opts.listNoun,
        requestUrl: `${siteUrl()}/list-request/${opts.token}`,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to send a list request:", err);
  }
}

/** Tells the host that the person they asked made their list (see acceptListRequest). */
export async function sendListMade(opts: {
  hostId: string;
  honoreeName: string;
  listNoun: string;
  eventId: string;
  eventTitle: string;
}) {
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(opts.hostId);
    const email = data?.user?.email;
    if (!email) return;
    await sendEmail({
      from: FROM,
      to: TEST_RECIPIENT_OVERRIDE || email,
      subject: `${opts.honoreeName} made their ${opts.listNoun} for ${opts.eventTitle}`,
      html: listMadeHtml({
        honoreeName: opts.honoreeName,
        listNoun: opts.listNoun,
        eventTitle: opts.eventTitle,
        eventUrl: `${siteUrl()}/dashboard/events/${opts.eventId}?tab=gifts`,
      }),
    });
  } catch (err) {
    console.error("[email] Failed to tell a host their list was made:", err);
  }
}

// Resend takes up to 100 emails in one batch request.
const BATCH_SIZE = 100;

/**
 * Emails each giver the person they drew. Replies go to the host. A giver
 * with no address of their own, like a kid, comes with a family member's
 * address in `email` and keeps their own link (the draw does this). Givers
 * whose email went to their own address get a push too. Returns how many
 * emails went, and the ids of the givers whose email Resend refused for a
 * limit.
 */
export async function sendExchangeAssignments(opts: {
  event: EventDetails;
  exchange: GiftExchange;
  hostName: string;
  replyTo: string | null;
  redraw: boolean;
  pairs: {
    giver: EventGuest & { email: string };
    giftee: EventGuest;
    /**
     * The address is a family member's. They get no push: it would open their
     * own invitation, which doesn't show the name this giver drew.
     */
    toFamily?: boolean;
  }[];
  /** Sent again after the draw: see exchangeAssignmentHtml. */
  reason?: "reminder" | "wishlist";
  daysLeft?: number;
}): Promise<{ sent: number; unsent: string[] }> {
  // A Regibee wishlist is looked up for its title and slug. Its link then goes
  // through the event's gift route with the giver's own token, the same way
  // the Secret Santa card on their RSVP page does. That route is what marks a
  // gift they reserve as from "Secret Santa", so a plain link would let the
  // wishlist's owner see their name.
  const wishlists = new Map<string, { title: string; slug: string } | null>();
  for (const { giftee } of opts.pairs) {
    if (giftee.wishlist_url && !wishlists.has(giftee.wishlist_url)) {
      const found = await resolveRegistryLink(giftee.wishlist_url);
      wishlists.set(giftee.wishlist_url, found ? { title: found.title, slug: found.slug } : null);
    }
  }
  const wishlistLink = (giver: EventGuest, wishlistUrl: string) => {
    const regibee = wishlists.get(wishlistUrl);
    if (!regibee) return { url: wishlistUrl, title: null };
    const url = `${siteUrl()}/e/${opts.event.slug}/gifts?g=${encodeURIComponent(giver.token)}&to=${encodeURIComponent(regibee.slug)}`;
    return { url, title: regibee.title };
  };

  // An address that bounced too often is skipped (src/lib/email-bounces.ts).
  // The giver still sees their name on their own invitation link.
  const pairs = await withoutStopped(opts.event, opts.pairs, ({ giver }) => giver.email);
  const drawSubject = exchangeDrawSubject(opts.event.title, opts.redraw);
  const reminderSubject = `Reminder: your Secret Santa gift for ${opts.event.title}`;
  const emails = pairs.flatMap(({ giver, giftee }) =>
    [giver.email].map((to) => ({
      from: fromHost(opts.hostName),
      tags: guestEmailTags(opts.event.id),
      to: TEST_RECIPIENT_OVERRIDE || to,
      replyTo: hostReplyTo(opts.replyTo),
      subject:
        opts.reason === "reminder"
          ? reminderSubject
          : opts.reason === "wishlist"
            ? `${giftee.name} added a wishlist for ${opts.event.title}`
            : drawSubject,
      html: exchangeAssignmentHtml({
        giverName: giver.name,
        gifteeName: giftee.name,
        eventTitle: opts.event.title,
        hostName: opts.hostName,
        budget: opts.exchange.budget,
        eventDate: opts.event.event_date ? formatEventDate(opts.event.event_date) : null,
        mailed: opts.exchange.mailed,
        wishlist: giftee.wishlist_url ? wishlistLink(giver, giftee.wishlist_url) : null,
        giftIdeas: giftee.gift_ideas,
        shippingAddress: giftee.shipping_address,
        pageUrl: `${siteUrl()}/e/${opts.event.slug}?g=${encodeURIComponent(giver.token)}`,
        redraw: opts.redraw,
        reason: opts.reason,
        daysLeft: opts.daysLeft,
        giverIsHost: Boolean(opts.replyTo && giver.email.toLowerCase() === opts.replyTo.toLowerCase()),
      }),
    })),
  );

  let sent = 0;
  const unsent: string[] = [];
  const reached: PushGuest[] = [];
  for (let start = 0; start < emails.length; start += BATCH_SIZE) {
    const chunk = emails.slice(start, start + BATCH_SIZE);
    try {
      const { error } = await getMailer().sendBatch(chunk);
      if (!error) {
        sent += chunk.length;
        // Each pair makes one email, in the same order.
        for (const { giver, toFamily } of pairs.slice(start, start + BATCH_SIZE)) {
          if (!toFamily) reached.push({ email: giver.email, profile_id: giver.profile_id });
        }
        continue;
      }
      console.error("[email] Failed to send Secret Santa names:", error);
      if (refusedForLimit(error)) unsent.push(...pairs.slice(start, start + BATCH_SIZE).map(({ giver }) => giver.id));
    } catch (err) {
      console.error("[email] Failed to send Secret Santa names:", err);
    }
  }
  const push: GuestPush =
    opts.reason === "reminder"
      ? { notice: exchangeReminderPush(opts.event, reminderSubject, opts.daysLeft), kind: "exchange_reminder" }
      : opts.reason === "wishlist"
        ? { notice: exchangeWishlistPush(opts.event), kind: "exchange_wishlist" }
        : { notice: exchangeDrawPush(opts.event, drawSubject, opts.redraw), kind: "exchange_draw" };
  pushToGuests(opts.event, reached, push);
  return { sent, unsent };
}

/**
 * After names are drawn, tells a guest's giver that the guest added a
 * wishlist or gift ideas, when they had neither before. `before` is the
 * guest's row as it was before the change. The giver gave their own address
 * and the guest set it off, so it counts against nothing.
 */
export async function notifyGiverOfWishlist(
  eventId: string,
  guestId: string,
  before: { wishlist_url: string | null; gift_ideas: string | null } | null,
) {
  try {
    if (!before || before.wishlist_url || before.gift_ideas) return;
    const [{ data: event }, { data: exchange }, { data: giftee }, { data: giver }] = await Promise.all([
      supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle(),
      supabaseAdmin.from("gift_exchanges").select("*").eq("event_id", eventId).maybeSingle(),
      supabaseAdmin.from("event_guests").select("*").eq("id", guestId).maybeSingle(),
      supabaseAdmin.from("event_guests").select("*").eq("event_id", eventId).eq("giftee_id", guestId).maybeSingle(),
    ]);
    // Only for drawn names: when everyone gives everyone, the lists are on the invitation.
    if (!event || !exchange?.drawn_at || (exchange as GiftExchange).kind === "everyone") return;
    if (!giftee || !(giftee.wishlist_url || giftee.gift_ideas)) return;
    if (!giver?.email || !giver.in_exchange) return;
    const owner = await supabaseAdmin.auth.admin.getUserById(event.owner_id as string);
    const hostName = emailName(event as EventDetails) || (await nameOf(event.owner_id as string));
    await sendExchangeAssignments({
      event: event as EventDetails,
      exchange: exchange as GiftExchange,
      hostName,
      replyTo: owner.data.user?.email ?? null,
      redraw: false,
      reason: "wishlist",
      pairs: [{ giver: giver as EventGuest & { email: string }, giftee: giftee as EventGuest }],
    });
  } catch (err) {
    console.error("[email] Failed to tell a Secret Santa about a new wishlist:", err);
  }
}
