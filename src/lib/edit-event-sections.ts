/**
 * The sections of the edit event page (EventForm, editing), in order. Each id
 * is the section's #fragment on the whole page, and its ?section= on a page
 * with that section alone.
 */
export type EditEventSection =
  | "details"
  | "invitation"
  | "when"
  | "where"
  | "message"
  | "rsvps"
  | "gifts"
  | "exchange";

const EDIT_EVENT_SECTIONS: readonly EditEventSection[] = [
  "details",
  "invitation",
  "when",
  "where",
  "message",
  "rsvps",
  "gifts",
  "exchange",
];

/** The page's ?section= param, or undefined for the whole page. */
export function readEditSection(value: string | undefined): EditEventSection | undefined {
  return EDIT_EVENT_SECTIONS.find((section) => section === value);
}

/**
 * A link to the edit event page with one section on it, for what doesn't
 * change in place on the event's page: the linked lists and the gift exchange.
 * `editPath` is the page itself: /dashboard/events/<id>/edit, or the demo's.
 * Saving or cancelling there goes back to the tab the link was on.
 */
export function editSectionHref(editPath: string, section: EditEventSection, from: EditFrom) {
  return `${editPath}?section=${section}&from=${from}`;
}

/** The tabs an edit link can be on. Without one, the edit page goes back to Settings. */
export type EditFrom = "overview" | "gifts" | "exchange" | "settings";

/** Where the edit page goes back to, from its ?from= param. */
export function backFromEdit(eventPath: string, from: string | undefined): string {
  if (from === "overview") return eventPath;
  return `${eventPath}?tab=${from === "gifts" || from === "exchange" ? from : "settings"}`;
}

/**
 * Where a saved edit goes: back to the tab it started on (`back`, from
 * backFromEdit). Setting up a gift exchange goes to its new tab, since the
 * row or card it started from is gone.
 */
export function savedEditHref(back: string, section: EditEventSection | undefined, hasExchange: boolean): string {
  return section === "exchange" && hasExchange ? `${back.split("?")[0]}?tab=exchange` : back;
}

/**
 * The edit event page with the invitation designer already open, for "Edit
 * design" on the event's page. Closing the designer leaves the host on the
 * Invitation section, alone on the page.
 */
export function designerHref(editPath: string, from: EditFrom) {
  return `${editSectionHref(editPath, "invitation", from)}&design=1`;
}
