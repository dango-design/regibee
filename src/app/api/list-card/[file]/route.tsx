import { isSuspended } from "@/lib/suspensions-server";
import { isGuestId } from "@/lib/email-tracking";
import { eventIconComponent } from "@/lib/event-icons";
import { themeColors } from "@/lib/event-colors";
import { titleFont } from "@/lib/event-design";
import { headerColorOf } from "@/lib/list-design";
import { listHeader, patternTile } from "@/lib/list-headers";
import { drawnCover, listLook } from "@/lib/list-look";
import { sceneCardResponse } from "@/lib/scene-card-server";
import { cardPhoto, cardResponse, iconDataUrl, LINK_CARD_HEIGHT } from "@/lib/share-card-server";
import { listCardKey } from "@/lib/share-links-server";
import { supabaseAdmin } from "@/lib/supabase-admin";

// The picture apps show when someone sends a list's link: the band from the
// top of the list's page with its name and kind, and its photo beside it when
// it has one. A list designed on a scene with no card shows its name straight
// on the scene, under its photo (src/lib/scene-card-server.tsx). listCardUrl (src/lib/share-links-server.ts) makes the address.
//
// It never says whose list it is: a list that isn't on its owner's profile
// doesn't name them on its page either. `k` in the address is made from the
// list's link, so an address from before the list got a new link stops
// working, and so does a private list's.

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.png$/i, "");
  if (!isGuestId(id)) return new Response("Not found", { status: 404 });
  const { data } = await supabaseAdmin
    .from("registries")
    .select("id, slug, title, owner_id, registry_type, event_type, photo_url, is_private, header:settings->header, design:settings->design")
    .eq("id", id)
    .maybeSingle();
  const list = data as {
    id: string;
    slug: string;
    title: string;
    owner_id: string;
    registry_type: string | null;
    event_type: string | null;
    photo_url: string | null;
    is_private: boolean | null;
    header: unknown;
    design: unknown;
  } | null;
  if (!list || list.is_private || (await isSuspended(list.owner_id))) return new Response("Not found", { status: 404 });
  if (new URL(request.url).searchParams.get("k") !== listCardKey(list)) return new Response("Not found", { status: 404 });

  const look = listLook({ ...list, settings: { header: list.header, design: list.design } });
  const header = listHeader(look.header);
  const cover = drawnCover(look);
  const photo = await cardPhoto(list.photo_url);
  const words = {
    title: list.title,
    font: titleFont(header.font).id,
    lines: [{ text: look.kind, size: 36, gap: 22 }],
    height: LINK_CARD_HEIGHT,
    // A day, not for good: a list can go private or get a new link.
    headers: { "Cache-Control": "public, max-age=86400" },
  };
  // A photo that fills the top of the page or the space behind it shows beside the name, as without a design.
  if (cover?.scene && !(photo && header.photo === "cover")) return sceneCardResponse({ ...words, scene: cover.scene, photo });

  // A header's color keeps its own pattern color. Any other has the pattern in white, as on the page (coverPaint).
  const color = cover ? headerColorOf(cover.color)?.light : header.color.light;
  const theme = cover && !color ? themeColors(cover.color) : null;
  const paint = color ?? { bg: theme!.fill, ink: theme!.ink, pattern: "#ffffff" };
  return cardResponse({
    ...words,
    fill: paint.bg,
    tile: patternTile(cover?.pattern ?? header.pattern.id, paint.pattern),
    tileOpacity: color ? 1 : 0.7,
    iconSrc: cover?.noIcon ? null : iconDataUrl(eventIconComponent(look.icon), paint.ink),
    photo: photo ? { src: photo, place: "side" } : null,
  });
}
