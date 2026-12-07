-- Who the invitation's "Hosted by" line names, as a list in the order it
-- reads. Each person is an account that hosts the event (its owner or a
-- co-host, by user_id, with whether their name links to their profile), or
-- just a name, for someone helping host who doesn't manage the event on
-- Regibee. src/lib/shown-hosts.ts reads it and skips anything it doesn't
-- know, so the entries aren't checked here.
--
-- events.hosted_by stays, and the server writes the line into it as text on
-- every save, so emails and older app builds keep showing it. Null here
-- means an event from before the list, whose line is hosted_by alone.
--
-- Like the rest of events, only the server reads it: the event tables have
-- no access rules for the API roles.
--
-- Run it before merging the pull request that uses it. It only adds a
-- column, so the live code keeps working before the new code is deployed.

alter table public.events
  add column if not exists hosts_shown jsonb
    constraint events_hosts_shown_check check (jsonb_typeof(hosts_shown) = 'array' and pg_column_size(hosts_shown) <= 4000);
