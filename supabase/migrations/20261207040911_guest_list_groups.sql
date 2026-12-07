-- ============================================================================
-- Who the guest list shows: any mix of groups
-- ============================================================================
-- The rules are in src/lib/event-guest-list.ts.
--
-- events.guest_list_groups: the groups "Who's coming" lists, while
-- show_guest_list is on. Any of 'yes' (going), 'maybe', 'no' (can't go) and
-- 'invited' (guests who have the invitation and haven't replied), at least
-- one. It replaces the single choice in guest_list_shows.
--
-- Existing events keep null, which means "use guest_list_shows", so nothing
-- they show changes. New events get going, maybe and invited.
--
-- guest_list_shows stays. Older app builds read and send it, and the server
-- keeps it set to the nearest single choice whenever it saves the groups.
--
-- Run this before merging: the website's event form sends the groups.

alter table public.events
  add column if not exists guest_list_groups text[]
    check (
      guest_list_groups is null
      or (
        cardinality(guest_list_groups) > 0
        and guest_list_groups <@ array['yes', 'maybe', 'no', 'invited']::text[]
      )
    );

-- Set the default after adding the column, so existing rows stay null.
alter table public.events
  alter column guest_list_groups set default array['yes', 'maybe', 'invited']::text[];
