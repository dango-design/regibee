-- ============================================================================
-- An email address for each person a guest brings
-- ============================================================================
-- On the RSVP form, a guest lists the people they bring (event_guests.party,
-- 20261206101350_rsvp_party.sql). They can now give each of them an email
-- address too. Like a family person's own address (20261204213202), it gets a
-- copy of every email the guest gets (src/lib/rsvp-party.ts,
-- src/lib/family-emails.ts).
--
-- The addresses go in event_guest_emails, next to family people's. A family
-- person's member_id is their id in event_guests.members ("m2"). A person
-- brought gets "p" and their place in event_guests.party ("p0" is the first).
-- So the check on member_id now takes both. Everything else about the table
-- stays: one address per person on a guest, one per address on the event, the
-- triggers that refuse a guest's address, and the tracking columns.
--
-- Run this before deploying the code that uses it. It only widens a check, so
-- the live code keeps working.

alter table public.event_guest_emails
  drop constraint if exists event_guest_emails_member_id_check;

alter table public.event_guest_emails
  add constraint event_guest_emails_member_id_check check (member_id ~ '^[mp][0-9]{1,4}$');
