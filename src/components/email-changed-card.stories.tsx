import type { Meta, StoryObj } from "@storybook/react";
import { EmailChangedCard } from "./email-changed-card";

const meta: Meta<typeof EmailChangedCard> = {
  title: "Pages/Email changed",
  component: EmailChangedCard,
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof EmailChangedCard>;

/** The link opened in a browser that's signed in. */
export const Changed: Story = {
  args: { signedIn: true },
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
