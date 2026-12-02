import type { Meta, StoryObj } from "@storybook/react";
import type { EventPageData } from "@/lib/events-page-types";
import { guestForHost } from "@/lib/events";
import { sampleEvent, sampleGuests } from "@/lib/event-sample-data";
import { EventManageView } from "./event-manage-view";

// An event's page for its hosts (/dashboard/events/<id>). The data is made
// up. The support team's copy is under Pages/Support.

const meta: Meta<typeof EventManageView> = {
  title: "Pages/Event host page",
  component: EventManageView,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EventManageView>;

const OWNER_ID = "00000000-0000-4000-8000-000000000001";
const VENUE_ID = "00000000-0000-4000-8000-000000000009";

const page = {
  event: { ...sampleEvent, owner_id: OWNER_ID, created_at: "2026-01-20T17:00:00Z" },
  isOwner: false,
  role: "view",
  viewerId: VENUE_ID,
  replyToEmail: "venue@example.com",
  // A co-host who can only view gets no RSVP links or phone numbers.
  guests: sampleGuests.map((g) => ({ ...guestForHost(g), token: "", phone: null })),
  registries: [{ id: "list-1", slug: "remi-max-s-baby-registry-k7m2p9qx4tab", title: "Remi & Max's Baby Registry", honoree: null }],
  exchange: null,
  exchangeStatus: null,
  exclusions: [],
  hosts: [
    { userId: OWNER_ID, name: "Remi Chen", isOwner: true, role: "owner" },
    { userId: VENUE_ID, name: "Rose Garden Events", isOwner: false, role: "view" },
  ],
  invites: [],
  copySources: [],
  groups: [],
  listRequests: [],
  signupSheet: null,
  mealTrain: false,
  questions: [],
  audienceCounts: { going: 2, going_maybe: 3, not_declined: 4 },
  messages: [],
  time: "2:00 PM",
  typeLabel: "Baby shower",
  followedPeople: [],
  comments: null,
} as unknown as EventPageData;

/**
 * A co-host who can only view, like a venue: the guest list, answers and
 * hosts, with no Edit, no More actions and nothing to send.
 */
export const ViewOnlyCoHost: Story = {
  args: { data: page },
};

/** The same page on a phone. */
export const ViewOnlyCoHostPhone: Story = {
  args: { data: page },
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { disableSnapshot: true } },
};
