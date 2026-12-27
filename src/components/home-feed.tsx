import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarCheck, Cake, ChevronRight, EyeOff, Gift, Lightbulb, MapPin, Tag, Users, type LucideIcon } from "lucide-react";
import { addressRequestPath } from "@/lib/address-requests";
import { checkInHomeText } from "@/lib/gift-checkin";
import { EventPicture } from "@/components/event-picture";
import { HomeSection } from "@/components/home-section";
import { GiftArt } from "@/components/item-image";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { eventHref } from "@/components/upcoming-events";
import type {
  DashboardDetailReview,
  DashboardGiftCheckIn,
  DashboardEvent,
  DashboardFollowingUpdate,
  DashboardAddressRequest,
  DashboardHostInvite,
  DashboardUpdate,
} from "@/lib/dashboard-page-types";
import { giftArtFor } from "@/lib/gift-art";
import type { UpcomingBirthday } from "@/lib/gift-profile";
import {
  addressRequestText,
  daysUntil,
  followingUpdateText,
  homeUpdateText,
  hostInvitePath,
  hostInviteText,
  plainText,
  timeAgo,
  type TextPart,
} from "@/lib/home-feed";
import { cx } from "@/lib/utils/cx";

// The sections of Home past the user's own lists: the event happening today
// or tomorrow, details to review, what happened on their lists and events,
// and what people they follow added. dashboard-home.tsx puts them together,
// and the phone app's Home tab draws the same (mobile/src/components/home).
// The sentences come from src/lib/home-feed.ts, which the app shares.

/** A sentence with its bold parts. */
export function Sentence({ parts }: { parts: TextPart[] }) {
  return (
    <>
      {parts.map((part, index) =>
        part.strong ? (
          <strong key={index} className="font-semibold text-primary">
            {part.text}
          </strong>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

/** A square icon for a row. */
function RowIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: "mint" | "brand" | "sunshine" | "blush" }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-10 shrink-0 items-center justify-center rounded-xl",
        tone === "mint" && "bg-mint-50 text-mint-700 dark:bg-mint-400/10 dark:text-mint-300",
        tone === "brand" && "bg-brand-primary text-brand-tertiary",
        tone === "sunshine" && "bg-sunshine-50 text-sunshine-700 dark:bg-sunshine-400/10 dark:text-sunshine-200",
        tone === "blush" && "bg-blush-50 text-blush-700 dark:bg-blush-300/10 dark:text-blush-200",
      )}
    >
      <Icon className="size-4.5" />
    </span>
  );
}

/** A card of rows with lines between them. */
function RowCard({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-secondary rounded-2xl border border-secondary bg-primary">{children}</ul>;
}

/** One row of a RowCard. The whole row is the link. */
function LinkRow({
  href,
  leading,
  children,
  sub,
  below,
}: {
  href: string;
  leading: ReactNode;
  children: ReactNode;
  sub?: string;
  /** A line under the row with a link of its own. */
  below?: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-4 py-3 transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring"
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="block text-secondary">{children}</span>
          {sub && <span className="mt-0.5 block text-sm text-tertiary">{sub}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
      </Link>
      {below}
    </li>
  );
}

/**
 * The event happening today or tomorrow that the user hosts or is going to,
 * in a large card at the top of Home, under its invitation's picture
 * (featuredEvent in src/lib/home-feed.ts).
 */
export function FeaturedEvent({
  event,
  when,
  basePath = "",
  support = false,
  className,
}: {
  event: DashboardEvent;
  when: "Now" | "Today" | "Tomorrow";
  basePath?: string;
  /** The support team's copy of Home: opens the event's support page. */
  support?: boolean;
  className?: string;
}) {
  const label = [when, event.time].filter(Boolean).join(" · ");
  const counts = event.summary
    ? [
        { value: event.summary.attending, label: "going" },
        { value: event.summary.maybe, label: "maybe" },
        { value: event.summary.pending, label: "no answer" },
      ]
    : null;
  return (
    <section
      aria-labelledby="featured-event-heading"
      className={cx("overflow-hidden rounded-3xl border border-brand bg-brand-primary", className)}
    >
      <div className="relative h-36 overflow-hidden sm:h-44">
        <EventPicture {...event} />
      </div>
      <div className="p-5">
        <p className="text-xs font-bold tracking-wider text-brand-secondary uppercase">{label}</p>
        <h2 id="featured-event-heading" className="mt-1 font-display text-3xl font-extrabold tracking-normal text-primary">
          {event.title}
        </h2>
        {event.role === "guest" && <p className="mt-1 text-sm text-tertiary">You&apos;re going</p>}
        {counts && (
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {counts.map((count) => (
              <div key={count.label} className="flex flex-col items-center rounded-xl bg-primary py-2.5">
                <dd className="font-display text-2xl font-extrabold text-primary tabular-nums">{count.value}</dd>
                <dt className="order-last text-sm text-tertiary">{count.label}</dt>
              </div>
            ))}
          </dl>
        )}
        <Link
          href={eventHref(event, basePath, support)}
          className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-brand-solid px-4 font-semibold text-primary_on-brand transition hover:bg-brand-solid_hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring sm:inline-flex"
        >
          Open event
        </Link>
      </div>
    </section>
  );
}

/**
 * Co-host invitations waiting for the user's answer. Each opens the
 * invitation's page, where they accept it. The Events tab lists them too.
 */
export function HostInviteRows({ invites, basePath = "" }: { invites: DashboardHostInvite[]; basePath?: string }) {
  if (invites.length === 0) return null;
  return (
    <RowCard>
      {invites.map((invite) => (
        <LinkRow
          key={invite.id}
          href={`${basePath}${hostInvitePath(invite)}`}
          leading={<RowIcon icon={Users} tone="brand" />}
          sub={invite.dateText ?? undefined}
        >
          <Sentence parts={hostInviteText(invite)} />
        </LinkRow>
      ))}
    </RowCard>
  );
}

/** Guests who asked where to send a gift. Each opens the page where the user answers. */
export function AddressRequestRows({ requests, basePath = "" }: { requests: DashboardAddressRequest[]; basePath?: string }) {
  if (requests.length === 0) return null;
  return (
    <RowCard>
      {requests.map((request) => (
        <LinkRow
          key={request.id}
          href={`${basePath}${addressRequestPath(request.id)}`}
          leading={<RowIcon icon={MapPin} tone="brand" />}
          sub={request.listTitle}
        >
          <Sentence parts={addressRequestText(request)} />
        </LinkRow>
      ))}
    </RowCard>
  );
}

/** Lists with new prices or filled-in details nobody has reviewed. */
export function DetailReviewRows({ reviews, basePath = "" }: { reviews: DashboardDetailReview[]; basePath?: string }) {
  if (reviews.length === 0) return null;
  return (
    <RowCard>
      {reviews.map((review) => {
        const what = review.pricesOnly
          ? review.items === 1
            ? "1 new price"
            : `${review.items} new prices`
          : review.items === 1
            ? "1 item to review"
            : `${review.items} items to review`;
        return (
          <LinkRow
            key={review.listId}
            href={`${basePath}/dashboard/registry/${review.listId}`}
            leading={<RowIcon icon={Tag} tone="sunshine" />}
          >
            <strong className="font-semibold text-primary">{what}</strong> on {review.listTitle}
          </LinkRow>
        );
      })}
    </RowCard>
  );
}

/**
 * The owner's lists whose gift check-in is due (src/lib/gift-checkin.ts).
 * Each opens the list, whose page asks.
 */
export function GiftCheckInRows({ checkIns, basePath = "" }: { checkIns: DashboardGiftCheckIn[]; basePath?: string }) {
  if (checkIns.length === 0) return null;
  return (
    <RowCard>
      {checkIns.map((checkIn) => (
        <LinkRow
          key={checkIn.listId}
          href={`${basePath}/dashboard/registry/${checkIn.listId}`}
          leading={<RowIcon icon={EyeOff} tone="mint" />}
        >
          {checkInHomeText(checkIn.listTitle)}
        </LinkRow>
      ))}
    </RowCard>
  );
}

const UPDATE_ICONS: Record<Exclude<DashboardUpdate["kind"], "items">, { icon: LucideIcon; tone: "mint" | "brand" | "sunshine" }> = {
  gifts: { icon: Gift, tone: "mint" },
  suggestions: { icon: Lightbulb, tone: "sunshine" },
  rsvps: { icon: CalendarCheck, tone: "brand" },
};

/** "On your lists": what happened lately on the user's lists and the events they host. */
export function ListUpdates({
  updates,
  now,
  basePath = "",
  support = false,
  className,
}: {
  updates: DashboardUpdate[];
  now: Date;
  basePath?: string;
  /** The support team's copy of Home: opens the list's or event's support page. */
  support?: boolean;
  className?: string;
}) {
  if (updates.length === 0) return null;
  return (
    <HomeSection id="list-updates" title="On your lists" className={className}>
      <RowCard>
        {updates.map((update) => {
          const href =
            update.kind === "rsvps"
              ? `${support ? "/support" : `${basePath}/dashboard`}/events/${update.targetId}`
              : support
                ? `/support/lists/${update.targetId}`
                : `${basePath}/dashboard/registry/${update.targetId}`;
          const leading =
            update.kind === "items" ? (
              <ProfileAvatar size="lg" name={update.name ?? ""} photoUrl={update.photoUrl} />
            ) : (
              <RowIcon {...UPDATE_ICONS[update.kind]} />
            );
          return (
            <LinkRow key={update.id} href={href} leading={leading} sub={timeAgo(update.at, now)}>
              <Sentence parts={homeUpdateText(update)} />
            </LinkRow>
          );
        })}
      </RowCard>
    </HomeSection>
  );
}

/** One followed list's new items, with pictures of up to three. */
function FollowingCard({ update, now }: { update: DashboardFollowingUpdate; now: Date }) {
  const parts = followingUpdateText(update);
  return (
    <li>
      <Link
        href={`/r/${update.slug}`}
        aria-label={`${plainText(parts)}, ${timeAgo(update.at, now)}`}
        className="flex flex-col gap-3 rounded-2xl border border-secondary bg-primary p-4 transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <span className="flex items-center gap-3">
          <ProfileAvatar size="lg" name={update.ownerName} photoUrl={update.ownerPhotoUrl} />
          <span className="min-w-0 flex-1">
            <span className="block text-secondary">
              <Sentence parts={parts} />
            </span>
            <span className="mt-0.5 block text-sm text-tertiary">{timeAgo(update.at, now)}</span>
          </span>
        </span>
        <span className="grid max-w-md grid-cols-3 gap-2 sm:pl-13">
          {update.items.map((item) => (
            <span key={item.id} className="flex min-w-0 flex-col gap-1.5">
              {/* Store photos keep a light tile in dark mode, since most have a white background. */}
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full rounded-xl border border-secondary bg-white object-contain"
                />
              ) : (
                <GiftArt art={giftArtFor({ title: item.title })} className="aspect-square w-full rounded-xl" />
              )}
              <span className="truncate text-xs font-medium text-secondary">{item.title}</span>
            </span>
          ))}
        </span>
      </Link>
    </li>
  );
}

/**
 * "From people you follow": items they added lately to lists the user sees on
 * their profiles, and their birthdays coming up soon.
 */
export function FollowingUpdates({
  updates,
  birthdays,
  today,
  now,
  basePath = "",
  className,
}: {
  updates: DashboardFollowingUpdate[];
  birthdays: UpcomingBirthday[];
  today: string;
  now: Date;
  basePath?: string;
  className?: string;
}) {
  if (updates.length === 0 && birthdays.length === 0) return null;
  return (
    <HomeSection
      id="following-updates"
      title="From people you follow"
      more={{ title: "See all", href: `${basePath}/dashboard/following` }}
      className={className}
    >
      <div className="flex flex-col gap-3">
        {updates.length > 0 && (
          <ul className="flex flex-col gap-3">
            {updates.map((update) => (
              <FollowingCard key={update.id} update={update} now={now} />
            ))}
          </ul>
        )}
        {birthdays.length > 0 && (
          <RowCard>
            {birthdays.map((birthday) => (
              <LinkRow
                key={birthday.key}
                href={birthday.href}
                leading={<RowIcon icon={Cake} tone="blush" />}
                sub={daysUntil(birthday.date, today)}
                below={birthday.savedIdeas && <SavedIdeasLink ideas={birthday.savedIdeas} className="pr-4 pb-3 pl-17" />}
              >
                <strong className="font-semibold text-primary">{birthday.name}&apos;s birthday</strong>
              </LinkRow>
            ))}
          </RowCard>
        )}
      </div>
    </HomeSection>
  );
}
