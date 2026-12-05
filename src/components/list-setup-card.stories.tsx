import type { Meta, StoryObj } from "@storybook/react";
import { ListSetupCard } from "./list-setup-card";
import { setupSteps } from "@/lib/list-setup";
import { leadsTo } from "@/stories/flows/flow-edges";

const meta: Meta<typeof ListSetupCard> = {
  title: "Components/ListSetupCard",
  component: ListSetupCard,
  parameters: { layout: "padded" },
  args: {
    registryId: "demo",
    boughtItemId: "item-1",
    paymentsHref: "#payment-methods",
    sharePath: "/r/demo",
    saveAction: async () => ({ error: null }),
  },
  render: (args) => (
    <div className="max-w-3xl">
      <ListSetupCard {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof ListSetupCard>;

const facts = {
  itemCount: 1,
  boughtCount: 0,
  hasPaymentMethods: false,
  isPrivate: false,
  shared: false,
  boughtLabel: "Bought early",
};

// A baby registry with its first item: one step done, a button on each of the rest.
export const FirstItemAdded: Story = {
  parameters: leadsTo(
    { to: "components-ownerlisttop--share-open", via: "Share" },
  ),
  args: { steps: setupSteps(facts) },
};

// A private wishlist with nothing on it: no link to share, and nothing for "Show me" to open.
export const NewPrivateList: Story = {
  args: {
    steps: setupSteps({ ...facts, itemCount: 0, isPrivate: true, boughtLabel: "Already bought" }),
    boughtItemId: null,
  },
  parameters: { chromatic: { disableSnapshot: true } },
};
