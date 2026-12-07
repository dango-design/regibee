import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { EventComments } from "./event-comments";
import { buildFeed, toggleReaction, type InvitationComment, type InvitationComments } from "@/lib/event-guest-list";

const comments: InvitationComment[] = [
  {
    id: "c3",
    name: "Glinda",
    body: "I'll bring the cake!",
    created_at: "2026-03-09T16:00:00Z",
    fromHost: false,
    mine: true,
    reactions: [{ emoji: "😂", count: 1, mine: false, names: ["Nessa"] }],
  },
  {
    id: "c2",
    name: "Aunt Linda",
    body: "Parking is easiest on Elm Street. See you all Saturday!",
    created_at: "2026-03-08T18:30:00Z",
    fromHost: true,
    mine: false,
    reactions: [
      { emoji: "❤️", count: 3, mine: false, names: ["Elphaba", "Nessa", "Boq"] },
      { emoji: "👍", count: 2, mine: true, names: ["Fiyero"] },
    ],
  },
  {
    id: "c1",
    name: "Elphaba",
    body: "Can't wait! Anyone want to carpool from downtown?",
    created_at: "2026-03-07T21:05:00Z",
    fromHost: false,
    mine: false,
    rsvp: "yes",
  },
];

const wall: InvitationComments = {
  comments,
  feed: buildFeed(comments as (InvitationComment & { created_at: string })[], [], { showTimes: true }),
  showTimes: true,
  canPost: true,
  canModerate: false,
  canReact: true,
};

const meta: Meta<typeof EventComments> = {
  title: "Components/EventComments",
  component: EventComments,
  parameters: { layout: "padded" },
  args: {
    slug: "max-turns-30",
    token: "token-glinda",
    wall,
    timeZone: "America/Los_Angeles",
    postAction: fn(async () => ({ error: "This is a story, so nothing was posted." })),
    deleteAction: fn(async () => ({ error: null })),
    // Answers as the server would: the comment's reactions with the viewer's own toggled.
    reactAction: fn(async ({ commentId, emoji }: { commentId: string; emoji: string }) => {
      const comment = comments.find((c) => c.id === commentId);
      return { error: null, reactions: toggleReaction(comment?.reactions ?? [], emoji as "❤️") };
    }),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventComments>;

/**
 * A guest on their own link. Each chip says who reacted. They can tap a chip
 * to add or take away their own, or add a new one, on other people's
 * comments. Their own comment shows its reactions but takes none from them.
 */
export const WithReactions: Story = {};

/** The guest opens the picker and adds 🎉 to the host's comment. */
export const AddAReaction: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const hostComment = canvas.getByText("Parking is easiest on Elm Street. See you all Saturday!").parentElement!;
    await userEvent.click(within(hostComment).getByRole("button", { name: "Add a reaction" }));
    await userEvent.click(within(hostComment).getByRole("button", { name: "React with 🎉" }));
    await expect(args.reactAction).toHaveBeenCalledWith({
      slug: "max-turns-30",
      token: "token-glinda",
      commentId: "c2",
      emoji: "🎉",
    });
    await expect(await within(hostComment).findByRole("button", { name: "You reacted with 🎉" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Their own comment has no button to react.
    const ownComment = canvas.getByText("I'll bring the cake!").parentElement!;
    await expect(within(ownComment).queryByRole("button", { name: "Add a reaction" })).toBeNull();
    await expect(within(ownComment).getByRole("img", { name: "Nessa reacted with 😂" })).toBeVisible();
  },
};
