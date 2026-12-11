import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, fn, userEvent, waitFor, within } from "storybook/test";
import { CreateRegistryForm } from "./create-registry-form";
import { leadsTo } from "@/stories/flows/flow-edges";
import { typeInto } from "@/stories/type-into";

// Sections open and close with a 200ms transition. Wait for it to end so the
// snapshot shows the finished layout.
const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

// Replaces a text field's value by typing, with typeInto, so it also works
// when the preview frame doesn't have focus (see src/stories/type-into.ts).
const fill = (field: HTMLElement, value: string) => typeInto(field, value, { replace: true });

const region = (canvasElement: HTMLElement, name: RegExp) =>
  within(canvasElement).getByRole("region", { name });

const isOpen = (canvasElement: HTMLElement, name: RegExp) =>
  expect(within(canvasElement).getByRole("button", { name, expanded: true })).toBeInTheDocument();

const meta: Meta<typeof CreateRegistryForm> = {
  title: "Components/CreateRegistryForm",
  component: CreateRegistryForm,
  parameters: { layout: "fullscreen" },
  args: {
    createAction: fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return { error: "This is a story, so nothing was saved." };
    }),
  },
};
export default meta;
type Story = StoryObj<typeof CreateRegistryForm>;

export const FirstStep: Story = { parameters: { chromatic: { disableSnapshot: false } } };

// Guests have no profile page, so the privacy section has no "Show on my
// profile" checkbox.
export const Guest: Story = {
  args: { canListOnProfile: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Who can open it/ }));
    await expect(canvas.queryByRole("checkbox", { name: /profile|follow/ })).toBeNull();
    await settle();
  },
};

// New lists start as "Anyone with the link". Picking Private takes away the
// profile choice, since private lists can't be on a profile.
export const PrivateList: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Who can open it/ }));
    await expect(canvas.getByRole("button", { name: /Anyone with the link/ })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: /Who sees it on your profile/ })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Private/ }));
    await expect(canvas.getByText("Private lists don't show on your profile.")).toBeVisible();
    await settle();
  },
};

// Choosing "Something else" shows the occasions. Picking one moves on to the name.
export const PersonalOccasions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Something else/ }));
    await expect(canvas.getByRole("button", { name: "Birthday" })).toBeVisible();
    await settle();
  },
};

// Clicking "A baby" closes the first section and puts the cursor in the name field.
export const NameStep: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^A baby/ }));
    await waitFor(() => expect(canvas.getByLabelText(/Registry name/)).toHaveFocus());
    await isOpen(canvasElement, /Name and date/);
    await settle();
  },
};

// "Baby registry" on the New page opens the form with A baby already chosen,
// on the name.
export const StartedAsBabyRegistry: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "pages-registry-management--default", via: "Create registry" },
    ),
  },
  args: { startType: "baby" },
  play: async ({ canvasElement }) => {
    await isOpen(canvasElement, /Name and date/);
    await expect(within(canvasElement).getByRole("button", { name: /What's it for/ })).toHaveTextContent("A baby");
  },
};

// "Wishlist" on the New page opens on the occasions, with Something else chosen.
export const StartedAsWishlist: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { startType: "personal" },
  play: async ({ canvasElement }) => {
    await isOpen(canvasElement, /What's it for/);
    await expect(within(canvasElement).getByRole("button", { name: /^Something else/ })).toHaveAttribute("aria-pressed", "true");
  },
};

// Pressing Create with no name opens the name section and shows the error.
export const MissingName: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Create registry" }));
    await waitFor(() => expect(canvas.getByLabelText(/Registry name/)).toHaveFocus());
    await expect(canvas.getByText("Give your registry a name.")).toBeVisible();
    await settle();
  },
};

// The whole flow: pick a type, name it, keep the privacy defaults, skip the
// welcome message, add a Venmo handle, then type a zip code, which finishes
// the last section by itself. Every section ends up closed with a summary.
export const AllStepsDone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: /^A baby/ }));
    const title = canvas.getByLabelText(/Registry name/);
    await waitFor(() => expect(title).toHaveFocus());
    await fill(title, "Remi & Max's Baby Registry");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => isOpen(canvasElement, /Who can open it/));
    await userEvent.click(
      within(region(canvasElement, /Who can open it/)).getByRole("button", { name: "Continue" }),
    );

    await waitFor(() => isOpen(canvasElement, /Welcome message/));
    await userEvent.click(
      within(region(canvasElement, /Welcome message/)).getByRole("button", { name: "Skip" }),
    );

    await waitFor(() => isOpen(canvasElement, /Payments and sales tax/));
    await fill(canvas.getByLabelText(/Venmo/), "@remi-and-max");
    // A full zip code moves focus to Create registry while React is still
    // handling the input. If that blurs a field user-event typed in, its own
    // change event on blur lands in the middle of React's work and React
    // throws. So click the zip code first, which blurs Venmo safely, and set
    // the whole zip code at once.
    const zip = canvas.getByLabelText(/Zip code/);
    await userEvent.click(zip);
    fireEvent.input(zip, { target: { value: "94110" } });

    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Create registry" })).toHaveFocus(),
    );
    await settle();
  },
};
