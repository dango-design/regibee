import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationDesignField, type InvitationDesign } from "./invitation-design-field";

// The invitation's design in the event form: a ready-made style, then the
// pattern on the band and the font of the name.

const meta: Meta<typeof InvitationDesignField> = {
  title: "Components/InvitationDesignField",
  component: InvitationDesignField,
  parameters: { layout: "padded" },
  args: { eventType: "birthday", hasPicture: false },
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

/** A birthday: its patterns come first. Picking a style sets the pattern and font too. */
export const Birthday: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The style comes before the pattern of the same name.
    await userEvent.click(canvas.getAllByRole("button", { name: /Confetti/ })[0]);
    await expect(canvas.getByRole("button", { name: "Playful" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** With a picture uploaded, the pattern says it shows only without one. */
export const WithPicture: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { hasPicture: true, eventType: "baby_shower" },
};
