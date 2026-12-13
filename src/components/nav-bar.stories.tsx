import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent } from "storybook/test";
import { NavBar } from "./nav-bar";
import { PHONE_MODES } from "@/stories/viewports";

const account = {
  name: "Remi & Max",
  profilePath: "/u/remi-max-k7m2p9qx4t",
  email: "remi@example.com",
  followRequestCount: 0,
};

const meta: Meta<typeof NavBar> = {
  title: "Components/NavBar",
  component: NavBar,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
  },
  args: { account },
};
export default meta;
type Story = StoryObj<typeof NavBar>;

export const SignedIn: Story = {};

// The menu button shows the profile photo instead of initials.
export const SignedInWithPhoto: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { account: { ...account, photoUrl: "/hero/panda.svg" } },
};

export const WithFollowRequests: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { account: { ...account, followRequestCount: 3 } },
};

// The account menu open on Appearance, where someone picks light, dark or
// their device's setting.
export const AppearanceMenu: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Account menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Appearance" }));
    await expect(await screen.findByRole("menuitemradio", { name: "Match device" })).toBeChecked();
  },
};

// Without a profile photo, the menu offers to add one.
export const AddPhoto: Story = {
  args: { account: { ...account, publicId: "k7m2p9qx4t" } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Account menu" }));
    await screen.findByRole("menuitem", { name: "Add a photo" });
  },
};

export const SignedOut: Story = {
  args: { account: null },
};

export const Phone: Story = {
  args: { account: { ...account, followRequestCount: 1 } },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};
