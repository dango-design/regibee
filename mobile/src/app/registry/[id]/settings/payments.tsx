// How guests pay the list's owners, and the zip code for sales tax. The
// payment fields have one Save. The zip code is a row that opens a sheet,
// since it rarely changes, and the sales tax switch saves as soon as it's
// turned. Regibee doesn't handle the money.

import { useState } from "react";
import { View } from "react-native";

import { EditSheet } from "@/components/edit-sheet";
import {
  ErrorText,
  ListSettingsScreen,
  SaveNote,
  useSaveStatus,
  useSavedLabel,
} from "@/components/list-settings";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { NavRow } from "@/components/nav-row";
import { Button, Divider, Field, Section, SwitchRow, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useSaveLocation, useSavePaymentMethods } from "@/lib/settings-data";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function PaymentsScreen() {
  return (
    <ListSettingsScreen title="Payments">
      {(detail) => (
        <>
          <PaymentMethods detail={detail} />
          <SalesTax detail={detail} />
        </>
      )}
    </ListSettingsScreen>
  );
}

function PaymentMethods({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const settings = (r.settings ?? {}) as Record<string, unknown>;
  const saved = (settings.payment_methods ?? {}) as { venmo?: string; paypal?: string; zelle?: string };
  const save = useSavePaymentMethods(r.id);
  const [venmo, setVenmo] = useState(saved.venmo ?? "");
  const [paypal, setPaypal] = useState(saved.paypal ?? "");
  const [zelle, setZelle] = useState(saved.zelle ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saveLabel, markSaved] = useSavedLabel();
  const unsaved =
    venmo.trim() !== (saved.venmo ?? "").trim() ||
    paypal.trim() !== (saved.paypal ?? "").trim() ||
    zelle.trim() !== (saved.zelle ?? "").trim();
  useUnsavedChangesWarning(unsaved && !save.isPending);
  const plain = { autoCapitalize: "none" as const, autoCorrect: false };

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: 4 }}>
        <Text variant="headline">Payment methods</Text>
        <Text variant="footnote" tone="secondary">
          Gift givers pay you directly. Regibee doesn&apos;t handle the money.
        </Text>
      </View>
      <Field label="Venmo" value={venmo} onChangeText={setVenmo} placeholder="@your-venmo" {...plain} />
      <Field label="PayPal" value={paypal} onChangeText={setPaypal} placeholder="you@email.com or PayPal.me link" {...plain} />
      <Field label="Zelle" value={zelle} onChangeText={setZelle} placeholder="you@email.com or phone number" {...plain} />
      <ErrorText error={error} />
      <Button
        title={saveLabel}
        loading={save.isPending}
        disabled={!unsaved && saveLabel === "Save"}
        onPress={() => {
          setError(null);
          save.mutate({ venmo, paypal, zelle }, { onSuccess: () => markSaved(), onError: (e) => setError(errorMessage(e)) });
        }}
      />
    </View>
  );
}

function SalesTax({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const settings = (r.settings ?? {}) as Record<string, unknown>;
  const save = useSaveLocation(r.id);
  const status = useSaveStatus();
  const zipCode = (settings.zip_code as string | undefined) ?? "";
  const [taxEnabled, setTaxEnabled] = useState(settings.tax_enabled !== false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(zipCode);
  const [zipError, setZipError] = useState<string | null>(null);

  async function changeTax(on: boolean) {
    setTaxEnabled(on);
    const ok = await status.run(() => save.mutateAsync({ zipCode, taxEnabled: on }));
    if (!ok) setTaxEnabled(!on);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="headline">Sales tax</Text>
      <Section>
        <NavRow
          icon="location"
          label="Zip code"
          detail={zipCode || "Not set"}
          onPress={() => {
            setDraft(zipCode);
            setZipError(null);
            setEditing(true);
          }}
        />
        <Divider inset={spacing.lg} />
        <SwitchRow
          label="Add estimated sales tax to prices"
          value={taxEnabled}
          disabled={status.saving}
          onValueChange={(on) => void changeTax(on)}
        />
      </Section>
      <SaveNote note={status.note ?? "Used to estimate sales tax."} error={status.error} />
      <EditSheet
        visible={editing}
        onClose={() => setEditing(false)}
        title="Zip code"
        saving={save.isPending}
        error={zipError}
        onSave={() => {
          setZipError(null);
          save.mutate(
            { zipCode: draft, taxEnabled },
            { onSuccess: () => setEditing(false), onError: (e) => setZipError(errorMessage(e)) }
          );
        }}
      >
        <Field
          value={draft}
          onChangeText={setDraft}
          placeholder="e.g., 90210"
          keyboardType="number-pad"
          textContentType="postalCode"
          autoFocus
          accessibilityLabel="Zip code"
        />
      </EditSheet>
    </View>
  );
}
