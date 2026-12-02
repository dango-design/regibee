// Guest tags: labels a host puts on an event's guests, such as "Family",
// "Work" or "Kids table". The host filters the guest list by tag and can
// message the guests with a tag.
//
// Only hosts ever see tags. They live in their own tables (event_tags and
// event_guest_tags), which only the server reads, and only the host's page
// loader (buildEventPage in src/lib/events-page.ts) puts them on guests. Never
// show a guest their tags: not on the invitation, in an email, in the guest
// list guests see, or in an API answer meant for a guest. Nothing about tags
// goes to PostHog either.
//
// The website and the phone app share this file, so it has no imports.

/** Longest tag name, in characters. The database checks it too. */
export const MAX_TAG_LENGTH = 30;
/** Most tags one event can have. */
export const MAX_TAGS_PER_EVENT = 50;

export interface GuestTag {
  id: string;
  name: string;
}

/** The tag filter's value: every guest, guests with no tag, or a tag's id. */
export type TagFilter = string;
export const ALL_TAGS = "all";
export const NO_TAG = "none";

/**
 * A tag name as it's saved: spaces collapsed and trimmed, and cut to
 * MAX_TAG_LENGTH. Null when nothing is left.
 */
export function cleanTagName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH).trim();
  return name || null;
}

/** Whether two names are the same tag. Capitals don't count. */
export function sameTagName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** The event's tag with this name, whatever its capitals. */
export function findTag<T extends GuestTag>(tags: T[], name: string): T | undefined {
  const clean = cleanTagName(name);
  return clean ? tags.find((tag) => sameTagName(tag.name, clean)) : undefined;
}

/** Tags in the order they show everywhere: by name, ignoring capitals. */
export function sortTags<T extends GuestTag>(tags: T[]): T[] {
  return [...tags].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** A guest's tags, in the order they show. Ids with no tag are skipped. */
export function tagsOf<T extends GuestTag>(guest: { tag_ids?: string[] | null }, tags: T[]): T[] {
  const ids = new Set(guest.tag_ids ?? []);
  return sortTags(tags.filter((tag) => ids.has(tag.id)));
}

/**
 * The event's tags to offer as the host types, left out the ones the guest
 * already has. Names that start with the text come first. With nothing
 * typed, every tag shows.
 */
export function tagSuggestions<T extends GuestTag>(tags: T[], typed: string, excludeIds: string[] = [], limit = 8): T[] {
  const text = typed.replace(/\s+/g, " ").trim().toLowerCase();
  const exclude = new Set(excludeIds);
  const open = sortTags(tags).filter((tag) => !exclude.has(tag.id));
  if (!text) return open.slice(0, limit);
  const starts = open.filter((tag) => tag.name.toLowerCase().startsWith(text));
  const contains = open.filter((tag) => !tag.name.toLowerCase().startsWith(text) && tag.name.toLowerCase().includes(text));
  return [...starts, ...contains].slice(0, limit);
}

/** Whether what the host typed would make a new tag rather than pick one. */
export function isNewTag(tags: GuestTag[], typed: string): boolean {
  return cleanTagName(typed) !== null && !findTag(tags, typed);
}

/**
 * Why a tag can't be made or renamed to `typed`, or null when it can.
 * `renaming` is the tag being renamed, which may keep its own name with
 * different capitals.
 */
export function tagNameProblem(tags: GuestTag[], typed: string, renaming?: string): string | null {
  const name = cleanTagName(typed);
  if (!name) return "Type a name for the tag.";
  const other = findTag(tags, name);
  if (other && other.id !== renaming) return `There's already a tag called “${other.name}”.`;
  if (!renaming && !other && tags.length >= MAX_TAGS_PER_EVENT) {
    return `An event can have up to ${MAX_TAGS_PER_EVENT} tags.`;
  }
  return null;
}

/** The guests the tag filter keeps. */
export function guestsWithTag<G extends { tag_ids?: string[] | null }>(guests: G[], filter: TagFilter | null | undefined): G[] {
  if (!filter || filter === ALL_TAGS) return guests;
  if (filter === NO_TAG) return guests.filter((g) => (g.tag_ids ?? []).length === 0);
  return guests.filter((g) => (g.tag_ids ?? []).includes(filter));
}

/** How many guests have each tag, by tag id. */
export function tagCounts(guests: { tag_ids?: string[] | null }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const guest of guests) for (const id of guest.tag_ids ?? []) counts[id] = (counts[id] ?? 0) + 1;
  return counts;
}

/**
 * The tag filter's choices: every guest, each tag with how many have it,
 * and guests with no tag. A filter for a tag that's gone falls back to all.
 */
export function tagFilterOptions(
  tags: GuestTag[],
  guests: { tag_ids?: string[] | null }[],
): { value: TagFilter; label: string }[] {
  const counts = tagCounts(guests);
  const untagged = guests.filter((g) => (g.tag_ids ?? []).length === 0).length;
  return [
    { value: ALL_TAGS, label: "All tags" },
    ...sortTags(tags).map((tag) => ({ value: tag.id, label: `${tag.name} (${counts[tag.id] ?? 0})` })),
    { value: NO_TAG, label: `No tag (${untagged})` },
  ];
}

/** The filter to use: the one chosen, or all when its tag was deleted. */
export function liveTagFilter(tags: GuestTag[], filter: TagFilter): TagFilter {
  if (filter === ALL_TAGS || filter === NO_TAG) return filter;
  return tags.some((tag) => tag.id === filter) ? filter : ALL_TAGS;
}

/** A guest's tags for the CSV download: "Family; Kids table". */
export function tagsCsvCell(guest: { tag_ids?: string[] | null }, tags: GuestTag[]): string {
  return tagsOf(guest, tags)
    .map((tag) => tag.name)
    .join("; ");
}

/**
 * The tags the selected guests have between them, with how many of the
 * selection has each, for taking a tag off several guests at once.
 */
export function tagsOnGuests<T extends GuestTag>(
  guests: { tag_ids?: string[] | null }[],
  tags: T[],
): (T & { count: number })[] {
  const counts = tagCounts(guests);
  return sortTags(tags)
    .filter((tag) => (counts[tag.id] ?? 0) > 0)
    .map((tag) => ({ ...tag, count: counts[tag.id] }));
}

// ── Messages to the guests with a tag ───────────────────────

/**
 * The guests a message to a tag can go to: those with the tag, before the
 * audience (going, maybe and so on) picks among them. With no tag, everyone.
 * The audience's own rules stay in src/lib/event-updates.ts, so new
 * audiences work with tags without a change here.
 */
export function guestsForMessage<G extends { tag_ids?: string[] | null }>(guests: G[], tagId: string | null | undefined): G[] {
  return tagId ? guests.filter((g) => (g.tag_ids ?? []).includes(tagId)) : guests;
}

/** How a message's audience reads with its tag: "Everyone going, tagged Family". */
export function taggedAudienceLabel(audienceLabel: string, tagName: string | null | undefined): string {
  return tagName ? `${audienceLabel}, tagged ${tagName}` : audienceLabel;
}

/**
 * For each tag, how many guests each audience reaches among those with the
 * tag. `count` is the audience's own count for a list of guests, such as
 * messageRecipients(...).length.
 */
export function countsByTag<G extends { tag_ids?: string[] | null }, A extends string>(
  guests: G[],
  tags: GuestTag[],
  audiences: A[],
  count: (guests: G[], audience: A) => number,
): Record<string, Record<A, number>> {
  const result: Record<string, Record<A, number>> = {};
  for (const tag of tags) {
    const tagged = guestsForMessage(guests, tag.id);
    result[tag.id] = Object.fromEntries(audiences.map((a) => [a, count(tagged, a)])) as Record<A, number>;
  }
  return result;
}
