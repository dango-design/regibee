import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationDesigner, type InvitationPart } from "./invitation-designer";
import { type InvitationDesign } from "./invitation-design-field";
import { Input } from "@/components/base/input/input";
import { DEFAULT_DESIGN, type EventDesign } from "@/lib/event-design";
import { SAMPLE_INVITATION_URL } from "@/lib/event-sample-data";

// The invitation designer's controls, in tabs: Design (the gallery, and what
// a design is made of), Words, Sections and Animation.
// The event form puts them beside the preview (InvitationStudio).

const meta: Meta<typeof InvitationDesigner> = {
  title: "Components/InvitationDesigner",
  component: InvitationDesigner,
  parameters: { layout: "padded" },
  args: { eventType: "birthday", title: "Maya's 30th", picture: null },
  render: function Render(args) {
    const [value, setValue] = useState<InvitationDesign>({ color: "", pattern: "dots", font: "modern" });
    const [design, setDesign] = useState<EventDesign>(DEFAULT_DESIGN);
    const [title, setTitle] = useState(args.title);
    const [part, setPart] = useState<InvitationPart | null>(null);
    return (
      // Padded as in InvitationStudio. overflow-hidden keeps the tabs at the top: they stick to
      // whatever scrolls around them, which in a story would be the window.
      <div className="flex max-w-xl flex-col gap-3 overflow-hidden px-4 py-5 sm:px-6">
        <InvitationDesigner
          {...args}
          title={title}
          value={value}
          onChange={setValue}
          design={design}
          onDesignChange={setDesign}
          onAddPicture={() => {}}
          onDropPicture={() => {}}
          onRemovePicture={() => {}}
          titleField={<Input label="Event name" value={title} onChange={setTitle} />}
          wordsFields={<Input label="Hosted by (optional)" />}
          sectionsField={<p className="text-sm text-tertiary">The section order goes here.</p>}
          onPartChange={setPart}
        />
        <p className="text-sm text-tertiary" data-testid="part">
          Outlined in the preview: {part ?? "nothing"}
        </p>
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<typeof InvitationDesigner>;

/** The rows under the gallery, by name. */
const row = (canvas: ReturnType<typeof within>, name: string) => canvas.getByRole("button", { name: new RegExp(`^${name}: `) });

/** It opens on the designs. Picking one sets the whole look, the buttons' color too. */
export const Designs: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const designs = within(canvas.getByRole("group", { name: "Designs" }));
    // A birthday's designs come first, and the host's photo is one of them.
    await expect(designs.getAllByRole("button")[0]).toHaveAccessibleName("Balloon morning");
    await expect(designs.getByRole("button", { name: "Your photo" })).toBeVisible();
    await expect(row(canvas, "Buttons")).toHaveAccessibleName(/Regibee teal/);
    await userEvent.click(designs.getByRole("button", { name: "Confetti" }));
    await expect(designs.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "true");
    await expect(row(canvas, "Card")).toHaveAccessibleName(/Confetti/);
    await expect(row(canvas, "Buttons")).toHaveAccessibleName(/Match the design/);
  },
};

/** With a photo on top, the cards show it, and there's no Card row: the photo takes its place. */
export const DesignsWithPhoto: Story = {
  args: { picture: SAMPLE_INVITATION_URL, eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(row(canvas, "Photo")).toHaveAccessibleName(/On top/);
    await expect(canvas.queryByRole("button", { name: /^Card: / })).toBeNull();
  },
};

/** Every design, narrowed down to the event's kind first. The one picked joins the gallery. */
export const AllDesigns: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /See all \d+ designs/ }));
    const kinds = within(canvas.getByRole("group", { name: "Show designs for" }));
    await expect(kinds.getByRole("button", { name: "Birthday" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(kinds.getByRole("button", { name: "Holidays" }));
    const designs = () => within(canvas.getByRole("group", { name: "Designs" }));
    await expect(designs().queryByRole("button", { name: "Confetti" })).toBeNull();
    await userEvent.click(designs().getByRole("button", { name: "Cabin in the snow" }));
    await expect(designs().getByRole("button", { name: "Cabin in the snow" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** Back from all the designs, the one picked is in the gallery. */
export const PickedFromAll: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await AllDesigns.play!(context);
    await userEvent.click(canvas.getByRole("button", { name: "Back" }));
    const designs = within(canvas.getByRole("group", { name: "Designs" }));
    await expect(designs.getAllByRole("button")).toHaveLength(6);
    await expect(designs.getByRole("button", { name: "Cabin in the snow" })).toHaveAttribute("aria-pressed", "true");
  },
};

/**
 * A card design's parts. Opening one tells the preview to outline it. A
 * changed design is still that design, and Reset puts it back. The boxes
 * row shows once there's a background.
 */
export const Parts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const designs = within(canvas.getByRole("group", { name: "Designs" }));
    await userEvent.click(designs.getByRole("button", { name: "Confetti" }));
    await expect(canvas.queryByRole("button", { name: /^Boxes: / })).toBeNull();
    await userEvent.click(row(canvas, "Background"));
    await expect(canvas.getByTestId("part")).toHaveTextContent("background");
    await userEvent.click(within(canvas.getByRole("group", { name: "Plain" })).getByRole("button", { name: "Match card" }));
    await userEvent.click(row(canvas, "Boxes"));
    await expect(canvas.getByTestId("part")).toHaveTextContent("sections");
    await userEvent.click(within(canvas.getByRole("group", { name: "Boxes" })).getByRole("button", { name: /One sheet/ }));
    await expect(canvas.getByRole("slider", { name: "Fill" })).toHaveValue("55");

    await userEvent.click(row(canvas, "Card"));
    await expect(canvas.getByTestId("part")).toHaveTextContent("cover");
    await userEvent.click(within(canvas.getByRole("group", { name: "Pattern" })).getByRole("button", { name: "Balloons" }));
    await expect(row(canvas, "Card")).toHaveAccessibleName(/Balloons/);
    await expect(designs.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "Reset" })).toBeVisible();
  },
};

/** Reset puts the design back as it was picked. */
export const ResetDesign: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await Parts.play!(context);
    await userEvent.click(canvas.getByRole("button", { name: "Reset" }));
    await expect(row(canvas, "Card")).toHaveAccessibleName(/Confetti/);
    await expect(row(canvas, "Background")).toHaveAccessibleName(/None/);
    await expect(canvas.queryByRole("button", { name: "Reset" })).toBeNull();
  },
};

/**
 * With a photo, the Photo row picks where it goes. On top (the default) the
 * photo takes the card's place. In a frame, the card's color, pattern, shape
 * and frame come back, without the icon, which the photo replaces.
 */
export const PartsWithPhoto: Story = {
  args: { picture: SAMPLE_INVITATION_URL, eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(row(canvas, "Photo"));
    await userEvent.click(within(canvas.getByRole("group", { name: "Where it goes" })).getByRole("button", { name: "In a frame" }));
    await expect(row(canvas, "Photo")).toHaveAccessibleName(/In a frame/);
    await userEvent.click(row(canvas, "Card"));
    await expect(canvas.getByRole("group", { name: "Color" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "Pattern" })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Icon" })).toBeNull();
  },
};

/**
 * The photo as the design: it's the background, and there's no card. Picking
 * another design puts the photo on top of it, so the pick isn't hidden.
 */
export const PhotoBehind: Story = {
  args: { picture: "/samples/party-photo.svg", title: "Max Turns 30" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const designs = within(canvas.getByRole("group", { name: "Designs" }));
    const photo = designs.getByRole("button", { name: "Your photo" });
    await userEvent.click(photo);
    await expect(row(canvas, "Background")).toHaveAccessibleName(/Your photo/);
    await expect(row(canvas, "Boxes")).toHaveAccessibleName(/90% fill/);
    await userEvent.click(designs.getByRole("button", { name: "Cake and bunting" }));
    await expect(photo).toHaveAttribute("aria-pressed", "false");
    await expect(row(canvas, "Background")).toHaveAccessibleName(/Cake and bunting/);
    await expect(row(canvas, "Photo")).toHaveAccessibleName(/On top/);
    await userEvent.click(photo);
    await expect(photo).toHaveAttribute("aria-pressed", "true");
  },
};

/** The support pages: everything open, to look at, with no tabs or gallery. */
export const ReadOnly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(row(canvas, "Background")).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.queryByRole("tab")).toBeNull();
    await expect(canvas.queryByRole("group", { name: "Designs" })).toBeNull();
    await expect(canvas.getByRole("textbox", { name: /Event name/ })).toBeVisible();
  },
};

/** A baby shower opens on the designs made for one. Picking a scene drops the card. */
export const BabyShowerScenes: Story = {
  args: { eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const designs = within(canvas.getByRole("group", { name: "Designs" }));
    await expect(designs.getAllByRole("button")[0]).toHaveAccessibleName("Sleepy moon");
    await userEvent.click(designs.getByRole("button", { name: "Woodland friends" }));
    await expect(designs.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true");
    await expect(row(canvas, "Card")).toHaveAccessibleName(/No card/);
  },
};

/** The Card row on a scene: no card is recommended, and the host can still turn it on. */
export const CardOnScene: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(row(canvas, "Card"));
    const card = within(canvas.getByRole("group", { name: "Card" }));
    await expect(card.getByRole("button", { name: /No card.*Recommended/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(card.getByRole("button", { name: "Card" }));
    await expect(canvas.getByText(/covers much of the scene/)).toBeVisible();
    await expect(canvas.getByRole("group", { name: "Pattern" })).toBeVisible();
  },
};

/** The words have a tab. Changing the title or the message outlines it. */
export const Words: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", { name: "Words" }));
    await userEvent.click(canvas.getByRole("textbox", { name: /Event name/ }));
    await expect(canvas.getByTestId("part")).toHaveTextContent("title");
    await userEvent.click(canvas.getByRole("textbox", { name: /Hosted by/ }));
    await expect(canvas.getByTestId("part")).toHaveTextContent("words");
  },
};

/** What moves: the scene, when a guest opens it, on the title, and after Going or Maybe. Choices that need a card are left out without one. */
export const Motion: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(canvas.getByRole("tab", { name: "Animation" }));
    const background = within(canvas.getByRole("group", { name: "In the background" }));
    await expect(background.getByRole("button", { name: "Moving" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(background.getByRole("button", { name: "Still" }));
    await expect(background.getByRole("button", { name: "Still" })).toHaveAttribute("aria-pressed", "true");
    const opens = within(canvas.getByRole("group", { name: "When a guest opens it" }));
    await expect(opens.getByRole("button", { name: "Words fade in" })).toHaveAttribute("aria-pressed", "true");
    await expect(opens.queryByRole("button", { name: "Envelope" })).toBeNull();
    const reply = within(canvas.getByRole("group", { name: /^After a guest RSVPs/ }));
    await userEvent.click(reply.getByRole("button", { name: "Match the scene" }));
    await expect(reply.getByRole("button", { name: "Match the scene" })).toHaveAttribute("aria-pressed", "true");
  },
};

/**
 * The background is one choice: a scene or a plain color. The buttons follow
 * a scene, whatever color they had, and a plain color brings the card back.
 */
export const ScenePicker: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(row(canvas, "Background"));
    const plain = within(canvas.getByRole("group", { name: "Plain" }));
    const scenes = within(canvas.getByRole("group", { name: "Scene" }));
    await expect(scenes.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(plain.getByRole("button", { name: "Sage" }));
    await expect(plain.getByRole("button", { name: "Sage" })).toHaveAttribute("aria-pressed", "true");
    await expect(scenes.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "false");
    await expect(row(canvas, "Card")).toHaveAccessibleName(/Sage · Flowers/);
    // A color the host picked themselves gives way to the scene's.
    await userEvent.click(row(canvas, "Buttons"));
    await userEvent.click(canvas.getByRole("button", { name: "Coral" }));
    await expect(row(canvas, "Buttons")).toHaveAccessibleName(/Coral/);
    await userEvent.click(row(canvas, "Background"));
    await userEvent.click(within(canvas.getByRole("group", { name: "Scene" })).getByRole("button", { name: "Duck pond" }));
    await expect(row(canvas, "Card")).toHaveAccessibleName(/No card/);
    await expect(row(canvas, "Buttons")).toHaveAccessibleName(/Match the design/);
  },
};
