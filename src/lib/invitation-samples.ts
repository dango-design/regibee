// Sample guests and comments for the invitation designer's preview, on the
// website (src/components/invitation-preview.tsx) and in the phone app
// (mobile/src/components/invitation/invitation-preview.tsx). They follow the
// host's guest list and comment settings as the form holds them, so the
// preview shows what each setting does.
//
// Shared with the phone app (@shared/invitation-samples): only relative imports.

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

/** Who's coming, with sample names, as the host's groups show it. */
export function sampleGuestList(groups?: GuestListGroup[]): InvitationGuestList {
  return invitationGuestList(SAMPLE_GUESTS, { you: null, showNames: true, groups });
}

/** Two sample comments, with sample answers between them when the host shows them. */
export function sampleComments(opts: {
  /** Today's date (YYYY-MM-DD), for the sample times. */
  today: string;
  showGuestList: boolean;
  groups?: GuestListGroup[];
  feedRsvps?: boolean;
  feedTimes?: boolean;
}): InvitationComments {
  const at = (hour: number) => `${opts.today}T${String(hour).padStart(2, "0")}:00:00Z`;
  const answers = shownAnswers(opts.groups ?? DEFAULT_GUEST_LIST_GROUPS);
  const withRsvps = opts.showGuestList && opts.feedRsvps !== false;
  const showTimes = opts.feedTimes !== false;
  const comments = [
    {
      id: "sample-1",
      name: "Maya",
      body: "So excited! I'll bring the lemonade.",
      created_at: at(17),
      fromHost: false,
      mine: false,
      rsvp: opts.showGuestList ? ("yes" as const) : null,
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
    canModerate: false,
  };
}
