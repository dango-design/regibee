import Link from "next/link";
import { Cake, Calendar, CalendarHeart, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { ProfileHeaderPicker } from "@/components/profile-header-picker";
import { FriendsInCommon } from "@/components/friends-in-common";
import { ProfileListCard } from "@/components/profile-list-card";
import { PandaMark } from "@/components/panda-mark";
import { GiftsBetweenSection } from "@/components/gift-history/gifts-between";
import type { GiftsBetween } from "@/lib/gift-history";
import { GiftProfileCard } from "@/components/gift-profile-card";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import type { SavedIdeas } from "@/lib/gift-ideas";
import { giftProfileAudiences, hasGiftDetails, type GiftProfile } from "@/lib/gift-profile";
import type { PersonSummary } from "@/lib/people-page-types";
import { displayName as nameToShow } from "@/lib/profile-link";
import { eventTheme, eventTypeLabel } from "@/lib/events";
import { defaultEventIcon } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { eventsTogetherLabel, splitSharedEvents, type SharedEvent } from "@/lib/shared-events";
import { listHeader, type ListHeader } from "@/lib/list-headers";
import { HEADER_BAND, HEADER_INK, HEADER_TINT, listHeaderVars } from "@/lib/list-header-style";
import { nextUp } from "@/lib/profile-next-up";
import type { ListedRegistry } from "@/lib/registry-listing";
import { cx } from "@/lib/utils/cx";

/** One event the viewer and this person both go to. The whole row opens it. */
function SharedEventCard({ event, basePath }: { event: SharedEvent; basePath: string }) {
  const Icon = eventIconComponent(defaultEventIcon(event.eventType));
  const theme = eventTheme(event.eventType);
  return (
    <Link
      href={`${basePath}${event.href}`}
      className="group clickable-card flex items-center gap-4 rounded-2xl border border-secondary bg-primary p-4 shadow-sm"
    >
      <span className={cx("flex size-12 shrink-0 items-center justify-center rounded-lg", theme.bg)}>
        <Icon aria-hidden="true" className={cx("size-5 motion-safe:group-hover:animate-wiggle", theme.text)} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-medium text-primary">{event.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-tertiary">
          <span>{eventTypeLabel(event.eventType)}</span>
          {event.eventDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar aria-hidden="true" className="h-3.5 w-3.5" />
              {/* With the year, like the registries above: past events can be years old. */}
              {`${new Date(event.eventDate + "T00:00:00").toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}${event.time ? ` · ${event.time}` : ""}`}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

/** The section the "events together" pill jumps to. */
const EVENTS_TOGETHER_ID = "events-together";

/**
 * The events the viewer and this person share: the ones still coming, then
 * the ones they've both been to.
 */
function EventsTogether({ events, today, basePath }: { events: SharedEvent[]; today: string; basePath: string }) {
  const { upcoming, past } = splitSharedEvents(events, today);
  const groups = [
    { heading: "Coming up", events: upcoming },
    { heading: "Past", events: past },
  ].filter((group) => group.events.length > 0);
  return (
    <section id={EVENTS_TOGETHER_ID} className="scroll-mt-20">
      <h2 className="text-xl font-semibold">Events together</h2>
      <p className="mt-1 text-sm text-tertiary">Only you see this.</p>
      <div className="mt-4 flex flex-col gap-6">
        {groups.map((group) => (
          <div key={group.heading}>
            <h3 className="text-sm font-semibold text-secondary">{group.heading}</h3>
            <div className="mt-3 grid gap-3">
              {group.events.map((event) => (
                <SharedEventCard key={event.id} event={event} basePath={basePath} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The look of the pills under the name, in the profile's color. */
const PILL = cx(
  "inline-flex max-w-full items-center gap-2 rounded-full bg-(--header-bg) px-3.5 py-1.5 text-sm font-semibold dark:bg-(--header-bg-dark)",
  HEADER_INK,
);

/** What the next gift is for, in a pill under the name: their birthday, or a list that opens. */
function NextUpPill({ next, basePath }: { next: NonNullable<ReturnType<typeof nextUp>>; basePath: string }) {
  const Icon = next.kind === "birthday" ? Cake : Gift;
  const words = (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 text-balance break-words">{next.text}</span>
    </>
  );
  if (next.kind === "birthday") return <p className={PILL}>{words}</p>;
  return (
    <Link href={`${basePath}/r/${next.slug}`} className={cx(PILL, "hover:underline")}>
      {words}
    </Link>
  );
}

/**
 * Someone's profile. A band in their color and pattern, with their photo over
 * its edge, then their name, their note and what's coming up next. Under it
 * are their lists, each with its own look, and their sizes and likes. On a
 * phone the sizes and likes come first, since they help with any gift.
 */
export function PublicProfile({
  fullName,
  photoUrl,
  registries,
  sharedEvents = [],
  friendsInCommon = [],
  today,
  isOwnProfile = false,
  sharePath,
  canSeeMore = false,
  followAction,
  moreAction,
  publicNote = null,
  giftProfile = {},
  savedIdeas,
  giftsBetween,
  showBirthday = false,
  header = listHeader(),
  saveHeaderAction,
  basePath = "",
}: {
  fullName: string | null;
  /** The profile photo. Without one, the circle shows the name's initials. */
  photoUrl?: string | null;
  /** In the order to show them: the owner's, or soonest first (orderProfileLists in src/lib/list-order.ts). */
  registries: ListedRegistry[];
  /**
   * Events the viewer and this person both went to or are going to, in the
   * order to show them (src/lib/shared-events.ts). Empty for a signed-out
   * viewer and on someone's own profile.
   */
  sharedEvents?: SharedEvent[];
  /**
   * People who are friends with both the viewer and this person, by name
   * (src/lib/friends-in-common.ts). Empty for anyone who isn't this person's
   * friend.
   */
  friendsInCommon?: PersonSummary[];
  today: string;
  isOwnProfile?: boolean;
  /** This page's path, for the Share button on someone's own profile. */
  sharePath?: string;
  /**
   * The viewer isn't an approved follower, so an empty profile says why to
   * follow. It says the same whether or not there's anything they can't see.
   */
  canSeeMore?: boolean;
  followAction?: React.ReactNode;
  /**
   * The "…" at the top right of the band on someone else's profile, with
   * Report and Block (ProfileActionsMenu).
   */
  moreAction?: React.ReactNode;
  /** What the person wrote for everyone who opens their profile. */
  publicNote?: string | null;
  /**
   * The parts of the gift profile this viewer may see, by the person's
   * choices (visibleGiftProfile). On their own profile, it holds the choices
   * too, for the line that says who sees each part.
   */
  giftProfile?: GiftProfile;
  /** The viewer's own gift ideas for this person. Only the viewer sees the line. */
  savedIdeas?: SavedIdeas;
  /** The viewer's gifts with this person. Only the viewer sees them. */
  giftsBetween?: GiftsBetween;
  /** Shows the birthday too, when the viewer may see it. */
  showBirthday?: boolean;
  /** The band's color and pattern: profileHeader (src/lib/list-headers.ts). */
  header?: ListHeader;
  /** Stands in for saving the band, for stories and the demo. */
  saveHeaderAction?: (choice: { color: string; pattern: string }) => Promise<{ error: string | null }>;
  /** Put in front of every link. The demo passes "/demo". */
  basePath?: string;
}) {
  const displayName = nameToShow({ full_name: fullName });
  const next = nextUp({ birthday: showBirthday ? giftProfile.birthday : null, lists: registries }, today);
  const showsAbout = hasGiftDetails(giftProfile) || (showBirthday && Boolean(giftProfile.birthday));

  return (
    <div style={listHeaderVars(header)}>
      <div className={cx(HEADER_BAND, "h-32 sm:h-44")}>
        {isOwnProfile ? (
          <div className="container mx-auto flex max-w-5xl justify-end px-4 pt-3">
            <ProfileHeaderPicker title={displayName} header={header} saveAction={saveHeaderAction} />
          </div>
        ) : (
          moreAction && <div className="container mx-auto flex max-w-5xl justify-end px-4 pt-2">{moreAction}</div>
        )}
      </div>

      <div className="container mx-auto max-w-5xl px-4 pb-8">
        <div className="relative -mt-16 flex flex-col items-center gap-3 text-center sm:-mt-14 sm:flex-row sm:items-end sm:gap-5 sm:text-left">
          <ProfileAvatar
            name={displayName}
            photoUrl={photoUrl}
            className="size-32 shadow-sm ring-4 ring-bg-primary"
            fallbackClassName={cx("font-display text-4xl font-bold", HEADER_TINT, HEADER_INK)}
          />
          <h1 className="min-w-0 max-w-full flex-1 text-3xl font-bold tracking-tight break-words sm:pb-2 sm:text-4xl">
            {displayName}
          </h1>
          <div className="sm:pb-3">
            {isOwnProfile ? (
              <div className="flex flex-wrap justify-center gap-2">
                {sharePath && <CopyLinkButton path={sharePath} label="Share your profile" size="sm" />}
                <Button variant="outline" size="sm" asChild>
                  <Link href={`${basePath}/dashboard/account`}>Edit profile</Link>
                </Button>
              </div>
            ) : (
              followAction
            )}
          </div>
        </div>

        {(publicNote || next || sharedEvents.length > 0 || friendsInCommon.length > 0 || savedIdeas) && (
          <div className="mt-4 flex flex-col items-center gap-3 text-center sm:items-start sm:text-left">
            {publicNote && (
              <p className="max-w-xl break-words whitespace-pre-line text-secondary">{publicNote}</p>
            )}
            <FriendsInCommon friends={friendsInCommon} basePath={basePath} />
            {(next || sharedEvents.length > 0) && (
              <div className="flex max-w-full flex-wrap justify-center gap-2 sm:justify-start">
                {next && <NextUpPill next={next} basePath={basePath} />}
                {/* The events sit under the lists, so this says they're there. */}
                {sharedEvents.length > 0 && (
                  <a href={`#${EVENTS_TOGETHER_ID}`} className={cx(PILL, "hover:underline")}>
                    <CalendarHeart aria-hidden="true" className="size-4 shrink-0" />
                    {eventsTogetherLabel(sharedEvents.length)}
                  </a>
                )}
              </div>
            )}
            {savedIdeas && <SavedIdeasLink ideas={savedIdeas} onlyYou />}
          </div>
        )}

        <div
          className={cx(
            "mt-8 grid items-start gap-8",
            (showsAbout || isOwnProfile) && "lg:grid-cols-[minmax(0,1fr)_20rem]",
          )}
        >
          {showsAbout ? (
            <GiftProfileCard
              className="lg:order-last"
              profile={giftProfile}
              name={displayName}
              showBirthday={showBirthday}
              audiences={isOwnProfile ? giftProfileAudiences(giftProfile) : undefined}
              action={
                isOwnProfile && (
                  <Link
                    href={`${basePath}/dashboard/account#gift-profile`}
                    className="text-sm font-medium text-brand-tertiary hover:underline"
                  >
                    Edit
                  </Link>
                )
              }
            />
          ) : (
            isOwnProfile && (
              <p className="rounded-2xl border border-dashed border-secondary px-4 py-3 text-center text-sm text-tertiary lg:order-last">
                <Link
                  href={`${basePath}/dashboard/account#gift-profile`}
                  className="font-medium text-brand-tertiary hover:underline"
                >
                  Add your sizes, likes and birthday
                </Link>
              </p>
            )
          )}

          <div className="flex min-w-0 flex-col gap-10">
            {giftsBetween && giftsBetween.count > 0 && <GiftsBetweenSection between={giftsBetween} />}
            {registries.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-secondary px-4 py-12 text-center">
                <PandaMark className="h-16 w-auto" />
                <p className="mt-3 text-secondary">No gift lists to show yet.</p>
                {canSeeMore && (
                  <p className="mt-1 max-w-sm text-sm text-tertiary">
                    Some people share lists and their birthday only with followers.
                  </p>
                )}
                {isOwnProfile && (
                  <Link
                    href={`${basePath}/dashboard/account#profile-registries`}
                    className="mt-2 text-sm font-medium text-brand-tertiary hover:underline"
                  >
                    Choose which lists to show
                  </Link>
                )}
              </div>
            ) : (
              <section>
                <h2 className="text-xl font-semibold">Gift lists</h2>
                <div
                  className={cx("mt-4 grid gap-4 sm:grid-cols-2", !showsAbout && !isOwnProfile && "lg:grid-cols-3")}
                >
                  {registries.map((registry) => (
                    <ProfileListCard key={registry.slug} registry={registry} today={today} basePath={basePath} />
                  ))}
                </div>
              </section>
            )}

            {sharedEvents.length > 0 && (
              <EventsTogether events={sharedEvents} today={today} basePath={basePath} />
            )}
            {/* With nothing to show yet, it's only a place to start. */}
            {giftsBetween && giftsBetween.count === 0 && <GiftsBetweenSection between={giftsBetween} />}
          </div>
        </div>
      </div>
    </div>
  );
}
