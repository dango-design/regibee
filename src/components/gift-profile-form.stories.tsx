import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { GiftProfileForm } from "./gift-profile-form";
import { PHONE_MODES } from "@/stories/viewports";
import { typeInto } from "@/stories/type-into";

const mockSave = async () => {
  await new Promise((r) => setTimeout(r, 300));
  return { success: true };
};

const meta: Meta<typeof GiftProfileForm> = {
  title: "Components/GiftProfileForm",
  component: GiftProfileForm,
  args: { onSave: mockSave },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-xl p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof GiftProfileForm>;

// Nothing filled in yet: the birthday row asks for one.
export const Empty: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { initial: {} },
};

const glinda = {
  audience: { birthday: "everyone", sizes: "private" },
  birthday: { month: 3, day: 3 },
  sizes: { tops: "M", bottoms: "30 x 32", shoes: "8.5", other: "Ring 6" },
  colors: "Soft pink, silver, anything sparkly",
  likes: ["Bubbles", "Tea", "Gardening", "Poetry", "Board games"],
  skip: ["Candles", "Mugs"],
  notes: "Trying to own less, so experiences are always welcome.",
} as const;

// Glinda's profile, with every field filled in. She shows her birthday to
// everyone and keeps her sizes to herself: each part's top right shows it.
export const Filled: Story = {
  args: { initial: { ...glinda, likes: [...glinda.likes], skip: [...glinda.skip] } },
};

// The choices for who sees her birthday, with Everyone checked.
export const BirthdayAudience: Story = {
  args: Filled.args,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Who sees your birthday: Everyone" }));
    const dialog = within(document.body);
    await waitFor(() => expect(dialog.getByRole("dialog", { name: "Who can see your birthday?" })).toBeVisible());
    await expect(dialog.getByRole("radio", { name: /Everyone/ })).toBeChecked();
    await expect(dialog.getByText(/get a reminder 10 days before/)).toBeVisible();
  },
};

// Picking a choice saves it straight away and says so.
export const AudienceSaves: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: Filled.args,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Who sees your sizes: Only me" }));
    const dialog = within(document.body);
    await waitFor(() => expect(dialog.getByRole("radio", { name: /Friends/ })).toBeVisible());
    await userEvent.click(dialog.getByRole("radio", { name: /Friends/ }));
    await waitFor(() => expect(canvas.getByRole("button", { name: "Who sees your sizes: Friends" })).toBeVisible());
    await waitFor(() => expect(canvas.getByText("Saved")).toBeVisible());
  },
};

// The birthday's dialog, with its month and day, Done, and Remove birthday.
export const BirthdayDialog: Story = {
  args: Filled.args,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Birthday: March 3/ }));
    const dialog = within(document.body);
    await waitFor(() => expect(dialog.getByRole("dialog", { name: "Birthday" })).toBeVisible());
    await expect(dialog.getByRole("button", { name: "Remove birthday" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Done" })).toBeEnabled();
  },
};

// Text waits for Save, which turns on once something changes.
export const TextWaitsForSave: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: Filled.args,
  play: async ({ canvas }) => {
    const save = canvas.getByRole("button", { name: "Save" });
    await expect(save).toBeDisabled();
    await typeInto(canvas.getByRole("textbox", { name: "Shoes" }), "5");
    await expect(save).toBeEnabled();
    await userEvent.click(save);
    await waitFor(() => expect(canvas.getByText("Saved")).toBeVisible());
    await expect(save).toBeDisabled();
  },
};

// On the settings page of a list managed for someone else: the headings name Toto,
// and there are no choices of who sees each part.
export const ForSomeoneElse: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    child: { name: "Toto" },
    initial: {
      birthday: { month: 11, day: 20 },
      sizes: { tops: "4T", shoes: "Toddler 9" },
      likes: ["Dinosaurs", "Picture books"],
      skip: ["Anything with small parts"],
    },
  },
};

// The same, on a list with no name to show: "Their sizes".
export const ForSomeoneUnnamed: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { child: { name: null }, initial: {} },
};

// A phone-sized screen.
export const Mobile: Story = {
  ...Filled,
  parameters: { ...Filled.parameters, chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};
