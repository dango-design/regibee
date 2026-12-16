/**
 * The sections of the edit event page (EventForm, editing), in order. Each id
 * is the section's #fragment, so other pages can link straight to one, like
 * "Add your invitation" on the event's page.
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

/**
 * A link to one section of the edit event page. `editPath` is the page itself:
 * /dashboard/events/<id>/edit, or the demo's. Saving or cancelling there goes
 * back to the event's Settings tab, or with `from: "overview"`, its Overview.
 */
export function editSectionHref(editPath: string, section: EditEventSection, from?: EditFrom) {
  return `${editPath}${from ? `?from=${from}` : ""}#${section}`;
}

/** The tab an edit link was on, when it isn't Settings. */
export type EditFrom = "overview";

/** Where the edit page goes back to, from its ?from= param. */
export function backFromEdit(eventPath: string, from: string | undefined): string {
  return from === "overview" ? eventPath : `${eventPath}?tab=settings`;
}

/**
 * The edit event page with the invitation designer already open, for "Edit
 * invitation" on the event's page. Closing the designer leaves the host on the
 * Invitation section.
 */
export function designerHref(editPath: string, from?: EditFrom) {
  return `${editPath}?design=1${from ? `&from=${from}` : ""}#invitation`;
}
