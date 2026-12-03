// Made by `npm run fonts:update` (src/assets/fonts/update.mjs). Don't edit it by hand.
// The fonts a host can pick for an invitation's name and its other words. src/app/invitation-fonts.ts uses them.
//
// Each call loads one of Google's files for a font, with Google's
// unicode-range, so a page downloads only the files its text needs. A
// font's fontFamily lists them all, latin last.

import localFont from "next/font/local";

const playfairDisplayCyrillic = localFont({
  src: [
    { path: "../assets/fonts/playfair-display/cyrillic.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/playfair-display/cyrillic.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/playfair-display/cyrillic.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116" }],
});

const playfairDisplayLatinExt = localFont({
  src: [
    { path: "../assets/fonts/playfair-display/latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/playfair-display/latin-ext.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/playfair-display/latin-ext.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const playfairDisplayVietnamese = localFont({
  src: [
    { path: "../assets/fonts/playfair-display/vietnamese.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/playfair-display/vietnamese.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/playfair-display/vietnamese.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});

const playfairDisplayLatin = localFont({
  src: [
    { path: "../assets/fonts/playfair-display/latin.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/playfair-display/latin.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/playfair-display/latin.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const dancingScriptLatinExt = localFont({
  src: [
    { path: "../assets/fonts/dancing-script/latin-ext.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/dancing-script/latin-ext.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const dancingScriptVietnamese = localFont({
  src: [
    { path: "../assets/fonts/dancing-script/vietnamese.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/dancing-script/vietnamese.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});

const dancingScriptLatin = localFont({
  src: [
    { path: "../assets/fonts/dancing-script/latin.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/dancing-script/latin.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const fredokaHebrew = localFont({
  src: [
    { path: "../assets/fonts/fredoka/hebrew.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/fredoka/hebrew.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F" }],
});

const fredokaLatinExt = localFont({
  src: [
    { path: "../assets/fonts/fredoka/latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/fredoka/latin-ext.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const fredokaLatin = localFont({
  src: [
    { path: "../assets/fonts/fredoka/latin.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/fredoka/latin.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const specialEliteLatinExt = localFont({
  src: [
    { path: "../assets/fonts/special-elite/latin-ext.woff2", weight: "400", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const specialEliteLatin = localFont({
  src: [
    { path: "../assets/fonts/special-elite/latin.woff2", weight: "400", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

/** Playfair Display. */
export const playfairDisplay = {
  fontFamily: [playfairDisplayCyrillic, playfairDisplayLatinExt, playfairDisplayVietnamese, playfairDisplayLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};

/** Dancing Script. */
export const dancingScript = {
  fontFamily: [dancingScriptLatinExt, dancingScriptVietnamese, dancingScriptLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};

/** Fredoka. */
export const fredoka = {
  fontFamily: [fredokaHebrew, fredokaLatinExt, fredokaLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};

/** Special Elite. */
export const specialElite = {
  fontFamily: [specialEliteLatinExt, specialEliteLatin].map((font) => font.style.fontFamily).join(", "),
  fontWeight: 400,
  fontStyle: "normal",
};
