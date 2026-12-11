import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { QuantityField } from "./quantity-field";
import { typeInto } from "@/stories/type-into";

const meta: Meta<typeof QuantityField> = {
  title: "UI/QuantityField",
  component: QuantityField,
  parameters: { layout: "centered" },
  args: { label: "Quantity", defaultValue: 2, max: 4, hint: "4 of 6 available to gift" },
};
export default meta;
type Story = StoryObj<typeof QuantityField>;

/** − and + change the number. The number can be typed too. */
export const Default: Story = {};

/**
 * A typed number past the most goes back to the most on Enter, or when the
 * field loses focus. At the most, + is grayed out.
 */
export const TypedPastTheMost: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = canvas.getByRole("textbox", { name: /Quantity/ });
    await userEvent.clear(field);
    await typeInto(field, "12{Enter}");
    await expect(field).toHaveValue("4");
    await expect(canvas.getByRole("button", { name: /^Increase/ })).toBeDisabled();
  },
};
