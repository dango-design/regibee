import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { EventPageData } from "@/lib/events-page-types";
import { guestForHost } from "@/lib/events";
import { sampleEvent, sampleGuests, sampleJoinRequests } from "@/lib/event-sample-data";
import { PHONE_MODES } from "@/stories/viewports";
import { EventManageView } from "./event-manage-view";
import { leadsTo } from "@/stories/flows/flow-edges";

// An event's page for its hosts (/dashboard/events/<id>): the band in the
// invitation's color, then tabs. A story opens a tab with the page's ?tab=
// param. The data is made up. The support team's copy is under Pages/Support.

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

const ownerPage = {
  ...page,
  isOwner: true,
  role: "owner",
  viewerId: OWNER_ID,
  replyToEmail: "remi@example.com",
  guests: sampleGuests.map(guestForHost),
  hosts: [
    { userId: OWNER_ID, name: "Remi Chen", isOwner: true, role: "owner" },
    { userId: VENUE_ID, name: "Rose Garden Events", isOwner: false, role: "view" },
  ],
  event: { ...page.event, capacity: 30, show_guest_list: true, allow_comments: true },
  comments: { comments: [], canPost: true, canModerate: true },
} as unknown as EventPageData;

function onTab(tab: string) {
  return { nextjs: { navigation: { pathname: `/dashboard/events/${sampleEvent.id}`, query: { tab } } } };
}

/** The owner's page as it opens: what needs them, the RSVPs, the latest replies and the invitation. */
export const Overview: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { data: ownerPage },
};

export const OverviewPhone: Story = {
  args: { data: ownerPage },
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES, disableSnapshot: false } },
};

export const GuestsTab: Story = {
  args: { data: ownerPage },
  parameters: { chromatic: { disableSnapshot: false }, ...onTab("guests") },
};

/** Every setting with its value. Each row opens its section of the edit page. */
export const SettingsTab: Story = {
  args: { data: ownerPage },
  parameters: { chromatic: { disableSnapshot: false }, ...onTab("settings") },
};

export const GiftsTab: Story = {
  args: { data: { ...ownerPage, event: { ...ownerPage.event, gift_note: "Bring a favorite children's book instead of a card." } } },
  parameters: { ...onTab("gifts"), storyScreenshot: { skip: true } },
};

/** Someone was asked to make a list and hasn't yet. Cancelling the request asks first. */
export const WaitingForAList: Story = {
  args: {
    data: {
      ...ownerPage,
      registries: [],
      listRequests: [{ id: "request-1", name: "Remi", email: "remi@example.com" }],
    } as unknown as EventPageData,
  },
  parameters: onTab("gifts"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Waiting for Remi to make their list. We emailed remi@example.com.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "More actions for the request to Remi" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Cancel request" }));
    const heading = await screen.findByRole("heading", { name: "Cancel this request?" });
    // The dialog fades in.
    await waitFor(() => expect(heading).toBeVisible());
  },
};

/** A brand-new birthday with no guests or picture yet, in the host's own color. */
export const NewEvent: Story = {
  parameters: leadsTo(
    { to: "components-eventguestmanager--no-guests", via: "Add your guests" },
  ),
  args: {
    data: {
      ...ownerPage,
      event: {
        ...ownerPage.event,
        event_type: "kids_birthday",
        title: "Max turns 1",
        image_url: null,
        theme_color: "#f9eb80",
        header_pattern: "balloons",
        location_name: "Tilden Park",
        location_address: null,
        capacity: null,
        rsvp_by: null,
      },
      guests: [],
      registries: [],
      hosts: [{ userId: OWNER_ID, name: "Remi Chen", isOwner: true, role: "owner" }],
      comments: { comments: [], canPost: true, canModerate: true },
    } as unknown as EventPageData,
  },
};

/**
 * A game night: no Gifts tab, people ask to join from the event link, and a
 * guest limit that's full.
 */
export const GameNight: Story = {
  args: {
    data: {
      ...ownerPage,
      event: {
        ...ownerPage.event,
        event_type: "gathering",
        title: "Board Game Night",
        image_url: null,
        theme_color: "#d9c8f0",
        header_pattern: "stars",
        location_name: "Boq's place",
        ask_to_join: true,
        capacity: 3,
      },
      registries: [],
      requests: sampleJoinRequests.map(guestForHost),
    } as unknown as EventPageData,
  },
};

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
  parameters: { storyScreenshot: { skip: true } },
};
