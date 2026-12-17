// Thanks someone for a gift: the website's dialog (SayThanksDialog in
// src/components/gift-thanks.tsx). The giver gets a heart by email, with the
// words if there are any. A gift's "…" menu on its item's screen opens it, and
// so does Gift activity.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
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
      {!registry.data ? (
        <LoadingState />
      ) : gift && canThankGift(gift) && !gift.thanks ? (
        <ThanksForm registryId={id} gift={gift} />
      ) : (
        <EmptyState icon="gift" title={gift?.thanks ? "Someone already said thanks" : "This gift is gone"} />
      )}
    </>
  );
}

function ThanksForm({ registryId, gift }: { registryId: string; gift: Gift }) {
  const theme = useTheme();
  const say = useSayThanks(registryId);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(body.trim() !== "");

  function send() {
    setError(null);
    say.mutate(
      { gift, body },
      {
        onSuccess: () => {
          haptic("success");
          showToast(`Sent to ${gift.buyer_name}`);
          leave();
          router.back();
        },
        onError: (e) => setError(errorMessage(e)),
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
