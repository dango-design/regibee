import { supabaseAdmin } from "@/lib/supabase-admin";
import { icsResponse } from "@/lib/event-ics";
import type { EventDetails } from "@/lib/events";
import { isRequest, withPrivateDetailsFor } from "@/lib/event-rsvp-rules";
import { withAddressFor } from "@/lib/signups";

// The event as an .ics file. Anyone with the event link can download it, like
// the page. A meal train's drop-off address, which only people who signed up
// see, is always left out. An address and video link the host hides
// (events.hide_address) are in only with the token of a guest who is in
// (`?g=`, as the guest's own invitation and their emails link it).
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data } = await supabaseAdmin.from("events").select("*").eq("slug", slug).maybeSingle();
  const event = data as EventDetails | null;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  if (!event) return icsResponse(null, `${siteUrl}/e/${slug}`);

  let viewerIsIn = false;
  const token = new URL(request.url).searchParams.get("g");
  if (event.hide_address && token) {
    const { data: guest } = await supabaseAdmin
      .from("event_guests")
      .select("rsvp_status")
      .eq("event_id", event.id)
      .eq("token", token)
      .maybeSingle();
    viewerIsIn = Boolean(guest && !isRequest(guest.rsvp_status as string));
  }
  return icsResponse(withPrivateDetailsFor(withAddressFor(event, false), viewerIsIn), `${siteUrl}/e/${slug}`);
}
