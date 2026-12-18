import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { EventForm } from "./event-form";
import { SAMPLE_REGISTRY_ID, sampleEvent, sampleLinkedRegistries, samplePotluckSheet } from "@/lib/event-sample-data";
import { signupForPreview } from "@/lib/signups";
import { defaultQuestions } from "@/lib/rsvp-questions";
import { DESKTOP_MODES, PHONE_MODES } from "@/stories/viewports";
import { leadsTo } from "@/stories/flows/flow-edges";
import { sampleFormHosts, sampleLinkable, sampleShownHosts } from "@/stories/sample-hosts";
import { typeInto } from "@/stories/type-into";

const registries = [
  {
    id: SAMPLE_REGISTRY_ID,
    title: "Remi & Max's Baby Registry",
    look: { header: { color: "mint", pattern: "feet" }, kind: "Baby registry", icon: "baby", photoUrl: null },
    eventCanHide: false,
    isRegistry: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    title: "Max's Birthday Wishlist",
    look: { header: { color: "peach", pattern: "balloons" }, kind: "Wishlist", icon: "cake", photoUrl: null },
    eventCanHide: true,
    isRegistry: false,
  },
];

/**
 * The edit page around the form, under a stand-in top bar: as wide as the
 * Account page, with the section navigation on the left from lg.
 */
function EditPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="sticky top-0 z-50 h-16 border-b border-secondary bg-primary" />
      <div className="container mx-auto max-w-2xl px-4 py-8 lg:max-w-5xl">
        <h1 className="text-3xl font-bold">Edit event</h1>
        <div className="mt-6">{children}</div>
      </div>
    </>
  );
}

/** Puts a section's #fragment in the URL, as a link from the event's page does. */
const withSectionInUrl = (section: string) => () => {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${section}`);
};

const meta: Meta<typeof EventForm> = {
  title: "Components/EventForm",
  component: EventForm,
  parameters: { layout: "padded" },
  // The edit page's navigation goes to the section in the URL's #fragment.
  // Storybook keeps the URL between stories, so each starts without one.
  beforeEach: () => {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  },
  args: {
    registries,
    hosts: sampleFormHosts,
    linkable: sampleLinkable,
    createAction: fn(async () => ({ error: "This is a story, so nothing was saved." })),
    updateAction: fn(async () => ({ error: "This is a story, so nothing was saved." })),
    setImageAction: fn(async () => ({ error: null })),
    uploadImage: fn(async () => ({ url: "/samples/invitation.svg" })),
    lookupAction: fn(async () => ({ error: "This is a story, so no link was looked up." })),
  },
  decorators: [
    (Story, { args }) =>
      args.eventId ? (
        <EditPage>
          <Story />
        </EditPage>
      ) : (
        <div className="max-w-2xl">
          <Story />
        </div>
      ),
  ],
};
export default meta;
type Story = StoryObj<typeof EventForm>;

// A new event is a stack of steps, like a new registry. A fixed time zone, so
// the snapshot doesn't depend on where it's taken.
const newEvent = { initial: { time_zone: "America/Los_Angeles" } };

// Steps open and close with a 200ms transition. Wait for it to end so the
// snapshot shows the finished layout.
const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

// Replaces a text field's value by typing, with typeInto, so it also works
// when the preview frame doesn't have focus (see src/stories/type-into.ts).
const fill = (field: HTMLElement, value: string) => typeInto(field, value, { replace: true });

const isOpen = (canvasElement: HTMLElement, name: RegExp) =>
  expect(within(canvasElement).getByRole("button", { name, expanded: true })).toBeInTheDocument();

/** Opens a step from its header. */
const openStep = async (canvasElement: HTMLElement, name: RegExp) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name }));
  await waitFor(() => isOpen(canvasElement, name));
  await settle();
};

/** The first step: what the event is. Picking an occasion moves on to its name. */
export const NewEvent: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: newEvent,
};

/** Picking an occasion closes its step and puts the cursor in the name. */
export const NewEventName: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: newEvent,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Kid's birthday" }));
    await waitFor(() => expect(canvas.getByLabelText(/Event name/)).toHaveFocus());
    await isOpen(canvasElement, /Name and date/);
    await settle();
  },
};

export const NewEventTimeAndPlace: Story = {
  args: newEvent,
  play: async ({ canvasElement }) => openStep(canvasElement, /Time and place/),
};

/**
 * "Plan an event" on a registry's page starts with that registry linked.
 * Hiding gifts does nothing for a registry, so it's offered only once a
 * wishlist is linked too.
 */
export const NewEventGifts: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { ...newEvent, startRegistryId: SAMPLE_REGISTRY_ID },
  play: async ({ canvasElement }) => {
    await openStep(canvasElement, /^\d?\s*Gifts(?! among)/);
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Remi & Max's Baby Registry")).toBeVisible();
    await expect(canvas.queryByRole("checkbox", { name: /Hide gifts/ })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: /Add one of your registries/ }));
    await userEvent.click(await within(document.body).findByRole("option", { name: /Max's Birthday Wishlist/ }));
    await expect(await canvas.findByRole("checkbox", { name: /Hide gifts/ })).toBeChecked();
  },
};

/**
 * A gift exchange turns on gifts among the guests, with names drawn. Occasions
 * whose guests don't give each other gifts, like a baby shower, skip the step.
 */
export const NewEventGiftExchange: Story = {
  parameters: leadsTo(
    { to: "components-eventguestmanager--kids-and-gift-exchange", via: "Create event" },
  ),
  args: newEvent,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: /Gifts among the guests/ })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Gift exchange" }));
    await waitFor(() => isOpen(canvasElement, /Name and date/));
    await fill(canvas.getByLabelText(/Event name/), "Chen Family Secret Santa");
    await openStep(canvasElement, /Gifts among the guests/);
    await expect(canvas.getByRole("checkbox", { name: "Guests give gifts to each other" })).toBeChecked();
    await expect(canvas.getByRole("button", { name: /Draw names/ })).toHaveAttribute("aria-pressed", "true");
  },
};

export const NewEventInvitation: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: newEvent,
  play: async ({ canvasElement }) => openStep(canvasElement, /Invitation/),
};

/** The RSVP settings start with each occasion's own, so the host can skip them. */
export const NewEventRsvps: Story = {
  args: newEvent,
  play: async ({ canvasElement }) => openStep(canvasElement, /RSVPs/),
};

/** Max people per RSVP offers 1 to 9, then No limit. */
export const NewEventPeoplePerRsvp: Story = {
  args: newEvent,
  play: async ({ canvasElement }) => {
    await openStep(canvasElement, /RSVPs/);
    await userEvent.click(within(canvasElement).getByRole("button", { name: /Max people per RSVP/ }));
    const list = within(document.body);
    // The list fades in, so an option is in the page a moment before it's visible.
    await waitFor(() => expect(list.getByRole("option", { name: "No limit" })).toBeVisible());
    await expect(list.getByRole("option", { name: "9" })).toBeInTheDocument();
    await expect(list.queryByRole("option", { name: "10" })).not.toBeInTheDocument();
  },
};

/** Pressing Create with no name opens the name step and says what's missing. */
export const NewEventMissingName: Story = {
  args: newEvent,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Create event" }));
    await waitFor(() => expect(canvas.getByLabelText(/Event name/)).toHaveFocus());
    await expect(canvas.getByText("Give your event a name.")).toBeVisible();
    await settle();
  },
};

/**
 * The whole flow: keep the baby shower, name it, add a start time and a
 * place, keep the invitation as it starts, skip gifts, and keep the RSVP settings. Every
 * step ends up closed with a summary, and the cursor is on Create.
 */
export const NewEventAllStepsDone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: newEvent,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const step = (name: RegExp) => within(canvas.getByRole("region", { name }));

    await userEvent.click(canvas.getByRole("button", { name: "Baby shower" }));
    const title = canvas.getByLabelText(/Event name/);
    await waitFor(() => expect(title).toHaveFocus());
    await fill(title, "Remi's Baby Shower");
    await fill(canvas.getByLabelText(/^Date/), "2027-03-14");

    await waitFor(() => isOpen(canvasElement, /Time and place/));
    await fill(canvas.getByLabelText(/^Starts/), "14:00");
    await fill(canvas.getByLabelText(/^Ends/), "16:00");
    await fill(canvas.getByLabelText(/^Place/), "Grandma's house");
    await userEvent.click(step(/Time and place/).getByRole("button", { name: "Continue" }));

    await waitFor(() => isOpen(canvasElement, /Invitation/));
    // It starts with the host on "Hosted by", so it isn't empty.
    await userEvent.click(step(/Invitation/).getByRole("button", { name: "Continue" }));
    await waitFor(() => isOpen(canvasElement, /^\d?\s*Gifts(?! among)/));
    await userEvent.click(step(/^\d?\s*Gifts(?! among)/).getByRole("button", { name: "Skip" }));
    await waitFor(() => isOpen(canvasElement, /RSVPs/));
    await userEvent.click(step(/RSVPs/).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(canvas.getByRole("button", { name: "Create event" })).toHaveFocus());
    await settle();
  },
};

/**
 * A get-together usually has no gifts, so its Gifts step comes last, after
 * the RSVPs, and it doesn't ask about gifts among the guests.
 */
export const NewGetTogether: Story = {
  args: newEvent,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Get-together" }));
    await waitFor(() => isOpen(canvasElement, /Name and date/));
    await fill(canvas.getByLabelText(/Event name/), "Game Night");
    const headers = canvas
      .getAllByRole("button", { expanded: false })
      .map((button) => button.textContent ?? "")
      .filter((text) => /Time and place|Invitation|RSVPs|Gifts/.test(text));
    await expect(headers.map((text) => text.match(/Time and place|Invitation|RSVPs|Gifts/)?.[0])).toEqual([
      "Time and place",
      "Invitation",
      "RSVPs",
      "Gifts",
    ]);
    await expect(canvas.queryByRole("button", { name: /Gifts among the guests/ })).toBeNull();
    await settle();
  },
};

// The edit page always passes the event's linked registries.
const linkedRegistries = [{ id: registries[0].id, title: registries[0].title, eventCanHide: false, isRegistry: true }];

// The edit page fills the screen, under the top bar.
const editPage = { layout: "fullscreen" };

/** Editing shows every section at once, with a navigation to them on the left. */
export const EditingWithPicture: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: sampleEvent, linkedRegistries },
};

/**
 * Once something changes, a Save button shows on the left under the
 * sections, and stays in view as the page scrolls.
 */
export const EditingWithUnsavedChanges: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: sampleEvent, linkedRegistries },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Unsaved changes")).not.toBeInTheDocument();
    await fill(canvas.getByRole("textbox", { name: /Event name/ }), "Remi's Garden Shower");
    await expect(await canvas.findByText("Unsaved changes")).toBeVisible();
  },
};

/**
 * A link to another page, here Cancel, asks first while there are unsaved
 * changes. Keep editing stays; Leave goes on to the page.
 */
export const LeavingWithUnsavedChanges: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: sampleEvent, linkedRegistries },
  play: async ({ canvas }) => {
    await fill(canvas.getByRole("textbox", { name: /Event name/ }), "Remi's Garden Shower");
    await canvas.findByRole("region", { name: "Unsaved changes" });
    await userEvent.click(canvas.getByRole("link", { name: "Cancel" }));
    const dialog = within(await within(document.body).findByRole("dialog", { name: "Leave without saving?" }));
    await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Leave" })).toBeInTheDocument();
    // Clicking Cancel scrolled the page to its end. Back at the top, the
    // picture shows the dialog over the start of the page, not its last screen.
    window.scrollTo(0, 0);
    await settle();
  },
};

/**
 * "Add your invitation" on the event's page links to #invitation. The page
 * opens there: Invitation is current in the navigation, and focus is on its
 * title, so Tab goes on to the upload button.
 */
export const EditingFromAddYourInvitation: Story = {
  parameters: { ...editPage, storyScreenshot: { skip: true } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: { ...sampleEvent, image_url: null }, linkedRegistries },
  beforeEach: withSectionInUrl("invitation"),
  play: async ({ canvas }) => {
    const nav = within(canvas.getByRole("navigation", { name: "Event sections" }));
    await waitFor(() => expect(canvas.getByRole("heading", { name: "Invitation", level: 2 })).toHaveFocus());
    await expect(nav.getByRole("link", { name: "Invitation" })).toHaveAttribute("aria-current", "location");
    await expect(nav.getByRole("link", { name: "Occasion and name" })).not.toHaveAttribute("aria-current");
    // The section starts just under the top bar, not hidden behind it.
    const top = canvas.getByRole("region", { name: "Invitation" }).getBoundingClientRect().top;
    await expect(top).toBeGreaterThanOrEqual(64);
    await expect(top).toBeLessThan(160);
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Design invitation" })).toHaveFocus();
  },
};

// The countdown in the designer's preview counts from this day, so snapshots don't change from day to day.
const today = "2026-03-01";

/**
 * The designer covers the screen, but the edit page under it is taller, and
 * the story screenshots take the whole page. While a designer story shows,
 * the page is one screen tall, so the picture is what a host sees.
 */
const oneScreenTall = () => {
  // Clip the story's root. It needs position: relative too, or the form's
  // hidden native inputs, placed against the whole page, still make the
  // page taller than the screen.
  const root = document.getElementById("storybook-root");
  if (!root) return;
  const was = root.style.cssText;
  root.style.position = "relative";
  root.style.height = "100dvh";
  root.style.overflow = "hidden";
  return () => {
    root.style.cssText = was;
  };
};

/** Opens the invitation designer from the Invitation section. */
const openDesigner = async (canvasElement: HTMLElement) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Design invitation" }));
  const designer = within(await within(document.body).findByRole("dialog", { name: "Invitation" }));
  await settle();
  return designer;
};

/**
 * The invitation designer fills the screen: the controls on the left, and on
 * the right the invitation as guests see it on a phone, with a sample guest.
 * It opens on the designs, with what each is made of under them. The words,
 * the sections and what moves have tabs, and the preview outlines the part
 * that's being changed.
 */
export const DesigningTheInvitation: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES, disableSnapshot: false } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: { ...sampleEvent, image_url: null }, linkedRegistries, today },
  beforeEach: oneScreenTall,
  play: async ({ canvasElement }) => {
    const designer = await openDesigner(canvasElement);
    await expect(designer.getByRole("heading", { level: 1, name: sampleEvent.title })).toBeVisible();
    await expect(designer.getByRole("heading", { name: /can you make it/ })).toBeVisible();
    await expect(designer.getByRole("button", { name: "Your photo" })).toBeVisible();
    await userEvent.click(designer.getByRole("button", { name: "Woodland friends" }));
    await expect(designer.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(designer.getByRole("tab", { name: "Words" }));
    const name = designer.getByRole("textbox", { name: /Event name/ });
    await fill(name, "Remi's Sprinkle");
    await waitFor(() => expect(designer.getByRole("heading", { level: 1, name: "Remi's Sprinkle" })).toBeVisible());
    await settle();
  },
};

/**
 * The preview's other switch shows the invitation as a computer's window does:
 * the band on the left. The scene and the band stay put as the pane scrolls,
 * as they do on the page.
 */
export const DesigningOnComputer: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: {
    eventId: sampleEvent.id,
    initial: {
      ...sampleEvent,
      image_url: null,
      design: { scene: "paper-woodland" },
      // Long enough that even a tall pane scrolls well past the top of the invitation.
      message: Array(8).fill(sampleEvent.message).join("\n\n"),
    },
    linkedRegistries,
    today,
  },
  beforeEach: oneScreenTall,
  play: async ({ canvasElement }) => {
    const designer = await openDesigner(canvasElement);
    await userEvent.click(designer.getByRole("button", { name: "Computer" }));
    await expect(designer.getByRole("button", { name: "Computer" })).toHaveAttribute("aria-pressed", "true");
    await settle();
    const cover = document.querySelector<HTMLElement>("[data-invitation-part=cover]")!;
    const picture = document.querySelector<HTMLElement>("[data-scene-window]")!;
    const pane = cover.closest<HTMLElement>("[data-preview-pane]")!;
    const top = pane.getBoundingClientRect().top;
    // Far enough for both to reach the top of the pane, and short of the end.
    pane.scrollTop = picture.getBoundingClientRect().top - top + 40;
    await waitFor(() => expect(Math.abs(picture.getBoundingClientRect().top - top)).toBeLessThan(2));
    await expect(cover.getBoundingClientRect().top).toBeGreaterThanOrEqual(top);
    await expect(picture.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(pane.getBoundingClientRect().bottom - 2);
    await settle();
  },
};

/**
 * The preview as a guest who's going: the answered RSVP, with Sam on the
 * guest list. The event's own sign-up sheet shows too. Picking a reply
 * effect plays a guest answering, which ends in the same place.
 */
export const PreviewingAsGoing: Story = {
  parameters: { ...editPage, storyScreenshot: { skip: true } },
  globals: { viewport: { value: "desktop" } },
  args: {
    eventId: sampleEvent.id,
    initial: { ...sampleEvent, image_url: null, show_guest_list: true },
    linkedRegistries,
    today,
    signup: signupForPreview(samplePotluckSheet, today, false),
  },
  beforeEach: oneScreenTall,
  play: async ({ canvasElement }) => {
    const designer = await openDesigner(canvasElement);
    const guest = within(designer.getByRole("group", { name: "Preview as a guest who" }));
    await waitFor(() => expect(designer.getByText(samplePotluckSheet.sheet.title)).toBeInTheDocument());
    await expect(designer.getByText(/Hi Sam, can you make it/)).toBeInTheDocument();
    await userEvent.click(guest.getByRole("button", { name: "Going" }));
    await expect(designer.getByText("You're going")).toBeInTheDocument();
    await userEvent.click(guest.getByRole("button", { name: "Hasn't replied" }));
    await expect(designer.queryByText("You're going")).toBeNull();
    await userEvent.click(designer.getByRole("tab", { name: "Animation" }));
    await userEvent.click(designer.getByRole("button", { name: "Confetti" }));
    await expect(designer.getByText(/Hi Sam, can you make it/)).toBeInTheDocument();
    await waitFor(() => expect(designer.getByText("You're going")).toBeInTheDocument(), { timeout: 5000 });
    await expect(guest.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** On a phone the designer shows the controls or the preview, with Edit and Preview at the top. */
export const DesigningOnPhone: Story = {
  parameters: { ...editPage, chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  args: { eventId: sampleEvent.id, initial: { ...sampleEvent, image_url: null }, linkedRegistries, today },
  beforeEach: oneScreenTall,
  play: async ({ canvasElement }) => {
    const designer = await openDesigner(canvasElement);
    await expect(designer.queryByRole("heading", { level: 1, name: sampleEvent.title })).toBeNull();
    await userEvent.click(designer.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(designer.getByRole("heading", { level: 1, name: sampleEvent.title })).toBeVisible());
    await settle();
  },
};

/**
 * The designer's X closes it and puts back the invitation as it was when it
 * opened. After a change, it asks first.
 */
export const LeavingTheDesigner: Story = {
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: { eventId: sampleEvent.id, initial: { ...sampleEvent, image_url: null }, linkedRegistries, today },
  beforeEach: oneScreenTall,
  play: async ({ canvasElement }) => {
    const designer = await openDesigner(canvasElement);
    await userEvent.click(designer.getByRole("button", { name: "Woodland friends" }));
    await userEvent.click(designer.getByRole("button", { name: "Close without saving" }));
    const ask = within(await within(document.body).findByRole("dialog", { name: "Leave without saving?" }));
    // The dialog fades in, so its buttons aren't visible yet. settle() waits for it.
    await expect(ask.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    await expect(ask.getByRole("button", { name: "Leave" })).toBeInTheDocument();
    await settle();
  },
};

/**
 * "Hosted by" names a co-host, someone helping in person and the host who
 * made the event, in the order they read. The invitation's preview shows
 * the line with links.
 */
export const EditingHostedBy: Story = {
  // On a computer, so the Save bar, which sticks to the bottom of a phone's
  // screen, doesn't land on the field in the full-page picture. The field's
  // phone layout is HostedByField's On Phone story.
  parameters: { ...editPage, chromatic: { modes: DESKTOP_MODES } },
  globals: { viewport: { value: "desktop" } },
  args: {
    eventId: sampleEvent.id,
    initial: { ...sampleEvent, hosted_by: "Dana, Ben & Sandra", hosts_shown: sampleShownHosts },
    linkedRegistries,
  },
  play: async ({ canvas }) => {
    const group = within(canvas.getByRole("group", { name: "Hosted by (optional)" }));
    await expect(group.getByRole("textbox", { name: "Name shown for Dana Reyes" })).toHaveValue("Dana");
    await expect(group.getByRole("textbox", { name: "Name" })).toHaveValue("Ben");
    // Everyone who hosts is on the line, so the only button adds someone else.
    await expect(group.getByRole("button", { name: "Someone else" })).toBeInTheDocument();
    await expect(group.queryByRole("button", { name: "Sandra Okafor (you)" })).toBeNull();
  },
};

/**
 * The occasion is rarely changed, so the edit page shows it as text. A click
 * opens the occasions in their groups, and picking one closes the list.
 */
export const EditingOccasion: Story = {
  parameters: { ...editPage, chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  args: { eventId: sampleEvent.id, initial: sampleEvent, linkedRegistries },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Occasion/ }));
    const dialog = within(await within(document.body).findByRole("dialog"));
    await expect(dialog.getByRole("radio", { name: "Baby shower" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("Get-togethers & more")).toBeInTheDocument();
    await settle();
  },
};

/**
 * On a phone the sections are a row of links that sticks under the top bar
 * and scrolls sideways by itself. Following one goes to its section.
 */
export const EditingOnPhone: Story = {
  parameters: { ...editPage, chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
  args: { eventId: sampleEvent.id, initial: sampleEvent, linkedRegistries },
  play: async ({ canvas }) => {
    const nav = within(canvas.getByRole("navigation", { name: "Event sections" }));
    await userEvent.click(nav.getByRole("link", { name: "RSVPs" }));
    await waitFor(() => expect(nav.getByRole("link", { name: "RSVPs" })).toHaveAttribute("aria-current", "location"));
    await expect(canvas.getByRole("heading", { name: "RSVPs" })).toHaveFocus();
    // The row scrolls; the page doesn't.
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/**
 * The Gifts and Gift exchange sections filled in. The event links the host's
 * own registry and one they added by pasting its link, which shows whose it
 * is. Guests also say how many children are coming.
 */
export const EditingWithGiftsAndExchange: Story = {
  parameters: editPage,
  args: {
    eventId: sampleEvent.id,
    initial: {
      ...sampleEvent,
      image_url: null,
      ask_kids: true,
      gift_note: "Gifts are optional. If you'd like to bring something, here's what Remi & Max still need.",
    },
    linkedRegistries: [
      { id: registries[0].id, title: registries[0].title, eventCanHide: false, isRegistry: true },
      {
        id: sampleLinkedRegistries[1].id,
        title: sampleLinkedRegistries[1].title,
        honoree: sampleLinkedRegistries[1].honoree,
        link: `https://regibee.com/r/${sampleLinkedRegistries[1].slug}`,
      },
    ],
    exchange: { budget: "$15", draw_by: "2026-03-07", mailed: false, drawn_at: null },
  },
};

/**
 * Everyone gives everyone with mailed gifts. The host picks who sees each
 * guest's address: everyone taking part, or only people who reserve a gift.
 */
export const EditingEveryoneMailed: Story = {
  parameters: editPage,
  args: {
    eventId: sampleEvent.id,
    initial: { ...sampleEvent, image_url: null, event_type: "christmas" },
    exchange: { kind: "everyone", budget: "$25", draw_by: null, mailed: true, drawn_at: null, address_audience: "givers" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("checkbox", { name: /gifts are mailed/ })).toBeChecked();
    await expect(canvas.getByRole("button", { name: /Only people who reserve a gift/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};

/** A wedding asks each person's meal, the names of plus-ones, and any dietary needs. */
export const EditingWeddingQuestions: Story = {
  parameters: { ...editPage, storyScreenshot: { skip: true } },
  args: {
    eventId: sampleEvent.id,
    initial: {
      ...sampleEvent,
      event_type: "wedding",
      title: "Alex & Sam's Wedding",
      image_url: null,
      rsvp_questions: defaultQuestions(["plus_ones", "meal", "diet"]),
    },
    linkedRegistries,
  },
};

/** Saving a new place asks afterward whether to email guests, and whom. */
export const ChangingThePlace: Story = {
  parameters: { ...editPage, storyScreenshot: { skip: true } },
  args: {
    eventId: sampleEvent.id,
    initial: { ...sampleEvent, image_url: null },
    linkedRegistries,
    updateAction: fn(async () => ({
      error: null,
      change: {
        parts: ["place" as const],
        before: {
          event_date: sampleEvent.event_date,
          start_time: sampleEvent.start_time,
          end_time: sampleEvent.end_time,
          time_zone: sampleEvent.time_zone,
          location_name: sampleEvent.location_name,
          location_address: sampleEvent.location_address,
        },
        counts: { going_maybe: 6, not_declined: 9, everyone: 11 },
      },
    })),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await fill(canvas.getByRole("combobox", { name: /^Place/ }), "Grandma Jo's garden, in the back");
    // The Save button that shows on the left once something changed.
    const unsaved = within(await canvas.findByRole("region", { name: "Unsaved changes" }));
    await userEvent.click(unsaved.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(args.updateAction).toHaveBeenCalled());
    // Saved, so it goes while the page asks whether to tell guests.
    await waitFor(() => expect(canvas.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument());
    const sent = (args.updateAction as ReturnType<typeof fn>).mock.calls[0][1] as FormData;
    await expect(sent.get("notifyGuests")).toBe("ask");
    const body = within(document.body);
    const dialog = within(await body.findByRole("dialog", { name: "Tell guests about the new place?" }));
    await expect(dialog.getByRole("radio", { name: /Going, maybe and no answer yet/ })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Send to 9 guests" })).toBeInTheDocument();
  },
};
