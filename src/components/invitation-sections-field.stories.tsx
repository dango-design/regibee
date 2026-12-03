import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { InvitationSectionsField } from "./invitation-sections-field";
import { sectionOrder, type InvitationSectionId } from "@/lib/event-design";

// The order of the sections under the invitation's band, in the event form.

const meta: Meta<typeof InvitationSectionsField> = {
  title: "Components/InvitationSectionsField",
  component: InvitationSectionsField,
  parameters: { layout: "padded" },
  args: { context: { hasMessage: true, editing: true, exchange: null, hasSignup: true } },
  render: function Render(args) {
    const [order, setOrder] = useState<InvitationSectionId[]>(sectionOrder(null));
    const [guests, setGuests] = useState(true);
    const [comments, setComments] = useState(true);
    return (
      <div className="max-w-xl">
        <InvitationSectionsField
          {...args}
          order={order}
          onOrderChange={setOrder}
          showGuestList={guests}
          onShowGuestListChange={setGuests}
          allowComments={comments}
          onAllowCommentsChange={setComments}
        />
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<typeof InvitationSectionsField>;

/**
 * Arrange sections opens the event's sections, in order. The message moves to
 * the top, and the guest list is hidden.
 */
export const Arranging: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Arrange sections" }));
    const rows = () => canvas.getAllByRole("row").map((row) => row.textContent);
    // Only the sections this event can show: no gift exchange or wishlists.
    await expect(rows()).toEqual([
      "Date and place",
      "Message to guests",
      "Updates from the host",
      "RSVP",
      "Who's coming",
      "Sign-up sheet",
      "Comments",
    ]);
    await userEvent.click(canvas.getByRole("button", { name: "Move Message to guests up" }));
    await expect(rows()[0]).toBe("Message to guests");
    await userEvent.click(canvas.getByRole("button", { name: "Hide Who's coming" }));
    await expect(canvas.getByRole("button", { name: "Show Who's coming" })).toBeVisible();
  },
};
