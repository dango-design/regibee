import type { Meta, StoryObj } from "@storybook/react";

import { Card, CardContent } from "@/components/ui/card";
import { SocialSignIn } from "./social-sign-in";

// The buttons above the email form on the sign-in and sign-up pages. The pages
// show only the providers turned on in Supabase.
const meta: Meta<typeof SocialSignIn> = {
  title: "Auth/Sign in with Google or Apple",
  component: SocialSignIn,
  args: { providers: ["google", "apple"], next: "/dashboard" },
  decorators: [
    (Story) => (
      <div className="flex justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <Story />
          </CardContent>
        </Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SocialSignIn>;

export const Both: Story = {};

export const Dark: Story = {
  parameters: { theme: "dark" },
};
