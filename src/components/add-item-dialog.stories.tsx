import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor } from "storybook/test";
import { typeInto } from "@/stories/type-into";
import { AddItemDialog } from "./add-item-dialog";
import { leadsTo } from "@/stories/flows/flow-edges";

const DEMO_CATEGORIES = [
  { id: "cat-1", name: "Nursery & Sleep" },
  { id: "cat-2", name: "Feeding" },
  { id: "cat-3", name: "Diapering" },
  { id: "cat-4", name: "Gear & Travel" },
  { id: "cat-5", name: "Bath" },
  { id: "cat-6", name: "Clothing" },
  { id: "cat-7", name: "Health & Safety" },
  { id: "cat-8", name: "Toys & Books" },
  { id: "cat-9", name: "Maternity & Postpartum" },
  { id: "cat-10", name: "Gifts & Extras" },
];

const meta: Meta<typeof AddItemDialog> = {
  title: "Components/AddItemDialog",
  component: AddItemDialog,
  parameters: {
    layout: "centered",
  },
};
export default meta;
type Story = StoryObj<typeof AddItemDialog>;

// The dialog starts closed. Open it so the snapshot shows the form.
export const Default: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-listsetupcard--first-item-added", via: "Add item" },
  ) },
  args: {
    registryId: "demo",
    categories: DEMO_CATEGORIES,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /add item/i }));
    await screen.findByRole("dialog");
  },
};

// Without a photo, the new item gets a gift picture guessed from its name,
// which the owner can change.
export const PictureFromTheName: Story = {
  args: Default.args,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /add item/i }));
    await screen.findByRole("dialog");
    await typeInto(await screen.findByRole("textbox", { name: /item name/i }), "Wooden stacking blocks");
    await userEvent.click(await screen.findByRole("button", { name: "Change" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Toys" })).toHaveAttribute("aria-pressed", "true"));
  },
};

// On a phone the dialog is a sheet from the bottom edge. The link field takes
// the full width with Paste link and Fetch under it, and Cancel and Add item
// stay in a bar at the bottom while the form scrolls.
export const Phone: Story = {
  ...Default,
  parameters: { storyScreenshot: { skip: true } },
  globals: { viewport: { value: "mobile1" } },
};

// From the Saved tab: "Save an item" asks which list first, starting on the
// owner's wishlist. Each list brings its own categories.
export const SaveTo: Story = {
  name: "Save to a list",
  args: {
    registryId: "wishlist",
    categories: [],
    registryType: "personal",
    eventType: "other",
    saveTo: [
      { id: "wishlist", title: "Sam's Wishlist", categories: [], registryType: "personal", eventType: "other" },
      { id: "birthday", title: "Sam Turns 30", categories: [], registryType: "personal", eventType: "birthday" },
      { id: "baby", title: "Sam & Alex's Baby Registry", categories: DEMO_CATEGORIES, registryType: "baby", eventType: null },
    ],
    trigger: <button type="button">Save an item</button>,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /save an item/i }));
    await screen.findByRole("dialog");
  },
};

// The link is for a product that's already on the list from another store. It's
// only a warning: the button still adds it.
export const AlreadyOnTheList: Story = {
  args: {
    ...Default.args,
    findSameItem: async () => ({
      same: { id: "hatch", title: "Hatch Rest Baby Sound Machine", by: "barcode", store: "Target" },
    }),
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /add item/i }));
    const link = await screen.findByRole("textbox", { name: "Product link" });
    await typeInto(link, "https://shop.example/hatch-rest");
    await userEvent.tab();
    await screen.findByRole("button", { name: "Add it anyway" }, { timeout: 5000 });
  },
};
