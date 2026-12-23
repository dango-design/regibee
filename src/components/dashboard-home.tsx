import Link from "next/link";
import type { ReactNode } from "react";
import { Link2, Plus, UserPlus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DashboardRegistryCard } from "@/components/dashboard-registry-card";
import { RoundupCard } from "@/components/gift-history/roundup-card";
import { HomeFollowRequests } from "@/components/home-follow-requests";
import { AddressRequestRows, DetailReviewRows, FeaturedEvent, FollowingUpdates, GiftCheckInRows, HostInviteRows, ListUpdates } from "@/components/home-feed";
import { HomeLists } from "@/components/home-lists";
import { HomeSection } from "@/components/home-section";
import type { SaveListOrder } from "@/components/list-order-editor";
import { PandaMark } from "@/components/panda-mark";
import { ReadOnly } from "@/components/read-only";
import { RsvpRequests } from "@/components/rsvp-requests";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { UpcomingEvents } from "@/components/upcoming-events";
import { setListOrder } from "@/lib/actions/list-order";
import type { DashboardCard, DashboardData } from "@/lib/dashboard-page-types";
import { comingUpEvents, featuredEvent, HOME_LISTS_SHOWN } from "@/lib/home-feed";
import { listLook } from "@/lib/list-look";
import { cx } from "@/lib/utils/cx";

/** What a list's card needs. DashboardCard has it all; the demo builds just this. */
export type HomeList = Pick<
  DashboardCard,
  | "id"
  | "title"
  | "registry_type"
  | "event_type"
  | "event_date"
  | "photo_url"
  | "is_private"
  | "totalItems"
  | "fulfilledItems"
  | "progress"
  | "giftsThisWeek"
  | "reservationsHidden"
  | "revealedGifts"
  | "managers"
> &
  /** For the header band on a card with no photo. The demo and stories can leave it out. */
  Partial<Pick<DashboardCard, "settings">>;

export interface DashboardHomeProps
  extends Pick<DashboardData, "followRequestCount" | "showProfilePrompt" | "upcomingEvents" | "today">,
    Partial<
      Pick<
        DashboardData,
        "rsvpRequests" | "followRequests" | "hostInvites" | "addressRequests" | "detailReviews" | "giftCheckIns" | "updates" | "followingUpdates" | "birthdays" | "giftRoundup"
      >
    > {
  /**
   * Every list they own or help manage, in their order. A list someone else
   * also manages shows their faces on its card.
   */
  lists: HomeList[];
  /** Saves a new order of the lists. The demo passes one that saves nothing. */
  saveOrder?: SaveListOrder;
  /** Put in front of every link. The demo passes "/demo". */
  basePath?: string;
  /** The button at the top right. The demo sends people to sign up instead. */
  newButton?: { label: string; href: string };
  /** Shown under the top row, like the demo's tour. */
  intro?: ReactNode;
  /** Now, as an ISO time, for "2 hours ago". Passed in so stories stay the same. */
  now: string;
  /** Where "See all" goes for the lists. The demo has no Gift lists tab, so it passes none. */
  allListsHref?: string;
  /**
   * The support team's copy, with the id of the account whose Home it is.
   * Their lists and events open on the support pages. Everything else shows
   * but can't be clicked. See "Support view" in CLAUDE.md.
   */
  supportUserId?: string;
}

/** A one-line note that asks the person to do something. The whole row is the link. */
function HomeNote({
  href,
  icon: Icon,
  text,
  action,
  tone,
}: {
  href: string;
  icon: LucideIcon;
  text: string;
  /** The words at the right: a short one on a phone, like the app's, and a longer one on a wider screen. */
  action: { short: string; long: string };
  tone: "blush" | "brand";
}) {
  return (
    <Link
      href={href}
      className={cx(
        "flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2.5 transition hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        tone === "blush" ? "bg-blush-50 dark:bg-blush-300/10" : "bg-brand-primary",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cx("size-4.5 shrink-0", tone === "blush" ? "text-blush-700 dark:text-blush-200" : "text-brand-tertiary")}
      />
      <span className="min-w-0 flex-1 text-primary">{text}</span>
      <span
        className={cx(
          "shrink-0 text-sm font-semibold",
          tone === "blush" ? "text-blush-700 dark:text-blush-200" : "text-brand-secondary",
        )}
      >
        <span className="sm:hidden">{action.short}</span>
        <span className="hidden sm:inline">{action.long}</span>
      </span>
    </Link>
  );
}

/**
 * Home: what matters to the person right now, most urgent first. An event
 * today or tomorrow, then what's waiting on them (invitations to answer,
 * follow requests, co-host invitations, details to review), their events, what
 * happened on their lists, what people they follow added, and the first few of
 * their lists.
 * Each section shows only when it has something. On a wide screen, the
 * events sit in a column at the right. On a busy day the updates can run
 * long, so the lists move up: on a phone to a row that scrolls sideways
 * after Needs you, and on a wide screen under the events.
 *
 * The real page (src/app/(protected)/dashboard/(tabs)/(overview)/page.tsx)
 * and the demo both draw this, and the phone app's Home tab follows it
 * (mobile/src/app/(tabs)/(home)/index.tsx). Every list is on the Gift lists
 * tab (GiftListsPage).
 */
export function DashboardHome({
  lists,
  followRequestCount,
  showProfilePrompt,
  upcomingEvents,
  today,
  now: nowIso,
  rsvpRequests = [],
  followRequests,
  hostInvites = [],
  addressRequests = [],
  detailReviews = [],
  giftCheckIns = [],
  updates = [],
  followingUpdates = [],
  birthdays = [],
  giftRoundup,
  basePath = "",
  newButton = { label: "New", href: `${basePath}/dashboard/new` },
  intro,
  allListsHref,
  supportUserId,
}: DashboardHomeProps) {
  const now = new Date(nowIso);
  const support = Boolean(supportUserId);
  // Their support page lists all their lists.
  const seeAllHref = supportUserId ? `/support/users/${supportUserId}` : allListsHref;
  const featured = featuredEvent(upcomingEvents, today);
  const comingUp = comingUpEvents(upcomingEvents, featured?.event.id, rsvpRequests);
  const hasNoLists = lists.length === 0;
  const shownLists = lists.slice(0, HOME_LISTS_SHOWN);

  // Without the request list (the demo), the requests show as one note.
  const answerHere = Boolean(followRequests && followRequests.length > 0);
  const needsYou =
    rsvpRequests.length > 0 ||
    answerHere ||
    (followRequestCount > 0 && !followRequests) ||
    hostInvites.length > 0 ||
    addressRequests.length > 0 ||
    detailReviews.length > 0 ||
    giftCheckIns.length > 0 ||
    Boolean(giftRoundup) ||
    showProfilePrompt;
  // The updates can run long. Needs you and the event card can't.
  const busy = updates.length > 0 || followingUpdates.length > 0 || birthdays.length > 0;
  const hasFeed = Boolean(featured) || needsYou || busy;
  // On a wide screen, Coming up sits in a column at the right, and so do the
  // lists on a busy day.
  const sideColumn = comingUp.length > 0 || (busy && shownLists.length > 0);

  const needsYouSection = needsYou && (
    <HomeSection id="needs-you" title="Needs you" className="lg:col-start-1">
      <div className="flex flex-col gap-3">
        {/* On the support team's copy, these open the events' support pages. The rest can't be clicked. */}
        <RsvpRequests requests={rsvpRequests} today={today} basePath={basePath} supportUserId={supportUserId} />
        <ReadOnly on={support} className={support ? "contents" : undefined}>
          {answerHere && <HomeFollowRequests requests={followRequests!} total={followRequestCount} basePath={basePath} />}
          {!followRequests && followRequestCount > 0 && (
            <HomeNote
              href={`${basePath}/dashboard/account#follow-requests`}
              icon={UserPlus}
              tone="blush"
              text={followRequestCount === 1 ? "1 person wants to follow you" : `${followRequestCount} people want to follow you`}
              action={{ short: "Review", long: "Review requests" }}
            />
          )}
          <HostInviteRows invites={hostInvites} basePath={basePath} />
          <AddressRequestRows requests={addressRequests} basePath={basePath} />
          <DetailReviewRows reviews={detailReviews} basePath={basePath} />
          <GiftCheckInRows checkIns={giftCheckIns} basePath={basePath} />
          {giftRoundup && <RoundupCard roundup={giftRoundup} />}
          {showProfilePrompt && (
            <HomeNote
              href={`${basePath}/dashboard/account#profile-registries`}
              icon={Link2}
              tone="brand"
              text="Give friends one link to all your registries"
              action={{ short: "Choose", long: "Choose registries" }}
            />
          )}
        </ReadOnly>
      </div>
    </HomeSection>
  );

  // `row` puts the cards in one row that scrolls sideways below a wide
  // screen, and in one column on a wide screen.
  const listsSection = ({ columns, row = false, className }: { columns?: string; row?: boolean; className?: string }) =>
    shownLists.length > 0 && (
      <HomeSection
        id="your-lists"
        title="Your lists"
        className={className}
        more={seeAllHref && lists.length > shownLists.length ? { title: `See all ${lists.length}`, href: seeAllHref } : undefined}
      >
        <div
          className={cx(
            "grid gap-5",
            columns,
            // The row runs to the page's edges, and each card snaps to the
            // left edge. The scroll bar stays for a mouse without a sideways
            // wheel. On a wide screen it's a single column of cards.
            row &&
              "max-lg:-mx-4 max-lg:flex max-lg:snap-x max-lg:snap-mandatory max-lg:scroll-px-4 max-lg:gap-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-1 max-lg:*:w-64 max-lg:*:shrink-0 max-lg:*:snap-start",
          )}
        >
          {shownLists.map((list) => (
            <DashboardRegistryCard
              key={list.id}
              title={list.title}
              registryType={list.registry_type}
              eventType={list.event_type}
              eventDate={list.event_date}
              today={today}
              totalItems={list.totalItems}
              fulfilledItems={list.fulfilledItems}
              progress={list.progress}
              giftsThisWeek={list.giftsThisWeek}
              manageHref={support ? `/support/lists/${list.id}` : `${basePath}/dashboard/registry/${list.id}`}
              look={listLook(list)}
              isPrivate={list.is_private}
              reservationsHidden={list.reservationsHidden}
              revealedGifts={list.revealedGifts}
              managers={list.managers}
              headingLevel={3}
            />
          ))}
        </div>
      </HomeSection>
    );

  return (
    <div className="container mx-auto px-4 pt-6 pb-8">
      {/* The Home tab is the visible title (see (tabs)/layout.tsx). */}
      <h1 className="sr-only">Home</h1>
      {/* On wider screens the New button is in the tab row (DashboardTabs). */}
      <div className="flex justify-end sm:hidden" inert={support || undefined}>
        <Button asChild>
          <Link href={newButton.href}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4 shrink-0" />
              {newButton.label}
            </span>
          </Link>
        </Button>
      </div>

      {intro && <div className="mt-6 sm:mt-0">{intro}</div>}

      {/* After approving a follow request here. It's outside Needs you, which
          goes away with the last request. */}
      {!support && <PhotoAskLine spot="home" className="mt-6 sm:mt-0 sm:mb-8" />}

      {hasFeed ? (
        // One column on a phone. On a wide screen, Coming up takes a column
        // at the right, across every row, and the rest stack at the left.
        // The last row (1fr) takes up whatever height that column adds, so
        // the left column stays packed. Each section is drawn once.
        //
        // On a busy day the updates can run long, so the lists don't wait
        // under them. On a phone they come right after Needs you, in a row
        // that scrolls sideways. On a wide screen they go under Coming up, in
        // the column at the right. On a quiet day they stay last, at the
        // left, with more room. The one column keeps to the page's width
        // (grid-cols-1), so the row of lists scrolls instead of widening the
        // page.
        <div
          className={cx(
            "mt-6 grid grid-cols-1 gap-10",
            !intro && "sm:mt-0",
            sideColumn && "lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[repeat(4,auto)_1fr] lg:gap-x-12",
          )}
        >
          {featured && (
            <FeaturedEvent event={featured.event} when={featured.when} basePath={basePath} support={support} className="lg:col-start-1" />
          )}
          {needsYouSection}
          {busy ? (
            // Below a wide screen this box leaves no trace, so its two
            // sections sit in the page's one column. On a wide screen it's
            // the right column, with Coming up first.
            sideColumn && (
              <div className="contents lg:col-start-2 lg:row-[1/-1] lg:flex lg:flex-col lg:gap-10">
                {listsSection({ row: true, className: "min-w-0" })}
                <UpcomingEvents events={comingUp} today={today} basePath={basePath} supportUserId={supportUserId} className="lg:order-first" />
              </div>
            )
          ) : (
            <UpcomingEvents events={comingUp} today={today} basePath={basePath} supportUserId={supportUserId} className="lg:col-start-2 lg:row-[1/-1]" />
          )}
          <ListUpdates updates={updates} now={now} basePath={basePath} support={support} className="lg:col-start-1" />
          {/* Other people's lists and profiles, which the support team opens
              from those people's own accounts, where the look is recorded. */}
          <ReadOnly on={support} className={support ? "contents" : undefined}>
            <FollowingUpdates
              updates={followingUpdates}
              birthdays={birthdays}
              today={today}
              now={now}
              basePath={basePath}
              className="lg:col-start-1"
            />
          </ReadOnly>
          {!busy && listsSection({ columns: "sm:grid-cols-2", className: "lg:col-start-1" })}
        </div>
      ) : (
        // Nothing new: the events and the lists, as the page was before Home.
        <div className={cx("mt-8 grid gap-10", !intro && "sm:mt-0", comingUp.length > 0 && "lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12")}>
          {/* First on a phone, in the right-hand column on a wide screen. */}
          <UpcomingEvents events={comingUp} today={today} basePath={basePath} supportUserId={supportUserId} className="lg:order-2" />
          <div className="flex min-w-0 flex-col gap-10 lg:order-1">
            {listsSection({ columns: cx("sm:grid-cols-2", comingUp.length === 0 && "lg:grid-cols-3") })}
          </div>
        </div>
      )}

      {hasNoLists && (
        <ReadOnly on={support}>
          <NoListsYet newHref={newButton.href} />
        </ReadOnly>
      )}
    </div>
  );
}

/** What someone with no lists sees, on Home and on the Gift lists tab. */
function NoListsYet({ newHref }: { newHref: string }) {
  return (
    <Card className="mt-10">
      <CardContent className="flex flex-col items-center justify-center py-16">
        <PandaMark className="h-20 w-auto" />
        <h2 className="mt-4 text-xl font-semibold">No gift lists yet</h2>
        <Button className="mt-6" asChild>
          <Link href={newHref}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4 shrink-0" />
              Start something new
            </span>
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/**
 * The Gift lists tab: every list the person owns or helps manage, in their
 * own order, with Reorder. The phone app's Gift lists tab shows the same
 * (mobile/src/app/(tabs)/lists/index.tsx).
 */
export function GiftListsPage({
  lists,
  today,
  saveOrder = setListOrder,
  basePath = "",
  newButton = { label: "New", href: `${basePath}/dashboard/new` },
}: {
  lists: HomeList[];
  today: string;
  saveOrder?: SaveListOrder;
  basePath?: string;
  newButton?: { label: string; href: string };
}) {
  return (
    <div className="container mx-auto px-4 pt-6 pb-8">
      <h1 className="sr-only">Gift lists</h1>
      {/* On wider screens the New button is in the tab row (DashboardTabs). */}
      <div className="flex justify-end sm:hidden">
        <Button asChild>
          <Link href={newButton.href}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4 shrink-0" />
              {newButton.label}
            </span>
          </Link>
        </Button>
      </div>
      {lists.length > 0 ? (
        <div className="mt-6 sm:mt-0">
          <HomeLists lists={lists} save={saveOrder} today={today} basePath={basePath} gridClassName="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" />
        </div>
      ) : (
        <NoListsYet newHref={newButton.href} />
      )}
    </div>
  );
}
