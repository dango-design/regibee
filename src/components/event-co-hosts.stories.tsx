import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { EventCoHosts } from "./event-co-hosts";
import { sampleEvent } from "@/lib/event-sample-data";

// The Hosts card in the side column of the host's event page.

const ok = fn(async () => ({ error: null }));

const meta: Meta<typeof EventCoHosts> = {
  title: "Components/EventCoHosts",
  component: EventCoHosts,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    actions: {
      invite: ok,
      createLink: fn(async () => ({ error: null, token: "sample-co-host-token" })),
      revoke: ok,
      remove: ok,
      setRole: ok,
      handOff: ok,
    },
  },
  // As wide as the page's side column.
  decorators: [
    (Story) => (
      <div className="max-w-[320px]">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventCoHosts>;

const hosts = [
  { userId: "user-linda", name: "Linda Upland", isOwner: true, role: "owner" as const },
  { userId: "user-jo", name: "Grandma Jo", isOwner: false, role: "edit" as const },
  { userId: "user-venue", name: "Rose Garden Events", isOwner: false, role: "view" as const },
];

/**
 * Linda owns the event. Grandma Jo can edit, the venue can only view, and an
 * invitation for Dorothy to view is waiting.
 */
export const OwnerViewing: Story = {
  args: {
    viewerId: "user-linda",
    hosts,
    invites: [{ id: "invite-1", email: "dorothy@example.com", expires_at: "2026-03-10T18:00:00Z", role: "view" }],
  },
};

/** The role picker beside the invite field, open, with "Can view" about to be chosen. */
export const ChoosingARole: Story = {
  args: OwnerViewing.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /What co-hosts you invite can do/ }));
    const body = within(canvasElement.ownerDocument.body);
    // The list fades in, so wait until it shows.
    await waitFor(() => expect(body.getByRole("option", { name: "Can view" })).toBeVisible());
  },
};

/** The owner's "…" menu on a co-host who can edit: view only, make owner, remove. */
export const CoHostMenu: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: OwnerViewing.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Grandma Jo" }));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByRole("menuitem", { name: "Make owner" })).toBeVisible());
  },
};

/** Asking before handing the event to Grandma Jo. */
export const HandingOff: Story = {
  args: OwnerViewing.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Grandma Jo" }));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByRole("menuitem", { name: "Make owner" })).toBeVisible());
    await userEvent.click(body.getByRole("menuitem", { name: "Make owner" }));
    await waitFor(() => expect(body.getByRole("dialog", { name: "Make Grandma Jo the owner?" })).toBeVisible());
  },
};

/** The venue can only view: it sees the hosts and can leave, with nothing to invite. */
export const ViewOnlyCoHost: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    viewerId: "user-venue",
    hosts,
    invites: [],
  },
};
