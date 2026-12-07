import type { Meta, StoryObj } from "@storybook/react";
import { occasionPage } from "@/lib/occasion-pages";
import { PHONE_MODES } from "@/stories/viewports";
import { NavBar } from "./nav-bar";
import { OccasionLanding } from "./occasion-landing";

const meta: Meta<typeof OccasionLanding> = {
  title: "Pages/Occasion Pages",
  component: OccasionLanding,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
  },
  args: {
    nav: <NavBar account={null} />,
  },
};
export default meta;
type Story = StoryObj<typeof OccasionLanding>;

export const BabyRegistry: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { page: occasionPage("/baby-registry") },
};

export const BabyRegistryOnPhone: Story = {
  args: { page: occasionPage("/baby-registry") },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// The other pages share the baby registry's layout and differ only in their
// words, so Chromatic doesn't snapshot them.
export const Wishlist: Story = {
  args: { page: occasionPage("/wishlist") },
  parameters: { storyScreenshot: { skip: true } },
};

export const Invitations: Story = {
  args: { page: occasionPage("/invitations") },
  parameters: { storyScreenshot: { skip: true } },
};

export const GiftExchange: Story = {
  args: { page: occasionPage("/gift-exchange") },
  parameters: { storyScreenshot: { skip: true } },
};
