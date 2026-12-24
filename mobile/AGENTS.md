This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Regibee

- Read [README.md](README.md), the root [CLAUDE.md](../CLAUDE.md) and [.claude/rules/mobile-app.md](../.claude/rules/mobile-app.md) (Claude Code loads that one by itself) first, then the file in `.claude/rules` for the feature you are changing. The root CLAUDE.md lists them under "Rules by area". The app uses the production database, like the website. Use "Look around first" (the demo) to try changes without touching real data.
- Reads and changes live in `src/lib/*-data.ts`: lists in `data.ts`, list settings in `settings-data.ts`, Saved in `saved-data.ts`, events and groups in `events-data.ts`, following and account settings in `people-data.ts`, the gift history in `gift-history-data.ts`, someone else's list in `public-list-data.ts`. Most call the website's page loaders and server actions through `src/lib/api.ts` (see [.claude/rules/mobile-app.md](../.claude/rules/mobile-app.md)). Lists also have a demo branch in `src/lib/demo.ts`: add one when you add a list change. Saved's items and gift ideas come from `src/lib/demo.ts` too. Events, an event's page, Friends, Saved → Given and Home's Coming up, follow requests, RSVPs, friends' new items and birthdays in the demo come from the website's demo loaders (`demoEventsTab`, `demoEventPage`, `demoFollowingTab`, `demoGiftsGiven`, `demoHome` in `src/lib/demo-app-loaders.ts` on the website), and their changes say "This is the demo" (`DEMO_NOT_SAVED`).
- `npm run check` must pass: the App update workflow's paths cover every website file the app imports, product reader up to date, types, and a full iOS and Android bundle. So must `npm test`, which checks the screen the app opens on (see "Tests" in README.md).
