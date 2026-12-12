// Asking a list's owner where to send a gift (see "Asking for an address" in
// CLAUDE.md). A guest gives their name and email, the owner gets an email, and
// the address they send goes to that email only. It never shows on the site.
//
// The phone app shares this file, so it imports only registry-copy.ts.

import { midSentence } from "./registry-copy.ts";

/** The most characters an address can have, as the database checks. */
export const MAX_ADDRESS_LENGTH = 300;
const MAX_NAME_LENGTH = 80;

export type AddressRequestStatus = "open" | "sent" | "declined";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long an unanswered request waits before asking again emails the owner again. */
const OPEN_GAP_MS = 3 * DAY_MS;
/** The same for a request the owner answered with their address, such as when the guest lost the email. */
const SENT_GAP_MS = DAY_MS;

/**
 * Whether a guest's request emails the owner, given their earlier one on the
 * same list. A guest the owner turned down never gets to ask again. The guest
 * is told the same thing either way, so nothing says they were turned down.
 */
export function emailsOwner(earlier: { status: AddressRequestStatus; asked_at: string } | null, now: number): boolean {
  if (!earlier) return true;
  if (earlier.status === "declined") return false;
  return now - Date.parse(earlier.asked_at) >= (earlier.status === "sent" ? SENT_GAP_MS : OPEN_GAP_MS);
}

/** A typed name on one line, short enough for an email's subject. */
export function cleanAskerName(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, MAX_NAME_LENGTH).trim() : "";
}

/** A typed address with the spaces around its lines taken off. Empty when there's nothing in it. */
export function cleanAddress(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** What's wrong with an address from cleanAddress, or null. */
export function addressProblem(address: string): string | null {
  if (!address) return "Add your address.";
  if (address.length > MAX_ADDRESS_LENGTH) return `Keep the address under ${MAX_ADDRESS_LENGTH} characters.`;
  return null;
}

/** Where the owner answers a request. */
export function addressRequestPath(id: string): string {
  return `/address-request/${encodeURIComponent(id)}`;
}

/** The guest's words, on the website and in the app. `owner` is the name the list shows. */
export const ADDRESS_REQUEST_WORDS = {
  none: (owner: string) => `${owner} hasn't added a shipping address.`,
  ask: "Ask for it",
  askLabel: (owner: string) => `Ask ${midSentence(owner)} for their address`,
  title: (owner: string) => `Ask ${midSentence(owner)} for their address`,
  /** Who sees what. An owner can hide gifts from themselves, so the request never names one. */
  hint: (owner: string) => `${owner} will see your name and email, but not which gift it's for.`,
  emailHint: "The address goes to this email.",
  submit: "Ask for address",
  askedTitle: (owner: string) => `We asked ${midSentence(owner)}`,
  asked: (email: string) => `If they send their address, it goes to ${email}.`,
  /** In place of the button, once the guest asked. */
  waiting: (owner: string, email: string) =>
    `You asked ${midSentence(owner)} for their address. If they send it, it goes to ${email}.`,
} as const;

/** Under the saved address on the Account page. */
export const SAVED_ADDRESS_HINT = "Only you see it, until you send it to a guest who asks.";
