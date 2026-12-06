import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { RsvpQuestionsEditor } from "./rsvp-questions-editor";
import { defaultQuestions, type RsvpQuestion } from "@/lib/rsvp-questions";

// The RSVP questions part of the event form, on its own.

function Editor({ initial }: { initial: RsvpQuestion[] }) {
  const [questions, setQuestions] = useState(initial);
  return <RsvpQuestionsEditor questions={questions} onChange={setQuestions} />;
}

const meta: Meta<typeof Editor> = {
  title: "Components/RsvpQuestionsEditor",
  component: Editor,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Editor>;

/** A wedding starts with plus-ones' names, meal choice and dietary needs, each closed to its name and settings. */
export const Wedding: Story = { args: { initial: defaultQuestions(["plus_ones", "meal", "diet"]) } };

/** Opening one shows its answer type, choices, who it's asked of and whether it's required. */
export const OpenQuestion: Story = {
  args: { initial: defaultQuestions(["meal", "diet"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Dietary needs/ }));
    await expect(canvas.getByRole("radio", { name: "Choose any" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "For each person" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Other/ })).toBeChecked();
  },
};

/** No questions yet: three answer types to start from, and the ready-made questions. */
export const Empty: Story = {
  args: { initial: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Choose one" }));
    await expect(canvas.getByRole("textbox", { name: "Question" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "Choice 2" })).toBeVisible();
    await expect(canvas.getByRole("radio", { name: "Once per RSVP" })).toBeChecked();
  },
};
