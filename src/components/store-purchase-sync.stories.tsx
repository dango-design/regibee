import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StorePurchaseSync } from "./store-purchase-sync";

const meta: Meta<typeof StorePurchaseSync> = {
  title: "Components/StorePurchaseSync",
  component: StorePurchaseSync,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof StorePurchaseSync>;

// The extension is reading the owner's Amazon registry in a tab next to theirs.
export const Reading: Story = {
  args: {
    registryId: "demo",
    storeRegistryIds: ["DEMOREGISTRY"],
    startAfterMs: 0,
    canRead: async () => true,
    read: () => new Promise<boolean>(() => {}),
  },
  render: (args) => (
    <div className="max-w-2xl">
      <StorePurchaseSync {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText("Checking your Amazon registry…")).toBeVisible();
  },
};
