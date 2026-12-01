// Made by `npm run fonts:update` (src/assets/fonts/update.mjs). Don't edit it by hand.
// The site's own fonts. src/app/fonts.ts uses them.
//
// Each call loads one of Google's files for a font, with Google's
// unicode-range, so a page downloads only the files its text needs. A
// font's fontFamily lists them all, latin last.

import localFont from "next/font/local";

const geistSansCyrillic = localFont({
  src: [
    { path: "../assets/fonts/geist/cyrillic.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116" }],
});

const geistSansCyrillicExt = localFont({
  src: [
    { path: "../assets/fonts/geist/cyrillic-ext.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" }],
});

const geistSansLatinExt = localFont({
  src: [
    { path: "../assets/fonts/geist/latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const geistSansVietnamese = localFont({
  src: [
    { path: "../assets/fonts/geist/vietnamese.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});

const geistSansLatin = localFont({
  src: [
    { path: "../assets/fonts/geist/latin.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const geistMonoCyrillic = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/cyrillic.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116" }],
});

const geistMonoCyrillicExt = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/cyrillic-ext.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" }],
});

const geistMonoLatinExt = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const geistMonoSymbols2 = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/symbols2.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+2000-2001, U+2004-2008, U+200A, U+23B8-23BD, U+2500-259F" }],
});

const geistMonoVietnamese = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/vietnamese.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});

const geistMonoLatin = localFont({
  src: [
    { path: "../assets/fonts/geist-mono/latin.woff2", weight: "100 900", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const bricolageLatinExt = localFont({
  src: [
    { path: "../assets/fonts/bricolage-grotesque/latin-ext.woff2", weight: "200 800", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const bricolageVietnamese = localFont({
  src: [
    { path: "../assets/fonts/bricolage-grotesque/vietnamese.woff2", weight: "200 800", style: "normal" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" }],
});

const bricolageLatin = localFont({
  src: [
    { path: "../assets/fonts/bricolage-grotesque/latin.woff2", weight: "200 800", style: "normal" },
  ],
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

/** Geist. */
export const geistSans = {
  fontFamily: [geistSansCyrillic, geistSansCyrillicExt, geistSansLatinExt, geistSansVietnamese, geistSansLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};

/** Geist Mono. */
export const geistMono = {
  fontFamily: [geistMonoCyrillic, geistMonoCyrillicExt, geistMonoLatinExt, geistMonoSymbols2, geistMonoVietnamese, geistMonoLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};

/** Bricolage Grotesque. */
export const bricolage = {
  fontFamily: [bricolageLatinExt, bricolageVietnamese, bricolageLatin].map((font) => font.style.fontFamily).join(", "),
  fontStyle: "normal",
};
