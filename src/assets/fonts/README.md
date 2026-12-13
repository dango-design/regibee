# Fonts

The site's fonts are kept here, so building the site or Storybook never downloads them from Google. The site used to load them with `next/font/google`, which downloads each font while it compiles a page. Now and then Turbopack failed on what Google sent back ("next/font/google queries have exactly one entry"), and every page that used the font broke (issue #441).

| Folder | Font | Used for |
| --- | --- | --- |
| `geist/` | Geist | Body text and controls |
| `geist-mono/` | Geist Mono | The invite link on registry settings |
| `bricolage-grotesque/` | Bricolage Grotesque | Headings and the wordmark |
| `playfair-display/`, `dancing-script/`, `fredoka/`, `special-elite/` | | The fonts a host can pick for an invitation's name |

The pictures apps show for a link (`src/app/opengraph-image.tsx` and the routes in `src/app/api/*-card`) can't read `.woff2`, so they use the `.ttf` copies in `card/`.

## How they load

Each folder holds the files Google Fonts serves for that font, one per alphabet (`latin.woff2`, `latin-ext.woff2`, `cyrillic.woff2` and so on), and the font's licence.

`src/app/site-font-faces.ts` and `src/app/invitation-font-faces.ts` load them with `next/font/local`, one call per file, each with Google's `unicode-range`. A browser downloads only the files a page's text needs, as it did with Google: most pages only need `latin.woff2`. Only the latin call has a fallback font sized to match (Arial, or Times New Roman for Playfair Display), and it comes last in the font's font-family list.

`src/app/fonts.ts` and `src/app/invitation-fonts.ts` use those two files. Storybook serves this folder at `src/assets/fonts` (`staticDirs` in `.storybook/main.ts`), because its `next/font/local` links each file at its path in the repository.

## Changing a font

Don't edit the two `*-font-faces.ts` files by hand. Change the list in `update.mjs`, then run:

```bash
npm run fonts:update
```

It asks Google for the CSS that `next/font/google` would ask for, with Next.js's own code, downloads every file it names, and writes both files again. Then check the Story screenshots check on the pull request. A new font version can change how text looks.

## Licences

Every font here is under the SIL Open Font License, except Special Elite, which is under the Apache License 2.0. Each folder has its licence, from Google's own repository of the fonts it serves.
