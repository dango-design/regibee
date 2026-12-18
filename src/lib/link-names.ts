// The readable part of a list's or an event's link.
//
// A link is the title in lowercase, then a random code:
// /r/mayas-wishlist-k7m2p9qx4tab, /e/mayas-party-k7m2p9qx. The code is what
// makes it hard to guess, and it stays the same when the title changes, so
// only the readable part follows the new name. Old links redirect
// (src/lib/list-links.ts, src/lib/event-links.ts). Profile links work the same
// way, with their own rules in src/lib/profile-link.ts.
//
// The SQL in supabase/migrations/20261114100553_list_links.sql
// (new_registry_slug) and the one-time update in
// 20261212193700_links_follow_names.sql make the same shape.
//
// This file has no imports, so Node's test runner can load it.

/** The longest readable part of each kind of link, and what stands in when a title has no letters or numbers. */
export const LIST_LINK = { max: 50, fallback: "list" } as const;
export const EVENT_LINK = { max: 40, fallback: "" } as const;

type LinkKind = { max: number; fallback: string };

/** "Maya's Wishlist!" and a code → "maya-s-wishlist-<code>". */
export function linkSlug(title: string, code: string, { max, fallback }: LinkKind): string {
  const name = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
  return [name || fallback, code].filter(Boolean).join("-");
}

/** The random code at the end of a link. */
export function linkCode(slug: string): string {
  return slug.slice(slug.lastIndexOf("-") + 1);
}

/** A link with the same code and a new title. Unchanged when the title reads the same in a link. */
export function renamedSlug(slug: string, title: string, kind: LinkKind): string {
  const code = linkCode(slug);
  return code ? linkSlug(title, code, kind) : slug;
}

/**
 * Whether an old link still leads to the current one. A rename keeps the
 * code. "Get a new link" makes a new one, to turn the old links off, so links
 * from before it don't match.
 */
export function sameLinkCode(oldSlug: string, currentSlug: string): boolean {
  const code = linkCode(oldSlug);
  return code !== "" && code === linkCode(currentSlug);
}

/**
 * The query param that holds a list's link code in the address of its edit,
 * settings and checklist pages: /dashboard/registry/<id>?link=k7m2p9qx4tab.
 * When a manager sends someone that address, the code shows it came from
 * someone with the list's link, so it can open the guest page
 * (guestPathFromEditLink in src/lib/list-links.ts).
 */
export const EDIT_LINK_PARAM = "link";

/** The list in the address of its edit page, or of a page under it. Null for any other path. */
export function listIdInEditPath(pathname: string): string | null {
  return (
    pathname.match(
      /^\/dashboard\/registry\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i,
    )?.[1] ?? null
  );
}

/** A page's search params as they came, for a redirect to the same page's new link: "?g=abc", or "". */
export function queryString(params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const each of Array.isArray(value) ? value : [value]) if (each !== undefined) query.append(name, each);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
