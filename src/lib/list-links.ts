import { LIST_LINK, linkCode, renamedSlug, sameLinkCode } from "@/lib/link-names";
import { supabaseAdmin } from "@/lib/supabase-admin";

// A list's link changes in two ways, and the database keeps every old link in
// registry_old_links (supabase/migrations/20261114100553_list_links.sql).
//
// 1. Renaming the list. The link's readable part follows the new title and
//    its random code stays (renameListLink). Every link from before the rename
//    leads to the new one, for anyone.
// 2. "Get a new link" on the Settings page (replaceRegistryLink in
//    src/lib/actions/registry.ts), which turns the old links off. It makes a
//    new code, so links with the old one stop opening the list, the ones from
//    before a rename included. They still work for one thing: a guest's gift
//    emails hold the old link, and should lead to the guest's gift. Only a
//    link that proves the visitor gave a gift on the list gets there: the gift
//    link with its purchase id, or the signed "see your gifts" link. Anyone
//    else sees the not-found page.
//
// So use findListBySlug or renamedList to follow a link for anyone, and
// listForOldLink only once the visitor has proved they gave a gift.

export type ListLink = { id: string; slug: string };

/**
 * The list an old link belonged to, with its current slug, even when its
 * managers turned that link off. Null when the link was never a list's.
 */
export async function listForOldLink(slug: string): Promise<ListLink | null> {
  const { data, error } = await supabaseAdmin
    .from("registry_old_links")
    .select("registries(id, slug)")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;
  const list = (data as unknown as { registries: ListLink | null }).registries;
  return list ?? null;
}

/** The list whose link this was before it was renamed. Null when its managers turned the link off since. */
export async function renamedList(slug: string): Promise<ListLink | null> {
  const list = await listForOldLink(slug);
  return list && sameLinkCode(slug, list.slug) ? list : null;
}

/** The list this link opens, by its current link or one from before a rename. It may be private: the caller checks. */
export async function findListBySlug(slug: string): Promise<ListLink | null> {
  const { data } = await supabaseAdmin.from("registries").select("id, slug").eq("slug", slug).maybeSingle();
  return (data as ListLink | null) ?? (await renamedList(slug));
}

/**
 * The guest page for someone who opened the address of a list's edit page and
 * doesn't manage the list, or null when they shouldn't get there.
 *
 * `code` is the link code from that address (EDIT_LINK_PARAM). The id alone
 * isn't enough. Guests can find a list's id without having its link: an item's
 * uploaded photo has it in its address, on every list the item is on. The code
 * must be the list's current one, so "Get a new link" turns off edit addresses
 * sent before it too. A private list has no guest page.
 */
export async function guestPathFromEditLink(registryId: string, code: unknown): Promise<string | null> {
  if (typeof code !== "string" || !code) return null;
  const { data } = await supabaseAdmin
    .from("registries")
    .select("slug, is_private")
    .eq("id", registryId)
    .maybeSingle();
  if (!data || data.is_private || linkCode(data.slug as string) !== code) return null;
  return `/r/${data.slug}`;
}

/** Whether old links can be kept yet: false until the migration has run. */
export async function canKeepOldLinks(): Promise<boolean> {
  const { error } = await supabaseAdmin.from("registry_old_links").select("slug", { head: true }).limit(1);
  return !error;
}

/**
 * Makes a list's link match its saved title. Call it after saving a title,
 * once the caller has checked that the person manages the list. Returns the
 * list's link. A failure is logged and leaves the old link, which still works.
 */
export async function renameListLink(registryId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from("registries").select("title, slug").eq("id", registryId).maybeSingle();
  if (!data) return null;
  const before = data.slug as string;
  const slug = renamedSlug(before, data.title as string, LIST_LINK);
  if (slug === before || !(await canKeepOldLinks())) return before;

  // The service role, because the database only lets the server change a link.
  // It records the old one in the same update. Matching the old link too means
  // a link replaced a moment ago isn't put back.
  const { data: changed, error } = await supabaseAdmin
    .from("registries")
    .update({ slug })
    .eq("id", registryId)
    .eq("slug", before)
    .select("slug")
    .maybeSingle();
  if (error || !changed) {
    if (error) console.error("[registry] Failed to rename a list's link:", error);
    return before;
  }
  await updateWishlistLinks(registryId, slug);
  return slug;
}

/**
 * Gift exchange guests who added this list as their wishlist keep its link on
 * their RSVP, and their Secret Santa finds the list through it. Those people
 * were given the list on purpose, so their copy gets the list's new link.
 */
export async function updateWishlistLinks(registryId: string, slug: string) {
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ wishlist_url: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/r/${slug}` })
    .eq("wishlist_registry_id", registryId);
  if (error) console.error("[registry] Failed to update wishlist links on RSVPs:", error);
}
