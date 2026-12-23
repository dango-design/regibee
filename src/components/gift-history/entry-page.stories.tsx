import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import { GiftHistoryEntrySkeleton } from "@/components/page-skeletons";
import { entryFor } from "@/lib/gift-history";
import { SAMPLE_ACTIONS, SAMPLE_HISTORY, SAMPLE_TODAY } from "@/stories/sample-gift-history";
import { PHONE_MODES } from "@/stories/viewports";
import { EntryPage } from "./entry-page";

// One person's or couple's gifts.
const meta: Meta<typeof EntryPage> = {
  title: "Gift history/Person",
  component: EntryPage,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/following/gifts/gf" } } },
  args: {
    entry: entryFor(SAMPLE_HISTORY, "gf")!,
    history: SAMPLE_HISTORY,
    ideas: 2,
    today: SAMPLE_TODAY,
    actions: SAMPLE_ACTIONS,
  },
};

export default meta;
type Story = StoryObj<typeof EntryPage>;

export const Couple: Story = {};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

export const Dark: Story = { parameters: { theme: "dark" } };

/** Someone with no Regibee profile. */
export const NoProfile: Story = { args: { entry: entryFor(SAMPLE_HISTORY, "7")!, ideas: 0 } };

/** Someone they follow, with no gifts yet. */
export const NoGiftsYet: Story = { args: { entry: entryFor(SAMPLE_HISTORY, "f-sam")!, ideas: 0 } };

export const EditingPeople: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(page.getByRole("button", { name: /^More actions for Glinda/ }));
    await userEvent.click(await page.findByRole("menuitem", { name: "Edit people" }));
    await page.findByRole("dialog");
  },
};

export const EditingAGift: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(page.getByRole("button", { name: "Edit Dutch oven" }));
    await page.findByRole("dialog");
  },
};

export const Loading: Story = { render: () => <GiftHistoryEntrySkeleton /> };
