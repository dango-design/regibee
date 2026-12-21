// What a group gift's page shows, by the secret token in the link its
// organizer shares (src/lib/group-gifts.ts), for the website's page
// (/group-gift/<token>) and the phone app's screen (through /api/app/data).
// Anyone with the link can call it, signed in or not, like the page.
//
// The list's owner and managers learn nothing about the gift: it's their
// surprise. The organizer sees every pledge. Everyone else sees who's in and
// the total, and their own amount (groupGiftViewFor).
//
// It reads no cookies. The website's page passes in the pledge and the event
// guest from its cookies. The app passes the pledge token it keeps on the
// phone, and the event and RSVP token of the invitation it came from.

import { anySuspended } from "@/lib/suspensions-server";
import type { EventGuestContext } from "@/lib/event-guest-cookie";
import { eventGuestFromToken } from "@/lib/events-server";
import type { GroupGiftPageData } from "@/lib/group-gift-page-types";
import { isGroupGiftToken, type GroupGiftViewer } from "@/lib/group-gifts";
import { groupGiftViewFor, loadGroupGift, managesGroupGiftList } from "@/lib/group-gifts-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";

interface GroupGiftPageInput {
  /** The viewer's own pledge, from their email's link, the browser's cookie or the phone. */
  pledgeToken?: string | null;
  /** The event guest from the website's cookie. */
  eventGuest?: Pick<EventGuestContext, "eventId" | "name" | "email"> | null;
  /** From the app: the invitation it was opened from. The token is checked against the event's guest list. */
  eventLink?: { event: string; token: string } | null;
}

/** Name and email for the pledge form: from the account, or the gift's own event. */
async function prefillFor(eventId: string | null, { eventGuest, eventLink }: GroupGiftPageInput): Promise<GroupGiftViewer["prefill"]> {
  const viewer = await getViewer();
  if (viewer) {
    const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", viewer.id).maybeSingle();
    return { name: (data?.full_name as string | null)?.trim() || "", email: viewer.email ?? null };
  }
  if (!eventId) return null;
  const guest = eventLink ? await eventGuestFromToken(eventLink.event, eventLink.token, []) : eventGuest;
  return guest?.eventId === eventId ? { name: guest.name, email: guest.email } : null;
}

/** The page for a group gift's token, as this viewer sees it, or null when the link opens none. */
export async function loadGroupGiftPage(token: string, input: GroupGiftPageInput = {}): Promise<GroupGiftPageData | null> {
  if (!isGroupGiftToken(token)) return null;
  const [loaded, viewer] = await Promise.all([loadGroupGift(token), getViewer()]);
  if (!loaded) return null;
  // Hidden while the list's owner or the organizer is suspended (see "Support
  // actions" in .claude/rules/support-view.md).
  if (await anySuspended([loaded.registry.owner_id, loaded.gift.organizer_id])) return null;

  if (viewer && (await managesGroupGiftList(viewer.id, loaded.gift))) {
    return { surprise: true, listSlug: loaded.registry.slug };
  }
  const page = groupGiftViewFor(loaded, {
    viewerId: viewer?.id ?? null,
    pledgeToken: isGroupGiftToken(input.pledgeToken) ? input.pledgeToken : null,
    prefill: await prefillFor(loaded.gift.event_id, input),
  });
  return { surprise: false, ...page };
}
