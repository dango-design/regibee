---
paths:
  - "src/lib/reports*"
  - "src/lib/actions/reports.ts"
  - "src/components/report-dialog*"
  - "src/components/support/support-reports*"
  - "src/app/*/support/reports/**"
  - "mobile/src/components/report-sheet.tsx"
  - "e2e/reports.spec.ts"
  - "src/lib/content-filter*"
  - "src/lib/photo-filter*"
  - "e2e/content-filter.spec.ts"
  - "supabase/migrations/*_content_reports.sql"
  - "supabase/migrations/*_support_actions.sql"
---

# Reports

## Reports

- Anyone can report a profile, a comment on an invitation, an invitation or a list, signed in or out, on the website and in the phone app. The app stores ask for it (Google Play's user-generated content rules, Apple's 1.2). The words and rules are in `src/lib/reports.ts`, which the app shares, with tests.
- Few people need it, so it never draws the eye. A profile has a see-through "…" with no background at the top right of its band (`ProfileActionsMenu`, `src/components/report-dialog.tsx`), with Report, and Block for a signed-in viewer who hasn't blocked them. A comment has Report comment in its "…" menu, on everyone's comments but your own; hosts also keep Delete comment there. An invitation and a list have "Report" as plain gray text after Privacy in their footer (`ReportLink` in `PoweredByFooter`), left out for their hosts or managers. The app puts Report in a gray "…" in the header of the profile, list and invitation screens, and in each comment's menu (`ReportSheet`, `mobile/src/components/report-sheet.tsx`).
- On the website, a comment's Reply, "Add a reaction" and "…" show only while the pointer or the keyboard is on that comment, and always on a touch screen (`ON_HOVER` from `src/components/detail-row.tsx`). Use the same for an action that repeats on every row of a long list. The app has no hover, so they always show there.
- The form asks what's wrong (sexual or vulgar, harassment or hate, scam, something else) and takes an optional note. Under its title it says the person won't be told (`reportPrivacyLine`). After a profile report from someone signed in, the thank-you offers to block them.
- `sendReport` (`src/lib/actions/reports.ts`) checks the reporter can see what they report, the way its page does: a list that isn't private, any invitation by its link, and a comment only for a guest on their own link (not a request) or a host. One answer covers anything missing or hidden. Nobody can report themselves or their own list, invitation or comment. It's a guest call in the app (`src/lib/app-guest-calls.ts`).
- Each report is a row in `content_reports` (`20261220210042_content_reports.sql`), which only the server reads. It keeps a copy of what was reported as the reporter saw it (`copy`: the person's name, the title, the comment's words), since the thing can change or go. Its list, event and comment ids have no foreign keys, so the table adds no second route between those tables (see "Database changes" in CLAUDE.md). The accounts are references to `auth.users` that clear when the account is deleted.
- Then it emails `contact@regibee.com` (`reportReceivedHtml`), with the reporter's account address as reply-to when they were signed in. The reported person is never told, and nothing shows who reported them anywhere but the support pages.
- Limits: 10 a day per account, 5 a day per internet address while signed out, and 200 a day for everyone signed out together (`DAILY_REPORTS_*`). Past one, the form says to email instead. The address is kept only as a keyed hash (`reportAddressHash`), which the daily gift job clears after a day. The same job deletes reports after a year (`clearOldReports`). The privacy policy's "Reporting something" section says all of this, so change both together.
- The support team reads them at `/support/reports`, newest first, linked from the search page. Each row opens the support page of what was reported, which records the look; the list itself isn't recorded, like the search page. The page opens on the open reports, and the team marks each one handled, with an optional note (see "Support actions" in [support-view.md](support-view.md)). An account's support page lists the reports about it, and can suspend it.
- Not built yet: blocking someone doesn't hide their comments on an invitation.
