import type { Meta, StoryObj } from "@storybook/react";
import { DashboardTabs } from "./dashboard-tabs";
import { DashboardSkeleton, EventsSkeleton, FollowingSkeleton, SavedSkeleton } from "./page-skeletons";
import { PHONE_MODES } from "@/stories/viewports";

// The tabs above each tab's loading skeleton, as they appear while a tab
// loads. The pages themselves load data on the server, which Storybook can't
// render.
const meta: Meta<typeof DashboardTabs> = {
  title: "Components/DashboardTabs",
  component: DashboardTabs,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard" } },
  },
  args: { hasAccount: true },
};
export default meta;
type Story = StoryObj<typeof DashboardTabs>;

export const Home: Story = {
  render: (args) => (
    <>
      <DashboardTabs {...args} />
      <DashboardSkeleton />
    </>
  ),
};

export const GiftLists: Story = {
  parameters: { chromatic: { disableSnapshot: true }, nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/lists" } } },
  render: (args) => (
    <>
      <DashboardTabs {...args} />
      <DashboardSkeleton title="Gift lists" message="Loading your lists" />
    </>
  ),
};

export const Saved: Story = {
  parameters: { chromatic: { disableSnapshot: true }, nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/saved" } } },
  render: (args) => (
    <>
      <DashboardTabs {...args} />
      <SavedSkeleton />
    </>
  ),
};

export const Events: Story = {
  parameters: { chromatic: { disableSnapshot: true }, nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/events" } } },
  render: (args) => (
    <>
      <DashboardTabs {...args} />
      <EventsSkeleton />
    </>
  ),
};

export const Following: Story = {
  parameters: { chromatic: { disableSnapshot: true }, nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/following" } } },
  render: (args) => (
    <>
      <DashboardTabs {...args} />
      <FollowingSkeleton />
    </>
  ),
};

/** Guests can't plan events or follow anyone, so they get only Home. */
export const Guest: Story = {
  args: { hasAccount: false },
  render: Home.render,
};

/** On phones the five tabs share the width and stay on one line each. */
export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  render: Home.render,
};
