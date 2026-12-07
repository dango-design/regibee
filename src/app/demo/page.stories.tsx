import type { Meta, StoryObj } from "@storybook/react";
import { leadsTo } from "@/stories/flows/flow-edges";
import { DemoPublicRegistry } from "./_components/demo-public-registry";
import { demoPageParameters, withDemoToday } from "./story-today";

const meta: Meta<typeof DemoPublicRegistry> = {
  title: "Pages/Public Registry (Gift Giver View)",
  component: DemoPublicRegistry,
  parameters: demoPageParameters("/demo"),
  decorators: [withDemoToday],
};
export default meta;
type Story = StoryObj<typeof DemoPublicRegistry>;

// Remi & Max's baby registry, which /demo shows.
export const Default: Story = {
  args: { slug: "remi-and-max" },
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-reserveitemdialog--reserve", via: "Gift this" },
    { to: "components-reserveitemdialog--reserve-on-store-registry", via: "Gift this, on an item from their Amazon registry" },
    { to: "components-startgroupgiftdialog--signed-in", via: "Group gift" },
  ) },
};

// A personal registry: Max's birthday wishlist.
export const BirthdayWishlist: Story = {
  args: { slug: "max-turns-30" },
  parameters: leadsTo(
    { to: "components-reserveitemdialog--reserve", via: "Gift this" },
  ),
};

// The baby registry in dark mode, which follows the device's setting. The
// phone app shows this page in its web view, so it has to match the app's
// dark screens.
export const Dark: Story = { args: { slug: "remi-and-max" }, parameters: { chromatic: { disableSnapshot: false }, theme: "dark" } };
