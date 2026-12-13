import type { Meta, StoryObj } from "@storybook/react";
import { Pencil, Trash2 } from "lucide-react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { RowActionsMenu } from "./row-actions-menu";

const meta: Meta<typeof RowActionsMenu> = {
  title: "Components/RowActionsMenu",
  component: RowActionsMenu,
  parameters: { layout: "fullscreen" },
  args: {
    label: "More actions for Alex Kim",
    actions: [
      { id: "edit", label: "Edit", icon: Pencil },
      { id: "remove", label: "Remove", icon: Trash2, destructive: true },
    ],
    onAction: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof RowActionsMenu>;

/** With too little room below, the whole menu opens above its button, not a squeezed one below it. */
export const NearTheBottom: Story = {
  decorators: [
    (Story) => (
      <div className="fixed right-8 bottom-10">
        <Story />
      </div>
    ),
  ],
  play: async ({ args }) => {
    const button = screen.getByRole("button", { name: "More actions for Alex Kim" });
    await userEvent.click(button);
    const last = await screen.findByRole("menuitem", { name: "Remove" });
    await waitFor(() => expect(last.getBoundingClientRect().bottom).toBeLessThan(button.getBoundingClientRect().top));
    await expect(args.onAction).not.toHaveBeenCalled();
  },
};
