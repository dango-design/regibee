import Link from "next/link";
import { EventPicture } from "@/components/event-picture";
import { HomeSection } from "@/components/home-section";
import type { DashboardEvent } from "@/lib/dashboard-page-types";
import { comingUpStatus, daysLeftText, formatShortEventDate } from "@/lib/events";
import { countdownLabel, daysUntil } from "@/lib/occasions";
import { cx } from "@/lib/utils/cx";

/**
 * Where an event opens: its page for a host, else its invitation, on the
 * user's own guest link when they're invited. The support team's copy of Home
 * opens the event's support page, so nobody opens someone's guest link as them.
 */
export function eventHref(event: DashboardEvent, basePath = "", support = false): string {
  if (support) return `/support/events/${event.id}`;
  if (event.role === "host") return `${basePath}/dashboard/events/${event.id}`;
  if (event.role === "guest" && event.guestToken) {
    return `${basePath}/e/${event.slug}?g=${encodeURIComponent(event.guestToken)}`;
  }
  return `${basePath}/e/${event.slug}`;
}

/**
 * "Coming up" on Home: the next few events, one row per event with its
 * invitation's picture at the left (event-picture.tsx), then the date, the
 * title and who's coming, or the user's own reply. The phone app's home screen
 * draws the same rows (mobile/src/components/home/coming-up.tsx).
 *
 * Events the user hosts open their page. Someone else's event opens its
 * invitation: on the user's own guest link when they're invited, so they can
 * change their reply. One they haven't answered is in "Needs you" instead
 * (rsvp-requests.tsx). Renders nothing when there are none.
 */
export function UpcomingEvents({
  events,
  today,
  basePath = "",
  supportUserId,
  className,
}: {
  /** Soonest first (src/lib/upcoming-events.ts). */
  events: DashboardEvent[];
  /** YYYY-MM-DD. Passed in so stories get a fixed countdown. */
  today: string;
  /** Put in front of every link. The demo passes "/demo". */
  basePath?: string;
  /** On the support team's copy, whose Home it is. The links open support pages. */
  supportUserId?: string;
  className?: string;
}) {
  if (events.length === 0) return null;

  return (
    <HomeSection
      id="upcoming-events"
      title="Coming up"
      more={{ title: "All events", href: supportUserId ? `/support/users/${supportUserId}` : `${basePath}/dashboard/events` }}
      className={className}
    >
      <ul className="flex flex-col gap-1">
        {events.map((event, index) => {
          const details = [event.time, comingUpStatus(event)].filter(Boolean).join(" · ");
          const date = formatShortEventDate(event.eventDate);
          // The next event stands out.
          const next = index === 0;
          return (
            <li key={event.id}>
              <Link
                href={eventHref(event, basePath, Boolean(supportUserId))}
                className="group/card -mx-1 flex items-center gap-3.5 rounded-2xl p-2 transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-focus-ring"
              >
                <span className="relative size-18 shrink-0 overflow-hidden rounded-xl">
                  <EventPicture {...event} small />
                </span>
                <span className="min-w-0 flex-1">
                  {/* The title comes first in what screen readers say, so this line is only drawn. */}
                  <span aria-hidden="true" className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-brand-tertiary">{date}</span>
                    <span
                      className={cx(
                        "whitespace-nowrap",
                        next ? "rounded-full bg-brand-primary px-2 py-0.5 text-brand-secondary" : "text-tertiary",
                      )}
                    >
                      {event.onNow ? "Now" : daysLeftText(daysUntil(event.eventDate, today))}
                    </span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 font-semibold break-words text-primary">{event.title}</span>
                  <span className="sr-only">
                    . {event.onNow ? "Now" : countdownLabel(event.eventDate, today, "personal")}. {date}.{" "}
                  </span>
                  <span className="mt-0.5 block text-sm text-tertiary">{details}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}
