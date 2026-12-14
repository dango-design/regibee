"use client";

// The invitation on the Overview tab of an event's host page: the top of what
// guests open on a phone, with the scene, the name, when and where, and the
// host's message. It's the real invitation (InvitationPreview), drawn in a
// window of its own so its text and headings stay out of the host's page.

import { InvitationPreview } from "@/components/invitation-preview";
import { PreviewWindow } from "@/components/preview-window";
import type { InvitationEvent, InvitationRegistry } from "@/lib/invitation-page-types";
import type { EventDetails, GiftExchange } from "@/lib/events";
import { joinMode } from "@/lib/event-rsvp-rules";
import { storedQuestions } from "@/lib/rsvp-questions";
import { cx } from "@/lib/utils/cx";

export type ThumbEvent = InvitationEvent &
  Pick<EventDetails, "open_rsvp" | "ask_to_join" | "max_party_size" | "ask_kids"> & { rsvp_questions?: unknown };

export function EventInvitationThumb({
  event,
  registries,
  exchange,
  mealTrain,
  href,
  label,
  today,
  className,
}: {
  event: ThumbEvent;
  registries: Pick<InvitationRegistry, "title" | "slug" | "honoree">[];
  exchange: GiftExchange | null;
  /** A meal train's address waits until a guest signs up, so the invitation doesn't show it. */
  mealTrain: boolean;
  /** The invitation itself, which a click opens in a new tab. */
  href: string;
  /** "Preview the invitation" */
  label: string;
  /** Stories pass a fixed date, for the countdown. */
  today?: string;
  className?: string;
}) {
  const shown: InvitationEvent = mealTrain
    ? { ...event, location_name: null, location_address: null, location_place_id: null, video_url: null }
    : event;
  return (
    <div className={cx("group/thumb relative overflow-hidden bg-secondary", className)}>
      <PreviewWindow width={390} title="Invitation" className="size-full">
        {/* The edges and corners are the card's, not the preview's. */}
        <div className="[&>div>.ring-secondary]:rounded-none [&>div>.ring-secondary]:ring-0">
          <InvitationPreview
            device="phone"
            event={shown}
            registries={registries}
            exchange={exchange}
            rsvp={{
              openRsvp: event.open_rsvp,
              askToJoin: joinMode(event) === "ask",
              maxPartySize: event.max_party_size,
              askKids: event.ask_kids,
              questions: storedQuestions(event.rsvp_questions),
              mealTrain,
            }}
            // Both would be made-up people beside the event's real numbers.
            showGuestList={false}
            allowComments={false}
            today={today}
          />
        </div>
      </PreviewWindow>
      {/* Over the window, so a scroll moves the page, not the invitation in it. */}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        className="absolute inset-0 outline-focus-ring transition hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-2"
      />
    </div>
  );
}
