// The Overview tab of an event's host page: what needs the host, the RSVP
// numbers, the latest replies, and the invitation with its details. Each
// to-do opens the tab where the host does it (src/lib/host-todos.ts). The
// invitation's message and the event's details change in place
// (src/components/event-details-card.tsx).

import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Gift } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EventTabLink } from "@/components/event-tabs";
import { EventDetailsCard, InvitationCardActions, type DetailsEvent } from "@/components/event-details-card";
import { EventInvitationThumb, type ThumbEvent } from "@/components/event-invitation-thumb";
import {
  RSVP_LABELS,
  summarizeRsvps,
  type EventDetails,
  type EventGuest,
  type GiftExchange,
} from "@/lib/events";
import { ACTIVITY_ID } from "@/lib/guest-activity";
import type { EventHostRole } from "@/lib/event-host-roles";
import { hostTodosFor, latestReplies, type HostPlanning } from "@/lib/host-todos";
import { setByHost, setByText } from "@/lib/rsvp-changes";
import { guestPageNoun } from "@/lib/occasions";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { designerHref, editSectionHref } from "@/lib/edit-event-sections";
import type { EventFormHost } from "@/lib/events-page-types";
import type { LinkablePerson } from "@/lib/shown-hosts";
import { cx } from "@/lib/utils/cx";

type OverviewEvent = ThumbEvent & DetailsEvent & Pick<EventDetails, "auto_rsvp_reminder" | "rsvp_reminded_for">;

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "Changed by you · " before the day, for an answer a host set (src/lib/rsvp-changes.ts). */
function setBy(guest: EventGuest): string {
  const change = setByHost(guest);
  return change ? `${setByText(change)} · ` : "";
}

/** The day a guest replied, in the event's own time zone, so the server and the browser agree. */
function replyDay(iso: string, timeZone: string | null): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: timeZone ?? "UTC" });
}

export function EventOverview({
  event,
  guests,
  requests,
  capacity,
  spotsLeft,
  editPath,
  publicPath,
  hasGiftsTab,
  needsGifts,
  drawStale,
  planning = null,
  viewOnly,
  role,
  signupStarter,
  readyPlan,
  hostChoices,
  linkable,
  registries = [],
  exchange = null,
  mealTrain = false,
  today,
}: {
  event: OverviewEvent;
  guests: EventGuest[];
  requests: EventGuest[];
  capacity: number | null;
  spotsLeft: number | null;
  editPath: string;
  publicPath: string;
  /** The event has a Gifts tab. Without one, the Overview offers to add gifts. */
  hasGiftsTab: boolean;
  /** The occasion usually has gifts and none were added. */
  needsGifts: boolean;
  drawStale: boolean;
  /** For the viewer's own to-dos on the Planning tab (hostPlanning). Null while a host hides it, and in the demo. */
  planning?: HostPlanning | null;
  /** A co-host who can't edit the event: nothing that leads to a change of it. */
  viewOnly: boolean;
  /** The viewer's role, for which to-dos are theirs (hostTodosFor). */
  role: EventHostRole;
  /** "Add a sign-up sheet", for an event without one. */
  signupStarter?: ReactNode;
  /** The card for a ready-made plan, for an event that has one and hasn't started a plan. */
  readyPlan?: ReactNode;
  /** The event's hosts, for its "Hosted by" line. Without them, as in the demo, it's a text box. */
  hostChoices?: Omit<EventFormHost, "path">[];
  /** Who else a name on that line can link to. */
  linkable?: LinkablePerson[];
  /** For the picture of the invitation. */
  registries?: { title: string; slug: string; honoree: string | null }[];
  exchange?: GiftExchange | null;
  mealTrain?: boolean;
  /** Stories pass a fixed date, for the invitation's countdown and the to-dos. */
  today?: string;
}) {
  const noun = guestPageNoun(event.event_type);
  const summary = summarizeRsvps(guests);
  const todos = hostTodosFor(role, {
    event,
    guests,
    requests,
    needsGifts,
    drawStale,
    planning,
    now: today ? Date.parse(`${today}T12:00:00Z`) : undefined,
  });
  const replies = latestReplies(guests);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        {todos.length > 0 && (
          <Card className="gap-0 py-0">
            <h2 className="px-5 pt-4 pb-2 font-display text-lg font-semibold text-primary">Needs you</h2>
            <ul>
              {todos.map((todo) => (
                <li key={todo.id} className="border-t border-secondary first:border-t-0">
                  <EventTabLink
                    tab={todo.tab}
                    planPart={todo.planPart}
                    className="flex min-h-13 items-center gap-3 px-5 py-3 text-primary outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand-solid" />
                    <span className="flex-1">{todo.text}</span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
                  </EventTabLink>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* With no guests there are no replies to read yet, so the plan comes first. */}
        {summary.guests === 0 && readyPlan}

        <Card className={cx("gap-0 py-0", summary.guests > 0 && "clickable-card")}>
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-primary">RSVPs</h2>
              {summary.guests > 0 && (
                <EventTabLink tab="guests" className={CARD_LINK}>
                  See all guests
                </EventTabLink>
              )}
            </div>
            {summary.guests === 0 ? (
              <p className="text-sm text-tertiary">No guests yet. Replies show here.</p>
            ) : (
              <>
                <div>
                  <p className="font-display text-3xl font-bold text-primary">
                    {summary.attending === 1 ? "1 person going" : `${summary.attending} people going`}
                  </p>
                  <p className="mt-1 text-sm text-tertiary">
                    {[
                      capacity ? (spotsLeft === 0 ? "Full" : `${spotsLeft} of ${capacity} spots left`) : null,
                      event.rsvp_by ? `Reply by ${shortDate(event.rsvp_by)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || `${summary.invited} of ${summary.guests} invited`}
                  </p>
                </div>
                <RsvpBar summary={summary} />
                <ul className="flex flex-wrap gap-2 text-sm">
                  <Count status="yes" label={`${summary.attending} going`} />
                  <Count status="maybe" label={`${summary.maybe} maybe`} />
                  <Count status="no" label={`${summary.no} can't go`} />
                  <Count status="pending" label={`${summary.pending} no reply`} />
                  {summary.waitlist > 0 && <Count status="waitlist" label={`${summary.waitlist} waiting`} />}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        {summary.guests > 0 && readyPlan}

        {replies.length > 0 && (
          <Card className="clickable-card gap-0 py-0">
            <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
              <h2 className="font-display text-lg font-semibold text-primary">Latest replies</h2>
              <EventTabLink tab="guests" part={ACTIVITY_ID} className={CARD_LINK}>
                See all activity
              </EventTabLink>
            </div>
            <ul>
              {replies.map((guest) => (
                <li key={guest.id} className="flex gap-3 border-t border-secondary px-5 py-3 first:border-t-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium text-primary">{guest.name}</span>
                      <span
                        className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}
                      >
                        {RSVP_LABELS[guest.rsvp_status]}
                        {guest.rsvp_status !== "no" && guest.party_size > 1 ? ` · ${guest.party_size}` : ""}
                      </span>
                    </div>
                    {guest.rsvp_note && <p className="mt-1 line-clamp-2 text-sm text-secondary">{guest.rsvp_note}</p>}
                  </div>
                  <span className="shrink-0 text-sm text-tertiary">
                    {/* Not the guest's own reply. */}
                    {setBy(guest)}
                    {replyDay(guest.responded_at as string, event.time_zone)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Card className="gap-0 overflow-hidden py-0">
          <EventInvitationThumb
            event={event}
            registries={registries}
            exchange={exchange}
            mealTrain={mealTrain}
            href={publicPath}
            label={`Open the ${noun}`}
            today={today}
            // A photo on the invitation is sized by this height, so a shorter one shrinks it.
            className="h-[40rem]"
          />
          <InvitationCardActions
            message={event.message}
            designHref={viewOnly ? null : designerHref(editPath, "overview")}
            previewHref={publicPath}
          />
        </Card>

        <EventDetailsCard event={event} hosts={hostChoices} linkable={linkable} mealTrain={mealTrain} />

        {!viewOnly && (!hasGiftsTab || signupStarter) && (
          <div className="flex flex-col items-start gap-2">
            {!viewOnly && !hasGiftsTab && (
              <Link
                href={editSectionHref(editPath, "gifts", "overview")}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
              >
                <Gift aria-hidden="true" className="size-4" />
                Add a gift list or note
              </Link>
            )}
            {signupStarter}
          </div>
        )}
      </aside>
    </div>
  );
}

/** A link at the top of a card that a click anywhere on the card follows (clickable-card). */
const CARD_LINK = "card-link text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11";

function Count({ status, label }: { status: keyof typeof RSVP_STATUS_STYLES; label: string }) {
  return <li className={cx("rounded-full px-2.5 py-0.5 font-medium", RSVP_STATUS_STYLES[status])}>{label}</li>;
}

/** Guests by their answer, as one bar. */
function RsvpBar({ summary }: { summary: ReturnType<typeof summarizeRsvps> }) {
  const parts = [
    { value: summary.yes, className: "bg-mint-500" },
    { value: summary.waitlist, className: "bg-sunshine-200 dark:bg-sunshine-400/40" },
    { value: summary.maybe, className: "bg-sunshine-400" },
    { value: summary.no, className: "bg-quaternary" },
    { value: summary.pending, className: "bg-brand-secondary" },
  ].filter((part) => part.value > 0);
  return (
    <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
      {parts.map((part, index) => (
        <span key={index} className={part.className} style={{ flexGrow: part.value }} />
      ))}
    </div>
  );
}
