import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { ProfileAudience } from "@/lib/list-access";
import { ProfileListingField } from "./profile-listing-field";

const meta: Meta<typeof ProfileListingField> = {
  title: "Components/ProfileListingField",
  component: ProfileListingField,
  parameters: { layout: "centered" },
  args: {
    visibility: "public",
    audience: "everyone",
    onChange: () => {},
  },
  render: function Render(args) {
    const [audience, setAudience] = useState<ProfileAudience>(args.audience);
    return (
      <div className="w-80">
        <ProfileListingField {...args} audience={audience} onChange={setAudience} />
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<typeof ProfileListingField>;

// A public list shown to everyone: one row with the globe and "Everyone".
export const Everyone: Story = {};

// Friends only.
export const Friends: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { audience: "friends" },
};

// The open choices of a public list with a shipping address: each with its
// icon and meaning, Everyone checked, and the notes said once at the bottom.
export const Choices: Story = {
  args: { hasShippingAddress: true, listTitle: "Glinda's birthday wishlist" },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: /Who sees .* on your profile: Everyone/ }));
    const dialog = within(document.body);
    // The dialog fades in, so a choice is in the page a moment before it's visible.
    await waitFor(() => expect(dialog.getByRole("radio", { name: /Friends/ })).toBeVisible());
    await expect(dialog.getByRole("radio", { name: /Everyone/ })).toBeChecked();
    await expect(dialog.getByText(/Anyone who reserves a gift can see your shipping address/)).toBeVisible();
  },
};

// A link-only list can't show to everyone, so a saved "Everyone" shows as
// followers, and Everyone is shown but can't be picked.
export const LinkOnly: Story = {
  args: { visibility: "link" },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole("button", { name: /Who sees it on your profile/ });
    await expect(field).toHaveTextContent("Followers");
    await userEvent.click(field);
    const dialog = within(document.body);
    await waitFor(() => expect(dialog.getByRole("radio", { name: /Friends/ })).toBeVisible());
    await expect(dialog.getByRole("radio", { name: /Everyone/ })).toBeDisabled();
    await expect(dialog.getByText("Only a public list can show to everyone.")).toBeVisible();
    // Picking a choice closes the choices and shows it in the row.
    await userEvent.click(dialog.getByRole("radio", { name: /Friends/ }));
    await waitFor(() => expect(field).toHaveTextContent("Friends"));
  },
};

// Not on the profile.
export const Hidden: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { audience: "hidden" },
};

// A private list can't be on a profile, so there's nothing to choose.
export const Private: Story = {
  args: { visibility: "private" },
};
