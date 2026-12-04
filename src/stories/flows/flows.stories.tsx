import type { Meta, StoryObj } from "@storybook/react";
import * as giftDialog from "@/components/reserve-item-dialog.stories";
import * as emails from "@/components/email-preview.stories";
import * as invitation from "@/components/event-invitation.stories";
import * as guestList from "@/app/demo/page.stories";
import * as managerList from "@/app/demo/_components/demo-manage-registry.stories";
import { FlowCanvas } from "./flow-canvas";
import { buildGraph, type StoryModule } from "./flow-graph";
import { FLOWS } from "./flows";

// A working tool, not a state of the app, so Chromatic and Story screenshots
// take no picture of it. Each screen on it is another story, already tested
// on its own.

const graph = buildGraph([invitation, guestList, giftDialog, emails, managerList] as unknown as StoryModule[]);

const meta: Meta<typeof FlowCanvas> = {
  title: "Flows/Canvas",
  component: FlowCanvas,
  parameters: { layout: "fullscreen", chromatic: { disableSnapshot: true } },
};
export default meta;
type Story = StoryObj<typeof FlowCanvas>;

// Rendered without args: the graph holds a Map, which Storybook's controls can't show.
export const GuestBuysAGift: Story = {
  render: () => <FlowCanvas graph={graph} flows={FLOWS} />,
};
