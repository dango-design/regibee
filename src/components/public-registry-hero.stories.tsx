import type { Meta, StoryObj } from "@storybook/react";
import { PublicRegistryHero } from "./public-registry-hero";

const meta: Meta<typeof PublicRegistryHero> = {
  title: "Components/PublicRegistryHero",
  component: PublicRegistryHero,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof PublicRegistryHero>;

// A baby registry whose owner hasn't picked a header. The demo's has one, so
// "Pages/Public Registry" shows the banded header instead.
export const NoHeaderPicked: Story = {
  args: {
    title: "Dorothy's Baby Registry",
    names: "Dorothy & Hunk",
    eventDate: "2026-06-15",
    description: "We can't wait to meet our little one. Thank you for helping us get ready!",
    fulfilledItems: 7,
    totalItems: 32,
    owner: { name: "Dorothy Gale", path: "/u/dorothy-gale-k7m2p9qx4t" },
  },
};
