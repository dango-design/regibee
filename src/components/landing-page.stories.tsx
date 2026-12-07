import type { Meta, StoryObj } from "@storybook/react";
import { LandingPage } from "./landing-page";
import { NavBar } from "./nav-bar";
import { leadsTo } from "@/stories/flows/flow-edges";

const meta: Meta<typeof LandingPage> = {
  title: "Pages/Landing Page",
  component: LandingPage,
  parameters: {
    layout: "fullscreen",
    nextjs: {
      appDirectory: true,
    },
  },
  args: {
    signedIn: false,
    nav: <NavBar account={null} />,
  },
};
export default meta;
type Story = StoryObj<typeof LandingPage>;

export const Default: Story = { parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
  { to: "email-templates--auth-confirm-signup", via: "Create Your Registry", kind: "email" },
) } };

// Signed-in people get one button back to their dashboard instead of the
// sign-up and demo buttons, with text links to the demos under it.
export const SignedIn: Story = {
  args: {
    signedIn: true,
    nav: (
      <NavBar
        account={{
          name: "Remi & Max",
          profilePath: "/u/remi-max-k7m2p9qx4t",
          email: "remi@example.com",
          followRequestCount: 0,
        }}
      />
    ),
  },
};
