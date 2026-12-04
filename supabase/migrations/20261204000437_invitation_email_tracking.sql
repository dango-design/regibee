-- ============================================================================
-- Tracking invitation emails: delivered, bounced and opened
-- ============================================================================
-- What this adds, on event_guests:
--
-- 1. email_delivered_at: when the guest's mail server accepted their latest
--    invitation or reminder. Resend tells us through its webhook
--    (/api/webhooks/resend).
--
-- 2. email_bounced_at: when their latest invitation or reminder bounced, or
--    Resend wouldn't send it. Set by the same webhook. Sending again clears
--    it, and so does a host changing the guest's email address.
--
-- 3. email_opened_at: the first time their email app loaded the 1x1 image
--    in an invitation or reminder (/api/email/open/<guest id>.gif). Some
--    email apps, Apple Mail above all, load every image as soon as the email
--    arrives, so this can be set before the guest reads it.
--
-- src/lib/guest-opens.ts reads all three. Only hosts see them, on their
-- guest list. Like the rest of event_guests, RLS is on with no policies for
-- the API roles, so only the server reads or writes them.
--
-- Run this before deploying the code that uses it. It only adds columns, so
-- the live code keeps working.

begin;

alter table public.event_guests
  add column if not exists email_delivered_at timestamptz,
  add column if not exists email_bounced_at   timestamptz,
  add column if not exists email_opened_at    timestamptz;

commit;
