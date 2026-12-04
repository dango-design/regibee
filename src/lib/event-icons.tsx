// The Lucide icon for each of the band's icons (EVENT_ICONS in
// src/lib/event-design.ts). The phone app has its own map, to SF Symbols and
// Material Symbols: mobile/src/components/invitation/event-icon.ts.

import {
  Baby,
  Cake,
  Coffee,
  CookingPot,
  Dice5,
  Gem,
  Gift,
  GraduationCap,
  Heart,
  House,
  Leaf,
  Music,
  PartyPopper,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  TreePine,
  Users,
  Wine,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  party: PartyPopper,
  people: Users,
  cake: Cake,
  gift: Gift,
  heart: Heart,
  ring: Gem,
  baby: Baby,
  tree: TreePine,
  snowflake: Snowflake,
  star: Star,
  sparkles: Sparkles,
  graduation: GraduationCap,
  home: House,
  meal: CookingPot,
  drinks: Wine,
  coffee: Coffee,
  music: Music,
  games: Dice5,
  sun: Sun,
  leaf: Leaf,
};

/** The Lucide icon for an EVENT_ICONS id. An unknown id gets the party popper. */
export function eventIconComponent(id: string): LucideIcon {
  return ICONS[id] ?? PartyPopper;
}
