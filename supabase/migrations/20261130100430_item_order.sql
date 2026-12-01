-- ============================================================================
-- The order of the items on a list
-- ============================================================================
-- registries.item_order is the list's items in the order its managers put
-- them, by dragging on the list's page. It's a list of registry_items ids,
-- and holds the items placed on the list from the owner's other lists too
-- (registry_item_placements), so one order covers everything the list shows.
--
-- Everyone sees the same order: the managers on their page, and guests when
-- the guest page's sort is "Default". Another sort, like price, overrides it
-- only while it's chosen. Category sections show their items in this order.
--
-- An item missing from the order, like a new one, goes after the ones in it,
-- oldest first, as every item did before. An id for an item that was deleted
-- or taken off the list is skipped when the items are shown
-- (src/lib/manual-order.ts, used by src/lib/list-items.ts).
--
-- The server writes it with the service-role client after checking that the
-- person manages the list (moveListItem in src/lib/actions/item-order.ts).
--
-- It only adds a column, so the code that's deployed now keeps working. Run
-- it BEFORE deploying the code that reads it.

alter table public.registries
  add column if not exists item_order uuid[]
    constraint registries_item_order_length check (cardinality(item_order) <= 2000);
