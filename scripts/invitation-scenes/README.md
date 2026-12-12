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
| `<scene>-<shape>-float-<n>.webp` | A hot-air balloon cut out on its own, so the page can float it |
| `src/lib/event-scene-parts.ts` | Where each picture's lights and balloons are |

## The files

- `core.js`: random numbers from a seed, noise, color, brush dabs and glows. The same seed gives the same picture every time.
- `painted.js` and `painted-scenes.js`: the painted style. Thousands of dabs, then a filter that makes them look like brushwork.
- `paper.js`: the cut paper style, and its scenes. Every shape is its own sheet with a shadow, a paper texture and a light edge.
- `print.js`: the storybook print style, and its scenes. Flat shapes, shaded with grain.
- `baby-scenes.js`: the baby shower scenes in all three styles, and the animals.

Positions are fractions of the picture's width and height (`W`, `H`). `u` is a unit that keeps details the same size in both layouts, and `port` is true for the tall one.

## Adding a scene

1. Draw it in the file for its style, and add its name to `SCENES` in `draw.mjs`. Keep the top middle calm, since the event's name sits there, and put the things worth seeing at the sides and the bottom.
2. Run `npm run scenes <style>-<name>` and look at both pictures.
3. Add it to `EVENT_SCENES` in `src/lib/event-scenes.ts`: its label, the events it suits, whether words on it are light or dark, and what moves over it.

When you draw a scene again that's already live, raise `PICTURES_VERSION` in `src/lib/event-scenes.ts`. Browsers and the app keep each picture for a year.
