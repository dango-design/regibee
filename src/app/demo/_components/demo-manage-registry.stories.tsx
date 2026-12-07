import type { Meta, StoryObj } from "@storybook/react";
import { DemoManageRegistry } from "./demo-manage-registry";
import { expect, screen } from "storybook/test";
import { demoPageParameters, withDemoToday } from "../story-today";
import { PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";

const meta: Meta<typeof DemoManageRegistry> = {
  title: "Pages/Registry Management",
  component: DemoManageRegistry,
  parameters: demoPageParameters("/demo/dashboard/registry/baby"),
  decorators: [withDemoToday],
};
export default meta;
type Story = StoryObj<typeof DemoManageRegistry>;

// The baby registry: store links, gift funds, a linked shower and store perks.
export const Default: Story = {
  args: { registryId: "baby" },
  parameters: leadsTo(
    { to: "components-additemdialog--default", via: "Add item" },
    { to: "components-ownerlisttop--share-open", via: "Share" },
  ),
};

// A personal registry: Max's birthday wishlist, linked to his birthday dinner.
export const BirthdayWishlist: Story = { parameters: { chromatic: { disableSnapshot: false } }, args: { registryId: "wishlist" } };

// A phone-sized screen. The items' heading has its own line, with Add item
// under it and the other actions in a "…" menu.
export const Phone: Story = {
  args: { registryId: "baby" },
  parameters: { chromatic: { modes: PHONE_MODES, disableSnapshot: false } },
  globals: { viewport: { value: "mobile1" } },
};

// The "…" menu beside Add item on a phone, open.
export const PhoneMoreActions: Story = {
  args: { registryId: "baby" },
  parameters: { chromatic: { modes: PHONE_MODES }, storyScreenshot: { skip: true } },
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
    await expect(await screen.findByRole("menuitem", { name: "Add gift fund" })).toBeVisible();
  },
};
