import Link from "next/link";
import { EventPicture } from "@/components/event-picture";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DashboardRsvpRequest } from "@/lib/dashboard-page-types";
import { formatShortEventDate } from "@/lib/events";
import { RSVP_REQUESTS_SHOWN } from "@/lib/home-feed";
import { countdownLabel } from "@/lib/occasions";

/**
 * The invitations the user hasn't answered, first in "Needs you" on Home. Each
 * shows the invitation's picture and an RSVP button. A click anywhere on the
 * card opens the invitation on the user's own guest link, where they reply.
 * The Events tab has the rest when there are more than a few. The phone app's
 * are in mobile/src/components/home/rsvp-requests.tsx.
 *
 * On the support team's copy, a card opens the event's support page and has no
 * RSVP button, so nobody opens someone's guest link as them.
 */
export function RsvpRequests({
  requests,
  today,
  basePath = "",
  supportUserId,
}: {
  requests: DashboardRsvpRequest[];
  /** YYYY-MM-DD. Passed in so stories get a fixed countdown. */
  today: string;
  basePath?: string;
  supportUserId?: string;
}) {
  if (requests.length === 0) return null;
  const shown = requests.slice(0, RSVP_REQUESTS_SHOWN);
  return (
    <>
      {shown.map((request) => {
        const href = supportUserId
          ? `/support/events/${request.id}`
          : `${basePath}/e/${request.slug}?g=${encodeURIComponent(request.guestToken)}`;
        const when = request.eventDate
          ? [formatShortEventDate(request.eventDate), request.time].filter(Boolean).join(" · ")
          : "No date yet";
        return (
          <Card
            key={request.id}
            className="group/card clickable-card flex-row flex-wrap items-center gap-x-4 gap-y-3 overflow-hidden p-4 sm:flex-nowrap sm:gap-x-5 sm:p-0 sm:pr-5"
          >
            {/* A small square on a phone. On a wider screen it fills the card's left side. */}
            <div className="relative size-20 shrink-0 overflow-hidden rounded-xl sm:h-auto sm:min-h-32 sm:w-48 sm:self-stretch sm:rounded-none">
              <EventPicture {...request} small />
            </div>
            <div className="min-w-0 flex-1 sm:py-4">
              {request.eventDate && (
                <p className="text-xs font-semibold text-brand-tertiary">
                  {request.onNow ? "Now" : countdownLabel(request.eventDate, today, "personal")}
                </p>
              )}
              <h3 className="mt-0.5 line-clamp-2 text-lg leading-snug font-semibold break-words text-primary">
                <Link href={href} className="card-link">
                  {request.title}
                </Link>
              </h3>
              <p className="mt-0.5 text-sm text-secondary">{when}</p>
              {request.hostedBy && <p className="text-sm text-tertiary">Hosted by {request.hostedBy}</p>}
              {request.replyBy && <p className="text-sm text-tertiary">Reply by {formatShortEventDate(request.replyBy)}</p>}
            </div>
            {!supportUserId && (
              <Button className="card-action w-full sm:w-auto sm:min-w-28" asChild>
                <Link href={href} aria-label={`RSVP to ${request.title}`}>
                  RSVP
                </Link>
              </Button>
            )}
          </Card>
        );
      })}
      {requests.length > shown.length && (
        <Link
          href={supportUserId ? `/support/users/${supportUserId}` : `${basePath}/dashboard/events`}
          className="self-start px-1 text-sm font-semibold text-brand-tertiary hover:underline"
        >
          See all {requests.length} invitations
        </Link>
      )}
    </>
  );
}
