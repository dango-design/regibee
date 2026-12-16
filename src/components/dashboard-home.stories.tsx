import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { PHONE_MODES } from "@/stories/viewports";
import { DashboardHome, GiftListsPage, type DashboardHomeProps, type HomeList } from "./dashboard-home";
import { DashboardTabs } from "./dashboard-tabs";
import { eventCardLook } from "@/lib/event-design";
import { leadsTo } from "@/stories/flows/flow-edges";

// A fixed "today" and "now", so the countdowns and "2 hours ago" don't change
// from day to day in Chromatic.
const TODAY = "2026-11-20";
const NOW = "2026-11-20T18:00:00Z";

const babyList: HomeList = {
  id: "baby",
  title: "Remi & Max's Baby Registry",
  registry_type: "baby",
  event_type: null,
  event_date: "2027-02-14",
  photo_url: null,
  is_private: false,
  totalItems: 32,
  fulfilledItems: 9,
  giftsThisWeek: 3,
  reservationsHidden: false,
};

const grandmaList: HomeList = {
  id: "grandma",
  title: "Grandma Rose turns 80",
  registry_type: "personal",
  event_type: "birthday",
  event_date: "2027-01-09",
  photo_url: null,
  is_private: false,
  totalItems: 10,
  fulfilledItems: 6,
  giftsThisWeek: 0,
  reservationsHidden: false,
  // Grandma's list is shared with the account by its owner and another co-manager.
  managers: [
    { name: "Rose Alvarez", photoUrl: null },
    { name: "Tomas Alvarez", photoUrl: null },
  ],
};

const christmasList: HomeList = {
  id: "christmas",
  title: "Christmas list",
  registry_type: "personal",
  event_type: "christmas",
  event_date: "2026-12-25",
  photo_url: null,
  is_private: false,
  totalItems: 12,
  fulfilledItems: 3,
  giftsThisWeek: 2,
  reservationsHidden: false,
};

const kitchenList: HomeList = {
  id: "kitchen",
  title: "Kitchen ideas",
  registry_type: "personal",
  event_type: null,
  event_date: null,
  photo_url: null,
  is_private: false,
  totalItems: 9,
  fulfilledItems: 1,
  giftsThisWeek: 0,
  reservationsHidden: false,
  managers: [{ name: "Alex Kim", photoUrl: null }],
};

const housewarmingList: HomeList = {
  id: "housewarming",
  title: "Housewarming",
  registry_type: "personal",
  event_type: null,
  event_date: null,
  photo_url: null,
  is_private: true,
  totalItems: 4,
  fulfilledItems: 0,
  giftsThisWeek: 0,
  reservationsHidden: false,
};

const base: DashboardHomeProps = {
  lists: [babyList, grandmaList],
  // Stories save nothing.
  saveOrder: async () => ({}),
  followRequestCount: 0,
  showProfilePrompt: true,
  upcomingEvents: [],
  today: TODAY,
  now: NOW,
  allListsHref: "/dashboard/lists",
};

/** Everything Home can show at once. */
const busy: Partial<DashboardHomeProps> = {
  lists: [christmasList, kitchenList, babyList, grandmaList, housewarmingList],
  showProfilePrompt: false,
  followRequestCount: 3,
  followRequests: [
    { publicId: "sam", name: "Sam Rivera", photoUrl: null },
    { publicId: "lee", name: "Lee Park", photoUrl: null },
  ],
  // Two invitations to answer, one of them past Coming up's dates.
  rsvpRequests: [
    {
      id: "shower",
      slug: "mayas-baby-shower-7h3k",
      title: "Maya's baby shower",
      eventType: "baby_shower",
      eventDate: "2026-12-05",
      time: "2 – 5 PM PST",
      imageUrl: null,
      ...eventCardLook({ event_type: "baby_shower", title_font: "classic", design: { scene: "paper-woodland", cover: "none" } }),
      hostedBy: "Priya Shah",
      replyBy: "2026-11-28",
      guestToken: "sample-guest-token",
    },
    {
      id: "cookies",
      slug: "cookie-swap-2m9d",
      title: "Cookie swap",
      eventType: "holiday",
      eventDate: "2026-12-19",
      time: null,
      imageUrl: null,
      ...eventCardLook({ event_type: "holiday", theme_color: "#d9c8f0", header_pattern: "stars" }),
      hostedBy: null,
      replyBy: null,
      guestToken: "sample-guest-token",
    },
  ],
  detailReviews: [{ listId: "kitchen", listTitle: "Kitchen ideas", items: 3, pricesOnly: true }],
  upcomingEvents: [
    {
      id: "game-night",
      slug: "game-night-4k2m",
      title: "Game night",
      eventType: "gathering",
      eventDate: "2026-11-21",
      time: "7 – 10 PM PST",
      ...eventCardLook({ event_type: "gathering", design: { scene: "painted-autumn", cover: "none" } }),
      role: "host",
      summary: { guests: 13, attending: 8, maybe: 2, pending: 3 },
    },
    {
      id: "potluck",
      slug: "potluck-9z1q",
      title: "Friendsgiving potluck",
      eventType: "gathering",
      eventDate: "2026-11-26",
      time: "5 PM PST",
      ...eventCardLook({ event_type: "gathering", theme_color: "#f9dc8c", header_pattern: "food" }),
      role: "guest",
      summary: null,
      rsvp: "yes",
      guestToken: "sample-guest-token",
    },
    // The loader sends an unanswered invitation here too, for older app builds.
    {
      id: "shower",
      slug: "mayas-baby-shower-7h3k",
      title: "Maya's baby shower",
      eventType: "baby_shower",
      eventDate: "2026-12-05",
      time: "2 – 5 PM PST",
      role: "guest",
      summary: null,
      rsvp: "pending",
      guestToken: "sample-guest-token",
    },
  ],
  updates: [
    {
      id: "gifts:christmas",
      kind: "gifts",
      targetId: "christmas",
      targetTitle: "Christmas list",
      count: 1,
      itemTitle: "Wool slippers",
      name: "Priya",
      photoUrl: null,
      yes: 0,
      at: "2026-11-20T13:00:00Z",
    },
    {
      id: "items:kitchen:alex",
      kind: "items",
      targetId: "kitchen",
      targetTitle: "Kitchen ideas",
      count: 1,
      itemTitle: "Stand mixer",
      name: "Alex Kim",
      photoUrl: null,
      yes: 0,
      at: "2026-11-19T15:00:00Z",
    },
    {
      id: "rsvps:game-night",
      kind: "rsvps",
      targetId: "game-night",
      targetTitle: "Game night",
      count: 2,
      itemTitle: null,
      name: null,
      photoUrl: null,
      yes: 2,
      at: "2026-11-19T09:00:00Z",
    },
    {
      id: "suggestions:baby",
      kind: "suggestions",
      targetId: "baby",
      targetTitle: "Remi & Max's Baby Registry",
      count: 1,
      itemTitle: "Bath toys",
      name: "Jo",
      photoUrl: null,
      yes: 0,
      at: "2026-11-17T20:00:00Z",
    },
  ],
  followingUpdates: [
    {
      id: "maya-birthday",
      slug: "mayas-birthday-wishlist-x8c2",
      listTitle: "Maya's birthday wishlist",
      ownerName: "Maya Chen",
      ownerPhotoUrl: null,
      count: 3,
      items: [
        { id: "a", title: "Rain jacket", imageUrl: null },
        { id: "b", title: "Pottery class", imageUrl: null },
        { id: "c", title: "Paperback set", imageUrl: null },
      ],
      at: "2026-11-20T16:00:00Z",
    },
  ],
  birthdays: [
    { key: "jordan", name: "Jordan Lee", date: "2026-11-30", href: "/r/jordans-wishlist-1a2b", linkTo: "list" },
  ],
};

const meta: Meta<typeof DashboardHome> = {
  title: "Components/DashboardHome",
  component: DashboardHome,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard" } },
  },
  args: base,
  // The tabs above the page, as on the site: they hold the New button on
  // wider screens.
  render: (args) => (
    <>
      <DashboardTabs hasAccount />
      <DashboardHome {...args} />
    </>
  ),
};
export default meta;
type Story = StoryObj<typeof DashboardHome>;

// A busy day: an event tomorrow first, then what's waiting, what happened on
// the lists and what people they follow added. At the right, the events, then
// the first four lists with "See all 5".
export const Busy: Story = {
  args: busy,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Game night" })).toBeInTheDocument();
    // The invitations come first in Needs you, and not again in Coming up.
    const needsYou = within(canvas.getByRole("region", { name: "Needs you" }));
    await expect(needsYou.getByRole("link", { name: "RSVP to Maya's baby shower" })).toHaveAttribute(
      "href",
      "/e/mayas-baby-shower-7h3k?g=sample-guest-token",
    );
    await expect(within(canvas.getByRole("region", { name: "Coming up" })).getAllByRole("listitem")).toHaveLength(1);
    await expect(canvas.getAllByRole("button", { name: "Approve" })).toHaveLength(2);
    await expect(canvas.getByRole("link", { name: "See all 3 requests" })).toBeInTheDocument();
  },
};

// The same on a phone: everything in one column. The lists come right after
// Needs you, in a row that scrolls sideways, then Coming up and the updates.
export const BusyPhone: Story = {
  args: busy,
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// The same in dark mode.
export const BusyDark: Story = {
  args: busy,
  parameters: { theme: "dark" },
};

// Nothing new: the events and the lists, as the page was before. One list is
// shared with the account, so its card shows the other managers' faces, and
// none is on their profile yet.
export const NothingNew: Story = {};

// A co-host invitation waiting for an answer, in Needs you. It opens the
// invitation's page, where they accept it.
export const CoHostInvitation: Story = {
  args: {
    hostInvites: [
      {
        id: "invite-1",
        token: "sample-host-invite-token",
        title: "Maya's baby shower",
        dateText: "Sat, Jan 9",
        inviterName: "Priya Shah",
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Needs you" })).toBeInTheDocument();
    // Testing Library's accessible name drops the spaces at the edges of the
    // sentence's pieces, so find the link by the event and check its text.
    const link = canvas.getByRole("link", { name: /Maya's baby shower/ });
    await expect(link).toHaveTextContent("Priya Shah asked you to co-host Maya's baby shower");
    await expect(link).toHaveAttribute("href", "/host-invite/sample-host-invite-token");
  },
};

// No lists yet, with an event coming up.
export const NoListsYet: Story = {
  parameters: leadsTo(
    { to: "components-planpicker--lists-and-events", via: "New" },
  ),
  args: {
    lists: [],
    showProfilePrompt: false,
    followRequestCount: 1,
    followRequests: [{ publicId: "sam", name: "Sam Rivera", photoUrl: null }],
    upcomingEvents: [
      {
        id: "game-night",
        slug: "game-night-at-priyas-3h6d",
        title: "Game Night at Priya's",
        eventType: "gathering",
        eventDate: "2026-11-28",
        time: "7 – 10 PM PST",
        role: "guest",
        summary: null,
        rsvp: "yes",
        guestToken: "sample-guest-token",
      },
    ],
  },
};

// The Gift lists tab: every list, with Reorder, which swaps the cards for a
// list to drag or move with arrows.
export const GiftListsReordering: StoryObj<typeof GiftListsPage> = {
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/lists" } } },
  render: () => (
    <>
      <DashboardTabs hasAccount />
      <GiftListsPage
        lists={[christmasList, kitchenList, babyList, grandmaList, housewarmingList]}
        today={TODAY}
        saveOrder={async () => ({})}
      />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Reorder" }));
    await expect(canvas.getByRole("grid", { name: "Order of your lists" })).toBeInTheDocument();
  },
};
