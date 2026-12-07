import { NextResponse, type NextRequest } from "next/server";
import { getEventBySlug } from "@/lib/invitation-page";
import { EVENT_GUEST_COOKIE, readEventGuestCookie } from "@/lib/event-guest-cookie";

// "Not you?" on a guest's own RSVP link: someone was sent another guest's
// link. It sends them to the event's plain link, which asks for their own
// name and email, or tells them to use their own invitation when the event is
// for invited guests only.
//
// A gift link on the invitation may have saved the other guest in a cookie
// (src/lib/event-guest-cookie.ts), which would put that guest's name on any
// gift this person gives. So it forgets the cookie when it's for this event.
// The RSVP form links here with a plain <a>, not next/link, so a prefetch
// never clears it.

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const response = NextResponse.redirect(new URL(`/e/${slug}`, request.url));
  const [event, saved] = await Promise.all([getEventBySlug(slug), readEventGuestCookie()]);
  if (event && saved?.eventId === event.id) response.cookies.delete(EVENT_GUEST_COOKIE);
  return response;
}
