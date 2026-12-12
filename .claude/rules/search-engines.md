---
paths:
  - "src/app/sitemap.ts"
  - "src/app/robots.ts"
  - "src/app/api/*-card/**"
  - "src/lib/share-card-server.tsx"
  - "src/lib/share-links-server.ts"
  - "next.config.ts"
  - "src/app/**/page.tsx"
  - "src/app/**/layout.tsx"
  - "src/lib/occasion-pages*"
  - "src/lib/page-titles-server.ts"
  - "src/lib/site-origin.ts"
  - "src/components/occasion-landing*"
  - "src/components/landing-page*"
  - "src/components/site-footer*"
  - "e2e/page-titles*"
---

# Search engines

## Search engines

- Google lists the pages in `src/app/sitemap.ts` and stays out of the paths in `src/app/robots.ts`. Both build addresses from `SITE_ORIGIN` (`src/lib/site-origin.ts`), the www address that regibee.com redirects to.
- The occasion pages (`/baby-registry`, `/wishlist`, `/invitations`, `/gift-exchange`) are for people who don't know Regibee yet. Their words are in `src/lib/occasion-pages.ts`, and the home page and the footer link all of them. Every feature they list must work today, so check the code before adding one. Add the extension and the phone app once their store listings are public.
- The root layout adds " | Regibee" to every page's title (`title.template` in `src/app/layout.tsx`), so a page sets only its own name: "Gift lists", not "Gift lists | Regibee". Use `{ absolute: "…" }` for a title that already names Regibee. A signed-in page about one list, event or group names it in the tab, through `src/lib/page-titles-server.ts`, which checks access the way the page does. Support pages name only the kind of thing ("List · Support"), since a support page must record the look in `support_views` before it shows anyone's data.
- Every public page sets its own title and description. Without them, Google writes its own from the page's text: before this, the demo dashboard showed in search as "This is a demo dashboard". A client component can't set a title, so a small `layout.tsx` or a server `page.tsx` beside it does.
- The demo's layout keeps its pages out of search (`noindex`). Only `/demo` and `/demo/dashboard`, which the home page links, ask to be indexed.
- Don't block `/r`, `/e` or `/u` in robots.txt. A list, event or profile that shouldn't be in search says so on its own page, and a crawler blocked by robots.txt never reads that.
- A new public page that describes Regibee goes in the sitemap.

## Link previews

- When someone sends a Regibee link in iMessage, Slack or a similar app, the app shows the page's `openGraph` title and picture. Invitations, lists and profiles each have their own picture, drawn on the server: `src/app/api/event-card`, `list-card` and `profile-card`, all through `cardResponse` (`src/lib/share-card-server.tsx`). Their addresses come from `src/lib/share-links-server.ts`. An invitation or an item's link with a photo uses the photo.
- A picture shows only what anyone with the page's link sees. A list's never names its owner, since a list that isn't on their profile doesn't name them on its page. Its address holds a code made from the list's link (`listCardKey`), so it stops working when the list gets a new link, and a private list's answers 404.
- A group gift's preview is the same for every group gift (`src/app/api/group-gift-card`) and says nothing about the gift or who it's for: they could see the message it's in. Keep it that way.
- A picture route needs two more lines: its fonts in `outputFileTracingIncludes` (`next.config.ts`), and its path in the `allow` list in `src/app/robots.ts`, since some apps' preview robots follow that file and `/api/` is closed.
- The renderer reads only JPEG and PNG photos, and `cardPhoto` fetches only from our own storage.
