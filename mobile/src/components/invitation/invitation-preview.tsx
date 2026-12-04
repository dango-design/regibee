// The invitation as guests will see it, drawn from what the event form holds
// now, saved or not: the invitation screen's own pieces (InvitationBody) with
// a sample guest, Sam, sample names on the guest list and a sample comment.
// Nothing in it can be tapped. The website's InvitationPreview
// (src/components/invitation-preview.tsx) shows the same.

import { View } from "react-native";

import { exchangeKind, type GiftExchange } from "@shared/events";
import type { InvitationComments, InvitationGuestList } from "@shared/event-guest-list";
import type { InvitationEvent, InvitationPageData, InvitationRegistry } from "@shared/invitation-page-types";
import type { RsvpQuestion } from "@shared/rsvp-questions";

import { InvitationBody, useInvitationBackdrop } from "@/components/invitation/invitation-body";
import { radius, spacing, useTheme } from "@/lib/theme";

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

function sampleComments(today: string): InvitationComments {
  return {
    canPost: true,
    canModerate: false,
    comments: [
      {
        id: "sample",
        name: "Maya",
        body: "So excited! I'll bring the lemonade.",
        created_at: `${today}T17:00:00Z`,
        fromHost: false,
        mine: false,
      },
    ],
  };
}

export function InvitationPreview({
  event,
  registries,
  exchange,
  rsvp,
  showGuestList,
  allowComments,
  today,
}: {
  /** The event as the form has it now. */
  event: InvitationEvent;
  registries: InvitationRegistry[];
  exchange: Pick<GiftExchange, "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience"> | null;
  rsvp: PreviewRsvp;
  showGuestList: boolean;
  allowComments: boolean;
  /** Today's date (YYYY-MM-DD) where the event is, for the countdown and the comment's date. */
  today: string;
}) {
  const theme = useTheme();
  const page: InvitationPageData = {
    slug: "preview",
    event: { ...event, title: event.title.trim() || "Your event" },
    registries,
    exchange,
    wishLists: exchange?.kind === "everyone" ? { lists: [], waitingCount: 0 } : null,
    // The sample guest's own link, so the preview shows what a guest sees on theirs.
    guestToken: "preview",
    staleToken: false,
    calendar: null,
    signup: null,
    // A meal train keeps its drop-off address until a guest signs up.
    addressHidden: rsvp.mealTrain,
    updates: [],
    santa: null,
    rsvp: {
      guest: SAMPLE_GUEST,
      openRsvp: rsvp.openRsvp,
      askToJoin: rsvp.askToJoin,
      maxPartySize: rsvp.maxPartySize,
      askKids: rsvp.askKids,
      exchange: exchange
        ? { kind: exchangeKind(exchange), mailed: exchange.mailed, drawn: Boolean(exchange.drawn_at), addresses: exchange.address_audience }
        : null,
      wishlist: null,
      passed: false,
      signup: null,
      mealTrain: rsvp.mealTrain,
      questions: rsvp.questions,
    },
    groupGifts: [],
    guestList: showGuestList ? SAMPLE_GUEST_LIST : null,
    comments: allowComments ? sampleComments(today) : null,
  };
  const backdrop = useInvitationBackdrop(page);

  return (
    // pointerEvents: nothing in the preview can be tapped.
    <View
      pointerEvents="none"
      style={{
        gap: spacing.xl,
        padding: spacing.lg,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: backdrop ?? theme.background,
        overflow: "hidden",
      }}
    >
      <InvitationBody page={page} today={today} onReply={() => {}} onNewToken={() => {}} />
    </View>
  );
}
