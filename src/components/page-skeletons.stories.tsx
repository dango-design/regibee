import type { Meta, StoryObj } from "@storybook/react";
import {
  AccountSkeleton,
  DesignerSkeleton,
  EventPageSkeleton,
  FormPageSkeleton,
  GroupSkeleton,
  ListPageSkeleton,
  ListSettingsSkeleton,
  PageSkeleton,
  PlanPickerSkeleton,
} from "./page-skeletons";

// The dashboard and Following skeletons show under the dashboard tabs, so
// their stories are in dashboard-tabs.stories.tsx.
const meta: Meta = {
  title: "Components/PageSkeletons",
  parameters: {
    layout: "fullscreen",
  },
};
export default meta;
type Story = StoryObj;

export const Account: Story = {
  render: () => <AccountSkeleton />,
};

export const List: Story = {
  render: () => <ListPageSkeleton />,
};

export const ListSettings: Story = {
  parameters: { storyScreenshot: { skip: true } },
  render: () => <ListSettingsSkeleton />,
};

export const Event: Story = {
  render: () => <EventPageSkeleton />,
};

export const EditEvent: Story = {
  render: () => <FormPageSkeleton title="Edit event" message="Loading your event" wide />,
};

/** "Edit design" on an event's page, while the designer loads. */
export const Designer: Story = {
  render: () => <DesignerSkeleton />,
};

export const NewEvent: Story = {
  render: () => <FormPageSkeleton title="Plan an event" message="Loading" />,
};

export const StartSomethingNew: Story = {
  render: () => <PlanPickerSkeleton />,
};

export const Group: Story = {
  render: () => <GroupSkeleton />,
};

export const OtherPage: Story = {
  render: () => <PageSkeleton />,
};
