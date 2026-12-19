import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { PasswordChangeForm } from "./password-change-form";
import { typeInto } from "@/stories/type-into";

const meta: Meta<typeof PasswordChangeForm> = {
  title: "Components/PasswordChangeForm",
  component: PasswordChangeForm,
  args: {
    email: "max@example.com",
    hasPassword: true,
    changeAction: async () => null,
    linkAction: async () => null,
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl p-6">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof PasswordChangeForm>;

// The labels hold a hidden asterisk, so an exact match on their text fails.
async function fill(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Change password" }));
  await typeInto(await canvas.findByLabelText(/^Current password/), "old-password");
  await typeInto(canvas.getByLabelText(/^New password/), "new-password");
  await typeInto(canvas.getByLabelText(/^Confirm new password/), "new-password");
  return canvas;
}

export const Default: Story = {};

/** After "Change password". */
export const Typing: Story = {
  play: async ({ canvasElement }) => {
    await fill(canvasElement);
  },
};

export const WrongCurrentPassword: Story = {
  args: { changeAction: async () => "That's not your current password." },
  play: async ({ canvasElement }) => {
    const canvas = await fill(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Change password" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("That's not your current password.");
  },
};

export const Changed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await fill(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Change password" }));
    await expect(await canvas.findByText("Your password was changed.")).toBeVisible();
    await expect(canvas.queryByLabelText(/^New password/)).toBeNull();
  },
};

/** An account made with Google or Apple. */
export const NoPasswordYet: Story = { args: { hasPassword: false } };

export const SettingTheFirst: Story = {
  args: { hasPassword: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Set a password" }));
    await expect(await canvas.findByLabelText(/^New password/)).toBeVisible();
    await expect(canvas.queryByLabelText(/^Current password/)).toBeNull();
  },
};
