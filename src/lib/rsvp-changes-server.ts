// Reading who changed guests' RSVPs (src/lib/rsvp-changes.ts) on the server.
//
// Server-only: this reads with the service-role client and checks nothing.
// Call it only after checking the viewer hosts the event, and only for pages
// meant for hosts. Guests never see that a host changed an answer.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { firstName } from "@/lib/households";
import type { RsvpChange } from "@/lib/rsvp-changes";

interface ChangeRow {
  guest_id: string;
  host_id: string | null;
  from_status: string;
  from_at: string | null;
  to_status: string;
  created_at: string;
}

/** Each time a host set a guest's RSVP on this event, by guest id, oldest first, as `viewerId` sees it. */
export async function getRsvpChanges(eventId: string, viewerId: string): Promise<Map<string, RsvpChange[]>> {
  const byGuest = new Map<string, RsvpChange[]>();
  // The latest 1,000, the most Supabase's API returns at once.
  const { data, error } = await supabaseAdmin
    .from("event_rsvp_changes")
    .select("guest_id, host_id, from_status, from_at, to_status, created_at, event_guests!inner(event_id)")
    .eq("event_guests.event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("[rsvp-changes] Failed to load who changed RSVPs:", error.message);
    return byGuest;
  }
  const rows = (data ?? []) as unknown as ChangeRow[];
  // A host may have left the event since, so their names come from their profiles.
  const hostIds = [...new Set(rows.map((r) => r.host_id).filter((id): id is string => Boolean(id)))];
  const { data: profiles } =
    hostIds.length > 0 ? await supabaseAdmin.from("profiles").select("id, full_name").in("id", hostIds) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || null]));
  for (const row of rows.reverse()) {
    const name = row.host_id ? names.get(row.host_id) : null;
    const change: RsvpChange = {
      at: row.created_at,
      from: row.from_status,
      fromAt: row.from_at,
      to: row.to_status,
      you: row.host_id === viewerId,
      by: name ? firstName(name) : null,
    };
    byGuest.set(row.guest_id, [...(byGuest.get(row.guest_id) ?? []), change]);
  }
  return byGuest;
}
