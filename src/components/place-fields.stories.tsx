import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { PlaceFields, type PlaceValue } from "./place-fields";
import type { PlaceSuggestion } from "@/lib/place-search";

// The Place and Address fields in the event form (src/components/event-form.tsx),
// with suggestions from Google. Stories stand in for the server actions.

const SUGGESTIONS: PlaceSuggestion[] = [
  { placeId: "story-costco-mountain-view", name: "Costco Wholesale", detail: "North Rengstorff Avenue, Mountain View, CA, USA", isBusiness: true },
  { placeId: "story-costco-sunnyvale", name: "Costco Wholesale", detail: "Kifer Road, Sunnyvale, CA, USA", isBusiness: true },
  { placeId: "story-costco-way", name: "Costco Way", detail: "Gilroy, CA, USA", isBusiness: false },
];

const ADDRESSES: Record<string, string> = {
  "story-costco-mountain-view": "1000 N Rengstorff Ave, Mountain View, CA 94043, USA",
  "story-costco-sunnyvale": "150 Lawrence Station Rd, Sunnyvale, CA 94086, USA",
  "story-costco-way": "Costco Way, Gilroy, CA 95020, USA",
};

const suggestAction = async () => ({ suggestions: SUGGESTIONS });
const pickAction = async (suggestion: PlaceSuggestion) => ({
  pick: {
    name: suggestion.isBusiness ? suggestion.name : null,
    address: ADDRESSES[suggestion.placeId].replace(", USA", "").replace(/, /, "\n"),
    placeId: suggestion.isBusiness ? suggestion.placeId : null,
  },
});

function Fields({ addressOnly }: { addressOnly?: boolean }) {
  const [value, setValue] = useState<PlaceValue>({ name: "", address: "", placeId: null });
  return (
    <div className="grid max-w-xl gap-5 pb-72">
      <PlaceFields
        value={value}
        onChange={setValue}
        addressOnly={addressOnly}
        addressLabel={addressOnly ? "Drop-off address" : undefined}
        addressHint={addressOnly ? "Only people who sign up for a day see it." : "Only people with the event link see it."}
        namePlaceholder={`e.g., "Grandma's house"`}
        suggestAction={suggestAction}
        pickAction={pickAction}
      />
      <p className="text-sm text-tertiary" data-testid="place-id">
        {value.placeId ? `Google place: ${value.placeId}` : "No Google place"}
      </p>
    </div>
  );
}

const meta: Meta<typeof Fields> = {
  title: "Components/PlaceFields",
  component: Fields,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof Fields>;

/** Typing a store's name shows Google's suggestions under the field. */
export const Suggestions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const place = canvas.getByRole("combobox", { name: "Place" });
    fireEvent.change(place, { target: { value: "costco" } });
    await expect(await canvas.findByRole("listbox", { name: "Suggested places" }, { timeout: 3000 })).toBeVisible();
    await expect(canvas.getAllByRole("option")).toHaveLength(3);
    await expect(canvas.getByText("Google Maps")).toBeVisible();
  },
};

/** Picking a business fills in its name and address, and keeps Google's place id for the maps link. */
export const PickedBusiness: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    fireEvent.change(canvas.getByRole("combobox", { name: "Place" }), { target: { value: "costco" } });
    const options = await canvas.findAllByRole("option", {}, { timeout: 3000 });
    await userEvent.click(options[0]);
    await waitFor(() => expect(canvas.getByRole("combobox", { name: "Place" })).toHaveValue("Costco Wholesale"));
    await expect(canvas.getByRole("textbox", { name: /Address/ })).toHaveValue("1000 N Rengstorff Ave\nMountain View, CA 94043");
    await expect(canvas.getByTestId("place-id")).toHaveTextContent("story-costco-mountain-view");
  },
};

/** Typing over a picked place by hand drops Google's id, so the maps link searches the address. */
export const TypedOverPick: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    fireEvent.change(canvas.getByRole("combobox", { name: "Place" }), { target: { value: "costco" } });
    await userEvent.click((await canvas.findAllByRole("option", {}, { timeout: 3000 }))[0]);
    await waitFor(() => expect(canvas.getByTestId("place-id")).toHaveTextContent("story-costco-mountain-view"));
    fireEvent.change(canvas.getByRole("combobox", { name: "Place" }), { target: { value: "Sandra and Chris'" } });
    await expect(canvas.getByTestId("place-id")).toHaveTextContent("No Google place");
  },
};
