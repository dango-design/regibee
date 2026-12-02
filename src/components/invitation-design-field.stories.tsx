import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationDesignField, type InvitationDesign } from "./invitation-design-field";

// The invitation's look in the event form: a preview of its top, ready-made
// styles, and Customize for the color, the pattern on the band and the font
// of the name.

const meta: Meta<typeof InvitationDesignField> = {
  title: "Components/InvitationDesignField",
  component: InvitationDesignField,
  parameters: { layout: "padded" },
  args: { eventType: "birthday", title: "Maya's 30th", hasPicture: false },
  render: function Render(args) {
    const [value, setValue] = useState<InvitationDesign>({ color: "", pattern: "dots", font: "modern" });
    return (
      <div className="max-w-xl">
        <InvitationDesignField {...args} value={value} onChange={setValue} />
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<typeof InvitationDesignField>;

/** A birthday. Picking a style sets the color, the pattern and the font, and the preview shows it. */
export const Birthday: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Confetti" }));
    await expect(canvas.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.queryByRole("group", { name: "Pattern" })).not.toBeInTheDocument();
  },
};

/** Customize opens the color, the patterns as named pictures, and the fonts. A birthday's patterns come first. */
export const Customizing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const styles = within(canvas.getByRole("group", { name: "Style" }));
    await userEvent.click(styles.getByRole("button", { name: "Confetti" }));
    await userEvent.click(canvas.getByRole("button", { name: "Customize" }));
    const patterns = within(canvas.getByRole("group", { name: "Pattern" }));
    await expect(patterns.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "Playful" })).toHaveAttribute("aria-pressed", "true");
    // Changing one part leaves the style.
    await userEvent.click(patterns.getByRole("button", { name: "Balloons" }));
    await expect(styles.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "false");
  },
};

/** With a picture uploaded, the preview says guests see the picture instead. */
export const WithPicture: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { hasPicture: true, eventType: "baby_shower" },
};
