import type { Meta, StoryObj } from "@storybook/react";
import type { Inspiration } from "@/lib/inspiration";
import { PHONE_MODES } from "@/stories/viewports";
import { InspirationView } from "./inspiration";

// Server actions can't run in Storybook, so these pretend to work.
const mockUpdate = async () => ({ success: true as const });

const saves: Inspiration[] = [
  {
    id: "4",
    url: "https://www.instagram.com/reel/example/",
    title: null,
    note: "Cozy reading corner. I like the lamp at the end.",
    createdAt: "2026-12-24T12:00:00Z",
  },
  { id: "3", url: "https://vm.tiktok.com/example/", title: "Green kitchen with open shelves", note: null, createdAt: "2026-12-22T12:00:00Z" },
  { id: "2", url: "https://www.example.com/small-balcony-ideas", title: null, note: "For spring", createdAt: "2026-12-20T12:00:00Z" },
  { id: "1", url: null, title: null, note: "Linen in warm colors, like the café on the corner", createdAt: "2026-12-18T12:00:00Z" },
];

const meta: Meta<typeof InspirationView> = {
  title: "Components/Inspiration",
  component: InspirationView,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/saved/inspiration" } },
  },
  args: {
    saves,
    lists: [
      {
        id: "wishlist",
        title: "Remi's wishlist",
        registryType: "personal",
        eventType: null,
        kindLabel: "Wishlist",
        forChild: null,
        isOwnWishlist: true,
        hidesReservations: false,
        categories: [],
      },
    ],
    saveAction: async () => ({ success: true as const, save: saves[0], already: false }),
    updateAction: mockUpdate,
    deleteAction: mockUpdate,
  },
};
export default meta;
type Story = StoryObj<typeof InspirationView>;

/** A reel, a TikTok with a name, a page and a note with no link. */
export const Default: Story = {};

/** Nothing saved yet. */
export const Empty: Story = { args: { saves: [] } };

/** On a phone. */
export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** Opened by sharing a video to the website installed on an Android phone. */
export const SharedFromAPhone: Story = {
  name: "Shared from a phone",
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  args: { openWithLink: { url: "https://www.instagram.com/reel/example/" } },
};
