import type { Meta, StoryObj } from "@storybook/react";
import { GiftDetailModal } from "./gift-detail-modal";

// Server actions can't run in Storybook, so these pretend to save.
const mockActions = { update: async () => ({ success: true as const }), remove: async () => ({}) };

const meta: Meta<typeof GiftDetailModal> = {
  title: "Components/GiftDetailModal",
  component: GiftDetailModal,
  parameters: { layout: "centered" },
  args: {
    open: true,
    onOpenChange: () => {},
    itemTitle: "Philips Avent Natural Baby Bottles, 4 pack",
    registryId: "demo",
    actions: mockActions,
  },
};
export default meta;
type Story = StoryObj<typeof GiftDetailModal>;

/**
 * A guest's gift, which can be thanked, and one a manager marked themselves,
 * which can't. Each one's "…" menu can fix or remove it.
 */
export const WithMarkedGift: Story = {
  args: {
    purchases: [
      {
        id: "marked",
        buyer_name: "Grandma June",
        buyer_email: "june@example.com",
        quantity: 1,
        amount: null,
        message: "Opened at the shower",
        status: "purchased",
        created_at: "2026-11-28T18:00:00Z",
        registry_item_id: "bottles",
        cash_fund_id: null,
        registry_items: { is_parent_purchased: false, price: 32.99 },
        recorded: true,
      },
      {
        id: "guest",
        buyer_name: "Alex Kim",
        buyer_email: "alex@example.com",
        quantity: 1,
        amount: null,
        message: "Congratulations!",
        status: "purchased",
        created_at: "2026-11-20T18:00:00Z",
        registry_item_id: "bottles",
        cash_fund_id: null,
        registry_items: { is_parent_purchased: false, price: 32.99 },
      },
    ],
  },
};

/** The guest's gift has been thanked. */
export const Thanked: Story = {
  args: {
    purchases: [
      {
        ...WithMarkedGift.args!.purchases![1],
        thanks: {
          name: "Remi",
          body: "Thank you so much! We already use them every night.",
          created_at: "2026-11-30T18:00:00Z",
          mine: true,
        },
      },
    ],
  },
};
