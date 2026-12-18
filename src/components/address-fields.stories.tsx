import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { typeInto } from "@/stories/type-into";
import type { PlaceSuggestion } from "@/lib/place-search";
import { AddressFields } from "./address-fields";

// A mailing address, a field each (src/lib/address-parts.ts). Stories stand
// in for the server actions that ask Google.

const SUGGESTIONS: PlaceSuggestion[] = [
  { placeId: "story-oak-sf", name: "123 Oak Street", detail: "San Francisco, CA, USA", isBusiness: false },
  { placeId: "story-oak-oakland", name: "123 Oak Street", detail: "Oakland, CA, USA", isBusiness: false },
];

const suggestAction = async () => ({ suggestions: SUGGESTIONS });
const pickAction = async () => ({
  pick: { name: null, address: "123 Oak St\nSan Francisco, CA 94102", placeId: null },
});

function Fields({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="max-w-md space-y-4 pb-40">
      <AddressFields
        label="Shipping address"
        value={value}
        onChange={setValue}
        isRequired
        suggestAction={suggestAction}
        pickAction={pickAction}
      />
      <p className="whitespace-pre-line text-sm text-tertiary" data-testid="saved">
        {value}
      </p>
    </div>
  );
}

const meta: Meta<typeof Fields> = {
  title: "Components/AddressFields",
  component: Fields,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof Fields>;

/** An address saved as text, split into the fields. */
export const Saved: Story = {
  args: { initial: "Remi & Max Porter\n123 Oak Street\nApt 4B\nSan Francisco, CA 94102" },
};

/** Typing a street shows Google's suggestions under it. */
export const Suggestions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await typeInto(canvas.getByRole("combobox", { name: /Street address/ }), "123 oak");
    await expect(await canvas.findByRole("listbox", { name: "Suggested places" }, { timeout: 3000 })).toBeVisible();
    await expect(canvas.getByText("Google Maps")).toBeVisible();
  },
};

/** Picking one fills in the street, city, state and ZIP, and keeps the name and apartment. */
export const Picked: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await typeInto(canvas.getByRole("textbox", { name: /^Name/ }), "Remi");
    await typeInto(canvas.getByRole("textbox", { name: /^Apt/ }), "Apt 4B");
    await typeInto(canvas.getByRole("combobox", { name: /Street address/ }), "123 oak");
    await userEvent.click((await canvas.findAllByRole("option", {}, { timeout: 3000 }))[0]);
    await waitFor(() => expect(canvas.getByRole("textbox", { name: /^City/ })).toHaveValue("San Francisco"));
    await expect(canvas.getByRole("textbox", { name: "State" })).toHaveValue("CA");
    await expect(canvas.getByRole("textbox", { name: "ZIP code" })).toHaveValue("94102");
    await expect(canvas.getByTestId("saved").textContent).toBe("Remi\n123 Oak St\nApt 4B\nSan Francisco, CA 94102");
  },
};
