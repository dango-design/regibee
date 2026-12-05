import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { PhotoPlacementField } from "./photo-placement-field";
import type { PhotoPlacement } from "@/lib/event-design";

// Where the host's photo goes on the invitation, in the designer's Cover row.

const meta: Meta<typeof PhotoPlacementField> = {
  title: "Components/PhotoPlacementField",
  component: PhotoPlacementField,
  parameters: { layout: "padded" },
  args: { picture: "/samples/party-photo.svg" },
  render: function Render(args) {
    const [value, setValue] = useState<PhotoPlacement>("top");
    return (
      <div className="max-w-sm">
        <PhotoPlacementField {...args} value={value} onChange={setValue} />
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<typeof PhotoPlacementField>;

/** The three places, with the host's photo in each small picture. Picking one marks it. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "On top" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Behind it all" }));
    await expect(canvas.getByRole("button", { name: "Behind it all" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "On top" })).toHaveAttribute("aria-pressed", "false");
  },
};

/** In dark mode. */
export const Dark: Story = {
  parameters: { theme: "dark", chromatic: { disableSnapshot: true } },
};
