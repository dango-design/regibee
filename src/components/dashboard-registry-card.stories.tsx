import type { Meta, StoryObj } from "@storybook/react";
import { DashboardRegistryCard, type DashboardRegistryCardProps } from "./dashboard-registry-card";

// A fixed "today", so the countdowns don't change from day to day in Chromatic.
const TODAY = "2026-11-07";

const base: DashboardRegistryCardProps = {
  title: "Remi & Max's Baby Registry",
  registryType: "baby",
  eventType: null,
  eventDate: "2027-03-14",
  today: TODAY,
  totalItems: 32,
  fulfilledItems: 9,
  giftsThisWeek: 2,
  manageHref: "/dashboard/registry/demo",
};

const meta: Meta<typeof DashboardRegistryCard> = {
  title: "Components/DashboardRegistryCard",
  component: DashboardRegistryCard,
  args: base,
  decorators: [
    (Story) => (
      <div className="max-w-sm p-6">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof DashboardRegistryCard>;

export const Baby: Story = {};

export const Birthday: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    title: "Maya turns 30",
    registryType: "personal",
    eventType: "birthday",
    eventDate: "2026-11-19",
    totalItems: 10,
    fulfilledItems: 4,
    giftsThisWeek: 0,
  },
};

// The owner picked a header on the list's page, so the cover draws it.
export const ChristmasTomorrow: Story = {
  args: {
    look: { header: { color: "mint", pattern: "holiday" }, kind: "Wishlist", icon: "tree", photoUrl: null },
    title: "The Parks' Christmas list",
    registryType: "personal",
    eventType: "christmas",
    eventDate: "2026-11-08",
    totalItems: 6,
    fulfilledItems: 1,
    giftsThisWeek: 0,
  },
};

// Designed on a scene with no card, so the cover is the scene.
export const OnAScene: Story = {
  args: {
    ...ChristmasTomorrow.args,
    look: {
      header: { color: "sky", pattern: "snowflakes" },
      cover: { scene: "painted-winter", color: "#c3e3e8", pattern: "snowflakes", noIcon: false },
      kind: "Wishlist",
      icon: "gift",
      photoUrl: null,
    },
  },
};

export const OnASceneDark: Story = { ...OnAScene, parameters: { theme: "dark" } };

// Designed with a card in a color no header has.
export const DesignedCard: Story = {
  args: {
    title: "Maya turns 30",
    registryType: "personal",
    eventType: "birthday",
    eventDate: "2026-11-19",
    totalItems: 10,
    fulfilledItems: 4,
    giftsThisWeek: 0,
    look: {
      header: { color: "lavender", pattern: "balloons" },
      cover: { scene: null, color: "#8e6bbf", pattern: "balloons", noIcon: false },
      kind: "Wishlist",
      icon: "gift",
      photoUrl: null,
    },
  },
};

export const WeddingAllDone: Story = {
  args: {
    title: "Ana & Leo's Wedding",
    registryType: "personal",
    eventType: "wedding",
    eventDate: "2026-09-06",
    totalItems: 18,
    fulfilledItems: 18,
    giftsThisWeek: 0,
  },
};

export const SharedNoDate: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    title: "Office Holiday Swap",
    registryType: "personal",
    eventType: "other",
    eventDate: null,
    totalItems: 0,
    fulfilledItems: 0,
    giftsThisWeek: 0,
  },
};

// The owner hid what's been reserved from themselves, as Regibee does for a
// wishlist in a gift exchange. The card says so instead of showing progress.
export const ReservationsHidden: Story = {
  args: {
    title: "Maya's Christmas wishlist",
    registryType: "personal",
    eventType: "christmas",
    eventDate: "2026-12-25",
    totalItems: 8,
    fulfilledItems: 0,
    giftsThisWeek: 0,
    reservationsHidden: true,
  },
};

// Their event is over, so the gifts from before it count. Newer ones stay hidden.
export const SomeGiftsRevealed: Story = {
  args: {
    ...ReservationsHidden.args,
    fulfilledItems: 3,
    progress: { total: 8, toBuy: 5, boughtByYou: 0, gifted: 3, covered: 0 },
    revealedGifts: 3,
  },
};

// Only its owner and co-managers can open it.
export const Private: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    title: "Our housewarming",
    registryType: "personal",
    eventType: "housewarming",
    eventDate: null,
    totalItems: 14,
    fulfilledItems: 3,
    giftsThisWeek: 1,
    isPrivate: true,
  },
};

// Items the owner bought show in yellow, and covered ones in a lighter green.
// Only gifted ones count in "gifted".
export const BoughtAndCovered: Story = {
  args: {
    fulfilledItems: 9,
    progress: { total: 32, toBuy: 19, boughtByYou: 4, gifted: 9, covered: 2 },
  },
};
