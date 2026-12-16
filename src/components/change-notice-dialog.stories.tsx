import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ChangeNoticeDialog } from "./change-notice-dialog";
import type { LoadEmail } from "./email-pane";
import { eventChangedHtml } from "@/lib/email-templates";
import type { PendingChange } from "@/lib/event-updates";
import { PHONE_MODES } from "@/stories/viewports";

const newTime: PendingChange = {
  parts: ["time"],
  before: {
    event_date: "2027-03-14",
    start_time: "14:00",
    end_time: "16:00",
    time_zone: "America/Los_Angeles",
    location_name: "Grandma Jo's",
    location_address: "12 Elm St, Portland, OR",
  },
  counts: { going_maybe: 9, not_declined: 14, everyone: 17 },
};

const previewed: Awaited<ReturnType<LoadEmail>> = {
  error: null,
  from: "Sally Owens via Regibee",
  subject: "New time: Remi's Baby Shower",
  html: eventChangedHtml({
    guestName: "Guest",
    hostName: "Sally Owens",
    event: {
      title: "Remi's Baby Shower",
      date: "Sunday, March 14, 2027",
      time: "3:30 – 5:30 PM PDT",
      locationName: "Grandma Jo's",
      locationAddress: "12 Elm St, Portland, OR",
    },
    changes: [{ label: "Time", before: "2 – 4 PM PDT", after: "3:30 – 5:30 PM PDT" }],
    rsvpUrl: "#",
  }),
};

const meta: Meta<typeof ChangeNoticeDialog> = {
  title: "Components/ChangeNoticeDialog",
  component: ChangeNoticeDialog,
  parameters: { layout: "centered" },
  args: {
    eventId: "demo",
    change: newTime,
    onDone: fn(),
    // Server actions can't run in Storybook, so this pretends to send.
    sendAction: fn(async () => ({ error: null, sent: 14 })),
    previewAction: async () => previewed,
  },
};
export default meta;
type Story = StoryObj<typeof ChangeNoticeDialog>;

/** After saving a new time, the host chooses whether to email guests, and whom. */
export const Default: Story = {
  play: async () => {
    await expect(await within(document.body).findByTitle("Email preview")).toBeInTheDocument();
  },
};

/** Where the Send button is, once the dialog has finished opening. */
const sendButtonTop = async () => {
  const button = await within(document.body).findByRole("button", { name: "Send to 14 guests" });
  const dialog = within(document.body).getByRole("dialog");
  await Promise.all(
    (dialog.parentElement?.getAnimations() ?? []).map((animation) => animation.finished.catch(() => {})),
  );
  return Math.round(button.getBoundingClientRect().top);
};

// Answers LoadingPreview's request for the email.
let showPreview = () => {};

/** The email comes from the server. Until it does, the dialog keeps its room, so the buttons don't move under a click. */
export const LoadingPreview: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    previewAction: () =>
      new Promise((resolve) => {
        showPreview = () => resolve(previewed);
      }),
  },
  play: async () => {
    const body = within(document.body);
    await expect(await body.findByText("Loading preview…")).toBeInTheDocument();
    const before = await sendButtonTop();
    showPreview();
    await expect(await body.findByTitle("Email preview")).toBeInTheDocument();
    await expect(await sendButtonTop()).toBe(before);
  },
};

/** The preview couldn't load. The host can still send. */
export const PreviewFailed: Story = {
  args: { previewAction: async () => ({ error: "Something went wrong. Try again." }) },
  play: async () => {
    const body = within(document.body);
    await expect(await body.findByText("The preview didn't load.")).toBeInTheDocument();
    await expect(body.getByRole("button", { name: "Send to 14 guests" })).toBeEnabled();
  },
};

/** A new date and place, with "Everyone invited" chosen. */
export const EveryoneInvited: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { change: { ...newTime, parts: ["date", "place"] } },
  play: async () => {
    const body = within(document.body);
    await userEvent.click(await body.findByRole("radio", { name: /Everyone invited/ }));
    await expect(body.getByRole("button", { name: "Send to 17 guests" })).toBeInTheDocument();
  },
};

/** Past today's email limit, nothing is sent and the dialog says why. */
export const OverTheLimit: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    sendAction: fn(async () => ({
      error: "This message would email 14 people, and you can send 3 more today. Try again tomorrow.",
    })),
  },
  play: async () => {
    const body = within(document.body);
    await userEvent.click(await body.findByRole("button", { name: "Send to 14 guests" }));
    await expect(await body.findByRole("alert")).toHaveTextContent("Try again tomorrow");
  },
};

/** Two guests' addresses bounced twice in a row, so Regibee doesn't email them. */
export const StoppedAddresses: Story = {
  args: { change: { ...newTime, stopped: { going_maybe: 1, not_declined: 2, everyone: 2 } } },
  play: async () => {
    const body = within(document.body);
    await expect(await body.findByText("2 more won't get it: their emails bounced twice.")).toBeInTheDocument();
  },
};

export const Phone: Story = {
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};
