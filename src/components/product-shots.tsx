import { CalendarDays, Check, Gift, HelpCircle, MapPin, X } from "lucide-react";
import { titleFontStyle } from "@/app/invitation-fonts";
import { ItemImage } from "@/components/item-image";
import { ListHeroBand } from "@/components/list-hero-band";
import { eventPatternStyle } from "@/lib/event-band-style";
import { themeColors } from "@/lib/event-colors";
import { eventIconComponent } from "@/lib/event-icons";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { HEADER_INK } from "@/lib/list-header-style";
import { listHeader, type HeaderChoice } from "@/lib/list-headers";
import type { ProductShot as ProductShotId } from "@/lib/occasion-pages";
import { cx } from "@/lib/utils/cx";

// Small pictures of a list and an invitation, for the home page and the
// occasion pages. They're drawn with the same bands, patterns, fonts and item
// pictures as the real pages, so they keep up with them and need no image
// files. Nothing in one can be clicked, and screen readers skip them: the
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

const LISTS: Record<"baby" | "birthday" | "christmas", ListSample> = {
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
    kind: "Christmas list",
    title: "Glinda's Christmas List",
    icon: "tree",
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
};

const INVITATIONS: Record<"shower" | "party", InvitationSample> = {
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
};

const FRAME = "overflow-hidden rounded-[1.75rem] border border-secondary bg-primary text-left shadow-[0_16px_40px_rgba(35,27,24,0.12)]";

function ListShot({ sample, className }: { sample: ListSample; className?: string }) {
  const header = listHeader(sample.header);
  const Icon = eventIconComponent(sample.icon);
  return (
    <div className={cx(FRAME, className)}>
      <ListHeroBand header={header} className="flex flex-col items-center gap-2 px-5 pt-6 pb-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary">
          <Icon className={cx("size-5", HEADER_INK)} />
        </span>
        <p className={cx("text-[10px] font-semibold tracking-[0.08em] uppercase", HEADER_INK)}>
          {sample.kind} · {sample.total} items
        </p>
        <p className="font-display text-2xl leading-tight font-bold text-primary" style={titleFontStyle(header.font)}>
          {sample.title}
        </p>
      </ListHeroBand>
      <div className="relative mx-4 -mt-6 rounded-xl border border-secondary bg-primary px-4 py-3">
        <p className="text-xs font-semibold text-tertiary">
          {sample.gifted} of {sample.total} items gifted
        </p>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-quaternary">
          <span className="block h-full rounded-full bg-mint-500" style={{ width: `${(sample.gifted / sample.total) * 100}%` }} />
        </span>
      </div>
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

function Shot({ id, className }: { id: ProductShotId; className?: string }) {
  if (id === "shower" || id === "party") return <InvitationShot sample={INVITATIONS[id]} className={className} />;
  return <ListShot sample={LISTS[id]} className={className} />;
}

/** One picture, for an occasion page's top. */
export function ProductShot({ id, className }: { id: ProductShotId; className?: string }) {
  return (
    <div aria-hidden="true" className={cx("mx-auto w-full max-w-80", className)}>
      <Shot id={id} />
    </div>
  );
}

/** A list between an invitation and a wishlist, for the home page. A phone shows only the list. */
export function ProductShotRow({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cx("mx-auto flex max-w-5xl items-center justify-center px-4", className)}>
      <Shot id="shower" className="-mr-8 hidden w-72 shrink-0 -rotate-3 md:block" />
      <Shot id="baby" className="relative z-10 w-full max-w-80 shrink-0" />
      <Shot id="birthday" className="-ml-8 hidden w-72 shrink-0 rotate-3 lg:block" />
    </div>
  );
}
