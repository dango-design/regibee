import { headers } from "next/headers";
import { dateIn } from "@/lib/event-updates";
import { visitorTimeZone } from "@/lib/time-zones";

/**
 * Today's date (YYYY-MM-DD) for whoever is looking at the page, in their time
 * zone (visitorTimeZone). Use it wherever a page says which events are still
 * coming or how many days are left. The server's own day is UTC's, which
 * starts at 4 PM in California: going by that, a party that evening is over.
 *
 * It's UTC's date when nothing says where they are, as on a local server.
 */
export async function viewerToday(now: Date = new Date()): Promise<string> {
  return dateIn(await viewerTimeZone(), now);
}

/** The time zone of whoever is looking at the page, or null when nothing says. */
export async function viewerTimeZone(): Promise<string | null> {
  return visitorTimeZone(await headers());
}
