// Sample guests and comments for the invitation designer's preview, on the
// website (src/components/invitation-preview.tsx) and in the phone app
// (mobile/src/components/invitation/invitation-preview.tsx). They follow the
// host's guest list and comment settings as the form holds them, so the
// preview shows what each setting does.
//
// Shared with the phone app (@shared/invitation-samples): only relative imports.

import type { InvitationUpdate } from "./event-updates";
import {
  buildFeed,
  DEFAULT_GUEST_LIST_GROUPS,
  invitationGuestList,
  shownAnswers,
  type GuestListGroup,
  type InvitationComments,
  type InvitationGuestList,
} from "./event-guest-list";

const SAMPLE_GUESTS = [
  { id: "maya", name: "Maya", rsvp_status: "yes", party_size: 2 },
  { id: "jordan", name: "Jordan", rsvp_status: "yes", party_size: 1 },
  { id: "priya", name: "Priya", rsvp_status: "yes", party_size: 1 },
  { id: "alex", name: "Alex", rsvp_status: "maybe", party_size: 1 },
  { id: "chris", name: "Chris", rsvp_status: "no", party_size: 0 },
  { id: "sam", name: "Sam", rsvp_status: "pending", party_size: 1, invited_at: "2027-01-01T00:00:00Z" },
  { id: "dana", name: "Dana", rsvp_status: "pending", party_size: 1, invited_at: "2027-01-01T00:00:00Z" },
];

/** Who the preview is drawn for: Sam before answering, or after saying they're going. */
export type SampleAnswer = "pending" | "yes";

/**
 * Which guest the preview shows. "new" hasn't answered, and "going" said
 * they're going. "replying" is the form answering Going by itself, to show
 * the host's reply effect, and "replied" is right after it.
 */
export type PreviewGuest = "new" | "replying" | "replied" | "going";

/** The preview's switch. The two in between count as Going (previewGuestChoice). */
export const PREVIEW_GUESTS: { value: "new" | "going"; label: string }[] = [
  { value: "new", label: "Hasn't replied" },
  { value: "going", label: "Going" },
];

export function previewGuestChoice(guest: PreviewGuest): "new" | "going" {
  return guest === "new" ? "new" : "going";
}

/** Sam's answer for each. While the form is answering, it isn't sent yet. */
export function previewAnswer(guest: PreviewGuest): SampleAnswer {
  return guest === "new" || guest === "replying" ? "pending" : "yes";
}

/** Sam, the guest whose invitation the preview shows. Going, Sam is in the gift exchange too, if there is one. */
export function sampleGuest(answer: SampleAnswer) {
  return { name: "Sam", status: answer, partySize: 1, note: null, inExchange: answer === "yes" };
}

/**
 * Who's coming, with sample names, as the host's groups show it to Sam.
 * `afterRsvp` is the host waiting for a guest's answer before showing names.
 */
export function sampleGuestList(
  groups?: GuestListGroup[],
  { answer = "pending", afterRsvp = false }: { answer?: SampleAnswer; afterRsvp?: boolean } = {},
): InvitationGuestList {
  const guests = SAMPLE_GUESTS.map((guest) => (guest.id === "sam" ? { ...guest, rsvp_status: answer } : guest));
  return invitationGuestList(guests, { you: "sam", showNames: !afterRsvp || answer !== "pending", groups, afterRsvp });
}

/**
 * Stands in for the host's updates, so the preview shows where they go. It
 * says it's an example, since the host hasn't sent it.
 */
export function sampleUpdates(today: string): InvitationUpdate[] {
  return [
    {
      id: "sample-update",
      kind: "message",
      subject: "An example update",
      body: "Messages you send your guests show here.",
      created_at: `${today}T12:00:00Z`,
    },
  ];
}

/** Two sample comments, with sample answers between them when the host shows them. */
export function sampleComments(opts: {
  /** Today's date (YYYY-MM-DD), for the sample times. */
  today: string;
  showGuestList: boolean;
  groups?: GuestListGroup[];
  feedRsvps?: boolean;
  feedTimes?: boolean;
  /** Sam's answer, and whether the host waits for it before showing who answered. */
  answer?: SampleAnswer;
  afterRsvp?: boolean;
}): InvitationComments {
  const at = (hour: number) => `${opts.today}T${String(hour).padStart(2, "0")}:00:00Z`;
  const answers = shownAnswers(opts.groups ?? DEFAULT_GUEST_LIST_GROUPS);
  const going = opts.answer === "yes";
  const seesNames = opts.showGuestList && (going || !opts.afterRsvp);
  const withRsvps = seesNames && opts.feedRsvps !== false;
  const showTimes = opts.feedTimes !== false;
  const comments = [
    {
      id: "sample-1",
      name: "Maya",
      body: "So excited! I'll bring the lemonade.",
      created_at: at(17),
      fromHost: false,
      mine: false,
      rsvp: seesNames ? ("yes" as const) : null,
      reactions: [
        { emoji: "❤️" as const, count: 2, mine: false, names: ["Priya", "Jordan"] },
        { emoji: "🎉" as const, count: 1, mine: false, names: ["Alex"] },
      ],
    },
    {
      id: "sample-2",
      name: "Jordan",
      body: "Anyone want to carpool from downtown?",
      created_at: at(12),
      fromHost: false,
      mine: false,
    },
  ];
  const rsvps = withRsvps
    ? (
        [
          ...(going ? [{ name: "Sam", status: "yes", isYou: true, at: at(18) } as const] : []),
          { name: "Priya", status: "yes", isYou: false, at: at(16) },
          { name: "Alex", status: "maybe", isYou: false, at: at(15) },
          { name: "Chris", status: "no", isYou: false, at: at(14) },
          { name: "Jordan", status: "yes", isYou: false, at: at(11) },
        ] as const
      ).filter((r) => answers.includes(r.status))
    : [];
  return {
    comments: showTimes ? comments : comments.map((c) => ({ ...c, created_at: null })),
    feed: buildFeed(comments, [...rsvps], { showTimes }),
    showTimes,
    canPost: true,
    canReact: true,
    canReply: true,
    canModerate: false,
  };
}
