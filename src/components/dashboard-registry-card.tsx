import Link from "next/link";
import { EyeOff, Lock, PartyPopper } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ListProgressBar } from "@/components/list-progress-bar";
import { ManagerAvatars } from "@/components/manager-avatars";
import { Progress } from "@/components/ui/progress";
import type { DashboardManager } from "@/lib/dashboard-page-types";
import { NEW_GIFTS_HIDDEN, type ListProgress } from "@/lib/gifts";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import { listHeader, type HeaderChoice } from "@/lib/list-headers";
import { countdownLabel, occasionTheme } from "@/lib/occasion-theme";
import { copyFor, occasionLabel } from "@/lib/registry-copy";
import type { PersonalEventType, RegistryType } from "@/lib/types";
import { cx } from "@/lib/utils/cx";

export interface DashboardRegistryCardProps {
  title: string;
  registryType: RegistryType;
  eventType: PersonalEventType | null;
  /** YYYY-MM-DD, or null when the registry has no date. */
  eventDate: string | null;
  /** YYYY-MM-DD. Passed in so stories and tests get a fixed countdown. */
  today: string;
  totalItems: number;
  /** How many are gifted. An item a manager bought counts once it's covered (src/lib/gifts.ts). */
  fulfilledItems: number;
  /** Where each item stands, for the bar's parts. Without it, the bar shows gifted only. */
  progress?: ListProgress;
  /** Gifts reserved in the last 7 days. */
  giftsThisWeek: number;
  manageHref: string;
  /** The list's photo fills the cover. Without one, the cover is the list's header band. */
  photoUrl?: string | null;
  /**
   * The header the owner picked for the list's page (headerChoice of its
   * settings). The cover draws it when there's no photo. Without one, it's
   * the default light teal with dots.
   */
  header?: HeaderChoice | null;
  /** Only its owner and co-managers can open it. The cover says so. */
  isPrivate?: boolean;
  /**
   * The owner hid what's been reserved from themselves. The card says so
   * instead of showing progress, until some gifts are revealed to them
   * (`revealedGifts`). Then it counts those. Pass no gifts this week.
   */
  reservationsHidden?: boolean;
  /** With reservations hidden: how many gifts the owner can see now. */
  revealedGifts?: number;
  /** Everyone else who manages the list. Their faces show on the cover. */
  managers?: DashboardManager[];
  /**
   * The title's heading level. Cards right under the page's h1 use 2. Cards
   * under a section h2, like "Your lists", use 3.
   */
  headingLevel?: 2 | 3;
}

/**
 * A list on the My registries tab. The cover across the top is the list's
 * photo, or without one, the band from the top of the list's page in the
 * color and pattern its owner picked (src/lib/list-headers.ts). It counts
 * down to its date. Under it are the title, a progress bar and one
 * line about its gifts. A list someone else also manages shows their faces
 * at the cover's right (ManagerAvatars). Its total value, who gave what and the link to its
 * public page are on the list's own page. A click anywhere on the card opens
 * the list (see clickable-card in globals.css). The phone app's home screen
 * draws the same card (mobile/src/components/home/list-cover-card.tsx).
 */
export function DashboardRegistryCard({
  title,
  registryType,
  eventType,
  eventDate,
  today,
  totalItems,
  fulfilledItems,
  progress: parts,
  giftsThisWeek,
  manageHref,
  photoUrl,
  header,
  isPrivate = false,
  reservationsHidden = false,
  revealedGifts = 0,
  managers = [],
  headingLevel = 2,
}: DashboardRegistryCardProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const theme = occasionTheme(registryType, eventType);
  const progress = totalItems > 0 ? (fulfilledItems / totalItems) * 100 : 0;
  // Done once nothing is left to buy, whether guests gave it or a manager bought it.
  const allDone = totalItems > 0 && (parts ? parts.toBuy === 0 : fulfilledItems >= totalItems);
  // Only while the date is ahead: once it's gone by, there's nothing to count down to.
  const countdown = eventDate && eventDate >= today ? countdownLabel(eventDate, today, registryType) : null;

  return (
    <Card className="group/card clickable-card gap-0 overflow-hidden py-0">
      <div
        className={cx("relative h-28 overflow-hidden", !photoUrl && HEADER_BAND)}
        style={photoUrl ? undefined : listHeaderVars(listHeader(header))}
      >
        {photoUrl && (
          // The title follows, so the photo needs no alt text of its own.
          <img src={photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        <div className="relative flex items-center gap-2 p-3.5">
          {countdown && (
            <span className={cx("rounded-full bg-primary px-2.5 py-1 text-xs font-semibold", photoUrl ? theme.text : HEADER_INK)}>
              {countdown}
            </span>
          )}
          {(isPrivate || managers.length > 0) && (
            <span className="ml-auto flex items-center gap-2">
              {isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-secondary">
                  <Lock aria-hidden="true" className="size-3" />
                  Private
                </span>
              )}
              {/* Taller than the badges, so it takes no height: the countdown stays level with other cards'. */}
              <ManagerAvatars managers={managers} className="-my-1" />
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-5 pt-4 pb-5">
        {/* tracking-normal: the base h2 style tightens letter spacing, but card titles keep the h3 look. */}
        <Heading className="font-display text-xl leading-snug font-bold tracking-normal">
          <Link href={manageHref} className="card-link line-clamp-2 break-words">
            {title}
          </Link>
        </Heading>
        {/* Only read out: the card shows the occasion's name nowhere else. */}
        <p className="sr-only">{occasionLabel(registryType, eventType)}</p>

        {reservationsHidden && revealedGifts === 0 ? (
          <p className="flex items-center gap-2 text-sm text-tertiary">
            <EyeOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            What&apos;s been reserved is hidden from you
          </p>
        ) : (
          <>
            {totalItems > 0 &&
              (parts ? (
                <ListProgressBar
                  progress={parts}
                  label={`Items gifted for ${title}`}
                  boughtLabel={copyFor({ registryType, eventType }).selfPurchasedProgress}
                />
              ) : (
                <Progress value={progress} aria-label={`Items gifted for ${title}`} />
              ))}
            <p className="text-sm text-secondary">
              {totalItems > 0 ? `${fulfilledItems} of ${totalItems} gifted` : "No items yet"}
              {allDone ? (
                <>
                  {" · "}
                  <span className="inline-flex items-center gap-1 font-semibold text-mint-800 dark:text-mint-300">
                    <PartyPopper aria-hidden="true" className="size-3.5 motion-safe:group-hover/card:animate-wiggle" />
                    All done
                  </span>
                </>
              ) : reservationsHidden ? (
                <>
                  {" · "}
                  <span className="whitespace-nowrap text-tertiary">
                    <EyeOff aria-hidden="true" className="mr-1 inline size-3.5 align-[-0.125em]" />
                    {NEW_GIFTS_HIDDEN}
                  </span>
                </>
              ) : (
                giftsThisWeek > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-mint-800 dark:text-mint-300">{giftsThisWeek} new this week</span>
                  </>
                )
              )}
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
