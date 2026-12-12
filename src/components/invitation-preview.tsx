"use client";

import { useEffect, useRef, useState } from "react";
import { EventInvitation, InvitationBackdrop, type InvitationEvent, type InvitationRegistry } from "@/components/event-invitation";
import { RsvpForm } from "@/components/rsvp-form";
import { EventComments } from "@/components/event-comments";
import { invitationReplyCta, type GiftExchange } from "@/lib/events";
import { dateIn } from "@/lib/event-updates";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import type { GuestListGroup } from "@/lib/event-guest-list";
import { sampleComments, sampleGuestList } from "@/lib/invitation-samples";
import { cx } from "@/lib/utils/cx";
import type { InvitationPart } from "@/components/invitation-designer";

/** What the RSVP form on the preview asks, from the form's RSVP settings. */
export interface PreviewRsvp {
  openRsvp: boolean;
  askToJoin: boolean;
  maxPartySize: number;
  askKids: boolean;
  questions: RsvpQuestion[];
  /** A meal train: guests say whether they can help, with no party size. */
  mealTrain: boolean;
}

export interface InvitationPreviewProps {
  /** The event as the form has it now, saved or not. */
  event: InvitationEvent;
  registries: InvitationRegistry[];
  exchange: Pick<GiftExchange, "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience"> | null;
  rsvp: PreviewRsvp;
  showGuestList: boolean;
  allowComments: boolean;
  /** Which groups the guest list shows. A new event's when left out. */
  guestListGroups?: GuestListGroup[];
  /** The comments show who answered. */
  feedRsvps?: boolean;
  /** The comments show when each was posted. */
  feedTimes?: boolean;
  /** Phone shows one column at a phone's width. Computer shows the invitation as a wide window does. */
  device: "phone" | "computer";
  /** Today's date (YYYY-MM-DD), for the countdown. Stories pass one; otherwise it's today where the event is. */
  today?: string;
  /** The part the host is changing in the designer, drawn with a dashed outline. */
  highlight?: InvitationPart | null;
  /** Going up plays the opening or the reply effect again. The designer raises them as the host picks. */
  play?: PreviewPlay;
}

export interface PreviewPlay {
  opening: number;
  reply: number;
}

const NOT_PLAYED: PreviewPlay = { opening: 0, reply: 0 };

// The outline on the part the host is changing. EventInvitation marks each
// part with data-invitation-part. Written out in full so Tailwind finds them.
const PART_OUTLINE: Record<Exclude<InvitationPart, "background" | "motion">, string> = {
  cover:
    "[&_[data-invitation-part=cover]]:outline-2 [&_[data-invitation-part=cover]]:outline-offset-4 [&_[data-invitation-part=cover]]:outline-dashed [&_[data-invitation-part=cover]]:outline-brand-500",
  title:
    "[&_[data-invitation-part=title]]:outline-2 [&_[data-invitation-part=title]]:outline-offset-4 [&_[data-invitation-part=title]]:outline-dashed [&_[data-invitation-part=title]]:outline-brand-500 [&_[data-invitation-part=title]]:rounded-md",
  words:
    "[&_[data-invitation-part=words]]:outline-2 [&_[data-invitation-part=words]]:outline-offset-4 [&_[data-invitation-part=words]]:outline-dashed [&_[data-invitation-part=words]]:outline-brand-500 [&_[data-invitation-part=words]]:rounded-md",
  sections:
    "[&_[data-invitation-part=sections]]:outline-2 [&_[data-invitation-part=sections]]:outline-offset-8 [&_[data-invitation-part=sections]]:outline-dashed [&_[data-invitation-part=sections]]:outline-brand-500 [&_[data-invitation-part=sections]]:rounded-lg",
};
const BACKGROUND_OUTLINE = "outline-2 -outline-offset-8 outline-dashed outline-brand-500";

// A guest who hasn't answered yet, so the preview shows the RSVP form as
// most guests first see it.
const SAMPLE_GUEST = { name: "Sam", status: "pending" as const, partySize: 1, note: null };

const notSaved = async () => ({ error: "This is a preview." });

// The computer preview is drawn at this width, as a laptop's window shows the
// invitation, then shrunk to fit the pane.
const COMPUTER_WIDTH = 1200;

/**
 * Draws its children at a laptop window's width and shrinks them to fit.
 * Tailwind's breakpoints follow the window, not the pane, so this shows the
 * wide layout, with its sizes, even in a pane narrower than a laptop's window.
 */
function ScaledToFit({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, height: 0 });
  useEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(1, outer.current.clientWidth / COMPUTER_WIDTH);
      setSize({ scale, height: inner.current.offsetHeight * scale });
    };
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={outer} className="w-full overflow-hidden" style={{ height: size.height || undefined }}>
      <div ref={inner} className="origin-top-left" style={{ width: COMPUTER_WIDTH, transform: `scale(${size.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/**
 * The invitation as guests will see it, drawn from what the event form holds
 * now. It's the real invitation (EventInvitation) with a sample guest, sample
 * names on the guest list and a sample comment. Nothing in it can be clicked.
 */
export function InvitationPreview({
  event,
  registries,
  exchange,
  rsvp,
  showGuestList,
  allowComments,
  guestListGroups,
  feedRsvps = true,
  feedTimes = true,
  device,
  today: fixedToday,
  highlight = null,
  play = NOT_PLAYED,
}: InvitationPreviewProps) {
  // Worked out in the browser, so the server's HTML and the browser's agree.
  const [today, setToday] = useState<string | null>(fixedToday ?? null);
  useEffect(() => {
    if (!fixedToday) setToday(dateIn(event.time_zone || null));
  }, [fixedToday, event.time_zone]);

  const phone = device === "phone";
  const Frame = phone ? "div" : ScaledToFit;
  const reply = { guest: SAMPLE_GUEST, openRsvp: rsvp.openRsvp, askToJoin: rsvp.askToJoin, passed: false, mealTrain: rsvp.mealTrain };

  return (
    // inert: links and buttons in the preview do nothing, and Tab skips them.
    <div
      inert
      className={cx("mx-auto w-full", phone && "max-w-[390px]", highlight && highlight !== "background" && highlight !== "motion" && PART_OUTLINE[highlight])}
    >
      <Frame>
        <InvitationBackdrop
          event={event}
          shape={phone ? "tall" : "wide"}
          className={cx(
            // Clip, not hidden, so a photo behind the invitation stays put as the pane scrolls.
            "overflow-clip",
            phone
              ? // A phone's outline around it, except on a phone, which is one already.
                "rounded-2xl px-4 py-6 ring-1 ring-secondary lg:rounded-[2rem] lg:shadow-lg lg:ring-8 lg:ring-gray-900 dark:lg:ring-gray-700"
              : "rounded-2xl border border-secondary p-12",
            highlight === "background" && BACKGROUND_OUTLINE,
          )}
        >
          <EventInvitation
            stacked={phone}
            preview={play}
            event={{ ...event, title: event.title.trim() || "Your event" }}
            registries={registries}
            exchange={exchange}
            replyCta={invitationReplyCta(reply)}
            today={today}
            guestList={showGuestList ? sampleGuestList(guestListGroups) : null}
            comments={
              allowComments ? (
                <EventComments
                  slug="preview"
                  token={null}
                  timeZone={event.time_zone}
                  wall={sampleComments({
                    today: today ?? "2027-01-01",
                    showGuestList,
                    groups: guestListGroups,
                    feedRsvps,
                    feedTimes,
                  })}
                  postAction={notSaved}
                  deleteAction={notSaved}
                  reactAction={notSaved}
                />
              ) : null
            }
            reply={
              <RsvpForm
                slug="preview"
                token="preview"
                guest={SAMPLE_GUEST}
                openRsvp={rsvp.openRsvp}
                askToJoin={rsvp.askToJoin}
                publicMessage={allowComments}
                maxPartySize={rsvp.maxPartySize}
                askKids={rsvp.askKids}
                exchange={exchange ? { kind: exchange.kind, mailed: exchange.mailed, drawn: Boolean(exchange.drawn_at) } : null}
                passed={false}
                mealTrain={rsvp.mealTrain}
                questions={rsvp.questions}
                rsvpBy={event.rsvp_by}
                submitAction={notSaved}
                saveAnswersAction={notSaved}
              />
            }
          />
        </InvitationBackdrop>
      </Frame>
    </div>
  );
}
