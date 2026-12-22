"use client";

import { useState } from "react";
import Link from "next/link";
import { Cake, ChevronRight, Users } from "lucide-react";
import { Sentence } from "@/components/home-feed";
import { HomeSection } from "@/components/home-section";
import { GiftArt } from "@/components/item-image";
import { ListSwatch } from "@/components/list-swatch";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { eventDateParts } from "@/lib/events";
import {
  birthdayText,
  faceLabel,
  postText,
  TOGETHER_FACES,
  TOGETHER_SHOWN,
  togetherLine,
  type FriendFace,
} from "@/lib/friends-feed";
import { giftArtFor } from "@/lib/gift-art";
import type { UpcomingBirthday } from "@/lib/gift-profile";
import { plainText, timeAgo } from "@/lib/home-feed";
import { itemSharePath } from "@/lib/item-share";
import { formatPrice } from "@/lib/money";
import type { FriendsPost, FriendsPostItem } from "@/lib/people-page-types";
import { displayName, profilePath } from "@/lib/profile-link";
import { listedLook, type ListedRegistry } from "@/lib/registry-listing";
import type { EventWithFriends } from "@/lib/shared-events";
import { cx } from "@/lib/utils/cx";

// The parts of the Friends tab's What's new feed: the row of faces and the
// posts. following-feed.tsx puts them together, and the phone app draws the
// same (mobile/src/components/friends). The words and the rules for what shows
// are in src/lib/friends-feed.ts, which the app shares.

const RING_COLOR = {
  birthday: "border-sunshine-500 dark:border-sunshine-400",
  new: "border-mint-500 dark:border-mint-400",
};

/** Everyone the viewer follows, in one row that scrolls sideways. Each opens their profile. */
export function FriendFaces({
  faces,
  manageHref,
  basePath = "",
  leading,
}: {
  faces: FriendFace[];
  /** Where "All" goes. */
  manageHref: string;
  basePath?: string;
  /** The first thing in the row, like the phone's Find button. */
  leading?: React.ReactNode;
}) {
  return (
    // Runs to the page's edges on a phone. The padding leaves room for focus rings.
    <ul
      aria-label="People you follow"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:-ml-2 lg:px-1"
    >
      {leading}
      {faces.map((face) => {
        const name = displayName(face.person);
        const pending = face.person.status === "pending";
        return (
          <li key={face.person.public_id} className="shrink-0">
            <Link
              href={`${basePath}${profilePath(face.person)}`}
              aria-label={faceLabel(face)}
              className="group flex w-19 flex-col items-center gap-1 rounded-xl pb-1 focus-visible:outline-2 focus-visible:outline-focus-ring"
            >
              <span
                className={cx(
                  "relative rounded-full border-[2.5px] p-0.5",
                  face.ring ? RING_COLOR[face.ring] : "border-transparent",
                  pending && "opacity-50",
                )}
              >
                <ProfileAvatar
                  name={name}
                  photoUrl={face.person.photoUrl}
                  className="size-13"
                  fallbackClassName="bg-brand-solid/10 text-base font-semibold text-brand-tertiary"
                />
                {face.ring === "birthday" && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -bottom-0.5 flex size-5.5 items-center justify-center rounded-full bg-sunshine-400 text-gray-900 ring-2 ring-bg-primary"
                  >
                    <Cake className="size-3" />
                  </span>
                )}
              </span>
              <span
                className={cx(
                  "line-clamp-2 w-full text-center text-xs leading-4 break-words group-hover:underline",
                  face.ring ? "font-semibold text-primary" : "text-secondary",
                )}
              >
                {name}
              </span>
              {pending && <span className="text-xs leading-4 text-tertiary">Requested</span>}
            </Link>
          </li>
        );
      })}
      <li className="shrink-0">
        <Link
          href={manageHref}
          aria-label="Manage who you follow"
          className="group flex w-19 flex-col items-center gap-1 rounded-xl pb-1 focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <FaceButtonCircle>
            <Users className="size-5" />
          </FaceButtonCircle>
          <span className="text-xs leading-4 text-secondary group-hover:underline">Manage</span>
        </Link>
      </li>
    </ul>
  );
}

/** A circle the size of a face, for a button in the row. */
export function FaceButtonCircle({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="p-[4.5px]">
      <span className="flex size-13 items-center justify-center rounded-full border border-secondary bg-primary text-brand-tertiary transition group-hover:bg-secondary">
        {children}
      </span>
    </span>
  );
}

/**
 * The next event the viewer has with each friend, soonest first. Each opens
 * the viewer's own part in it. On a phone they're in one row that scrolls
 * sideways, so many of them don't push the feed down. On a wide screen
 * they're a short list in the right-hand column. Renders nothing when there
 * are none.
 */
export function ComingUpTogether({ events, basePath = "" }: { events: EventWithFriends[]; basePath?: string }) {
  const [showAll, setShowAll] = useState(false);
  if (events.length === 0) return null;
  const more = events.length > TOGETHER_SHOWN && !showAll;
  return (
    <HomeSection id="coming-up-together" title="Coming up together" className="min-w-0">
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">
        {events.map((event, index) => {
          const { month, day } = eventDateParts(event.eventDate);
          return (
            <li
              key={event.id}
              className={cx(
                "flex shrink-0 lg:w-auto",
                events.length === 1 ? "w-full" : "w-80 max-w-[88%] lg:max-w-none",
                more && index >= TOGETHER_SHOWN && "lg:hidden",
              )}
            >
              <Link
                href={`${basePath}${event.href}`}
                className="clickable-card flex w-full items-center gap-4 rounded-2xl border border-secondary bg-primary p-4 shadow-sm"
              >
                <span className="flex w-10 shrink-0 flex-col items-center">
                  <span className="text-[11px] leading-none font-bold tracking-wider text-brand-tertiary">{month}</span>
                  <span className="mt-1 font-display text-[26px] leading-none font-bold tabular-nums">{day}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium break-words text-primary">{event.title}</span>
                  {/* In a row of narrow cards, the faces go above the names, so the names have room. */}
                  <span
                    className={cx(
                      "mt-1.5 flex gap-x-2 gap-y-1",
                      events.length > 1 ? "flex-col lg:flex-row lg:items-center" : "items-center",
                    )}
                  >
                    <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
                      {event.friends.slice(0, TOGETHER_FACES).map((friend) => (
                        <ProfileAvatar
                          key={friend.public_id}
                          name={displayName(friend)}
                          photoUrl={friend.photoUrl}
                          className="size-6 ring-2 ring-bg-primary"
                          fallbackClassName="bg-brand-secondary text-[10px] font-semibold text-brand-secondary"
                        />
                      ))}
                    </span>
                    <span className="min-w-0 text-sm break-words text-tertiary">{togetherLine(event.friends)}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {more && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-3 cursor-pointer rounded-md px-1 text-sm font-semibold text-brand-tertiary hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring max-lg:hidden"
        >
          Show all {events.length}
        </button>
      )}
    </HomeSection>
  );
}

/** One post: who did what and when, then what it's about. */
export function FriendsPostCard({ post, now, basePath = "" }: { post: FriendsPost; now: Date; basePath?: string }) {
  const parts = postText(post);
  const when = timeAgo(post.at, now);
  const name = displayName(post.person);
  const href =
    post.kind === "friends" ? `${basePath}${profilePath(post.person)}` : `${basePath}/r/${post.registry.slug}`;

  return (
    <li className="clickable-card rounded-2xl border border-secondary bg-primary p-4 shadow-sm">
      <div className={cx("flex gap-3", post.kind === "list" ? "flex-wrap items-center sm:flex-nowrap" : "items-center")}>
        <span aria-hidden="true">
          <ProfileAvatar size="lg" name={name} photoUrl={post.person.photoUrl} />
        </span>
        <div className="min-w-0 flex-1">
          <Link href={href} aria-label={`${plainText(parts)}, ${when}`} className="card-link block break-words text-secondary">
            <Sentence parts={parts} />
          </Link>
          <p className="mt-0.5 text-sm text-tertiary">{when}</p>
        </div>
        {post.kind === "list" && <NewList registry={post.registry} count={post.count} />}
      </div>
      {post.kind === "items" && <PostItems items={post.items} slug={post.registry.slug} basePath={basePath} />}
    </li>
  );
}

/** The list someone started: its look, its name, and its date. */
function NewList({ registry, count }: { registry: ListedRegistry; count: number }) {
  const details = [
    registry.event_date &&
      new Date(`${registry.event_date}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
    count > 0 && (count === 1 ? "1 item" : `${count} items`),
  ].filter(Boolean);
  return (
    <div className="flex w-full min-w-0 items-center gap-3 rounded-xl bg-secondary p-2.5 sm:w-72 sm:shrink-0">
      <ListSwatch look={listedLook(registry)} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-medium break-words text-primary">{registry.title}</p>
        {details.length > 0 && <p className="text-sm text-tertiary">{details.join(" · ")}</p>}
      </div>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
    </div>
  );
}

/** The newest items in a post. Each opens the list with that item first. A phone has room for three. */
function PostItems({ items, slug, basePath }: { items: FriendsPostItem[]; slug: string; basePath: string }) {
  return (
    <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
      {items.map((item, index) => (
        <li key={item.id} className={cx("min-w-0", index >= 3 && "max-sm:hidden")}>
          <Link
            href={`${basePath}${itemSharePath(slug, item.id)}`}
            className="card-action group flex flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {/* Store photos keep a light tile in dark mode, since most have a white background. */}
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-xl border border-secondary bg-white object-contain"
              />
            ) : (
              <GiftArt art={giftArtFor({ gift_art: item.giftArt, title: item.title })} className="aspect-square w-full rounded-xl" />
            )}
            <span className="mt-1.5 truncate text-xs font-medium text-secondary group-hover:underline">{item.title}</span>
            {item.price !== null && <span className="text-xs text-tertiary tabular-nums">{formatPrice(item.price)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A birthday in the next two weeks, above the posts. The whole card opens their wishlist or profile. */
export function BirthdayPost({
  birthday,
  today,
  basePath = "",
}: {
  birthday: UpcomingBirthday;
  today: string;
  basePath?: string;
}) {
  return (
    <li>
      <Link
        href={`${basePath}${birthday.href}`}
        className="clickable-card flex flex-wrap items-center gap-3 rounded-2xl border border-sunshine-200 bg-sunshine-50 p-4 dark:border-sunshine-400/30 dark:bg-sunshine-400/10"
      >
        {birthday.publicId ? (
          <span aria-hidden="true">
            <ProfileAvatar size="lg" name={birthday.name} photoUrl={birthday.photoUrl} />
          </span>
        ) : (
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sunshine-400 text-gray-900">
            <Cake className="size-5" />
          </span>
        )}
        <span className="min-w-0 flex-1 basis-28">
          <span className="block break-words text-secondary">
            <Sentence parts={birthdayText(birthday, today)} />
          </span>
          {birthday.parentName && <span className="mt-0.5 block text-sm text-tertiary">{birthday.parentName}&apos;s list</span>}
        </span>
        <span className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary ring-1 ring-primary ring-inset">
          {birthday.linkTo === "list" ? "See wishlist" : "See profile"}
        </span>
      </Link>
      {/* On a wide screen, the birthdays beside the feed already say it. */}
      {birthday.savedIdeas && <SavedIdeasLink ideas={birthday.savedIdeas} className="mt-2 px-4 lg:hidden" />}
    </li>
  );
}
