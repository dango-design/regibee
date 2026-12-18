"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { CopyLinkButton } from "@/components/copy-link-button";
import { PeopleSearch } from "@/components/people-search";
import { BirthdaysComingUp } from "@/components/birthdays-coming-up";
import { BirthdayPost, ComingUpTogether, FaceButtonCircle, FriendFaces, FriendsPostCard } from "@/components/friends-feed";
import { HomeFollowRequests } from "@/components/home-follow-requests";
import { HomeSection } from "@/components/home-section";
import { ProfileRegistryCard } from "@/components/profile-registry-card";
import { PandaMark } from "@/components/panda-mark";
import { PhotoAskLine } from "@/components/photo-ask-line";
import type { FollowActions } from "@/components/follow-button";
import type { searchPeople } from "@/lib/actions/follows";
import type { sendFollowInvite } from "@/lib/actions/follow-invites";
import {
  FEED_FILTER_LABELS,
  feedBirthdays,
  feedFilters,
  friendFaces,
  hasNewItems,
  readFeedFilter,
  type FeedFilter,
} from "@/lib/friends-feed";
import type { FollowingTabData } from "@/lib/people-page-types";
import { displayName } from "@/lib/profile-link";
import { isPastEvent, sortListedRegistries } from "@/lib/registry-listing";
import { cx } from "@/lib/utils/cx";

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-secondary px-4 py-12 text-center">
      <PandaMark className="h-16 w-auto" />
      <h2 className="mt-3 font-semibold">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-tertiary">{body}</p>
    </div>
  );
}

/** Every list the viewer can see: lists shared with their groups, then everyone's, by date. */
function AllLists({
  registries,
  shared,
  today,
  basePath,
}: Pick<FollowingTabData, "registries" | "shared" | "today"> & { basePath: string }) {
  const sorted = sortListedRegistries(registries, today).map((registry) => ({ registry, by: displayName(registry.owner) }));
  const groups = [
    {
      id: "shared-lists",
      title: "Shared with your groups",
      lists: sortListedRegistries(shared, today).map((registry) => ({
        registry,
        by: `${displayName(registry.owner)} · ${registry.groupNames.join(", ")}`,
      })),
    },
    {
      id: "lists-coming-up",
      title: "Coming up",
      lists: sorted.filter(({ registry }) => registry.event_date !== null && !isPastEvent(registry, today)),
    },
    { id: "lists-anytime", title: "Anytime", lists: sorted.filter(({ registry }) => registry.event_date === null) },
    { id: "lists-past", title: "Past events", lists: sorted.filter(({ registry }) => isPastEvent(registry, today)) },
  ];
  return (
    <div className="flex flex-col gap-8">
      {groups.map(
        (group) =>
          group.lists.length > 0 && (
            <HomeSection key={group.id} id={group.id} title={group.title}>
              <div className="flex flex-col gap-3">
                {group.lists.map(({ registry, by }) => (
                  <ProfileRegistryCard
                    key={registry.slug}
                    registry={registry}
                    isPast={isPastEvent(registry, today)}
                    ownerName={by}
                    basePath={basePath}
                  />
                ))}
              </div>
            </HomeSection>
          ),
      )}
    </div>
  );
}

/**
 * The filter, kept in the address as `?show=lists`, so coming back from a
 * list or reloading keeps it.
 */
function useFeedFilter(offered: FeedFilter[]): [FeedFilter, (next: FeedFilter) => void] {
  const address = useSearchParams()?.get("show") ?? null;
  const [picked, setPicked] = useState(address);
  // A click on the Friends tab clears the address without a click here, so follow it.
  const [seen, setSeen] = useState(address);
  if (seen !== address) {
    setSeen(address);
    setPicked(address);
  }
  const pick = (next: FeedFilter) => {
    setPicked(next);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("show");
    else url.searchParams.set("show", next);
    window.history.replaceState(null, "", url);
  };
  return [readFeedFilter(picked, offered), pick];
}

/**
 * The Friends tab: the people someone follows in a row at the top, then
 * what's new with them. The feed's rules are in src/lib/friends-feed.ts.
 *
 * On a wide screen, finding people, follow requests and birthdays sit in a
 * column at the right. On a phone, a Find button at the start of the row
 * opens the search, requests go above the feed, and the birthdays are only
 * in the feed and its Birthdays filter. The events the viewer is going to with
 * friends are in that column too, and above the filters on a phone, whichever
 * filter is on. With nothing new, everyone's lists
 * show straight away in place of the feed.
 *
 * The phone app's tab does the same (mobile/src/app/(tabs)/following/index.tsx).
 */
export function FollowingFeed({
  people,
  registries,
  shared = [],
  birthdays = [],
  posts = [],
  eventsTogether = [],
  followRequests = [],
  followRequestCount = 0,
  profilePath,
  today,
  now: nowIso,
  searchAction,
  inviteAction,
  followActions,
  basePath = "",
}: Pick<FollowingTabData, "people" | "registries" | "today"> &
  Partial<Pick<FollowingTabData, "shared" | "birthdays" | "posts" | "eventsTogether" | "followRequests" | "followRequestCount" | "profilePath">> & {
    /** Now, as an ISO time, for "2 hours ago". Passed in so stories stay the same. */
    now: string;
    searchAction?: typeof searchPeople;
    inviteAction?: typeof sendFollowInvite;
    /** Stand-ins for the Follow buttons' server actions. The demo passes them. */
    followActions?: FollowActions;
    /** Put in front of every link. The demo passes "/demo". */
    basePath?: string;
  }) {
  const now = new Date(nowIso);
  const hasLists = registries.length > 0 || shared.length > 0;
  const filters = feedFilters({ posts, birthdays, hasLists, today });
  const [filter, setFilter] = useFeedFilter(filters);
  const quiet = filters.length === 0;

  const followsNobody = people.length === 0;
  // Only on a phone: a wide screen always shows the search.
  const [finding, setFinding] = useState(followsNobody);
  const searchBox = useRef<HTMLDivElement>(null);
  const openedSearch = useRef(false);
  useEffect(() => {
    if (!openedSearch.current) return;
    openedSearch.current = false;
    searchBox.current?.querySelector("input")?.focus();
  }, [finding]);

  const shownBirthdays =
    filter === "all" ? feedBirthdays(birthdays, today) : filter === "birthdays" ? birthdays : [];
  const shownPosts = filter === "all" ? posts : filter === "items" ? posts.filter(hasNewItems) : [];
  const lists = <AllLists registries={registries} shared={shared} today={today} basePath={basePath} />;

  return (
    <div className="container mx-auto px-4 pt-6 pb-8">
      {/* The Friends tab is the visible title. */}
      <h1 className="sr-only">Friends</h1>

      {/* One column on a phone. The last row (1fr) takes up whatever height
          the right-hand column adds, so the left one stays packed. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:gap-x-12">
        {!followsNobody && (
          <div className="min-w-0 lg:col-start-1">
            <FriendFaces
              faces={friendFaces({ people, posts, birthdays, today, now })}
              manageHref={`${basePath}/dashboard/account#following`}
              basePath={basePath}
              leading={
                <li className="shrink-0 lg:hidden">
                  <button
                    type="button"
                    aria-label="Find people"
                    aria-expanded={finding}
                    aria-controls="find-people"
                    onClick={() => {
                      openedSearch.current = !finding;
                      setFinding(!finding);
                    }}
                    className="group flex w-19 cursor-pointer flex-col items-center gap-1 rounded-xl pb-1 focus-visible:outline-2 focus-visible:outline-focus-ring"
                  >
                    <FaceButtonCircle>
                      <Search className="size-5" />
                    </FaceButtonCircle>
                    <span className="text-xs leading-4 text-secondary">Find</span>
                  </button>
                </li>
              }
            />
          </div>
        )}

        {/* Below a wide screen this box leaves no trace, so its sections sit
            in the page's one column, between the faces and the feed. */}
        <div className="contents lg:col-start-2 lg:row-[1/-1] lg:flex lg:flex-col lg:gap-8">
          <div ref={searchBox} id="find-people" className={cx("flex flex-col gap-3", !finding && "max-lg:hidden")}>
            <PeopleSearch
              searchAction={searchAction}
              inviteAction={inviteAction}
              followActions={followActions}
              basePath={basePath}
            />
            {profilePath && (
              <div>
                <CopyLinkButton path={profilePath} label="Share your profile" size="sm" />
              </div>
            )}
          </div>
          {/* After approving a follow request here. It's outside the section,
              which goes away with the last request. */}
          <PhotoAskLine spot="friends" />
          {followRequests.length > 0 && (
            <HomeSection id="follow-requests" title="Want to follow you">
              <HomeFollowRequests
                requests={followRequests}
                total={followRequestCount}
                basePath={basePath}
                photoAskSpot="friends"
              />
            </HomeSection>
          )}
          <ComingUpTogether events={eventsTogether} basePath={basePath} />
          <BirthdaysComingUp
            birthdays={birthdays}
            today={today}
            basePath={basePath}
            // A phone has them in the feed, unless there's no feed.
            className={cx(!quiet && "max-lg:hidden")}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1">
          {filters.length > 1 && (
            <div
              role="group"
              aria-label="Show"
              className="scrollbar-hide -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 sm:gap-2 lg:-ml-1 lg:mr-0 lg:px-1"
            >
              {filters.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={cx(
                    "min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-sm font-semibold whitespace-nowrap sm:px-3.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring max-sm:min-h-11",
                    filter === id
                      ? "bg-brand-solid text-primary_on-brand"
                      : "bg-primary text-secondary ring-1 ring-primary ring-inset hover:bg-secondary",
                  )}
                >
                  {FEED_FILTER_LABELS[id]}
                </button>
              ))}
            </div>
          )}

          {followsNobody && (
            <EmptyState title="You're not following anyone yet" body="Follow friends to see what's new with them here." />
          )}

          {quiet || filter === "lists" ? (
            <>
              {!followsNobody && registries.length === 0 && (
                <EmptyState
                  title="No lists yet"
                  body={
                    people.some((p) => p.status === "approved")
                      ? "The people you follow haven't shared any lists yet."
                      : "Their lists show here once they approve you."
                  }
                />
              )}
              {quiet && registries.length > 0 && <p className="px-1 text-tertiary">Nothing new in the last month.</p>}
              {hasLists && lists}
            </>
          ) : (
            <ul aria-label="What's new" className="flex flex-col gap-3">
              {shownBirthdays.map((birthday) => (
                <BirthdayPost key={birthday.key} birthday={birthday} today={today} basePath={basePath} />
              ))}
              {shownPosts.map((post) => (
                <FriendsPostCard key={post.id} post={post} now={now} basePath={basePath} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
