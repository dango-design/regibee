import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { EventCoHosts } from "./event-co-hosts";
import { sampleEvent } from "@/lib/event-sample-data";
import { PHONE_MODES } from "@/stories/viewports";
import { typeInto } from "@/stories/type-into";

// The Hosts card in the side column of the host's event page.

const ok = fn(async () => ({ error: null }));

const meta: Meta<typeof EventCoHosts> = {
  title: "Components/EventCoHosts",
  component: EventCoHosts,
  parameters: { layout: "padded" },
  args: {
    eventId: sampleEvent.id,
    emailAbout: { hostName: "Sally Owens", eventTitle: sampleEvent.title, eventDate: null },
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
  { userId: "user-kylie", name: "Kylie Owens", isOwner: false, role: "manage_guests" as const },
  { userId: "user-gary", name: "Gary Hallet", isOwner: false, role: "add_guests" as const },
  { userId: "user-venue", name: "Rose Garden Events", isOwner: false, role: "view" as const },
];

/**
 * Linda owns the event. Each co-host has a different role, and an
 * invitation for Dorothy to view is waiting.
 */
export const OwnerViewing: Story = {
  args: {
    viewerId: "user-linda",
    hosts,
    invites: [{ id: "invite-1", email: "dorothy@example.com", expires_at: "2026-03-10T18:00:00Z", role: "view" }],
  },
};

/** On a phone. Inviting someone stays behind a button. */
export const Phone: Story = {
  args: OwnerViewing.args,
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** Inviting someone who can add guests: the role first, then their email, then Send invite. */
export const ChoosingARole: Story = {
  args: { ...OwnerViewing.args, actions: { invite: fn(async () => ({ error: null })) } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Invite a co-host" }));
    await expect(canvas.getByRole("textbox", { name: "Email" })).toHaveFocus();
    const role = canvas.getByRole("button", { name: /What co-hosts you invite can do/ });
    await expect(role).toHaveTextContent("Can edit");
    await userEvent.click(role);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("option", { name: "Can add guests" }));
    await waitFor(() => expect(role).toHaveTextContent("Can add guests"));
    await typeInto(canvas.getByRole("textbox", { name: "Email" }), "dorothy@example.com");
    await userEvent.click(canvas.getByRole("button", { name: "Send invite" }));
    await expect(args.actions?.invite).toHaveBeenCalledWith(expect.any(String), "dorothy@example.com", "add_guests");
    // Sent, so the fields go away again.
    await waitFor(() => expect(canvas.getByRole("button", { name: "Invite a co-host" })).toHaveFocus());
  },
};

/** The fields for inviting someone, open. */
export const Inviting: Story = {
  args: OwnerViewing.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Invite a co-host" }));
    await expect(canvas.getByRole("button", { name: "Copy co-host link" })).toBeVisible();
  },
};

/** The owner's "…" menu on a co-host who can edit: the other roles, make owner, remove. */
export const CoHostMenu: Story = {
  parameters: { storyScreenshot: { skip: true } },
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
  parameters: { storyScreenshot: { skip: true } },
  args: {
    viewerId: "user-venue",
    hosts,
    invites: [],
  },
};
