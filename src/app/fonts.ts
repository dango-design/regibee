import type { CSSProperties } from "react";
import { bricolage, geistMono, geistSans } from "./site-font-faces";

// The site's fonts, kept in the repository (src/assets/fonts) so building the
// site never downloads them from Google. The root layout and Storybook's
// preview both use these, so stories render with the same fonts as the site.
//
// They go on <html> as CSS variables. src/app/globals.css and
// src/styles/theme.css read them:
// - --font-geist-sans: body text and controls.
// - --font-geist-mono: only the invite link on registry settings, so pages
//   don't preload it. It loads when that text shows.
// - --font-bricolage: headings and the wordmark (--font-display). The
//   optical-size axis makes large headings tighter and small ones more open.
export const fontVariables = {
  "--font-geist-sans": geistSans.fontFamily,
  "--font-geist-mono": geistMono.fontFamily,
  "--font-bricolage": bricolage.fontFamily,
} as CSSProperties;
