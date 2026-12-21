import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, mocked, screen, userEvent, waitFor, within } from "storybook/test";
import { EventSendComposer } from "./event-send-composer";
import { sampleEvent, sampleGuests, sampleSendSetup, sampleSends } from "@/lib/event-sample-data";
import { PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";
import { emailPreviewHtml } from "@/stories/email-preview-html";
import { waitForAnimations, waitForDialogFocus } from "@/stories/settle";

// The composer opens with the guests the host picked on the guest list:
// Fiyero (invited already), Madame Morrible (not sent anything yet) and
// Doctor Dillamond, who has no email address.
const meta: Meta<typeof EventSendComposer> = {
  title: "Components/EventSendComposer",
  component: EventSendComposer,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    onOpenChange: fn(),
    eventId: sampleEvent.id,
    guests: sampleGuests,
    setup: sampleSendSetup,
    // Without the draft, which the composer would open with.
    sends: sampleSends.filter((send) => send.status !== "draft"),
    start: { kind: "invitation", guestIds: ["g4", "g6", "g7"] },
    replyToEmail: "linda@example.com",
    actions: {
      send: fn(async () => ({ error: null, sendId: "s9", sendAt: "2026-02-28T18:00:10Z", guests: 2, emails: 2 })),
      deliver: fn(async () => ({ error: null, sent: 2, emails: 2 })),
      cancel: fn(async () => ({ error: null })),
      saveDraft: fn(async () => ({ error: null, sendId: "s9" })),
      saveReminder: fn(async () => ({ error: null })),
      sendTest: fn(async (_eventId: string, input: { to?: string }) => ({ error: null, to: input.to })),
    },
  },
};
export default meta;
type Story = StoryObj<typeof EventSendComposer>;

/** The invitation, with the uploaded picture on top, and why one guest is skipped. */
export const Default: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-eventsendcomposer--sending", via: "Send invitation to 2 guests" },
  ) },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitFor(() => expect(dialog.getByText("1 has no email address. Text them their link instead.")).toBeVisible());
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send invitation to 2 guests" })).toBeVisible());
  },
};

/** A save the date: no reply-by line, no gift line and no button choice. */
export const SaveTheDate: Story = {
  args: { start: { kind: "save_the_date", guestIds: ["g4", "g6"] } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await expect(dialog.queryByRole("checkbox", { name: /Please reply by/ })).toBeNull();
    await waitFor(() => expect(dialog.getByRole("button", { name: "Send save the date to 2 guests" })).toBeVisible());
  },
};

/** Sending later: a day and an hour. */
export const Later: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("radio", { name: "Later" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Schedule" })).toBeVisible());
    await waitFor(() => expect(dialog.getByText("It goes out within the hour after.")).toBeVisible());
  },
};

/** Send asks first: who gets it and the subject. Nothing goes until the host says yes. */
export const AskingFirst: Story = {
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: "Send invitation to 2 guests" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Send this invitation to 2 guests?" }));
    await expect(confirm.getByRole("button", { name: "Send now" })).toBeInTheDocument();
    await expect(confirm.getByText("Subject")).toBeInTheDocument();
    await waitForAnimations();
  },
};

/** Scheduling asks first too, and says when it goes. */
export const AskingFirstLater: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("radio", { name: "Later" }));
    await userEvent.click(dialog.getByRole("button", { name: "Schedule" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Schedule this invitation for 2 guests?" }));
    await expect(confirm.getByText("Sends")).toBeInTheDocument();
    await expect(confirm.getByRole("button", { name: "Schedule" })).toBeInTheDocument();
  },
};

/** Send saves it with the host's choices, then the page waits for Undo. */
export const Sending: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "email-templates--event-invitation-from-composer", via: "When the 15 seconds to undo are up", kind: "email" },
    ),
  },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("checkbox", { name: /Please reply by/ }));
    await userEvent.click(dialog.getByRole("button", { name: "Send invitation to 2 guests" }));
    // Nothing is saved until the host says yes.
    await expect(args.actions!.send).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Send now" }));
    // It sends once the question has closed (CONFIRM_CLOSE_MS).
    await waitFor(() =>
      expect(args.actions!.send).toHaveBeenCalledWith(
        sampleEvent.id,
        expect.objectContaining({
          kind: "invitation",
          guestIds: ["g4", "g6", "g7"],
          sendAt: null,
          content: expect.objectContaining({ replyBy: false }),
        }),
      ),
    );
  },
};

/** Every line of the email can say something else. The preview follows, and empty fields keep the usual words. */
export const TheirOwnWords: Story = {
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Typing scrolls the dialog, so let it finish opening first.
    await waitForAnimations();
    await userEvent.type(dialog.getByRole("textbox", { name: "From" }), "Remi&Max 🍼");
    await expect(dialog.getByText('Guests see "Remi&Max 🍼 via Regibee".')).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await expect(dialog.getByRole("textbox", { name: "Line above the title" })).toHaveAttribute(
      "placeholder",
      "Remi&Max 🍼 invited you",
    );
    await expect(dialog.getByRole("textbox", { name: "Link to gifts" })).toHaveAttribute("placeholder", "See the registry");
    await userEvent.type(dialog.getByRole("textbox", { name: "Title" }), "Come meet the bump");
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Come meet the bump"));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Remi&amp;Max 🍼 invited you"));
    await expect(args.actions!.send).not.toHaveBeenCalled();
  },
};

/** The host mentions the registry instead of linking to it, or leaves it out. Each has its own words. */
export const MentionsRegistry: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("See the registry"));
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await userEvent.type(dialog.getByRole("textbox", { name: "Link to gifts" }), "See our registry");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("See our registry"));
    // "See our registry" would be wrong on a link that opens the invitation, so the mention has its own words.
    await userEvent.click(dialog.getByRole("radio", { name: "Mention" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("The registry is on the invitation"));
    await expect(emailPreviewHtml(preview)).not.toContain("See our registry");
    await expect(dialog.getByRole("textbox", { name: "Line about gifts" })).toHaveValue("");
    await userEvent.click(dialog.getByRole("radio", { name: "Leave out" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("The registry is on the invitation"));
    await userEvent.click(dialog.getByRole("radio", { name: "Link" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("See our registry"));
  },
};

/** The guests like the guest list: who hasn't had this email comes first, and each row says what they've had. */
export const PickingGuests: Story = {
  args: { start: { kind: "invitation", guestIds: [] } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: "Choose guests" }));
    await expect(dialog.getByRole("button", { name: "Not sent yet (2)" })).toHaveAttribute("aria-pressed", "true");
    // Doctor Dillamond has no email address, so only Madame Morrible can be picked.
    await expect(dialog.getByRole("checkbox", { name: "Doctor Dillamond" })).toBeDisabled();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Select all 1 shown" }));
    await expect(dialog.getByRole("button", { name: "Send invitation to 1 guest" })).toBeEnabled();
    await userEvent.click(dialog.getByRole("button", { name: "Everyone (7)" }));
    await expect(dialog.getByRole("checkbox", { name: "Madame Morrible" })).toBeChecked();
    await expect(dialog.getByRole("row", { name: /Fiyero Tigelaar/ })).toHaveTextContent("Delivered");
  },
};

/** Done puts the form back, with who the email goes to now. */
export const GuestsPicked: Story = {
  args: { start: { kind: "invitation", guestIds: [] } },
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: "Choose guests" }));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Madame Morrible" }));
    await userEvent.click(dialog.getByRole("button", { name: "Done" }));
    await expect(dialog.getByText("Madame Morrible", { selector: "p" })).toBeVisible();
    await waitFor(() => expect(dialog.getByRole("button", { name: "Change guests" })).toHaveFocus());
  },
};

/** A reminder, which looks like the invitation, and the day Regibee sends one by itself. */
export const Reminder: Story = {
  args: { start: { kind: "reminder", guestIds: [] } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitFor(() =>
      expect(dialog.getByText("Regibee sends one like this on Wed, Mar 4 to guests who haven't replied.")).toBeVisible(),
    );
  },
};

/** The "Hosted by" line shows when the From name is someone else's. It can say something else, or go, from the design on top too. */
export const HostedByLine: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("Hosted by"));
    await userEvent.type(dialog.getByRole("textbox", { name: "From" }), "Remi");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Hosted by Aunt Linda &amp; Grandma Jo"));
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await userEvent.type(dialog.getByRole("textbox", { name: "Hosted by line" }), "With love from Linda");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("With love from Linda"));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Hosted by line" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("With love from Linda"));
  },
};

/** Closing with changes asks first. The draft keeps its guests. */
export const ClosingAsks: Story = {
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.type(dialog.getByRole("textbox", { name: "From" }), "Remi&Max");
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    const asks = within(await screen.findByRole("dialog", { name: "Save this as a draft?" }));
    await expect(asks.getByRole("button", { name: "Save draft" })).toBeInTheDocument();
    await waitForAnimations();
  },
};

export const ClosingSavesADraft: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    await ClosingAsks.play!(context);
    const { args } = context;
    await userEvent.click(within(screen.getByRole("dialog", { name: "Save this as a draft?" })).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
    await expect(args.actions!.saveDraft).toHaveBeenCalledWith(
      sampleEvent.id,
      expect.objectContaining({
        draftId: null,
        kind: "invitation",
        content: expect.objectContaining({ from: "Remi&Max" }),
        guestIds: ["g4", "g6", "g7"],
      }),
    );
  },
};

/** "Don't save" closes it and keeps nothing. With no changes, it closes without asking. */
export const ClosingWithoutSaving: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async (context) => {
    await ClosingAsks.play!(context);
    const { args } = context;
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Save this as a draft?" })).toBeNull());
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    const from = screen.getByRole("textbox", { name: "From" });
    await userEvent.clear(from);
    await userEvent.type(from, "Remi");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(await screen.findByRole("button", { name: "Don't save" }));
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
    await expect(args.actions!.saveDraft).not.toHaveBeenCalled();
  },
};

/** It opens over the page. A button makes it fill the screen. */
export const FullScreen: Story = {
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Full screen" }));
    await expect(screen.getByRole("button", { name: "Exit full screen" })).toBeInTheDocument();
    await waitForAnimations();
  },
};

/** A plain message to everyone going: who, when, a subject and the words. The rest waits behind a button. */
export const Message: Story = {
  args: { start: { kind: "message", guestIds: [], to: { group: "going", tagId: null } } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await expect(dialog.getByText("It also shows on the invitation, for anyone with its link.")).toBeVisible();
    await expect(dialog.queryByRole("textbox", { name: "From" })).toBeNull();
    await userEvent.type(dialog.getByRole("textbox", { name: "Message" }), "Parking is behind the building.");
    await waitFor(() => expect(emailPreviewHtml(dialog.getByTitle("Email preview"))).toContain("Parking is behind the building."));
  },
};

/** A message needs words. Scheduled for a group, the question says who's in it can change. */
export const SchedulingAMessage: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { start: { kind: "message", guestIds: [], to: { group: "going", tagId: null } } },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("radio", { name: "Later" }));
    await userEvent.click(dialog.getByRole("button", { name: "Schedule" }));
    await expect(dialog.getByRole("alert")).toHaveTextContent("Write your message.");
    await userEvent.type(dialog.getByRole("textbox", { name: "Message" }), "See you soon!");
    await userEvent.click(dialog.getByRole("button", { name: "Schedule" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Schedule this message?" }));
    await expect(confirm.getByText(/^Everyone going, \d+ now$/)).toBeInTheDocument();
    await userEvent.click(confirm.getByRole("button", { name: "Schedule" }));
    await waitFor(() =>
      expect(args.actions!.send).toHaveBeenCalledWith(
        sampleEvent.id,
        expect.objectContaining({ kind: "message", guestIds: [], to: { group: "going", tagId: null } }),
      ),
    );
  },
};

/** The reminder Regibee sends by itself: the host picks the day and the words. */
export const AutomaticReminder: Story = {
  args: {
    start: {
      kind: "reminder",
      guestIds: [],
      to: { group: "pending", tagId: null },
      automatic: { rsvpBy: "2026-03-07", today: "2026-02-20", days: 3, content: null, on: true, skip: [] },
    },
  },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Reminder to reply" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: /When$/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Sat, Feb 28, 7 days before the RSVP deadline" }));
    // As it closes, the list puts the focus back on its button. Until then, a click elsewhere loses it.
    await waitFor(() => expect(dialog.getByRole("button", { name: /When$/ })).toHaveFocus());
    await waitForAnimations();
  },
};

/** The host can leave guests out, and turn it off. Both save with the rest. */
export const ChoosingWhoTheReminderGoesTo: Story = {
  args: AutomaticReminder.args,
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Reminder to reply" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: "Change guests" }));
    await userEvent.click(within(dialog.getByRole("list", { name: "Gets this email" })).getAllByRole("checkbox")[1]);
    await waitForAnimations();
  },
};

export const TurningTheReminderOff: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: AutomaticReminder.args,
  play: async (context) => {
    await ChoosingWhoTheReminderGoesTo.play!(context);
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await expect(screen.getByText("You left out 1 guest.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: "Send this reminder" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(context.args.actions!.saveReminder).toHaveBeenCalledWith(sampleEvent.id, {
        days: 3,
        content: null,
        on: false,
        skip: [expect.any(String)],
      }),
    );
  },
};

/** Saving keeps the day. With the usual words, none are saved, so the reminder still follows the invitation. */
export const SavingTheAutomaticReminder: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: AutomaticReminder.args,
  play: async (context) => {
    await AutomaticReminder.play!(context);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(context.args.actions!.saveReminder).toHaveBeenCalledWith(sampleEvent.id, { days: 7, content: null }));
  },
};

/** The host picks who gets guests' replies, and the last line says so. It can say something else, or go. */
export const Replies: Story = {
  parameters: { storyScreenshot: { skip: true } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Reply to reach Aunt Linda &amp; Grandma Jo, who invited you"));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Grandma Jo" }));
    await expect(dialog.getByText(/Replies go to you & Grandma Jo\./)).toBeVisible();
    await userEvent.click(dialog.getByRole("checkbox", { name: "You" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Reply to reach Grandma Jo."));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Grandma Jo" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("Replies to this email won't reach them."));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Last line, about the link and replies" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("This link is just for you."));
  },
};

/** A line the host doesn't want can be left out, and put back. */
export const LinesLeftOut: Story = {
  args: {
    // The sample invitation went out before the event had these, so this starts from the usual email.
    sends: [],
    setup: {
      ...sampleSendSetup,
      context: { ...sampleSendSetup.context, hasExtras: true },
      details: {
        ...sampleSendSetup.details,
        signup: { title: "Food", mealTrain: false },
        exchange: { kind: "draw" },
      },
    },
  },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Focusing a button scrolls the dialog, so let it finish opening first.
    await waitForAnimations();
    const preview = dialog.getByTitle("Email preview");
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("join when you RSVP."));
    await userEvent.click(dialog.getByRole("button", { name: "Change other words" }));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Gift exchange line" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("join when you RSVP."));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("bring when you RSVP."));
    await expect(dialog.getByRole("checkbox", { name: "Gift exchange" })).not.toBeChecked();
    await expect(dialog.queryByRole("textbox", { name: "Gift exchange line" })).toBeNull();

    // Put back, then left out again with the line above the title.
    await userEvent.click(dialog.getByRole("button", { name: "Add: Gift exchange line" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).toContain("join when you RSVP."));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Gift exchange line" }));
    await userEvent.click(dialog.getByRole("button", { name: "Leave out: Line above the title" }));
    await waitFor(() => expect(emailPreviewHtml(preview)).not.toContain("invited you</p>"));
  },
};

/** Before the event has any guests, the host can write it and send themself a test. */
export const NoGuestsYet: Story = {
  args: { guests: [], sends: [], start: { kind: "invitation", guestIds: [] } },
  play: async ({ args }) => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    // Focusing a field scrolls the dialog, so let it finish opening first.
    await waitForAnimations();
    await expect(dialog.getByRole("button", { name: "Send invitation" })).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox", { name: "Subject" }), "Tea and cake");
    await userEvent.click(dialog.getByRole("button", { name: "Send a test" }));
    // It starts as the host's own address, and can be anyone's.
    const to = dialog.getByRole("textbox", { name: "Send a test to" });
    await expect(to).toHaveValue("linda@example.com");
    await userEvent.clear(to);
    await userEvent.type(to, "jo@example.com");
    // The server takes a while, so the story can look at the form while it sends.
    let answer = () => {};
    mocked(args.actions!.sendTest!).mockImplementationOnce(
      (_eventId, input) => new Promise((resolve) => (answer = () => resolve({ error: null, to: input.to }))),
    );
    await userEvent.click(dialog.getByRole("button", { name: "Send test" }));
    // The button keeps focus, and neither it nor Enter in the field sends a second one.
    await expect(await dialog.findByRole("button", { name: "Sending…" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(to);
    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    await expect(dialog.getByRole("button", { name: "Sending…" })).toHaveFocus();
    await expect(args.actions!.sendTest).toHaveBeenCalledTimes(1);
    answer();
    await expect(args.actions!.sendTest).toHaveBeenCalledWith(
      sampleEvent.id,
      expect.objectContaining({
        kind: "invitation",
        to: "jo@example.com",
        content: expect.objectContaining({ subject: "Tea and cake" }),
      }),
    );
    await expect(args.actions!.saveDraft).not.toHaveBeenCalled();
    // It says so next to the button, on screen, and stays there.
    const sent = await dialog.findByText("Sent a test to jo@example.com");
    await waitFor(() => expect(sent.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight));
    await expect(dialog.getByRole("button", { name: "Send test" })).toHaveFocus();
  },
};

// Takes a moment, so the page shows the button working before the error.
// With 50 ms, a slow machine could finish before the play function looked
// for "Saving…".
const neverAnswers = async (): Promise<never> => {
  await new Promise((resolve) => setTimeout(resolve, 300));
  throw new Error("Server Action was not found on the server.");
};

/**
 * The server never answered, as on a page from before the site's last update.
 * The composer says so and still works, and focus stays on the button pressed.
 */
export const NoAnswer: Story = {
  args: {
    actions: {
      ...meta.args!.actions!,
      send: fn(neverAnswers),
      saveDraft: fn(neverAnswers),
      sendTest: fn(neverAnswers),
    },
  },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await waitForDialogFocus();
    // Saving from the question that Close asks. Focus goes back to Close.
    const subject = dialog.getByRole("textbox", { name: "Subject" });
    await userEvent.type(subject, "Tea");
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    const asks = within(await screen.findByRole("dialog", { name: "Save this as a draft?" }));
    await userEvent.click(asks.getByRole("button", { name: "Save draft" }));
    await dialog.findByRole("alert");
    await waitFor(() => expect(dialog.getByRole("button", { name: "Close" })).toHaveFocus());
    await userEvent.clear(subject);

    const saveDraft = dialog.getByRole("button", { name: "Save draft" });
    await userEvent.click(saveDraft);
    await expect(await dialog.findByRole("button", { name: "Saving…" })).toHaveFocus();
    await dialog.findByRole("alert");
    await expect(saveDraft).toHaveFocus();

    const send = dialog.getByRole("button", { name: "Send invitation to 2 guests" });
    await userEvent.click(send);
    await userEvent.click(await screen.findByRole("button", { name: "Send now" }));
    await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent(/look in Messages/));
    await waitFor(() => expect(send).toHaveFocus());

    await userEvent.click(dialog.getByRole("button", { name: "Send a test" }));
    await userEvent.click(dialog.getByRole("button", { name: "Send test" }));
    await expect(await dialog.findByRole("button", { name: "Sending…" })).toHaveFocus();
    const problem = await dialog.findByRole("alert");
    await expect(problem).toHaveTextContent(/^Something went wrong/);
    await waitFor(() => expect(problem.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight));
    await expect(dialog.getByRole("button", { name: "Send test" })).toHaveFocus();
    await expect(dialog.getByRole("button", { name: "Save draft" })).toBeEnabled();
    await expect(dialog.queryByText(/^Sent a test/)).toBeNull();
  },
};

/** On a phone, the list of guests takes the whole screen until Done. */
export const PhonePickingGuests: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await waitForAnimations();
    await userEvent.click(dialog.getByRole("button", { name: "Change guests" }));
    await waitFor(() => expect(dialog.getByRole("checkbox", { name: "Madame Morrible" })).toBeVisible());
  },
};

/** On a phone, Edit and Preview take turns. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  parameters: { chromatic: { modes: PHONE_MODES } },
  play: async () => {
    const dialog = within(await screen.findByRole("dialog", { name: "Email guests" }));
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(dialog.getByTitle("Email preview")).toBeVisible());
  },
};
