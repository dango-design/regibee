// The list's shipping address, for guests sending gifts. One field with its
// own Save; leaving with an unsaved change asks first.

import { useState } from "react";
import { View } from "react-native";

import { ErrorText, ListSettingsScreen, useSavedLabel } from "@/components/list-settings";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { Button, Field } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useSaveShippingAddress } from "@/lib/settings-data";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function ShippingScreen() {
  return <ListSettingsScreen title="Shipping address">{(detail) => <Shipping detail={detail} />}</ListSettingsScreen>;
}

function Shipping({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const settings = (r.settings ?? {}) as Record<string, unknown>;
  const savedAddress = (settings.shipping_address as string | undefined) ?? "";
  const save = useSaveShippingAddress(r.id);
  const [address, setAddress] = useState(savedAddress);
  const [error, setError] = useState<string | null>(null);
  const [saveLabel, markSaved] = useSavedLabel();
  const unsaved = address.trim() !== savedAddress.trim();
  useUnsavedChangesWarning(unsaved && !save.isPending);

  return (
    <View style={{ gap: spacing.lg }}>
      <Field
        label="Address"
        value={address}
        onChangeText={setAddress}
        placeholder={"Remi & Max Porter\n123 Main Street, Apt 4B\nNew York, NY 10001"}
        multiline
        textContentType="fullStreetAddress"
      />
      <ErrorText error={error} />
      <Button
        title={saveLabel}
        loading={save.isPending}
        disabled={!unsaved && saveLabel === "Save"}
        onPress={() => {
          setError(null);
          save.mutate(address, { onSuccess: () => markSaved(), onError: (e) => setError(errorMessage(e)) });
        }}
      />
    </View>
  );
}
