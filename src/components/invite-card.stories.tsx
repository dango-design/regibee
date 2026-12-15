import type { Meta, StoryObj } from "@storybook/react";
import { Button } from "@/components/ui/button";
import { listHeader } from "@/lib/list-headers";
import { PHONE_MODES } from "@/stories/viewports";
import { DeadLink, EventCover, InviteCard, ListCover } from "./invite-card";

const meta: Meta<typeof InviteCard> = {
  title: "Components/InviteCard",
  component: InviteCard,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
};
export default meta;
type Story = StoryObj<typeof InviteCard>;

const buttons = (
  <>
    <p className="text-sm text-tertiary">Sign in or create an account to accept.</p>
    <div className="flex flex-wrap justify-center gap-3">
      <Button>Sign in</Button>
      <Button variant="outline">Create account</Button>
    </div>
  </>
);

// Helping manage a list, signed out: the top of the list, in its own look.
export const ManageAList: Story = {
  args: {
    cover: (
      <ListCover
        title="Max's 30th Birthday"
        look={{
          header: { color: "marigold", pattern: "balloons", font: "classic" },
          kind: "Birthday",
          icon: "cake",
          photoUrl: null,
        }}
      />
    ),
    inviter: { name: "Max Porter" },
    inviterHeader: listHeader({ color: "lavender", pattern: "confetti" }),
    title: "You're invited!",
    children: (
      <>
        <p className="text-secondary">
          <strong>Max Porter</strong> invited you to help manage <strong>Max&apos;s 30th Birthday</strong>.
        </p>
        {buttons}
      </>
    ),
  },
};

// The same, for a list designed on a scene.
export const ManageAListOnAScene: Story = {
  args: {
    ...ManageAList.args,
    cover: (
      <ListCover
        title="Max's 30th Birthday"
        look={{
          header: { color: "peach", pattern: "balloons", font: "playful" },
          cover: { scene: "painted-balloons", color: "#ffd2b3", pattern: "balloons", noIcon: false },
          kind: "Wishlist",
          icon: "gift",
          photoUrl: null,
        }}
      />
    ),
  },
};

// Co-hosting an event, on a phone: the top of its invitation.
export const CoHostOnPhone: Story = {
  args: {
    cover: (
      <EventCover
        event={{
          title: "Olivia's Bridal Shower",
          event_date: "2027-05-15",
          event_type: "bridal_shower",
          image_url: null,
          theme_color: "#a0e6d2",
          header_pattern: "flowers",
          title_font: "classic",
          design: null,
        }}
      />
    ),
    inviter: { name: "Aunt Linda" },
    title: "Co-host Olivia's Bridal Shower",
    children: (
      <>
        <p className="text-secondary">
          <strong>Aunt Linda</strong> asked you to co-host <strong>Olivia&apos;s Bridal Shower</strong> on Saturday, May 15, 2027.
        </p>
        {buttons}
      </>
    ),
  },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// An event whose invitation is on a scene.
export const CoHostWithScene: Story = {
  args: {
    ...CoHostOnPhone.args,
    cover: (
      <EventCover
        event={{
          title: "Olivia's Bridal Shower",
          event_date: "2027-05-15",
          event_type: "bridal_shower",
          image_url: null,
          theme_color: "#a0e6d2",
          header_pattern: null,
          title_font: "classic",
          design: { scene: "painted-winter", cover: "none" },
        }}
      />
    ),
  },
};

// A link that opens nothing: a typo, or something that's gone.
export const LinkThatOpensNothing: Story = {
  render: () => (
    <DeadLink title="This link doesn't open a list">
      The link may be wrong or out of date. Ask the person who sent it for the current link.
    </DeadLink>
  ),
};
