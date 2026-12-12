import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationDesigner, type InvitationPart } from "./invitation-designer";
import { type InvitationDesign } from "./invitation-design-field";
import { Input } from "@/components/base/input/input";
import { DEFAULT_DESIGN, type EventDesign } from "@/lib/event-design";
import { SAMPLE_INVITATION_URL } from "@/lib/event-sample-data";

// The invitation designer's controls: ready-made designs with the photo first,
// and "Change anything", which lists the invitation's parts top to bottom.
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
      <div className="flex max-w-xl flex-col gap-3">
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
          wordsSummary="Who's hosting, and a message"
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

/** It opens on the designs, with the photo first. Picking one sets the color, pattern and fonts. */
export const Designs: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const designs = within(canvas.getByRole("group", { name: "Cards" }));
    // A birthday's designs come first.
    await expect(designs.getAllByRole("button")[0]).toHaveAccessibleName("Confetti");
    await userEvent.click(designs.getByRole("button", { name: "Confetti" }));
    await expect(designs.getByRole("button", { name: "Confetti" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: /Add a photo/ })).toBeVisible();
  },
};

/** With a photo, it's at the top, and every design shows with it. */
export const DesignsWithPhoto: Story = {
  args: { picture: SAMPLE_INVITATION_URL, eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Your photo")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Remove" })).toBeVisible();
  },
};

/**
 * "Change anything" lists the parts top to bottom, each with what it's set
 * to. Opening one tells the preview to outline it. The section box choices
 * show once there's a background.
 */
export const Parts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(within(canvas.getByRole("group", { name: "Cards" })).getByRole("button", { name: "Garden party" }));
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    // Cover is open first.
    await expect(canvas.getByRole("button", { name: /^Cover/ })).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByTestId("part")).toHaveTextContent("cover");
    await userEvent.click(within(canvas.getByRole("group", { name: "Pattern" })).getByRole("button", { name: "Dots" }));
    // Changing a part leaves the design, and the Cover row says what it is now.
    await expect(canvas.getByRole("button", { name: /^Cover/ })).toHaveAccessibleName(/Dots/);

    await userEvent.click(canvas.getByRole("button", { name: /^Sections/ }));
    await expect(canvas.getByTestId("part")).toHaveTextContent("sections");
    await expect(canvas.getByText("Pick a background to change how the boxes look.")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: /^Background/ }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Background" })).getByRole("button", { name: "Match cover" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Sections/ }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Boxes" })).getByRole("button", { name: /One sheet/ }));
    await expect(canvas.getByRole("slider", { name: "Fill" })).toHaveValue("55");
  },
};

/**
 * With a photo, the Cover picks where it goes. On top (the default) the photo
 * takes the cover's place, so there's no color, pattern, icon, shape or
 * frame. In a frame, the cover's color, pattern, shape and frame come back,
 * without the icon, which the photo replaces. Background and colors holds the
 * accent, and a "Match" background follows it.
 */
export const PartsWithPhoto: Story = {
  args: { picture: SAMPLE_INVITATION_URL, eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    await expect(canvas.getByRole("button", { name: /^Cover/ })).toHaveAccessibleName(/Your photo · On top/);
    await expect(canvas.queryByRole("group", { name: "Color" })).toBeNull();
    await expect(canvas.queryByRole("group", { name: "Pattern" })).toBeNull();
    const where = within(canvas.getByRole("group", { name: "Where it goes" }));
    await userEvent.click(where.getByRole("button", { name: "In a frame" }));
    await expect(canvas.getByRole("button", { name: /^Cover/ })).toHaveAccessibleName(/In a frame/);
    await expect(canvas.getByRole("group", { name: "Color" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "Pattern" })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Icon" })).toBeNull();
    await userEvent.click(where.getByRole("button", { name: "On top" }));

    await userEvent.click(canvas.getByRole("button", { name: /^Background and colors/ }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Background" })).getByRole("button", { name: "Match accent" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Accent" })).getByRole("button", { name: "Coral" }));
    await expect(canvas.getByRole("button", { name: /^Background and colors/ })).toHaveAccessibleName(/Match accent · Coral accent/);
  },
};

/**
 * The photo behind it all: the designs show the name on the photo, the
 * Background row says the photo fills it, and the sections' fill starts at 90%.
 */
export const PhotoBehind: Story = {
  args: { picture: "/samples/party-photo.svg", title: "Max Turns 30" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Where it goes" })).getByRole("button", { name: "Behind it all" }));
    await expect(canvas.getByRole("button", { name: /^Background/ })).toHaveAccessibleName(/Your photo/);
    await expect(canvas.getByRole("button", { name: /^Sections/ })).toHaveAccessibleName(/90% fill/);
    await userEvent.click(canvas.getByRole("button", { name: /Designs/ }));
    await expect(canvas.getByRole("group", { name: "Cards" })).toBeVisible();
  },
};

/** The support pages: every part open, to look at. */
export const ReadOnly: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: /^Sections/ })).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.queryByRole("button", { name: "Designs" })).toBeNull();
  },
};

/**
 * A baby shower opens on the scenes made for one. Picking a scene drops the
 * card, and the Cover row recommends that.
 */
export const BabyShowerScenes: Story = {
  args: { eventType: "baby_shower", title: "Remi's Baby Shower" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scenes = within(canvas.getByRole("group", { name: "Scenes" }));
    await expect(scenes.getAllByRole("button")[0]).toHaveAccessibleName("Sleepy moon");
    await userEvent.click(scenes.getByRole("button", { name: "Woodland friends" }));
    await expect(scenes.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** The Cover row on a scene: no card is recommended, and the host can still turn it on. */
export const CardOnScene: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    const card = within(canvas.getByRole("group", { name: "Card" }));
    await expect(card.getByRole("button", { name: /No card.*Recommended/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(card.getByRole("button", { name: "Card" }));
    await expect(canvas.getByText(/covers much of the scene/)).toBeVisible();
    await expect(canvas.getByRole("group", { name: "Pattern" })).toBeVisible();
  },
};

/** What moves: when a guest opens it, on the title, and after Going or Maybe. Choices that need a card are left out without one. */
export const Motion: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    await userEvent.click(canvas.getByRole("button", { name: /^Motion/ }));
    const opens = within(canvas.getByRole("group", { name: "When a guest opens it" }));
    await expect(opens.getByRole("button", { name: "Words fade in" })).toHaveAttribute("aria-pressed", "true");
    await expect(opens.queryByRole("button", { name: "Envelope" })).toBeNull();
    const reply = within(canvas.getByRole("group", { name: "After Going or Maybe" }));
    await userEvent.click(reply.getByRole("button", { name: "Match the scene" }));
    await expect(canvas.getByRole("button", { name: /^Motion/ })).toHaveAccessibleName(/Words fade in · Replies/);
  },
};

/** Picking a scene in Background and colors takes the plain backgrounds away. */
export const ScenePicker: Story = {
  ...BabyShowerScenes,
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await BabyShowerScenes.play!(context);
    await userEvent.click(canvas.getByRole("button", { name: /Change anything/ }));
    await userEvent.click(canvas.getByRole("button", { name: /^Background and colors/ }));
    const scenes = within(canvas.getByRole("group", { name: "Scene" }));
    await expect(scenes.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.queryByRole("group", { name: "Background" })).toBeNull();
  },
};
