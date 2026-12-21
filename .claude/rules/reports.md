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
- Blocking someone hides their comments, replies and reactions on invitations, both ways, except from a host on their own event (see the comments in [event-rsvps.md](event-rsvps.md), `src/lib/comment-blocks.ts`).

## Filtering

- The app stores ask for a way to filter objectionable words and photos before they're posted (Apple's 1.2). Regibee refuses them when they're saved. Nothing is held for review or flagged to the support team: reports are how the team hears about what the filter misses.
- Both checks run on Regibee's own server, in the server actions, so they cover the website, the phone app (older builds too) and signed-out guests the same way. No other service sees the words or photos. The privacy policy's "Reporting something" section and the terms' "Automatic checks" say so, so change them with this.
- Words: `blockedWord` (`src/lib/content-filter.ts`) checks a list of slurs and hate terms, explicit sexual words, and the two strongest swear words. Milder swearing ("damn", "crap", "shit") is allowed. It sees through look-alike characters ("$lut", "p0rn"), repeated letters ("fuuuck") and spaced-out letters ("f.u.c.k"). Words that mean something fine on a gift list stay off the list, such as "sex" (a sex reveal), "boob" (Boob Design), "dick" (Moby Dick) and "hooker" (Hooker Furniture), and `ALLOWED` lets through phrases that hold a blocked word, such as "Spic and Span" and "Maine Coon". Add a word or an exception with a test in `src/lib/content-filter.test.ts`.
- The form says `Take out "<word>" and try again.`, naming the word as it was typed, so someone can fix it or tell us the filter got it wrong.
- What's checked: comments and replies, the message with an RSVP, a profile's public note, a list's title and description, gift fund titles and descriptions, item names and notes (in the add and edit dialogs and from the extension), suggestions, an invitation's title, message, gift note and place name, the note with a cancellation, and the subject and words of messages and emails to guests. Names aren't checked: real names such as "Dick" or "Hancock" would be refused. Neither are an item's details read from a store, a wishlist import or private things such as gift ideas, notes to the host and drafts.
- Text already saved goes through when it hasn't changed (`blockedWordsError`'s `before`, or `blockedWordsErrorUnlessSaved`, which reads the saved text only when a word is found), so an old word doesn't stop an unrelated edit.
- Photos: `refusedPhotoError` (`src/lib/photo-filter-server.ts`) scores a photo with nsfwjs's MobileNetV2Mid model on TensorFlow.js's WebAssembly backend, in about 20 ms. It refuses one when the Porn and Hentai scores add up to 0.8 or more (`photoRefused`, `src/lib/photo-filter.ts`). An item's photo that's a link, not an upload, needs 0.95 (`ITEM_LINK_REFUSE_AT`): these are store product photos, and in a test a nursing pillow and a high chair's buckle scored over 0.8. The Sexy score is ignored, so maternity, swimsuit and wedding photos get through. The model only knows nudity: it doesn't catch violence, hate symbols or words in a picture. The smaller and larger nsfwjs models scored the paper-craft scenes in `public/scenes` as porn, which is why it's the middle one.
- Checked: profile photos (`setProfilePhoto`), list photos (`updateRegistryPhoto`), invitation pictures (`setEventImage`, `updateEvent`) and item photos (`addRegistryItem`, `updateRegistryItem`). An upload is read from storage with the service role. A pasted link is fetched with the same address checks as autofill, except for the big stores' picture servers (`isStoreImage`), which aren't fetched. Pottery Barn's are on `pbimgs.com` and Pottery Barn Kids' on `pkimgs.com`. The extension's store pictures aren't checked. A photo that's already saved isn't checked again. GIFs are checked by their first frame.
- A refused upload is deleted from storage. The form says "That photo can't be used on Regibee. Choose a different one."
- If a photo can't be checked, such as a link that doesn't load or a model that doesn't start, it's saved anyway and the server logs a warning.
- TensorFlow.js and nsfwjs stay out of the bundle (`serverExternalPackages` in `next.config.ts`), and `outputFileTracingIncludes` adds the `.wasm` files and the model's weights to every function, since any page's server actions can save a photo. `outputFileTracingExcludes` leaves out the two models that aren't used.
- `e2e/content-filter.spec.ts` posts a comment with a blocked word and uploads `e2e/files/refused-photo.png`, colored noise made by nudging pixels until the model scores it as porn. It shows nothing. If the model changes, make a new one the same way.
