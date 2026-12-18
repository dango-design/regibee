// Tracking invitation emails: whether each one was delivered, bounced or
// opened. Invitations and reminders to event guests are tracked in full
// (sendEventInvitations in src/lib/email.ts). Every other email to a guest
// is tracked only for bounces, so Regibee can stop emailing an address that
// keeps bouncing (src/lib/email-bounces.ts). Hosts see the result on their
// guest list (src/lib/guest-opens.ts). Nothing about it goes to analytics.
//
// - Delivered and bounced come from Resend's webhook. Each invitation carries
//   two Resend tags, the kind and the guest's id, and Resend sends them back
//   with each event. Copies to a family person's own address, sent before
//   2026-12-08, also name a copy_id: that person's row took the copy's id
//   when the family was split (src/lib/household-split.ts). Other guest
//   emails carry the kind "guest" and the event's id, and the webhook finds
//   the guest by the address it went to.
//   src/app/api/webhooks/resend/route.ts reads them.
// - Opened comes from a 1x1 image at the end of the email, and from
//   Resend's own open tracking when it's on, through the same webhook. Loading it calls
//   src/app/api/email/open/[file]/route.ts with the guest's id. The id, not
//   the RSVP token, goes in the image's address: image proxies such as
//   Gmail's log the addresses they fetch, and the token lets someone RSVP.
//   Some email apps load the image by themselves as the email arrives. Loads
//   that are clearly one of those don't count (isAutomaticLoad, isTooSoon).
//
// - An email about replies to a comment (src/lib/comment-replies-server.ts)
//   has its own image and tag, which name its row in comment_reply_emails, so
//   its delivery and first open are saved there. Those emails go to hosts too.
//
// This file has no imports, so tests can use it.

/** The Resend tag that marks an email as a guest's invitation or reminder. */
export const INVITATION_KIND = "invitation";

/** The Resend tag that marks any other email to an event's guest. */
export const GUEST_KIND = "guest";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuestId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/**
 * The Resend tags for a guest's invitation. Tag values allow letters, digits,
 * _ and -. An email from a send names the send (event_sends,
 * src/lib/event-sends.ts), so its history counts it.
 */
export function invitationTags(guestId: string, sendId?: string): { name: string; value: string }[] {
  return [
    { name: "kind", value: INVITATION_KIND },
    { name: "guest_id", value: guestId },
    ...(sendId ? [{ name: "send_id", value: sendId }] : []),
  ];
}

/** The Resend tags for any other email to one of an event's guests. */
export function guestEmailTags(eventId: string): { name: string; value: string }[] {
  return [
    { name: "kind", value: GUEST_KIND },
    { name: "event_id", value: eventId },
  ];
}

/**
 * The Resend tags for an email about replies to a comment. One to a guest
 * also has the tags every guest email has, so its bounces count.
 */
export function replyEmailTags(replyEmailId: string, guestEventId: string | null): { name: string; value: string }[] {
  return [
    ...(guestEventId ? guestEmailTags(guestEventId) : [{ name: "kind", value: "host_reply" }]),
    { name: "reply_email_id", value: replyEmailId },
  ];
}

/** The image that records an open of an email about replies. `k` tells it from an invitation's. */
export function replyPixelUrl(siteUrl: string, replyEmailId: string): string {
  return `${openPixelUrl(siteUrl, replyEmailId)}?k=reply`;
}

/** Whether the image is from an email about replies, so its id names that email and not a guest. */
export function isReplyPixel(url: string): boolean {
  return new URL(url, "https://regibee.invalid").searchParams.get("k") === "reply";
}

/**
 * The address of the image that records an open. It names the guest's id,
 * and the send the email came from, when it came from one.
 */
export function openPixelUrl(siteUrl: string, guestId: string, sendId?: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/api/email/open/${guestId}.gif${sendId ? `?s=${sendId}` : ""}`;
}

/** The send's id from the image's address, or null. */
export function sendIdFromPixel(url: string): string | null {
  const value = new URL(url, "https://regibee.invalid").searchParams.get("s");
  return isGuestId(value) ? value.toLowerCase() : null;
}

/** The guest's id in the image's file name, "<id>.gif", or null. */
export function guestIdFromPixel(file: string): string | null {
  const id = file.replace(/\.gif$/i, "");
  return isGuestId(id) ? id.toLowerCase() : null;
}

/**
 * Gmail loads an email's images as it arrives when the person has Gmail open,
 * before they look at the email. Those loads name a 2015 version of Edge that
 * nobody uses now. When the person opens the email, Gmail loads the image
 * again through its image proxy, which names itself GoogleImageProxy.
 */
const GMAIL_EARLY_LOAD = /\bEdge\/12\.246\b/;

/** Whether the image was loaded by an email app on its own, by its user agent. */
export function isAutomaticLoad(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && GMAIL_EARLY_LOAD.test(userAgent));
}

/**
 * How long after an email arrives a load of its image is too soon to be a
 * person. On a real send, Gmail's own loads came within 3 seconds. This
 * catches email apps isAutomaticLoad doesn't know. Someone who does open the
 * email this fast shows once they load it again or view the invitation.
 */
export const TOO_SOON_MS = 10 * 1000;

/** Whether a load came too soon after the email was sent, or delivered if that's later. */
export function isTooSoon(at: string, email: { sent_at: string | null; delivered_at: string | null }): boolean {
  const arrived = [email.sent_at, email.delivered_at]
    .map((time) => (time ? Date.parse(time) : NaN))
    .filter((time) => Number.isFinite(time));
  return arrived.length > 0 && Date.parse(at) - Math.max(...arrived) < TOO_SOON_MS;
}

/**
 * The email's HTML with the image last, just before </body>. It's 1x1,
 * transparent and has an empty alt, so no email app shows anything for it.
 */
export function withOpenPixel(html: string, pixelUrl: string): string {
  const img = `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0" />`;
  const end = html.lastIndexOf("</body>");
  return end === -1 ? html + img : html.slice(0, end) + img + html.slice(end);
}

/** The change one of Resend's webhook events makes to a guest. */
export type DeliveryChange = {
  /** The addresses the email went to, to check it's still the guest's. */
  to: string[];
  status: "delivered" | "bounced" | "opened";
  at: string;
  /** Resend's id for the email, so a bounce sent twice counts once. */
  emailId: string | null;
} & (
  | {
      kind: "invitation";
      guestId: string;
      /**
       * On a copy to a family person's own address sent before 2026-12-08:
       * the copy's id, which that person's guest row now has.
       */
      copyId?: string;
      /** The send it came from (event_sends), when it came from one. */
      sendId?: string;
    }
  /** Any other guest email: the guest is whoever on the event has the address. */
  | { kind: "guest"; eventId: string }
);

/**
 * Reads one of Resend's webhook events. Delivered counts as delivered.
 * Bounced, failed (Resend couldn't send it) and suppressed (Resend didn't
 * send it, since the address bounced or complained before) count as
 * bounced. Opened, from Resend's own open tracking when it's on, counts the
 * same as our image loading, for invitations only. Anything else, or an
 * email that isn't to an event guest, changes nothing.
 */
export function deliveryChange(event: unknown): DeliveryChange | null {
  if (!event || typeof event !== "object") return null;
  const { type, created_at, data } = event as { type?: unknown; created_at?: unknown; data?: unknown };
  if (!data || typeof data !== "object") return null;
  const { tags, to, email_id } = data as { tags?: unknown; to?: unknown; email_id?: unknown };
  const tagList = readTags(tags);

  const status = eventStatus(type);
  if (!status) return null;

  const at = eventTime(created_at);
  const addresses = (Array.isArray(to) ? to : typeof to === "string" ? [to] : [])
    .filter((a): a is string => typeof a === "string")
    .map(bareAddress);
  const emailId = typeof email_id === "string" && email_id ? email_id : null;

  if (tagList.kind === INVITATION_KIND && isGuestId(tagList.guest_id)) {
    const copyId = isGuestId(tagList.copy_id) ? tagList.copy_id.toLowerCase() : undefined;
    const sendId = isGuestId(tagList.send_id) ? tagList.send_id.toLowerCase() : undefined;
    return {
      kind: "invitation",
      guestId: tagList.guest_id.toLowerCase(),
      ...(copyId && { copyId }),
      ...(sendId && { sendId }),
      to: addresses,
      status,
      at,
      emailId,
    };
  }
  // Only invitations carry the image, so an open of any other email says nothing.
  if (tagList.kind === GUEST_KIND && isGuestId(tagList.event_id) && status !== "opened" && addresses.length > 0) {
    return { kind: "guest", eventId: tagList.event_id.toLowerCase(), to: addresses, status, at, emailId };
  }
  return null;
}

function eventStatus(type: unknown): DeliveryChange["status"] | null {
  if (type === "email.delivered") return "delivered";
  if (type === "email.bounced" || type === "email.failed" || type === "email.suppressed") return "bounced";
  return type === "email.opened" ? "opened" : null;
}

function eventTime(createdAt: unknown): string {
  return typeof createdAt === "string" && Number.isFinite(Date.parse(createdAt)) ? createdAt : new Date().toISOString();
}

/** What one of Resend's webhook events says about an email about replies, or null for any other email. */
export function replyEmailChange(
  event: unknown,
): { replyEmailId: string; status: DeliveryChange["status"]; at: string } | null {
  if (!event || typeof event !== "object") return null;
  const { type, created_at, data } = event as { type?: unknown; created_at?: unknown; data?: unknown };
  const id = data && typeof data === "object" ? readTags((data as { tags?: unknown }).tags).reply_email_id : null;
  const status = eventStatus(type);
  if (!status || !isGuestId(id)) return null;
  return { replyEmailId: id.toLowerCase(), status, at: eventTime(created_at) };
}

/** Resend sends tags as { name: value }. Older payloads sent [{ name, value }]. */
function readTags(tags: unknown): Record<string, string> {
  if (Array.isArray(tags)) {
    const out: Record<string, string> = {};
    for (const tag of tags) {
      if (tag && typeof tag === "object" && typeof tag.name === "string" && typeof tag.value === "string") {
        out[tag.name] = tag.value;
      }
    }
    return out;
  }
  if (tags && typeof tags === "object") {
    return Object.fromEntries(Object.entries(tags).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  return {};
}

/** "Name <a@b.com>" or "a@b.com" as "a@b.com", in lower case. */
export function bareAddress(address: string): string {
  const match = address.match(/<([^>]+)>/);
  return (match ? match[1] : address).trim().toLowerCase();
}

/**
 * Whether an event is about the guest's current address. A host who fixed a
 * guest's address shouldn't see the old one's bounce arrive late. With a test
 * recipient set, every email goes to that one address, so any address counts.
 */
export function isForCurrentAddress(change: DeliveryChange, guestEmail: string | null, testRecipient?: string | null): boolean {
  if (testRecipient) return true;
  if (!guestEmail) return false;
  return change.to.includes(guestEmail.trim().toLowerCase());
}

