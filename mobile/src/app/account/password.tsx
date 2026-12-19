// Changing the account's password, or setting a first one on an account made
// with Google or Apple: the website's "Password" card on the Account page
// (src/components/password-change-form.tsx), with the same words and rules
// (src/lib/account-password.ts on the website).

import { router } from "expo-router";
import { useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";

import {
  PASSWORD_WORDS as WORDS,
  passwordChangeError,
  passwordLinkError,
  passwordProblem,
} from "@shared/account-password";

import { offerToSavePassword } from "../../../modules/autofill-save";
import { AutofillFields } from "@/components/autofill-fields";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, EmptyState, ErrorState, Field, haptic, LoadingState, Text } from "@/components/ui";
import { changeAccountPassword, sendPasswordReset } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { useAccountPage } from "@/lib/people-data";
import { spacing, useTheme } from "@/lib/theme";

export default function PasswordScreen() {
  const theme = useTheme();
  const page = useAccountPage();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<"save" | "link" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ title: string; message?: string } | null>(null);
  const nextRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  // First, so the message stays while the Account page loads again.
  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <EmptyState
          icon="checkCircle"
          title={done.title}
          message={done.message}
          action={<Button title="Done" onPress={() => router.back()} />}
        />
      </View>
    );
  }
  if (!page.data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  const { email, hasPassword } = page.data;
  // An older website doesn't say whether there's a password.
  if (!email || hasPassword === undefined) {
    return <ErrorState message="Change your password on regibee.com for now." />;
  }
  const address = email.address;

  async function save() {
    if (busy) return;
    const typed = { current: hasPassword ? current : null, next, confirm };
    const problem = passwordProblem(typed);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy("save");
    setError(null);
    const failed = await changeAccountPassword({ email: address, current: typed.current, next }).catch(() =>
      passwordChangeError({}),
    );
    setBusy(null);
    if (failed) {
      setError(failed);
      return;
    }
    haptic("success");
    offerToSavePassword();
    setDone({ title: "Password changed" });
    // It has a password now, and a waiting email address change has ended.
    page.refetch();
  }

  async function sendLink() {
    setBusy("link");
    setError(null);
    try {
      await sendPasswordReset(address);
      setDone({ title: "Check your email", message: WORDS.linkSent(address) });
    } catch (e) {
      setError(passwordLinkError(e as { status?: number }));
    } finally {
      setBusy(null);
    }
  }

  // Clears the message about the last try as soon as someone types again.
  const typing = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError(null);
  };

  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 120 })}
    >
      {hasPassword ? null : (
        <Text variant="callout" tone="secondary">
          {WORDS.none}
        </Text>
      )}
      <AutofillFields>
        {hasPassword ? (
          <Field
            label={WORDS.current}
            value={current}
            onChangeText={typing(setCurrent)}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="next"
            onSubmitEditing={() => nextRef.current?.focus()}
            submitBehavior="submit"
          />
        ) : null}
        <Field
          ref={nextRef}
          label={WORDS.next}
          value={next}
          onChangeText={typing(setNext)}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          hint={WORDS.nextHint}
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          submitBehavior="submit"
        />
        <Field
          ref={confirmRef}
          label={WORDS.confirm}
          value={confirm}
          onChangeText={typing(setConfirm)}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={save}
        />
      </AutofillFields>
      <Text variant="footnote" tone="secondary">
        {WORDS.signsOut}
      </Text>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        title={hasPassword ? WORDS.change : WORDS.set}
        loading={busy === "save"}
        disabled={busy !== null}
        onPress={save}
      />
      {hasPassword ? (
        <Button title={WORDS.forgot} variant="ghost" loading={busy === "link"} disabled={busy !== null} onPress={sendLink} />
      ) : null}
    </KeyboardScrollView>
  );
}
