import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { defaultAccent, storeListDesign } from "@/lib/list-design";
import { BABY_LIST, CHRISTMAS_LIST, pickedDesign } from "./list-design-samples";
import { ListDesigner } from "./list-designer";

// The Design button on a list's own page, and the designer it opens. The
// preview is in a window of its own, so a story reads it from the frame.

const meta: Meta<typeof ListDesigner> = {
  title: "Components/ListDesigner",
  component: ListDesigner,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  args: {
    registryId: "reg-1",
    list: BABY_LIST,
    design: null,
    header: { color: "rose", pattern: "animals" },
    photoUrl: null,
    occasion: "baby",
    defaultOpen: true,
    saveAction: fn(async () => ({ error: null })),
    savePhoto: fn(async () => ({ error: null })),
  },
};
export default meta;
type Story = StoryObj<typeof ListDesigner>;

const styleAccentOf = (id: string) => defaultAccent(pickedDesign(id))!;

/** The preview's page, once it has drawn. */
async function preview(): Promise<ReturnType<typeof within>> {
  const frame = await waitFor(() => {
    const body = (document.querySelector('iframe[title="Preview"]') as HTMLIFrameElement | null)?.contentDocument?.body;
    if (!body?.querySelector("h1")) throw new Error("The preview hasn't drawn yet");
    return body;
  });
  return within(frame);
}

/** Opens on the ready-made designs, with a baby registry's first. The preview shows the page as it is now. */
export const Open: Story = {
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await expect(within(dialog.getByRole("group", { name: "Designs" })).getAllByRole("button")[0]).toHaveAccessibleName("Current design");
    await expect(within(dialog.getByRole("group", { name: "Designs" })).getAllByRole("button")[1]).toHaveAccessibleName("Sleepy moon");
    await expect((await preview()).getByRole("heading", { level: 1 })).toHaveTextContent("Remi & Max's Baby Registry");
  },
};

/** Picking a design shows it in the preview, and Done saves it. */
export const PickAndSave: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ args }) => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Woodland friends" }));
    await preview();
    await userEvent.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(args.saveAction).toHaveBeenCalledWith("reg-1", storeListDesign(pickedDesign("paper-woodland"))));
    await expect(args.savePhoto).not.toHaveBeenCalled();
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
  },
};

/** Nothing changed, so Done only closes it. */
export const DoneWithoutChanges: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ args }) => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await expect(args.saveAction).not.toHaveBeenCalled();
  },
};

/** The parts of a list's page. A wishlist has no Motion, and its gifts always sit on a sheet on a scene. */
export const Parts: Story = {
  args: {
    list: CHRISTMAS_LIST,
    design: pickedDesign("painted-winter"),
    occasion: null,
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await expect(dialog.queryByRole("tab", { name: "Motion" })).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: /^Gifts: / }));
    await expect(dialog.queryByRole("group", { name: "Boxes" })).toBeNull();
    await expect(dialog.getByRole("slider", { name: "Fill" })).toHaveValue("95");
    await userEvent.click(dialog.getByRole("button", { name: /^Background: / }));
    await preview();
  },
};

/** With the accent on Default, it follows the scene. One picked by hand stays until Default is picked again. */
export const AccentFollowsScene: Story = {
  args: { design: pickedDesign("painted-evening") },
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    const open = (name: string) => userEvent.click(dialog.getByRole("button", { name: new RegExp(`^${name}: `) }));
    const accent = () => within(dialog.getByRole("group", { name: "Button color" }));
    const byDefault = () => accent().getByRole("button", { name: "Default" });
    // Only one row is open at a time.
    const scene = async (name: string) => {
      await open("Background");
      const more = dialog.queryByRole("button", { name: "More scenes" });
      if (more) await userEvent.click(more);
      await userEvent.click(within(dialog.getByRole("group", { name: "Scene" })).getByRole("button", { name }));
      await open("Buttons");
    };
    await open("Buttons");
    await expect(byDefault()).toHaveStyle({ backgroundColor: styleAccentOf("painted-evening") });
    await scene("Cabin in the snow");
    await expect(byDefault()).toHaveStyle({ backgroundColor: styleAccentOf("painted-winter") });

    await userEvent.click(accent().getByRole("button", { name: "Coral" }));
    await scene("Duck pond");
    await expect(accent().getByRole("button", { name: "Coral" })).toHaveAttribute("aria-pressed", "true");
    await expect(byDefault()).toHaveStyle({ backgroundColor: styleAccentOf("painted-ducks") });

    await userEvent.click(byDefault());
    await scene("Woodland friends");
    await expect(byDefault()).toHaveAttribute("aria-pressed", "true");
    await expect(byDefault()).toHaveStyle({ backgroundColor: styleAccentOf("paper-woodland") });
  },
};

/** A save that fails says why and keeps the designer open. */
export const SaveFails: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { saveAction: fn(async () => ({ error: "Registry not found" })) },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Woodland friends" }));
    await userEvent.click(dialog.getByRole("button", { name: "Done" }));
    await expect(await dialog.findByRole("alert")).toHaveTextContent("Registry not found");
  },
};
