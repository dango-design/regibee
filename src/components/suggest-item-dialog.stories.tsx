import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, within } from "storybook/test";
import { SuggestItemDialog } from "./suggest-item-dialog";
import { waitForAnimations } from "@/stories/settle";

const mockAction = async () => {
  await new Promise((r) => setTimeout(r, 800));
  return undefined;
};

const meta: Meta<typeof SuggestItemDialog> = {
  title: "Components/SuggestItemDialog",
  component: SuggestItemDialog,
  parameters: { layout: "centered" },
  args: {
    action: mockAction,
  },
};
export default meta;
type Story = StoryObj<typeof SuggestItemDialog>;

// The dialog starts closed. Open it so the snapshot shows the form.
export const Default: Story = {
  args: {
    registryId: "registry-1",
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /suggest an item/i }));
    await screen.findByRole("dialog");
  },
};

/** A guest with no account. The form asks them to agree to the terms. */
export const SignedOut: Story = {
  args: {
    registryId: "registry-1",
    signedOut: true,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /suggest an item/i }));
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText(/^By sending this, you agree to our/)).toBeInTheDocument();
  },
};

/**
 * The connection dropped, so the action never answered. The dialog says so,
 * keeps what the guest typed, and Suggest item works again.
 */
export const NoAnswer: Story = {
  args: {
    registryId: "registry-1",
    action: fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /suggest an item/i }));
    const dialog = within(await screen.findByRole("dialog"));
    await waitForAnimations();
    await userEvent.type(dialog.getByRole("textbox", { name: /Item name/ }), "Wooden blocks");
    await userEvent.type(dialog.getByRole("textbox", { name: /Your Name/ }), "Alex Kim");
    await userEvent.type(dialog.getByRole("textbox", { name: /Your Email/ }), "alex@example.com");
    await userEvent.click(dialog.getByRole("button", { name: "Suggest item" }));
    await expect(await dialog.findByText("Something went wrong. Try again.")).toBeVisible();
    await expect(args.action).toHaveBeenCalledOnce();
    await expect(dialog.getByRole("button", { name: "Suggest item" })).toBeEnabled();
    await expect(dialog.getByRole("textbox", { name: /Item name/ })).toHaveValue("Wooden blocks");
  },
};
