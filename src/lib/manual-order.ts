// The order someone puts things in by dragging them: the items on a list
// (registries.item_order, from 20261130100430_item_order.sql). Each order is
// a list of ids. A sort, such as by price, can show things another way for a
// while, but the saved order stays, and shows again once the sort is off.
//
// The website and the phone app share this file through @shared/*, so it
// imports nothing.

/** The most ids an item order holds. The database checks the same number. */
export const MAX_ITEM_ORDER = 2000;

/**
 * Puts things in a saved order. Things missing from the order, like a new
 * item, go after the ones in it, in the order they came in. Ids in the order
 * that match nothing, like a deleted item, are skipped.
 */
export function applyOrder<T extends { id: string }>(things: readonly T[], order: readonly string[] | null | undefined): T[] {
  if (!order || order.length === 0) return [...things];
  const position = new Map(order.map((id, index) => [id, index]));
  const placed = things
    .filter((thing) => position.has(thing.id))
    .sort((a, b) => position.get(a.id)! - position.get(b.id)!);
  const missing = things.filter((thing) => !position.has(thing.id));
  return [...placed, ...missing];
}

/** Where a dragged thing lands: next to another one, or at the end. */
export type DropTarget = { before: string } | { after: string } | { end: true };

/**
 * Moves one id to its new place. Returns the same order when the target
 * isn't in it, or is the id itself.
 */
export function moveInOrder(ids: readonly string[], id: string, target: DropTarget): string[] {
  const rest = ids.filter((other) => other !== id);
  if (!ids.includes(id)) return [...ids];
  if ("end" in target) return [...rest, id];
  const targetId = "before" in target ? target.before : target.after;
  const index = rest.indexOf(targetId);
  if (index < 0) return [...ids];
  rest.splice("before" in target ? index : index + 1, 0, id);
  return rest;
}

/**
 * Where a thing landed, as the server needs it: before the thing that now
 * comes after it in its group, or after the one before it. `group` is the
 * ids of its group (such as its category) in their new order, with it among
 * them. A group with only it in it lands at the end.
 */
export function dropTargetIn(group: readonly string[], id: string): DropTarget {
  const index = group.indexOf(id);
  if (index >= 0 && index < group.length - 1) return { before: group[index + 1] };
  if (index > 0) return { after: group[index - 1] };
  return { end: true };
}

/** Checks a drop target sent to the server. Null when it isn't one. */
export function parseDropTarget(input: unknown): DropTarget | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  if (typeof value.before === "string") return { before: value.before };
  if (typeof value.after === "string") return { after: value.after };
  if (value.end === true) return { end: true };
  return null;
}
