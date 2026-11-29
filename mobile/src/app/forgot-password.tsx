import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { AutofillFields } from "@/components/autofill-fields";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, EmptyState, Field, Text } from "@/components/ui";
import { sendPasswordReset } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    if (!email.trim()) {
      setError("Enter your email.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  // Worded so it doesn't say whether the address has an account. "Try again"
  // keeps the address, so they can see what they typed and fix it.
  if (sent) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <EmptyState
          icon="checkCircle"
          title="Check your email"
          message={`If there's an account for ${email.trim()}, we sent it a link to set a new password.`}
          action={
            <View style={{ alignItems: "center", gap: spacing.sm }}>
              <Button title="Back to sign in" onPress={() => router.back()} />
              <Text variant="subhead" tone="secondary" style={{ marginTop: spacing.md }}>
                Didn't receive it?
              </Text>
              <Button title="Try again" variant="ghost" onPress={() => setSent(false)} />
            </View>
          }
        />
      </View>
    );
  }

  return (
    <KeyboardScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.xl, gap: spacing.lg }, 480)}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text variant="callout" tone="secondary">
        We'll email you a link to set a new password.
      </Text>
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
          returnKeyType="send"
          onSubmitEditing={submit}
          autoFocus
        />
      </AutofillFields>
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      <Button title="Send reset link" onPress={submit} loading={loading} />
    </KeyboardScrollView>
  );
}
