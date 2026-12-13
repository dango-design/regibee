import { Image } from "expo-image";
import { Link, useLocalSearchParams } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";
import { useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AutofillFields } from "@/components/autofill-fields";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { SocialSignIn } from "@/components/social-sign-in";
import { Button, Field, haptic, Text } from "@/components/ui";
import { signIn, useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";
import { offerToSavePassword } from "../../modules/autofill-save";

export default function SignInScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { hasShareIntent } = useShareIntentContext();
  const { startDemo } = useSession();
  // Filled in by the account offer on a guest page and by sign-up's "Check your email".
  const params = useLocalSearchParams<{ email?: string }>();
  const paramEmail = typeof params.email === "string" ? params.email : "";
  const [email, setEmail] = useState(paramEmail);
  // The screen stays mounted under the pages opened from it, so a new email
  // arrives as a new param. It replaces what's typed when it changes.
  const [lastParamEmail, setLastParamEmail] = useState(paramEmail);
  if (paramEmail !== lastParamEmail) {
    setLastParamEmail(paramEmail);
    if (paramEmail) setEmail(paramEmail);
  }
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      offerToSavePassword();
      haptic("success");
    } catch (e) {
      haptic("warning");
      setError(/invalid login/i.test(errorMessage(e)) ? "That email and password don't match." : errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({
        flexGrow: 1,
        justifyContent: "center",
        padding: spacing.xl,
        paddingTop: insets.top + spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
        gap: spacing.xl,
      }, 480)}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ alignItems: "center", gap: spacing.md }}>
        <Image source={require("@/assets/images/panda.png")} style={{ width: 88, height: 100 }} contentFit="contain" accessibilityIgnoresInvertColors />
        <Text variant="display" style={{ textAlign: "center" }}>
          Regibee
        </Text>
        <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
          Gift lists and invitations for every celebration.
        </Text>
      </View>

      {hasShareIntent ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: theme.tintSoft }}>
          <Icon name="link" size={16} color={theme.tint} />
          <Text variant="footnote" style={{ flex: 1, color: theme.tint }}>
            Sign in and we'll add what you shared.
          </Text>
        </View>
      ) : null}

      <View style={{ gap: spacing.lg }}>
        <SocialSignIn />
        <AutofillFields>
          <Field
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            submitBehavior="submit"
          />
          <Field
            ref={passwordRef}
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </AutofillFields>
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Button title="Sign in" onPress={submit} loading={loading} />
        <Link href="/forgot-password" style={{ alignSelf: "center", padding: spacing.sm }}>
          <Text variant="subhead" tone="tint">
            Forgot your password?
          </Text>
        </Link>
      </View>

      <View style={{ alignItems: "center", gap: spacing.sm }}>
        <Text variant="subhead" tone="secondary">
          New to Regibee?
        </Text>
        <Link href="/sign-up" asChild>
          <Button title="Create an account" variant="secondary" style={{ alignSelf: "stretch" }} />
        </Link>
        {!hasShareIntent ? (
          <Button title="Look around first" variant="ghost" onPress={startDemo} accessibilityLabel="Look around a sample registry first" />
        ) : null}
      </View>
    </KeyboardScrollView>
  );
}
