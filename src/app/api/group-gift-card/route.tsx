import { Gift } from "lucide-react";
import { listHeader, patternTile } from "@/lib/list-headers";
import { cardResponse, iconDataUrl, LINK_CARD_HEIGHT } from "@/lib/share-card-server";

// The picture apps show when someone sends a group gift's link. It's the same
// for every group gift, and says nothing about the gift or who it's for:
// they could see the message it's in.

export const dynamic = "force-static";

export async function GET() {
  const { color, pattern } = listHeader({ color: "marigold", pattern: "confetti" });
  return cardResponse({
    fill: color.light.bg,
    tile: patternTile(pattern.id, color.light.pattern),
    tileOpacity: 1,
    iconSrc: iconDataUrl(Gift, color.light.ink),
    title: "Chip in on a group gift",
    font: "modern",
    lines: [{ text: "Open it to see what it is", size: 36, gap: 22 }],
    height: LINK_CARD_HEIGHT,
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
