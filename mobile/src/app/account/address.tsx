// The account's saved address: the website's "Shipping address" card on the
// Account page (src/components/saved-address-form.tsx). It fills in the answer
// when a guest asks where to send a gift.

import { useState } from "react";
import { View } from "react-native";

import { MAX_ADDRESS_LENGTH, SAVED_ADDRESS_HINT, cleanAddress } from "@shared/address-requests";

import { KeyboardScrollView } from "@/components/keyboard";
import { ErrorText, useSavedLabel } from "@/components/list-settings";
import { Button, ErrorState, Field, LoadingState, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { useAccountPage, useRunPeopleAction } from "@/lib/people-data";
import { spacing, useTheme } from "@/lib/theme";

export default function AddressScreen() {
  const theme = useTheme();
  const page = useAccountPage();
  if (!page.data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  return (
    <KeyboardScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 })}
    >
      <AddressForm saved={page.data.shippingAddress ?? ""} />
    </KeyboardScrollView>
  );
}

function AddressForm({ saved }: { saved: string }) {
  const { run, isPending } = useRunPeopleAction();
  const [address, setAddress] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [saveLabel, markSaved] = useSavedLabel();
  const unsaved = cleanAddress(address) !== saved;
  useUnsavedChangesWarning(unsaved && !isPending);

  async function save() {
    setError(null);
    try {
      await run("addressRequests.saveShippingAddress", address);
      setAddress(cleanAddress(address));
      markSaved();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Field
        label="Address"
        value={address}
        onChangeText={setAddress}
        placeholder={"Remi & Max Porter\n123 Main Street, Apt 4B\nNew York, NY 10001"}
        multiline
        maxLength={MAX_ADDRESS_LENGTH}
        textContentType="fullStreetAddress"
      />
      <Text variant="footnote" tone="tertiary">
        {SAVED_ADDRESS_HINT}
      </Text>
      <ErrorText error={error} />
      <Button title={saveLabel} loading={isPending} disabled={!unsaved && saveLabel === "Save"} onPress={save} />
    </View>
  );
}
