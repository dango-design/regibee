"use client";

// The small icons beside everything on the Planning tab. Which one a thing
// gets comes from its words (src/lib/plan-icons.ts). They're decoration:
// the words are always there too, at least for a screen reader.

import type { ComponentType, SVGProps } from "react";
import {
  Apple, Armchair, Baby, Balloon, Blocks, BookOpen, Cake, CalendarDays, Camera, Candy, Car, ChefHat, ClipboardList, Clock, Coffee, Cookie, CupSoda, Dices, DoorOpen, Droplets, Egg,
  Flame, Flower2, Gift, HandHelping, Heart, IceCreamCone, Leaf, Lightbulb, Mail, MapPin, MessageCircle, MessageCircleOff, Music, NotebookPen, Package, Palette, PartyPopper, PenLine, Phone,
  Pizza, Popcorn, Puzzle, Salad, Sandwich, Scissors, ShieldAlert, Shirt, ShoppingBasket, Snowflake, Sparkles, Speaker, Sun, Tag, Tent, Trash2, Trophy, Umbrella, Undo2, Users, Utensils, Wallet, Wine,
} from "lucide-react";
import { cx } from "@/lib/utils/cx";
import { activitiesAt, type Activity, type EventPlan, type ScheduleRow, type Supply, type Todo } from "@/lib/event-planning";
import { iconFor, planIcon, type PlanIcon, type PlanIconName, type PlanTone } from "@/lib/plan-icons";

const ICONS: Record<PlanIconName, ComponentType<SVGProps<SVGSVGElement>>> = {
  apple: Apple, armchair: Armchair, baby: Baby, balloon: Balloon, blocks: Blocks, book: BookOpen, cake: Cake, calendar: CalendarDays, camera: Camera, candy: Candy, car: Car,
  checklist: ClipboardList, clock: Clock, coffee: Coffee, cookie: Cookie, cups: CupSoda, dice: Dices, door: DoorOpen, droplets: Droplets, egg: Egg, fire: Flame, flower: Flower2, gift: Gift,
  guests: Users, hand: HandHelping, heart: Heart, ice: Snowflake, "ice-cream": IceCreamCone, invitation: Mail, leaf: Leaf, light: Lightbulb, message: MessageCircle, music: Music,
  "no-talking": MessageCircleOff, notebook: NotebookPen, package: Package, paint: Palette, party: PartyPopper, pen: PenLine, phone: Phone, pin: MapPin, pizza: Pizza, popcorn: Popcorn,
  pot: ChefHat, puzzle: Puzzle, salad: Salad, sandwich: Sandwich, scissors: Scissors, shield: ShieldAlert, shirt: Shirt, shopping: ShoppingBasket, sparkles: Sparkles, speaker: Speaker,
  sun: Sun, tag: Tag, "take-back": Undo2, tent: Tent, trash: Trash2, trophy: Trophy, umbrella: Umbrella, utensils: Utensils, wallet: Wallet, wine: Wine,
};

/** A light fill with dark lines, and the other way round in dark mode. */
export const TONES: Record<PlanTone, string> = {
  food: "bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200",
  decor: "bg-sunshine-100 text-sunshine-900 dark:bg-sunshine-400/15 dark:text-sunshine-200",
  game: "bg-mint-100 text-mint-800 dark:bg-mint-400/15 dark:text-mint-200",
  place: "bg-brand-100 text-brand-700 dark:bg-brand-300/15 dark:text-brand-200",
  people: "bg-violet-100 text-violet-900 dark:bg-violet-400/20 dark:text-violet-200",
  gift: "bg-orange-100 text-orange-800 dark:bg-orange-300/15 dark:text-orange-200",
  day: "bg-tertiary text-secondary",
};

/** Only the drawing, in the color around it. */
export function Glyph({ name, className }: { name: PlanIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" className={cx("shrink-0", className)} />;
}

const SIZES = {
  xs: { box: "size-6 rounded-md", icon: "size-3.5" },
  sm: { box: "size-7 rounded-lg", icon: "size-4" },
  md: { box: "size-10 rounded-xl", icon: "size-5" },
  lg: { box: "size-12 rounded-2xl", icon: "size-6" },
};

/** A thing's drawing on a tile of its color. */
export function IconTile({ icon, size = "md", className }: { icon: PlanIcon; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("flex shrink-0 items-center justify-center", TONES[icon.tone], SIZES[size].box, className)}>
      <Glyph name={icon.name} className={SIZES[size].icon} />
    </span>
  );
}

// ── Which icon each kind of row gets ──────────────────────

export const todoIcon = (todo: Pick<Todo, "label">) => planIcon("todo", todo.label);
export const supplyIcon = (supply: Pick<Supply, "label" | "group">) => planIcon("supply", supply.label, supply.group);
export const activityIcon = (activity: Pick<Activity, "label">) => planIcon("activity", activity.label);

/** A time named after its one activity looks like that activity. One with games in it and no icon of its own gets dice. */
export function timeIcon(row: Pick<ScheduleRow, "label" | "activityIds">, plan: Pick<EventPlan, "activities">): PlanIcon {
  const activities = activitiesAt(row, plan);
  if (activities.length === 1 && activities[0].label === row.label) return activityIcon(activities[0]);
  return iconFor(row.label) ?? (activities.length > 0 ? { name: "dice", tone: "game" } : planIcon("time", row.label));
}

export interface PlanThing {
  id: string;
  label: string;
  icon: PlanIcon;
}

/**
 * The things a row uses, as small icons. A few have their names beside
 * them, where the window has room. The open row links to each.
 */
export function Things({ things, label, most = 5 }: { things: PlanThing[]; label: string; most?: number }) {
  if (things.length === 0) return null;
  const named = things.length <= 3;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
      <span className="sr-only">
        {label}: {things.map((thing) => thing.label).join(", ")}
      </span>
      {things.slice(0, most).map((thing) => (
        <span key={thing.id} aria-hidden="true" title={thing.label} className={cx("inline-flex items-center gap-1.5 text-sm text-secondary", named && "sm:pr-1.5")}>
          <IconTile icon={thing.icon} size="xs" />
          {named && <span className="max-w-36 truncate max-sm:hidden">{thing.label}</span>}
        </span>
      ))}
      {things.length > most && (
        <span aria-hidden="true" className="text-sm text-tertiary">
          +{things.length - most}
        </span>
      )}
    </span>
  );
}
