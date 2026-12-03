// The app's icon for each of the band's icons (EVENT_ICONS in
// src/lib/event-design.ts): an SF Symbol on iPhone and a Material Symbol on
// Android. The website draws them with Lucide (src/lib/event-icons.tsx).

import type { IconName } from "@/components/icon";

const ICONS: Record<string, IconName> = {
  party: "party",
  people: "people",
  cake: "cake",
  gift: "gift",
  heart: "heart",
  ring: "ring",
  baby: "baby",
  tree: "tree",
  snowflake: "snowflake",
  star: "starOutline",
  sparkles: "sparkles",
  graduation: "graduation",
  home: "home",
  meal: "meal",
  drinks: "drinks",
  coffee: "coffee",
  music: "music",
  games: "games",
  sun: "sun",
  leaf: "leaf",
};

/** The icon for an EVENT_ICONS id. An unknown id gets the party popper. */
export function eventIconName(id: string): IconName {
  return ICONS[id] ?? "party";
}
