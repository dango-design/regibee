// The copies Regibee keeps of the emails it sends an event's guests, so a
// host can open one later as it was sent. Saving and loading them is in
// src/lib/sent-emails-server.ts.
//
// Each guest's email is built a second time for its copy. The guest's own
// links become the plain ones anyone can open, and a slot stands where the
// greeting's name goes. Guests whose emails then come out the same share one
// copy. So a guest who got the full address and one who didn't have different
// copies, and nothing here needs to know why they differ.
//
// Only a relative import of a shared file, so tests can use it.

import { escapeHtml } from "./email-font.ts";

/** One email that went out, as its copy is built. */
export interface EmailToKeep {
  html: string;
  /** Who it was for: the guest it went to, then any family it reached through them. */
  guestIds: string[];
  /** The name it greets, or null when the email has no greeting. */
  greeting: string | null;
}

/** One version of an email, and the guests who got it. */
export interface EmailCopy {
  html: string;
  guests: { id: string; greeting: string | null }[];
}

/**
 * The text that stands for the greeting's name in a copy. It's random, so
 * nothing a host types can match it.
 */
export function newGreetingSlot(): string {
  return `greeting-${crypto.randomUUID()}`;
}

/**
 * The different versions among some emails, with who got each. A child whose
 * parents each got an email is in both, and keeps the first.
 */
export function emailCopies(emails: readonly EmailToKeep[], slot: string): EmailCopy[] {
  const byHtml = new Map<string, EmailCopy>();
  const placed = new Set<string>();
  for (const { html, guestIds, greeting } of emails) {
    const copy = byHtml.get(html) ?? { html, guests: [] };
    byHtml.set(html, copy);
    for (const id of guestIds) {
      if (placed.has(id)) continue;
      placed.add(id);
      copy.guests.push({ id, greeting: html.includes(slot) ? greeting : null });
    }
  }
  return [...byHtml.values()].filter((copy) => copy.guests.length > 0);
}

/** A copy with a guest's name in its greeting. A guest who's been removed since has none, so it says "there". */
export function fillGreeting(html: string, slot: string | null, greeting: string | null): string {
  return slot ? html.split(slot).join(escapeHtml(greeting || "there")) : html;
}
