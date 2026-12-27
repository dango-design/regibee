import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque/800ExtraBold";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from "expo-router";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Alert, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ToastHost } from "@/components/toast";
import { useAnalyticsAccount, useScreenViews } from "@/lib/analytics";
import { useReturnAfterSignIn } from "@/lib/account-return";
import { AuthProvider, useSession } from "@/lib/auth";
import { useOpenTappedNotification } from "@/lib/notifications";
import { useOtaUpdateChecks } from "@/lib/ota-update";
import { usePlayUpdateChecks } from "@/lib/play-update";
import { QueryProvider } from "@/lib/query";
import { opensDesigner } from "@/lib/event-form-parts";
import { keepFirstScreen } from "@/lib/first-screen";
import { fonts, useTheme } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

/**
 * Puts Home under a page that a link started the app on, such as an invitation
 * tapped in a text message, so back goes there and not out of the app. Signed
 * out, keepFirstScreen puts sign-in there instead (src/lib/first-screen.ts).
 */
export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });

  return (
    // Dragging rows into order (react-native-reorderable-list) needs Gesture
    // Handler's root view around the whole app.
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Shares are cleared once the owner saves or cancels them, not when the
          app goes to the background, so a share isn't lost while they sign in. */}
      <ShareIntentProvider options={{ resetOnBackground: false, disabled: Platform.OS === "web" }}>
        {/* Lets KeyboardAwareScrollView keep the field being typed in above the
            keyboard. Android doesn't shrink an edge-to-edge app for it. */}
        <KeyboardProvider>
          <QueryProvider>
            <AuthProvider>
              <RootNavigator ready={fontsLoaded || Boolean(fontError)} />
            </AuthProvider>
          </QueryProvider>
          {/* Draws showToast's messages over every screen (src/components/toast.tsx). */}
          <ToastHost />
        </KeyboardProvider>
      </ShareIntentProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator({ ready }: { ready: boolean }) {
  const { session, demo, isReady } = useSession();
  const theme = useTheme();
  const signedIn = Boolean(session) || demo;
  useScreenViews();
  useAnalyticsAccount(session?.user.id ?? null, isReady);
  // After signing up or logging in from the account offer on a guest page,
  // opens that page again.
  useReturnAfterSignIn(session?.user.id ?? null, isReady);
  // Waits for the navigator below to be on screen.
  useOpenTappedNotification(Boolean(session) && ready && isReady);
  // Asks Google Play whether a newer build is out (Android only).
  usePlayUpdateChecks();
  // Checks for an over-the-air update when the app comes back to the front.
  useOtaUpdateChecks();

  useEffect(() => {
    if (ready && isReady) SplashScreen.hideAsync();
  }, [ready, isReady]);

  if (!ready || !isReady) return null;

  const base = theme.dark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.tint,
      background: theme.background,
      card: theme.background,
      text: theme.text,
      border: theme.border,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <ShareRouter signedIn={Boolean(session)} />
      <Stack
        UNSTABLE_router={keepFirstScreen}
        screenOptions={{
          headerTintColor: theme.tint,
          headerTitleStyle: { fontFamily: fonts.displayMedium, color: theme.text },
          headerLargeTitleStyle: { fontFamily: fonts.display, color: theme.text },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        {/* Keep redirectTo. Signed out, the app would otherwise open on the
            allowed screen with the shortest name, which is "web": the
            website's home page, with no way to sign in. */}
        <Stack.Protected guard={signedIn} redirectTo="/sign-in">
          {/* The title is what VoiceOver reads for the back button on the
              screen over this one. It isn't "Home", since that screen can
              open from any tab. */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Back" }} />
          {/* Every screen past a tab's first one opens here, on top of the
              tabs, not inside a tab. Then back always returns to the screen
              it was opened from, whichever tab or page that was. A screen
              inside a tab can be opened from another tab or a website page,
              and back from it would go to that tab's own first screen. */}
          <Stack.Screen name="registry/[id]/index" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
          {/* A list's Settings, and a screen for each of its rows. */}
          <Stack.Screen name="registry/[id]/settings/index" options={{ title: "Settings", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/details" options={{ title: "Details", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/sharing" options={{ title: "Sharing", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/reserved" options={{ title: "Reserved gifts", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/about" options={{ title: "About", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/payments" options={{ title: "Payments", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/shipping" options={{ title: "Shipping address", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/categories" options={{ title: "Categories", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/stores" options={{ title: "Store registries", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/settings/managers" options={{ title: "Managers", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/checklist" options={{ title: "Checklist", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/checklist-entry" options={{ presentation: "modal", title: "Checklist" }} />
          <Stack.Screen name="registry/[id]/checklist-picks" options={{ presentation: "modal", title: "Checklist" }} />
          <Stack.Screen name="registry/[id]/mark-gifted" options={{ presentation: "modal", title: "Mark as gifted" }} />
          <Stack.Screen name="registry/[id]/edit-gift" options={{ presentation: "modal", title: "Edit gift details" }} />
          <Stack.Screen name="registry/[id]/say-thanks" options={{ presentation: "modal", title: "Say thanks" }} />
          <Stack.Screen name="registry/[id]/suggestions" options={{ title: "Suggestions Inbox", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/perks" options={{ title: "Store perks", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/gifts" options={{ title: "Gift activity", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="registry/[id]/check" options={{ title: "Items to check", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="events/[eventId]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="events/group/[groupId]" options={{ title: "Group", headerBackButtonDisplayMode: "minimal" }} />
          {/* Opens from the avatar at the top right of Home. */}
          <Stack.Screen name="account/index" options={{ title: "Account", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/profile" options={{ title: "Your profile", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/gift-profile" options={{ title: "Gift profile", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/address" options={{ title: "Shipping address", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/email" options={{ title: "Email address", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/password" options={{ title: "Password", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="account/follows" options={{ title: "Follows", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="add" options={{ presentation: "modal", title: "Add an item" }} />
          <Stack.Screen name="item/[id]" options={{ presentation: "modal", title: "Edit item" }} />
          <Stack.Screen name="new-registry" options={{ presentation: "modal", title: "New registry" }} />
          <Stack.Screen name="fund" options={{ presentation: "modal", title: "Gift fund" }} />
          <Stack.Screen name="idea" options={{ presentation: "modal", title: "Gift idea" }} />
          {/* The gift history: the Friends tab's Gifts view opens these. */}
          <Stack.Screen name="gifts/[entry]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="gifts/round-up/[key]/index" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="gifts/round-up/[key]/thanks" options={{ title: "Say thanks", headerBackButtonDisplayMode: "minimal" }} />
          <Stack.Screen name="gifts/gift" options={{ presentation: "modal", title: "Add a gift" }} />
          <Stack.Screen name="gifts/people" options={{ presentation: "modal", title: "Edit people" }} />
          <Stack.Screen name="gifts/same-person" options={{ presentation: "modal", title: "Same person" }} />
          <Stack.Screen name="gifts/partner" options={{ presentation: "modal", title: "Your partner" }} />
          <Stack.Screen name="new" options={{ presentation: "modal", title: "Start something new" }} />
          {/* "Edit design" opens the invitation designer here, which fills the screen and has its own header. */}
          <Stack.Screen
            name="event-form"
            options={({ route }) =>
              opensDesigner(route.params)
                ? { presentation: "fullScreenModal", headerShown: false, title: "Invitation" }
                : { presentation: "modal", title: "Plan an event" }
            }
          />
          {/* One guest's details on an event's guest list, or their family's, opened from their row. */}
          <Stack.Screen name="event-guest" options={{ presentation: "modal", title: "Guest" }} />
          {/* The forms behind Edit and Edit family, and an email to that guest. */}
          <Stack.Screen name="event-guest-edit" options={{ presentation: "modal", title: "Edit guest" }} />
          <Stack.Screen name="event-family-edit" options={{ presentation: "modal", title: "Edit family" }} />
          <Stack.Screen name="event-guest-message" options={{ presentation: "modal", title: "Message" }} />
          {/* Dragging the guest list into the hosts' own order, from its "…" menu. */}
          <Stack.Screen name="event-guests-reorder" options={{ presentation: "modal", title: "Reorder guests" }} />
          {/* Emailing guests an invitation, a save the date, a reminder or a message. A sent one opens in event-email. */}
          <Stack.Screen name="event-send" options={{ presentation: "modal", title: "Email guests" }} />
          {/* From the Messages tab: the note in the day-before reminder, and the words of a message on the invitation. */}
          <Stack.Screen name="event-day-before" options={{ presentation: "modal", title: "Day-before reminder" }} />
          <Stack.Screen name="event-message-edit" options={{ presentation: "modal", title: "Edit message" }} />
          {/* What guests did with their invitation, newest first. */}
          <Stack.Screen name="event-activity" options={{ presentation: "modal", title: "Activity" }} />
          {/* Copying an event to a new date, from its "…" menu. */}
          <Stack.Screen name="event-plan-again" options={{ presentation: "modal", title: "Plan it again" }} />
          <Stack.Screen name="event-email" options={{ presentation: "modal", title: "The email" }} />
          <Stack.Screen name="saved-item" options={{ presentation: "formSheet", title: "Lists", sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true }} />
          <Stack.Screen name="place-items" options={{ presentation: "modal", title: "Add to list" }} />
          <Stack.Screen name="inspiration" options={{ presentation: "modal", title: "Inspiration" }} />
          <Stack.Screen name="share" options={{ presentation: "modal", title: "Add to Regibee", gestureEnabled: false }} />
          {/* Home opens it once when there are updates the account hasn't seen. */}
          <Stack.Screen name="whats-new" options={{ presentation: "modal", title: "What's new" }} />
        </Stack.Protected>
        {/* Signed in or out: a link to a list or an invitation opens here
            either way. Signed out, the page shows as it does to guests. */}
        <Stack.Screen name="web" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        {/* An invitation, at the website's own path, signed in or out. */}
        <Stack.Screen name="e/[slug]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        {/* Someone else's list, at the website's own path, signed in or out. */}
        <Stack.Screen name="r/[slug]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        {/* Someone's profile, at the website's own path, signed in or out. */}
        <Stack.Screen name="u/[profile]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        {/* A group gift, at the website's own path, signed in or out. */}
        <Stack.Screen name="group-gift/[token]" options={{ title: "Group gift", headerBackButtonDisplayMode: "minimal" }} />
        {/* Emailed and shared links, at the website's own paths. Signed out,
            they say what they're for and ask to sign in. */}
        <Stack.Screen name="invite/[token]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Screen name="host-invite/[token]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Screen name="follow-invite/[token]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Screen name="list-request/[token]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Screen name="address-request/[id]" options={{ title: "", headerBackButtonDisplayMode: "minimal" }} />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ headerShown: false, title: "Sign in" }} />
          <Stack.Screen name="sign-up" options={{ title: "Create an account" }} />
          <Stack.Screen name="forgot-password" options={{ title: "Reset your password" }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

/**
 * Opens the add form when someone shares a product to Regibee from another
 * app. A share that arrives while signed out waits until they sign in.
 *
 * On iPhone the share opens a link that already lands on the share screen. On
 * Android the app comes to the front on whatever screen it was on, and this
 * moves it to the share screen. It does that once for each share: sharing
 * again opens the form again, and leaving it with the back button doesn't
 * bring it straight back.
 */
function ShareRouter({ signedIn }: { signedIn: boolean }) {
  const { shareIntent, hasShareIntent, error, resetShareIntent } = useShareIntentContext();
  const pathname = usePathname();
  // Each share arrives as a new object.
  const opened = useRef<object | null>(null);
  const shownError = useRef<string | null>(null);

  useEffect(() => {
    if (!hasShareIntent || !signedIn || opened.current === shareIntent) return;
    opened.current = shareIntent;
    if (pathname !== "/share") router.navigate("/share");
  }, [hasShareIntent, signedIn, shareIntent, pathname]);

  // The share library reports a share it can't read as an error. On Android
  // that's any text not labeled as plain text. Say so instead of doing nothing.
  useEffect(() => {
    if (!error) {
      shownError.current = null;
      return;
    }
    if (shownError.current === error) return;
    shownError.current = error;
    Alert.alert(
      "Couldn't read what you shared",
      `Copy the product's link and add it on your registry instead.\n\n(${error})`,
    );
    // Clear it so the same failure shows again next time, unless that would
    // drop a share that's waiting.
    if (!hasShareIntent) resetShareIntent(false);
  }, [error, hasShareIntent, resetShareIntent]);

  return null;
}
