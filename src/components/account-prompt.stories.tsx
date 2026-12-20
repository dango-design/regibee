import type { Meta, StoryObj } from "@storybook/react";
import { expect } from "storybook/test";
import { AccountPrompt } from "./account-prompt";
import { ACCOUNT_PROMPT_CLOSED_KEY } from "@/lib/account-prompt";
import { PHONE_MODES } from "@/stories/viewports";

// The card that offers a signed-out guest a free account, after they RSVP or
// give a gift. The RSVP form, the gift dialogs and a list's page show it.

const meta: Meta<typeof AccountPrompt> = {
  title: "Components/AccountPrompt",
  component: AccountPrompt,
  parameters: { layout: "padded" },
  args: {
    context: "rsvp",
    returnTo: "/e/holiday-party-abc123?g=token-g4",
    email: "fiyero@example.com",
  },
  // Closing it is saved in the browser, so each story starts with it open.
  beforeEach: () => {
    localStorage.removeItem(ACCOUNT_PROMPT_CLOSED_KEY);
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AccountPrompt>;

/** Under a guest's RSVP, on the invitation. */
export const AfterRsvp: Story = {};

/** Under an RSVP to a meal train, or to an event with no occasion: it may be a memorial. */
export const AfterQuietRsvp: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { context: "quiet" },
};

/** On a list's page, once a signed-out guest has given a gift there. */
export const AfterGift: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { context: "gift", returnTo: "/r/remi-and-max-abc123", email: null },
};

/** With more than one gift on the list. */
export const AfterSeveralGifts: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { ...AfterGift.args, giftCount: 2 },
};

/** In a gift's thank-you step, under Done. It has no X: Done closes the dialog. */
export const InThankYou: Story = {
  args: { context: "gift", variant: "compact", returnTo: "/r/remi-and-max-abc123", email: "alex@example.com" },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};

export const AfterRsvpOnAPhone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

/** The X hides it, and it stays hidden in this browser. */
export const Closed: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    await expect(canvas.queryByRole("heading", { name: "Planning something too?" })).toBeNull();
    await expect(localStorage.getItem(ACCOUNT_PROMPT_CLOSED_KEY)).toBe("1");
  },
};
