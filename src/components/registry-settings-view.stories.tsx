import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RegistrySettingsView } from "./registry-settings-view";
import type { RegistrySettingsData } from "@/lib/registry-settings-types";
import { PHONE_MODES } from "@/stories/viewports";
import { waitForAnimations } from "@/stories/settle";

// A list's Settings page, as its owner sees it. The data is made up. The
// stories don't save anything: a change would call the real server actions.

const OWNER_ID = "00000000-0000-4000-8000-000000000001";
const LIST_ID = "00000000-0000-4000-8000-000000000002";

const data: RegistrySettingsData = {
  registry: {
    title: "Remi & Max's Baby Registry",
    parent_names: "Remi & Max",
    honoree_names: "Remi & Max",
    event_date: "2027-02-14",
    description: "Thank you for celebrating with us!",
    photo_url: null,
    is_public: false,
    is_private: false,
    listed_on_profile: true,
    profile_audience: "followers",
    slug: "remi-max-s-baby-registry-k7m2p9qx4tab",
    owner_id: OWNER_ID,
    registry_type: "baby",
    event_type: null,
    settings: {
      payment_methods: { venmo: "@remi-chen" },
      shipping_address: "Remi Chen\n123 Main Street\nPortland, OR 97201",
      zip_code: "97201",
    } as RegistrySettingsData["registry"]["settings"],
  },
  categories: [
    { id: "c1", name: "Nursery", sort_order: 0 },
    { id: "c2", name: "Feeding", sort_order: 1 },
  ],
  currentUserId: OWNER_ID,
  hasProfile: true,
  managers: [
    { id: "m1", userId: OWNER_ID, role: "owner", name: "Remi Chen", email: "remi@example.com", createdAt: "2026-10-03T16:00:00Z" },
  ],
  invites: [],
  groups: { groups: [{ id: "g1", name: "The Chens", memberCount: 6 }], sharedWith: ["g1"] },
  eventTitles: [],
};

const meta: Meta<typeof RegistrySettingsView> = {
  title: "Pages/List settings",
  component: RegistrySettingsView,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  args: { registryId: LIST_ID, data },
};
export default meta;
type Story = StoryObj<typeof RegistrySettingsView>;

// Each setting people rarely change shows its value with a Change button.
export const Default: Story = {};

// On a phone the section links are a row that scrolls sideways, with a fade
// at the end that has more.
export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// A wishlist made for Christmas: the title, the fields and the Delete section
// say the same as on any wishlist.
export const ChristmasList: Story = {
  args: {
    data: {
      ...data,
      registry: { ...data.registry, title: "The Chens' Christmas", registry_type: "personal", event_type: "christmas", event_date: null },
    },
  },
  parameters: { storyScreenshot: { skip: true } },
};

// Change on "Who can open it", then Private: the warning waits for a confirm.
export const MakingPrivate: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Change who can open it" }));
    const dialog = within(await within(document.body).findByRole("dialog"));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("radio", { name: /Private/ }));
    await waitForAnimations();
    await waitFor(() => expect(dialog.getByRole("button", { name: "Make private" })).toBeVisible());
  },
};

// The owner types "me" for who their wishlist is for: guests read this name,
// so the dialog offers to use theirs.
export const WhoItsForMe: Story = {
  args: {
    data: {
      ...data,
      ownerName: "Remi Chen",
      registry: {
        ...data.registry,
        title: "Remi's Wishlist",
        registry_type: "personal",
        event_type: null,
        honoree_names: "Remi Chen",
        parent_names: "Remi Chen",
      },
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Change who it's for" }));
    const dialog = within(await within(document.body).findByRole("dialog"));
    await waitForAnimations();
    const field = dialog.getByRole("textbox", { name: "Who it's for" });
    await userEvent.clear(field);
    await userEvent.type(field, "me");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: 'Use "Remi Chen"' })).toBeVisible());
  },
};
