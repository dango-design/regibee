import type { Meta, StoryObj } from "@storybook/react";
import { GiftRoundupSkeleton } from "@/components/page-skeletons";
import { christmasRoundup, eventRoundup } from "@/lib/gift-roundup";
import { EMPTY_HISTORY, SAMPLE_ACTIONS, SAMPLE_HISTORY, SAMPLE_TODAY } from "@/stories/sample-gift-history";
import { PHONE_MODES } from "@/stories/viewports";
import { RoundupPage } from "./roundup-page";

// Who gave you what for one occasion, and then the thanks.
const nav = (query: Record<string, string> = {}) => ({
  appDirectory: true,
  navigation: { pathname: "/dashboard/following/gifts/round-up/christmas-2026", query },
});

const meta: Meta<typeof RoundupPage> = {
  title: "Gift history/Round-up",
  component: RoundupPage,
  parameters: { layout: "fullscreen", nextjs: nav() },
  args: {
    roundup: christmasRoundup(2026),
    history: SAMPLE_HISTORY,
    guests: [],
    nothing: ["in:f-sam"],
    thanked: [],
    today: SAMPLE_TODAY,
    actions: SAMPLE_ACTIONS,
  },
};

export default meta;
type Story = StoryObj<typeof RoundupPage>;

export const Christmas: Story = {};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** After their own party: only what they got, from the guests who came. */
export const AfterAShower: Story = {
  args: {
    roundup: eventRoundup({ id: "00000000-0000-4000-8000-000000000001", title: "Remi's baby shower", occasion: "Baby shower", date: "2026-12-12" }),
    history: EMPTY_HISTORY,
    guests: [
      { name: "Glinda Upland", publicId: "glinda", household: "a" },
      { name: "Fiyero Tigelaar", publicId: "fiyero", household: "a" },
      { name: "Priya Shah", household: "b" },
    ],
    nothing: [],
  },
};

export const SayThanks: Story = { parameters: { nextjs: nav({ step: "thanks" }) } };

export const EveryoneThanked: Story = {
  args: { thanked: ["g1", "g2", "g4"] },
  parameters: { nextjs: nav({ step: "thanks" }) },
};

export const Loading: Story = { render: () => <GiftRoundupSkeleton /> };
