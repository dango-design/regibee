---
paths:
  - "src/lib/gift-ideas*"
  - "src/lib/actions/gift-ideas.ts"
  - "src/components/gift-idea*"
  - "src/components/saved-*"
  - "src/components/idea-person*"
  - "src/app/*/dashboard/*/saved/**"
  - "src/app/*/share/**"
  - "src/app/api/extension/ideas/**"
  - "extension/src/popup/**"
  - "src/lib/saved-items*"
  - "src/lib/actions/saved.ts"
  - "mobile/src/app/idea*"
  - "mobile/src/app/share*"
  - "mobile/src/app/add*"
  - "mobile/src/app/*tabs*/saved/**"
  - "mobile/src/components/item-editor*"
  - "mobile/src/lib/saved-data.ts"
  - "mobile/src/components/idea-person*"
  - "mobile/src/components/saved-ideas-link*"
  - "e2e/gift-ideas*"
  - "extension/test/gift-idea*"
---

# Gift ideas

## Gift ideas

- A gift idea (`gift_ideas`) is something an owner might give someone else, like their mom, and the point is that she never finds out. Only the account that saved it can read it through the API.
- Never show a gift idea, or that one exists, to anyone but its owner: not on a list, a profile, an event, in an email, to co-managers or in analytics. The owner's own birthday email is the one email that mentions them (see "Reminders"). Don't put gift ideas on a registry or give them a link. The support pages are the one exception (see [support-view.md](support-view.md)).
- The table has access rules for the signed-in owner, so the website, the extension and the phone app can read and write it as that user. Prefer that over the service-role client. Checks and grouping are in `src/lib/gift-ideas.ts`, which has no imports.
- Wherever someone picks a list to add a product to, offer Gift ideas too, after their registries: the extension's "Add to" picker, the phone app's "Add to" row (`onChooseGiftIdea` in `mobile/src/components/item-editor.tsx`, which opens `mobile/src/app/idea.tsx` with the link), and the website's share page. Someone with no registry can still save a gift idea.

## Reminders

- The owner can say which account a name stands for, such as "Mom" is Linda Chen, among the people they follow who approved it. The picker is under each person's name in Gift ideas (`IdeaPersonSelect` on the website, `IdeaPerson` in the app). The person isn't told.
- The owner then sees "You saved 2 gift ideas for Mom" where Linda's occasions come up: her birthday on Home and Friends, the birthday email, her profile, and an invitation for her. It opens Gift ideas. It's `SavedIdeasLink` on the website and in the app. On Friends it shows once: beside the feed on a wide screen, and in the feed on a narrow one.
- It says how many ideas and the owner's own name for the person, never what an idea is. In the email it's in the body only, not in the subject or the preview line, since those show on a lock screen.
- An invitation is for the owners of the lists it links, but only when it may show their name anyway, and not when the list is kept for a child. With no list, it's for the people its "Hosted by" line links to. A cancelled or past event shows none.
- A child's birthday never shows it: the link is to the parent's account.
- Ideas marked as bought don't count. The link stops counting while the owner doesn't follow the person, and goes when no idea has the name any more (`dropUnusedLinks`).
- The links are in `gift_idea_people` (`20261222084316_gift_idea_people.sql`). A row says that ideas exist for someone, so nobody can read the table with the anon key, not even its owner. Only the server reads it, in `src/lib/gift-idea-people-server.ts`, always for the signed-in owner or, in the birthday job, for the account the email goes to.
- Any new place that shows the reminder must take it from `savedIdeasFor(viewerId)` and put it only in that viewer's own answer. Never cache it with a page other people get. `e2e/gift-idea-reminders.spec.ts` checks that the person and a visitor get no sign of it.
- Linking sends nothing to PostHog. `SavedIdeasLink` carries `ph-no-capture`, and so does the picker's list, which opens outside the page.
