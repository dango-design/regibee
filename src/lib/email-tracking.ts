// Tracking invitation emails: whether each one was delivered, bounced or
// opened. Invitations and reminders to event guests are tracked in full
// (sendEventInvitations in src/lib/email.ts). Every other email to a guest
// is tracked only for bounces, so Regibee can stop emailing an address that
// keeps bouncing (src/lib/email-bounces.ts). Hosts see the result on their
// guest list (src/lib/guest-opens.ts). Nothing about it goes to analytics.
//
// - Delivered and bounced come from Resend's webhook. Each invitation carries
//   two Resend tags, the kind and the guest's id, and Resend sends them back
//   with each event. A copy to a family person's own address also names its
//   row in event_guest_emails (src/lib/family-emails.ts). Other guest emails
//   carry the kind "guest" and the event's id, and the webhook finds the
//   guest, or the family person, by the address it went to.
//   src/app/api/webhooks/resend/route.ts reads them.
// - Opened comes from a 1x1 image at the end of the email, and from
//   Resend's own open tracking when it's on, through the same webhook. Loading it calls
//   src/app/api/email/open/[file]/route.ts with the guest's id. The id, not
//   the RSVP token, goes in the image's address: image proxies such as
//   Gmail's log the addresses they fetch, and the token lets someone RSVP.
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
 * _ and -. A copy to a family person's own address also names its row in
 * event_guest_emails (src/lib/family-emails.ts). An email from a send names
 * the send (event_sends, src/lib/event-sends.ts), so its history counts it.
 */
export function invitationTags(guestId: string, copyId?: string, sendId?: string): { name: string; value: string }[] {
  return [
    { name: "kind", value: INVITATION_KIND },
    { name: "guest_id", value: guestId },
    ...(copyId ? [{ name: "copy_id", value: copyId }] : []),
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
 * The address of the image that records an open. It names the guest's id, or
 * for a copy to a family person's own address, the copy's id, and the send
 * the email came from, when it came from one.
 */
export function openPixelUrl(siteUrl: string, guestId: string, sendId?: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/api/email/open/${guestId}.gif${sendId ? `?s=${sendId}` : ""}`;
}

/** The send's id from the image's address, or null. */
export function sendIdFromPixel(url: string): string | null {
  const value = new URL(url, "https://regibee.invalid").searchParams.get("s");
  return isGuestId(value) ? value.toLowerCase() : null;
}

/** The guest's or copy's id in the image's file name, "<id>.gif", or null. */
export function guestIdFromPixel(file: string): string | null {
  const id = file.replace(/\.gif$/i, "");
  return isGuestId(id) ? id.toLowerCase() : null;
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
      /** For a copy to a family person's own address: its row in event_guest_emails. */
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

  const status =
    type === "email.delivered"
      ? "delivered"
      : type === "email.bounced" || type === "email.failed" || type === "email.suppressed"
        ? "bounced"
        : type === "email.opened"
          ? "opened"
          : null;
  if (!status) return null;

  const at = typeof created_at === "string" && Number.isFinite(Date.parse(created_at)) ? created_at : new Date().toISOString();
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

