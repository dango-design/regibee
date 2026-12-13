import type { ReactNode } from "react";
import { Cake, CalendarDays, Check, ClipboardList, Gift, HandCoins, HelpCircle, ListChecks, Lock, MapPin, Plus, Shuffle, Users, X, type LucideIcon } from "lucide-react";
import { titleFontStyle } from "@/app/invitation-fonts";
import { ItemImage } from "@/components/item-image";
import { ListHeroBand } from "@/components/list-hero-band";
import { eventPatternStyle } from "@/lib/event-band-style";
import { themeColors } from "@/lib/event-colors";
import { eventIconComponent } from "@/lib/event-icons";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { HEADER_INK } from "@/lib/list-header-style";
import { listHeader, type HeaderChoice } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

// Small pictures of a list, an invitation, a guest list and the rest, for the
// home page and the occasion pages. They're drawn with the same bands,
// patterns, fonts and item pictures as the real pages, so they keep up with
// them and need no image files. Nothing in one can be clicked, and screen readers skip them: the
// words beside them say what they show.

interface SampleItem {
  title: string;
  price: string;
  tag?: "Gifted" | "Most wanted";
}

interface ListSample {
  kind: string;
  title: string;
  icon: string;
  header: HeaderChoice;
  gifted: number;
  total: number;
  items: SampleItem[];
}

interface InvitationSample {
  title: string;
  host: string;
  date: string;
  place: string;
  color: string;
  pattern: string;
  font: string;
  icon: string;
}

interface GuestListSample {
  header: HeaderChoice;
  going: number;
  maybe: number;
  guests: { name: string; note: string; status: "Going" | "Maybe" | "Viewed invite" }[];
}

interface SignupSample {
  header: HeaderChoice;
  rows: { label: string; who: string; spots: number }[];
}

const LISTS: Record<"baby" | "birthday" | "christmas" | "wedding" | "jordan" | "child", ListSample> = {
  baby: {
    kind: "Baby registry",
    title: "Remi & Max's Baby Registry",
    icon: "baby",
    header: { color: "rose", pattern: "animals", font: "playful" },
    gifted: 9,
    total: 24,
    items: [
      { title: "Convertible crib", price: "$399", tag: "Most wanted" },
      { title: "Baby bottles", price: "$25" },
      { title: "Bath duck", price: "$12", tag: "Gifted" },
      { title: "Board books", price: "$25" },
    ],
  },
  birthday: {
    kind: "Wishlist",
    title: "Max Turns 30",
    icon: "cake",
    header: { color: "marigold", pattern: "balloons", font: "classic" },
    gifted: 2,
    total: 8,
    items: [
      { title: "Dutch oven", price: "$120", tag: "Most wanted" },
      { title: "Vinyl record", price: "$28" },
      { title: "House plant", price: "$34" },
      { title: "Coffee mug", price: "$18", tag: "Gifted" },
    ],
  },
  christmas: {
    kind: "Wishlist",
    title: "Glinda's Christmas List",
    icon: "snowflake",
    header: { color: "meadow", pattern: "snowflakes", font: "script" },
    gifted: 1,
    total: 6,
    items: [
      { title: "Wool sweater", price: "$60" },
      { title: "Board game", price: "$35", tag: "Most wanted" },
      { title: "Candle", price: "$22" },
      { title: "Novel", price: "$17" },
    ],
  },
  wedding: {
    kind: "Wedding registry",
    title: "Glinda & Fiyero",
    icon: "ring",
    header: { color: "iris", pattern: "flowers", font: "classic" },
    gifted: 14,
    total: 32,
    items: [
      { title: "Cookware set", price: "$220", tag: "Most wanted" },
      { title: "Wine glasses", price: "$48" },
      { title: "Linen blanket", price: "$95", tag: "Gifted" },
      { title: "Table lamp", price: "$70" },
    ],
  },
  jordan: {
    kind: "Wishlist",
    title: "Jordan's Wishlist",
    icon: "star",
    header: { color: "lagoon", pattern: "stars", font: "playful" },
    gifted: 1,
    total: 6,
    items: [
      { title: "Headphones", price: "$30" },
      { title: "Candle", price: "$22", tag: "Gifted" },
    ],
  },
  child: {
    kind: "Wishlist",
    title: "Ellie's Christmas List",
    icon: "snowflake",
    header: { color: "meadow", pattern: "snowflakes", font: "playful" },
    gifted: 2,
    total: 7,
    items: [
      { title: "Building blocks", price: "$40", tag: "Gifted" },
      { title: "Scooter", price: "$55" },
    ],
  },
};

const INVITATIONS: Record<"shower" | "party" | "babyShower" | "birthdayParty" | "weddingDay" | "christmasDinner" | "potluck", InvitationSample> = {
  shower: {
    title: "Olivia's Bridal Shower",
    host: "Hosted by Aunt Linda",
    date: "Saturday, May 15 · 2 PM",
    place: "Grandma Jo's garden",
    color: "#a0e6d2",
    pattern: "flowers",
    font: "classic",
    icon: "heart",
  },
  party: {
    title: "Secret Santa Night",
    host: "Hosted by Oz Diggs",
    date: "Friday, December 18 · 7 PM",
    place: "The Emerald Room",
    color: "#f9bcc3",
    pattern: "holiday",
    font: "playful",
    icon: "gift",
  },
  babyShower: {
    title: "Remi & Max's Baby Shower",
    host: "Hosted by Glinda",
    date: "Saturday, May 15 · 2 PM",
    place: "Grandma Jo's garden",
    color: "#a0e6d2",
    pattern: "flowers",
    font: "classic",
    icon: "baby",
  },
  birthdayParty: {
    title: "Max Turns 30",
    host: "Hosted by Remi",
    date: "Saturday, June 12 · 7 PM",
    place: "The Emerald Room",
    color: "#ffc8a3",
    pattern: "confetti",
    font: "playful",
    icon: "cake",
  },
  weddingDay: {
    title: "Glinda & Fiyero",
    host: "Hosted by both families",
    date: "Saturday, August 21 · 4 PM",
    place: "Poppy Hill Farm",
    color: "#f9bcc3",
    pattern: "hearts",
    font: "elegant",
    icon: "ring",
  },
  christmasDinner: {
    title: "Christmas Dinner",
    host: "Hosted by Remi & Max",
    date: "Friday, December 25 · 3 PM",
    place: "Remi & Max's house",
    color: "#f9bcc3",
    pattern: "holiday",
    font: "script",
    icon: "tree",
  },
  potluck: {
    title: "Block Party",
    host: "Hosted by Oz & Nessa",
    date: "Sunday, September 5 · 4 PM",
    place: "Maple Street",
    color: "#ffc8a3",
    pattern: "food",
    font: "handwritten",
    icon: "sun",
  },
};

const GUEST_LISTS: Record<"showerGuests" | "birthdayGuests" | "weddingGuests" | "potluckGuests", GuestListSample> = {
  showerGuests: {
    header: { color: "apricot", pattern: "animals" },
    going: 18,
    maybe: 4,
    guests: [
      { name: "Grandma Jo", note: "Vegetarian", status: "Going" },
      { name: "Nessa & Oz", note: "Family of 3", status: "Going" },
      { name: "Elphie", note: "Bringing 1", status: "Maybe" },
      { name: "Jordan", note: "Invited April 20", status: "Viewed invite" },
    ],
  },
  birthdayGuests: {
    header: { color: "sky", pattern: "confetti" },
    going: 22,
    maybe: 5,
    guests: [
      { name: "Glinda", note: "Salmon", status: "Going" },
      { name: "Jordan", note: "Mushroom risotto", status: "Going" },
      { name: "Nessa & Oz", note: "Family of 3", status: "Maybe" },
      { name: "Aunt Linda", note: "Invited May 20", status: "Viewed invite" },
    ],
  },
  weddingGuests: {
    header: { color: "peach", pattern: "hearts" },
    going: 64,
    maybe: 9,
    guests: [
      { name: "Remi & Max", note: "Chicken, fish", status: "Going" },
      { name: "Elphie", note: "Vegetarian", status: "Going" },
      { name: "Aunt Linda", note: "Bringing 1", status: "Maybe" },
      { name: "Jordan", note: "Invited June 2", status: "Viewed invite" },
    ],
  },
  potluckGuests: {
    header: { color: "meadow", pattern: "sunny" },
    going: 31,
    maybe: 6,
    guests: [
      { name: "Remi & Max", note: "Family of 3", status: "Going" },
      { name: "Glinda", note: "Bringing 2", status: "Going" },
      { name: "Jordan", note: "Gluten-free", status: "Maybe" },
      { name: "Aunt Linda", note: "Invited August 20", status: "Viewed invite" },
    ],
  },
};

const SIGNUPS: Record<"christmasSignup" | "potluckSignup", SignupSample> = {
  christmasSignup: {
    header: { color: "sunshine", pattern: "gingham", font: "handwritten" },
    rows: [
      { label: "Roast potatoes", who: "Glinda", spots: 0 },
      { label: "Dessert", who: "Jordan", spots: 1 },
      { label: "Wine", who: "Nessa, Oz", spots: 0 },
      { label: "Board games", who: "Nobody yet", spots: 2 },
    ],
  },
  potluckSignup: {
    header: { color: "lagoon", pattern: "gingham", font: "handwritten" },
    rows: [
      { label: "Burgers and buns", who: "Remi, Max", spots: 0 },
      { label: "Salads", who: "Glinda", spots: 2 },
      { label: "Folding chairs", who: "Jordan", spots: 1 },
      { label: "Ice and drinks", who: "Nobody yet", spots: 2 },
    ],
  },
};

const FRAME = "overflow-hidden rounded-[1.75rem] border border-secondary bg-primary text-left shadow-[0_16px_40px_rgba(35,27,24,0.12)]";

/** The band at the top of a card, with room at the bottom when a progress bar sits over its edge. */
function ShotBand({ header: choice, icon: Icon, label, title, overlap = false }: { header: HeaderChoice; icon: LucideIcon; label: ReactNode; title: string; overlap?: boolean }) {
  const header = listHeader(choice);
  return (
    <ListHeroBand header={header} className={cx("flex flex-col items-center gap-2 px-5 pt-6 text-center", overlap ? "pb-10" : "pb-6")}>
      <span className="flex size-10 items-center justify-center rounded-full bg-primary">
        <Icon className={cx("size-5", HEADER_INK)} />
      </span>
      <p className={cx("text-[10px] font-semibold tracking-[0.08em] uppercase", HEADER_INK)}>{label}</p>
      <p className="font-display text-2xl leading-tight font-bold text-primary" style={titleFontStyle(header.font)}>
        {title}
      </p>
    </ListHeroBand>
  );
}

/** A progress bar that sits over the band's bottom edge. */
function ShotProgress({ percent, children }: { percent: number; children: ReactNode }) {
  return (
    <div className="relative mx-4 -mt-6 rounded-xl border border-secondary bg-primary px-4 py-3">
      <p className="text-xs font-semibold text-tertiary">{children}</p>
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-quaternary">
        <span className="block h-full rounded-full bg-mint-500" style={{ width: `${percent}%` }} />
      </span>
    </div>
  );
}

function ListShot({ sample, className }: { sample: ListSample; className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={sample.header} icon={eventIconComponent(sample.icon)} label={`${sample.kind} · ${sample.total} items`} title={sample.title} overlap />
      <ShotProgress percent={(sample.gifted / sample.total) * 100}>
        {sample.gifted} of {sample.total} items gifted
      </ShotProgress>
      <div className="grid grid-cols-2 gap-3 p-4">
        {sample.items.map((item) => (
          <div key={item.title} className="flex flex-col gap-2 rounded-xl border border-secondary p-2.5">
            <ItemImage size="fill" title={item.title} imageUrl={null} className={cx("h-20", item.tag === "Gifted" && "opacity-60")} />
            <p className="truncate text-xs font-medium text-primary">{item.title}</p>
            <p className="flex items-center justify-between gap-1 text-xs font-semibold text-primary">
              {item.price}
              {item.tag && (
                <span
                  className={cx(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-gray-900",
                    item.tag === "Gifted" ? "bg-mint-500" : "bg-sunshine-400",
                  )}
                >
                  {item.tag}
                </span>
              )}
            </p>
            {item.tag !== "Gifted" && (
              <span className="flex items-center justify-center gap-1 rounded-full bg-brand-solid py-1.5 text-[11px] font-semibold text-primary_on-brand">
                <Gift className="size-3" />
                Gift this
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function InvitationShot({ sample, className }: { sample: InvitationSample; className?: string }) {
  const colors = themeColors(sample.color);
  const pattern = eventPatternStyle(sample.pattern);
  const Icon = eventIconComponent(sample.icon);
  return (
    <div className={cx(FRAME, "p-4", className)}>
      <div
        className={cx("relative flex flex-col items-center gap-2 overflow-hidden rounded-t-full rounded-b-2xl px-6 pt-12 pb-8 text-center", HOST_FILL)}
        style={hostColorVars(colors)}
      >
        {pattern && <div className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
        <span className="relative flex size-10 items-center justify-center rounded-full bg-primary">
          <Icon className={cx("size-5", HOST_INK)} />
        </span>
        <p className="relative font-display text-2xl leading-tight font-bold text-primary" style={titleFontStyle(sample.font)}>
          {sample.title}
        </p>
        <p className="relative text-sm text-secondary">{sample.host}</p>
      </div>
      <div className="mt-4 flex flex-col gap-2 text-xs text-secondary">
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 text-brand-tertiary" />
          {sample.date}
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="size-4 text-brand-tertiary" />
          {sample.place}
        </p>
      </div>
      <p className="mt-4 font-display text-sm font-semibold text-primary">Can you make it?</p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
        <span className="flex items-center justify-center gap-1 rounded-lg bg-brand-solid py-2 text-primary_on-brand">
          <Check className="size-3" />
          Going
        </span>
        <span className="flex items-center justify-center gap-1 rounded-lg border border-secondary py-2 text-secondary">
          <HelpCircle className="size-3" />
          Maybe
        </span>
        <span className="flex items-center justify-center gap-1 rounded-lg border border-secondary py-2 text-secondary">
          <X className="size-3" />
          Can&apos;t go
        </span>
      </div>
    </div>
  );
}

// Tints for people's initials, in turn.
const AVATAR_TINTS = [
  "bg-mint-100 text-mint-800 dark:bg-mint-500/15 dark:text-mint-300",
  "bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200",
  "bg-sunshine-100 text-sunshine-900 dark:bg-sunshine-400/15 dark:text-sunshine-200",
  "bg-brand-secondary text-brand-secondary",
];

function Initials({ name, index, className }: { name: string; index: number; className?: string }) {
  const letters = name
    .split(/ & | /)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <span className={cx("flex shrink-0 items-center justify-center rounded-full font-bold", AVATAR_TINTS[index % AVATAR_TINTS.length], className ?? "size-8 text-xs")}>
      {letters}
    </span>
  );
}

const ROWS = "flex flex-col divide-y divide-secondary px-4 pt-1 pb-3";

function ShotRow({ title, note, before, after }: { title: string; note: string; before?: ReactNode; after?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 py-2.5">
      {before}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-snug font-semibold text-primary">{title}</p>
        <p className="truncate text-[11px] text-tertiary">{note}</p>
      </div>
      {after}
    </div>
  );
}

const STATUS_TINTS = { Going: AVATAR_TINTS[0], Maybe: AVATAR_TINTS[2], "Viewed invite": AVATAR_TINTS[3] };

function GuestListShot({ sample, className }: { sample: GuestListSample; className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={sample.header} icon={Users} label="Guest list" title="Who's coming" overlap />
      <ShotProgress percent={(sample.going / (sample.going + sample.maybe)) * 100}>
        {sample.going} going · {sample.maybe} maybe
      </ShotProgress>
      <div className={ROWS}>
        {sample.guests.map((guest, i) => (
          <ShotRow
            key={guest.name}
            title={guest.name}
            note={guest.note}
            before={<Initials name={guest.name} index={i} />}
            after={<span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_TINTS[guest.status])}>{guest.status}</span>}
          />
        ))}
      </div>
    </div>
  );
}

function SignupShot({ sample, className }: { sample: SignupSample; className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={sample.header} icon={ClipboardList} label="Sign-up sheet" title="Who's bringing what" />
      <div className={ROWS}>
        {sample.rows.map((row) => (
          <ShotRow
            key={row.label}
            title={row.label}
            note={row.who}
            after={
              <span className={cx("shrink-0 text-xs", row.spots === 0 ? "text-tertiary" : "font-semibold text-mint-800 dark:text-mint-300")}>
                {row.spots === 0 ? "Full" : `${row.spots} ${row.spots === 1 ? "spot" : "spots"} left`}
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}

const PILL = "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";

/** The baby checklist. Its entries and their prices are from src/lib/checklist-data.ts. */
function ChecklistShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={{ color: "marigold", pattern: "feet", font: "playful" }} icon={ListChecks} label="Baby checklist" title="What you'll need" overlap />
      <ShotProgress percent={(12 / 29) * 100}>12 of 29 essentials</ShotProgress>
      <div className={ROWS}>
        {[
          { title: "Crib", price: "$150-600", added: true },
          { title: "Infant Car Seat", price: "$150-500", added: false },
          { title: "Swaddles", price: "$12-35 per swaddle", added: true },
          { title: "Baby Monitor", price: "$40-350", added: false },
        ].map((entry) => (
          <ShotRow
            key={entry.title}
            title={entry.title}
            note={entry.price}
            before={<ItemImage size="fill" title={entry.title} imageUrl={null} className={cx("size-9 shrink-0", entry.added && "opacity-60")} />}
            after={
              entry.added ? (
                <span className={cx(PILL, AVATAR_TINTS[0])}>
                  <Check className="size-3" />
                  Added
                </span>
              ) : (
                <span className={cx(PILL, "border border-primary py-1 text-secondary")}>
                  <Plus className="size-3" />
                  Add
                </span>
              )
            }
          />
        ))}
      </div>
    </div>
  );
}

/** The host's side of a gift exchange, before the draw. */
function NameDrawShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={{ color: "rose", pattern: "snowflakes", font: "playful" }} icon={Shuffle} label="Gift exchange" title="8 people are in" />
      <div className="flex flex-col gap-3 p-4">
        <p className="text-xs text-secondary">Budget $30 · Draw by December 10</p>
        <div>
          <p className="text-[11px] font-semibold text-tertiary">Who&apos;s in</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-medium text-secondary">
            {["Jordan", "Glinda", "Oz", "Nessa", "Remi", "Max", "Elphie", "Linda"].map((name) => (
              <span key={name} className="rounded-full bg-tertiary px-2.5 py-1">
                {name}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-tertiary">Who won&apos;t draw each other</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-medium text-secondary">
            {["Remi & Max", "Nessa & Oz"].map((pair) => (
              <span key={pair} className="rounded-full bg-tertiary px-2.5 py-1">
                {pair}
              </span>
            ))}
          </div>
        </div>
        <span className="mt-1 flex items-center justify-center gap-1.5 rounded-full bg-brand-solid py-2 text-xs font-semibold text-primary_on-brand">
          <Shuffle className="size-3.5" />
          Draw names
        </span>
      </div>
    </div>
  );
}

function SecretSantaShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={{ color: "meadow", pattern: "holiday", font: "playful" }} icon={Gift} label="Your Secret Santa name" title="You're getting a gift for Jordan" />
      <div className="flex flex-col gap-3 p-4">
        <p className="text-xs text-secondary">Budget: $30. Only you know who you drew.</p>
        <div className="rounded-xl border border-secondary px-2.5">
          <ShotRow title="Jordan's Wishlist" note="6 items" before={<ItemImage size="fill" title="Headphones" imageUrl={null} className="size-12 shrink-0" />} />
        </div>
        <span className="rounded-full border border-primary py-2 text-center text-xs font-semibold text-secondary">See the wishlist</span>
      </div>
    </div>
  );
}

function GroupGiftShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={{ color: "lagoon", pattern: "stars", font: "playful" }} icon={HandCoins} label="Group gift" title="Stroller" overlap />
      <ShotProgress percent={71}>
        <span className="flex justify-between gap-2">
          <span>$320 chipped in</span>
          <span>$450</span>
        </span>
      </ShotProgress>
      <div className="p-4">
        <ItemImage size="fill" title="Stroller" imageUrl={null} className="h-28" />
        <div className="mt-3 flex items-center gap-2.5 text-xs text-secondary">
          <span className="flex -space-x-2">
            {["Glinda", "Oz", "Nessa", "Linda"].map((name, i) => (
              // The ring keeps overlapping circles apart. The solid backing
              // hides the one below, since the dark tints are see-through.
              <span key={name} className="rounded-full bg-primary ring-2 ring-(--color-bg-primary)">
                <Initials name={name} index={i} className="size-7 text-[11px]" />
              </span>
            ))}
          </span>
          6 friends are in
        </div>
      </div>
    </div>
  );
}

function FriendShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ListHeroBand header={listHeader({ color: "rose", pattern: "cake" })} className="h-20">
        {null}
      </ListHeroBand>
      <div className="relative -mt-8 px-5 pb-5">
        <span className="inline-flex rounded-full bg-primary p-1">
          <Initials name="Glinda" index={1} className="size-14 text-xl" />
        </span>
        <p className="mt-1 font-display text-xl font-bold text-primary">Glinda</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-blush-700 dark:text-blush-200">
          <Cake className="size-3.5" />
          Birthday in 5 days
        </p>
        <p className="mt-4 text-[11px] font-semibold text-tertiary">Likes</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-medium text-secondary">
          {["Gardening", "Green tea", "Mysteries"].map((like) => (
            <span key={like} className="rounded-full bg-tertiary px-2.5 py-1">
              {like}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[11px] font-semibold text-tertiary">Sizes</p>
        <p className="mt-0.5 text-[13px] text-primary">Sweater M · Shoe 8</p>
      </div>
    </div>
  );
}

function GiftIdeasShot({ className }: { className?: string }) {
  return (
    <div className={cx(FRAME, className)}>
      <ShotBand header={{ color: "iris", pattern: "flowers", font: "classic" }} icon={Lock} label="Gift ideas" title="Ideas for Mom" />
      <div className={ROWS}>
        {[
          { title: "Garden flowers", price: "$38" },
          { title: "Novel", price: "$17" },
          { title: "Candle", price: "$22" },
        ].map((idea) => (
          <ShotRow key={idea.title} title={idea.title} note={idea.price} before={<ItemImage size="fill" title={idea.title} imageUrl={null} className="size-11 shrink-0" />} />
        ))}
      </div>
      <p className="px-4 pb-4 text-xs text-tertiary">Only you see gift ideas.</p>
    </div>
  );
}

export type ShotId =
  | keyof typeof LISTS
  | keyof typeof INVITATIONS
  | keyof typeof GUEST_LISTS
  | keyof typeof SIGNUPS
  | "checklist"
  | "nameDraw"
  | "secretSanta"
  | "groupGift"
  | "friend"
  | "giftIdeas";

const has = <T extends object>(samples: T, id: string): id is Extract<keyof T, string> => id in samples;

/** One picture at whatever width its class gives. Put it in something with `aria-hidden`. */
export function Shot({ id, className }: { id: ShotId; className?: string }) {
  if (has(LISTS, id)) return <ListShot sample={LISTS[id]} className={className} />;
  if (has(INVITATIONS, id)) return <InvitationShot sample={INVITATIONS[id]} className={className} />;
  if (has(GUEST_LISTS, id)) return <GuestListShot sample={GUEST_LISTS[id]} className={className} />;
  if (has(SIGNUPS, id)) return <SignupShot sample={SIGNUPS[id]} className={className} />;
  if (id === "checklist") return <ChecklistShot className={className} />;
  if (id === "nameDraw") return <NameDrawShot className={className} />;
  if (id === "secretSanta") return <SecretSantaShot className={className} />;
  if (id === "groupGift") return <GroupGiftShot className={className} />;
  if (id === "friend") return <FriendShot className={className} />;
  return <GiftIdeasShot className={className} />;
}
