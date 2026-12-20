import type { Meta, StoryObj } from "@storybook/react";
import { NavBar } from "./nav-bar";
import { TermsOfUse } from "./terms-of-use";

const meta: Meta<typeof TermsOfUse> = {
  title: "Pages/Terms of Use",
  component: TermsOfUse,
  parameters: {
    layout: "fullscreen",
    nextjs: {
      appDirectory: true,
    },
  },
  args: {
    nav: <NavBar account={null} />,
  },
};
export default meta;
type Story = StoryObj<typeof TermsOfUse>;

export const Default: Story = {};
