// Server-only: pushes to an event's guests, next to their emails
// (src/lib/email.ts). src/lib/push.ts writes what each one says.
//
// A guest gets one when they have an account with notifications on in the app.
// A guest row is an account's when it's linked to it, or when it has the
// account's confirmed email address and no other account. The Events tab lists
// invitations by the same rule (findViewerGuestRows in events-server.ts).
// Everyone else gets only the email.

import { after } from "next/server";
import { eventHostIds } from "./events-server";
import { accountsByEmail } from "./guest-follows";
import { sendPush } from "./push-server";
import type { PushNotice } from "./push";
import type { PushKind } from "./push-log";

/** A guest whose email went out. */
export interface PushGuest {
  email: string;
  /** The account the guest row is linked to, if any. */
  profile_id: string | null | undefined;
}

/** Keeps sendPush's filter by account short. A guest list holds up to 300. */
const CHUNK = 100;

export interface GuestPush {
  notice: PushNotice;
  kind: PushKind;
}

/**
 * Sends one push to these guests' accounts. It goes after the response, so a
 * slow push service can't hold up saving who was emailed. The event's hosts
 * get none: they run the event, and one of them wrote what it says. A deleted
 * event has only its owner left to leave out.
 */
export function pushToGuests(event: { id: string; owner_id: string }, guests: PushGuest[], push: GuestPush): void {
  if (guests.length === 0) return;
  after(async () => {
    try {
      const addressOf = (guest: PushGuest) => guest.email.trim().toLowerCase();
      const addresses = new Set(guests.filter((g) => !g.profile_id).map(addressOf));
      const [byEmail, hostIds] = await Promise.all([accountsByEmail([...addresses]), eventHostIds(event)]);
      const accounts = [...new Set(guests.flatMap((g) => g.profile_id ?? byEmail.get(addressOf(g)) ?? []))].filter(
        (id) => !hostIds.includes(id),
      );
      for (let start = 0; start < accounts.length; start += CHUNK) {
        await sendPush(accounts.slice(start, start + CHUNK), push.notice, push.kind);
      }
    } catch (err) {
      console.error("[push] Failed to push to an event's guests:", err);
    }
  });
}
