// Sends screen views and app opens to PostHog (analytics).
//
// What people create and give is counted on the website's server
// (src/lib/analytics-server.ts), since the app runs the website's server
// actions. This only adds how people move around the app, and whether guests
// take up the offer of an account. See "Analytics" in
// the root CLAUDE.md.
//
// - Screens are named by their path, cleaned by @shared/analytics-urls, so
//   "item/<id>" goes as "/item/:id". The gift idea screen sends nothing.
// - After sign-in, the account is identified by its Supabase user id only,
//   the same id the server uses, so both land on one person. Never send an
//   email, a name or anything about a gift idea.
// - No touch capture, session replay, surveys or feature flags.
//
// EXPO_PUBLIC_POSTHOG_KEY comes from the build's EAS environment: production
// builds send to the PostHog project, and so do preview and testing builds
// while testers are the app's only users (see "Analytics" in CLAUDE.md).
// Development builds don't have the variable, so they send nothing.

import { usePathname } from "expo-router";
import PostHog from "posthog-react-native";
import { useEffect } from "react";
import { Platform } from "react-native";

import type { AccountPromptContext } from "@shared/account-prompt";
import type { SignupSource } from "@shared/signup-source";
import { isUntrackedPath, scrubEventProperties, scrubPath } from "@shared/analytics-urls";
import { SITE_URL } from "@/lib/supabase";

const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;

export const analytics: PostHog | null =
  key && Platform.OS !== "web"
    ? new PostHog(key, {
        host: "https://us.i.posthog.com",
        captureAppLifecycleEvents: true,
        personProfiles: "identified_only",
        enableSessionReplay: false,
        disableSurveys: true,
        disableRemoteConfig: true,
        preloadFeatureFlags: false,
        sendFeatureFlagEvent: false,
        before_send: (event) => {
          if (!event) return null;
          type Properties = NonNullable<typeof event.properties>;
          const scrub = (properties: Properties) => scrubEventProperties(properties, SITE_URL) as Properties;
          return {
            ...event,
            properties: { ...scrub(event.properties ?? {}), platform: "app" },
            ...(event.$set ? { $set: scrub(event.$set) } : {}),
            ...(event.$set_once ? { $set_once: scrub(event.$set_once) } : {}),
          };
        },
      })
    : null;

/**
 * Counts the offer of an account that a signed-out guest sees after replying
 * or giving a gift (src/components/account-prompt.tsx), as the website does.
 * It goes under the phone's random id, never with anything about the guest.
 */
export function trackOffer(
  event: "account_offer_seen" | "account_offer_closed",
  properties: { context: AccountPromptContext },
): void;
export function trackOffer(
  event: "account_offer_clicked",
  properties: { context: AccountPromptContext; choice: "sign_up" | "log_in" },
): void;
export function trackOffer(event: string, properties: Record<string, string>): void {
  analytics?.capture(event, properties);
}

/** Counts the sign-up screen, with the kind of page that led there, as the website's sign-up page does. */
export function trackSignupOpened(source: SignupSource): void {
  analytics?.capture("signup_opened", { source });
}

/** Sends a screen view each time the app's route changes. */
export function useScreenViews(): void {
  const pathname = usePathname();
  useEffect(() => {
    if (!analytics || !pathname || isUntrackedPath(pathname)) return;
    void analytics.screen(scrubPath(pathname));
  }, [pathname]);
}

/**
 * Ties this phone's events to the signed-in account, by user id only, and
 * starts a new anonymous id on sign-out. The demo account counts as signed out.
 *
 * `isReady` is false until the saved session has been read. Until then, nobody
 * knows whether someone is signed in, so this does nothing.
 *
 * Only a phone that was tied to an account gets a new id. Starting one on every
 * signed-out launch would count one person as many.
 */
export function useAnalyticsAccount(userId: string | null, isReady: boolean): void {
  useEffect(() => {
    if (!analytics || !isReady) return;
    const posthog = analytics;
    let current = true;
    // The saved ids are read from storage, so wait for them.
    void posthog.ready().then(() => {
      if (!current) return;
      if (userId) posthog.identify(userId);
      else if (posthog.getDistinctId() !== posthog.getAnonymousId()) posthog.reset();
    });
    return () => {
      current = false;
    };
  }, [userId, isReady]);
}
