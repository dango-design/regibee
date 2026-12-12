import { supabaseAdmin } from "@/lib/supabase-admin";
import { eventTheme, formatEventDate, type EventDetails } from "@/lib/events";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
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

// The occasion's colors when the host picked none (src/lib/occasion-theme.ts,
// with the values from src/styles/theme.css).
const TINTS: Record<string, { fill: string; ink: string }> = {
  "bg-blush-100": { fill: "rgb(255 223 223)", ink: "rgb(153 56 62)" },
  "bg-sunshine-100": { fill: "rgb(247 239 169)", ink: "rgb(138 110 8)" },
  "bg-mint-100": { fill: "rgb(205 246 233)", ink: "rgb(1 97 77)" },
};
const TEAL = { fill: "rgb(222 241 244)", ink: "rgb(0 70 89)" };

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.png$/i, "");
  if (!isGuestId(id)) return new Response("Not found", { status: 404 });
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, title, hosted_by, event_type, event_date, theme_color, header_pattern, title_font, design")
    .eq("id", id)
    .maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const event = data as Pick<
    EventDetails,
    "id" | "title" | "hosted_by" | "event_type" | "event_date" | "theme_color" | "header_pattern" | "title_font" | "design"
  >;

  const design = eventDesign(event.design);
  const title = event.title;
  const font = titleFont(event.title_font).id;
  const lines = [
    ...(event.hosted_by ? [{ text: `Hosted by ${event.hosted_by}`, size: 36, gap: 22 }] : []),
    ...(event.event_date ? [{ text: formatEventDate(event.event_date), size: 32, gap: event.hosted_by ? 10 : 24 }] : []),
  ];
  const height = new URL(request.url).searchParams.get("for") === "link" ? LINK_CARD_HEIGHT : EMAIL_HEIGHT;
  // `v` in the address changes with the design, so each picture can be kept for good.
  const headers = { "Cache-Control": "public, max-age=31536000, immutable" };

  // The picture is of the design, not the host's photo, so a photo behind it all doesn't matter here.
  const scene = design.cover === "none" ? invitationScene(design) : null;
  if (scene) return sceneCardResponse({ scene, title, font, lines, height, headers });

  const hostColor = normalizeThemeColor(event.theme_color);
  const colors = hostColor ? themeColors(hostColor) : (TINTS[eventTheme(event.event_type).bg.split(" ")[0]] ?? TEAL);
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
