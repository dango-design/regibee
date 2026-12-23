import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { GiftHistorySkeleton } from "@/components/page-skeletons";
import { EMPTY_HISTORY, SAMPLE_ACTIONS, SAMPLE_HISTORY, SAMPLE_TODAY } from "@/stories/sample-gift-history";
import { PHONE_MODES } from "@/stories/viewports";
import { typeInto } from "@/stories/type-into";
import { GiftsPage } from "./gifts-page";

// The Gifts view of the Friends tab.
const meta: Meta<typeof GiftsPage> = {
  title: "Gift history/Gifts",
  component: GiftsPage,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true, navigation: { pathname: "/dashboard/following/gifts" } } },
  args: {
    history: SAMPLE_HISTORY,
    today: SAMPLE_TODAY,
    birthday: { name: "Oz Diggs", when: "In 9 days", lastGift: "Last year's gift: cast iron skillet", photoUrl: null, href: "#" },
    roundups: [
      {
        key: "christmas-2026",
        question: "Who gave you both what this Christmas?",
        line: "3 people are ready to fill in. Already there: Dutch oven, wool blanket & beeswax candles.",
        thanks: false,
      },
    ],
    startWhen: { occasion: "Christmas", year: 2026, month: null },
    actions: SAMPLE_ACTIONS,
  },
};

export default meta;
type Story = StoryObj<typeof GiftsPage>;

export const Everyone: Story = {};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

export const Dark: Story = { parameters: { theme: "dark" } };

export const NothingYet: Story = { args: { history: EMPTY_HISTORY, birthday: null, roundups: [] } };

export const Loading: Story = { render: () => <GiftHistorySkeleton /> };

/** One line fills in the rows under it. */
export const AddingAGift: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(page.getByRole("button", { name: "Add a gift" }));
    const dialog = within(await page.findByRole("dialog"));
    await typeInto(dialog.getByRole("textbox", { name: "The gift, in one line" }), "Headphones from Oz for my birthday");
    await expect(dialog.getByRole("button", { name: /^Gift/ })).toHaveTextContent("Headphones");
    await expect(dialog.getByRole("button", { name: /^From/ })).toHaveTextContent("Oz Diggs");
    await expect(dialog.getByRole("button", { name: /^For/ })).toHaveTextContent("Birthday");
  },
};
