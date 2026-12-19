import type { User } from "@supabase/supabase-js";
import { getEventGuests } from "@/lib/events-server";
import { signupRemovalEmails } from "@/lib/signup-removals";
import { sendSignupRemovedEmails } from "@/lib/email";
import { reserveEmails, settleEmails } from "@/lib/email-budget";
import { withStopped } from "@/lib/email-bounces";
import { senderName } from "@/lib/event-sends-server";
import { describeClaim, type SignupClaim, type SignupSheetWithRows } from "@/lib/signups";
import type { EventDetails } from "@/lib/events";

// The emails to guests whose sign-ups a host removed. Not a server action
// file: callers check that the user can edit the event first. The sign-up
// actions use it (src/lib/actions/signups.ts), and so does the Planning tab
// when a supply or a to-do stops asking guests (src/lib/event-planning-server.ts).

/**
 * Emails the guests whose sign-ups the host just removed (signupRemovalEmails).
 * Hosts typed these addresses, so they count against the host's daily
 * allowance. Past it the removal still stands, and the host is told how many
 * emails didn't go. Answers with how many didn't (missedEmailsNotice).
 */
export async function tellSignupsRemoved(
  { user, event }: { user: User; event: EventDetails },
  sheet: SignupSheetWithRows,
  removed: SignupClaim[],
  { sheetGone = false }: { sheetGone?: boolean } = {},
): Promise<{ missed: number }> {
  if (removed.length === 0) return { missed: 0 };
  const guests = withStopped(await getEventGuests(event.id), event);
  const emails = signupRemovalEmails(event, sheet, removed, guests, user.email ?? null);
  if (emails.length === 0) return { missed: 0 };
  const reservation = await reserveEmails(user.id, "cancellation", emails.length);
  const { emails: sent } = await sendSignupRemovedEmails({
    event,
    hostName: await senderName(event, user.id),
    replyTo: user.email ?? null,
    emails: emails.slice(0, reservation.granted).map(({ to, who, claims }) => ({
      email: to.email,
      profile_id: to.profile_id,
      token: to.token,
      who,
      claims: claims.map(describeClaim),
    })),
    sheetGone,
  });
  await settleEmails(reservation, sent);
  return { missed: emails.length - sent };
}
