# Fonts for the invitation picture in emails

The invitation picture at the top of a host's emails
(`src/app/api/event-card/[file]/route.tsx`) is drawn on the server with
`next/og`. It can't read `.woff2`, so these are `.ttf` copies of the latin and
latin-ext files in the folders beside this one, each set to the one weight the
invitation's name uses (700, or 600 for Fredoka; `body` is Geist at 500 for
"Hosted by" and the date). The names match the title font ids in
`src/lib/event-design.ts`, and `modern` is Bricolage Grotesque.

Each font keeps its license, in its own folder (`OFL.txt`, or `LICENSE.txt`
for Special Elite).

To make them again after `npm run fonts:update`, with Python and
`pip install fonttools brotli`:

```python
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

font = TTFont("src/assets/fonts/playfair-display/latin.woff2")
font = instancer.instantiateVariableFont(font, {"wght": 700})
font.flavor = None
font.save("src/assets/fonts/card/classic-latin.ttf")
```

The others: `script` is Dancing Script at 700, `playful` Fredoka at 600,
`typewriter` Special Elite, `elegant` Cormorant Garamond at 700, `poster`
Bebas Neue, `handwritten` Caveat at 700, `modern` Bricolage Grotesque at 700
with `opsz` 96, and `body` Geist at 500.
