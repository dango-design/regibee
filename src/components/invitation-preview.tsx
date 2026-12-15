"use client";

import { useEffect, useRef, useState } from "react";
import { EventInvitation, InvitationBackdrop, type InvitationEvent, type InvitationRegistry } from "@/components/event-invitation";
import { RsvpForm } from "@/components/rsvp-form";
import { EventComments } from "@/components/event-comments";
import { invitationReplyCta, type GiftExchange } from "@/lib/events";
import { dateIn } from "@/lib/event-updates";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import type { GuestListGroup } from "@/lib/event-guest-list";
import type { InvitationSignup } from "@/lib/invitation-page-types";
import {
  previewAnswer,
  sampleComments,
  sampleGuest,
  sampleGuestList,
  sampleUpdates,
  type PreviewGuest,
} from "@/lib/invitation-samples";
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
  /** The host shows the guests' names only to someone who answered. */
  guestListAfterRsvp?: boolean;
  /** The event's sign-up sheet, as guests see it. */
  signup?: InvitationSignup | null;
  /** The event can have updates from its host, so an example shows where they go. */
  showUpdates?: boolean;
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
  /** Which guest it shows: one who hasn't answered, or one who's going. */
  guest?: PreviewGuest;
  /** The form finished answering by itself ("replying"). */
  onReplied?: () => void;
  /**
   * `opening` going up plays the opening again. `reply` counts the times the
   * form answered by itself ("replying"), so each starts from a new form.
   */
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

const notSaved = async () => ({ error: "This is a preview." });

// The computer preview is drawn at this width, as a laptop's window shows the
// invitation, then shrunk to fit the pane.
const COMPUTER_WIDTH = 1200;

/**
 * Draws its children at a laptop window's width and shrinks them to fit.
 * Tailwind's breakpoints follow the window, not the pane, so this shows the
 * wide layout, with its sizes, even in a pane narrower than a laptop's window.
 *
 * It shrinks with zoom, not a transform, so the cover stays put (sticky) as
 * the pane scrolls, as it does on the page. The background stays outside it:
 * Safari sizes a scene's picture wrong inside a zoomed box.
 */
function ScaledToFit({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const box = outer.current;
    if (!box) return;
    const measure = () => setScale(Math.min(1, box.clientWidth / COMPUTER_WIDTH));
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={outer} className="w-full overflow-clip">
      <div className="mx-auto p-12" style={{ width: COMPUTER_WIDTH, zoom: scale }}>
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
  guestListAfterRsvp = false,
  signup = null,
  showUpdates = false,
  feedRsvps = true,
  feedTimes = true,
  device,
  today: fixedToday,
  highlight = null,
  guest = "new",
  onReplied,
  play = NOT_PLAYED,
}: InvitationPreviewProps) {
  // Worked out in the browser, so the server's HTML and the browser's agree.
  const [today, setToday] = useState<string | null>(fixedToday ?? null);
  useEffect(() => {
    if (!fixedToday) setToday(dateIn(event.time_zone || null));
  }, [fixedToday, event.time_zone]);

  const phone = device === "phone";
  const Frame = phone ? "div" : ScaledToFit;
  const answer = previewAnswer(guest);
  const sam = sampleGuest(answer);
  const reply = { guest: sam, openRsvp: rsvp.openRsvp, askToJoin: rsvp.askToJoin, passed: false, mealTrain: rsvp.mealTrain };

  return (
    // inert: links and buttons in the preview do nothing, and Tab skips them.
    // data-invitation-preview: the reply effect plays only over what shows of it (invitation-motion.tsx).
    <div
      inert
      data-invitation-preview
      className={cx("mx-auto w-full", phone && "max-w-[390px]", highlight && highlight !== "background" && highlight !== "motion" && PART_OUTLINE[highlight])}
    >
      <InvitationBackdrop
        event={event}
        shape={phone ? "tall" : "wide"}
        className={cx(
          // Clip, not hidden, so the background and the cover stay put as the pane scrolls.
          "overflow-clip",
          phone
            ? // A phone's outline around it, except on a phone, which is one already.
              "rounded-2xl px-4 py-6 ring-1 ring-secondary lg:rounded-[2rem] lg:shadow-lg lg:ring-8 lg:ring-gray-900 dark:lg:ring-gray-700"
            : "rounded-2xl border border-secondary",
          highlight === "background" && BACKGROUND_OUTLINE,
        )}
      >
        <Frame>
          <EventInvitation
            stacked={phone}
            preview={play}
            event={{ ...event, title: event.title.trim() || "Your event" }}
            registries={registries}
            exchange={exchange}
            replyCta={invitationReplyCta(reply)}
            today={today}
            signup={signup}
            updates={showUpdates ? sampleUpdates(today ?? "2027-01-01") : []}
            guestList={showGuestList ? sampleGuestList(guestListGroups, { answer, afterRsvp: guestListAfterRsvp }) : null}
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
                    answer,
                    afterRsvp: guestListAfterRsvp,
                  })}
                  postAction={notSaved}
                  deleteAction={notSaved}
                  reactAction={notSaved}
                />
              ) : null
            }
            reply={
              <RsvpForm
                // A new form for each guest, and each time it answers by itself.
                key={guest === "replying" || guest === "replied" ? `reply-${play.reply}` : guest}
                slug="preview"
                token="preview"
                guest={sam}
                onDemoReply={guest === "replying" ? (onReplied ?? (() => {})) : undefined}
                signup={signup}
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
        </Frame>
      </InvitationBackdrop>
    </div>
  );
}
