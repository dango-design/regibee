import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { PHONE_MODES } from "@/stories/viewports";
import { ElfsterSync } from "./elfster-sync";

const meta: Meta<typeof ElfsterSync> = {
  title: "Components/ElfsterSync",
  component: ElfsterSync,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof ElfsterSync>;

const SYNCED = { wishlists: 1, syncedAt: "2026-12-11T17:00:00Z", ago: "2 hours ago" };

// Nothing is due, so it only says when the list last synced. A list that
// isn't kept in sync shows nothing.
export const Synced: Story = {
  args: { registryId: "demo", wishlistIds: [], status: SYNCED, stop: async () => ({ error: null }) },
  render: (args) => (
    <div className="max-w-2xl">
      <ElfsterSync {...args} />
    </div>
  ),
};

export const SeveralWishlists: Story = {
  ...Synced,
  args: { ...Synced.args, status: { ...SYNCED, wishlists: 2, ago: "Yesterday" } },
};

// On a phone, the line wraps beside the button.
export const OnAPhone: Story = {
  ...Synced,
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
};

// Stopping asks first, since guests could then buy something twice. The line
// goes once it has stopped, which leaves nothing to take a picture of.
// CouldNotStop shows the dialog, and e2e/elfster-sync.spec.ts stops a real sync.
export const StopSyncing: Story = {
  ...Synced,
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Stop syncing" }));
    const dialog = await within(document.body).findByRole("dialog", { name: "Stop syncing with Elfster?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Stop syncing" }));
    await waitFor(() => expect(canvas.queryByText(/Syncs with Elfster/)).toBeNull());
  },
};

// The stop failed: the dialog stays open and says so.
export const CouldNotStop: Story = {
  ...Synced,
  args: { ...Synced.args, stop: async () => ({ error: "Couldn't stop syncing. Try again." }) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Stop syncing" }));
    const dialog = await within(document.body).findByRole("dialog", { name: "Stop syncing with Elfster?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Stop syncing" }));
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent("Couldn't stop syncing.");
  },
};

// The read never finishes, so the snapshot stays on it.
export const Syncing: Story = {
  args: {
    registryId: "demo",
    wishlistIds: ["aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"],
    status: SYNCED,
    startAfterMs: 0,
    canSync: async () => true,
    sync: () => new Promise(() => {}),
  },
  render: (args) => (
    <div className="max-w-2xl">
      <ElfsterSync {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Syncing with Elfster…")).toBeVisible();
  },
};
