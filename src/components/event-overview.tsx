// The Overview tab of an event's host page: what needs the host, the RSVP
// numbers, the latest replies, and the invitation with its details. Each
// to-do opens the tab where the host does it (src/lib/host-todos.ts).

import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, ChevronRight, ExternalLink, Gift, MapPin, Paintbrush, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EventTabLink } from "@/components/event-tabs";
import { eventPaint } from "@/components/event-host-band";
import { SmallScene } from "@/components/invitation-design-field";
import { titleFontStyle } from "@/app/invitation-fonts";
import { RSVP_LABELS, eventTypeLabel, formatEventDate, summarizeRsvps, type EventDetails, type EventGuest } from "@/lib/events";
import { joinMode, joinModeText, videoHost } from "@/lib/event-rsvp-rules";
import { hostTodos, latestReplies } from "@/lib/host-todos";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { eventDesign, invitationScene, photoPlacement } from "@/lib/event-design";
import { SCENE_INK, SCENE_WASH, bandShapeClass, sceneInkVars } from "@/lib/invitation-style";
import { designerHref, editSectionHref } from "@/lib/edit-event-sections";
import { cx } from "@/lib/utils/cx";

type OverviewEvent = Pick<
  EventDetails,
  | "event_type"
  | "title"
  | "event_date"
  | "location_name"
  | "location_address"
  | "image_url"
  | "rsvp_by"
  | "open_rsvp"
  | "ask_to_join"
  | "hide_address"
  | "show_guest_list"
  | "close_at_rsvp_by"
  | "video_url"
  | "time_zone"
  | "theme_color"
  | "header_pattern"
  | "title_font"
  | "design"
>;

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The day a guest replied, in the event's own time zone, so the server and the browser agree. */
function replyDay(iso: string, timeZone: string | null): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: timeZone ?? "UTC" });
}

export function EventOverview({
  event,
  time,
  guests,
  requests,
  capacity,
  spotsLeft,
  editPath,
  publicPath,
  hasGiftsTab,
  needsGifts,
  drawStale,
  viewOnly,
  signupStarter,
}: {
  event: OverviewEvent;
  time: string | null;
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
  /** A co-host who can only view: no to-dos, and nothing that leads to a change. */
  viewOnly: boolean;
  /** "Add a sign-up sheet", for an event without one. */
  signupStarter?: ReactNode;
}) {
  const summary = summarizeRsvps(guests);
  const todos = viewOnly ? [] : hostTodos({ guests, requests, needsGifts, drawStale });
  const replies = latestReplies(guests);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        {todos.length > 0 && (
          <Card className="gap-0 py-0">
            <h2 className="px-5 pt-4 pb-2 font-display text-lg font-semibold text-primary">Needs you</h2>
            <ul>
              {todos.map((todo) => (
                <li key={todo.id} className="border-t border-secondary first:border-t-0">
                  <EventTabLink
                    tab={todo.tab}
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

        <Card className="gap-0 py-0">
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-primary">RSVPs</h2>
              {summary.guests > 0 && (
                <EventTabLink tab="guests" className="text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11">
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
                    {summary.attending === 1 ? "1 person coming" : `${summary.attending} people coming`}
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
                  <Count status="yes" label={`${summary.yes} going`} />
                  <Count status="maybe" label={`${summary.maybe} maybe`} />
                  <Count status="no" label={`${summary.no} can't go`} />
                  <Count status="pending" label={`${summary.pending} no reply`} />
                  {summary.waitlist > 0 && <Count status="waitlist" label={`${summary.waitlist} waiting`} />}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        {replies.length > 0 && (
          <Card className="gap-0 py-0">
            <h2 className="px-5 pt-4 pb-2 font-display text-lg font-semibold text-primary">Latest replies</h2>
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
          <MiniInvitation event={event} />
          <CardContent className="flex gap-2 p-3">
            {!viewOnly && (
              <Button variant="outline" size="sm" asChild className="flex-1">
                <Link href={designerHref(editPath)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Paintbrush aria-hidden="true" className="size-4 shrink-0" />
                    Change design
                  </span>
                </Link>
              </Button>
            )}
            <Button variant="outline" size="sm" asChild className="flex-1">
              <a href={publicPath} target="_blank" rel="noopener noreferrer">
                <span className="inline-flex items-center gap-1.5">
                  <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                  Preview
                </span>
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="py-0">
          <CardContent className="flex flex-col gap-3 p-4 text-sm">
            <ul className="flex flex-col gap-2 text-secondary">
              <li className="flex gap-2">
                <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-quaternary" />
                <span>{event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "No date yet"}</span>
              </li>
              {(event.location_name || event.location_address) && (
                <li className="flex gap-2">
                  <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-quaternary" />
                  <span>
                    {event.location_name}
                    {event.location_name && event.location_address && <br />}
                    {event.location_address && <span className="whitespace-pre-line text-tertiary">{event.location_address}</span>}
                  </span>
                </li>
              )}
              {event.video_url && (
                <li className="flex gap-2">
                  <Video aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-quaternary" />
                  <span>Join on {videoHost(event.video_url)}</span>
                </li>
              )}
            </ul>
            <ul className="flex flex-col gap-1 border-t border-secondary pt-3 text-tertiary">
              <li>{joinModeText(joinMode(event))}</li>
              {event.hide_address && <li>Only guests see the address and video link.</li>}
              {event.show_guest_list && <li>Guests see the guest list.</li>}
              {event.close_at_rsvp_by && event.rsvp_by && <li>RSVPs close after {formatEventDate(event.rsvp_by)}.</li>}
            </ul>
          </CardContent>
        </Card>

        {!viewOnly && (!hasGiftsTab || signupStarter) && (
          <div className="flex flex-col items-start gap-2">
            {!hasGiftsTab && (
              <Link
                href={editSectionHref(editPath, "gifts")}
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

/**
 * The invitation in small: the photo, the scene with what's on it, or the
 * cover on its own.
 */
function MiniInvitation({ event }: { event: OverviewEvent }) {
  const design = eventDesign(event.design);
  const placement = photoPlacement(design, event.image_url);
  const scene = invitationScene(design, event.image_url);
  if (placement === "behind" || (placement === "top" && !scene)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
      <img src={event.image_url!} alt={`${event.title} invitation`} className="block h-auto w-full" />
    );
  }
  if (!scene) return <MiniCover event={event} className="min-h-44" />;
  const noCard = design.cover === "none";
  if (noCard && !placement) return <SmallScene scene={scene} title={event.title} font={event.title_font ?? undefined} textClass="text-2xl" />;
  return (
    <div className="relative flex min-h-50 items-center justify-center overflow-hidden p-6">
      <SmallScene scene={scene} className="absolute! inset-0 aspect-auto!" />
      {placement === "top" ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
        <img
          src={event.image_url!}
          alt={`${event.title} invitation`}
          className="relative block h-auto max-h-56 w-auto max-w-full rounded-xl shadow-lg"
        />
      ) : noCard ? (
        <div className={cx("relative isolate mb-6 flex flex-col items-center gap-1 text-center", SCENE_INK)} style={sceneInkVars(scene)}>
          <div aria-hidden="true" className={SCENE_WASH} />
          <MiniPhoto src={event.image_url!} />
          <MiniTitle event={event} />
        </div>
      ) : (
        <MiniCover
          event={event}
          className={cx("w-full max-w-60 shadow-lg", bandShapeClass(design.shape), design.shape === "arch" && "pt-14")}
        />
      )}
    </div>
  );
}

/** The cover in its color and pattern, with the host's photo when it's in a frame. */
function MiniCover({ event, className }: { event: OverviewEvent; className: string }) {
  const paint = eventPaint(event);
  return (
    <div
      className={cx("relative flex flex-col items-center justify-center gap-1 overflow-hidden px-4 py-8 text-center", paint.className, className)}
      style={paint.style}
    >
      {paint.pattern}
      {event.image_url ? (
        <MiniPhoto src={event.image_url} />
      ) : (
        <p className={cx("relative text-xs font-semibold tracking-wide uppercase", paint.ink)}>{eventTypeLabel(event.event_type)}</p>
      )}
      <MiniTitle event={event} className="text-primary" />
    </div>
  );
}

function MiniTitle({ event, className }: { event: OverviewEvent; className?: string }) {
  return (
    <p
      className={cx("relative max-w-full font-display text-2xl leading-tight font-bold text-balance break-words", className)}
      style={titleFontStyle(event.title_font)}
    >
      {event.title}
    </p>
  );
}

/** The photo in a circle, as it sits in a frame on the invitation. */
function MiniPhoto({ src }: { src: string }) {
  return (
    <span className="relative mb-1 rounded-full bg-primary p-1 shadow-md">
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage */}
      <img src={src} alt="" className="block size-16 rounded-full object-cover" />
    </span>
  );
}
