import { isSuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { formatEventDate, type EventDetails } from "@/lib/events";
import { coverColors } from "@/lib/event-email-colors";
import { bandIcon, eventDesign, eventPattern, invitationScene, titleFont } from "@/lib/event-design";
import { patternTile } from "@/lib/list-headers";
import { eventIconComponent } from "@/lib/event-icons";
import { isGuestId } from "@/lib/email-tracking";
import { sceneCardResponse } from "@/lib/scene-card-server";
import { cardResponse, iconDataUrl, LINK_CARD_HEIGHT } from "@/lib/share-card-server";

// The invitation's design as a picture: for the top of the emails a host
// sends (src/lib/event-sends.ts), and for the preview apps show when someone
// sends the invitation's link (`?for=link`, a little shorter). Neither can
// draw the band's pattern, its font or its icon, so the server draws the band
// here, the way the invitation page does (EventInvitation in
// src/components/event-invitation.tsx): the host's color with the pattern in
// white, the icon on a white circle, the name in the host's font, "Hosted by"
// and the date. An invitation on a scene with no card shows the same words
// straight on the scene (src/lib/scene-card-server.tsx).
//
// The address names the event's id, not its link, since image proxies log
// the addresses they load. designCardUrl (src/lib/event-sends-server.ts) adds
// `v`, which changes with the design, so a CDN can keep each picture for good.

export const dynamic = "force-dynamic";

const EMAIL_HEIGHT = 750;

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.png$/i, "");
  if (!isGuestId(id)) return new Response("Not found", { status: 404 });
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, owner_id, title, hosted_by, event_type, event_date, theme_color, header_pattern, title_font, design")
    .eq("id", id)
    .maybeSingle();
  if (!data || (await isSuspended(data.owner_id as string))) return new Response("Not found", { status: 404 });
  const event = data as Pick<
    EventDetails,
    "id" | "title" | "hosted_by" | "event_type" | "event_date" | "theme_color" | "header_pattern" | "title_font" | "design"
  >;

  const design = eventDesign(event.design);
  const title = event.title;
  const font = titleFont(event.title_font).id;
  const search = new URL(request.url).searchParams;
  // A host can leave "Hosted by" out of an email (hostsOnCard in src/lib/event-sends.ts).
  const hostedBy = search.get("hosts") === "0" ? null : event.hosted_by;
  const lines = [
    ...(hostedBy ? [{ text: `Hosted by ${hostedBy}`, size: 36, gap: 22 }] : []),
    ...(event.event_date ? [{ text: formatEventDate(event.event_date), size: 32, gap: hostedBy ? 10 : 24 }] : []),
  ];
  const height = search.get("for") === "link" ? LINK_CARD_HEIGHT : EMAIL_HEIGHT;
  // `v` in the address changes with the design, so each picture can be kept for good.
  const headers = { "Cache-Control": "public, max-age=31536000, immutable" };

  // The picture is of the design, not the host's photo, so a photo behind it all doesn't matter here.
  const scene = design.cover === "none" ? invitationScene(design) : null;
  if (scene) return sceneCardResponse({ scene, title, font, lines, height, headers });

  const colors = coverColors(event.theme_color, event.event_type);
  const iconId = bandIcon(design, event.event_type);

  return cardResponse({
    fill: colors.fill,
    tile: patternTile(eventPattern(event.header_pattern).id, "#ffffff"),
    tileOpacity: 0.7,
    iconSrc: iconId ? iconDataUrl(eventIconComponent(iconId), colors.ink) : null,
    title,
    font,
    lines,
    height,
    headers,
  });
}
