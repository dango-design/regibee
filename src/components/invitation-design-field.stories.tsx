import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationDesignField, type InvitationDesign } from "./invitation-design-field";
import { DEFAULT_DESIGN, type EventDesign } from "@/lib/event-design";

// The invitation's look in the event form: a preview of its top, ready-made
// styles, and Customize for the color, the pattern on the band, the fonts,
// its shape and frame, the background and the countdown.

const meta: Meta<typeof InvitationDesignField> = {
  title: "Components/InvitationDesignField",
  component: InvitationDesignField,
  parameters: { layout: "padded" },
  args: { eventType: "birthday", title: "Maya's 30th", hasPicture: false },
  render: function Render(args) {
    const [value, setValue] = useState<InvitationDesign>({ color: "", pattern: "dots", font: "modern" });
    const [design, setDesign] = useState<EventDesign>(DEFAULT_DESIGN);
    return (
      <div className="max-w-xl">
        <InvitationDesignField {...args} value={value} onChange={setValue} design={design} onDesignChange={setDesign} />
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
    const nameFonts = within(canvas.getByRole("group", { name: "Font for the name" }));
    await expect(nameFonts.getByRole("button", { name: "Playful" })).toHaveAttribute("aria-pressed", "true");
    // Changing one part leaves the style.
    await userEvent.click(patterns.getByRole("button", { name: "Balloons" }));
    await expect(styles.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "false");
  },
};

/**
 * The band's icon, shape and frame, the font of its other words and the
 * background. On a background the sections' layout, border and opacity show
 * too. The preview shows all of it.
 */
export const CustomizingShapeAndBackground: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Garden party" }));
    await userEvent.click(canvas.getByRole("button", { name: "Customize" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Shape" })).getByRole("button", { name: "Arch" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Frame" })).getByRole("button", { name: "Double" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Icon" })).getByRole("button", { name: "Music" }));
    // Without a background, the sections keep their own look and have no settings.
    await expect(canvas.queryByRole("group", { name: "Sections" })).toBeNull();
    await userEvent.click(within(canvas.getByRole("group", { name: "Background" })).getByRole("button", { name: "Match" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Sections" })).getByRole("button", { name: "Sheet" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Border" })).getByRole("button", { name: "Shadow" }));
    await expect(canvas.getByRole("slider", { name: "Opacity" })).toHaveValue("55");
    const bodyFonts = within(canvas.getByRole("group", { name: "Font for the other words" }));
    await userEvent.click(bodyFonts.getByRole("button", { name: "Classic" }));
    await expect(bodyFonts.queryByRole("button", { name: "Script" })).toBeNull();
    // A style sets the whole look, so changing the shape leaves it.
    await expect(canvas.getByRole("button", { name: "Garden party" })).toHaveAttribute("aria-pressed", "false");
  },
};

/**
 * A potluck: Picnic, the style that suits it, comes first. More styles shows
 * the rest. A style sets the frame, the background and the other words' font
 * too.
 */
export const PotluckStyles: Story = {
  args: { eventType: "potluck", title: "Friendsgiving Potluck" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const styles = within(canvas.getByRole("group", { name: "Style" }));
    await expect(styles.getAllByRole("button")[0]).toHaveAccessibleName("Picnic");
    await expect(styles.queryByRole("button", { name: "Spooky" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "More styles" }));
    await expect(styles.getByRole("button", { name: "Spooky" })).toBeInTheDocument();
    await userEvent.click(styles.getByRole("button", { name: "Picnic" }));
    await expect(styles.getByRole("button", { name: "Picnic" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Customize" }));
    await expect(within(canvas.getByRole("group", { name: "Frame" })).getByRole("button", { name: "Dashed" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(within(canvas.getByRole("group", { name: "Pattern" })).getByRole("button", { name: "Gingham" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};

/** With a picture uploaded, the host picks where it goes: on top, behind it all, or in a frame. */
export const WithPicture: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { hasPicture: true, picture: "/samples/party-photo.svg", eventType: "baby_shower" },
};
