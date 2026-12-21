// The name and email on a guest's own RSVP link, filled in and locked, since
// anyone holding the link could change them. The website's is
// src/components/rsvp-guest-identity.tsx. "Not you?" opens the event's plain
// link, except on the signed-in account's own row, which that link would open
// again. "Wrong email?" sends a new address for a host to approve, through the
// website's events.requestEmailChange (@shared/guest-email-change).

import { useState } from "react";
import { Pressable, View } from "react-native";
import type { RsvpGuest } from "@shared/invitation-page-types";
import { canAskForEmailChange, emailChangeProblem } from "@shared/guest-email-change";
import { Button, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { spacing } from "@/lib/theme";

function TextLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={{ alignSelf: "flex-start" }}>
      <Text variant="footnote" tone="tertiary" style={{ textDecorationLine: "underline" }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function GuestIdentity({
  slug,
  token,
  guest,
  onNotYou,
}: {
  slug: string;
  token: string | null;
  guest: RsvpGuest;
  onNotYou: () => void;
}) {
  const { run } = useRunEventAction();
  const [asking, setAsking] = useState(false);
  const [next, setNext] = useState("");
  const [pending, setPending] = useState<string | null>(guest.requestedEmail ?? null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Older servers don't send the email, so there's nothing to show or change.
  const known = guest.email !== undefined;
  const current = guest.email ?? null;
  const canAsk = known && Boolean(token) && canAskForEmailChange(guest);

  async function send() {
    const problem = emailChangeProblem(current, next);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await run("events.requestEmailChange", { slug, token, email: next });
      haptic("success");
      setPending(next.trim().toLowerCase());
      setAsking(false);
      setNext("");
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Field label="Your name" value={guest.name} editable={false} style={{ opacity: 0.6 }} />
        {guest.yours ? null : <TextLink title="Not you?" onPress={onNotYou} />}
      </View>
      {known ? (
        <View style={{ gap: spacing.xs }}>
          <Field label="Email" value={current ?? ""} placeholder="No email yet" editable={false} style={{ opacity: 0.6 }} />
          {pending && !asking ? (
            <Text variant="footnote" tone="tertiary">
              Waiting for the host to approve {pending}.
            </Text>
          ) : null}
          {canAsk && !asking ? (
            <TextLink
              title={pending ? "Use a different email" : current ? "Wrong email?" : "Add your email"}
              onPress={() => {
                setAsking(true);
                setError(null);
              }}
            />
          ) : null}
          {asking ? (
            <View style={{ gap: spacing.sm }}>
              <Field
                label="New email"
                value={next}
                onChangeText={(value) => {
                  setNext(value);
                  setError(null);
                }}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                returnKeyType="send"
                onSubmitEditing={send}
                error={error}
                hint="The host approves it before emails go there."
              />
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm }}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  size="small"
                  onPress={() => {
                    setAsking(false);
                    setNext("");
                    setError(null);
                  }}
                />
                <Button title="Send to host" size="small" loading={sending} onPress={send} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
