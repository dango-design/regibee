import type { Meta, StoryObj } from "@storybook/react";
import * as giftDialog from "@/components/reserve-item-dialog.stories";
import * as emails from "@/components/email-preview.stories";
import * as groupGiftEmails from "@/components/group-gift-emails.stories";
import * as invitation from "@/components/event-invitation.stories";
import * as guestList from "@/app/demo/page.stories";
import * as managerList from "@/app/demo/_components/demo-manage-registry.stories";
import * as profile from "@/app/demo/_components/demo-profile.stories";
import * as landing from "@/components/landing-page.stories";
import * as home from "@/components/dashboard-home.stories";
import * as planPicker from "@/components/plan-picker.stories";
import * as registryForm from "@/components/create-registry-form.stories";
import * as addItem from "@/components/add-item-dialog.stories";
import * as listSetup from "@/components/list-setup-card.stories";
import * as listTop from "@/components/owner-list-top.stories";
import * as eventForm from "@/components/event-form.stories";
import * as eventHost from "@/components/event-manage-view.stories";
import * as guestManager from "@/components/event-guest-manager.stories";
import * as composer from "@/components/event-send-composer.stories";
import * as rsvpForm from "@/components/rsvp-form.stories";
import * as exchange from "@/components/exchange-manager.stories";
import * as secretSanta from "@/components/secret-santa-card.stories";
import * as startGroupGift from "@/components/start-group-gift-dialog.stories";
import * as groupGift from "@/components/group-gift-page.stories";
import * as publicProfile from "@/components/public-profile.stories";
import * as followLists from "@/components/follow-lists.stories";
import { FlowCanvas } from "./flow-canvas";
import { buildGraph, type StoryModule } from "./flow-graph";
import { FLOWS } from "./flows";

// A working tool, not a state of the app, so Chromatic and Story screenshots
// take no picture of it. Each screen on it is another story, already tested
// on its own.
//
// The canvas only knows the story files listed here. A flow that uses a story
// from another file needs that file added.

const graph = buildGraph([
  landing,
  home,
  planPicker,
  registryForm,
  managerList,
  addItem,
  listSetup,
  listTop,
  eventForm,
  eventHost,
  guestManager,
  composer,
  invitation,
  rsvpForm,
  exchange,
  secretSanta,
  guestList,
  giftDialog,
  startGroupGift,
  groupGift,
  publicProfile,
  followLists,
  profile,
  emails,
  groupGiftEmails,
] as unknown as StoryModule[]);

const meta: Meta<typeof FlowCanvas> = {
  title: "Flows/Canvas",
  component: FlowCanvas,
  parameters: { layout: "fullscreen", chromatic: { disableSnapshot: true } },
};
export default meta;
type Story = StoryObj<typeof FlowCanvas>;

// Rendered without args: the graph holds a Map, which Storybook's controls can't show.
export const CommonFlows: Story = {
  render: () => <FlowCanvas graph={graph} flows={FLOWS} />,
};
