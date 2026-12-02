// Reading and copying guest tags (src/lib/guest-tags.ts) on the server.
//
// Server-only: these read with the service-role client and check nothing.
// Call them only after checking the viewer hosts the event, and only for
// pages and actions meant for hosts. Guests never see their tags.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { sortTags, type GuestTag } from "@/lib/guest-tags";

/** An event's tags, by name, and each guest's tag ids, by guest id. */
export async function getEventTags(eventId: string): Promise<{ tags: GuestTag[]; byGuest: Map<string, string[]> }> {
  const [tagRows, linkRows] = await Promise.all([
    supabaseAdmin.from("event_tags").select("id, name").eq("event_id", eventId),
    supabaseAdmin.from("event_guest_tags").select("guest_id, tag_id").eq("event_id", eventId).order("created_at"),
  ]);
  if (tagRows.error) console.error("[guest-tags] Failed to load tags:", tagRows.error);
  if (linkRows.error) console.error("[guest-tags] Failed to load guests' tags:", linkRows.error);
  const tags = sortTags((tagRows.data || []) as GuestTag[]);
  const byGuest = new Map<string, string[]>();
  for (const link of (linkRows.data || []) as { guest_id: string; tag_id: string }[]) {
    byGuest.set(link.guest_id, [...(byGuest.get(link.guest_id) ?? []), link.tag_id]);
  }
  return { tags, byGuest };
}

/** Guests with their tag ids, for a host's page or action. */
export function withTagIds<G extends { id: string }>(guests: G[], byGuest: Map<string, string[]>): (G & { tag_ids: string[] })[] {
  return guests.map((g) => ({ ...g, tag_ids: byGuest.get(g.id) ?? [] }));
}

/**
 * The tags with these names on an event, made when missing. Names match
 * whatever their capitals, so "family" finds "Family". Returns the tags by
 * the lowercase name.
 */
export async function ensureEventTags(eventId: string, names: string[]): Promise<Map<string, GuestTag>> {
  const byName = new Map<string, GuestTag>();
  if (names.length === 0) return byName;
  const { data } = await supabaseAdmin.from("event_tags").select("id, name").eq("event_id", eventId);
  for (const tag of (data || []) as GuestTag[]) byName.set(tag.name.toLowerCase(), tag);
  const missing = [...new Map(names.map((n) => [n.toLowerCase(), n])).entries()].filter(([key]) => !byName.has(key));
  if (missing.length > 0) {
    const { data: made, error } = await supabaseAdmin
      .from("event_tags")
      .insert(missing.map(([, name]) => ({ event_id: eventId, name })))
      .select("id, name");
    if (error) {
      // Another host may have made one at the same time: read them again.
      const { data: again } = await supabaseAdmin.from("event_tags").select("id, name").eq("event_id", eventId);
      for (const tag of (again || []) as GuestTag[]) byName.set(tag.name.toLowerCase(), tag);
    }
    for (const tag of (made || []) as GuestTag[]) byName.set(tag.name.toLowerCase(), tag);
  }
  return byName;
}

/**
 * Gives guests copied to another event the tags they had on the first one.
 * `newIds` maps each copied guest's old id to their new one. A tag with the
 * same name on the new event is used, or made. Best effort: the guests are
 * already copied, so a failure here is logged and the copy still counts.
 */
export async function copyGuestTags(fromEventId: string, toEventId: string, newIds: Map<string, string>): Promise<void> {
  if (newIds.size === 0) return;
  try {
    const { tags, byGuest } = await getEventTags(fromEventId);
    if (tags.length === 0) return;
    const nameOf = new Map(tags.map((tag) => [tag.id, tag.name]));
    const wanted: { guestId: string; name: string }[] = [];
    for (const [oldId, newId] of newIds) {
      for (const tagId of byGuest.get(oldId) ?? []) {
        const name = nameOf.get(tagId);
        if (name) wanted.push({ guestId: newId, name });
      }
    }
    if (wanted.length === 0) return;
    const target = await ensureEventTags(
      toEventId,
      wanted.map((w) => w.name),
    );
    const rows = wanted
      .map((w) => ({ guest_id: w.guestId, tag_id: target.get(w.name.toLowerCase())?.id, event_id: toEventId }))
      .filter((row): row is { guest_id: string; tag_id: string; event_id: string } => Boolean(row.tag_id));
    if (rows.length === 0) return;
    const { error } = await supabaseAdmin
      .from("event_guest_tags")
      .upsert(rows, { onConflict: "guest_id,tag_id", ignoreDuplicates: true });
    if (error) console.error("[guest-tags] Failed to copy guests' tags:", error);
  } catch (error) {
    console.error("[guest-tags] Failed to copy guests' tags:", error);
  }
}
