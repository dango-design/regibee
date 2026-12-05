-- ============================================================================
-- Who the guest list shows, and what the comments show
-- ============================================================================
-- The rules are in src/lib/event-guest-list.ts.
--
-- 1. events.guest_list_shows: which answers "Who's coming" lists, while
--    show_guest_list is on. 'going', 'going_maybe' (the default, and what the
--    guest list showed before this) or 'all', which adds the guests who can't
--    go.
--
-- 2. events.guest_list_after_rsvp: true shows the names to a guest only once
--    they've answered. False (the default, and what happened before this)
--    shows them as soon as the guest opens their own link.
--
-- 3. events.feed_rsvps: the comments also show a short line when guests
--    answer ("Maya and Leo are going"), for the answers the guest list
--    shows. Only while the guest list is on and the viewer may see it.
--
-- 4. events.feed_times: the comments show when each one was posted. Hosts
--    who invite people in waves can turn this off. The server then sends no
--    times at all.
--
-- 5. event_comments.rsvp_status: the answer a guest gave when they posted the
--    comment with their RSVP ("Share a public message"). Null for a comment
--    posted on its own.
--
-- Every column has a default, so older code that doesn't send them keeps
-- working. Nothing is taken away, so this can run before or after the code.

alter table public.events
  add column if not exists guest_list_shows text not null default 'going_maybe'
    check (guest_list_shows in ('going', 'going_maybe', 'all')),
  add column if not exists guest_list_after_rsvp boolean not null default false,
  add column if not exists feed_rsvps boolean not null default true,
  add column if not exists feed_times boolean not null default true;

alter table public.event_comments
  add column if not exists rsvp_status text
    check (rsvp_status is null or rsvp_status in ('yes', 'maybe', 'no'));
