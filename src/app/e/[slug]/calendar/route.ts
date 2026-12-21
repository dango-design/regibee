import { isSuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { icsResponse } from "@/lib/event-ics";
import { findEventBySlug } from "@/lib/event-links";
import { seesFullAddress, withPrivateDetailsFor } from "@/lib/event-rsvp-rules";
import { withAddressFor } from "@/lib/signups";

// The event as an .ics file. Anyone with the event link can download it, like
// the page. A meal train's drop-off address, which only people who signed up
// see, is always left out. An address and video link the host hides
// (events.hide_address) are in only with the token of a guest who may see them
// (`?g=`, as the guest's own invitation and their emails link it).
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await findEventBySlug(slug);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  if (!event || (await isSuspended(event.owner_id))) return icsResponse(null, `${siteUrl}/e/${slug}`);

  let guestStatus: string | null = null;
  const token = new URL(request.url).searchParams.get("g");
  if (event.hide_address && token) {
    const { data: guest } = await supabaseAdmin
      .from("event_guests")
      .select("rsvp_status")
      .eq("event_id", event.id)
      .eq("token", token)
      .maybeSingle();
    guestStatus = (guest?.rsvp_status as string | undefined) ?? null;
  }
  const seesAddress = seesFullAddress(event, { isHost: false, guestStatus });
  return icsResponse(withPrivateDetailsFor(withAddressFor(event, false), seesAddress), `${siteUrl}/e/${event.slug}`);
}
