// When an event starts and ends, as instants. Calendar files, Home and the
// Events tab all go by these, so they agree on when it's over. Shared with the
// phone app through events.ts, and tested on plain Node.

import type { EventDetails } from "./events.ts";
import { dateIn } from "./event-updates.ts";
import { isTimeZone } from "./time-zones.ts";

type EventTimes = Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone">;

export function parseTime(time: string): { hours: number; minutes: number } | null {
  const match = time.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

// The offset of a time zone from UTC at one instant, in milliseconds.
function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - instantMs;
}

/** The instant a wall-clock date and time happen in a time zone. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const parsed = parseTime(time) ?? { hours: 0, minutes: 0 };
  const guess = Date.UTC(year, month - 1, day, parsed.hours, parsed.minutes);
  const offset = zoneOffsetMs(guess, timeZone);
  let result = guess - offset;
  // Near a daylight saving change the offset at the answer can differ from
  // the offset at the guess. Correct once with the answer's own offset.
  const check = zoneOffsetMs(result, timeZone);
  if (check !== offset) result = guess - check;
  return new Date(result);
}

const DEFAULT_LENGTH_MS = 2 * 60 * 60 * 1000;

export type CalendarTimes =
  | { allDay: true; start: string; end: string }
  | { allDay: false; start: Date; end: Date };

/**
 * When the event starts and ends, for calendar apps. Null when it has no
 * date. With no start time it's an all-day event. With no end time, it
 * lasts two hours. With no time zone, UTC.
 */
export function calendarTimes(event: EventTimes): CalendarTimes | null {
  if (!event.event_date) return null;
  if (!event.start_time) {
    const next = new Date(`${event.event_date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return {
      allDay: true,
      start: event.event_date.replaceAll("-", ""),
      end: next.toISOString().slice(0, 10).replaceAll("-", ""),
    };
  }
  const zone = event.time_zone && isTimeZone(event.time_zone) ? event.time_zone : "UTC";
  const start = zonedTimeToUtc(event.event_date, event.start_time, zone);
  let end = event.end_time
    ? zonedTimeToUtc(event.event_date, event.end_time, zone)
    : new Date(start.getTime() + DEFAULT_LENGTH_MS);
  // An end time earlier than the start runs past midnight.
  if (end <= start) end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  return { allDay: false, start, end };
}

/**
 * Whether an event is still to come, on right now, or over. It's over at its
 * end time, or two hours after it starts when it has none, even when that's
 * past midnight. With no start time it lasts its whole day, and with no date
 * it's always to come. An event with no time zone goes by the viewer's.
 */
export function eventProgress(event: EventTimes, now: Date, viewerZone: string | null): "coming" | "on" | "over" {
  const zone = event.time_zone && isTimeZone(event.time_zone) ? event.time_zone : viewerZone;
  const times = calendarTimes({ ...event, time_zone: zone });
  if (!times) return "coming";
  if (times.allDay) return event.event_date! < dateIn(zone, now) ? "over" : "coming";
  if (now >= times.end) return "over";
  return now >= times.start ? "on" : "coming";
}
