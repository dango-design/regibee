// Who gets an email when a host takes guests off an event's sign-up sheet
// (#125): one guest off one row, a row with everyone on it, or the whole
// sheet. The host's changes are in src/lib/actions/signups.ts, and the words
// the host sees before and after are in src/lib/signups.ts.

import { dateIn, familyEmails, type FamilyEmail } from "./event-updates.ts";
import { claimsByGuest, type GuestClaim, type SignupClaim, type SignupSheetWithRows } from "./signups.ts";

interface RemovalEvent {
  event_date: string | null;
  time_zone: string | null;
  cancelled_at?: string | null;
}

interface RemovalGuest {
  id: string;
  name: string;
  email: string | null;
  /** From withStopped in src/lib/email-bounces.ts. */
  email_stopped?: boolean | null;
  household_id?: string | null;
  unnamed?: boolean | null;
}

/** One email about sign-ups a host removed. */
export interface RemovalEmail<G> {
  to: FamilyEmail<G>;
  /** The people who were signed up, when it isn't only the person reading: a kid with no address. */
  who: string[] | null;
  claims: GuestClaim[];
}

/**
 * The emails for the claims a host removed, one for each guest, however many
 * rows they were on. A guest with no address hears through their family
 * (familyEmails). Nobody is emailed about a day that has passed, or an event
 * that's over or cancelled: there's nothing left to do about it. The host who
 * made the change (`hostEmail`) already knows.
 */
export function signupRemovalEmails<G extends RemovalGuest>(
  event: RemovalEvent,
  sheet: Pick<SignupSheetWithRows, "items">,
  removed: SignupClaim[],
  guests: G[],
  hostEmail: string | null,
  now: Date = new Date(),
): RemovalEmail<G>[] {
  const today = dateIn(event.time_zone, now);
  if (event.cancelled_at || (event.event_date && event.event_date < today)) return [];
  const items = sheet.items.filter((item) => !item.slot_date || item.slot_date >= today);
  const claims = claimsByGuest({ items, claims: removed });
  const host = hostEmail?.trim().toLowerCase();
  return familyEmails(
    guests.filter((guest) => claims.has(guest.id)),
    guests,
  )
    .filter((to) => to.email.trim().toLowerCase() !== host)
    .map((to) => ({
      to,
      who: to.covers.some((person) => person.id !== to.id) ? to.covers.map((person) => person.name) : null,
      claims: to.covers.flatMap((person) => claims.get(person.id) ?? []),
    }));
}

/**
 * Whether removing each claim on the sheet would email someone, so the host's
 * dialogs can say so first. Asked with the claim's row and guest.
 */
export function claimsThatEmail(
  event: RemovalEvent,
  sheet: Pick<SignupSheetWithRows, "items" | "claims">,
  guests: RemovalGuest[],
  hostEmail: string | null,
  now: Date = new Date(),
): (claim: SignupClaim) => boolean {
  const emailed = new Set(
    sheet.items.flatMap((item) => {
      const claims = sheet.claims.filter((claim) => claim.item_id === item.id);
      return signupRemovalEmails(event, sheet, claims, guests, hostEmail, now).flatMap((email) =>
        email.to.covers.map((person) => `${item.id}:${person.id}`),
      );
    }),
  );
  return (claim) => emailed.has(`${claim.item_id}:${claim.guest_id}`);
}
