import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { giftThanksHtml } from "@/lib/email-templates";
import { emailPreviewHtml } from "@/stories/email-preview-html";
import { SayThanksDialog, type ThanksActions } from "./gift-thanks";

const parts = {
  senderName: "Remi",
  giftTitle: "Philips Avent Natural Baby Bottles, 4 pack",
  imageUrl: null,
  quantity: 1,
  giftMessage: "Congratulations!",
  list: { title: "Remi & Max's Baby Registry", url: "https://www.regibee.com/r/remi-and-max-abc123" },
};

// Server actions can't run in Storybook, so these pretend to load and send.
const actions: ThanksActions = {
  preview: async () => ({
    error: null,
    from: "Remi via Regibee",
    to: "Alex Kim",
    subject: "Remi says thank you for “Philips Avent Natural Baby Bottles, 4 pack”",
    html: giftThanksHtml({ ...parts, body: null }),
    parts,
  }),
  send: fn(async (_gift: string, _list: string, input: { body?: string | null }) => ({
    error: null,
    thanks: { name: "Remi", body: input.body || null, created_at: "2026-11-30T18:00:00Z", mine: true },
  })),
};

const meta: Meta<typeof SayThanksDialog> = {
  title: "Components/SayThanksDialog",
  component: SayThanksDialog,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    onClose: fn(),
    registryId: "demo",
    gift: { id: "guest", buyer_name: "Alex Kim", message: "Congratulations!" },
    actions,
  },
};
export default meta;
type Story = StoryObj<typeof SayThanksDialog>;

/** What the guest wrote, a box for the thank-you, and the email beside it. */
export const Default: Story = {};

/** The email follows the words, and Send closes the dialog. */
export const WithWords: Story = {
  play: async ({ args }) => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await userEvent.type(dialog.getByRole("textbox", { name: /^Message/ }), "We use them every night.");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("We use them every night."));
    await userEvent.click(dialog.getByRole("button", { name: "Send" }));
    await expect(args.actions!.send).toHaveBeenCalledWith("guest", "demo", { body: "We use them every night." });
    await expect(args.onClose).toHaveBeenCalled();
  },
};
