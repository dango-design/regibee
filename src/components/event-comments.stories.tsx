import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { EventComments } from "./event-comments";
import { waitForAnimations } from "@/stories/settle";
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
  canReply: true,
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
 * to add or take away their own, or add a new one, on any comment, their
 * own included.
 */
export const WithReactions: Story = {};

/** A guest with no account. The comment box and the reply box ask them to agree to the terms. */
export const SignedOut: Story = {
  args: { signedOut: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Reply to Aunt Linda" }));
    await expect(canvas.getAllByText(/^By commenting, you agree to our/)).toHaveLength(2);
  },
};

/**
 * A comment with a blocked word isn't posted, and the box says which word
 * (see "Filtering" in .claude/rules/reports.md).
 */
export const BlockedWord: Story = {
  args: {
    postAction: fn(async () => ({ error: 'Take out "fucking" and try again.' })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: "Write a comment" }), "This is fucking great");
    await userEvent.click(canvas.getByRole("button", { name: "Post" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent('Take out "fucking" and try again.');
  },
};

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
    // Their own comment takes reactions too.
    const ownComment = canvas.getByText("I'll bring the cake!").parentElement!;
    await expect(within(ownComment).getByRole("button", { name: "Nessa reacted with 😂" })).toBeVisible();
    // It shows while the pointer or the keyboard is on the comment, so it's
    // there but see-through until then.
    await expect(within(ownComment).getByRole("button", { name: "Add a reaction" })).toBeInTheDocument();
  },
};

const threadComments: (InvitationComment & { created_at: string })[] = [
  {
    id: "t4",
    name: "Nessa",
    body: "I can take two more.",
    created_at: "2026-03-09T17:10:00Z",
    fromHost: false,
    mine: false,
    threadId: "t1",
    answering: "You",
  },
  {
    id: "t3",
    name: "Glinda",
    body: "Me please!",
    created_at: "2026-03-09T16:30:00Z",
    fromHost: false,
    mine: true,
    threadId: "t1",
  },
  {
    id: "t2",
    name: "Aunt Linda",
    body: "There's parking for five cars, so please do.",
    created_at: "2026-03-08T18:30:00Z",
    fromHost: true,
    mine: false,
    threadId: "t1",
    reactions: [{ emoji: "👍", count: 2, mine: true, names: ["Fiyero"] }],
  },
  {
    id: "t1",
    name: "Elphaba",
    body: "Can't wait! Anyone want to carpool from downtown?",
    created_at: "2026-03-07T21:05:00Z",
    fromHost: false,
    mine: false,
    rsvp: "yes",
  },
];

/** Replies sit under the comment that started the thread. A reply to another reply says who it answers. */
export const WithReplies: Story = {
  args: {
    wall: { ...wall, comments: threadComments, feed: buildFeed(threadComments, [], { showTimes: true }) },
  },
};

/** The guest replies to a comment in the box that opens under it. */
export const Replying: Story = {
  args: {
    postAction: fn(async () => ({ error: null, id: "new-reply" })),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Reply to Elphaba" }));
    await userEvent.type(canvas.getByRole("textbox", { name: "Reply to Elphaba" }), "I have room for two.");
    await userEvent.click(canvas.getByRole("button", { name: "Post reply" }));
    await expect(args.postAction).toHaveBeenCalledWith({
      slug: "max-turns-30",
      token: "token-glinda",
      body: "I have room for two.",
      replyTo: "c1",
    });
    const replies = await canvas.findByRole("list", { name: "Replies to Elphaba" });
    await expect(within(replies).getByText("I have room for two.")).toBeVisible();
    await expect(canvas.queryByRole("textbox", { name: "Reply to Elphaba" })).toBeNull();
  },
};

/** Everyone else's comments have Report comment in their "…" menu. It opens the report form. */
export const ReportComment: Story = {
  args: {
    reportAction: fn(async () => ({ error: null })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for the comment from Elphaba" }));
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("menuitem", { name: "Report comment" });
    await waitForAnimations();
    await userEvent.click(body.getByRole("menuitem", { name: "Report comment" }));
    await expect(await body.findByRole("dialog", { name: "Report comment" })).toBeVisible();
    await expect(body.getByText("Elphaba won't be told.")).toBeVisible();
  },
};
