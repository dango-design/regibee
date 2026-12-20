// "Mark as gifted": a manager says an item was given and who gave it, as the
// website's dialog does (src/components/mark-gifted-dialog.tsx). It's saved as
// a gift, so it shows in Gift activity, and nobody is emailed. The item's
// long-press card opens it, and so does the gift check-in's tidy-up
// (src/components/gift-check-in-card.tsx), with `tidy`: right after its gifts
// were revealed, an item on a list that hides gifts can be marked too.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RECORDED_GIFT_LIMITS } from "@shared/gifts";

import { leftToMark } from "@/components/item-row";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { Button, EmptyState, Field, haptic, IconButton, Stepper, Text } from "@/components/ui";
import { errorMessage, useRecordGift, useRegistry } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { spacing } from "@/lib/theme";

export default function MarkGiftedScreen() {
  const { id, itemId, tidy } = useLocalSearchParams<{ id: string; itemId: string; tidy?: string }>();
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const registry = useRegistry(id);
  const record = useRecordGift();
  const item = registry.data?.items.find((i) => i.id === itemId);
  const left = item ? leftToMark(item, { tidying: tidy === "1" }) : 0;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // All that's left, until the manager picks fewer.
  const howMany = Math.min(quantity ?? left, Math.max(left, 1));

  const header = (
    <Stack.Screen
      options={{
        title: "Mark as gifted",
        headerLeft:
          Platform.OS === "ios"
            ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
            : undefined,
      }}
    />
  );

  if (registry.data && (!item || left < 1)) {
    return (
      <>
        {header}
        <EmptyState icon="gift" title="Nothing left to mark" message="Every one of this item has been given or reserved." />
      </>
    );
  }

  function submit() {
    if (!item) return;
    setError(null);
    if (!name.trim()) {
      setError("Add who gave it.");
      return;
    }
    record.mutate(
      { item, registryId: id, input: { name, email, note, quantity: howMany } },
      {
        onSuccess: () => {
          haptic("success");
          router.back();
        },
        onError: (e) => setError(errorMessage(e)),
      }
    );
  }

  return (
    <>
      {header}
      <KeyboardScrollView
        bottomOffset={keyboardFooter.bottomOffset}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}
        keyboardShouldPersistTaps="handled"
      >
        {item ? (
          <Text variant="headline" numberOfLines={2}>
            {item.title}
          </Text>
        ) : null}
        <Field
          label="From"
          value={name}
          onChangeText={setName}
          placeholder="Who gave it"
          autoCapitalize="words"
          autoComplete="off"
          maxLength={RECORDED_GIFT_LIMITS.name}
          autoFocus
        />
        <Field
          label="Their email (optional)"
          value={email}
          onChangeText={setEmail}
          placeholder="alex@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={RECORDED_GIFT_LIMITS.email}
          hint="Only emailed if you say thanks."
        />
        {left > 1 ? (
          <View style={{ gap: 6 }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              How many
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Stepper value={howMany} onChange={setQuantity} min={1} max={left} />
              <Text variant="footnote" tone="tertiary">
                {left} of {item?.quantity_needed} left
              </Text>
            </View>
          </View>
        ) : null}
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Opened at the shower"
          maxLength={RECORDED_GIFT_LIMITS.note}
          multiline
        />
      </KeyboardScrollView>
      <KeyboardFooter
        {...keyboardFooter.footerProps}
        style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}
      >
        {error ? (
          <Text variant="footnote" tone="danger" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Button title="Mark as gifted" onPress={submit} loading={record.isPending} disabled={!item} />
      </KeyboardFooter>
    </>
  );
}
