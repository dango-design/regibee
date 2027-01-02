import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { EventPhotos } from "./event-photos";
import { waitForAnimations } from "@/stories/settle";
import type { AlbumPhoto } from "@/lib/event-photos";

/** A made-up photo: a plain color, so the picture is the same every time. */
function picture(color: string, width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${color}"/><circle cx="50%" cy="60%" r="18%" fill="#ffffff" fill-opacity="0.6"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const photos: AlbumPhoto[] = [
  ["#f9b8b9", "Glinda", 1600, 1200],
  ["#a0e4d4", "Elphaba", 1200, 1600],
  ["#f9eb80", "Nessa", 1600, 900],
  ["#d9c8f0", "Glinda", 1600, 1600],
  ["#ffd2b3", "Boq", 1600, 1200],
].map(([color, name, width, height], i) => ({
  id: `p${i}`,
  name: name as string,
  width: width as number,
  height: height as number,
  url: picture(color as string, width as number, height as number),
  smallUrl: picture(color as string, 400, 400),
  mine: name === "Glinda",
}));

const meta: Meta<typeof EventPhotos> = {
  title: "Components/EventPhotos",
  component: EventPhotos,
  parameters: { layout: "padded" },
  args: {
    slug: "max-turns-30",
    token: "token-glinda",
    album: { photos, canAdd: true, canModerate: false },
    uploadAction: fn(async () => ({ error: "This is a story, so nothing was added." })),
    removeAction: fn(async () => ({ error: null })),
    reportAction: fn(async () => ({ error: null })),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventPhotos>;

/** A guest on their own link, after the party. */
export const Guest: Story = {};

/** The day of the event, before anyone has added a photo. A guest with no account agrees to the terms. */
export const Empty: Story = {
  args: { album: { photos: [], canAdd: true, canModerate: false }, signedOut: true },
};

/** A photo opens large, with who added it. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Open photo 2 of 5, from Elphaba" }));
    await within(document.body).findByRole("dialog", { name: "From Elphaba" });
    await waitForAnimations();
  },
};

/** A host can remove anyone's photo. It asks first. */
export const HostRemoves: Story = {
  args: { token: null, album: { photos, canAdd: true, canModerate: true } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Open photo 2 of 5, from Elphaba" }));
    const page = within(document.body);
    await userEvent.click(await page.findByRole("button", { name: "More actions for this photo" }));
    await userEvent.click(await page.findByRole("menuitem", { name: "Remove photo" }));
    await expect(await page.findByText("Remove this photo for everyone?")).toBeVisible();
    await expect(args.removeAction).not.toHaveBeenCalled();
    await waitForAnimations();
  },
};
