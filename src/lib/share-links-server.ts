// The addresses of the pictures apps show when someone sends a Regibee link
// (src/lib/share-card-server.tsx draws them). Each has a code that changes
// with the design, so an app that keeps pictures by address gets a new one.

import { createHash } from "node:crypto";
import type { EventDetails } from "@/lib/events";

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/** A short code that changes when any of `parts` does. */
function cardVersion(parts: unknown[]): string {
  return createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
}

/**
 * Patterns whose drawing changed after pictures of them were out. Pictures
 * are kept by address, so those with one of these need a new address. When a
 * pattern's drawing changes, add it here or raise its number.
 */
const PATTERN_REDRAWN: Record<string, number> = {
  // Its see-through stripes came out as solid blocks.
  gingham: 2,
};

/** What to add to a picture's version for its pattern. Nothing for most, so their addresses stay the same. */
function redrawn(pattern: unknown): unknown[] {
  return typeof pattern === "string" && Object.hasOwn(PATTERN_REDRAWN, pattern) ? [PATTERN_REDRAWN[pattern]] : [];
}

function headerPattern(header: unknown): unknown {
  return (header as { pattern?: unknown } | null | undefined)?.pattern;
}

/**
 * The address of the invitation's design as a picture, for the email
 * (src/app/api/event-card/[file]/route.tsx). It names the event's id, not
 * its link, since image proxies log the addresses they load. `v` changes
 * with the design, so email apps and the CDN never show an old one.
 */
export function designCardUrl(
  event: Pick<EventDetails, "id" | "title" | "hosted_by" | "event_type" | "event_date" | "theme_color" | "header_pattern" | "title_font" | "design">,
): string {
  const version = cardVersion([
    event.title,
    event.hosted_by,
    event.event_type,
    // The date is in the picture too.
    event.event_date ?? null,
    event.theme_color ?? null,
    event.header_pattern ?? null,
    event.title_font ?? null,
    event.design ?? null,
    ...redrawn(event.header_pattern),
  ]);
  return `${siteUrl()}/api/event-card/${event.id}.png?v=${version}`;
}

/** An invitation's design, in the shape a link's preview wants. */
export function eventCardUrl(event: Parameters<typeof designCardUrl>[0]): string {
  return `${designCardUrl(event)}&for=link`;
}

/** Made from the list's link, so the picture's address stops working when the link changes. */
export function listCardKey(list: { id: string; slug: string }): string {
  return cardVersion([list.id, list.slug]);
}

export function listCardUrl(list: {
  id: string;
  slug: string;
  title: string;
  registry_type?: string | null;
  event_type?: string | null;
  photo_url?: string | null;
  settings?: unknown;
}): string {
  const { header = null, design } = (list.settings ?? {}) as { header?: unknown; design?: unknown };
  const version = cardVersion([
    list.title,
    list.registry_type,
    list.event_type,
    list.photo_url,
    header,
    ...redrawn(headerPattern(header)),
    // Only with a design, so every other list keeps the address it had.
    ...(design ? [design] : []),
  ]);
  return `/api/list-card/${list.id}.png?k=${listCardKey(list)}&v=${version}`;
}

export function profileCardUrl(
  profile: { public_id: string; full_name: string | null; avatar_url: string | null },
  header: unknown,
): string {
  const version = cardVersion([profile.full_name, profile.avatar_url, header ?? null, ...redrawn(headerPattern(header))]);
  return `/api/profile-card/${profile.public_id}.png?v=${version}`;
}
