// Where the links in an event's emails go for someone who isn't the guest: a
// host or the support team opening an email from the Messages tab. A guest's
// own links would open the invitation as them, so these are the ones anyone
// with the event's link can use.
//
// Only a relative import of a shared file, so tests can use it.

import { sendGiftsPath, type GiftsVia, type SendGifts } from "./event-sends.ts";

export interface PlainEventLinks {
  rsvpUrl: string;
  giftsUrl: (gifts: SendGifts, via: GiftsVia) => string;
  /** The invitation with its "Add to calendar" menu open. */
  calendarUrl: string;
}

export function plainEventLinks(slug: string, site: string): PlainEventLinks {
  const page = `${site}/e/${slug}`;
  return {
    rsvpUrl: page,
    giftsUrl: (gifts, via) => `${site}${sendGiftsPath(slug, null, gifts, via)}`,
    calendarUrl: `${page}#calendar`,
  };
}
