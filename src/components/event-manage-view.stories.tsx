import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { EventPageData } from "@/lib/events-page-types";
import { emptyPlan } from "@/lib/event-planning";
import { exchangeStatus, guestForHost } from "@/lib/events";
import { sampleEvent, sampleExchange, sampleGuests, sampleJoinRequests, sampleMessageSends, sampleSendSetup, sampleSends } from "@/lib/event-sample-data";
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
  // A fixed day, for the countdown on the invitation.
  args: { today: "2026-02-20" },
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
  registries: [
    { id: "list-1", slug: "remi-max-s-baby-registry-k7m2p9qx4tab", title: "Remi & Max's Baby Registry", honoree: "Remi & Max", eventCanHide: false, isRegistry: true },
  ],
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
  // No host has started a plan, so the Planning tab is empty, as the server sends it.
  plan: { plan: emptyPlan(), people: {} },
  planHidden: false,
  planStarted: false,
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

/** Every email to guests on one timeline, sent and still to go. */
export const MessagesTab: Story = {
  args: {
    data: {
      ...ownerPage,
      sends: sampleSends,
      messageSends: sampleMessageSends,
      sendSetup: sampleSendSetup,
      messages: [
        {
          id: "m1",
          event_id: sampleEvent.id,
          sent_by: OWNER_ID,
          kind: "message",
          audience: "going",
          subject: "Parking for Saturday",
          body: "Parking on Sunnyside fills up fast.",
          recipients: 2,
          guest_ids: ["g1", "g5"],
          created_at: "2026-02-18T19:00:00Z",
        },
      ],
    } as unknown as EventPageData,
  },
  parameters: onTab("messages"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The two reminders Regibee will send by itself, before they go.
    const next = within(canvas.getByRole("list", { name: "Coming up" }));
    await expect(next.getByText("3 days before the RSVP deadline")).toBeVisible();
    await expect(next.getByRole("button", { name: "Edit reminder to reply" })).toBeVisible();
    await expect(next.getByRole("button", { name: "Edit day-before reminder" })).toBeVisible();
  },
};

/** How guests RSVP, what they see and which emails go out. Each row changes in place. */
export const SettingsTab: Story = {
  args: { data: ownerPage },
  parameters: { chromatic: { disableSnapshot: false }, ...onTab("settings") },
};

/** A row that's typed opens its fields where its value was. The questions, with more to them, open under their row. */
export const SettingsEditing: Story = {
  args: { data: ownerPage },
  parameters: onTab("settings"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Edit Event guest limit/ }));
    await expect(canvas.getByRole("spinbutton", { name: "Event guest limit" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: /^Edit Who it lists/ }));
    await expect(canvas.getByRole("checkbox", { name: "Going" })).toBeInTheDocument();
  },
};

/** A name draw's settings. Who's in it and the draw are on the Gift exchange tab. */
export const SettingsGiftExchange: Story = {
  args: {
    data: {
      ...ownerPage,
      exchange: { ...sampleExchange, drawn_at: null },
      exchangeStatus: exchangeStatus([], { ...sampleExchange, drawn_at: null }),
    } as unknown as EventPageData,
  },
  parameters: onTab("settings"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: /^Edit Budget/ })).toBeInTheDocument();
    // Turning it off deletes its settings, so it asks first.
    await userEvent.click(canvas.getByRole("switch", { name: "Gift exchange" }));
    const dialog = await screen.findByRole("dialog", { name: "Turn off the gift exchange?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await expect(canvas.getByRole("switch", { name: "Gift exchange" })).toBeChecked();
  },
};

export const SettingsPhone: Story = {
  args: { data: ownerPage },
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES }, storyScreenshot: { skip: true }, ...onTab("settings") },
};

export const SettingsDark: Story = {
  args: { data: ownerPage },
  parameters: { theme: "dark", storyScreenshot: { skip: true }, ...onTab("settings") },
};

/** The event's details and its message open in place too. */
export const OverviewEditing: Story = {
  args: { data: ownerPage },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Edit message" }));
    await userEvent.click(canvas.getByRole("button", { name: "Edit name and occasion" }));
    await expect(canvas.getByRole("textbox", { name: /^Event name/ })).toHaveValue(ownerPage.event.title);
    await expect(canvas.getByRole("textbox", { name: "Message on the invitation" })).toBeInTheDocument();
  },
};

const CO_HOST_ID = "00000000-0000-4000-8000-000000000010";
const threeHosts = [
  { userId: OWNER_ID, name: "Remi Chen", isOwner: true, role: "owner" },
  { userId: CO_HOST_ID, name: "Grandma Jo", isOwner: false, role: "edit" },
  { userId: VENUE_ID, name: "Rose Garden Events", isOwner: false, role: "view" },
];

/**
 * Settings for a co-host who can edit: each row changes, and they can invite
 * co-hosts. Their only "…" menu in the Hosts card is their own, to leave.
 */
export const SettingsCanEditCoHost: Story = {
  args: {
    data: { ...ownerPage, isOwner: false, role: "edit", viewerId: CO_HOST_ID, hosts: threeHosts } as unknown as EventPageData,
  },
  parameters: onTab("settings"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: /^Edit Event guest limit/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Invite a co-host" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "More actions for Remi Chen" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "More actions for Rose Garden Events" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "More actions for you" }));
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Leave this event" })).toBeVisible());
    await expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  },
};

/** Settings for a co-host who can only view: the same values, with nothing to open and nobody to invite. They can leave. */
export const SettingsViewOnlyCoHost: Story = {
  args: {
    data: {
      ...page,
      event: ownerPage.event,
      hosts: threeHosts,
      comments: { comments: [], canPost: false, canModerate: false },
    } as unknown as EventPageData,
  },
  parameters: onTab("settings"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("You can see this event but not change it. Ask the owner if you need to edit.")).toBeVisible();
    await expect(canvas.getByText("Event guest limit")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /^Edit / })).toBeNull();
    await expect(canvas.queryByRole("switch")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Invite a co-host" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "More actions for Remi Chen" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "More actions for Grandma Jo" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "More actions for you" }));
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Leave this event" })).toBeVisible());
    await expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  },
};

/**
 * A baby shower with its registry: the tab is called Registry, and there's no
 * gift exchange to set up. The note about gifts says where guests see it.
 */
export const RegistryTab: Story = {
  args: { data: { ...ownerPage, event: { ...ownerPage.event, gift_note: null } } },
  parameters: onTab("gifts"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tabs = within(canvas.getByRole("navigation", { name: "Event" }));
    await expect(tabs.getByRole("link", { name: "Registry" })).toHaveAttribute("aria-current", "page");
    await expect(tabs.queryByRole("link", { name: "Gifts" })).toBeNull();
    await expect(
      canvas.getByText(
        "Like “Gifts are optional.” Guests see this on the invitation, above the registry, and in invitation emails.",
      ),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Add a note" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: "Set up" })).toBeNull();
  },
};

/** With a note, it comes first, as guests see it. */
export const GiftsTab: Story = {
  args: { data: { ...ownerPage, event: { ...ownerPage.event, gift_note: "Bring a favorite children's book instead of a card." } } },
  parameters: onTab("gifts"),
};

/** Christmas with no list yet: guests might give each other gifts, so the tab offers an exchange. */
export const GiftsTabOffersExchange: Story = {
  args: {
    data: {
      ...ownerPage,
      event: { ...ownerPage.event, event_type: "christmas", title: "Christmas at Grandma's", gift_note: null },
      typeLabel: "Christmas",
      registries: [],
    } as unknown as EventPageData,
  },
  parameters: onTab("gifts"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "Set up" })).toBeVisible();
    await expect(within(canvas.getByRole("navigation", { name: "Event" })).getByRole("link", { name: "Gifts" })).toBeVisible();
  },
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

/** A co-host who can add guests: the to-dos are about the guests they added. */
export const AddGuestsCoHost: Story = {
  args: {
    data: {
      ...page,
      role: "add_guests",
      guests: sampleGuests.map((g, i) => ({
        ...guestForHost(g),
        ...(i % 2 ? { token: "", phone: null } : {}),
        can_change: i % 2 === 0,
      })),
    } as unknown as EventPageData,
  },
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/You can add guests and change the ones you added/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "More actions" })).not.toBeInTheDocument();
  },
};

/** A co-host who can manage guests: all of the Guests tab, and no Edit. */
export const ManageGuestsCoHost: Story = {
  args: {
    data: { ...ownerPage, isOwner: false, role: "manage_guests", viewerId: VENUE_ID } as unknown as EventPageData,
  },
  parameters: { ...onTab("guests"), storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/You can manage the guests but not change the event/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Select" })).toBeInTheDocument();
  },
};

// A busy, bright stand-in for a host's photo, the hardest kind for white words.
const PHOTO = "/samples/party-photo.svg";

const sceneEvent = {
  ...ownerPage.event,
  image_url: null,
  theme_color: "#eeb2d1",
  header_pattern: "flowers",
  title_font: "script",
  design: { scene: "painted-garden", cover: "none" },
};

/** On a scene, the band and the small invitation show the scene, not the cover's color. */
export const Scene: Story = {
  args: { data: { ...ownerPage, event: sceneEvent } as unknown as EventPageData },
};

/** A dark scene, whose words are white. The name sits on a card on the invitation. */
export const SceneWithCard: Story = {
  args: {
    data: {
      ...ownerPage,
      event: { ...sceneEvent, theme_color: "#f1cd78", header_pattern: "spooky", title_font: "typewriter", design: { scene: "print-haunted", cover: "card" } },
    } as unknown as EventPageData,
  },
};

export const ScenePhone: Story = {
  args: Scene.args,
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

export const SceneDark: Story = {
  args: Scene.args,
  parameters: { theme: "dark" },
};

/** The host's photo behind it all fills the band too. */
export const PhotoBehind: Story = {
  args: {
    data: { ...ownerPage, event: { ...ownerPage.event, image_url: PHOTO, design: { photo_placement: "behind" } } } as unknown as EventPageData,
  },
};

/** No card on a plain background: the cover's color shows nowhere on the invitation, so the band takes the background's. */
export const NoCard: Story = {
  args: {
    data: { ...ownerPage, event: { ...sceneEvent, design: { cover: "none", backdrop: "sky" } } } as unknown as EventPageData,
  },
};

/** The host's photo in a frame on a scene: the small invitation shows both. */
export const SceneWithFramedPhoto: Story = {
  args: {
    data: {
      ...ownerPage,
      event: { ...sceneEvent, image_url: PHOTO, design: { ...sceneEvent.design, photo_placement: "frame" } },
    } as unknown as EventPageData,
  },
};

/** The host's photo on top, with a scene behind it. White words are hardest to read on this scene's bright clouds. */
export const SceneWithPhotoOnTop: Story = {
  args: {
    data: {
      ...ownerPage,
      event: { ...sceneEvent, title_font: "poster", image_url: PHOTO, design: { scene: "print-sea", cover: "none" } },
    } as unknown as EventPageData,
  },
};
