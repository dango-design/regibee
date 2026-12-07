import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent } from "storybook/test";
import { HostedByField } from "./hosted-by-field";
import type { ShownHost } from "@/lib/shown-hosts";
import { sampleFormHosts, sampleShownHosts } from "@/stories/sample-hosts";
import { PHONE_MODES } from "@/stories/viewports";

/** The field with its own state, so a story can add, move and take people off. */
function Field({ start }: { start: ShownHost[] }) {
  const [value, setValue] = useState(start);
  return (
    <HostedByField value={value} onChange={setValue} hosts={sampleFormHosts} hint="Emails to guests come from these names." />
  );
}

const meta: Meta<typeof Field> = {
  title: "Components/HostedByField",
  component: Field,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Field>;

/**
 * Sandra made the event and Dana co-hosts it. The line names Dana, then Ben,
 * who helps host in person without being on Regibee, then Sandra. Dana and
 * Sandra link to their profiles.
 */
export const CoHostSomeoneElseAndYou: Story = {
  args: { start: sampleShownHosts },
};

/** On a phone, each person's buttons go under their name. */
export const OnPhone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  args: { start: sampleShownHosts },
};

/** Nobody yet: a button for each host, and one for anyone else. Adding someone else gives an empty name to type. */
export const Empty: Story = {
  args: { start: [] },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Someone else" }));
    await expect(canvas.getByRole("textbox", { name: "Name" })).toHaveFocus();
  },
};

/** A line longer than the invitation can hold says so. */
export const TooLong: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    start: [
      { name: "Grandma Josephine Whitfield-Anderson" },
      { name: "Aunt Linda Marie Whitfield" },
      { name: "Uncle Theodore Bartholomew Anderson" },
      { name: "Cousin Penelope" },
    ],
  },
};
