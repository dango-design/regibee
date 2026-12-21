// Fixes a gift's details, such as after a guest says they made a mistake, as
// the website's dialog does (src/components/item-gifts.tsx): first the form,
// then what's about to change, before and after. Nobody is emailed. A gift's
// "…" menu on its item's screen opens it, and so does Gift activity.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  canEditGift,
  checkGiftEdit,
  giftDay,
  giftDayToIso,
  giftEditChanges,
  giftNoteLabel,
  isOpenReservation,
  leftToMarkGifted,
  mostForGift,
  RECORDED_GIFT_LIMITS,
  type GiftEditInput,
} from "@shared/gifts";

import { DateField } from "@/components/date-field";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { Button, EmptyState, Field, haptic, IconButton, LoadingState, Section, Stepper, Text } from "@/components/ui";
import { errorMessage, useRegistry, useUpdateGift } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { spacing } from "@/lib/theme";
import type { Gift, Item } from "@/lib/types";

export default function EditGiftScreen() {
  const { id, giftId } = useLocalSearchParams<{ id: string; giftId: string }>();
  const registry = useRegistry(id);
  const gift = registry.data?.gifts.find((g) => g.id === giftId);
  const item = registry.data?.items.find((i) => i.id === gift?.registry_item_id);

  return (
    <>
      <Stack.Screen
        options={{
          title: "Edit gift details",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      {!registry.data ? (
        <LoadingState />
      ) : gift && item && canEditGift(gift) ? (
        <EditGift registryId={id} gift={gift} item={item} detailsOnly={registry.data.reservationsHidden || Boolean(item.giftsHidden)} />
      ) : (
        <EmptyState icon="gift" title="This gift is gone" message="It may have been cancelled on another device." />
      )}
    </>
  );
}

function EditGift({
  registryId,
  gift,
  item,
  detailsOnly,
}: {
  registryId: string;
  gift: Gift;
  item: Item;
  /** Gifts on the list are hidden from its owner, so the count and the day can't change (checkGiftEdit). */
  detailsOnly: boolean;
}) {
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const update = useUpdateGift(registryId);
  const savedDay = giftDay(gift.created_at);
  const [name, setName] = useState(gift.buyer_name);
  const [email, setEmail] = useState(gift.buyer_email ?? "");
  const [note, setNote] = useState(gift.message ?? "");
  const [quantity, setQuantity] = useState(gift.quantity || 1);
  const [day, setDay] = useState(savedDay);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const most = mostForGift(gift, leftToMarkGifted(item, item.purchases));
  const input: GiftEditInput = {
    name,
    email,
    note,
    ...(detailsOnly ? {} : { quantity }),
    ...(day === savedDay ? {} : { givenAt: giftDayToIso(day) ?? "" }),
  };
  const checked = checkGiftEdit(gift, input, { most, detailsOnly });
  const changes = "edit" in checked ? giftEditChanges(gift, checked.edit) : [];

  function review() {
    if ("error" in checked) return setError(checked.error);
    if (changes.length === 0) return setError("Nothing has changed.");
    setError(null);
    setReviewing(true);
  }

  function save() {
    setError(null);
    update.mutate(
      { gift, input },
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
      <KeyboardScrollView
        bottomOffset={keyboardFooter.bottomOffset}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="headline" numberOfLines={2}>
          {reviewing ? "Save these changes?" : item.title}
        </Text>
        {reviewing ? (
          <Section footer="Nobody is emailed.">
            {changes.map((line) => (
              <View key={line.label} style={{ padding: spacing.lg, gap: 2 }}>
                <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                  {line.label}
                </Text>
                <Text variant="subhead" tone="tertiary" style={{ textDecorationLine: "line-through" }}>
                  {line.before || "None"}
                </Text>
                <Text variant="subhead" style={{ fontWeight: "600" }}>
                  {line.after || "None"}
                </Text>
              </View>
            ))}
          </Section>
        ) : (
          <>
            <Field
              label="From"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="off"
              maxLength={RECORDED_GIFT_LIMITS.name}
            />
            <Field
              label="Their email (optional)"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              maxLength={RECORDED_GIFT_LIMITS.email}
              hint={gift.recorded ? "Only emailed if you say thanks." : "Emails about this gift go here."}
            />
            {!detailsOnly && most > 1 ? (
              <View style={{ gap: 6 }}>
                <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                  How many
                </Text>
                <Stepper value={quantity} onChange={setQuantity} min={1} max={most} />
              </View>
            ) : null}
            {!detailsOnly && !isOpenReservation(gift) ? (
              <DateField label="Given on" value={day} onChange={(value) => setDay(value ?? savedDay)} clearable={false} />
            ) : null}
            <Field
              label={`${giftNoteLabel(gift)} (optional)`}
              value={note}
              onChangeText={setNote}
              maxLength={Math.max(RECORDED_GIFT_LIMITS.note, gift.message?.length ?? 0)}
              multiline
            />
          </>
        )}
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
        {reviewing ? (
          // Back is at the bottom, where Review changes was, so a double tap there doesn't save.
          <>
            <Button title="Save changes" onPress={save} loading={update.isPending} />
            <Button
              title="Back"
              variant="secondary"
              disabled={update.isPending}
              onPress={() => {
                setError(null);
                setReviewing(false);
              }}
            />
          </>
        ) : (
          <Button title="Review changes" onPress={review} />
        )}
      </KeyboardFooter>
    </>
  );
}
