// The invitation as guests will see it, drawn from what the event form holds
// now, saved or not: the invitation screen's own pieces (InvitationBody) with
// a sample guest, Sam, sample names on the guest list and sample comments
// (src/lib/invitation-samples.ts).
// Nothing in it can be tapped. The website's InvitationPreview
// (src/components/invitation-preview.tsx) shows the same.

import type { RefObject } from "react";
import { View } from "react-native";

import { exchangeKind, type GiftExchange } from "@shared/events";
import type { GuestListGroup } from "@shared/event-guest-list";
import { sampleComments, sampleGuestList } from "@shared/invitation-samples";
import type { InvitationEvent, InvitationPageData, InvitationRegistry } from "@shared/invitation-page-types";
import type { RsvpQuestion } from "@shared/rsvp-questions";

import { InvitationBody, InvitationEffects, PictureBehind, useInvitationBackdrop } from "@/components/invitation/invitation-body";
import { DashedOutline, PartHighlightProvider, type InvitationPart } from "@/components/invitation/part-outline";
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

export interface PreviewPlay {
  opening: number;
  reply: number;
  /** The last reply effect that played, so one picked while the preview was away plays when it's back. */
  replyShown?: RefObject<number>;
}

const NOT_PLAYED: PreviewPlay = { opening: 0, reply: 0 };

/** About a phone's height, so a scene shows the size it does on the invitation's screen. */
const SCENE_HEIGHT = 720;

// A guest who hasn't answered yet, so the preview shows the RSVP form as
// most guests first see it.
const SAMPLE_GUEST = { name: "Sam", status: "pending" as const, partySize: 1, note: null };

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
  today,
  highlight = null,
  play = NOT_PLAYED,
}: {
  /** The event as the form has it now. */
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
  /** Today's date (YYYY-MM-DD) where the event is, for the countdown and the comment's date. */
  today: string;
  /** The part the host is changing in the designer, drawn with a dashed outline (part-outline.tsx). */
  highlight?: InvitationPart | null;
  /** Going up plays the opening or the reply effect again. The designer raises them as the host picks. */
  play?: PreviewPlay;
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
      publicMessage: allowComments,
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
    guestList: showGuestList ? sampleGuestList(guestListGroups) : null,
    comments: allowComments
      ? sampleComments({ today, showGuestList, groups: guestListGroups, feedRsvps, feedTimes })
      : null,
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
      <PictureBehind page={page} maxHeight={SCENE_HEIGHT} />
      <InvitationEffects page={page} demo={play.reply} demoShown={play.replyShown}>
        <PartHighlightProvider part={highlight}>
          <InvitationBody page={page} today={today} onReply={() => {}} onNewToken={() => {}} preview={play.opening} />
        </PartHighlightProvider>
      </InvitationEffects>
      {/* The background is the page behind the invitation: outlined just inside its edge. */}
      {highlight === "background" ? <DashedOutline offset={-8} cornerRadius={radius.md} /> : null}
    </View>
  );
}
