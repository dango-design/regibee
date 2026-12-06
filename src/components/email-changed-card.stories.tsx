import type { Meta, StoryObj } from "@storybook/react";
import { EmailChangedCard } from "./email-changed-card";

const meta: Meta<typeof EmailChangedCard> = {
  title: "Pages/Email changed",
  component: EmailChangedCard,
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof EmailChangedCard>;

/** The link opened in the browser that asked for the change. */
export const Changed: Story = {
  args: { address: "max.new@example.com", signedIn: true },
};

/** Opened in a browser that isn't signed in, or after asking from the phone app. */
export const SignedOut: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { signedIn: false },
};

export const LinkEnded: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { failed: true, signedIn: true },
};
