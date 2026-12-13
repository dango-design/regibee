// Reads what a guest's details say about the host's other events. The rules
// for which rows are the same person, and what keeps a private email private,
// are in src/lib/guest-history.ts.
//
// Server-only. These read with the service-role client and take a raw user
// id, so call them only with the id of the host whose page it is. Guests'
// emails and account ids never leave the server.

import { supabaseAdmin } from "@/lib/supabase-admin";
import type { HistoryEvent, HistoryGuestRow } from "@/lib/guest-history";

/** Keeps each `in` filter's URL short. */
const CHUNK = 100;
/** Supabase's API returns at most this many rows for one request. */
const PAGE = 1000;

/** Guests on these events who have an email or an account to match, without requests to join. */
async function guestsOn(eventIds: string[]): Promise<HistoryGuestRow[]> {
  const rows: HistoryGuestRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .select("event_id, email, profile_id, rsvp_status, invited_at, first_opened_at")
      .in("event_id", eventIds)
      .not("rsvp_status", "in", "(requested,declined)")
      .or("email.not.is.null,profile_id.not.is.null")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("[guest-history] Failed to read guests:", error);
      break;
    }
    const page = (data || []) as HistoryGuestRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

/**
 * The events `hostId` owns or co-hosts now, without `exceptEventId`, and
 * their guests. No other host's event is ever read.
 */
export async function otherHostedGuests(
  hostId: string,
  exceptEventId: string,
): Promise<{ events: HistoryEvent[]; rows: HistoryGuestRow[] }> {
  const fields = "id, title, event_date, cancelled_at";
  const [owned, coHosted] = await Promise.all([
    supabaseAdmin.from("events").select(fields).eq("owner_id", hostId),
    supabaseAdmin
      .from("event_hosts")
      .select(`event:events!event_hosts_event_id_fkey(${fields})`)
      .eq("user_id", hostId),
  ]);
  const error = owned.error ?? coHosted.error;
  if (error) console.error("[guest-history] Failed to read a host's events:", error);

  const byId = new Map<string, HistoryEvent>();
  const coHostedEvents = ((coHosted.data || []) as unknown as { event: HistoryEvent | null }[]).map((h) => h.event);
  for (const event of [...((owned.data || []) as HistoryEvent[]), ...coHostedEvents]) {
    if (event && event.id !== exceptEventId) byId.set(event.id, event);
  }
  const events = [...byId.values()];
  const ids = events.map((event) => event.id);
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
  return { events, rows: (await Promise.all(chunks.map(guestsOn))).flat() };
}
