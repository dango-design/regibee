import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { EmailChangeForm } from "./email-change-form";
import { typeInto } from "@/stories/type-into";

const meta: Meta<typeof EmailChangeForm> = {
  title: "Components/EmailChangeForm",
  component: EmailChangeForm,
  args: {
    email: { address: "max@example.com", pending: null, ended: false },
    changeAction: async () => undefined,
    cancelAction: async () => undefined,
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

type Story = StoryObj<typeof EmailChangeForm>;

export const Default: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
};

/** After "Change email address". */
export const Typing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Change email address" }));
    await typeInto(await canvas.findByRole("textbox", { name: "New email address" }), "max.new@example.com");
  },
};

/** The link is out and hasn't been opened. */
export const Waiting: Story = {
  args: { email: { address: "max@example.com", pending: "max.new@example.com", ended: false } },
};

export const LinkEnded: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { email: { address: "max@example.com", pending: "max.new@example.com", ended: true } },
};

/** Another account has the address. */
export const Refused: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    changeAction: async () => ({
      error:
        "That address can't be used for this account. If you have another Regibee account with it, sign in to that one instead.",
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Change email address" }));
    await typeInto(await canvas.findByRole("textbox", { name: "New email address" }), "taken@example.com");
    await userEvent.click(canvas.getByRole("button", { name: "Send link" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("can't be used for this account");
  },
};
