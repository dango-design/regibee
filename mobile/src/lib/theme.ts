// Regibee's colors, from the website's tokens (src/styles/theme.css):
// teal brand, warm grays, and the bee's yellow.

import { createContext, useContext } from "react";
import { Platform, useColorScheme } from "react-native";

import { accentColors, markOn, mix } from "@shared/event-colors";

const palette = {
  brand50: "#F0FAFC",
  brand100: "#DEF1F4",
  brand200: "#C3E3E8",
  brand300: "#9DC6D0",
  brand400: "#639CAD",
  brand500: "#2E7387",
  brand600: "#004659",
  brand700: "#003847",
  brand900: "#012029",
  gray25: "#FEFDFB",
  gray50: "#FDFAF6",
  gray100: "#F8F4EF",
  gray200: "#EEE9E4",
  gray300: "#DCD5CF",
  gray400: "#ADA5A0",
  gray500: "#7C746F",
  gray600: "#5E5652",
  gray700: "#4D4440",
  gray800: "#322926",
  gray900: "#231B18",
  gray950: "#110B0A",
  yellow100: "#FEF7C3",
  yellow400: "#FAC515",
  yellow700: "#A15C07",
  green: "#07C799",
  green700: "#067647",
  green50: "#ECFDF3",
  red: "#D92D20",
  red50: "#FEF3F2",
  white: "#FFFFFF",
};

export interface Theme {
  dark: boolean;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  tint: string;
  tintSoft: string;
  onTint: string;
  /** The fill of main buttons and progress bars, and the words on it. The tint, except inside a list's own accent (accentThemes). */
  solid: string;
  onSolid: string;
  accent: string;
  accentSoft: string;
  onAccentSoft: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  placeholder: string;
}

export const lightTheme: Theme = {
  dark: false,
  background: palette.gray50,
  surface: palette.white,
  surfaceAlt: palette.gray100,
  border: palette.gray200,
  text: palette.gray900,
  textSecondary: palette.gray600,
  textTertiary: palette.gray500,
  tint: palette.brand600,
  tintSoft: palette.brand50,
  onTint: palette.white,
  solid: palette.brand600,
  onSolid: palette.white,
  accent: palette.yellow400,
  accentSoft: palette.yellow100,
  onAccentSoft: palette.yellow700,
  success: palette.green700,
  successSoft: palette.green50,
  danger: palette.red,
  dangerSoft: palette.red50,
  placeholder: palette.gray400,
};

export const darkTheme: Theme = {
  dark: true,
  background: palette.gray950,
  surface: palette.gray900,
  surfaceAlt: palette.gray800,
  border: palette.gray700,
  text: palette.gray50,
  textSecondary: palette.gray400,
  textTertiary: palette.gray500,
  tint: palette.brand300,
  tintSoft: "#0B2A33",
  onTint: palette.brand900,
  solid: palette.brand300,
  onSolid: palette.brand900,
  accent: palette.yellow400,
  accentSoft: "#3A2E0A",
  onAccentSoft: palette.yellow400,
  success: palette.green,
  successSoft: "#0B2A20",
  danger: "#F97066",
  dangerSoft: "#3A1512",
  placeholder: palette.gray600,
};

interface ThemePair {
  light: Theme;
  dark: Theme;
}

const REGIBEE: ThemePair = { light: lightTheme, dark: darkTheme };
const ThemeContext = createContext<ThemePair>(REGIBEE);

/** Gives everything inside it other colors, such as a designed list's accent (accentThemes). */
export const ThemeColorsProvider = ThemeContext.Provider;

export function useTheme(): Theme {
  const themes = useContext(ThemeContext);
  return useColorScheme() === "dark" ? themes.dark : themes.light;
}

const accented = new Map<string, ThemePair>();

/**
 * The app's colors with an accent in place of the teal, for a list whose
 * managers picked one (@shared/list-design). Null gives the app's own. The
 * website does the same with ACCENT in src/components/designed-list.tsx:
 * buttons take the accent itself, and words a darker shade that reads on the
 * page (a lighter one in dark mode). Sheets open outside the list's page, so
 * they keep Regibee's teal.
 */
export function accentThemes(accent: string | null): ThemePair {
  if (!accent) return REGIBEE;
  const made = accented.get(accent);
  if (made) return made;
  const { solid, onSolid, ink, darkInk } = accentColors(accent);
  const pair: ThemePair = {
    light: {
      ...lightTheme,
      tint: mix(ink, "#000000", 0.2),
      tintSoft: mix(lightTheme.surface, solid, 0.12),
      solid,
      onSolid,
    },
    dark: {
      ...darkTheme,
      tint: mix(darkInk, "#ffffff", 0.25),
      tintSoft: mix(darkTheme.background, darkInk, 0.12),
      onTint: "#231b18",
      solid: darkInk,
      onSolid: markOn(darkInk),
    },
  };
  accented.set(accent, pair);
  return pair;
}

// The colours of a website page, for the header above it when it shows inside
// the app (mobile/src/app/web.tsx), so the header matches the page under it.
// The website follows the phone's light or dark setting, as the app does.
// These are its tokens in each mode (src/styles/theme.css): bg-primary,
// text-primary, border-secondary, and the brand colour of its links.
export interface SitePageColors {
  dark: boolean;
  background: string;
  text: string;
  tint: string;
  border: string;
}

const siteLightColors: SitePageColors = {
  dark: false,
  background: palette.white,
  text: palette.gray900,
  tint: palette.brand600,
  border: palette.gray200,
};

const siteDarkColors: SitePageColors = {
  dark: true,
  background: palette.gray950,
  text: palette.gray50,
  tint: palette.brand300,
  border: palette.gray800,
};

export function useSitePageColors(): SitePageColors {
  return useColorScheme() === "dark" ? siteDarkColors : siteLightColors;
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

// Bricolage Grotesque for headings, like the website. Body text uses the
// system font, which reads best at small sizes on each platform.
export const fonts = {
  display: "BricolageGrotesque_700Bold",
  displayHeavy: "BricolageGrotesque_800ExtraBold",
  displayMedium: "BricolageGrotesque_600SemiBold",
} as const;

// Options for a screen with a large title, like each tab's first screen.
// On iOS 26 and later the header's background colour is drawn over a large
// title and hides it once the screen has a scroll view, so those versions get
// no header background. The screen's own background shows through instead.
const coversLargeTitle = Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;
export const largeTitleOptions = coversLargeTitle
  ? ({ headerLargeTitle: true, headerStyle: undefined } as const)
  : ({ headerLargeTitle: true } as const);
