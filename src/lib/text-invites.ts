// Texting a guest their invitation from the host's own phone. Regibee sends
// no texts: the phone's messaging app opens with the guest's number and a
// message holding their own RSVP link, and the host taps Send. So texting
// costs Regibee nothing and needs no sign-up with a texting service.
//
// The phone app's guest list and the website's both use this. No imports,
// so the phone app can share it (@shared/text-invites) and its tests run on
// plain Node.

/** Longest phone number a guest can have. Matches the check on event_guests.phone. */
export const MAX_PHONE_LENGTH = 40;

/**
 * A phone number as typed or from the phone's contacts, cleaned up: only
 * digits, with a leading + kept. Null for an empty field, "invalid" for
 * something with too few or too many digits to be a number.
 */
export function cleanPhone(value: unknown): string | null | "invalid" {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  const plus = text.startsWith("+");
  const digits = text.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return "invalid";
  return `${plus ? "+" : ""}${digits}`;
}

/** "(415) 555-0134" for a 10-digit US number or one starting +1, otherwise as saved. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const us = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits.length === 10 ? digits : null;
  if (!us) return phone;
  return `(${us.slice(0, 3)}) ${us.slice(3, 6)}-${us.slice(6)}`;
}

/**
 * The number to save from an Edit guest form, whose phone box opens with
 * formatPhone(saved). Returns the saved number when the digits haven't
 * changed, so compare the two to see if the host edited it. formatPhone hides
 * a +1, so a new 10-digit number keeps the one the saved number had. A number
 * cleanPhone can't read comes back as typed, for the save to refuse.
 */
export function editedPhone(typed: string, saved: string | null | undefined): string | null {
  const text = typed.trim();
  if (!text) return null;
  if (saved && text === formatPhone(saved)) return saved;
  const cleaned = cleanPhone(text);
  if (cleaned === null || cleaned === "invalid") return text;
  const hiddenCode = saved && formatPhone(saved) !== saved ? saved.match(/^\+?1(?=\d{10}$)/)?.[0] : undefined;
  return hiddenCode && /^\d{10}$/.test(cleaned) ? `${hiddenCode}${cleaned}` : cleaned;
}

/** The text the host sends: who's inviting them, to what, and their own link. */
export function textInviteMessage(opts: { eventTitle: string; hostName: string | null; url: string }): string {
  const from = opts.hostName?.trim() ? `${opts.hostName.trim()} invited you to ${opts.eventTitle}!` : `You're invited to ${opts.eventTitle}!`;
  return `${from} RSVP here: ${opts.url}`;
}

/**
 * A link that opens the phone's messaging app with the number and the text
 * filled in. iPhones and Macs read the text after "&body=", Android after
 * "?body=". With no number, the host picks who to send it to.
 */
export function smsLink(phone: string | null, body: string, platform: "ios" | "android" | "web"): string {
  const to = phone ?? "";
  const separator = platform === "android" ? "?" : "&";
  // An iPhone needs the "&" even with no number, as in "sms:&body=".
  return `sms:${to}${separator}body=${encodeURIComponent(body)}`;
}

/** Which form of sms: link a browser needs, from its user agent. */
export function smsPlatform(userAgent: string): "ios" | "android" {
  return /android/i.test(userAgent) ? "android" : "ios";
}

/**
 * The guests "Text invitations" walks through, in list order: those with a
 * phone number who haven't been sent the invitation or answered yet. A guest
 * without a number is left out, since the host would have to pick who gets
 * each text. They can still be texted one at a time from their details.
 */
export function textQueue<G extends { phone?: string | null; invited_at: string | null; rsvp_status: string }>(
  guests: G[],
): G[] {
  return guests.filter((g) => Boolean(g.phone) && !g.invited_at && g.rsvp_status === "pending");
}
