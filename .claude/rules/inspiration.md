---
paths:
  - "src/lib/inspiration*"
  - "src/lib/actions/inspirations.ts"
  - "src/components/inspiration*"
  - "src/components/saved-views.tsx"
  - "src/components/share-picker*"
  - "src/app/*/dashboard/*/saved/**"
  - "src/app/*/share/**"
  - "mobile/src/app/inspiration*"
  - "mobile/src/app/share*"
  - "mobile/src/app/*/saved/**"
  - "mobile/src/components/save-to-inspiration*"
  - "mobile/src/lib/saved-data.ts"
  - "e2e/inspiration.spec.ts"
---

# Inspiration

- Inspiration is what someone saves to come back to: a reel, a TikTok, any other link, or only a note. It's often a look and not a product, so nothing about it asks for one. It's the Saved tab's second view, on the website (`/dashboard/saved/inspiration`) and in the app.
- Only its owner sees it. Never show a save, or that one exists, on a list, a profile, Home, an email, a push or a support page. The `inspirations` table's access rules let an owner read and change only their own rows, and give the anon role nothing.
- PostHog gets `inspiration_saved` with no properties. The page and the app's screens are on the list that sends nothing (`src/lib/analytics-urls.ts`), and the page has `ph-no-capture`.
- "Add to a wishlist" opens an empty add form. Only the product goes on the list. Don't fill in the video's link or the note: guests would see them.
- Regibee never opens a saved link, on the server or in the browser, and shows no picture or poster's name from it. Meta doesn't allow scripts to read instagram.com outside its API, and its embed API gives posts only for showing them. TikTok's terms haven't been read for this. Check both before adding a picture, a title or a player.
- A link is saved once per person. `saveInspiration` answers with the first save and `already: true` for a second one. `cleanInspirationLink` drops tracking from the address first, so the same reel shared twice matches.
- `isSocialPost` (`src/lib/inspiration.ts`) decides which links are posts. In the app, sharing one saves it right away and then offers a note (`mobile/src/components/save-to-inspiration.tsx`). Any other link still opens the add form, with Inspiration as a choice under "Add to". On the website, `/share` puts Inspiration first for a post and last for anything else.
- Names come from `inspirationName`: what the owner typed, or "Instagram post" and the like, or "Note" for a save with no link.
