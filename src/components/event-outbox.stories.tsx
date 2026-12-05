import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EventOutbox } from "./event-outbox";
import { sampleEvent, sampleGuests, sampleSendSetup, sampleSends } from "@/lib/event-sample-data";

const meta: Meta<typeof EventOutbox> = {
  title: "Components/EventOutbox",
  component: EventOutbox,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    sends: sampleSends,
    guests: sampleGuests,
    setup: sampleSendSetup,
    replyToEmail: "linda@example.com",
    actions: { cancel: fn(async () => ({ error: null })), deleteDraft: fn(async () => ({ error: null })) },
  },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventOutbox>;

/** A scheduled reminder and a draft first, then what went out and how it went. */
export const Default: Story = {};

export const Empty: Story = { args: { sends: [] } };

/** A sent email opens to show what guests got. */
export const SeeTheEmail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: `More actions for "Save March 14 for Remi!"` }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "See the email" }));
    const email = await screen.findByTitle("The email");
    await waitFor(() => expect(email).toBeVisible());
  },
};

/** A scheduled send can go back to being a draft. */
export const KeepAsDraft: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /More actions for "Reminder/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Don't send, keep as a draft" }));
    await expect(args.actions!.cancel).toHaveBeenCalledWith(sampleEvent.id, "s4");
  },
};

/** A co-host who can only view sees the list, and can only look at what was sent. */
export const ViewOnly: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { readOnly: true },
};
