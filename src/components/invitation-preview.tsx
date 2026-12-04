"use client";

import { useEffect, useRef, useState } from "react";
import { EventInvitation, InvitationBackdrop, type InvitationEvent, type InvitationRegistry } from "@/components/event-invitation";
import { RsvpForm } from "@/components/rsvp-form";
import { EventComments } from "@/components/event-comments";
import { invitationReplyCta, type GiftExchange } from "@/lib/events";
import { dateIn } from "@/lib/event-updates";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import type { InvitationGuestList } from "@/lib/event-guest-list";
import { cx } from "@/lib/utils/cx";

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
  /** Phone shows one column at a phone's width. Computer shows the invitation as a wide window does. */
  device: "phone" | "computer";
  /** Today's date (YYYY-MM-DD), for the countdown. Stories pass one; otherwise it's today where the event is. */
  today?: string;
}

// A guest who hasn't answered yet, so the preview shows the RSVP form as
// most guests first see it.
const SAMPLE_GUEST = { name: "Sam", status: "pending" as const, partySize: 1, note: null };

const SAMPLE_GUEST_LIST: InvitationGuestList = {
  goingCount: 4,
  going: [
    { name: "Maya", extra: 1, isYou: false },
    { name: "Jordan", extra: 0, isYou: false },
    { name: "Priya", extra: 0, isYou: false },
  ],
  maybe: [{ name: "Alex", extra: 0, isYou: false }],
  waitlistCount: 0,
};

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
  device,
  today: fixedToday,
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
    <div inert className={cx("mx-auto w-full", phone && "max-w-[390px]")}>
      <Frame>
        <InvitationBackdrop
          event={event}
          className={cx(
            "overflow-hidden",
            phone
              ? // A phone's outline around it, except on a phone, which is one already.
                "rounded-2xl px-4 py-6 ring-1 ring-secondary lg:rounded-[2rem] lg:shadow-lg lg:ring-8 lg:ring-gray-900 dark:lg:ring-gray-700"
              : "rounded-2xl border border-secondary p-12",
          )}
        >
          <EventInvitation
            stacked={phone}
            event={{ ...event, title: event.title.trim() || "Your event" }}
            registries={registries}
            exchange={exchange}
            replyCta={invitationReplyCta(reply)}
            today={today}
            guestList={showGuestList ? SAMPLE_GUEST_LIST : null}
            comments={
              allowComments ? (
                <EventComments
                  slug="preview"
                  token={null}
                  timeZone={event.time_zone}
                  wall={{
                    canPost: true,
                    canModerate: false,
                    comments: [
                      {
                        id: "sample",
                        name: "Maya",
                        body: "So excited! I'll bring the lemonade.",
                        created_at: `${today ?? "2027-01-01"}T17:00:00Z`,
                        fromHost: false,
                        mine: false,
                      },
                    ],
                  }}
                  postAction={notSaved}
                  deleteAction={notSaved}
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
