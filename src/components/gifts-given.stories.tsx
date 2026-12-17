import type { Meta, StoryObj } from "@storybook/react";
import type { GivenGift, GivenList } from "@/lib/gifts-given";
import { GiftsGivenSkeleton } from "./page-skeletons";
import { GiftsGiven } from "./gifts-given";
import { PHONE_MODES } from "@/stories/viewports";

// Saved → Given. A fixed end date keeps the snapshots the same from day to
// day. Noon UTC shows the same date in any time zone the snapshot browser uses.
const RESERVED_UNTIL = "2026-12-10T12:00:00Z";

function gift(id: string, title: string, extra: Partial<GivenGift> = {}): GivenGift {
  return {
    id,
    kind: "item",
    title,
    imageUrl: null,
    quantity: 1,
    amount: null,
    reservedUntil: null,
    covered: false,
    groupRole: null,
    href: `/r/remi-and-max-abc123?item=${id}`,
    createdAt: `2026-11-${id.padStart(2, "0")}T12:00:00Z`,
    ...extra,
  };
}

const lists: GivenList[] = [
  {
    id: "l1",
    title: "Remi & Max's Baby Registry",
    href: "/r/remi-and-max-abc123",
    gifts: [
      gift("20", "Hatch Rest+ Sound Machine", { reservedUntil: RESERVED_UNTIL }),
      gift("18", "Burp cloths, 6 pack", {
        quantity: 2,
        message: "So excited for you both!",
        thanks: { name: "Remi", body: "Thank you! We went through all twelve this week.", created_at: "2026-11-25T18:00:00Z", mine: false },
      }),
      gift("16", "Diapers & wipes", { kind: "fund", amount: 50, href: "/r/remi-and-max-abc123" }),
      gift("14", "UPPAbaby Vista stroller", {
        kind: "group",
        groupRole: "pledger",
        amount: 40,
        href: "/group-gift/example-token",
      }),
    ],
  },
  {
    id: "l2",
    title: "Sam's Birthday Wishlist",
    href: "/r/sam-abc123",
    gifts: [
      gift("09", "Climbing chalk bag", {
        thanks: { name: "Sam", body: null, created_at: "2026-11-12T18:00:00Z", mine: false },
      }),
      gift("05", "Cast iron skillet, 12 inch", { covered: true }),
    ],
  },
  {
    // A list that's private now has no link.
    id: "l3",
    title: "Elphaba's Christmas List",
    href: null,
    gifts: [gift("02", "Wool scarf in forest green", { href: null })],
  },
];

const meta: Meta<typeof GiftsGiven> = {
  title: "Components/GiftsGiven",
  component: GiftsGiven,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/saved/given" } },
  },
  args: { email: "alex@example.com", lists },
};
export default meta;
type Story = StoryObj<typeof GiftsGiven>;

/** Gifts on three lists, the list with the newest gift first. Two were thanked, one with only a heart. */
export const Default: Story = {};

/** No gifts given with the account's email yet. */
export const Empty: Story = {
  args: { lists: [] },
};

export const OnAPhone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** The placeholder while the view loads. */
export const Loading: Story = {
  parameters: { storyScreenshot: { skip: true } },
  render: () => <GiftsGivenSkeleton />,
};
