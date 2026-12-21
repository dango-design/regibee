import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { HostedByField } from "./hosted-by-field";
import type { LinkablePerson, ShownHost } from "@/lib/shown-hosts";
import { sampleFormHosts, sampleLinkable, sampleShownHosts } from "@/stories/sample-hosts";
import { waitForAnimations } from "@/stories/settle";
import { PHONE_MODES } from "@/stories/viewports";

/** The field with its own state, so a story can add, move and take people off. */
function Field({ start, linkable = sampleLinkable }: { start: ShownHost[]; linkable?: LinkablePerson[] }) {
  const [value, setValue] = useState(start);
  return (
    <HostedByField
      value={value}
      onChange={setValue}
      hosts={sampleFormHosts}
      linkable={linkable}
    />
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

/** A name the host made up, linked to someone they follow. The name stays as typed. */
export const LinkingAName: Story = {
  args: { start: [{ name: "The Hostess with the Mostest" }] },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Profiles for The Hostess/ }));
    const body = within(document.body);
    const linda = await body.findByRole("option", { name: "Linda Chen" });
    await waitForAnimations();
    await userEvent.click(linda);
    await userEvent.keyboard("{Escape}");
    await expect(canvas.getByRole("button", { name: /Profiles for The Hostess/ })).toHaveTextContent("Linda Chen");
    await expect(canvas.getByRole("textbox", { name: "Name" })).toHaveValue("The Hostess with the Mostest");
  },
};

/**
 * One name for two people: "the soon-to-be grandparents" links to Dana, who
 * co-hosts, and to Linda, whom Sandra follows. On the invitation the name
 * opens a list of both.
 */
export const OneNameForTwoPeople: Story = {
  args: { start: [{ name: "the soon-to-be grandparents" }, { name: "Maya and Sam" }] },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Profiles for the soon-to-be grandparents/ }));
    const body = within(document.body);
    const dana = await body.findByRole("option", { name: "Dana Reyes" });
    await waitForAnimations();
    await userEvent.click(dana);
    await userEvent.click(await body.findByRole("option", { name: "Linda Chen" }));
    await userEvent.keyboard("{Escape}");
    await expect(canvas.getByRole("button", { name: /Profiles for the soon-to-be grandparents/ })).toHaveTextContent(
      "Dana Reyes & Linda Chen",
    );
  },
};

/** The list of people to link to: the event's hosts, then people the host follows. A long one has a search box. */
export const ChoosingAProfile: Story = {
  args: {
    start: [{ name: "The Hostess with the Mostest" }],
    linkable: ["Amy", "Bo", "Cleo", "Dev", "Eli", "Fay", "Gus"].map((name, i) => ({
      publicId: `${"abcdefg"[i]}222222222`,
      name,
      path: "/u/x",
      photoUrl: null,
    })),
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Profiles for The Hostess/ }));
    const body = within(document.body);
    await userEvent.type(await body.findByRole("searchbox", { name: "Search people" }), "cl");
    await expect(body.getByRole("option", { name: "Cleo" })).toBeInTheDocument();
    await expect(body.queryByRole("option", { name: "Gus" })).toBeNull();
  },
};

/** On a phone, the buttons are bigger. */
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
  parameters: { storyScreenshot: { skip: true } },
  args: {
    start: [
      { name: "Grandma Josephine Whitfield-Anderson" },
      { name: "Aunt Linda Marie Whitfield" },
      { name: "Uncle Theodore Bartholomew Anderson" },
      { name: "Cousin Penelope" },
    ],
  },
};
