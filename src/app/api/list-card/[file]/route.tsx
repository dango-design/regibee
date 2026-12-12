import { isGuestId } from "@/lib/email-tracking";
import { eventIconComponent } from "@/lib/event-icons";
import { titleFont } from "@/lib/event-design";
import { listHeader, patternTile } from "@/lib/list-headers";
import { listLook } from "@/lib/list-look";
import { cardPhoto, cardResponse, iconDataUrl, LINK_CARD_HEIGHT } from "@/lib/share-card-server";
import { listCardKey } from "@/lib/share-links-server";
import { supabaseAdmin } from "@/lib/supabase-admin";

// The picture apps show when someone sends a list's link: the band from the
// top of the list's page with its name and kind, and its photo beside it when
// it has one. listCardUrl (src/lib/share-links-server.ts) makes the address.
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
    .select("id, slug, title, registry_type, event_type, photo_url, is_private, header:settings->header")
    .eq("id", id)
    .maybeSingle();
  const list = data as {
    id: string;
    slug: string;
    title: string;
    registry_type: string | null;
    event_type: string | null;
    photo_url: string | null;
    is_private: boolean | null;
    header: unknown;
  } | null;
  if (!list || list.is_private) return new Response("Not found", { status: 404 });
  if (new URL(request.url).searchParams.get("k") !== listCardKey(list)) return new Response("Not found", { status: 404 });

  const look = listLook({ ...list, settings: { header: list.header } });
  const header = listHeader(look.header);
  const photo = await cardPhoto(list.photo_url);
  return cardResponse({
    fill: header.color.light.bg,
    tile: patternTile(header.pattern.id, header.color.light.pattern),
    tileOpacity: 1,
    iconSrc: iconDataUrl(eventIconComponent(look.icon), header.color.light.ink),
    photo: photo ? { src: photo, place: "side" } : null,
    title: list.title,
    font: titleFont(header.font).id,
    lines: [{ text: look.kind, size: 36, gap: 22 }],
    height: LINK_CARD_HEIGHT,
    // A day, not for good: a list can go private or get a new link.
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
