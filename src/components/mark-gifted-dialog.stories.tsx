import type { Meta, StoryObj } from "@storybook/react";
import { MarkGiftedDialog } from "./mark-gifted-dialog";
import { PHONE_MODES } from "@/stories/viewports";

// Server actions can't run in Storybook, so this pretends to save.
const mockRecord = async () => ({ success: true as const });

const meta: Meta<typeof MarkGiftedDialog> = {
  title: "Components/MarkGiftedDialog",
  component: MarkGiftedDialog,
  parameters: { layout: "centered" },
  args: {
    open: true,
    onOpenChange: () => {},
    registryId: "demo",
    item: { id: "crib", title: "Babyletto Hudson 3-in-1 Convertible Crib", quantity_needed: 1 },
    left: 1,
    action: mockRecord,
  },
};
export default meta;
type Story = StoryObj<typeof MarkGiftedDialog>;

/** A manager marks an item as gifted and says who gave it. */
export const Default: Story = {};

/** With more than one left, it asks how many, starting at all of them. */
export const SeveralLeft: Story = {
  args: {
    item: { id: "bottles", title: "Philips Avent Natural Baby Bottles, 4 pack", quantity_needed: 3 },
    left: 2,
  },
};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};
