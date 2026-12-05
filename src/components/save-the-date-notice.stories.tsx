import type { Meta, StoryObj } from "@storybook/react";
import { SaveTheDateNotice } from "./save-the-date-notice";

/** In place of the RSVP form, for a guest who has only a save the date so far. */
const meta: Meta<typeof SaveTheDateNotice> = {
  title: "Components/SaveTheDateNotice",
  component: SaveTheDateNotice,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof SaveTheDateNotice> = {};
