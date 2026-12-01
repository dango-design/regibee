// The website follows the device's light or dark setting unless the person
// picks one in the account menu. The choice is saved in this browser's
// localStorage, not in the account, so it's per browser.
//
// The `light-mode` and `dark-mode` classes on <html> force a mode
// (the `dark` variant in src/app/globals.css). With neither, the device's
// setting decides.

export type ThemeChoice = "device" | "light" | "dark";

export const THEME_STORAGE_KEY = "regibee-theme";

/** Reads a saved value. Anything other than "light" or "dark" means the device decides. */
export function parseThemeChoice(value: string | null | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "device";
}

export function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // Some browsers refuse localStorage, for example with cookies blocked.
    return "device";
  }
}

export function saveThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "device") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Not saved, but the page still switches for now.
  }
  applyThemeChoice(THEME_STORAGE_KEY, choice);
}

/**
 * Puts the saved choice on <html> and on the browser bar color.
 *
 * It must use nothing from outside itself: THEME_SCRIPT runs a copy of its
 * source in <head> before the page paints, so a page never shows in the
 * wrong mode first.
 */
export function applyThemeChoice(key: string, choice?: string | null) {
  let value = choice;
  if (value === undefined) {
    try {
      value = localStorage.getItem(key);
    } catch {
      value = null;
    }
  }
  const root = document.documentElement;
  root.classList.toggle("dark-mode", value === "dark");
  root.classList.toggle("light-mode", value === "light");
  // The root layout gives the browser bar a light and a dark color, chosen by
  // the device's setting. A forced mode adds its own tag first in <head>, and
  // browsers use the first tag that matches. React's own tags are left alone:
  // React adds them back when it finds one changed.
  const color = value === "dark" ? "#110b0a" : value === "light" ? "#ffffff" : null;
  let meta = document.getElementById("regibee-theme-color");
  if (!color) {
    meta?.remove();
    return;
  }
  if (!meta) {
    meta = document.createElement("meta");
    meta.id = "regibee-theme-color";
    meta.setAttribute("name", "theme-color");
  }
  meta.setAttribute("content", color);
  if (document.head.firstChild !== meta) document.head.prepend(meta);
}

/**
 * Runs in <head> on every page. It applies the choice before the first
 * paint, and again when another tab changes it.
 */
export const THEME_SCRIPT = `(function(){var apply=${applyThemeChoice.toString()};var key=${JSON.stringify(THEME_STORAGE_KEY)};apply(key);window.addEventListener("storage",function(e){if(e.key===key)apply(key)})})();`;
