import type { EventDetails } from "@/lib/events";
import { EVENT_LINK, renamedSlug } from "@/lib/link-names";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Renaming an event changes the readable part of its link and keeps the random
// code (src/lib/link-names.ts). The database keeps each old link in
// event_old_links (supabase/migrations/20261212193700_links_follow_names.sql),
// and it leads to the event for good: invitations and texts already sent hold
// it. Find an event from a link with findEventBySlug, never by its slug alone.

/** The event this link opens, by its current link or one from before a rename. */
export async function findEventBySlug(slug: string): Promise<EventDetails | null> {
  if (typeof slug !== "string" || !slug) return null;
  const { data } = await supabaseAdmin.from("events").select("*").eq("slug", slug).maybeSingle();
  if (data) return data as EventDetails;
  const { data: old, error } = await supabaseAdmin
    .from("event_old_links")
    .select("events(*)")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !old) return null;
  return (old as unknown as { events: EventDetails | null }).events ?? null;
}

/**
 * The slug to save along with an event's new title. The same slug when the
 * title reads the same in a link, and until the migration has run, since the
 * old link would stop working.
 */
export async function slugForTitle(event: Pick<EventDetails, "slug">, title: string): Promise<string> {
  const slug = renamedSlug(event.slug, title, EVENT_LINK);
  if (slug === event.slug) return slug;
  const { error } = await supabaseAdmin.from("event_old_links").select("slug", { head: true }).limit(1);
  return error ? event.slug : slug;
}
