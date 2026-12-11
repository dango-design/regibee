// The order of an event's guest list, as its hosts drag it on the Guests tab.
//
// - The list's order is events.guest_order, a list of guest ids
//   (20261211070334_guest_order.sql). A family's people sit together in it,
//   and the family shows where its first person is.
// - The order of the people inside a family is each person's
//   household_position (src/lib/households.ts), the same order the family
//   card in a guest's details saves.
// - A sort on the table shows another order only while it's chosen.
//
// The website and the phone app share this file through @shared/*, so it
// only imports files with no imports of their own.

import { applyOrder, type DropTarget } from "./manual-order.ts";
import { byHousehold, familyOf, type HouseholdRow } from "./households.ts";

/** The most ids a guest order holds. The database checks the same number. */
export const MAX_GUEST_ORDER = 2000;

/**
 * The guests in the hosts' order, each family together at the place of its
 * first person. Guests missing from the order go after the rest, in the
 * order they came in.
 */
export function orderGuests<R extends HouseholdRow>(guests: readonly R[], order: readonly string[] | null | undefined): R[] {
  return byHousehold(applyOrder(guests, order)).flat();
}

/**
 * Moves a guest's whole family (or the guest alone) to land before or after
 * another guest's family. `guests` is the list in its current order. Returns
 * every guest's id in the new order, each family together. Returns the
 * current order when the target is in the same family or isn't on the list.
 */
export function moveFamilyInOrder<R extends HouseholdRow>(guests: readonly R[], guestId: string, target: DropTarget): string[] {
  const families = byHousehold(guests);
  const ids = () => families.flat().map((g) => g.id);
  const moving = families.findIndex((family) => family.some((g) => g.id === guestId));
  if (moving < 0) return ids();
  if ("end" in target) {
    const [family] = families.splice(moving, 1);
    families.push(family);
    return ids();
  }
  const targetId = "before" in target ? target.before : target.after;
  const landing = families.findIndex((family) => family.some((g) => g.id === targetId));
  if (landing < 0 || landing === moving) return ids();
  const [family] = families.splice(moving, 1);
  const index = families.findIndex((f) => f.some((g) => g.id === targetId));
  families.splice("before" in target ? index : index + 1, 0, family);
  return ids();
}

/**
 * A family's people in the order after one of them moves, as updateFamily
 * saves it. `all` is every guest on the event. Null when the target isn't in
 * the same family.
 */
export function moveInFamily<R extends HouseholdRow>(all: readonly R[], guestId: string, target: DropTarget): string[] | null {
  const guest = all.find((g) => g.id === guestId);
  if (!guest) return null;
  const ids = familyOf(guest, all).map((g) => g.id);
  if ("end" in target) return [...ids.filter((id) => id !== guestId), guestId];
  const targetId = "before" in target ? target.before : target.after;
  if (targetId === guestId || !ids.includes(targetId)) return null;
  const rest = ids.filter((id) => id !== guestId);
  const index = rest.indexOf(targetId);
  rest.splice("before" in target ? index : index + 1, 0, guestId);
  return rest;
}

/**
 * The guests as the page shows them while a move saves: in `order`, and
 * with the people in `positions` at their new places in their families.
 */
export function withLocalOrder<R extends HouseholdRow>(
  guests: readonly R[],
  order: readonly string[] | null,
  positions: Readonly<Record<string, number>> | null,
): R[] {
  const placed = positions
    ? guests.map((g) => (g.id in positions ? { ...g, household_position: positions[g.id] } : g))
    : [...guests];
  return order ? orderGuests(placed, order) : placed;
}
