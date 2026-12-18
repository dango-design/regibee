import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";

import { AutofillFields } from "@/components/autofill-fields";
import { KeyboardScrollView } from "@/components/keyboard";
import { SocialSignIn } from "@/components/social-sign-in";
import { Button, EmptyState, Field, haptic, Section, SwitchRow, Text } from "@/components/ui";
import { trackSignupOpened } from "@/lib/analytics";
import { signUp } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { currentSignupSource } from "@/lib/signup-source";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";
import { offerToSavePassword } from "../../modules/autofill-save";

export default function SignUpScreen() {
  const theme = useTheme();
  // From the account offer on a guest page (src/components/account-prompt.tsx):
  // the email the guest gave, and the page to come back to.
  const params = useLocalSearchParams<{ email?: string; name?: string; returnTo?: string }>();
  const returnTo = typeof params.returnTo === "string" && params.returnTo ? params.returnTo : undefined;
  // A guest coming from their RSVP or gift has their name and email filled in
  // (AccountPrompt), so they only have to pick a password.
  const [fullName, setFullName] = useState(typeof params.name === "string" ? params.name : "");
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [password, setPassword] = useState("");
  const [findable, setFindable] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  useEffect(() => trackSignupOpened(currentSignupSource()), []);

  async function submit() {
    if (!fullName.trim() || !email.trim()) {
      setError("Enter your name and email.");
      return;
    }
    if (password.length < 6) {
      setError("Use a password of at least 6 characters.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signUp({ fullName, email, password, findable, next: returnTo });
      offerToSavePassword();
      haptic("success");
      // Signed in straight away when the project doesn't ask for email confirmation.
      if (result === "confirm") setCheckEmail(true);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  if (checkEmail) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <EmptyState
          icon="checkCircle"
          title="Check your email"
          message={`We sent a link to ${email.trim()}. Open it to confirm your account, then sign in here.`}
          // The account offer opens this screen on top of a guest page, so
          // back could land there instead of on sign in.
          action={<Button title="Back to sign in" onPress={() => router.dismissTo({ pathname: "/sign-in", params: { email: email.trim() } })} />}
        />
      </View>
    );
  }

  return (
    <KeyboardScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={pageContent({ padding: spacing.xl, gap: spacing.lg }, 480)} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <SocialSignIn />
      <AutofillFields>
        <Field
          label="Your name"
          placeholder="Remi & Max Porter"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          submitBehavior="submit"
        />
        <Field
          ref={emailRef}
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
          autoComplete="new-password"
          textContentType="newPassword"
          hint="At least 6 characters."
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </AutofillFields>
      <Section>
        <SwitchRow
          icon="search"
          label="Let friends find me on Regibee"
          description="People can find you by name or email. Your email is never shown."
          value={findable}
          onValueChange={setFindable}
        />
      </Section>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button title="Create account" onPress={submit} loading={loading} />
      <Text variant="footnote" tone="secondary" style={{ textAlign: "center" }}>
        Our{" "}
        <Text
          variant="footnote"
          tone="tint"
          accessibilityRole="link"
          onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy`)}
        >
          privacy policy
        </Text>{" "}
        says what we keep and how to delete it.
      </Text>
    </KeyboardScrollView>
  );
}
