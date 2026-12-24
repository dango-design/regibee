// Thanks someone for a gift: the website's dialog (SayThanksDialog in
// src/components/gift-thanks.tsx). The giver gets a heart by email, with the
// words if there are any. A gift's "…" menu on its item's screen opens it, and
// so does Gift activity.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";

import { canThankGift, MAX_THANKS_LENGTH } from "@shared/gift-thanks";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { showToast } from "@/components/toast";
import { Button, EmptyState, Field, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage, useRegistry, useSayThanks } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";
import type { Gift } from "@/lib/types";

export default function SayThanksScreen() {
  const { id, giftId } = useLocalSearchParams<{ id: string; giftId: string }>();
  const registry = useRegistry(id);
  const gift = registry.data?.gifts.find((g) => g.id === giftId);
  // The list loads again before a send is done, with this thank-you in it. The
  // form stays until then, or nothing would be left to close the screen.
  const [sending, setSending] = useState<Gift | null>(null);
  // The round-up can know a gift that isn't in the phone's copy of the list
  // yet. So the list loads again before this says the gift is gone.
  const missing = Boolean(registry.data) && !gift;
  const [looked, setLooked] = useState(false);
  const { refetch } = registry;
  useEffect(() => {
    if (missing && !looked) void refetch().finally(() => setLooked(true));
  }, [missing, looked, refetch]);
  const toThank = sending ?? (gift && canThankGift(gift) && !gift.thanks ? gift : null);

  return (
    <>
      <Stack.Screen
        options={{
          title: "Say thanks",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      {!registry.data || (missing && !looked && !sending) ? (
        <LoadingState />
      ) : toThank ? (
        <ThanksForm registryId={id} gift={toThank} onSending={setSending} />
      ) : (
        <EmptyState icon="gift" title={gift?.thanks ? "Someone already said thanks" : "This gift is gone"} />
      )}
    </>
  );
}

function ThanksForm({
  registryId,
  gift,
  onSending,
}: {
  registryId: string;
  gift: Gift;
  /** The gift while its thank-you is on its way, and null again if that failed. */
  onSending: (gift: Gift | null) => void;
}) {
  const theme = useTheme();
  const say = useSayThanks(registryId);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(body.trim() !== "");

  function send() {
    setError(null);
    onSending(gift);
    say.mutate(
      { gift, body },
      {
        onSuccess: () => {
          haptic("success");
          showToast(`Sent to ${gift.buyer_name}`);
          leave();
          router.back();
        },
        onError: (e) => {
          onSending(null);
          setError(errorMessage(e));
        },
      }
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <Button title="Send" size="small" loading={say.isPending} onPress={send} /> }} />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        <Text variant="headline">Thank {gift.buyer_name}</Text>
        {gift.message ? (
          <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}>
            <Text variant="subhead" tone="secondary">
              “{gift.message}”
            </Text>
          </View>
        ) : null}
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Field
          label="Message (optional)"
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus
          maxLength={MAX_THANKS_LENGTH}
          placeholder="Thank you so much! We love it."
          hint="Leave it empty to send just a ❤️."
        />
        <PreviewEmailToggle action="emailPreviews.previewGiftThanks" args={[gift.id, registryId, { body }]} />
      </KeyboardScrollView>
    </>
  );
}
