import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { GiftHoldCard } from "./gift-hold-card";

const save = async () => ({ error: null });

const meta: Meta<typeof GiftHoldCard> = {
  title: "Components/GiftHoldCard",
  component: GiftHoldCard,
  decorators: [(Story) => <div className="mx-auto max-w-2xl p-4"><Story /></div>],
  args: { registryId: "reg-1", hours: 24, saveAction: save },
};
export default meta;
type Story = StoryObj<typeof GiftHoldCard>;

// A list that hasn't picked holds for 24 hours.
export const Default: Story = {};

// The choices, opened with Change.
export const Choices: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Change hold a reserved gift for" }));
    // The dialog opens at the end of the page, outside the story's canvas, and fades in.
    await waitFor(() => expect(within(document.body).getByRole("radio", { name: "1 week" })).toBeVisible(), {
      timeout: 5000,
    });
  },
};

// A list that holds for a week.
export const OneWeek: Story = {
  args: { hours: 168 },
  parameters: { chromatic: { disableSnapshot: true } },
};

// Saving failed, so the old choice comes back with the error.
export const SaveFailed: Story = {
  args: { saveAction: async () => ({ error: "Not authorized" }) },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Change hold a reserved gift for" }));
    await userEvent.click(await within(document.body).findByRole("radio", { name: "3 days" }));
    await expect(await within(canvasElement).findByText("Not authorized")).toBeVisible();
  },
};
