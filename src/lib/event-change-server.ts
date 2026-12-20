// Emailing guests about a new date, time or place, on the server. The host's
// page asks first (sendEventChange and holdEventChange in
// src/lib/actions/events.ts), and a held one goes out from
// src/lib/held-emails-server.ts once its undo wait is over. It lives outside
// the actions file so the hourly job can run it without it being an action
// anyone can call.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventGuests, getSignupSheet } from "@/lib/events-server";
import { eventChangeEmail, sendEventChangeEmails } from "@/lib/email";
import { keepSentEmails } from "@/lib/sent-emails-server";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import { withStopped } from "@/lib/email-bounces";
import { senderName } from "@/lib/event-sends-server";
import { claimsByGuest, hidesAddressUntilSignup } from "@/lib/signups";
import { formatEventDate, formatEventTime, type EventDetails } from "@/lib/events";
import {
  changeNotice,
  changeRecipients,
  changeSummary,
  changedParts,
  emailedGuestIds,
  type ChangeAudience,
} from "@/lib/event-updates";

type Result<T = object> = ({ error: null } & T) | { error: string };

/** The subject of the email about a change, and of its line on the Messages tab. */
export function changeSubject(parts: ReturnType<typeof changedParts>, event: Pick<EventDetails, "title">): string {
  return `${changeSummary(parts)}: ${event.title}`.slice(0, 150);
}

/**
 * Who a change notice to `audience` would email now, one entry per email,
 * each with the names it greets ("Maria & Sofia").
 */
export async function changeNoticeRecipients(event: EventDetails, audience: ChangeAudience) {
  return changeRecipients(withStopped(await getEventGuests(event.id), event), audience);
}

/**
 * Emails the guests in `audience` that the date, time or place changed, and
 * logs it on the event's messages, which puts a line about it on the
 * invitation. Guests with no email address see that line instead (#129).
 *
 * Everyone or no one: a notice to only some guests would leave the rest with
 * the old details. Past today's email limit, "refuse" sends nothing and says
 * why, so the host can try again later. "skip", for an older app build's
 * save, posts the line on the invitation without emailing.
 */
export async function sendChangeNotice(
  before: EventDetails,
  nextEvent: EventDetails,
  parts: ReturnType<typeof changedParts>,
  sender: { id: string; email: string | null },
  audience: ChangeAudience,
  overLimit: "refuse" | "skip",
): Promise<Result<{ sent: number }>> {
  const [guests, sheet, hostName] = await Promise.all([
    getEventGuests(nextEvent.id),
    getSignupSheet(nextEvent.id),
    senderName(nextEvent, sender.id),
  ]);
  const signedUp = sheet ? claimsByGuest(sheet) : new Map();
  // A kid with no address hears through their family (familyEmails).
  let recipients = changeRecipients(withStopped(guests, nextEvent), audience);
  const emailCount = recipients.length;
  const reservation = await reserveEmails(sender.id, "change", emailCount, { allOrNothing: true });
  if (reservation.granted === 0 && recipients.length > 0) {
    if (overLimit === "refuse") {
      return {
        error: reservation.failed
          ? noEmailsMessage(reservation)
          : notEnoughLeftMessage(emailCount, reservation.left, "message"),
      };
    }
    console.warn(`[events] Didn't email a change to ${recipients.length} guests: over the email limit or the check failed.`);
    recipients = [];
  }
  const emailed = (g: (typeof recipients)[number]) => ({
    name: g.greeting,
    email: g.email,
    token: g.token,
    rsvp_status: g.rsvp_status,
    profile_id: g.profile_id,
    signedUp: g.covers.some((c) => signedUp.has(c.id)),
  });
  const { sent, emails, error, to } =
    recipients.length > 0
      ? await sendEventChangeEmails({
          before,
          after: nextEvent,
          parts,
          hostName,
          replyTo: sender.email,
          guests: recipients.map(emailed),
        })
      : { sent: 0, emails: 0, error: null, to: [] };
  await settleEmails(reservation, emails);
  // Nothing went out, so the host tries again rather than posting it twice.
  if (overLimit === "refuse" && sent === 0 && error) return { error };
  const when = nextEvent.event_date
    ? [formatEventDate(nextEvent.event_date), formatEventTime(nextEvent)].filter(Boolean).join(", ")
    : formatEventTime(nextEvent);
  // A meal train's new place is emailed only to guests who signed up
  // (eventChangeEmail), so the others aren't named as reached.
  const helpersOnly = hidesAddressUntilSignup(nextEvent.event_type) && parts.every((part) => part === "place");
  const reached = helpersOnly ? recipients.filter((g) => g.covers.some((c) => signedUp.has(c.id))) : recipients;
  const { data: saved, error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: nextEvent.id,
    sent_by: sender.id,
    kind: "change",
    audience,
    subject: changeSubject(parts, nextEvent),
    body: changeNotice(parts, when),
    recipients: sent,
    guest_ids: emailedGuestIds(reached, sent),
  }).select("id").single();
  if (saveError) {
    console.error("[events] Failed to save a change notice:", saveError);
    if (sent > 0) return { error: `Emailed to ${sent}, but it couldn't be posted on the invitation.` };
    return { error: "It wasn't posted. Try again." };
  }
  const change = { before, after: nextEvent, parts, hostName };
  const gone = reached.filter((g) => to.includes(g.email)).flatMap((g) => {
    const email = eventChangeEmail(change, emailed(g), true);
    return email ? [{ ...email, guestIds: [g.id, ...g.covers.map((c) => c.id)], greeting: null }] : [];
  });
  if (gone[0]) {
    // Everyone's subject is the same.
    await keepSentEmails({ messageId: saved.id as string }, { subject: gone[0].subject, from: `${hostName} via Regibee` }, () => gone);
  }
  if (error) return { error: `${error} ${sent} sent.` };
  return { error: null, sent };
}
