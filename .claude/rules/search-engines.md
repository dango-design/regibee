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
  - "src/components/landing-*"
  - "src/components/product-shots*"
  - "src/components/site-footer*"
  - "e2e/page-titles*"
---

# Search engines

## Search engines

- Google lists the pages in `src/app/sitemap.ts` and stays out of the paths in `src/app/robots.ts`. Both build addresses from `SITE_ORIGIN` (`src/lib/site-origin.ts`), the www address that regibee.com redirects to.
- The occasion pages (`/baby-registry`, `/wishlist`, `/invitations`, `/gift-exchange`) are for people who don't know Regibee yet. Their words are in `src/lib/occasion-pages.ts`, their pictures are in `PICTURES` in `src/components/occasion-landing.tsx`, and the home page and the footer link all of them. Every feature they list must work today, so check the code before adding one. Add the extension and the phone app once their store listings are public. Each page is about one half of a celebration, the gifts or the event, so its `together` section shows the other half. In a headline, the marker stroke goes under the words that name the page, such as "Wishlists". Write headings that say what the page does, not taglines: "without the hat" was removed from the gift exchange page for that.
- The home page's hero (`src/components/landing-hero.tsx`) lets someone pick what they're celebrating, and changes the headline, three pictures, the buttons and the example. Its occasions are in `OCCASIONS` there, with the same rule: name only what works today. The server draws the first one, so that's the headline a search engine reads. The area for the pictures has a set height that fits the tallest set, so picking another occasion moves nothing below. Check that when you add or change one. Each pick also sends the character along the dotted path. The pictures are in `src/components/product-shots.tsx`, drawn from the same bands, patterns and fonts as the real pages.
- The home page and the occasion pages share their look through two files. `src/components/landing-stage.tsx` has the overlapping pictures and the dotted path. `src/components/landing-decor.tsx` has the character on the path (`FLYER`, the panda for now), the shading, the hearts and stars, the marker stroke under a headline, the closing section and the motion. Change them there, then look at all five pages. The sign-in pages (`AuthPage`, `src/components/auth-page.tsx`) and the demo dashboard's guide (`DemoTour`) use `landing-decor.tsx` too, so look at those after changing it.
  - There are two ways to lay out the three pictures. `TALL_MIDDLE` suits a gift list, which is tall, between two shorter pictures. `LOW_MIDDLE` suits three of about the same height. Their heights are set by hand, so a taller picture gets cut off at the bottom of the section. The middle picture covers the inner edge of the other two.
  - All motion stops for people who ask for less. A story of a page that moves needs `chromatic: { prefersReducedMotion: "reduce" }`.
  - These sections hide what runs past their edges, so a page that's too wide doesn't scroll sideways. Measure whether each heading, line and button fits the window, from 320px to 1280px wide, and whether a heart or star covers the headline. A long headline needs `<HeadlineStickers longHeadline />`.
- The root layout adds " | Regibee" to every page's title (`title.template` in `src/app/layout.tsx`), so a page sets only its own name: "Gift lists", not "Gift lists | Regibee". Use `{ absolute: "…" }` for a title that already names Regibee. A signed-in page about one list, event or group names it in the tab, through `src/lib/page-titles-server.ts`, which checks access the way the page does. Support pages name only the kind of thing ("List · Support"), since a support page must record the look in `support_views` before it shows anyone's data.
- Every public page sets its own title and description. Without them, Google writes its own from the page's text: before this, the demo dashboard showed in search as "This is a demo dashboard". A client component can't set a title, so a small `layout.tsx` or a server `page.tsx` beside it does.
- The demo's layout keeps its pages out of search (`noindex`). Only `/demo` and `/demo/dashboard`, which the home page links, ask to be indexed.
- Don't block `/r`, `/e` or `/u` in robots.txt. A list, event or profile that shouldn't be in search says so on its own page, and a crawler blocked by robots.txt never reads that.
- A new public page that describes Regibee goes in the sitemap.

## Link previews

- When someone sends a Regibee link in iMessage, Slack or a similar app, the app shows the page's `openGraph` title and picture. Invitations, lists and profiles each have their own picture, drawn on the server: `src/app/api/event-card`, `list-card` and `profile-card`, all through `cardResponse` (`src/lib/share-card-server.tsx`). An invitation or a list on a scene with no card is drawn by `sceneCardResponse` (`src/lib/scene-card-server.tsx`) instead, and its route needs the wide scenes in `outputFileTracingIncludes` too. Their addresses come from `src/lib/share-links-server.ts`. Apps keep a picture by its address, which changes only with the design. So when a pattern's drawing changes, add the pattern to `PATTERN_REDRAWN` there, or the old pictures stay. An invitation or an item's link with a photo uses the photo.
- The site's own picture is `src/app/opengraph-image.tsx`. Its headline, "Gift lists and invitations for every celebration", is also the home page's tab title (`src/app/layout.tsx`), and it's on the log-in page, the app's sign-in screen and in `src/app/manifest.ts`. Change them together.
- A picture shows only what anyone with the page's link sees. A list's never names its owner, since a list that isn't on their profile doesn't name them on its page. Its address holds a code made from the list's link (`listCardKey`), so it stops working when the list gets a new link, and a private list's answers 404.
- A group gift's preview is the same for every group gift (`src/app/api/group-gift-card`) and says nothing about the gift or who it's for: they could see the message it's in. Keep it that way.
- A picture route needs two more lines: its fonts in `outputFileTracingIncludes` (`next.config.ts`), and its path in the `allow` list in `src/app/robots.ts`, since some apps' preview robots follow that file and `/api/` is closed.
- The renderer reads only JPEG and PNG photos, and `cardPhoto` fetches only from our own storage.
