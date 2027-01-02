import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, fn, userEvent, waitFor, within } from "storybook/test";
import { RsvpForm } from "./rsvp-form";
import {
  SAMPLE_TODAY,
  sampleExchangeEvent,
  sampleMealTrainSheet,
  samplePotluckSheet,
} from "@/lib/event-sample-data";
import { signupRowsForGuest } from "@/lib/signups";
import { defaultQuestions, newQuestion, storedQuestions } from "@/lib/rsvp-questions";
import { leadsTo } from "@/stories/flows/flow-edges";
import { ACCOUNT_PROMPT_CLOSED_KEY, accountSignupHref } from "@/lib/account-prompt";
import { typeInto } from "@/stories/type-into";

// The RSVP box on its own, for the questions that only some events ask. The
// Event Invitation stories show it inside the whole page.

const meta: Meta<typeof RsvpForm> = {
  title: "Components/RsvpForm",
  component: RsvpForm,
  parameters: { layout: "padded" },
  args: {
    slug: sampleExchangeEvent.slug,
    // Fiyero, from his invitation link, before he answers. His name and
    // email show locked.
    guest: { name: "Fiyero", email: "fiyero@example.com", status: "pending", partySize: 1, note: null },
    token: "token-g4",
    openRsvp: true,
    maxPartySize: 4,
    passed: false,
    submitAction: fn(async () => ({ error: null })),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof RsvpForm>;

/**
 * A party with a gift exchange. Choosing Going shows the exchange box, with
 * Join already checked and the wishlist and gift ideas fields open.
 */
export const PartyWithExchange: Story = {
  parameters: leadsTo(
    { to: "pages-event-invitation-guest-view--with-gift-exchange", via: "Send RSVP" },
  ),
  args: { exchange: { mailed: false, drawn: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await expect(canvas.getByRole("checkbox", { name: /Join the gift exchange/ })).toBeChecked();
    await expect(canvas.getByLabelText(/Your wishlist/)).toBeVisible();
  },
};

/**
 * Everyone gives everyone, for a guest signed in with lists of their own.
 * The RSVP asks only whether they're coming. Once they send it, the next step
 * asks for their wishlist, with their lists to pick from.
 */
export const EveryoneGivesEveryone: Story = {
  args: {
    exchange: { kind: "everyone", mailed: false, drawn: false },
    wishlist: {
      current: null,
      giftIdeas: null,
      account: {
        lists: [
          { id: "list-1", title: "Fiyero's Christmas List" },
          { id: "list-2", title: "Fiyero's Birthday Wishlist" },
        ],
      },
      saveAction: fn(async () => ({ error: null })),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await expect(canvas.getByText(/You.ll add your wishlist after you RSVP/)).toBeVisible();
    await expect(canvas.queryByRole("checkbox", { name: /Join the gift exchange/ })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await expect(canvas.getByRole("heading", { name: "Now add your wishlist" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Use Fiyero's Christmas List" })).toBeVisible();
  },
};

/**
 * Everyone gives everyone, with gifts mailed. There's no get-together, so the
 * guest says whether they're in, and gives a shipping address. The line under
 * it says who sees it, as the host chose.
 */
export const EveryoneGivesEveryoneMailed: Story = {
  args: {
    exchange: { kind: "everyone", mailed: true, drawn: false, addresses: "givers" },
    wishlist: { current: null, giftIdeas: null, account: null, saveAction: fn(async () => ({ error: null })) },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "Going" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "I'm in" }));
    const address = within(canvas.getByRole("group", { name: "Shipping address" }));
    const street = address.getByRole("combobox", { name: /Street address/ });
    await expect(canvas.getByText("Only people who reserve a gift from your list see it.")).toBeVisible();
    await expect(street).toBeRequired();
    await typeInto(address.getByRole("textbox", { name: /^Name/ }), "Fiyero Tigelaar");
    await typeInto(street, "12 Vinkus Rd");
    await typeInto(address.getByRole("textbox", { name: /^City/ }), "Kiamo Ko");
    await typeInto(address.getByRole("textbox", { name: "State" }), "OZ");
    await typeInto(address.getByRole("textbox", { name: "ZIP code" }), "10001");
    await userEvent.click(canvas.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(args.submitAction).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "yes",
          exchange: { join: true, shippingAddress: "Fiyero Tigelaar\n12 Vinkus Rd\nKiamo Ko, OZ 10001" },
        }),
      ),
    );
  },
};

/**
 * Everyone gives everyone, for a guest who isn't signed in. After they send
 * their RSVP, they can make a free account and a list, log in to use one they
 * have, or paste a link from another store.
 */
export const EveryoneGivesEveryoneSignedOut: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    exchange: { kind: "everyone", mailed: false, drawn: false },
    wishlist: { current: null, giftIdeas: null, account: null, saveAction: fn(async () => ({ error: null })) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Maybe" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await expect(canvas.getByRole("link", { name: "Make a free wishlist" })).toHaveAttribute(
      "href",
      `/signup?redirect=${encodeURIComponent(`/e/${sampleExchangeEvent.slug}?g=token-g4#wishlist`)}`,
    );
    await expect(canvas.getByRole("link", { name: "Log in" })).toBeVisible();
  },
};

/**
 * An exchange with no get-together: gifts are mailed. Guests answer "I'm in"
 * or "Not this year", and joining asks for a shipping address.
 */
export const MailedExchange: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { exchange: { mailed: true, drawn: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "I'm in" }));
    await expect(canvas.getByRole("group", { name: "Shipping address" })).toBeVisible();
  },
};

/**
 * The host allows comments, so the message goes to the comments with the
 * guest's answer, unless they pick "Only the hosts" beside the box's label.
 */
export const PublicMessage: Story = {
  args: { publicMessage: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await typeInto(canvas.getByRole("textbox", { name: "Message" }), "Congrats! Can't wait.");
    await expect(canvas.getByRole("button", { name: "Who sees your message: Guests and hosts" })).toBeVisible();
  },
};

/** Sending it: the message goes to the comments, and no private note is saved. */
export const PublicMessageSent: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { publicMessage: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await typeInto(canvas.getByRole("textbox", { name: "Message" }), "Congrats! Can't wait.");
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await waitFor(() =>
      expect(args.submitAction).toHaveBeenCalledWith(
        expect.objectContaining({ publicMessage: "Congrats! Can't wait.", note: "" }),
      ),
    );
  },
};

/** With "Only the hosts" picked, the message goes to the hosts as a private note, not to the comments. */
export const PrivateNoteSent: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { publicMessage: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await typeInto(canvas.getByRole("textbox", { name: "Message" }), "Can I bring dessert?");
    await userEvent.click(canvas.getByRole("button", { name: "Who sees your message: Guests and hosts" }));
    const dialog = within(document.body);
    await waitFor(() => expect(dialog.getByRole("radio", { name: /Only the hosts/ })).toBeVisible());
    await userEvent.click(dialog.getByRole("radio", { name: /Only the hosts/ }));
    await waitFor(() => expect(canvas.getByRole("button", { name: "Who sees your message: Only the hosts" })).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await waitFor(() =>
      expect(args.submitAction).toHaveBeenCalledWith(expect.objectContaining({ note: "Can I bring dessert?" })),
    );
    await expect(args.submitAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ publicMessage: expect.anything() }),
    );
  },
};

/** The host asks about kids, so each person the guest adds has a Kid box. */
export const AskingKids: Story = {
  args: { askKids: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add a person" }));
    await expect(canvas.getByRole("checkbox", { name: "Child" })).toBeVisible();
  },
};

/**
 * Each person the guest adds becomes a guest in their family, and can have
 * their own email for their own invitation updates.
 */
export const BringingSomeoneWithEmail: Story = {
  args: { guest: { name: "Fiyero", status: "pending", partySize: 1, note: null, hasEmail: true } },
  // Stops before Send RSVP, so the picture shows the email field. The
  // end-to-end test in e2e/rsvp-and-messages.spec.ts checks what gets saved.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add a person" }));
    // userEvent.type can lose the first keys while the new fields settle.
    fireEvent.input(await canvas.findByRole("textbox", { name: "Name of Fiyero's guest" }), { target: { value: "Elphaba" } });
    fireEvent.input(await canvas.findByRole("textbox", { name: "Email for Elphaba" }), {
      target: { value: "elphaba@example.com" },
    });
    await expect(canvas.getByText("Anyone with an email gets their own invitation updates.")).toBeVisible();
  },
};

/**
 * A potluck. Going shows "I'll bring…" with each row's spots left and what
 * others are bringing. Dessert is full. Ticking a row opens a box for what
 * you're bringing.
 */
export const BringingSomething: Story = {
  args: {
    signup: { title: samplePotluckSheet.sheet.title, rows: signupRowsForGuest(samplePotluckSheet, "g4", SAMPLE_TODAY) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await expect(canvas.getByRole("checkbox", { name: /Dessert/ })).toBeDisabled();
    await userEvent.click(canvas.getByText("Side"));
    await expect(canvas.getByRole("checkbox", { name: /Side/ })).toBeChecked();
    await expect(canvas.getByRole("textbox", { name: "What you're bringing for Side" })).toBeVisible();
  },
};

/**
 * A meal train: no party, so guests answer "I can help" or "Not this time"
 * and pick a day. Monday is taken.
 */
export const MealTrain: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    mealTrain: true,
    maxPartySize: 1,
    signup: { title: sampleMealTrainSheet.sheet.title, rows: signupRowsForGuest(sampleMealTrainSheet, "g4", SAMPLE_TODAY) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Hi Fiyero, can you help?" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "I can help" }));
    await expect(canvas.getByText("Pick a day")).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: /Mon, Mar 2/ })).toBeDisabled();
  },
};

/** A guest who signed up sees what they're bringing, and can change it. */
export const SignedUp: Story = {
  args: {
    guest: { name: "Glinda", status: "yes", partySize: 2, note: null },
    signup: { title: samplePotluckSheet.sheet.title, rows: signupRowsForGuest(samplePotluckSheet, "g1", SAMPLE_TODAY) },
  },
};

/**
 * A wedding's questions. Coming with someone asks their name, then a meal for
 * each of you. Dietary needs are optional.
 */
export const WeddingQuestions: Story = {
  args: { maxPartySize: 2, questions: defaultQuestions(["plus_ones", "meal", "diet"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add a person" }));
    await typeInto(canvas.getByRole("textbox", { name: "Name of Fiyero's guest" }), "Elphaba");
    await expect(canvas.getByRole("group", { name: "Meal choice, for Elphaba" })).toBeVisible();
  },
};

// Questions of the host's own: one choice once per RSVP, with "Other", and
// any number of choices for each person.
const choiceQuestions = storedQuestions([
  { id: "ride", type: "one", per: "party", label: "Need a ride from the station?", options: ["Yes", "No"], required: true },
  {
    id: "diet",
    type: "many",
    per: "person",
    label: "Dietary needs",
    options: ["Vegetarian", "Gluten-free", "Nut allergy"],
    other: true,
  },
]);

/**
 * Choices show as buttons. A question for each person asks each one, and
 * "Other" opens a field for an answer of their own.
 */
export const ChoiceQuestions: Story = {
  args: { maxPartySize: 2, questions: choiceQuestions },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add a person" }));
    await userEvent.click(canvas.getByRole("button", { name: "Yes" }));
    const forYou = within(canvas.getByRole("group", { name: "Dietary needs, for you" }));
    await userEvent.click(forYou.getByRole("button", { name: "Gluten-free" }));
    await userEvent.click(forYou.getByRole("button", { name: "Nut allergy" }));
    const forGuest = within(canvas.getByRole("group", { name: "Dietary needs, for Fiyero's guest" }));
    await userEvent.click(forGuest.getByRole("button", { name: "Other" }));
    fireEvent.input(await canvas.findByRole("textbox", { name: "Dietary needs, for Fiyero's guest: your own answer" }), {
      target: { value: "No shellfish" },
    });
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    // Each person's own answers, and the question asked once for everyone.
    await waitFor(() =>
      expect(args.submitAction).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "yes",
          family: [
            expect.objectContaining({ status: "yes", answers: { diet: [["Gluten-free", "Nut allergy"]] } }),
            expect.objectContaining({ name: "", status: "yes", answers: { diet: [["No shellfish"]] } }),
          ],
          answers: { ride: "Yes" },
        }),
      ),
    );
  },
};

// Fiyero brought Elphaba: she's a guest in his family now, with her own answers.
const elphabaAnswered = {
  id: "g5",
  name: "Elphaba",
  status: "yes" as const,
  addedByFamily: true,
  email: null,
  answers: { meal: ["Vegetarian"], diet: [["Vegan", "Allergic to water"]] },
};

/** A guest who answered sees everyone's answers, with each person's meal. */
export const WeddingAnswered: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    guest: {
      id: "g4",
      name: "Fiyero",
      status: "yes",
      partySize: 2,
      note: null,
      answers: { meal: ["Fish"], diet: [[]] },
      family: [elphabaAnswered],
    },
    questions: defaultQuestions(["plus_ones", "meal", "diet"]),
  },
};

// The wedding's questions, and one the host added after Fiyero answered.
const weddingWithSong = [
  ...defaultQuestions(["plus_ones", "meal", "diet"]),
  { ...newQuestion("text", "song"), label: "Song request", required: true },
];

/**
 * A guest who skipped the optional dietary question, before the host added
 * a required song request. Every question shows, the ones left say "Not
 * answered", and a button asks for the required one.
 */
export const AnswersToFinish: Story = {
  args: {
    guest: {
      id: "g4",
      name: "Fiyero",
      status: "yes",
      partySize: 2,
      note: null,
      answers: { meal: ["Fish"] },
      family: [{ ...elphabaAnswered, answers: { meal: ["Vegetarian"] } }],
    },
    questions: weddingWithSong,
    saveAnswersAction: fn(async () => ({ error: null })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Not answered").length).toBeGreaterThanOrEqual(1);
    await expect(canvas.getByRole("button", { name: "Answer 1 question" })).toBeVisible();
  },
};

/**
 * The guest answers the song request and changes their own meal, without
 * redoing the RSVP. Only the answers are sent.
 */
export const ChangingAnswers: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: AnswersToFinish.args,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Answer 1 question" }));
    await typeInto(canvas.getByRole("textbox", { name: "Song request" }), "Dancing Through Life");
    await userEvent.click(canvas.getByRole("button", { name: "Save answers" }));
    // The guest's own answers and the song for everyone, and Elphaba's by her id.
    await waitFor(() =>
      expect(args.saveAnswersAction).toHaveBeenCalledWith(
        expect.objectContaining({
          slug: sampleExchangeEvent.slug,
          token: "token-g4",
          answers: expect.objectContaining({ meal: ["Fish"], song: "Dancing Through Life" }),
          people: [expect.objectContaining({ id: "g5", answers: expect.objectContaining({ meal: ["Vegetarian"] }) })],
        }),
      ),
    );
    await expect(canvas.getByText("Dancing Through Life")).toBeVisible();
    // One pencil, with Change RSVP and Edit answers in its menu.
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }));
    await expect(await within(document.body).findByRole("menuitem", { name: "Edit answers" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    // Saving answers isn't a new RSVP, so there's no thanks line.
    await expect(canvas.queryByText(/The host has your answer/)).toBeNull();
  },
};

/**
 * A guest with no account changes their answers. Their host may have filled in
 * the RSVP, so this form asks them to agree to the terms too.
 */
export const ChangingAnswersSignedOut: Story = {
  args: { ...AnswersToFinish.args, signedOut: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Answer 1 question" }));
    await expect(canvas.getByText(/^By sending this, you agree to our/)).toBeVisible();
  },
};

/**
 * A guest on their own link can't change their name or email. "Wrong email?"
 * sends a new one for the host to approve, and the form says it's waiting.
 * "Not you?" opens the event's plain link.
 */
export const WrongEmail: Story = {
  args: {
    requestEmailChangeAction: fn(async () => ({ error: null })),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("textbox", { name: "Your name" })).toBeDisabled();
    await expect(canvas.getByRole("textbox", { name: "Email" })).toHaveValue("fiyero@example.com");
    await expect(canvas.getByRole("link", { name: "Not you?" })).toHaveAttribute(
      "href",
      `/e/${sampleExchangeEvent.slug}/not-you`,
    );
    await userEvent.click(canvas.getByRole("button", { name: "Wrong email?" }));
    // userEvent.type can't type into an email field, so set its value.
    fireEvent.input(canvas.getByRole("textbox", { name: "New email" }), {
      target: { value: "Fiyero.Tigelaar@example.com" },
    });
    await userEvent.click(canvas.getByRole("button", { name: "Send to host" }));
    await waitFor(() =>
      expect(args.requestEmailChangeAction).toHaveBeenCalledWith({
        slug: sampleExchangeEvent.slug,
        token: "token-g4",
        email: "Fiyero.Tigelaar@example.com",
      }),
    );
    await expect(canvas.getByText("fiyero.tigelaar@example.com")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Use a different email" })).toBeVisible();
  },
};

/**
 * Everyone gives everyone, after a Maybe with a note and a wishlist linked.
 * The answer comes first, with a small pencil beside the heading to change
 * it. The wishlist is one row under it, with changing it or adding another
 * list in its "…" menu.
 */
export const AnsweredWithWishlist: Story = {
  args: {
    exchange: { kind: "everyone", mailed: false, drawn: false },
    guest: { name: "Fiyero", status: "maybe", partySize: 1, note: "Yay! 🎄" },
    wishlist: {
      current: { url: "https://regibee.com/r/fiyeros-list-5j2c", title: "Fiyero's Christmas List", ownListId: "list-1" },
      giftIdeas: null,
      account: {
        lists: [
          { id: "list-1", title: "Fiyero's Christmas List" },
          { id: "list-3", title: "Nessa's Christmas List" },
        ],
      },
      saveAction: fn(async () => ({ error: null })),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "You're maybe attending" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Fiyero's Christmas List" })).toHaveAttribute(
      "href",
      "/dashboard/registry/list-1",
    );
    // The rare changes aren't buttons on the card.
    await expect(canvas.queryByRole("button", { name: "Add another list" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Wishlist options" })).toBeVisible();
    // With a mouse the pencil is see-through until the card is hovered.
    await expect(canvas.getByRole("button", { name: "Change RSVP" })).toBeInTheDocument();
  },
};

/**
 * The event is full. A guest who says Going joins the waitlist, and the
 * form says so once it's sent.
 */
export const JoinsTheWaitlist: Story = {
  args: {
    exchange: null,
    spotsLeft: 0,
    submitAction: fn(async () => ({ error: null, token: "token-g4", waitlisted: true })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("The event is full. Say you're going to join the waitlist.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await waitFor(() => expect(canvas.getByRole("heading", { name: /You're on the waitlist/ })).toBeVisible());
  },
};

/** The host closed RSVPs on the reply-by date, and this guest never answered. */
export const ClosedAfterTheReplyByDate: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { exchange: null, closed: "deadline", rsvpBy: "2026-03-01" },
};

/**
 * "Ask to join", on the plain event link: there's no Can't go, no sign-ups
 * or gift exchange, and sending it shows that the request is with the host.
 */
export const AskToJoin: Story = {
  args: {
    guest: null,
    token: null,
    exchange: null,
    askToJoin: true,
    submitAction: fn(async () => ({ error: null, token: "token-r1", requested: true })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Ask to join" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Can't go" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await expect(canvas.getByRole("button", { name: "Ask to join" })).toBeVisible();
  },
};

/** Someone who asked to join, back on their own link while the host decides. */
export const RequestWaiting: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    guest: { name: "Madame Morrible", status: "requested", requestedStatus: "yes", partySize: 2, note: null },
    token: "token-r1",
    exchange: null,
    askToJoin: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Your request is with the host" })).toBeVisible();
  },
};

// The Tigelaar family: four guests who share a household id, two adults and
// two kids (src/lib/households.ts). Fiyero opened his own link.
const tigelaars = [
  { id: "t2", name: "Elphaba Thropp", status: "pending" as const },
  { id: "t3", name: "Liir", kid: true, status: "pending" as const },
  { id: "t4", name: "Nor", kid: true, status: "pending" as const },
];
const fiyero = { id: "t1", name: "Fiyero Tigelaar", status: "pending" as const, partySize: 1, note: null };

/**
 * A family's own link. The form greets them by first name. Each person has
 * their own answer, which follows the guest's until someone picks another,
 * and their own meal.
 */
export const Family: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    guest: { ...fiyero, family: tigelaars },
    maxPartySize: 4,
    questions: defaultQuestions(["plus_ones", "meal"]),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: /Hi Fiyero, Elphaba, Liir & Nor/ })).toBeVisible();
    // The guest's own answer: each family card has a Going of its own.
    await userEvent.click(within(canvas.getByRole("group", { name: "Your answer" })).getByRole("button", { name: "Going" }));
    const liir = within(canvas.getByRole("group", { name: "Answer for Liir" }));
    await expect(liir.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(canvas.getByRole("group", { name: "Answer for Nor" })).getByRole("button", { name: "Can't go" }));
    await expect(canvas.getByRole("group", { name: "Meal choice, for Liir" })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Meal choice, for Nor" })).not.toBeInTheDocument();
    // Everyone in the family gets an RSVP, Nor's "Can't go" included.
    await userEvent.click(canvas.getByRole("button", { name: "Send RSVPs for 4 people" }));
    // Meal choice is required, so nothing is sent yet.
    await expect(args.submitAction).not.toHaveBeenCalled();
  },
};

/** A family the host lets grow: anyone added is a guest in the family, named or not. */
export const FamilyBringingOthers: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    guest: { ...fiyero, family: tigelaars.slice(0, 1) },
    maxPartySize: 3,
    askKids: true,
    questions: defaultQuestions(["plus_ones"]),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // The guest's own answer: each family card has a Going of its own.
    await userEvent.click(within(canvas.getByRole("group", { name: "Your answer" })).getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: "Add a person" }));
    // userEvent.type can lose the first keys while the new fields settle.
    fireEvent.input(await canvas.findByRole("textbox", { name: "Name of Fiyero's guest" }), { target: { value: "Glinda" } });
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await waitFor(() =>
      expect(args.submitAction).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "yes",
          family: [
            expect.objectContaining({ id: "t1", status: "yes" }),
            expect.objectContaining({ id: "t2", status: "yes" }),
            expect.objectContaining({ name: "Glinda", kid: false, email: "", status: "yes" }),
          ],
        }),
      ),
    );
  },
};

/** After a family answers, the card says each person's answer. */
export const FamilyAnswered: Story = {
  args: {
    guest: {
      ...fiyero,
      status: "yes",
      family: [
        { ...tigelaars[0], status: "yes" },
        { ...tigelaars[1], status: "maybe" },
        { ...tigelaars[2], status: "no" },
      ],
    },
  },
};

/** A guest with no account, before they answer. The form asks them to agree to the terms. */
export const SignedOut: Story = {
  args: { signedOut: true, publicMessage: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/^By sending this, you agree to our/)).toBeVisible();
  },
};

/**
 * A signed-out guest who has answered. Under their RSVP, a card offers a free
 * account, with what it gets them (account-prompt.tsx).
 */
export const AnsweredSignedOut: Story = {
  args: {
    guest: { name: "Fiyero", email: "fiyero@example.com", status: "yes", partySize: 1, note: null },
    offerAccount: "rsvp",
  },
  // On the invitation, the RSVP and the card sit apart like the other sections.
  decorators: [
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
      </div>
    ),
  ],
  // Closing the card is saved in the browser, so it starts open here.
  beforeEach: () => {
    localStorage.removeItem(ACCOUNT_PROMPT_CLOSED_KEY);
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("link", { name: "Make your own invitation" })).toHaveAttribute(
      "href",
      accountSignupHref("/dashboard/new?first=events", "offer_rsvp", "fiyero@example.com", "Fiyero"),
    );
  },
};

/**
 * The page was opened before Regibee's last update, so the server doesn't know
 * its RSVP action. The box says to reload, and Send RSVP works again.
 */
export const PageFromBeforeAnUpdate: Story = {
  args: {
    submitAction: fn(async () => {
      throw Object.assign(new Error("Server Action was not found on the server."), { name: "UnrecognizedActionError" });
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Regibee was updated. Reload the page and try again.",
    );
    await expect(canvas.getByRole("button", { name: /^Send RSVP/ })).toBeEnabled();
  },
};

/** The connection dropped while the RSVP was on its way. It may have been sent, so the box says to check first. */
export const NoAnswer: Story = {
  args: {
    submitAction: fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Going" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Send RSVP/ }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Your RSVP may have been sent.");
    await expect(canvas.getByRole("button", { name: /^Send RSVP/ })).toBeEnabled();
  },
};
