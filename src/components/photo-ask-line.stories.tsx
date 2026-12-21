import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent } from "storybook/test";
import { PhotoAskLine } from "./photo-ask-line";
import { offerPhotoAsk } from "@/lib/photo-ask";
import { PHONE_MODES } from "@/stories/viewports";

const asks = { success: true, photoAsk: { publicId: "k7m2p9qx4t" } };

// Shows the line as if the person had just followed `name`.
function Asked({ name, ...props }: { name?: string } & React.ComponentProps<typeof PhotoAskLine>) {
  useEffect(() => offerPhotoAsk(props.spot, asks, name), [props.spot, name]);
  return <PhotoAskLine {...props} />;
}

const meta: Meta<typeof Asked> = {
  title: "Components/PhotoAskLine",
  component: Asked,
  decorators: [(Story) => <div className="mx-auto max-w-xl p-4"><Story /></div>],
  args: {
    spot: "story",
    name: "Sam Porter",
    upload: async () => ({ url: "/hero/panda.svg" }),
    saveAction: fn(async () => ({ success: true })),
    closeAction: fn(async () => ({ success: true })),
  },
};
export default meta;
type Story = StoryObj<typeof Asked>;

export const AfterFollowing: Story = {};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

export const Dark: Story = {
  parameters: { theme: "dark" },
};

export const Added: Story = {
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByRole("button", { name: "Add photo" });
    const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, new File(["x"], "me.jpg", { type: "image/jpeg" }));
    await canvas.findByText("Photo added");
  },
};

// The server's nudity check refuses the photo (see "Filtering" in .claude/rules/reports.md).
export const Refused: Story = {
  args: {
    saveAction: fn(async () => ({ error: "That photo can't be used on Regibee. Choose a different one." })),
  },
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByRole("button", { name: "Add photo" });
    const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, new File(["x"], "me.jpg", { type: "image/jpeg" }));
    await canvas.findByText("That photo can't be used on Regibee. Choose a different one.");
  },
};

// "Not now" takes the line away and saves the answer.
export const NotNow: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvas, args }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Not now" }));
    await expect(canvas.queryByText(/Add a photo/)).toBeNull();
    await expect(args.closeAction).toHaveBeenCalledOnce();
  },
};
