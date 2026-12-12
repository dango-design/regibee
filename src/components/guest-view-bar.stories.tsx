import type { Meta, StoryObj } from "@storybook/react";
import { listHeader } from "@/lib/list-headers";
import { GuestViewBar } from "./guest-view-bar";
import { NavBar } from "./nav-bar";
import { WishListHero } from "./wish-list-hero";

const meta: Meta<typeof GuestViewBar> = {
  title: "Components/GuestViewBar",
  component: GuestViewBar,
  parameters: { layout: "fullscreen" },
  args: { registryId: "registry-1" },
};
export default meta;
type Story = StoryObj<typeof GuestViewBar>;

// Where it sits on the list's page: between the top bar and the header.
export const OnAWishlist: Story = {
  render: (args) => (
    <div className="min-h-screen bg-primary">
      <NavBar account={{ name: "Dorothy", profilePath: "/u/dorothy", email: null, followRequestCount: 0 }} />
      <div className="container mx-auto px-4 py-2 sm:py-3">
        <GuestViewBar {...args} />
      </div>
      <WishListHero
        title="Dorothy's Wishlist"
        description={null}
        fulfilledItems={1}
        totalItems={6}
        header={listHeader()}
      />
    </div>
  ),
};
