// The small icons beside everything on the Planning tab, as the website draws
// them (src/components/event-planning/icons.tsx). Which icon a thing gets comes
// from its words (@shared/plan-icons), so nothing about it is saved. The icon
// is decoration: the words are always beside it.

import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { View } from "react-native";

import type { PlanIcon, PlanIconName, PlanTone } from "@shared/plan-icons";

import { useTheme } from "@/lib/theme";

// SF Symbols on iPhone, Material Symbols on Android.
const SYMBOLS: Record<PlanIconName, { ios: string; android: string }> = {
  apple: { ios: "carrot", android: "nutrition" },
  armchair: { ios: "chair.lounge", android: "chair" },
  baby: { ios: "stroller", android: "child_friendly" },
  balloon: { ios: "balloon", android: "celebration" },
  blocks: { ios: "square.stack.3d.up", android: "toys" },
  book: { ios: "book", android: "menu_book" },
  cake: { ios: "birthday.cake", android: "cake" },
  calendar: { ios: "calendar", android: "calendar_today" },
  camera: { ios: "camera", android: "photo_camera" },
  candy: { ios: "gift", android: "cookie" },
  car: { ios: "car", android: "directions_car" },
  checklist: { ios: "checklist", android: "checklist" },
  clock: { ios: "clock", android: "schedule" },
  coffee: { ios: "cup.and.saucer", android: "local_cafe" },
  cookie: { ios: "circle.grid.cross", android: "cookie" },
  cups: { ios: "takeoutbag.and.cup.and.straw", android: "local_drink" },
  dice: { ios: "dice", android: "casino" },
  door: { ios: "door.left.hand.open", android: "door_open" },
  droplets: { ios: "drop", android: "water_drop" },
  egg: { ios: "oval.portrait", android: "egg" },
  fire: { ios: "flame", android: "local_fire_department" },
  flower: { ios: "camera.macro", android: "local_florist" },
  gift: { ios: "gift", android: "redeem" },
  guests: { ios: "person.2", android: "group" },
  hand: { ios: "hand.raised", android: "volunteer_activism" },
  heart: { ios: "heart", android: "favorite" },
  ice: { ios: "snowflake", android: "ac_unit" },
  "ice-cream": { ios: "snowflake", android: "icecream" },
  invitation: { ios: "envelope", android: "mail" },
  leaf: { ios: "leaf", android: "eco" },
  light: { ios: "lightbulb", android: "lightbulb" },
  message: { ios: "bubble.left", android: "chat_bubble" },
  music: { ios: "music.note", android: "music_note" },
  "no-talking": { ios: "bubble.left.and.exclamationmark.bubble.right", android: "speaker_notes_off" },
  notebook: { ios: "note.text", android: "edit_note" },
  package: { ios: "shippingbox", android: "package_2" },
  paint: { ios: "paintpalette", android: "palette" },
  party: { ios: "party.popper", android: "celebration" },
  pen: { ios: "pencil", android: "edit" },
  phone: { ios: "phone", android: "call" },
  pin: { ios: "mappin.and.ellipse", android: "place" },
  pizza: { ios: "triangle", android: "local_pizza" },
  popcorn: { ios: "popcorn", android: "theaters" },
  pot: { ios: "frying.pan", android: "skillet" },
  puzzle: { ios: "puzzlepiece", android: "extension" },
  salad: { ios: "leaf", android: "grass" },
  sandwich: { ios: "takeoutbag.and.cup.and.straw", android: "lunch_dining" },
  scissors: { ios: "scissors", android: "content_cut" },
  shield: { ios: "exclamationmark.shield", android: "shield" },
  shirt: { ios: "tshirt", android: "checkroom" },
  shopping: { ios: "basket", android: "shopping_basket" },
  sparkles: { ios: "sparkles", android: "auto_awesome" },
  speaker: { ios: "hifispeaker", android: "speaker" },
  sun: { ios: "sun.max", android: "wb_sunny" },
  tag: { ios: "tag", android: "sell" },
  "take-back": { ios: "arrow.uturn.backward", android: "undo" },
  tent: { ios: "tent", android: "camping" },
  trash: { ios: "trash", android: "delete" },
  trophy: { ios: "trophy", android: "emoji_events" },
  umbrella: { ios: "umbrella", android: "beach_access" },
  utensils: { ios: "fork.knife", android: "restaurant" },
  wallet: { ios: "wallet.bifold", android: "account_balance_wallet" },
  wine: { ios: "wineglass", android: "wine_bar" },
};

/** A light fill with dark lines, and the other way round in dark mode, as on the website (TONES). */
const TONES: Record<PlanTone, { light: { bg: string; fg: string }; dark: { bg: string; fg: string } }> = {
  food: { light: { bg: "#FFDFDF", fg: "#99383E" }, dark: { bg: "rgba(239,148,148,0.15)", fg: "#F9B8B9" } },
  decor: { light: { bg: "#F7EFA9", fg: "#4E3A06" }, dark: { bg: "rgba(250,228,33,0.15)", fg: "#F9EB80" } },
  game: { light: { bg: "#CDF6E9", fg: "#01614D" }, dark: { bg: "rgba(76,210,171,0.15)", fg: "#A0E4D4" } },
  place: { light: { bg: "#DEF1F4", fg: "#003847" }, dark: { bg: "rgba(157,198,208,0.15)", fg: "#C3E3E8" } },
  people: { light: { bg: "#ECE9FE", fg: "#491C96" }, dark: { bg: "rgba(164,138,251,0.2)", fg: "#DDD6FE" } },
  gift: { light: { bg: "#FDEAD7", fg: "#932F19" }, dark: { bg: "rgba(247,178,122,0.15)", fg: "#F9DBAF" } },
  day: { light: { bg: "#F8F4EF", fg: "#5E5652" }, dark: { bg: "#322926", fg: "#ADA5A0" } },
};

/** A tone's fill and line color in the phone's mode. */
export function useTone(tone: PlanTone): { bg: string; fg: string } {
  const theme = useTheme();
  return TONES[tone][theme.dark ? "dark" : "light"];
}

/** Only the drawing, in a color. */
export function PlanGlyph({ name, size, color }: { name: PlanIconName; size: number; color: string }) {
  const symbol = SYMBOLS[name];
  return (
    <SymbolView
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android } as SymbolViewProps["name"]}
      size={size}
      tintColor={color}
    />
  );
}

/** A thing's drawing on a tile of its color. */
export function IconTile({ icon, size = 40, faded = false, round = false }: { icon: PlanIcon; size?: number; faded?: boolean; round?: boolean }) {
  const tone = useTone(icon.tone);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.3,
        backgroundColor: tone.bg,
        alignItems: "center",
        justifyContent: "center",
        opacity: faded ? 0.5 : 1,
      }}
    >
      <PlanGlyph name={icon.name} size={size * 0.5} color={tone.fg} />
    </View>
  );
}

export { activityIcon, supplyIcon, timeIcon, todoIcon } from "@shared/plan-icons";
