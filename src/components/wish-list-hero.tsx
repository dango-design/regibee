import type { CSSProperties, ReactNode } from "react";
import { Calendar, LockOpen } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { ClampedText } from "@/components/clamped-text";
import { GiftProfileChips } from "@/components/gift-profile-card";
import { hasCoverPhoto, heroWords, ListHeroBand, ListHeroTitle } from "@/components/list-hero-band";
import { RegistryAvatar } from "@/components/registry-avatar";
import { formatBirthday, sizeSummary, type GiftProfile } from "@/lib/gift-profile";
import { listHeader, type ListHeader } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

export interface WishListHeroProps {
  title: string;
  /** "Wishlist", "Wedding registry" or "Baby registry": listKindLabel (src/lib/occasions.ts). */
  kind?: string;
  /** YYYY-MM-DD. Only a baby registry passes it. */
  eventDate?: string | null;
  photoUrl?: string | null;
  /** The owner's note about the list. Blank lines are paragraph breaks. */
  description: string | null;
  fulfilledItems: number;
  totalItems: number;
  /** Who shared it, for lists on the owner's profile. Signs the note. */
  ownerName?: string | null;
  /** OwnerChip, for lists on the owner's profile. */
  ownerChip?: ReactNode;
  /** What the person likes and their sizes. */
  giftProfile?: GiftProfile | null;
  /** Whose gift profile it is, as in "About Dorothy". */
  giftProfileName?: string;
  /** Shows the birthday: only for the person and the followers they approved. */
  showBirthday?: boolean;
  /** The band as the owner chose: its color and pattern, the title's font, and the photo's place. */
  header?: ListHeader;
}

// One summary card part per thing there is to show. On narrow screens the
// card has two columns: progress and sizes share a row when both show, and
// every other part takes the whole width. From the breakpoint where all the
// parts fit, they sit in one row.
const COLUMNS: Record<number, string> = {
  1: "",
  2: "sm:grid-cols-2",
  3: "md:grid-cols-3",
  4: "lg:grid-cols-4",
};
const ONE_COLUMN_FROM: Record<number, string> = {
  1: "",
  2: "sm:col-span-1",
  3: "md:col-span-1",
  4: "lg:col-span-1",
};
const PART = "flex min-w-0 flex-col bg-primary px-5 py-4 sm:px-6 sm:py-5";

/**
 * The top of a list's page. A band in the color and pattern the owner
 * chose (src/lib/list-headers.ts) holds the title and who
 * shared it. Under it, a card overlapping the band's edge sums the list up:
 * the owner's note, how much has been gifted, and the person's sizes and
 * likes. A wishlist usually serves many occasions, so it shows no date.
 * A baby registry has this one once its owner picks a band, with its date.
 * Until then it has the illustrated one (PublicRegistryHero).
 */
export function WishListHero({
  title,
  kind = "Wishlist",
  eventDate,
  photoUrl,
  description,
  fulfilledItems,
  totalItems,
  ownerName,
  ownerChip,
  giftProfile,
  giftProfileName = "this list's owner",
  showBirthday = false,
  header = listHeader(),
}: WishListHeroProps) {
  const cover = hasCoverPhoto(header, photoUrl);
  const words = heroWords(cover);

  return (
    <>
      <ListHeroBand
        header={header}
        photoUrl={photoUrl}
        className={cover ? "px-4 pt-24 pb-24 sm:pt-32 sm:pb-32" : "px-4 pt-8 pb-20 sm:pt-10 sm:pb-24"}
      >
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
          {photoUrl && !cover && <RegistryAvatar photoUrl={photoUrl} names={null} className="mb-1 size-20" />}
          <p className={cx(words.label, "text-xs font-semibold tracking-[0.08em] uppercase")}>
            {kind} · {totalItems} {totalItems === 1 ? "item" : "items"}
          </p>
          <ListHeroTitle header={header} cover={cover}>{title}</ListHeroTitle>
          {eventDate && (
            <p className={cx("flex items-center gap-2", words.secondary)}>
              <Calendar className="size-4" aria-hidden="true" />
              {longDate(eventDate)}
            </p>
          )}
          {ownerChip && <div className="mt-1 max-w-full">{ownerChip}</div>}
        </div>
      </ListHeroBand>

      <div className="container mx-auto px-4">
        <ListSummaryCard
          className="relative -mt-14 sm:-mt-16"
          description={description}
          ownerName={ownerName}
          fulfilledItems={fulfilledItems}
          totalItems={totalItems}
          giftProfile={giftProfile}
          giftProfileName={giftProfileName}
          showBirthday={showBirthday}
        />
      </div>
    </>
  );
}

/**
 * What a list is about, in one card under its title: the owner's note, how
 * much has been gifted, and the person's sizes and likes.
 */
export function ListSummaryCard({
  description,
  ownerName,
  fulfilledItems,
  totalItems,
  giftProfile,
  giftProfileName = "this list's owner",
  showBirthday = false,
  noteStyle,
  className,
}: Pick<
  WishListHeroProps,
  "description" | "ownerName" | "fulfilledItems" | "totalItems" | "giftProfile" | "giftProfileName" | "showBirthday"
> & {
  /** The note's font, on a list with a design. */
  noteStyle?: CSSProperties;
  className?: string;
}) {
  const progress = totalItems > 0 ? (fulfilledItems / totalItems) * 100 : 0;
  const summary = giftProfileSummary(giftProfile, showBirthday);
  const { sizes, sizesApart, showAbout } = summary;
  const note = description?.trim();
  const parts = (note ? 1 : 0) + 1 + (sizesApart ? 1 : 0) + (showAbout ? 1 : 0);

  // Progress and sizes share a row on narrow screens when both show.
  const part = (half: boolean, extra: string) =>
    cx(PART, half ? "col-span-1" : "col-span-2", ONE_COLUMN_FROM[parts], extra);

  return (
    // The 1px gaps show the card's background through as dividers, in any
    // arrangement of parts.
    <div
      className={cx(
        "grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-secondary bg-[var(--color-border-secondary)] shadow-[0_8px_24px_rgba(35,27,24,0.06)]",
        COLUMNS[parts],
        className,
      )}
    >
      {note && (
        <div className={part(false, "gap-1.5")}>
          <ListNote text={note} from={ownerName} style={noteStyle} />
        </div>
      )}

      <div className={part(sizesApart, "gap-2")}>
        <div className="flex items-baseline justify-between gap-3 text-xs text-tertiary">
          <span className="font-semibold">
            {fulfilledItems} of {totalItems} items gifted
          </span>
          <span className="tabular-nums">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} aria-label="Items gifted" />
        <p className="flex items-start gap-1.5 text-xs text-tertiary">
          <LockOpen className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          No account needed to reserve a gift.
        </p>
      </div>

      {sizesApart && (
        <div className={part(true, "gap-1.5 text-sm text-primary")}>
          <p className="text-xs font-semibold text-tertiary">Sizes</p>
          <SizeList sizes={sizes} />
        </div>
      )}

      {showAbout && (
        <div className={part(false, "gap-2")}>
          <GiftProfileAbout name={giftProfileName} summary={summary} />
        </div>
      )}
    </div>
  );
}

/** "June 15, 2026", from a YYYY-MM-DD date. */
export function longDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/**
 * What a gift profile's summary shows, and whether sizes get a part of their
 * own. The owner's list page (OwnerListTop) lays its card out the same way.
 */
export function giftProfileSummary(giftProfile: GiftProfile | null | undefined, showBirthday: boolean) {
  const sizes = sizeSummary(giftProfile?.sizes);
  const birthday = showBirthday && giftProfile?.birthday ? formatBirthday(giftProfile.birthday) : null;
  const colors = giftProfile?.colors;
  const likes = giftProfile?.likes ?? [];
  const skip = giftProfile?.skip ?? [];
  const notes = giftProfile?.notes;
  const hasOtherDetails = Boolean(birthday || colors || likes.length || skip.length || notes);
  // Sizes get a part of their own next to "About" when both have something.
  // Alone, they go under "About", so the person's name still heads them.
  const sizesApart = sizes.length > 0 && hasOtherDetails;
  const showAbout = hasOtherDetails || sizes.length > 0;
  return { sizes, birthday, colors, likes, skip, notes, sizesApart, showAbout };
}

export type GiftProfileSummary = ReturnType<typeof giftProfileSummary>;

/** The owner's note, in the summary card: "A note from Dorothy", then the note. */
export function ListNote({ text, from, style }: { text: string; from?: string | null; style?: CSSProperties }) {
  return (
    <>
      <p className="text-xs font-semibold text-tertiary">{from ? `A note from ${from}` : "A note"}</p>
      <ClampedText text={text} lines={4} className="text-sm leading-relaxed text-primary" style={style} />
    </>
  );
}

/** The person's sizes, one to a line. */
export function SizeList({ sizes }: { sizes: string[] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {sizes.map((size) => (
        <li key={size}>{size}</li>
      ))}
    </ul>
  );
}

/** The About part: whose profile it is, then each detail there is. */
export function GiftProfileAbout({ name, summary }: { name: string; summary: GiftProfileSummary }) {
  const { sizes, sizesApart, birthday, colors, likes, skip, notes } = summary;
  return (
    <>
      {/* font-sans and tracking-normal keep the small label look
          instead of the display font h2s get by default. */}
      <h2 className="font-sans text-xs font-semibold tracking-normal break-words text-tertiary">
        About {name}
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm">
        {!sizesApart && sizes.length > 0 && (
          <Detail label="Sizes">
            <SizeList sizes={sizes} />
          </Detail>
        )}
        {birthday && <Detail label="Birthday">{birthday}</Detail>}
        {colors && <Detail label="Favorite colors">{colors}</Detail>}
        {likes.length > 0 && (
          <Detail label="Likes">
            <GiftProfileChips tags={likes} tone="like" />
          </Detail>
        )}
        {skip.length > 0 && (
          <Detail label="Please skip">
            <GiftProfileChips tags={skip} tone="skip" />
          </Detail>
        )}
        {notes && (
          <Detail label="Notes">
            <span className="whitespace-pre-line">{notes}</span>
          </Detail>
        )}
      </dl>
    </>
  );
}

/** One label and value in the About part. The <dl> lines the values up. */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-xs whitespace-nowrap text-tertiary">{label}</dt>
      <dd className="min-w-0 break-words text-primary">{children}</dd>
    </div>
  );
}
