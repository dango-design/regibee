import type { Meta, StoryObj } from "@storybook/react";
import { Shot, type ShotId } from "./product-shots";

// The pictures of Regibee on the home page and the occasion pages. Those show a
// few at a time, so this has the rest.

const IDS: ShotId[] = [
  "birthday",
  "birthdayParty",
  "birthdayGuests",
  "weddingGuests",
  "christmasSignup",
  "potluck",
  "potluckSignup",
  "potluckGuests",
  "gameNight",
  "housewarming",
  "reunion",
  "showerGuests",
  "child",
  "checklist",
  "nameDraw",
];

const meta: Meta = {
  title: "Components/ProductShots",
  parameters: { layout: "padded" },
};
export default meta;

export const All: StoryObj = {
  render: () => (
    <div className="grid grid-cols-3 items-start gap-8">
      {IDS.map((id) => (
        <Shot key={id} id={id} className="w-80" />
      ))}
    </div>
  ),
};
