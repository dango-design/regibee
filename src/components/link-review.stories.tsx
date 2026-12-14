import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitForElementToBeRemoved, within } from "storybook/test";
import { LinkReview } from "./link-review";
import type { ListPageLinkReview } from "@/lib/list-page-types";

const meta: Meta<typeof LinkReview> = {
  title: "Components/LinkReview",
  component: LinkReview,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof LinkReview>;

function swap(n: number, title: string, rest: Partial<ListPageLinkReview> = {}): ListPageLinkReview {
  const before = `https://www.amazon.com/dp/B0EXAMPLE${n}`;
  return {
    itemId: `a${n}`,
    title,
    imageUrl: null,
    storeName: "Amazon",
    before,
    after: `${before}?colid=EXAMPLE&coliid=IEXAMPLE${n}`,
    shown: "after",
    ...rest,
  };
}

const reviews = [
  swap(1, "Hatch Rest Baby Sound Machine, Night Light & Time-to-Rise"),
  swap(2, "Halo Sleepsack Swaddle", { shown: "before" }),
  swap(3, "Dr. Brown's Bottle Brush"),
];

/** Keeps the choices in the story, as the page would after saving them. */
function Interactive({ initial, error }: { initial: ListPageLinkReview[]; error?: string }) {
  const [state, setState] = useState(initial);
  return (
    <div className="max-w-2xl">
      <LinkReview
        registryId="demo"
        reviews={state}
        chooseAction={async (_registryId, itemId, side) => {
          if (error) return { error };
          setState((current) => current.map((r) => (r.itemId === itemId ? { ...r, shown: side } : r)));
          return {};
        }}
        finishAction={async () => ({})}
      />
    </div>
  );
}

// A few links, with one already switched back.
export const FewLinks: Story = {
  render: () => <Interactive initial={reviews} />,
};

// Switching back and forth, then "Looks good", which hides the notice.
export const SwitchBack: Story = {
  parameters: { storyScreenshot: { skip: true } },
  render: () => <Interactive initial={[reviews[0]]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /^Switch back to the old link for Hatch/ }));
    await userEvent.click(await canvas.findByRole("button", { name: /^Use the registry link for Hatch/ }));
    await expect(await canvas.findByRole("button", { name: /^Switch back/ })).toBeEnabled();
    const region = canvas.getByRole("region");
    await userEvent.click(canvas.getByRole("button", { name: "Looks good" }));
    if (region.isConnected) await waitForElementToBeRemoved(region);
  },
};

// A whole registry's links start folded.
export const ManyLinks: Story = {
  render: () => <Interactive initial={[...reviews, swap(4, "Burp Cloths"), swap(5, "Play Gym"), swap(6, "Crib Sheets")]} />,
};

// A switch that couldn't save goes back to what the item has.
export const SaveFailed: Story = {
  render: () => <Interactive initial={[reviews[0]]} error="Only the list's owner can change this item." />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /^Switch back/ }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Only the list's owner can change this item.");
    await expect(await canvas.findByRole("button", { name: /^Switch back/ })).toBeEnabled();
  },
};
