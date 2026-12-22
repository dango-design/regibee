---
paths:
  - "src/components/**/*.tsx"
  - "src/app/**/*.tsx"
  - "src/app/globals.css"
  - "src/app/*fonts.ts"
  - "src/app/*font-faces.ts"
  - "src/styles/**"
  - "src/assets/fonts/**"
  - "src/lib/theme-choice*"
  - "src/lib/host-colors*"
  - "src/lib/event-colors*"
  - "mobile/src/lib/theme.ts"
  - "mobile/src/app/web.tsx"
  - "extension/src/popup/**"
---

# Website look and behavior

## Clickable cards

- A card that opens one thing, like a registry, an event or an item to edit, opens it from a click anywhere on the card, not only from its title or button. Its other buttons keep doing their own thing.
- Use the `clickable-card`, `card-link` and `card-action` classes in `src/app/globals.css`, which explain how. `DashboardRegistryCard` is an example. Don't wrap a card that holds buttons in a link: HTML doesn't allow it.

## Link buttons

- For a button that opens a page, put the link inside it: `<Button asChild><Link href="…">`. The button renders that link itself, so its other props (`replace`, `target`, `onClick`) work too.
- Use Next's `<Link>` for a page of the site. It shows the next page without loading the whole site again. Use a plain `<a>` for anything that isn't a page, such as a download, a calendar file or an address under `/api`.
- React Aria's own links, such as a `Dropdown.Item` with an `href`, load the whole site unless a `RouterProvider` is around them, as in `account-menu.tsx`. Put one around each menu that links to a page of the site. Don't put one in the root layout: calendar files and downloads in menus would go through Next's router too.
- `useUnsavedChangesWarning` (`src/components/unsaved-changes-warning.tsx`) cancels a click on a link with `preventDefault`. Don't make it stop the event as well: React Aria clicks a link again when it hasn't heard of the first click within 80 ms. `e2e/link-buttons.spec.ts` covers this.

## Loading screens

- A page that reads data on the server needs a `loading.tsx` next to it, with a skeleton from `src/components/page-skeletons.tsx`. Without one, a click on a link to it shows nothing until the server has finished the whole page. With one, the skeleton shows at once.
- The public pages (`/r`, `/e`, `/u`) have none on purpose. With a loading screen, a list that doesn't exist would answer 200 instead of 404.
- `NavigationProgress` (`src/components/navigation-progress.tsx`), in the root layout, shows a bar across the top of the window from a click on any link until the next page or its skeleton shows. It covers the pages with no loading screen.

## Dark mode

- The website follows the device's light or dark setting, unless someone picks Light or Dark under Appearance in the account menu. The `dark` variant in `src/app/globals.css` matches `prefers-color-scheme: dark`, or the `dark-mode` class on `<html>`, and never matches with the `light-mode` class.
- The choice is saved in the browser's localStorage, not in the account (`src/lib/theme-choice.ts`), so it applies to that browser only. `THEME_SCRIPT` runs in `<head>` from the root layout and sets the class before the first paint, so pages never flash the other mode. It also adds a `theme-color` tag of its own for the browser bar, first in `<head>`, and leaves React's tags alone: React adds back a tag it finds changed.
- Signed-out visitors have no account menu, so the site follows their device. In the phone app, the web view has no account menu either and follows the phone.
- The dark colors are in the `@variant dark` block at the end of `src/styles/theme.css`. They follow the phone app's `darkTheme` (`mobile/src/lib/theme.ts`). Change both together. The header above a website page in the app (`mobile/src/app/web.tsx`) takes the page's colors in each mode from `useSitePageColors` in the same file, so change those with the page's `bg-primary`, `text-primary` or `border-secondary`.
- Only the semantic tokens change in dark mode: `bg-primary`, `text-secondary`, `border-secondary`, `bg-brand-solid`, `text-brand-tertiary` and so on. Palette colors such as `text-brand-600`, `bg-mint-50` or `bg-sunshine-100` stay the same in both modes. So prefer a semantic token, and give a palette color its own `dark:` class, such as `bg-sunshine-50 dark:bg-sunshine-400/10`.
- On a brand button (`bg-brand-solid`), use `text-primary_on-brand`, not `text-white`. In dark mode the button is light teal and its text is dark.
- Text on a fill that stays light in both modes, like `bg-mint-500` or `bg-sunshine-400`, needs a palette color such as `text-gray-900`. `text-primary` would turn light.
- A host's event color has a dark pair (`darkFill`, `darkInk` in `src/lib/event-colors.ts`). On the website, use `hostColorVars`, `HOST_FILL` and `HOST_INK` from `src/lib/host-colors.ts`.
- Store photos keep a light tile in dark mode, since most have a white background.
- The phone app's web view gets the phone's setting. iOS passes it through. On Android, WebView reports it from the app's theme, which Expo sets to follow the phone.
- Storybook shows every story in light. A story with `parameters: { theme: "dark" }` shows in dark, and the toolbar's Theme menu shows any story in dark locally. A few page stories have a dark copy. Add one for a new page whose dark mode could break on its own, not for every story.
- Emails stay light. Email apps handle dark mode in their own ways.

## Fonts

- The site's fonts are files in `src/assets/fonts`, loaded with `next/font/local`. Don't use `next/font/google`: it downloads fonts from Google while a page compiles, and Turbopack now and then failed on what Google sent back, which broke every page using that font. [src/assets/fonts/README.md](../../src/assets/fonts/README.md) covers how they load.
- `src/app/site-font-faces.ts` and `src/app/invitation-font-faces.ts` are made by `npm run fonts:update`. To add or change a font, change the list in `src/assets/fonts/update.mjs` and run it.

## Toasts and failed requests

- A toast's colors come from `src/components/ui/sonner.tsx`. Use names that are in `src/styles/theme.css`: with one that isn't, every toast is see-through (`src/lib/toast-colors.test.ts` checks).
- When something finishes and its dialog stays open, say so in the dialog, not only in a toast, which goes away in a few seconds.
- In a component, call a server action through `answerFrom` (`src/lib/action-answer.ts`): `const result = await answerFrom(saveAction(input))`. An action can fail without answering: the connection drops, or the page is from before the last deploy and the server no longer knows its actions. Without `answerFrom`, code after the `await` never runs, and the button stays on "Saving…". With it, `result.error` is a message to show, and the buttons come back on.
- When trying again would do something twice, such as adding an item or emailing guests, pass `MAY_HAVE_SAVED` or words of your own that say where to check first. A page from before a deploy always says to reload, since its action never ran. Where someone writes more than a line or two, pass `SITE_UPDATED_COPY` too, which says to copy it first.
- `answerFrom` throws a redirect again, so an action that calls `redirect()` still opens the next page. In a `catch` of your own, use `noAnswer(thrown, message)`.
- Use `onSubmit` for a form, not `action`. React clears a form after its `action` runs, even when it failed, and holds back "Saving…" until it's done.

## Dropdowns

- A popover that animates in with `duration-150` needs `transition-none` too. Without it, its height limit changes slowly, React Aria measures it too small, and a menu near the bottom of the window is squeezed instead of opening upward.
- A popover that fades out uses `Popover` from `src/components/base/popover.tsx`, not React Aria's own. React Aria's, opened again while it fades out, shows but never gets the keyboard, so Escape does nothing. `e2e/bought-items.spec.ts` covers this.
- Never use a plain `<select>` on the website. The browser draws its menu itself, and it looks out of place. Use `SelectField` (`src/components/base/select/select-field.tsx`), which opens a styled list. For a small filter or sort pill, use `TightSelect`.
- In tests, Playwright's `selectOption` can't pick from these. Use `chooseOption` in `e2e/fixtures.ts`. In a story, click the field's button, then the option in `document.body`, since the list opens outside the story.
- The extension's popup has no React, so it has its own: `dropdown()` in `extension/src/popup/dropdown.ts`. Its button holds the chosen value in `data-value`. Its tests use `chooseOption` and `expectOptions` in `extension/test/extension.ts`.
