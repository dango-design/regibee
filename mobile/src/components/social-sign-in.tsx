// "Continue with Google" and "Continue with Apple" on the sign-in and sign-up
// screens, like the website's (src/components/social-sign-in.tsx there). Shows
// only the providers turned on in Supabase, and nothing when there are none.
//
// On an iPhone or iPad, Apple's button is the system's own, as Apple's review
// guidelines ask. A new account made this way starts out of search, as on the
// website: the person never saw sign-up's "Let friends find me" switch. The
// buttons have their own line about the terms, since both can make an account
// and sign-up's line is under its form, off the bottom of a phone's screen.

import * as AppleAuthentication from "expo-apple-authentication";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text as RNText, useColorScheme, View } from "react-native";

import { PROVIDER_LABELS, type SignInProvider } from "@shared/sign-in-providers";

import { AgreeToTerms } from "@/components/agree-to-terms";
import { haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { NATIVE_APPLE, signInWithProvider, useSignInProviders } from "@/lib/social-sign-in";
import { radius, spacing, useTheme } from "@/lib/theme";

const HEIGHT = 52;

export function SocialSignIn() {
  const theme = useTheme();
  const dark = useColorScheme() === "dark";
  const providers = useSignInProviders();
  const [busy, setBusy] = useState<SignInProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (providers.length === 0) return null;

  async function start(provider: SignInProvider) {
    setBusy(provider);
    setError(null);
    try {
      // On success the session changes, and the sign-in screens go away.
      const result = await signInWithProvider(provider);
      if (result === "signed-in") haptic("success");
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.md }}>
        {providers.map((provider) =>
          provider === "apple" && NATIVE_APPLE ? (
            <AppleAuthentication.AppleAuthenticationButton
              key={provider}
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              // Black on the light screen, white on the dark one.
              buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radius.md}
              style={{ height: HEIGHT, opacity: busy ? 0.45 : 1 }}
              onPress={() => {
                if (!busy) start(provider);
              }}
            />
          ) : (
            <ProviderButton key={provider} provider={provider} busy={busy === provider} disabled={busy !== null} onPress={() => start(provider)} />
          ),
        )}
      </View>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <AgreeToTerms by="continuing" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
        <Text variant="footnote" tone="secondary">
          or
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      </View>
    </View>
  );
}

function ProviderButton({ provider, busy, disabled, onPress }: { provider: SignInProvider; busy: boolean; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  const label = PROVIDER_LABELS[provider];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => ({
        height: HEIGHT,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        opacity: disabled && !busy ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={theme.text} />
      ) : (
        <>
          <Image
            source={{ uri: `data:image/svg+xml;base64,${btoa(provider === "google" ? GOOGLE_LOGO : appleLogo(theme.text))}` }}
            style={{ width: 20, height: 20 }}
            accessibilityIgnoresInvertColors
          />
          <RNText style={{ color: theme.text, fontSize: 17, fontWeight: "600" }}>{label}</RNText>
        </>
      )}
    </Pressable>
  );
}

// Google's "G" in its own colors, as its branding guidelines ask. The same
// drawing as the website's.
const GOOGLE_LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
  '<path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/>' +
  '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>' +
  '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>' +
  '<path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/>' +
  "</svg>";

// Apple's logo in the text color, for Android, where there's no system button.
function appleLogo(color: string) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}">` +
    '<path d="M16.37 12.73c-.02-2.3 1.88-3.41 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.84-3.49.84-.72 0-1.83-.82-3.01-.8-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.59-.75 2.99-.75 1.39 0 1.79.75 3.01.72 1.24-.02 2.03-1.13 2.79-2.25.88-1.29 1.24-2.53 1.26-2.6-.03-.01-2.42-.93-2.45-3.71zM14.08 5.98c.64-.77 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.77-.97 2.82 1.03.08 2.07-.52 2.71-1.28z"/>' +
    "</svg>"
  );
}
