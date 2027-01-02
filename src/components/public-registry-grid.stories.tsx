import type { Meta, StoryObj } from "@storybook/react";
import { PublicRegistryGrid } from "./public-registry-grid";
import { SuggestItemDialog } from "./suggest-item-dialog";
import { copyFor } from "@/lib/registry-copy";

const base = {
  image_url: null,
  quantity_needed: 1,
  quantity_fulfilled: 0,
  is_essential: false,
  is_parent_purchased: false,
  is_open_to_used: false,
  minimum_condition: null,
  notes: null,
  category_id: "nursery",
};

const BABY = copyFor({ registryType: "baby" });

const meta: Meta<typeof PublicRegistryGrid> = {
  title: "Components/PublicRegistryGrid",
  component: PublicRegistryGrid,
  parameters: { layout: "padded" },
  // A baby registry's words for what the parents bought, as the page passes them.
  args: {
    selfPurchasedLabel: BABY.selfPurchasedLabel,
    coverFlavor: BABY.coverItemFlavor("Remi & Max"),
    coverAction: BABY.coverItemAction,
  },
};
export default meta;
type Story = StoryObj<typeof PublicRegistryGrid>;

// The stories never send a suggestion.
const suggestButton = () => <SuggestItemDialog registryId="registry-1" action={async () => undefined} />;

// Items from several stores, using each store's real link shapes with
// made-up ids. The Amazon, Target and Walmart links are registry links, so
// their gift dialogs explain how to buy there, whether or not the owner has
// linked that store in settings (only Amazon and Target are linked here). The
// Etsy item's dialog stays as before. The store filter appears because items
// come from more than one store. On wide screens, "Suggest an item" sits in
// the category sidebar.
export const ItemsFromStores: Story = {
  args: {
    parentName: "Remi & Max",
    categories: [{ id: "nursery", name: "Nursery", sort_order: 0 }],
    cashFunds: [],
    myGifts: {},
    coverCounts: {},
    suggestButton: suggestButton(),
    linkedStores: ["amazon", "target"],
    showStoreRegistries: true,
    items: [
      {
        ...base,
        id: "1",
        title: "Solly Baby Wrap, Newborn to Toddler Baby Carrier",
        price: 74,
        is_essential: true,
        external_url: "https://www.amazon.com/dp/B0EXAMPLE?colid=EXAMPLE&coliid=EXAMPLE&psc=1",
      },
      {
        ...base,
        id: "2",
        title: "Hatch Rest+ Sound Machine",
        price: 69.99,
        external_url:
          "https://www.target.com/p/hatch-rest-sound-machine/-/A-00000000?registryId=EXAMPLE&itemLineNum=1",
      },
      {
        ...base,
        id: "3",
        title: "Angelcare Baby Bath Support",
        price: 24.97,
        external_url: "https://www.walmart.com/ip/seort/000000?listRegistryId=EXAMPLE&listRegistryType=BR",
      },
      {
        ...base,
        id: "4",
        title: "Hand-knit Baby Blanket",
        price: 58,
        external_url: "https://www.etsy.com/listing/000000/hand-knit-baby-blanket",
      },
    ],
  },
};

// From an item's link (src/lib/item-share.ts): the sound machine shows first,
// under "Shared with you", and every item has a share button.
const SHARED_ID = "5b1f0c2e-8a7d-4c3b-9e21-0f6a4d2b7c19";
const sharedArgs = {
  ...ItemsFromStores.args,
  items: ItemsFromStores.args!.items!.map((item) => (item.id === "2" ? { ...item, id: SHARED_ID } : item)),
  itemShare: { slug: "remi-and-max-abc123def456", listTitle: "Remi & Max's baby registry" },
};
export const SharedItem: Story = {
  args: { ...sharedArgs, sharedItemId: SHARED_ID },
};

// The item from the link is no longer on the list.
export const SharedItemMissing: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { ...sharedArgs, sharedItemId: "9c1f0c2e-8a7d-4c3b-9e21-0f6a4d2b7c19" },
};

// What a guest sees on each kind of item. The bassinet is reserved by this
// guest, the blanket was given by them, the monitor is reserved by another
// guest, the swing (open to hand-me-downs) was given by another guest, and the
// bath is still open.
export const GiftStates: Story = {
  args: {
    parentName: "Remi & Max",
    categories: [{ id: "nursery", name: "Nursery", sort_order: 0 }],
    cashFunds: [],
    myGifts: {},
    coverCounts: {},
    suggestButton: null,
    shippingAddress: "123 Main St\nApt 4B\nSan Francisco, CA 94102",
    myItemGifts: {
      "1": { purchaseId: "p1", status: "reserved", reservedUntil: "2026-11-15T12:00:00Z", quantity: 1 },
      "2": { purchaseId: "p2", status: "purchased", reservedUntil: null, quantity: 1 },
    },
    reservedCounts: { "1": 1, "3": 1 },
    items: [
      {
        ...base,
        id: "1",
        title: "Halo BassiNest Swivel Sleeper",
        price: 249.99,
        quantity_fulfilled: 1,
        external_url: "https://www.amazon.com/dp/B0EXAMPLE1",
      },
      {
        ...base,
        id: "2",
        title: "Hand-knit Baby Blanket",
        price: 58,
        quantity_fulfilled: 1,
        external_url: "https://www.etsy.com/listing/000000/hand-knit-baby-blanket",
      },
      {
        ...base,
        id: "3",
        title: "Nanit Pro Smart Baby Monitor",
        price: 299,
        quantity_fulfilled: 1,
        external_url: "https://www.target.com/p/nanit-pro/-/A-00000001",
      },
      {
        ...base,
        id: "4",
        title: "4moms MamaRoo Baby Swing",
        price: 219.99,
        quantity_fulfilled: 1,
        is_open_to_used: true,
        minimum_condition: "very-good",
        external_url: null,
      },
      {
        ...base,
        id: "5",
        title: "Angelcare Baby Bath Support",
        price: 24.97,
        is_essential: true,
        external_url: "https://www.walmart.com/ip/seort/000000",
      },
    ],
  },
};

// Items the owners already bought, which guests give by sending the money.
// The stroller is open, with one Gift this button. This guest gave the car
// seat, so its card offers the gift's details. Other guests gave both high
// chairs.
export const CoverStates: Story = {
  args: {
    parentName: "Remi & Max",
    categories: [{ id: "nursery", name: "Nursery", sort_order: 0 }],
    cashFunds: [],
    myGifts: {},
    suggestButton: null,
    paymentMethods: { venmo: "@remi-and-max", zelle: "max@example.com" },
    myItemGifts: {
      "2": { purchaseId: "p2", status: "purchased", reservedUntil: null, quantity: 1 },
    },
    coverCounts: { "2": 1, "3": 2 },
    items: [
      {
        ...base,
        id: "1",
        title: "UPPAbaby Vista V2 Stroller",
        price: 979.99,
        is_parent_purchased: true,
        quantity_fulfilled: 1,
        external_url: "https://www.amazon.com/dp/B0EXAMPLE2",
      },
      {
        ...base,
        id: "2",
        title: "Nuna PIPA Urbn Infant Car Seat",
        price: 549.95,
        is_parent_purchased: true,
        quantity_fulfilled: 1,
        external_url: null,
      },
      {
        ...base,
        id: "3",
        title: "Stokke Tripp Trapp High Chair",
        price: 299,
        quantity_needed: 2,
        is_parent_purchased: true,
        quantity_fulfilled: 2,
        external_url: null,
      },
    ],
  },
};

// Each card leads with the item's photo at full width, uncropped. This guest
// gave the bibs, so a panda sits on their photo. Other guests gave the socks,
// so that photo fades. The plates have no photo and show their category's icon.
export const WithPhotos: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    parentName: "Remi & Max",
    categories: [{ id: "nursery", name: "Feeding", sort_order: 0 }],
    cashFunds: [],
    myGifts: {},
    coverCounts: {},
    suggestButton: null,
    myItemGifts: {
      "2": { purchaseId: "p2", status: "purchased", reservedUntil: null, quantity: 1 },
    },
    items: [
      {
        ...base,
        id: "1",
        title: "Glass Baby Bottles, 4 Pack",
        price: 34.99,
        is_essential: true,
        image_url: "/hero/bottle.svg",
        external_url: "https://www.amazon.com/dp/B0EXAMPLE3",
      },
      {
        ...base,
        id: "2",
        title: "Organic Cotton Bibs",
        price: 18,
        quantity_fulfilled: 1,
        image_url: "/hero/bib.svg",
        external_url: "https://www.etsy.com/listing/000000/organic-cotton-bibs",
      },
      {
        ...base,
        id: "3",
        title: "Newborn Sock Set",
        price: 12.5,
        quantity_needed: 2,
        quantity_fulfilled: 2,
        image_url: "/hero/socks.svg",
        external_url: null,
      },
      {
        ...base,
        id: "4",
        title: "Panda Lovey",
        price: 24,
        notes: "The soft one, not the one with the rattle.",
        image_url: "/hero/panda.svg",
        external_url: null,
      },
      {
        ...base,
        id: "5",
        title: "Silicone Suction Plates",
        price: 21,
        external_url: null,
      },
    ],
  },
};

export const WithPhotosPhone: Story = {
  ...WithPhotos,
  globals: { viewport: { value: "mobile1" } },
};

// What a guest sees after opening a texted link: a 16px search box, so iOS
// doesn't zoom in, and 44px filters and buttons. The categories hide behind
// the floating list button, so "Suggest an item" moves up under the filters.
export const Phone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  ...ItemsFromStores,
  globals: { viewport: { value: "mobile1" } },
};

// A registry with no categories, items or funds yet. Guests can still
// suggest something.
export const NoItemsYet: Story = {
  args: {
    ...ItemsFromStores.args,
    categories: [],
    items: [],
    suggestButton: suggestButton(),
  },
};

// A guest of an everyone-gives-everyone Christmas, on another guest's
// wishlist (src/app/r/[slug]/page.tsx). Each item another guest has says who,
// and whether they bought it or only reserved it, so nobody doubles up. Once
// every one is taken, the tag says it. The guest's own reservation says
// "Reserved for you", and a copy someone else reserved says "Also".
export const FellowGuestsReserved: Story = {
  args: {
    parentName: "Elphaba Thropp",
    categories: [],
    cashFunds: [],
    myGifts: {},
    coverCounts: {},
    suggestButton: null,
    myItemGifts: {
      c3: { purchaseId: "p3", status: "reserved", reservedUntil: "2026-12-14T12:00:00Z", quantity: 1 },
    },
    reservedCounts: { c1: 1, c3: 2, c5: 1 },
    claims: { c1: ["Glinda"], c2: ["Boq", "Nessarose"], c3: ["Fiyero"], c5: ["Glinda", "Boq"] },
    reservedClaims: { c1: ["Glinda"], c3: ["Fiyero"], c5: ["Boq"] },
    items: [
      { ...base, category_id: null, id: "c1", title: "The Secret Life of Trees", price: 18, quantity_fulfilled: 1, external_url: null },
      { ...base, category_id: null, id: "c2", title: "Green tea sampler", price: 32, quantity_needed: 2, quantity_fulfilled: 2, external_url: null },
      { ...base, category_id: null, id: "c3", title: "Sturdy travel umbrella", price: 29, quantity_needed: 3, quantity_fulfilled: 2, external_url: null },
      { ...base, category_id: null, id: "c4", title: "Wool hiking socks", price: 24, external_url: null },
      { ...base, category_id: null, id: "c5", title: "Beeswax candles", price: 16, quantity_needed: 2, quantity_fulfilled: 2, external_url: null },
    ],
  },
};

export const FellowGuestsReservedPhone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  ...FellowGuestsReserved,
  globals: { viewport: { value: "mobile1" } },
};

// A signed-in friend's view: "Group gift" sits beside "Gift this" on each
// open item, and the stroller they started a group gift on links to it.
export const WithGroupGifts: Story = {
  args: {
    ...ItemsFromStores.args,
    items: [
      ...ItemsFromStores.args!.items!.slice(0, 2),
      {
        ...base,
        id: "5",
        title: "UPPAbaby Vista V2 Stroller",
        price: 979.99,
        quantity_fulfilled: 1,
        external_url: null,
      },
    ],
    groupGifts: {
      registryId: "registry-1",
      signedIn: true,
      returnTo: "/r/remi-and-max",
      mine: { "5": { token: "story-group-gift-token-0000", organizer: true } },
    },
  },
  parameters: { nextjs: { appDirectory: true } },
};
