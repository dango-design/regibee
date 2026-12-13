"use server";

import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForEditor, getEventGuests, getSignupSheet } from "@/lib/events-server";
import { senderName } from "@/lib/event-sends-server";
import { claimsByGuest, hidesAddressUntilSignup } from "@/lib/signups";
import { eventChangeEmail, guestRsvpUrl } from "@/lib/email";
import {
  eventCancelledHtml,
  eventCancelledSubject,
  followInviteHtml,
  followInviteSubject,
  guestMessageHtml,
} from "@/lib/email-templates";
import { listRequestHtml, listRequestSubject } from "@/lib/event-email-templates";
import { withStopped } from "@/lib/email-bounces";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  changeRecipients,
  changedParts,
  isChangeAudience,
  readWhenAndWhere,
  type ChangeAudience,
} from "@/lib/event-updates";
import { formatEventDate } from "@/lib/events";
import { isOccasionId, occasionFor } from "@/lib/occasions";

// Emails as they'd be sent, for the previews hosts see before sending
// (src/components/email-pane.tsx and the phone app's EmailPreview). They use
// the same templates and subjects as the real emails, and send nothing. The
// website draws an email itself when its page has everything the email says.
// The app can't share the templates, so it always asks here. An event send's
// preview is previewEventSend in event-sends.ts.

type Result = { error: string } | { error: null; subject: string; html: string; from: string };

const NOT_FOUND = "That event wasn't found, or you can't manage it.";

/** Where the links that don't exist yet would go. The previews' links don't open. */
const SAMPLE_SITE = "https://www.regibee.com";

async function hostOf(eventId: string) {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForEditor(eventId, user.id);
  if (!found) return { error: NOT_FOUND } as const;
  const { event } = found;
  const hostName = await senderName(event, user.id);
  return { error: null, event, hostName, from: `${hostName} via Regibee` } as const;
}

/** A host's message to guests (sendEventMessage). It says the same to each guest. */
export async function previewEventMessage(eventId: string, input: { subject: string; body: string }): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  return {
    error: null,
    from: host.from,
    subject: text(input?.subject, MAX_MESSAGE_SUBJECT_LENGTH),
    html: guestMessageHtml({
      guestName: "Guest",
      hostName: host.hostName,
      eventTitle: host.event.title,
      body: text(input?.body, MAX_MESSAGE_BODY_LENGTH),
      rsvpUrl: guestRsvpUrl(host.event.slug, "preview"),
    }),
  };
}

/** The email guests get when the host cancels the event, with the host's note (cancelEvent). */
export async function previewEventCancelled(eventId: string, note: string): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const { event } = host;
  return {
    error: null,
    from: host.from,
    subject: eventCancelledSubject(event.title),
    html: eventCancelledHtml({
      guestName: "Guest",
      hostName: host.hostName,
      eventTitle: event.title,
      date: event.event_date ? formatEventDate(event.event_date) : null,
      note: typeof note === "string" ? note.slice(0, 1000) : null,
      invitationUrl: guestRsvpUrl(event.slug, "preview"),
    }),
  };
}

/**
 * The email about a new date, time or place, as the first guest in the
 * audience would get it (sendEventChange). On a meal train, only guests who
 * signed up see the address.
 */
export async function previewEventChange(
  eventId: string,
  input: { before: unknown; audience: ChangeAudience },
): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const { event, hostName } = host;
  const before = readWhenAndWhere(input?.before);
  if (!before || !isChangeAudience(input?.audience)) return { error: "The preview didn't load." };
  const [guests, sheet] = await Promise.all([getEventGuests(eventId), getSignupSheet(eventId)]);
  const signedUp = sheet ? claimsByGuest(sheet) : new Map();
  const change = { before: { ...event, ...before }, after: event, parts: changedParts(before, event), hostName };
  for (const guest of changeRecipients(withStopped(guests, event), input.audience)) {
    const email = eventChangeEmail(change, {
      name: guest.greeting,
      token: "preview",
      signedUp: guest.covers.some((c) => signedUp.has(c.id)),
    });
    if (email) return { error: null, from: host.from, ...email };
  }
  return { error: "Nobody here gets an email." };
}

/**
 * The email asking someone to make a list: for a request the event already
 * has (resendListRequest), or for an event that isn't made yet (startPlan).
 */
export async function previewListRequest(
  input:
    | { eventId: string; requestId: string }
    | { occasion: string; name: string; title: string; date: string },
): Promise<Result> {
  let about: { hostName: string; name: string; title: string; date: string | null; occasion: string };
  if ("eventId" in input) {
    const host = await hostOf(input.eventId);
    if (host.error !== null) return { error: host.error };
    const { data: request } = await supabaseAdmin
      .from("event_list_requests")
      .select("name, email")
      .eq("id", input.requestId)
      .eq("event_id", input.eventId)
      .maybeSingle();
    if (!request) return { error: "That request was cancelled." };
    about = {
      hostName: host.hostName,
      // With no name given, the request is saved under their address.
      name: request.name === request.email ? "there" : request.name,
      title: host.event.title,
      date: host.event.event_date,
      occasion: host.event.event_type,
    };
  } else {
    const { user, error } = await requireAccount();
    if (error || !user) return { error: error ?? "You need an account to do this." };
    if (!isOccasionId(input.occasion)) return { error: "Choose what you're planning." };
    about = {
      hostName: await senderName({ hosted_by: null, owner_id: user.id }, user.id),
      name: input.name.trim().slice(0, 100) || "there",
      title: input.title.trim().slice(0, 120),
      // A meal train has no day of its own.
      date: /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !hidesAddressUntilSignup(input.occasion) ? input.date : null,
      occasion: input.occasion,
    };
  }
  const listNoun = occasionFor(about.occasion as Parameters<typeof occasionFor>[0]).list.noun;
  return {
    error: null,
    from: `${about.hostName} via Regibee`,
    subject: listRequestSubject(about.hostName, listNoun, about.title),
    html: listRequestHtml({
      honoreeName: about.name,
      hostName: about.hostName,
      eventTitle: about.title,
      eventDate: about.date ? formatEventDate(about.date) : null,
      listNoun,
      requestUrl: `${SAMPLE_SITE}/list-request/…`,
    }),
  };
}

/** The email inviting someone to follow the account (sendFollowInvite). */
export async function previewFollowInvite(): Promise<Result> {
  const { user, error } = await requireAccount();
  if (!user) return { error: error ?? "You need an account to do this." };
  const { data: me } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).single();
  const inviterName = me?.full_name?.trim().slice(0, 60);
  if (!inviterName) return { error: "Add your name on your account page first, so they know who's asking." };
  return {
    error: null,
    from: "Regibee",
    subject: followInviteSubject(inviterName),
    html: followInviteHtml({ inviterName, inviteUrl: `${SAMPLE_SITE}/follow-invite/…` }),
  };
}
