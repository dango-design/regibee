// Tracking invitation emails: whether each one was delivered, bounced or
// opened. Only invitations and reminders to event guests are tracked
// (sendEventInvitations in src/lib/email.ts). Hosts see the result on their
// guest list (src/lib/guest-opens.ts). Nothing about it goes to analytics.
//
// - Delivered and bounced come from Resend's webhook. Each invitation carries
//   two Resend tags, the kind and the guest's id, and Resend sends them back
//   with each event. src/app/api/webhooks/resend/route.ts reads them.
// - Opened comes from a 1x1 image at the end of the email, and from
//   Resend's own open tracking when it's on, through the same webhook. Loading it calls
//   src/app/api/email/open/[file]/route.ts with the guest's id. The id, not
//   the RSVP token, goes in the image's address: image proxies such as
//   Gmail's log the addresses they fetch, and the token lets someone RSVP.
//
// This file has no imports, so tests can use it.

/** The Resend tag that marks an email as a guest's invitation or reminder. */
export const INVITATION_KIND = "invitation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuestId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** The Resend tags for a guest's invitation. Tag values allow letters, digits, _ and -. */
export function invitationTags(guestId: string): { name: string; value: string }[] {
  return [
    { name: "kind", value: INVITATION_KIND },
    { name: "guest_id", value: guestId },
  ];
}

/** The address of the image that records an open. */
export function openPixelUrl(siteUrl: string, guestId: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/api/email/open/${guestId}.gif`;
}

/** The guest id in the image's file name, "<id>.gif", or null. */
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
export interface DeliveryChange {
  guestId: string;
  /** The addresses the email went to, to check it's still the guest's. */
  to: string[];
  status: "delivered" | "bounced" | "opened";
  at: string;
}

/**
 * Reads one of Resend's webhook events. Delivered counts as delivered.
 * Bounced, failed (Resend couldn't send it) and suppressed (Resend didn't
 * send it, since the address bounced or complained before) count as
 * bounced. Opened, from Resend's own open tracking when it's on, counts the
 * same as our image loading. Anything else, or an email that isn't a guest's
 * invitation, changes nothing.
 */
export function deliveryChange(event: unknown): DeliveryChange | null {
  if (!event || typeof event !== "object") return null;
  const { type, created_at, data } = event as { type?: unknown; created_at?: unknown; data?: unknown };
  if (!data || typeof data !== "object") return null;
  const { tags, to } = data as { tags?: unknown; to?: unknown };
  const tagList = readTags(tags);
  if (tagList.kind !== INVITATION_KIND || !isGuestId(tagList.guest_id)) return null;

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
  return { guestId: tagList.guest_id.toLowerCase(), to: addresses, status, at };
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

