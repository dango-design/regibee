// The account's email address, and changing it: the website's "Email address"
// card on the Account page (src/components/email-change-form.tsx), with the
// same words and rules (src/lib/account-email.ts on the website).
//
// Supabase emails a link to the new address, and the address changes when
// it's opened. The link opens the website in a browser, so this screen looks
// again whenever the app comes back to the front.

import { useEffect, useState } from "react";
import { AppState, View } from "react-native";

import {
  EMAIL_CHANGE_REDIRECT,
  EMAIL_CHANGE_WORDS as WORDS,
  emailChangeError,
  newEmailProblem,
  pendingEmailText,
} from "@shared/account-email";

import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Card, ErrorState, Field, haptic, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useAccountPage, useRunPeopleAction, useSessionEmailSync } from "@/lib/people-data";
import { SITE_URL, supabase } from "@/lib/supabase";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EmailScreen() {
  const theme = useTheme();
  const page = useAccountPage();
  const { run } = useRunPeopleAction();
  const email = page.data?.email;
  useSessionEmailSync(email?.address);

  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<"send" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentAgain, setSentAgain] = useState(false);

  // Back from the browser, where the link was opened.
  const refetch = page.refetch;
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  if (!page.data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  // An older website doesn't send the address.
  if (!email) return <ErrorState message="Change your email address on regibee.com for now." />;

  async function send(address: string, again = false) {
    setBusy("send");
    setError(null);
    setSentAgain(false);
    try {
      const { error: refused } = await supabase.auth.updateUser(
        { email: address },
        { emailRedirectTo: `${SITE_URL}${EMAIL_CHANGE_REDIRECT}` },
      );
      if (refused) {
        setError(emailChangeError(refused));
        return;
      }
      haptic("success");
      setEditing(false);
      setTyped("");
      setSentAgain(again);
      await page.refetch();
    } catch {
      setError(emailChangeError({}));
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setBusy("cancel");
    setError(null);
    setSentAgain(false);
    try {
      const result = await run<{ error?: string }>("accountEmail.cancelEmailChange");
      if (result?.error) setError(result.error);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function submit() {
    const address = typed.trim();
    const problem = newEmailProblem(email!.address, address);
    if (problem) setError(problem);
    else send(address);
  }

  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
    >
      <Card>
        <Text variant="callout" style={{ fontWeight: "600" }} selectable>
          {email.address}
        </Text>

        {email.pending && !editing ? (
          <View style={{ gap: spacing.md }} accessibilityLiveRegion="polite">
            <Text variant="footnote" tone="secondary">
              {pendingEmailText(email)}
            </Text>
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" }}>
              <Button
                title={WORDS.sendAgain}
                size="small"
                variant="secondary"
                loading={busy === "send"}
                disabled={busy !== null}
                onPress={() => send(email.pending!, true)}
              />
              <Button
                title={WORDS.cancelChange}
                size="small"
                variant="ghost"
                loading={busy === "cancel"}
                disabled={busy !== null}
                onPress={cancel}
              />
              {sentAgain ? (
                <Text variant="footnote" tone="tertiary">
                  Sent
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {editing ? (
          <>
            <Field
              label={WORDS.field}
              hint={WORDS.hint}
              value={typed}
              onChangeText={(value) => {
                setTyped(value);
                setError(null);
              }}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={submit}
            />
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
              <Button title={WORDS.send} size="medium" loading={busy === "send"} disabled={busy !== null} onPress={submit} />
              <Button
                title="Cancel"
                size="medium"
                variant="ghost"
                disabled={busy !== null}
                onPress={() => {
                  setEditing(false);
                  setTyped("");
                  setError(null);
                }}
              />
            </View>
          </>
        ) : !email.pending ? (
          <Button title={WORDS.change} size="medium" variant="secondary" onPress={() => setEditing(true)} style={{ alignSelf: "flex-start" }} />
        ) : null}

        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </Card>
    </KeyboardScrollView>
  );
}
