import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { GiftCheckInCard, type GiftCheckInActions } from "./gift-check-in-card";

// Nothing is saved: each action answers at once.
const actions: GiftCheckInActions = {
  show: async () => ({ success: true }),
  dismiss: async () => ({ success: true }),
  bought: async () => ({ success: true }),
  remove: async () => ({ success: true }),
  recordGift: async () => ({ success: true }),
};

const items = [
  { id: "item-1", title: "Linen duvet cover", quantity_needed: 1, quantity_fulfilled: 1 },
  { id: "item-2", title: "Pour-over coffee set", quantity_needed: 1, quantity_fulfilled: 0 },
  { id: "item-3", title: "Trail running shoes", quantity_needed: 1, quantity_fulfilled: 0 },
  { id: "item-4", title: "Wool socks", quantity_needed: 3, quantity_fulfilled: 1 },
  { id: "item-5", title: "Cast iron pan", quantity_needed: 1, quantity_fulfilled: 1, is_parent_purchased: true },
];

const meta: Meta<typeof GiftCheckInCard> = {
  title: "Components/GiftCheckInCard",
  component: GiftCheckInCard,
  parameters: { layout: "padded" },
  args: {
    registryId: "demo",
    due: true,
    items,
    revealedCount: 2,
    giftsHref: "#gifts",
    actions,
  },
  render: (args) => (
    <div className="max-w-3xl">
      <GiftCheckInCard {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof GiftCheckInCard>;

// Six months on, with no event coming: the owner is asked.
export const Asking: Story = {};

// After "Show gifts": the items nobody gave yet, each with Gifted, Bought and Remove.
export const TidyingUp: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show gifts" }));
    await expect(await canvas.findByRole("heading", { name: "Tidy up your list" })).toBeInTheDocument();
  },
};

// Nothing was reserved, and everything left is taken care of: no count, so it doesn't point at missing gifts.
export const NothingLeft: Story = {
  args: { startTidying: true, revealedCount: 0, items: [items[0], items[4]] },
  parameters: { storyScreenshot: { skip: true } },
};
