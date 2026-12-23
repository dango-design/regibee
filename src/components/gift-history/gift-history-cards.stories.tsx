import type { Meta, StoryObj } from "@storybook/react";
import { giftsBetween } from "@/lib/gift-history";
import { EMPTY_HISTORY, SAMPLE_ACTIONS, SAMPLE_HISTORY } from "@/stories/sample-gift-history";
import { GiftsBetweenSection } from "./gifts-between";
import { RoundupCard } from "./roundup-card";

// Where the gift history shows on other pages: Home and a friend's profile.
const meta: Meta = { title: "Gift history/On other pages", decorators: [(Story) => <div className="max-w-xl p-4"><Story /></div>] };

export default meta;
type Story = StoryObj;

export const HomeAsks: Story = {
  render: () => (
    <RoundupCard
      hideAction={SAMPLE_ACTIONS.finish}
      roundup={{
        key: "christmas-2026",
        question: "Who gave you both what this Christmas?",
        line: "3 people are ready to fill in. Already there: Dutch oven, wool blanket & beeswax candles.",
        faces: [
          [{ name: "Glinda Upland", photoUrl: null, linked: true }, { name: "Fiyero Tigelaar", photoUrl: null, linked: true }],
          [{ name: "Mom", photoUrl: null, linked: true }, { name: "Dad", photoUrl: null, linked: false }],
          [{ name: "Oz Diggs", photoUrl: null, linked: true }],
          [{ name: "Aunt Rose", photoUrl: null, linked: false }],
        ],
        more: 2,
      }}
    />
  ),
};

export const OnAProfile: Story = { render: () => <GiftsBetweenSection between={giftsBetween(SAMPLE_HISTORY, "glinda")!} /> };

export const OnAProfileWithNone: Story = { render: () => <GiftsBetweenSection between={giftsBetween(EMPTY_HISTORY, "sam")!} /> };
