import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitForElementToBeRemoved, within } from "storybook/test";
import { DetailReview } from "./detail-review";
import type { ListPageDetailReview } from "@/lib/list-page-types";

const meta: Meta<typeof DetailReview> = {
  title: "Components/DetailReview",
  component: DetailReview,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof DetailReview>;

const PHOTO =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' fill='%23d9e7f2'/><circle cx='48' cy='44' r='22' fill='%236b8fb0'/></svg>";

const reviews: ListPageDetailReview[] = [
  {
    itemId: "a1",
    title: "Hatch Rest Baby Sound Machine, Night Light & Time-to-Rise",
    imageUrl: PHOTO,
    changes: [
      {
        field: "title",
        before: "Hatch Rest Sound Machine",
        after: "Hatch Rest Baby Sound Machine, Night Light & Time-to-Rise",
        shown: "after",
      },
      { field: "price", before: null, after: 59.99, shown: "after" },
      { field: "image_url", before: null, after: PHOTO, shown: "after" },
    ],
  },
  {
    itemId: "a2",
    title: "Halo Sleepsack Swaddle",
    imageUrl: null,
    changes: [{ field: "price", before: 20, after: 24.99, shown: "before" }],
  },
  {
    itemId: "a3",
    title: "Dr. Brown's Bottle Brush",
    imageUrl: PHOTO,
    changes: [
      { field: "price", before: null, after: 7.49, shown: "after" },
      { field: "image_url", before: null, after: PHOTO, shown: "after" },
    ],
  },
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Keeps the choices in the story, as the page would after saving them.
 * `saveMs` makes each save take that long, like a slow connection.
 */
function Interactive({ initial, saveMs = 0 }: { initial: ListPageDetailReview[]; saveMs?: number }) {
  const [state, setState] = useState(initial);
  return (
    <div className="max-w-2xl">
      <DetailReview
        registryId="demo"
        reviews={state}
        chooseAction={async (_registryId, itemId, field, side) => {
          if (saveMs) await wait(saveMs);
          setState((current) =>
            current.map((review) =>
              review.itemId !== itemId
                ? review
                : {
                    ...review,
                    changes: review.changes.map((c) => (c.field === field ? { ...c, shown: side } : c)),
                  },
            ),
          );
          return {};
        }}
        finishAction={async () => {
          if (saveMs) await wait(saveMs);
          return {};
        }}
        priceChecksAction={async () => {
          if (saveMs) await wait(saveMs);
          return {};
        }}
      />
    </div>
  );
}

// A name guessed from the link replaced, a price the owner had picked kept,
// and one item that only had blanks filled in, opened to show it.
export const ReplacedAndFilled: Story = {
  render: () => <Interactive initial={reviews} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByText("See what was filled in on 1 more item"));
    await expect(await canvas.findByText("Dr. Brown's Bottle Brush")).toBeVisible();
  },
};

// Only blanks were filled in, so there's nothing to compare and the list stays folded.
export const OnlyFilled: Story = {
  render: () => <Interactive initial={[reviews[2]]} />,
};

// Prices the list's page checked found changed (PriceCheck). One kept, one
// switched back with its checks turned off.
export const NewPrices: Story = {
  render: () => (
    <Interactive
      initial={[
        {
          itemId: "p1",
          title: "Hatch Rest Baby Sound Machine",
          imageUrl: PHOTO,
          changes: [{ field: "price", before: 69.99, after: 59.99, shown: "after" }],
        },
        {
          itemId: "p2",
          title: "Halo Sleepsack Swaddle",
          imageUrl: PHOTO,
          changes: [{ field: "price", before: 24.99, after: 29.99, shown: "before" }],
          priceChecksOff: true,
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const swaddle = await canvas.findByRole("checkbox", { name: /Halo Sleepsack Swaddle$/ });
    await expect(swaddle).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Hatch Rest Baby Sound Machine$/ })).not.toBeChecked();
  },
};

// Saves that take a second: each click shows at once, nothing is ignored while
// a save runs, and "Looks good" stays clickable, waiting for the saves first.
export const SlowSaves: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: () => (
    <Interactive
      saveMs={1000}
      initial={[
        {
          itemId: "p1",
          title: "Hatch Rest Baby Sound Machine",
          imageUrl: PHOTO,
          changes: [{ field: "price", before: 69.99, after: 59.99, shown: "after" }],
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const oldPrice = await canvas.findByRole("radio", { name: /^Old price/ });
    const newPrice = canvas.getByRole("radio", { name: /^New price/ });
    await userEvent.click(oldPrice);
    await expect(oldPrice).toBeChecked();
    await userEvent.click(newPrice);
    await expect(newPrice).toBeChecked();
    const checks = canvas.getByRole("checkbox", { name: /Hatch Rest Baby Sound Machine$/ });
    await userEvent.click(checks);
    await expect(checks).toBeChecked();
    const looksGood = canvas.getByRole("button", { name: "Looks good" });
    await expect(looksGood).toBeEnabled();
    await userEvent.click(looksGood);
    await expect(await canvas.findByRole("button", { name: "Saving…" })).toBeDisabled();
    // Three saves and the finish, one after another.
    await waitForElementToBeRemoved(() => canvas.queryByRole("region"), { timeout: 6000 });
  },
};
