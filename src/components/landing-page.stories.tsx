import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { LandingPage } from "./landing-page";
import { NavBar } from "./nav-bar";
import { leadsTo } from "@/stories/flows/flow-edges";
import { PHONE_MODES } from "@/stories/viewports";

const meta: Meta<typeof LandingPage> = {
  title: "Pages/Landing Page",
  component: LandingPage,
  parameters: {
    layout: "fullscreen",
    // The pictures and stickers drift all the time, so without this Chromatic
    // gets a different picture each try and stops comparing the page.
    chromatic: { prefersReducedMotion: "reduce" },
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
  { to: "email-templates--auth-confirm-signup", via: "Plan a baby shower", kind: "email" },
) } };

// Picking an occasion changes the headline, the pictures and the buttons.
export const SecretSantaPicked: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Secret Santa" }));
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Everything for Secret Santa");
    await expect(canvas.getByRole("button", { name: "Secret Santa" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("link", { name: "See an example" })).toHaveAttribute("href", "/demo/e/friendsmas-secret-santa");
  },
};

// A phone stacks the three pictures and has a shorter path.
export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// The hero's shading, path and card colors each have their own dark version.
export const Dark: Story = { parameters: { theme: "dark" } };

// Signed-in people get a Dashboard button at the top right and no sign-up
// buttons. The demos stay.
export const SignedIn: Story = {
  args: {
    signedIn: true,
    nav: (
      <NavBar
        dashboardButton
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
