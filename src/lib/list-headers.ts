// The band at the top of a list's page: its color and the pattern drawn on
// it. The owner picks both on the list's page, and they're saved in
// `registries.settings.header` as
// `{ color, pattern, font, photo }`. A list with nothing
// saved gets the light teal with dots that every list had before.
//
// The owner's page, the guest page and the phone app all draw the band from
// this file, so they match. It imports only title-font-choices.ts, so the
// phone app can share it (@shared/list-headers) and its test runs on plain Node.

import { DEFAULT_TITLE_FONT, TITLE_FONTS } from "./title-font-choices.ts";

/** Where the choice is kept in a registry's settings. */
export const HEADER_SETTING = "header";

export interface HeaderColorTones {
  /** The band itself. */
  bg: string;
  /** The pattern on the band: a little darker than the band, so it stays quiet behind the title. */
  pattern: string;
  /** Small labels on the band, such as "Wishlist · 4 items". */
  ink: string;
}

export interface HeaderColor {
  id: string;
  label: string;
  light: HeaderColorTones;
  dark: HeaderColorTones;
}

/**
 * The colors to pick from. Every band is light enough in light mode, and dark
 * enough in dark mode, for the site's normal text on top of it. Sky is the
 * one every list had before (bg-brand-primary with brand-200 dots).
 */
export const HEADER_COLORS: HeaderColor[] = [
  {
    id: "sky",
    label: "Sky",
    light: { bg: "#f0fafc", pattern: "#c3e3e8", ink: "#2e7387" },
    dark: { bg: "#0b2a33", pattern: "#1b4552", ink: "#639cad" },
  },
  {
    id: "mint",
    label: "Mint",
    light: { bg: "#eafbf5", pattern: "#a8e2d3", ink: "#1f7a5f" },
    dark: { bg: "#0b2a22", pattern: "#1c4a3d", ink: "#70dbbc" },
  },
  {
    id: "sunshine",
    label: "Sunshine",
    light: { bg: "#fefbe4", pattern: "#f1e5a6", ink: "#80620a" },
    dark: { bg: "#29240b", pattern: "#4a4117", ink: "#f2e27a" },
  },
  {
    id: "peach",
    label: "Peach",
    light: { bg: "#fff5ee", pattern: "#fcd3b8", ink: "#a4532a" },
    dark: { bg: "#2e1a0f", pattern: "#553321", ink: "#ffc39c" },
  },
  {
    id: "blush",
    label: "Blush",
    light: { bg: "#fff4f4", pattern: "#f7cbcc", ink: "#99383e" },
    dark: { bg: "#2e1416", pattern: "#542729", ink: "#f9b8b9" },
  },
  {
    id: "lavender",
    label: "Lavender",
    light: { bg: "#f6f2fd", pattern: "#dccef2", ink: "#6b4fa0" },
    dark: { bg: "#1e1630", pattern: "#3a2d57", ink: "#cdb8f0" },
  },
  {
    id: "sand",
    label: "Sand",
    light: { bg: "#f8f5f2", pattern: "#e4dbd3", ink: "#6e5d52" },
    dark: { bg: "#1d1714", pattern: "#3b312b", ink: "#d9cbc0" },
  },
  // Stronger ones. Still light enough for dark text in light mode.
  {
    id: "lagoon",
    label: "Lagoon",
    light: { bg: "#a5dde6", pattern: "#82c6d2", ink: "#0f4b5a" },
    dark: { bg: "#0d4350", pattern: "#1d6070", ink: "#b4e4ec" },
  },
  {
    id: "meadow",
    label: "Meadow",
    light: { bg: "#a0e6d2", pattern: "#78d0b7", ink: "#0d503e" },
    dark: { bg: "#0f4a3a", pattern: "#1f6853", ink: "#b0f0dd" },
  },
  {
    id: "marigold",
    label: "Marigold",
    light: { bg: "#fbe27d", pattern: "#ecc94f", ink: "#5c4505" },
    dark: { bg: "#4d3d08", pattern: "#6d5812", ink: "#fbe69a" },
  },
  {
    id: "apricot",
    label: "Apricot",
    light: { bg: "#ffc8a3", pattern: "#f5a978", ink: "#72330f" },
    dark: { bg: "#56290f", pattern: "#783d1c", ink: "#ffd3b5" },
  },
  {
    id: "rose",
    label: "Rose",
    light: { bg: "#f9bcc3", pattern: "#ee9aa5", ink: "#74202d" },
    dark: { bg: "#561b25", pattern: "#782d3a", ink: "#fccdd2" },
  },
  {
    id: "iris",
    label: "Iris",
    light: { bg: "#cfbcf2", pattern: "#b49be5", ink: "#432a78" },
    dark: { bg: "#372361", pattern: "#4f3784", ink: "#dfd1fa" },
  },
];

/**
 * How many of the first colors a profile with nothing picked can get. Put
 * new colors after these, so nobody's color changes.
 */
const DEFAULT_PROFILE_COLORS = 6;

/**
 * Line drawings the patterns are made of, from Lucide (ISC license), the icon
 * set the website already uses. Each is drawn on a 24 by 24 grid, in a
 * stroke the pattern colors.
 */
const ICONS = {
  "baby": "<path d='M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5'/><path d='M15 12h.01'/><path d='M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1'/><path d='M9 12h.01'/>",
  "milk": "<path d='M8 2h8'/><path d='M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2'/><path d='M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0'/>",
  "panda": "<path d='M11.25 17.25h1.5L12 18z'/><path d='m15 12 2 2'/><path d='M18 6.5a.5.5 0 0 0-.5-.5'/><path d='M20.69 9.67a4.5 4.5 0 1 0-7.04-5.5 8.35 8.35 0 0 0-3.3 0 4.5 4.5 0 1 0-7.04 5.5C2.49 11.2 2 12.88 2 14.5 2 19.47 6.48 22 12 22s10-2.53 10-7.5c0-1.62-.48-3.3-1.3-4.83'/><path d='M6 6.5a.495.495 0 0 1 .5-.5'/><path d='m9 12-2 2'/>",
  "rabbit": "<path d='M13 16a3 3 0 0 1 2.24 5'/><path d='M18 12h.01'/><path d='M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3'/><path d='M20 8.54V4a2 2 0 1 0-4 0v3'/><path d='M7.612 12.524a3 3 0 1 0-1.6 4.3'/>",
  "bird": "<path d='M16 7h.01'/><path d='M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20'/><path d='m20 7 2 .5-2 .5'/><path d='M10 18v3'/><path d='M14 17.75V21'/><path d='M7 18a6 6 0 0 0 3.84-10.61'/>",
  "footprints": "<path d='M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z'/><path d='M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z'/><path d='M16 17h4'/><path d='M4 13h4'/>",
  "moon": "<path d='M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401'/>",
  "cloud": "<path d='M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'/>",
  "star": "<path d='M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z'/>",
  "sparkle": "<path d='M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z'/>",
  "heart": "<path d='M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5'/>",
  "cake": "<path d='M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8'/><path d='M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1'/><path d='M2 21h20'/><path d='M7 8v3'/><path d='M12 8v3'/><path d='M17 8v3'/><path d='M7 4h.01'/><path d='M12 4h.01'/><path d='M17 4h.01'/>",
  "gift": "<path d='M12 7v14'/><path d='M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8'/><path d='M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5'/><rect x='3' y='7' width='18' height='4' rx='1'/>",
  "balloon": "<path d='M12 16v1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v1'/><path d='M12 6a2 2 0 0 1 2 2'/><path d='M18 8c0 4-3.5 8-6 8s-6-4-6-8a6 6 0 0 1 12 0'/>",
  "snowflake": "<path d='m10 20-1.25-2.5L6 18'/><path d='M10 4 8.75 6.5 6 6'/><path d='m14 20 1.25-2.5L18 18'/><path d='m14 4 1.25 2.5L18 6'/><path d='m17 21-3-6h-4'/><path d='m17 3-3 6 1.5 3'/><path d='M2 12h6.5L10 9'/><path d='m20 10-1.5 2 1.5 2'/><path d='M22 12h-6.5L14 15'/><path d='m4 10 1.5 2L4 14'/><path d='m7 21 3-6-1.5-3'/><path d='m7 3 3 6h4'/>",
  "tree-pine": "<path d='m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z'/><path d='M12 22v-3'/>",
  "candy-cane": "<path d='M5.7 21a2 2 0 0 1-3.5-2l8.6-14a6 6 0 0 1 10.4 6 2 2 0 1 1-3.464-2 2 2 0 1 0-3.464-2Z'/><path d='M17.75 7 15 2.1'/><path d='M10.9 4.8 13 9'/><path d='m7.9 9.7 2 4.4'/><path d='M4.9 14.7 7 18.9'/>",
  "flower": "<circle cx='12' cy='12' r='3'/><path d='M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5'/><path d='M12 7.5V9'/><path d='M7.5 12H9'/><path d='M16.5 12H15'/><path d='M12 16.5V15'/><path d='m8 8 1.88 1.88'/><path d='M14.12 9.88 16 8'/><path d='m8 16 1.88-1.88'/><path d='M14.12 14.12 16 16'/>",
  "flower-2": "<path d='M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1'/><circle cx='12' cy='8' r='2'/><path d='M12 10v12'/><path d='M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z'/><path d='M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z'/>",
  "leaf": "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'/><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'/>",
  "toy-brick": "<rect width='18' height='12' x='3' y='8' rx='1'/><path d='M10 8V5c0-.6-.4-1-1-1H6a1 1 0 0 0-1 1v3'/><path d='M19 8V5c0-.6-.4-1-1-1h-3a1 1 0 0 0-1 1v3'/>",
  "sun": "<circle cx='12' cy='12' r='4'/><path d='M12 2v2'/><path d='M12 20v2'/><path d='m4.93 4.93 1.41 1.41'/><path d='m17.66 17.66 1.41 1.41'/><path d='M2 12h2'/><path d='M20 12h2'/><path d='m6.34 17.66-1.41 1.41'/><path d='m19.07 4.93-1.41 1.41'/>",
  "rainbow": "<path d='M22 17a10 10 0 0 0-20 0'/><path d='M6 17a6 6 0 0 1 12 0'/><path d='M10 17a2 2 0 0 1 4 0'/>",
  "paw-print": "<circle cx='11' cy='4' r='2'/><circle cx='18' cy='8' r='2'/><circle cx='20' cy='16' r='2'/><path d='M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z'/>",
  "music": "<path d='M9 18V5l12-2v13'/><circle cx='6' cy='18' r='3'/><circle cx='18' cy='16' r='3'/>",
  "music-2": "<circle cx='8' cy='18' r='4'/><path d='M12 18V2l7 4'/>",
  "pizza": "<path d='m12 14-1 1'/><path d='m13.75 18.25-1.25 1.42'/><path d='M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12'/><path d='M18.8 9.3a1 1 0 0 0 2.1 7.7'/><path d='M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z'/>",
  "utensils-crossed": "<path d='m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8'/><path d='M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7'/><path d='m2.1 21.8 6.4-6.3'/><path d='m19 5-7 7'/>",
  "cookie": "<path d='M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5'/><path d='M8.5 8.5v.01'/><path d='M16 15.5v.01'/><path d='M12 12v.01'/><path d='M11 17v.01'/><path d='M7 14v.01'/>",
  "wine": "<path d='M8 22h8'/><path d='M7 10h10'/><path d='M12 15v7'/><path d='M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z'/>",
  "martini": "<path d='M8 22h8'/><path d='M12 11v11'/><path d='m19 3-7 8-7-8Z'/>",
  "party-popper": "<path d='M5.8 11.3 2 22l10.7-3.79'/><path d='M4 3h.01'/><path d='M22 8h.01'/><path d='M15 2h.01'/><path d='M22 20h.01'/><path d='m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10'/><path d='m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17'/><path d='m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7'/><path d='M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z'/>",
  "graduation-cap": "<path d='M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z'/><path d='M22 10v6'/><path d='M6 12.5V16a6 3 0 0 0 12 0v-3.5'/>",
  "scroll-text": "<path d='M15 12h-5'/><path d='M15 8h-5'/><path d='M19 17V5a2 2 0 0 0-2-2H4'/><path d='M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3'/>",
  "tree-palm": "<path d='M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4'/><path d='M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3'/><path d='M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35'/><path d='M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14'/>",
  "shell": "<path d='M14 11a2 2 0 1 1-4 0 4 4 0 0 1 8 0 6 6 0 0 1-12 0 8 8 0 0 1 16 0 10 10 0 1 1-20 0 11.93 11.93 0 0 1 2.42-7.22 2 2 0 1 1 3.16 2.44'/>",
  "dice-5": "<rect width='18' height='18' x='3' y='3' rx='2' ry='2'/><path d='M16 8h.01'/><path d='M8 8h.01'/><path d='M8 16h.01'/><path d='M16 16h.01'/><path d='M12 12h.01'/>",
  "puzzle": "<path d='M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z'/>",
  "gamepad-2": "<line x1='6' x2='10' y1='11' y2='11'/><line x1='8' x2='8' y1='9' y2='13'/><line x1='15' x2='15.01' y1='12' y2='12'/><line x1='18' x2='18.01' y1='10' y2='10'/><path d='M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z'/>",
  "ghost": "<path d='M9 10h.01'/><path d='M15 10h.01'/><path d='M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z'/>",
  "candy": "<path d='M10 7v10.9'/><path d='M14 6.1V17'/><path d='M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4'/><path d='M16.536 7.465a5 5 0 0 0-7.072 0l-2 2a5 5 0 0 0 0 7.07 5 5 0 0 0 7.072 0l2-2a5 5 0 0 0 0-7.07'/><path d='M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4'/>",
} as const;

type IconName = keyof typeof ICONS;

/**
 * The kinds of list or event a pattern suits, so the picker can show those
 * first. "party" and "food" are only events: a get-together, a retirement, a
 * potluck or a meal train (EVENT_OCCASIONS in src/lib/event-design.ts).
 */
export type HeaderOccasion =
  | "baby"
  | "birthday"
  | "christmas"
  | "wedding"
  | "housewarming"
  | "graduation"
  | "party"
  | "food";

export interface HeaderPattern {
  id: string;
  label: string;
  /** Kinds of list it suits. The picker shows these first for that kind. */
  suits: HeaderOccasion[];
}

/** The patterns to pick from, in the order the picker shows them. */
export const HEADER_PATTERNS: HeaderPattern[] = [
  { id: "dots", label: "Dots", suits: [] },
  { id: "plain", label: "Plain", suits: [] },
  { id: "stripes", label: "Stripes", suits: [] },
  { id: "waves", label: "Waves", suits: [] },
  { id: "gingham", label: "Gingham", suits: ["food"] },
  { id: "polka", label: "Polka dots", suits: [] },
  { id: "pinstripes", label: "Pinstripes", suits: [] },
  { id: "checkers", label: "Checkerboard", suits: ["food"] },
  { id: "plaid", label: "Plaid", suits: [] },
  { id: "argyle", label: "Argyle", suits: [] },
  { id: "zigzag", label: "Zigzag", suits: [] },
  { id: "scallops", label: "Scallops", suits: [] },
  { id: "arches", label: "Arches", suits: [] },
  { id: "rings", label: "Rings", suits: [] },
  { id: "honeycomb", label: "Honeycomb", suits: [] },
  { id: "plus", label: "Plus signs", suits: [] },
  { id: "squiggles", label: "Squiggles", suits: [] },
  { id: "terrazzo", label: "Terrazzo", suits: [] },
  { id: "feet", label: "Little feet", suits: ["baby"] },
  { id: "animals", label: "Animals", suits: ["baby"] },
  { id: "dreams", label: "Moon and stars", suits: ["baby"] },
  { id: "baby", label: "Baby things", suits: ["baby"] },
  { id: "balloons", label: "Balloons", suits: ["birthday"] },
  { id: "confetti", label: "Confetti", suits: ["birthday", "graduation", "party"] },
  { id: "bunting", label: "Bunting", suits: ["birthday", "party"] },
  { id: "cake", label: "Cake and gifts", suits: ["birthday"] },
  { id: "snowflakes", label: "Snowflakes", suits: ["christmas"] },
  { id: "holiday", label: "Holiday", suits: ["christmas"] },
  { id: "hearts", label: "Hearts", suits: ["wedding", "baby"] },
  { id: "flowers", label: "Flowers", suits: ["wedding", "housewarming"] },
  { id: "daisies", label: "Daisies", suits: ["wedding", "housewarming", "baby"] },
  { id: "stars", label: "Stars", suits: ["graduation", "christmas"] },
  { id: "grad", label: "Caps and diplomas", suits: ["graduation"] },
  { id: "sunny", label: "Sunny days", suits: ["housewarming"] },
  { id: "cheers", label: "Cheers", suits: ["party", "wedding"] },
  { id: "music", label: "Music", suits: ["party", "birthday"] },
  { id: "games", label: "Games", suits: ["party"] },
  { id: "food", label: "Food", suits: ["food"] },
  { id: "beach", label: "Beach", suits: [] },
  { id: "spooky", label: "Spooky", suits: [] },
  { id: "paws", label: "Paws", suits: [] },
];

/** The icons each icon pattern scatters, in turn. */
const PATTERN_ICONS: Record<string, IconName[]> = {
  feet: ["footprints"],
  animals: ["panda", "rabbit", "bird"],
  dreams: ["moon", "star", "cloud"],
  baby: ["milk", "baby", "toy-brick"],
  balloons: ["balloon", "sparkle"],
  cake: ["cake", "gift"],
  snowflakes: ["snowflake"],
  holiday: ["tree-pine", "candy-cane", "gift"],
  hearts: ["heart"],
  flowers: ["flower", "leaf", "flower-2"],
  stars: ["star", "sparkle"],
  sunny: ["sun", "cloud", "rainbow"],
  grad: ["graduation-cap", "scroll-text", "star"],
  cheers: ["wine", "party-popper", "martini"],
  music: ["music", "music-2", "sparkle"],
  games: ["dice-5", "puzzle", "gamepad-2"],
  food: ["pizza", "utensils-crossed", "cookie"],
  beach: ["tree-palm", "shell", "sun"],
  spooky: ["ghost", "candy", "moon"],
  paws: ["paw-print"],
};

export const DEFAULT_HEADER = { color: "sky", pattern: "dots" } as const;

/**
 * The icon for a wishlist with each pattern: an EVENT_ICONS id
 * (src/lib/event-design.ts). Patterns not listed get a gift.
 */
const PATTERN_LIST_ICONS: Record<string, string> = {
  feet: "baby",
  dreams: "star",
  baby: "baby",
  balloons: "cake",
  confetti: "party",
  bunting: "party",
  cake: "cake",
  snowflakes: "snowflake",
  holiday: "tree",
  hearts: "heart",
  flowers: "leaf",
  daisies: "leaf",
  stars: "star",
  grad: "graduation",
  sunny: "sun",
  cheers: "drinks",
  music: "music",
  games: "games",
  food: "meal",
  beach: "sun",
};

export function patternListIcon(patternId: string | null | undefined): string {
  return (patternId && PATTERN_LIST_ICONS[patternId]) || "gift";
}

/**
 * The header a new list starts with, from the occasion it's made for. It's
 * saved like a header the owner picked, and they change it the same way. The
 * occasion changes nothing about the look after that.
 */
const STARTING_HEADERS: Record<string, { color: string; pattern: string }> = {
  birthday: { color: "sunshine", pattern: "cake" },
  christmas: { color: "mint", pattern: "holiday" },
  wedding: { color: "blush", pattern: "hearts" },
  housewarming: { color: "peach", pattern: "sunny" },
  graduation: { color: "lavender", pattern: "grad" },
};

/**
 * Null for a list with no occasion, which keeps the default band, and for a
 * baby registry: its guest page shows an illustrated header until the owner
 * picks a band.
 */
export function startingHeader(registryType: string, eventType: string | null): { color: string; pattern: string } | null {
  if (registryType !== "personal" || !eventType) return null;
  return STARTING_HEADERS[eventType] ?? null;
}

/**
 * Where a list's own photo goes, when it has one: in a circle on the band, or
 * as a cover across the top in place of the band.
 */
export type HeaderPhotoPlace = "circle" | "cover";

export interface ListHeader {
  color: HeaderColor;
  pattern: HeaderPattern;
  /** The title's font (src/lib/title-font-choices.ts). Missing means the site's own. */
  font?: string;
  /** Missing means a circle, as photos always worked. */
  photo?: HeaderPhotoPlace;
}

function colorById(id: unknown): HeaderColor | undefined {
  return HEADER_COLORS.find((c) => c.id === id);
}

function patternById(id: unknown): HeaderPattern | undefined {
  return HEADER_PATTERNS.find((p) => p.id === id);
}

/**
 * A saved choice: the ids of a color and a pattern, and since 2026-12-12 the
 * title's font and the photo's place. Older app builds send and know only the
 * first two.
 */
export interface HeaderChoice {
  color: string;
  pattern: string;
  font?: string;
  photo?: HeaderPhotoPlace;
}

function fontId(value: unknown): string | undefined {
  return TITLE_FONTS.find((f) => f.id === value)?.id;
}

function photoPlace(value: unknown): HeaderPhotoPlace | undefined {
  return value === "cover" || value === "circle" ? value : undefined;
}

/**
 * What the owner saved in a list's settings, or null when they never chose.
 * The ids aren't checked here: listHeader falls back for unknown ones.
 */
export function headerChoice(settings: unknown): HeaderChoice | null {
  const saved =
    settings && typeof settings === "object" ? (settings as Record<string, unknown>)[HEADER_SETTING] : undefined;
  if (!saved || typeof saved !== "object") return null;
  const { color, pattern, font, photo } = saved as Record<string, unknown>;
  return {
    color: typeof color === "string" ? color : "",
    pattern: typeof pattern === "string" ? pattern : "",
    ...(fontId(font) && { font: fontId(font) }),
    ...(photoPlace(photo) && { photo: photoPlace(photo) }),
  };
}

/**
 * The band to draw for a saved choice, or the default with none. An unknown
 * color or pattern, say one a newer version saved and an older app build
 * doesn't know, falls back to the default for that half only.
 */
export function listHeader(choice?: HeaderChoice | null): ListHeader {
  return {
    color: colorById(choice?.color) ?? colorById(DEFAULT_HEADER.color)!,
    pattern: patternById(choice?.pattern) ?? patternById(DEFAULT_HEADER.pattern)!,
    font: fontId(choice?.font) ?? DEFAULT_TITLE_FONT,
    photo: photoPlace(choice?.photo) ?? "circle",
  };
}

/**
 * The band on a profile. Someone who never picked one gets a color chosen
 * from their profile's id, so people's profiles don't all look the same and
 * each person's stays the same.
 */
export function profileHeader(choice: HeaderChoice | null | undefined, publicId: string): ListHeader {
  if (choice) return listHeader(choice);
  let sum = 0;
  for (const character of publicId) sum = (sum * 31 + character.charCodeAt(0)) % 100003;
  return listHeader({ color: HEADER_COLORS[sum % DEFAULT_PROFILE_COLORS].id, pattern: "confetti" });
}

/** What to save from a choice a page or the app sent, or null when it isn't one. */
export function parseHeaderChoice(value: unknown): HeaderChoice | null {
  if (!value || typeof value !== "object") return null;
  const { color, pattern, font, photo } = value as Record<string, unknown>;
  if (!colorById(color) || !patternById(pattern)) return null;
  return {
    color: color as string,
    pattern: pattern as string,
    ...(fontId(font) && { font: fontId(font) }),
    ...(photoPlace(photo) && { photo: photoPlace(photo) }),
  };
}

/**
 * What to save over an earlier choice. An older app build sends no font or
 * photo place, so the saved ones stay.
 */
export function mergeHeaderChoice(saved: HeaderChoice | null, sent: HeaderChoice): HeaderChoice {
  return {
    ...(saved?.font && { font: saved.font }),
    ...(saved?.photo && { photo: saved.photo }),
    ...sent,
  };
}

/**
 * The patterns in the order to show for a kind of list: the ones that suit it
 * first, then the rest in their usual order.
 */
export function patternsFor(occasion: HeaderOccasion | null): HeaderPattern[] {
  if (!occasion) return HEADER_PATTERNS;
  const suits = HEADER_PATTERNS.filter((p) => p.suits.includes(occasion));
  return [...suits, ...HEADER_PATTERNS.filter((p) => !suits.includes(p))];
}

/**
 * The kind of list, for patternsFor: from registry_type and event_type. Only
 * a baby or wedding registry is a kind of its own. A wishlist shows every
 * pattern in the usual order, whatever occasion it was made for.
 */
export function headerOccasion(registryType: string | null, eventType: string | null): HeaderOccasion | null {
  if (registryType === "baby") return "baby";
  return eventType === "wedding" ? "wedding" : null;
}

/** Where each icon sits in a tile: its top-left corner, turn in degrees, and scale. */
const PLACES = [
  { x: 6, y: 8, turn: -14, scale: 0.8 },
  { x: 52, y: 4, turn: 12, scale: 0.66 },
  { x: 28, y: 46, turn: 6, scale: 0.8 },
  { x: 66, y: 52, turn: -10, scale: 0.66 },
];
/** Small dots between the icons, so the tile doesn't look like a grid. */
const SPECKS = [
  { x: 40, y: 28 },
  { x: 82, y: 34 },
  { x: 12, y: 74 },
  { x: 56, y: 82 },
];
const ICON_TILE = 88;

const CONFETTI = [
  "<rect x='6' y='10' width='9' height='3.2' rx='1.6' transform='rotate(32 10.5 11.6)'/>",
  "<circle cx='40' cy='13' r='2.2'/>",
  "<path d='M57 7l5.5 6.5-8.2 1.4z'/>",
  "<rect x='20' y='38' width='9' height='3.2' rx='1.6' transform='rotate(-40 24.5 39.6)'/>",
  "<circle cx='61' cy='40' r='1.8'/>",
  "<path d='M41 56l4 7-8 0z'/>",
  "<circle cx='11' cy='60' r='2'/>",
  "<rect x='56' y='60' width='9' height='3.2' rx='1.6' transform='rotate(70 60.5 61.6)'/>",
].join("");
const CONFETTI_TILE = 72;

/**
 * A see-through fill. Put it on each shape itself, never on a group around
 * them: the link previews (Satori) and iPhones each ignore the opacity when
 * the color and the opacity aren't both on the shape.
 */
const pale = (color: string, opacity: number) => `fill='${color}' fill-opacity='${opacity}'`;

/**
 * Five cells across and six rows down, close enough to regular hexagons that
 * the tile can be square. Each cell draws its top and right edges; its
 * neighbors draw the rest. A few cells are filled.
 */
const HONEYCOMB_TILE = 100;
const HONEYCOMB = (() => {
  const step = HONEYCOMB_TILE / 5;
  const row = HONEYCOMB_TILE / 6;
  const side = row / 3;
  const n = (value: number) => Number(value.toFixed(2));
  const center = (c: number, r: number) => ({ x: c * step + (r % 2 ? step / 2 : 0), y: r * row });
  let edges = "";
  for (let r = 0; r <= 6; r++) {
    for (let c = -1; c <= 5; c++) {
      const { x, y } = center(c, r);
      edges += `M${n(x - step / 2)} ${n(y - side)} ${n(x)} ${n(y - 2 * side)} ${n(x + step / 2)} ${n(y - side)} ${n(x + step / 2)} ${n(y + side)}`;
    }
  }
  const filled = [[1, 1], [3, 2], [2, 4], [3, 5]].map(([c, r]) => {
    const { x, y } = center(c, r);
    return `M${n(x)} ${n(y - 2 * side)} ${n(x + step / 2)} ${n(y - side)} ${n(x + step / 2)} ${n(y + side)} ${n(x)} ${n(y + 2 * side)} ${n(x - step / 2)} ${n(y + side)} ${n(x - step / 2)} ${n(y - side)}z`;
  }).join("");
  return { edges, filled };
})();

/** Short wavy lines, turned every way. */
const SQUIGGLES = [
  { x: 17, y: 12, turn: -20 },
  { x: 54, y: 27, turn: 50 },
  { x: 19, y: 48, turn: 75 },
  { x: 58, y: 63, turn: -35 },
]
  .map((s) => `<path d='M-12 0q4-7 8 0t8 0 8 0' transform='translate(${s.x} ${s.y}) rotate(${s.turn})'/>`)
  .join("");

/** Stone chips. Half of them are paler. */
const TERRAZZO = {
  solid: "M8 10l9-4 5 6-6 7-8-2zM50 6l7 2 1 7-8 1zM70 30l8-3 4 7-5 6-8-3zM30 40l10 2 1 8-9 3-5-6zM8 62l6-4 5 5-3 7-7-1zM57 66l9-3 4 7-7 6-7-4z",
  pale: "M30 14l8 3-2 9-8-2zM10 34l7-2 5 8-8 4-6-4zM50 28l7 3-1 6-8-1zM52 48l9-1 2 7-7 3-5-3zM34 64l8 1 1 9-7 3-5-5zM72 52l7 2-1 7-7-1zM72 8l6-2 3 6-6 3zM20 77l7-2 3 5-6 3zM45 76l6 1 1 5-7 1zM76 69l6 2-1 7-6-1z",
};

/** A row of flags on a string that dips once across 64px, starting at `x`, `y`. */
function bunting(color: string, x: number, y: number): string {
  const flags = [0.14, 0.38, 0.62, 0.86].map((t, i) => {
    // Where the string is, so each flag hangs from it.
    const top = y + 28 * t * (1 - t);
    const middle = x + 64 * t;
    return `<path d='M${(middle - 5.5).toFixed(1)} ${top.toFixed(1)}h11l-5.5 12z' ${i % 2 ? pale(color, 0.5) : `fill='${color}'`}/>`;
  });
  return `<path d='M${x} ${y}q32 14 64 0' fill='none' stroke='${color}' stroke-width='1.5'/>${flags.join("")}`;
}

/** A six-petal daisy. */
function daisy(x: number, y: number, scale: number, turn: number): string {
  const petals = [0, 60, 120, 180, 240, 300]
    .map((angle) => `<ellipse cx='0' cy='-7' rx='3' ry='4.2' transform='rotate(${angle})'/>`)
    .join("");
  return `<g transform='translate(${x} ${y}) scale(${scale}) rotate(${turn})'>${petals}<circle r='2'/></g>`;
}

/**
 * Patterns made of lines and shapes instead of icons, each one tile in the
 * pattern's color. Each tile's edges meet the next tile's, so the band shows
 * no seams: a shape that reaches over one edge is drawn again at the other.
 * Gingham's two stripes are see-through where they cross, which makes its
 * darker squares, and Plaid's work the same way.
 */
const SHAPES: Record<string, (color: string) => PatternTile> = {
  stripes: (color) => ({
    size: 24,
    body: `<path d='M-6 6 6-6M0 24 24 0M18 30 30 18' stroke='${color}' stroke-width='3'/>`,
  }),
  waves: (color) => ({
    size: 32,
    body: `<path d='M0 8q8-6 16 0t16 0M0 24q8-6 16 0t16 0' fill='none' stroke='${color}' stroke-width='2' stroke-linecap='round'/>`,
  }),
  gingham: (color) => ({
    size: 24,
    body: `<rect width='24' height='12' ${pale(color, 0.45)}/><rect width='12' height='24' ${pale(color, 0.45)}/>`,
  }),
  polka: (color) => ({
    size: 36,
    body: `<g fill='${color}'><circle cx='9' cy='9' r='4.5'/><circle cx='27' cy='27' r='4.5'/></g>`,
  }),
  pinstripes: (color) => ({
    size: 48,
    body: `<path d='M6 0V48M18 0V48M30 0V48M42 0V48' stroke='${color}' stroke-width='1.5'/>`,
  }),
  checkers: (color) => ({
    size: 32,
    body: `<path d='M0 0H16V16H0zM16 16H32V32H16z' ${pale(color, 0.5)}/>`,
  }),
  plaid: (color) => ({
    size: 48,
    body: ["M0 6H48V22H0z", "M6 0H22V48H6z", "M0 34H48V36H0zM0 40H48V42H0z", "M34 0H36V48H34zM40 0H42V48H40z"]
      .map((d) => `<path d='${d}' ${pale(color, 0.4)}/>`)
      .join(""),
  }),
  argyle: (color) => ({
    size: 72,
    body:
      `<path d='${[0, 24, 48].flatMap((x) => [0, 36].map((y) => `M${x + 12} ${y}l12 18-12 18-12-18z`)).join("")}' ${pale(color, 0.45)}/>` +
      `<path d='${[-48, -24, 0, 24, 48].map((x) => `M${x} 0l48 72M${x + 72} 0l-48 72`).join("")}' fill='none' stroke='${color}' stroke-width='1.2'/>`,
  }),
  zigzag: (color) => ({
    size: 32,
    body: `<path d='M-8 4 0 12 8 4 16 12 24 4 32 12 40 4M-8 20 0 28 8 20 16 28 24 20 32 28 40 20' fill='none' stroke='${color}' stroke-width='2.5'/>`,
  }),
  scallops: (color) => ({
    size: 32,
    body: `<path d='M-16-16a16 16 0 0 0 32 0a16 16 0 0 0 32 0M-32 0a16 16 0 0 0 32 0a16 16 0 0 0 32 0a16 16 0 0 0 32 0M-16 16a16 16 0 0 0 32 0a16 16 0 0 0 32 0' fill='none' stroke='${color}' stroke-width='2'/>`,
  }),
  arches: (color) => ({
    size: 48,
    body: `<path d='${[
      [24, 22],
      [0, 46],
      [48, 46],
    ]
      .flatMap(([x, y]) => [19, 12, 5].map((r) => `M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0`))
      .join("")}' fill='none' stroke='${color}' stroke-width='2.5' stroke-linecap='round'/>`,
  }),
  rings: (color) => ({
    size: 40,
    body: `<g fill='none' stroke='${color}' stroke-width='1.6'>${[
      [20, 20],
      [0, 0],
      [40, 0],
      [0, 40],
      [40, 40],
      [-20, 20],
      [60, 20],
      [20, -20],
      [20, 60],
    ]
      .map(([x, y]) => `<circle cx='${x}' cy='${y}' r='20'/>`)
      .join("")}</g>`,
  }),
  honeycomb: (color) => ({
    size: HONEYCOMB_TILE,
    body: `<path d='${HONEYCOMB.filled}' ${pale(color, 0.5)}/><path d='${HONEYCOMB.edges}' fill='none' stroke='${color}' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/>`,
  }),
  plus: (color) => ({
    size: 40,
    body: `<path d='M10 5V15M5 10H15M30 25V35M25 30H35' stroke='${color}' stroke-width='2.5' stroke-linecap='round'/>`,
  }),
  squiggles: (color) => ({
    size: 76,
    body: `<g fill='none' stroke='${color}' stroke-width='2.5' stroke-linecap='round'>${SQUIGGLES}</g>`,
  }),
  terrazzo: (color) => ({
    size: 84,
    body: `<path d='${TERRAZZO.solid}' fill='${color}'/><path d='${TERRAZZO.pale}' ${pale(color, 0.5)}/>`,
  }),
  bunting: (color) => ({
    size: 64,
    body: bunting(color, 0, 5) + bunting(color, -32, 37) + bunting(color, 32, 37),
  }),
  daisies: (color) => ({
    size: 80,
    body: `<g fill='${color}'>${daisy(18, 18, 1.1, 10)}${daisy(58, 30, 0.8, 35)}${daisy(30, 58, 0.8, 0)}${daisy(64, 66, 1, 20)}<circle cx='40' cy='8' r='1.6'/><circle cx='36' cy='36' r='1.6'/><circle cx='8' cy='44' r='1.6'/><circle cx='46' cy='74' r='1.6'/></g>`,
  }),
};

export interface PatternTile {
  /** Width and height of one tile, in CSS pixels. Tiles repeat across the band. */
  size: number;
  /** One tile's SVG markup, without the outer <svg>. */
  body: string;
}

/**
 * One tile of a pattern, drawn in `color`. Null for Plain. Dots is the same
 * grid as before: a 1.4px dot every 20px.
 */
export function patternTile(patternId: string, color: string): PatternTile | null {
  if (patternId === "plain") return null;
  if (patternId === "dots") return { size: 20, body: `<circle cx='10' cy='10' r='1.4' fill='${color}'/>` };
  if (patternId === "confetti") return { size: CONFETTI_TILE, body: `<g fill='${color}'>${CONFETTI}</g>` };
  if (SHAPES[patternId]) return SHAPES[patternId](color);
  const icons = PATTERN_ICONS[patternId];
  if (!icons) return null;
  const drawn = PLACES.map((place, i) => {
    const icon = ICONS[icons[i % icons.length]];
    return `<g transform='translate(${place.x} ${place.y}) scale(${place.scale}) rotate(${place.turn} 12 12)'>${icon}</g>`;
  }).join("");
  const specks = SPECKS.map((s) => `<circle cx='${s.x}' cy='${s.y}' r='1.3' fill='${color}' stroke='none'/>`).join("");
  return {
    size: ICON_TILE,
    body: `<g fill='none' stroke='${color}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${drawn}${specks}</g>`,
  };
}

/** A tile as a whole SVG document. */
export function patternTileSvg(tile: PatternTile): string {
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${tile.size}' height='${tile.size}' viewBox='0 0 ${tile.size} ${tile.size}'>${tile.body}</svg>`;
}
