-- ============================================================================
-- The order of the guests on an event's guest list
-- ============================================================================
-- events.guest_order is the event's guests in the order its hosts put them,
-- by dragging on the Guests tab. It's a list of event_guests ids. A family's
-- people sit next to each other in it, and the family shows where its first
-- person is. The order of the people inside a family is still
-- event_guests.household_position (20261209064220_family_name_and_order.sql).
--
-- A sort on the guest list (by name, RSVP and so on) shows another order only
-- while it's chosen. With no sort, the list shows this order again.
--
-- A guest missing from the order, like a new one, goes after the ones in it,
-- oldest first, as every guest did before. An id for a guest who was removed
-- is skipped when the list is shown (applyOrder in src/lib/manual-order.ts).
--
-- Only hosts see it. The invitation's loader picks the event's columns one by
-- one (invitationEvent in src/lib/invitation-page.ts), so it never reaches
-- guests. The server writes it with the service-role client after checking
-- that the person can edit the event (moveGuestInList in
-- src/lib/actions/events.ts).
--
-- It only adds a column, so the code that's deployed now keeps working. Run
-- it BEFORE deploying the code that reads it.

alter table public.events
  add column if not exists guest_order uuid[]
    constraint events_guest_order_length check (cardinality(guest_order) <= 2000);
