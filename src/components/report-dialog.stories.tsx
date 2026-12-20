import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ReportDialog, ReportLink } from "./report-dialog";
import { PoweredByFooter } from "./site-footer";
import { waitForAnimations } from "@/stories/settle";
import { PHONE_MODES } from "@/stories/viewports";

// Reporting a profile, a comment, an invitation or a list (see "Reports" in
// .claude/rules/reports.md). Nothing is sent from a story.

const sent = fn(async () => ({ error: null }));

const meta: Meta<typeof ReportDialog> = {
  title: "Components/ReportDialog",
  component: ReportDialog,
  parameters: { layout: "centered" },
  args: {
    open: true,
    onOpenChange: fn(),
    target: { kind: "profile", profile: "k7m2p9qx4t" },
    name: "Dana Whitfield",
    sendAction: sent,
  },
};
export default meta;
type Story = StoryObj<typeof ReportDialog>;

/** The form: what's wrong and an optional note. The person reported is never told. */
export const ReportAProfile: Story = {};

/** Sending without a reason asks for one. */
export const NoReasonPicked: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await waitForAnimations();
    await userEvent.click(await body.findByRole("button", { name: "Send report" }));
    await expect(await body.findByRole("alert")).toHaveTextContent("Pick what's wrong first.");
  },
};

/** Picking a reason and sending, signed in: the thank-you offers to block them. */
export const SentWithBlock: Story = {
  args: {
    block: { publicId: "k7m2p9qx4t", name: "Dana Whitfield", blockAction: fn(async () => ({ success: true })) },
  },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await waitForAnimations();
    await userEvent.click(await body.findByRole("radio", { name: "Harassment or hate" }));
    await userEvent.type(body.getByRole("textbox", { name: "Note (optional)" }), "This keeps happening.");
    await userEvent.click(body.getByRole("button", { name: "Send report" }));
    await expect(await body.findByText("Report sent")).toBeVisible();
    await expect(args.sendAction).toHaveBeenCalledWith({
      target: { kind: "profile", profile: "k7m2p9qx4t" },
      reason: "harassment",
      note: "This keeps happening.",
    });
    await expect(body.getByRole("button", { name: "Block Dana" })).toBeVisible();
  },
};

/** An invitation's form. The hosts aren't told. */
export const ReportAnInvitationOnAPhone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { layout: "fullscreen", chromatic: { modes: PHONE_MODES } },
  args: { target: { kind: "event", slug: "backyard-movie-night-x7k2" }, name: null },
};

/** Too many reports today: the form says to email instead. */
export const TooMany: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    sendAction: fn(async () => ({ error: "You've sent a lot of reports today. Email contact@regibee.com instead." })),
    initialReason: "scam",
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await waitForAnimations();
    await userEvent.click(await body.findByRole("button", { name: "Send report" }));
    await expect(await body.findByRole("alert")).toHaveTextContent("Email contact@regibee.com instead.");
  },
};

/** "Report" at the bottom of an invitation or a list: quiet gray text after Privacy. */
export const FooterLink: StoryObj<typeof PoweredByFooter> = {
  parameters: { layout: "padded" },
  render: () => <PoweredByFooter report={<ReportLink target={{ kind: "list", slug: "dana-birthday-x7k2" }} sendAction={sent} />} />,
};
