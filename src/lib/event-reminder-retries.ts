// Which automatic event reminders are still worth sending after Resend
// refused them. src/lib/event-reminders-server.ts saves the refused ones in
// event_reminder_retries, and the hourly job tries them again.
//
// It imports only event-updates.ts, so unit tests can load it on its own.

import { dateIn, dayBeforeDays, isDaysBefore } from "./event-updates.ts";

/** The reminder the day before, the one before the reply-by date, and the Secret Santa one. */
export type ReminderKind = "day_before" | "rsvp" | "exchange";

/** Whole days from today, in the event's time zone, to a YYYY-MM-DD date. Negative once it has passed. */
export function daysUntil(date: string, timeZone: string | null, now: Date = new Date()): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${dateIn(timeZone, now)}T00:00:00Z`)) / day);
}

/**
 * Whether a refused reminder should still go out. `forDate` is the event's
 * date it was for, or its reply-by date for an RSVP reminder. It's dropped
 * when the host moved that date, cancelled the event or turned the reminder
 * off.
 *
 * The day-before email says "tomorrow", or in how many days, so it can only go that day. The
 * other two can go late, until the day before the date.
 */
export function retryStillUseful(
  kind: ReminderKind,
  forDate: string,
  event: {
    event_date: string | null;
    rsvp_by: string | null;
    time_zone: string | null;
    cancelled_at?: string | null;
    remind_day_before?: boolean;
    day_before_days?: number | null;
    auto_rsvp_reminder?: boolean;
  },
  now: Date = new Date(),
): boolean {
  if (event.cancelled_at) return false;
  if (kind === "day_before") {
    const days = dayBeforeDays(event, dateIn(event.time_zone, now));
    return Boolean(event.remind_day_before) && event.event_date === forDate && isDaysBefore(forDate, days, event.time_zone, now);
  }
  if (kind === "rsvp" && !event.auto_rsvp_reminder) return false;
  const date = kind === "rsvp" ? event.rsvp_by : event.event_date;
  return date === forDate && daysUntil(forDate, event.time_zone, now) >= 1;
}
