// The event settings a host can change one at a time on the event's page: the
// rows on its Settings tab, the details on its Overview and the gift note.
// Each row sends only its own fields, under the names the event form uses, and
// updateEventSettings writes only the columns listed here. So two hosts
// changing different settings at once don't undo each other.
//
// The design, the linked lists and the gift exchange aren't here: they're
// changed on the edit page, which saves the whole form.

/** Each form field, and the columns of `events` it writes. */
export const SETTING_COLUMNS = {
  eventType: ["event_type"],
  title: ["title"],
  hostedBy: ["hosted_by"],
  hostsShown: [],
  emailName: ["email_name"],
  eventDate: ["event_date"],
  startTime: ["start_time"],
  endTime: ["end_time"],
  timeZone: ["time_zone"],
  locationName: ["location_name"],
  locationAddress: ["location_address"],
  locationPlaceId: ["location_place_id"],
  videoUrl: ["video_url"],
  addressViewers: ["hide_address", "address_after_rsvp"],
  // What older app builds send in place of addressViewers.
  hideAddress: ["hide_address", "address_after_rsvp"],
  message: ["message"],
  joinMode: ["open_rsvp", "ask_to_join"],
  maxPartySize: ["max_party_size"],
  capacity: ["capacity"],
  rsvpBy: ["rsvp_by"],
  closeAtRsvpBy: ["close_at_rsvp_by"],
  autoRsvpReminder: ["auto_rsvp_reminder"],
  askKids: ["ask_kids"],
  rsvpQuestions: ["rsvp_questions"],
  showGuestList: ["show_guest_list"],
  // The single choice older app builds read goes along with the groups.
  guestListGroups: ["guest_list_groups", "guest_list_shows"],
  guestListAfterRsvp: ["guest_list_after_rsvp"],
  allowComments: ["allow_comments"],
  allowPhotos: ["allow_photos"],
  feedRsvps: ["feed_rsvps"],
  feedTimes: ["feed_times"],
  emailHostOnRsvp: ["email_host_on_rsvp"],
  remindDayBefore: ["remind_day_before"],
  retryBouncedEmails: ["retry_bounced_emails"],
  hideGifts: ["hide_gifts"],
  giftNote: ["gift_note"],
} as const satisfies Record<string, readonly string[]>;

export type EventSettingField = keyof typeof SETTING_COLUMNS;

/** What a row sends: only the fields someone changed. */
export type EventSettings = Partial<Record<EventSettingField, string>>;

// A field that only makes sense with another, so it's never saved against an
// old copy of it: an end time needs its start, and Google's id for a place
// goes with its address.
const NEEDS: Partial<Record<EventSettingField, EventSettingField>> = {
  startTime: "endTime",
  endTime: "startTime",
  locationPlaceId: "locationAddress",
  hostsShown: "hostedBy",
};

/** The settings among a form's field names, without any whose other half didn't come. */
export function settingFieldsIn(names: string[]): EventSettingField[] {
  const known = names.filter((name): name is EventSettingField => Object.hasOwn(SETTING_COLUMNS, name));
  return known.filter((name) => {
    const needs = NEEDS[name];
    return !needs || known.includes(needs);
  });
}
