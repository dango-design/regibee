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
    // The pictures drift all the time, as on the home page, and Chromatic
    // stops comparing a story that never holds still.
    chromatic: { prefersReducedMotion: "reduce" },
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

// The pictures here are about the same height, so they sit another way, and the
// flyer crosses from right to left.
export const Invitations: Story = {
  args: { page: occasionPage("/invitations") },
};

export const InvitationsOnPhone: Story = {
  args: { page: occasionPage("/invitations") },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// Each page has a shading of its own, with its own dark version.
export const Dark: Story = {
  args: { page: occasionPage("/invitations") },
  parameters: { theme: "dark" },
};

// The wishlist page is laid out like the baby registry's, and the gift exchange
// page like the invitations'. Only their words, pictures and colors differ.
export const Wishlist: Story = {
  args: { page: occasionPage("/wishlist") },
  parameters: { storyScreenshot: { skip: true } },
};

export const GiftExchange: Story = {
  args: { page: occasionPage("/gift-exchange") },
  parameters: { storyScreenshot: { skip: true } },
};
