import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { listHeader } from "@/lib/list-headers";
import { ProfileHeaderPicker } from "./profile-header-picker";

const meta: Meta<typeof ProfileHeaderPicker> = {
  title: "Components/ProfileHeaderPicker",
  component: ProfileHeaderPicker,
  parameters: { nextjs: { appDirectory: true } },
  args: {
    title: "Dorothy Gale",
    header: listHeader(),
    saveAction: fn(async () => ({ error: null })),
  },
};
export default meta;
type Story = StoryObj<typeof ProfileHeaderPicker>;

/** The dialog open: the band's colors and patterns. */
export const Open: Story = {
  args: { defaultOpen: true },
};

/** Picking a color and a pattern, then saving. */
export const PickAndSave: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Header" }));
    // The dialog opens outside the story.
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("radio", { name: "Lavender" }));
    await userEvent.click(dialog.getByRole("radio", { name: "Moon and stars" }));
    await expect(dialog.getByRole("radio", { name: "Moon and stars" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await expect(args.saveAction).toHaveBeenCalledWith({ color: "lavender", pattern: "dreams" });
  },
};
