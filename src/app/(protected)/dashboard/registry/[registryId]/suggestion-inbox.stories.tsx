import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, waitFor, within } from "storybook/test";
import { SuggestionInbox } from "./suggestion-inbox";

const meta: Meta<typeof SuggestionInbox> = {
  title: "Pages/Suggestion Inbox",
  component: SuggestionInbox,
  decorators: [(Story) => <div className="mx-auto max-w-4xl p-6"><Story /></div>],
  args: {
    registryId: "reg-1",
    suggestions: [
      {
        id: "s1",
        title: "Wooden stacking rings",
        external_url: "https://example.com/rings",
        price: 24,
        notes: "My two loved these!",
        suggested_by_name: "Aunt Rosa",
        suggested_by_email: null,
        status: "pending",
        created_at: "2026-11-20T18:00:00Z",
      },
      {
        id: "s2",
        title: "Board book set",
        external_url: null,
        price: null,
        notes: null,
        suggested_by_name: "Sam",
        suggested_by_email: null,
        status: "added",
        created_at: "2026-11-18T18:00:00Z",
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof SuggestionInbox>;

export const Default: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
};

// Deleting is rare, so it's in each card's "…" menu, and it asks first.
export const DeleteAsksFirst: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Wooden stacking rings" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete suggestion" }));
    // The menu's popover also has the dialog role while it fades out.
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument(), { timeout: 3000 });
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByRole("heading", { name: "Delete this suggestion?" })).toBeInTheDocument();
    await expect(dialog.getByText("This can't be undone. To say no, decline it instead.")).toBeInTheDocument();
  },
};
