import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { EventOutbox } from "./event-outbox";
import { sampleEvent, sampleGuests, sampleSendSetup, sampleSends } from "@/lib/event-sample-data";

const manyGuests = Array.from({ length: 30 }, (_, i) => ({
  ...sampleGuests[i % 4],
  id: `many-${i}`,
  name: `${sampleGuests[i % 4].name} ${i + 1}`,
}));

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
      <div className="max-w-5xl">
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

/** A click on a sent email opens it, with who got it and how it went for each of them. */
export const SeeTheEmail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save March 14 for Remi!" }));
    const email = await screen.findByTitle("The email");
    const dialog = within(screen.getByRole("dialog"));
    await expect(dialog.getByText("Elphaba Thropp")).toBeInTheDocument();
    await waitFor(() => expect(email).toBeVisible());
  },
};

/** More guests than fit beside the email. The list scrolls, and its bottom edge fades until the last name shows. */
export const SeeTheEmailToManyGuests: Story = {
  args: {
    guests: manyGuests,
    sends: sampleSends
      .filter((send) => send.id === "s1")
      .map((send) => ({
        ...send,
        guestIds: manyGuests.map((guest) => guest.id),
        sentCount: 30,
        emailCount: 30,
        delivered: 30,
        opened: 20,
        results: Object.fromEntries(manyGuests.map((guest, i) => [guest.id, i % 3 ? ("opened" as const) : ("delivered" as const)])),
      })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save March 14 for Remi!" }));
    const email = await screen.findByTitle("The email");
    await waitFor(() => expect(email).toBeVisible());
    const list = screen.getByRole("list", { name: "Recipients" });
    await waitFor(() => expect(list).toHaveAttribute("tabindex", "0"));
  },
};

/** A scheduled send can go back to being a draft. */
export const KeepAsDraft: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /More actions for "Reminder/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Don't send, keep as a draft" }));
    await expect(args.actions!.cancel).toHaveBeenCalledWith(sampleEvent.id, "s4");
  },
};

/** A co-host who can only view sees the list, and can only look at what was sent. */
export const ViewOnly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { readOnly: true },
};
