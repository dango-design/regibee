import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { PHONE_MODES } from "@/stories/viewports";
import { FollowingFeed } from "./following-feed";

const remiAndMax = { public_id: "k7m2p9qx4t", full_name: "Remi & Max" };
const mockSearch = async () => ({
  kind: "name" as const,
  results: [{ public_id: "b8c3j6tf5y", full_name: "Sam Lee", state: "none" as const }],
});
const mockInvite = async () => ({ success: true });
const alex = { public_id: "a3f9c2xz7e", full_name: "Alex Kim" };

const remiList = {
  slug: "remi-max-baby",
  title: "Remi & Max's Baby Registry",
  event_date: "2027-02-10",
  registry_type: "baby" as const,
  event_type: null,
  is_public: false,
  listed_for: "followers" as const,
};
const alexList = {
  slug: "alex-xmas",
  title: "Alex's Christmas List",
  event_date: "2026-12-25",
  registry_type: "personal" as const,
  event_type: "christmas" as const,
  is_public: true,
};
const item = (id: string, title: string, price: number | null) => ({ id, title, price, imageUrl: null });

const meta: Meta<typeof FollowingFeed> = {
  title: "Components/FollowingFeed",
  component: FollowingFeed,
  args: {
    today: "2026-11-07",
    now: "2026-11-07T18:00:00Z",
    posts: [
      {
        id: "items:1",
        kind: "items",
        person: alex,
        registry: alexList,
        count: 6,
        items: [
          item("1", "Merino crew socks", 22),
          item("2", "Cast-iron skillet", 44.95),
          item("3", "Trail running vest", 89),
          item("4", "Puzzle, 1,000 pieces", 26),
          item("5", "Any good mystery novel", null),
        ],
        at: "2026-11-07T15:30:00Z",
      },
      { id: "list:1", kind: "list", person: remiAndMax, registry: remiList, count: 24, items: [], at: "2026-11-06T12:00:00Z" },
      { id: "friends:1", kind: "friends", person: remiAndMax, at: "2026-11-03T12:00:00Z" },
    ],
    birthdays: [
      { key: "sam", name: "Alex Kim", publicId: alex.public_id, photoUrl: null, date: "2026-11-13", href: "/r/alex-xmas", linkTo: "list" },
      { key: "toto", name: "Toto", parentName: "Remi & Max", date: "2026-12-01", href: "/r/toto", linkTo: "list" },
    ],
    searchAction: mockSearch,
    inviteAction: mockInvite,
    people: [
      // Remi & Max follow back. Alex doesn't.
      { ...remiAndMax, status: "approved", mutual: true },
      { ...alex, status: "approved" },
      { public_id: "u2q6r8kd3m", full_name: "Tin Man", status: "pending" },
    ],
    registries: [
      { ...remiList, owner: remiAndMax },
      { ...alexList, owner: alex },
      { slug: "remi-wishlist", title: "Remi's Wishlist", event_date: null, registry_type: "personal", event_type: null, is_public: true, owner: remiAndMax },
      { slug: "alex-housewarming", title: "Our New Home", event_date: "2026-03-14", registry_type: "personal", event_type: "housewarming", is_public: true, owner: alex },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof FollowingFeed>;

// The faces, a birthday in the feed, and one post of each kind. On a wide
// screen the search, a follow request and the birthdays sit at the right.
export const WhatsNew: Story = {
  args: {
    followRequests: [{ publicId: "d3r7k5ty9b", name: "Dorothy Gale", photoUrl: null }],
    followRequestCount: 1,
  },
};

// A phone: Find opens the search, and the feed has the birthdays.
export const WhatsNewOnAPhone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

export const WhatsNewInTheDark: Story = { parameters: { theme: "dark" } };

// The Lists filter: every list, grouped by date.
export const Lists: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Lists" }));
    await expect(await canvas.findByRole("heading", { name: "Past events" })).toBeVisible();
  },
};

// Nobody has done anything for a month: the lists show straight away.
export const NothingNew: Story = { args: { posts: [], birthdays: [] } };

// Nobody has approved a follow yet.
export const WaitingForApproval: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    people: [{ public_id: "u2q6r8kd3m", full_name: "Tin Man", status: "pending" }],
    registries: [],
    posts: [],
    birthdays: [],
  },
};

// Not following anyone yet: the search box and an empty state.
export const NotFollowingAnyone: Story = {
  args: { people: [], registries: [], posts: [], birthdays: [] },
};

// Someone who follows nobody yet, in a family group where Grandma shared her
// private wishlist. The shared list shows under the empty state, with the group's name.
export const SharedWithYourGroups: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    people: [],
    registries: [],
    posts: [],
    birthdays: [],
    shared: [
      {
        slug: "grandma-rose-xmas",
        title: "Grandma Rose's Christmas wishlist",
        event_date: "2026-12-25",
        registry_type: "personal",
        event_type: "christmas",
        is_public: false,
        owner: { public_id: "r4s8t2vw6y", full_name: "Rose Chen" },
        groupNames: ["The Chens"],
      },
    ],
  },
};
