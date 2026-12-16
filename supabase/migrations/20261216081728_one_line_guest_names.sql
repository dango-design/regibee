-- Guest and group member names saved with a tab, a line break or a run of
-- spaces get one space between words, as the server now saves them
-- (cleanPersonName in src/lib/households.ts). A guest list pasted from
-- spreadsheet columns kept the tab between the first and last name, which
-- shows as a wide gap on the website and as no gap in the phone app.
--
-- Only names change. The triggers on these tables watch the email column, so
-- nothing else is set off. Safe to run before or after the code deploys, and
-- again: a second run changes nothing.

update public.event_guests
set name = btrim(regexp_replace(name, '\s+', ' ', 'g'))
where name <> btrim(regexp_replace(name, '\s+', ' ', 'g'))
  and btrim(regexp_replace(name, '\s+', ' ', 'g')) <> '';

update public.group_members
set name = btrim(regexp_replace(name, '\s+', ' ', 'g'))
where name <> btrim(regexp_replace(name, '\s+', ' ', 'g'))
  and btrim(regexp_replace(name, '\s+', ' ', 'g')) <> '';
