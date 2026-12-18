import type { Meta, StoryObj } from "@storybook/react";
import { fireEvent, fn } from "storybook/test";
import { PeopleSearch } from "./people-search";
import { typeInto } from "@/stories/type-into";

const people = [
  { public_id: "k7m2p9qx4t", full_name: "Remi Wong", state: "none" as const },
  { public_id: "r4d8w2nb6h", full_name: "Remi Smith", state: "pending" as const },
  { public_id: "a3f9c2xz7e", full_name: "Remy Kim", state: "approved" as const },
  { public_id: "h5n7b4ce9w", full_name: "Remi & Max", state: "self" as const },
];

const meta: Meta<typeof PeopleSearch> = {
  title: "Components/PeopleSearch",
  component: PeopleSearch,
  decorators: [(Story) => <div className="mx-auto max-w-xl p-4"><Story /></div>],
  args: {
    // Names match anywhere in the name. No email address matches, so email
    // lookups always offer an invite.
    searchAction: async (query: string) =>
      query.includes("@")
        ? { kind: "email" as const, results: [] }
        : {
            kind: "name" as const,
            results: people.filter((p) => p.full_name.toLowerCase().includes(query.trim().toLowerCase())),
          },
    inviteAction: fn(async () => ({ success: true })),
  },
};
export default meta;
type Story = StoryObj<typeof PeopleSearch>;

// Types "rem" so the snapshot shows results: one follow button per state, and
// "That's you" for your own profile. Type anything else for the empty state.
export const WithResults: Story = {
  play: async ({ canvas }) => {
    await typeInto(canvas.getByRole("searchbox", { name: /find people/i }), "rem");
    await canvas.findByText("That's you");
  },
};

// A name that finds nobody says why, and what to do instead.
export const NobodyFound: Story = {
  play: async ({ canvas }) => {
    await typeInto(canvas.getByRole("searchbox", { name: /find people/i }), "glinda");
    await canvas.findByText(/^No one found\./);
  },
};

// Someone without a photo is asked for one on the row they just followed.
export const FollowedWithoutPhoto: Story = {
  args: {
    followActions: { requestAction: async () => ({ success: true, photoAsk: { publicId: "h5n7b4ce9w" } }) },
  },
  play: async ({ canvas }) => {
    await typeInto(canvas.getByRole("searchbox", { name: /find people/i }), "rem");
    fireEvent.click(await canvas.findByRole("button", { name: "Follow" }));
    await canvas.findByText("Add a photo so Remi Wong can see it's you.");
  },
};

// An email address that finds nobody offers to send an invite.
export const EmailNotFound: Story = {
  play: async ({ canvas }) => {
    await typeInto(canvas.getByRole("searchbox", { name: /find people/i }), "grandma@example.com");
    fireEvent.click(await canvas.findByRole("button", { name: "Look up" }));
    await canvas.findByRole("button", { name: "Send invite" });
  },
};
