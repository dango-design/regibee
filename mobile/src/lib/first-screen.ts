// The app always has a first screen under every other one, so back from any
// page leads somewhere: Home when signed in, and sign-in when signed out.
//
// A link can start the app on a page of its own, such as an invitation tapped
// in a text message. `anchor` in src/app/_layout.tsx puts the tabs under it.
// The tabs need an account, though (Stack.Protected). When the app opens, and
// when someone signs in or out, Expo Router takes away the screens they can't
// open and puts nothing in their place. That left two people on a page with
// no back arrow and no tabs, where Android's back button closes the app: a
// signed-out guest who tapped a link, and one who then signed up from that page.
//
// tests/launch.test.tsx checks all of this, so it fails if an Expo Router
// update changes how it works.

import { isActionHandled, type NavigationState, type Stack, type StackActionType } from "expo-router";
import type { ComponentProps } from "react";

/** The two first screens. The guards in src/app/_layout.tsx allow one at a time. */
const HOME = "(tabs)";
const SIGN_IN = "sign-in";

type RouterOverride = NonNullable<ComponentProps<typeof Stack>["UNSTABLE_router"]>;

/** For the root Stack's UNSTABLE_router. */
export const keepFirstScreen: RouterOverride = (original) => ({
  getStateForAction(state, action, options) {
    const stackAction = action as unknown as StackActionType;

    // Someone just signed in or up from a guest page, so Expo Router replaces
    // the sign-in screen with Home. Home is already at the bottom, so take the
    // screen away instead, which shows the page again. Home is never under a
    // sign-in screen at any other time.
    const signedInOverPage = state.index > 0 && state.routes[0].name === HOME && SIGNED_OUT_ONLY.includes(state.routes[state.index].name);
    if (stackAction.type === "REPLACE" && stackAction.payload.name === HOME && signedInOverPage) {
      const { routes, index } = state;
      return {
        state: { ...state, index: index - 1, routes: routes.filter((_, i) => i !== index) },
        affectedRouteKey: routes[index - 1].key,
      };
    }

    const result = original.getStateForAction(state, action, options);
    if (stackAction.type !== "REMOVE_ROUTES" || !isActionHandled(result)) return result;
    return { ...result, state: withFirstScreen(result.state, stackAction.payload.routeNames) };
  },
});

/** The screens that only open signed out (the last Stack.Protected in src/app/_layout.tsx). */
const SIGNED_OUT_ONLY = [SIGN_IN, "sign-up", "forgot-password"];

/**
 * `state` with Home or sign-in at the bottom, once Expo Router has taken away
 * the `closed` screens, the ones the person can't open. It leaves the screen
 * that's showing, even a closed one, and then replaces that itself.
 */
function withFirstScreen<State extends NavigationState>(state: State, closed: string[]): State {
  const first = closed.includes(HOME) ? SIGN_IN : HOME;
  // The rest are screens loaded ahead of time, which aren't open yet.
  const open = state.routes.slice(0, state.index + 1);
  const ahead = state.routes.slice(state.index + 1);
  const top = open[open.length - 1];
  // Signing out on a screen that needs an account goes to sign-in, with no
  // pages left under it. A closed screen on its own becomes the first screen.
  if (closed.includes(top.name) && (first === SIGN_IN || open.length === 1)) {
    return { ...state, index: 0, routes: [top, ...ahead] };
  }
  if (open[0].name === first) return state;
  // Expo Router gives a route without a key its key, right after this.
  const bottom = { name: first } as State["routes"][number];
  return { ...state, index: open.length, routes: [bottom, ...open, ...ahead] };
}
