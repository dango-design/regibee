import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { WhatsNewDialog, WhatsNewPopup } from "./whats-new-popup";
import { PHONE_MODES } from "@/stories/viewports";
import { ANDROID_BETA_EMAIL, type Update } from "@/lib/whats-new";

// Stories use their own updates, so adding a line to src/lib/whats-new.ts
// doesn't re-capture them.
const updates: Update[] = [
  {
    date: "2026-11-30",
    size: "big",
    icon: "extension",
    title: "Bring your lists over from Elfster, Babylist and Target",
    body: "The Regibee extension for Chrome brings over your Elfster wishlist, Babylist registry or Target registry in a few clicks.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "event",
    title: "More control for event hosts",
    body: "Text invitations from your phone, set a guest limit with a waitlist, show who's coming, and let guests comment.",
  },
  {
    date: "2026-11-30",
    size: "big",
    icon: "phone",
    title: "Regibee for Android",
    body: "Share a product from the Amazon, Target or Walmart app straight to your list. The iPhone app is coming soon.",
    link: { label: "Join the Android beta", href: ANDROID_BETA_EMAIL },
  },
  { date: "2026-11-30", size: "small", title: "Pick light or dark mode under Appearance in the account menu." },
  { date: "2026-11-30", size: "small", title: "Choose how you hear about gifts: an email for each one, once a day, or off." },
  { date: "2026-11-30", size: "small", title: "Choose who sees your birthday, sizes and likes on your profile." },
];

const meta: Meta<typeof WhatsNewDialog> = {
  title: "Components/What's New",
  component: WhatsNewDialog,
  args: { updates, open: true, onClose: fn() },
};
export default meta;
type Story = StoryObj<typeof WhatsNewDialog>;

export const Default: Story = {};

export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

/** Only one big update and no small ones. */
export const OneUpdate: Story = {
  args: { updates: updates.slice(0, 1) },
  parameters: { chromatic: { disableSnapshot: true } },
};

export const Dark: Story = {
  parameters: { theme: "dark", chromatic: { disableSnapshot: true } },
};

/**
 * The real box with today's updates, for an account made long ago. It shows
 * once per browser: clear "regibee_updates_seen" in localStorage to see it again.
 */
export const ShowsOnce: Story = {
  render: () => <WhatsNewPopup joinedAt="2026-01-01T00:00:00Z" />,
  parameters: { chromatic: { disableSnapshot: true } },
};
