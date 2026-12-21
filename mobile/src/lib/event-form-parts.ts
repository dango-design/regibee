// The parts of the event form that open alone, from a row on the event's own
// screen. The form (src/app/event-form.tsx) shows only that part, so changing
// one thing doesn't mean scrolling past the rest. On the website these open in
// place, under their row (src/components/event-setting-editors.tsx there).
// The invitation is the exception: its part is the designer, with no form.

import type { EventSettingField } from "@shared/event-setting-fields";

export type EventFormPart =
  | "name"
  | "when"
  | "where"
  | "video"
  | "hosts"
  | "message"
  | "replyBy"
  | "guestLimit"
  | "questions"
  | "guestList"
  | "giftNote"
  | "invitation"
  | "gifts"
  | "exchange";

/**
 * Each part's title, and the fields its Save sends. With `fields`, it saves
 * only those (events.updateEventSettings), so two hosts changing different
 * things don't undo each other. The design, the linked lists and the gift
 * exchange aren't settings, so those parts save the whole form.
 */
export const EVENT_FORM_PARTS: Record<EventFormPart, { title: string; fields?: EventSettingField[] }> = {
  name: { title: "Name and occasion", fields: ["title", "eventType"] },
  when: { title: "Date and time", fields: ["eventDate", "startTime", "endTime", "timeZone"] },
  where: { title: "Place", fields: ["locationName", "locationAddress", "locationPlaceId"] },
  video: { title: "Video link", fields: ["videoUrl"] },
  hosts: { title: "Hosted by", fields: ["hostedBy", "hostsShown", "emailName"] },
  message: { title: "Message on the invitation", fields: ["message"] },
  replyBy: { title: "RSVP deadline", fields: ["rsvpBy"] },
  guestLimit: { title: "Event guest limit", fields: ["capacity"] },
  questions: { title: "Questions", fields: ["rsvpQuestions"] },
  guestList: { title: "Who the guest list shows", fields: ["guestListGroups"] },
  giftNote: { title: "Note about gifts", fields: ["giftNote"] },
  invitation: { title: "Invitation" },
  gifts: { title: "Gifts" },
  exchange: { title: "Gift exchange" },
};

/** The form's `part` param, or null for the whole form. */
export function readEventFormPart(value: string | undefined): EventFormPart | null {
  return value && Object.hasOwn(EVENT_FORM_PARTS, value) ? (value as EventFormPart) : null;
}

/** Whether the form's params open the invitation designer alone, which fills the screen and has its own header. */
export function opensDesigner(params: { eventId?: string; part?: string } | undefined): boolean {
  return Boolean(params?.eventId) && params?.part === "invitation";
}
