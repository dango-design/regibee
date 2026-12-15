import type { Meta, StoryObj } from "@storybook/react";
import { withScene } from "@/lib/event-design";
import { designFromHeader, type ListDesign } from "@/lib/list-design";
import { listHeader } from "@/lib/list-headers";
import type { ListPreview } from "@/lib/list-preview";
import { PHONE_MODES } from "@/stories/viewports";
import { GuestListLayout } from "./guest-list-layout";
import { BABY_LIST, CHRISTMAS_LIST, WEDDING_LIST, pickedDesign, sampleGifts, sampleOwnerChip } from "./list-design-samples";
import { NavBar } from "./nav-bar";

// A list's guest page with a design its managers picked (src/lib/list-design.ts).
// Lists with none are in "Components/WishListHero" and "Components/PublicRegistryHero".

function DesignedList({
  list,
  look,
  photoUrl = null,
  boughtEarly,
  fund,
}: {
  list: ListPreview;
  look: ListDesign;
  photoUrl?: string | null;
  boughtEarly?: string[];
  fund?: string;
}) {
  const { items, categories, ...top } = list;
  return (
    <div className="min-h-screen bg-primary">
      <NavBar account={null} returnTo="/r/x" />
      <GuestListLayout {...top} look={look} header={null} icon="gift" photoUrl={photoUrl} ownerChip={top.ownerName && sampleOwnerChip(top.ownerName)}>
        {sampleGifts({ items, categories, ...top }, { boughtEarly, fund })}
      </GuestListLayout>
    </div>
  );
}

const meta: Meta<typeof DesignedList> = {
  title: "Pages/Designed list",
  component: DesignedList,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
};
export default meta;
type Story = StoryObj<typeof DesignedList>;

/** A scene behind it all: the name sits on the picture, and the gifts on a nearly solid sheet. */
export const Scene: Story = { args: { list: BABY_LIST, look: pickedDesign("paper-woodland") } };

export const SceneDark: Story = { ...Scene, parameters: { theme: "dark" } };

/**
 * The stroller was bought early, so its card has a light tint. Its button and
 * the gift fund's match the others, in the design's color.
 */
export const BoughtEarly: Story = {
  args: { ...Scene.args, boughtEarly: ["Everyday stroller"], fund: "Diaper fund" },
};

export const BoughtEarlyDark: Story = { ...BoughtEarly, parameters: { theme: "dark" } };

export const SceneOnPhone: Story = {
  args: { list: CHRISTMAS_LIST, look: pickedDesign("painted-winter") },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** The stork is high in its picture. On a phone it shows between the words and the summary card, under any title. */
export const StorkOnPhone: Story = {
  args: { list: BABY_LIST, look: pickedDesign("print-stork") },
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

/** The moon, in the same place. */
export const MoonOnPhone: Story = { ...StorkOnPhone, args: { list: BABY_LIST, look: pickedDesign("painted-moon") } };

/** A card with a shape, a frame and an icon, on a background. The gifts sit straight on it. */
export const Card: Story = { args: { list: WEDDING_LIST, look: pickedDesign("elegant", { icon: "heart" }) } };

/** The same on one sheet, with a shadow. */
export const CardWithSheet: Story = {
  args: { list: WEDDING_LIST, look: pickedDesign("picnic", { sectionLayout: "sheet", sectionBorder: "shadow" }) },
};

/** The managers' photo behind it all. */
export const PhotoBehind: Story = {
  args: { list: CHRISTMAS_LIST, look: pickedDesign("confetti", { photoPlacement: "behind" }), photoUrl: "/samples/party-photo.svg" },
};

/** The photo as the cover, in the cover's shape. */
export const PhotoCover: Story = {
  args: { list: CHRISTMAS_LIST, look: pickedDesign("confetti", { photoPlacement: "top" }), photoUrl: "/samples/party-photo.svg" },
};

/** A list that had a header, with only a font and a background picked: its band stays across the page. */
export const BandOnBackground: Story = {
  args: {
    list: BABY_LIST,
    look: (() => {
      const look = designFromHeader(listHeader({ color: "rose", pattern: "animals" }));
      return { ...look, font: "playful", design: { ...look.design, backdrop: "blush" } };
    })(),
  },
};

/** A scene with the card turned back on, and the photo in a circle on it. */
export const CardOnScene: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    list: BABY_LIST,
    photoUrl: "/samples/party-photo.svg",
    look: (() => {
      const look = pickedDesign("sweet");
      return { ...look, design: { ...withScene(look.design, "painted-moon"), cover: "card" as const } };
    })(),
  },
};
