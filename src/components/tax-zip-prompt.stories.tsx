import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, within } from "storybook/test";
import { TaxZipPrompt } from "./tax-zip-prompt";

const meta: Meta<typeof TaxZipPrompt> = {
  title: "Components/TaxZipPrompt",
  component: TaxZipPrompt,
  parameters: { layout: "padded" },
  args: {
    registryId: "demo",
    price: "129.99",
    onSaved: () => {},
    saveAction: async (_registryId, zipCode) => ({
      error: null,
      zipCode,
      tax: { priceWithTax: "141.20", taxRate: 0.0863 },
    }),
  },
};
export default meta;
type Story = StoryObj<typeof TaxZipPrompt>;

// As the item dialogs show it under "Bought early", on a list with no zip code.
export const Empty: Story = {};

// A zip code the tax estimate doesn't know.
export const UnknownZip: Story = {
  args: { saveAction: async () => ({ error: "We don't know that zip code." }) },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // fireEvent.input sets the value the way React expects. user-event's typing doesn't reach it here.
    fireEvent.input(canvas.getByRole("textbox", { name: /Zip code, to add sales tax/ }), { target: { value: "00000" } });
    await expect(await canvas.findByText("We don't know that zip code.")).toBeVisible();
  },
};
