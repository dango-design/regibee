import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { FollowButton } from "./follow-button";
import { PublicProfile } from "./public-profile";
import { ProfileActionsMenu } from "./report-dialog";
import { waitForAnimations } from "@/stories/settle";
import { listHeader } from "@/lib/list-headers";
import { PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";

const mockFollow = async () => ({ success: true });
const mockReport = async () => ({ error: null });

/** The "…" at the top right of someone else's profile, as the page passes it. */
const moreAction = (canBlock: boolean) => (
  <ProfileActionsMenu publicId="k7m2p9qx4t" name="Remi & Max" canBlock={canBlock} sendAction={mockReport} blockAction={mockFollow} />
);

const meta: Meta<typeof PublicProfile> = {
  title: "Components/PublicProfile",
  component: PublicProfile,
  args: {
    fullName: "Remi & Max",
    today: "2026-11-02",
    registries: [
      // In the order the page sends them (orderProfileLists): soonest first.
      {
        slug: "christmas",
        title: "Remi & Max's Christmas",
        event_date: "2026-12-25",
        registry_type: "personal",
        event_type: "christmas",
        is_public: true,
        header: { color: "mint", pattern: "holiday" },
      },
      {
        slug: "baby",
        title: "Remi & Max's Baby Registry",
        event_date: "2027-02-10",
        registry_type: "baby",
        event_type: null,
        is_public: false,
        listed_for: "followers",
        header: { color: "blush", pattern: "feet" },
      },
      {
        slug: "anytime-wishlist",
        title: "Remi's Wishlist",
        event_date: null,
        registry_type: "personal",
        event_type: null,
        is_public: true,
        listed_for: "friends",
      },
      {
        slug: "past-housewarming",
        title: "Our New Home",
        event_date: "2026-03-14",
        registry_type: "personal",
        event_type: "housewarming",
        is_public: true,
        header: { color: "sunshine", pattern: "sunny" },
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof PublicProfile>;

// What an approved follower or the owner sees: lists that aren't for everyone
// carry a badge.
export const WithRegistries: Story = {
  args: {
    moreAction: moreAction(true),
    followAction: <FollowButton
        publicId="k7m2p9qx4t"
        name="Remi & Max"
        state="approved"
        returnTo="/u/remi-max-k7m2p9qx4t"
        cancelAction={mockFollow}
      />,
  },
};

// A friend sees who else is friends with both of them, under the name.
export const WithFriendsInCommon: Story = {
  args: {
    publicNote: "We love books, plants and anything handmade.",
    friendsInCommon: [
      { public_id: "g4n8r2wd6h", full_name: "Glinda Upland" },
      { public_id: "z5t7q3mc9k", full_name: "Oz Diggs" },
    ],
    followAction: (
      <FollowButton
        publicId="k7m2p9qx4t"
        name="Remi & Max"
        state="approved"
        followsYou
        returnTo="/u/remi-max-k7m2p9qx4t"
        cancelAction={mockFollow}
      />
    ),
  },
};

// Many of them on a phone: two names, and "3 others" opens the rest.
export const ManyFriendsInCommonOnAPhone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
  args: {
    ...WithFriendsInCommon.args,
    friendsInCommon: ["Dorothy Gale", "Elphaba Thropp", "Glinda Upland", "Henry Gale", "Oz Diggs"].map(
      (full_name, index) => ({ public_id: `friend${index}`, full_name }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("link", { name: "Oz Diggs" })).toBeNull();
    await userEvent.click(await canvas.findByRole("button", { name: "3 others" }));
    await expect(canvas.getByRole("link", { name: "Oz Diggs" })).toBeVisible();
  },
};

// A signed-in visitor who goes to some of the same events: they show under
// the registries, the ones coming up apart from the past ones, and a line
// under the name jumps to them.
export const WithSharedEvents: Story = {
  args: {
    sharedEvents: [
      {
        id: "1",
        title: "Friendsgiving potluck",
        eventType: "potluck",
        eventDate: "2026-11-21",
        time: "5 – 9 PM PST",
        href: "/e/friendsgiving?g=token",
      },
      {
        id: "2",
        title: "Remi & Max's baby shower",
        eventType: "baby_shower",
        eventDate: null,
        time: null,
        href: "/dashboard/events/2",
      },
      {
        id: "3",
        title: "Jo's 30th birthday",
        eventType: "birthday",
        eventDate: "2026-08-15",
        time: "7 PM PDT",
        href: "/e/jo-30?g=token",
      },
      {
        id: "4",
        title: "Come See Our New Place",
        eventType: "housewarming",
        eventDate: "2026-03-14",
        time: "6 – 9 PM PDT",
        href: "/e/new-place?g=token",
      },
    ],
    followAction: (
      <FollowButton
        publicId="k7m2p9qx4t"
        name="Remi & Max"
        state="approved"
        followsYou
        returnTo="/u/remi-max-k7m2p9qx4t"
        cancelAction={mockFollow}
      />
    ),
  },
};

// A profile with a photo, which shows instead of the initials.
export const WithPhoto: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    photoUrl: "/hero/panda.svg",
    isOwnProfile: true,
    sharePath: "/u/remi-max-k7m2p9qx4t",
  },
};

// A visitor who doesn't follow yet, and nothing they can see: the empty state.
export const VisitorNotFollowing: Story = {
  parameters: leadsTo(
    { to: "email-templates--follow-request", via: "Follow", kind: "email" },
  ),
  args: {
    registries: [],
    canSeeMore: true,
    moreAction: moreAction(true),
    followAction: (
      <FollowButton
        publicId="k7m2p9qx4t"
        name="Remi & Max"
        state="none"
        returnTo="/u/remi-max-k7m2p9qx4t"
        requestAction={mockFollow}
        cancelAction={mockFollow}
      />
    ),
  },
};

// The owner's own gift profile, with a line under its heading that says who
// sees each part.
export const OwnGiftProfile: Story = {
  args: {
    isOwnProfile: true,
    sharePath: "/u/remi-max-k7m2p9qx4t",
    header: listHeader({ color: "lavender", pattern: "stars" }),
    giftProfile: {
      birthday: { month: 3, day: 3 },
      sizes: { tops: "M", shoes: "8.5" },
      likes: ["Bubbles", "Tea", "Gardening"],
      skip: ["Candles"],
      audience: { birthday: "everyone", sizes: "private" },
    },
    showBirthday: true,
  },
};

// The owner's own page: "Edit profile" in place of the follow button, and a
// link to choose registries in the empty state.
export const OwnProfileNothingListed: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { registries: [], isOwnProfile: true, sharePath: "/u/remi-max-k7m2p9qx4t" },
};


// A friend's profile: they follow each other, so the button says so, and the
// gift profile shows. Anyone else sees only the name, photo, public note and
// registries. A follower who isn't followed back sees the birthday too.
export const FriendWithGiftProfile: Story = {
  args: {
    publicNote: "Mostly here for birthdays.\nNo gifts needed for the housewarming!",
    giftProfile: {
      birthday: { month: 3, day: 3 },
      sizes: { tops: "M", shoes: "8.5" },
      colors: "Soft pink, silver",
      likes: ["Bubbles", "Tea", "Gardening"],
      skip: ["Candles"],
    },
    showBirthday: true,
    followAction: (
      <FollowButton
        publicId="k7m2p9qx4t"
        name="Remi & Max"
        state="approved"
        followsYou
        returnTo="/u/remi-max-k7m2p9qx4t"
        cancelAction={mockFollow}
      />
    ),
  },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

// The quiet "…" at the top right of the band holds Report, and Block for a
// signed-in visitor.
export const ReportAndBlockMenu: Story = {
  args: { moreAction: moreAction(true) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for Remi & Max" }));
    const body = within(canvasElement.ownerDocument.body);
    await expect(await body.findByRole("menuitem", { name: "Report" })).toBeVisible();
    await expect(body.getByRole("menuitem", { name: "Block" })).toBeVisible();
    await waitForAnimations();
  },
};
