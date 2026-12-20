import type { Meta, StoryObj } from "@storybook/react";
import { TakenItemDialog } from "./taken-item-dialog";

// What a guest sees after clicking an item that has nothing left to give.
const meta: Meta<typeof TakenItemDialog> = {
  title: "Components/TakenItemDialog",
  component: TakenItemDialog,
  args: {
    open: true,
    onOpenChange: () => {},
    parentName: "Remi & Max",
    tagKind: "gifted",
    item: {
      title: "Glass Baby Bottles, 4 Pack",
      price: 34.99,
      image_url: "/hero/bottle.svg",
      external_url: "https://www.target.com/p/glass-baby-bottles/-/A-00000001",
      notes: "The wide-neck ones, please.",
    },
  },
};
export default meta;
type Story = StoryObj<typeof TakenItemDialog>;

export const Gifted: Story = {};

// The owners bought it themselves, and it was saved with no photo or link.
export const BoughtByOwnersNoLink: Story = {
  args: { tagKind: "parent-purchased", item: { title: "Stokke Tripp Trapp High Chair", price: 299 } },
};

export const Phone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  globals: { viewport: { value: "mobile1" } },
};
