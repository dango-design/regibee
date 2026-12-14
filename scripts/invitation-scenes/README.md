# Invitation scenes

This draws the illustrated scenes a host can put behind their invitation (`src/lib/event-scenes.ts`). Everything in them is drawn by code, so there's no stock art and nothing to license. The pictures are drawn once, on a developer's computer, and saved in `public/scenes`. The website and the phone app only show the saved files.

```bash
npm run scenes                  # draws them all
npm run scenes painted-winter   # draws the ones named
```

It opens `page.html` in Playwright's Chromium, draws each scene on a canvas, and saves:

| File | What it is |
| --- | --- |
| `<scene>-wide.webp` | 1920 x 1200, for windows wider than they're tall, and the picture on top of emails |
| `<scene>-tall.webp` | 860 x 1500, for phones. It has its own layout, not a slice of the wide one |
| `<scene>-small.webp` | 640 x 400, for the designer |
| `<scene>-<shape>-float-<n>.webp` | Something that floats, such as a hot-air balloon or a fish, cut out on its own so the page can move it |
| `src/lib/event-scene-parts.ts` | Where each picture's lights and floating things are |

## The files

- `core.js`: random numbers from a seed, noise, color, brush dabs and glows. The same seed gives the same picture every time.
- `painted.js` and `painted-scenes.js`: the painted style. Thousands of dabs, then a filter that makes them look like brushwork.
- `paper.js`: the cut paper style, and its scenes. Every shape is its own sheet with a shadow, a paper texture and a light edge.
- `print.js`: the storybook print style, and its scenes. Flat shapes, shaded with grain.
- `baby-scenes.js`: the baby shower scenes in all three styles, and the animals.
- `party-scenes.js`: scenes for birthdays, weddings and other parties in all three styles, and more animals.
- `gathering-scenes.js`: scenes for get-togethers in all three styles: sports, games, food, movies and the like, and the balls, drinks, books and furniture in them.

Positions are fractions of the picture's width and height (`W`, `H`). `u` is a unit that keeps details the same size in both layouts, and `port` is true for the tall one.

## Adding a scene

1. Draw it in the file for its style, and add its name to `SCENES` in `draw.mjs`. Keep the top middle calm, since the name sits there, and put the things worth seeing at the sides and the bottom. On a phone, a list's name is in the top fifth of the picture and an invitation's is about a third of the way down, so check both. Sections cover the bottom middle.
2. Draw anything that should float with `floating` (in `page.html`). It lands on top of the whole picture, so nothing in the picture can cover it.
3. Run `npm run scenes <style>-<name>` and look at both pictures.
4. Add it to `EVENT_SCENES` in `src/lib/event-scenes.ts`: its label, the events it suits, whether words on it are light or dark, and what moves over it. Give it an accent in `STYLE_ACCENTS` in `src/lib/event-design.ts`.

When you draw a scene again that's already live, raise `PICTURES_VERSION` in `src/lib/event-scenes.ts`. Browsers and the app keep each picture for a year.
