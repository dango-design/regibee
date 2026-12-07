import type { Meta, StoryObj } from "@storybook/react";
import { DemoProfile } from "./demo-profile";
import { demoPageParameters, withDemoToday } from "../story-today";
import { leadsTo } from "@/stories/flows/flow-edges";

const meta: Meta<typeof DemoProfile> = {
  title: "Pages/Profile",
  component: DemoProfile,
  parameters: demoPageParameters("/demo/u/glinda-upland-g4n8r2wd6h"),
  decorators: [withDemoToday],
};
export default meta;
type Story = StoryObj<typeof DemoProfile>;

// Someone Remi & Max follow, so her followers-only registry shows.
export const Followed: Story = {
  args: { segment: "glinda-upland-g4n8r2wd6h" },
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "email-templates--birthday-reminder", via: "Before their birthday", kind: "later" },
  ) },
};

// The same profile in dark mode.
export const Dark: Story = { args: { segment: "glinda-upland-g4n8r2wd6h" }, parameters: { theme: "dark" } };
