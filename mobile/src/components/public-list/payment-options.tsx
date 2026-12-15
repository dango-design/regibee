// How a guest sends money to the list's owners, or to a group gift's organizer:
// a card per handle with a Copy button, and a button that opens the payment app
// with the amount filled in where a link can be built. The website shows the
// same in src/components/payment-methods-display.tsx.

import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useState } from "react";
import { Linking, View } from "react-native";

import { paypalPayUrl, venmoPayUrl } from "@shared/payment-links";
import { PAYMENT_MARK_RATIO, paymentMarkUri, type PaymentService } from "@shared/payment-marks";
import type { PaymentMethods } from "@shared/types";

import { Button, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { midSentence } from "@shared/registry-copy";

function hasPaymentMethod(methods: PaymentMethods | null | undefined): methods is PaymentMethods {
  return Boolean(methods && (methods.venmo || methods.paypal || methods.zelle));
}

/** The payment service's logo tile. The name is always beside it, so screen readers skip it. */
function PaymentMark({ service, height }: { service: PaymentService; height: number }) {
  return (
    <Image
      source={{ uri: paymentMarkUri(service) }}
      style={{ height, width: height * PAYMENT_MARK_RATIO }}
      accessible={false}
      accessibilityIgnoresInvertColors
    />
  );
}

/**
 * A card per handle with a Copy button. Venmo, and PayPal with a PayPal.Me
 * name, also get a button that opens the app with the amount filled in.
 */
export function PaymentOptions({
  methods,
  amount,
  note,
  parentName,
  onUse,
}: {
  methods: PaymentMethods | null;
  /** Filled in where the service takes an amount. Null when it's unknown. */
  amount: number | null;
  /** Filled in where the service takes a note (Venmo only). */
  note: string;
  parentName: string;
  /** Runs when the guest copies a handle or opens a payment app. */
  onUse?: () => void;
}) {
  if (!hasPaymentMethod(methods)) {
    return (
      <Text variant="footnote" tone="secondary">
        No Venmo, PayPal or Zelle yet. Ask {midSentence(parentName)} how to send it.
      </Text>
    );
  }
  const venmoUrl = venmoPayUrl({ handle: methods.venmo, amount, note });
  const paypalUrl = paypalPayUrl({ handle: methods.paypal, amount });
  return (
    <View style={{ gap: spacing.sm }}>
      {methods.venmo ? (
        <PaymentMethodCard service="Venmo" handle={methods.venmo} url={venmoUrl} hint="Send it in the Venmo app." onUse={onUse} />
      ) : null}
      {methods.paypal ? (
        <PaymentMethodCard service="PayPal" handle={methods.paypal} url={paypalUrl} hint="Send it in PayPal." onUse={onUse} />
      ) : null}
      {methods.zelle ? (
        <PaymentMethodCard service="Zelle" handle={methods.zelle} url={null} hint="Send it from your bank's app." onUse={onUse} />
      ) : null}
    </View>
  );
}

// The handle is always there to copy, in case the link doesn't open the app.
function PaymentMethodCard({
  service,
  handle,
  url,
  hint,
  onUse,
}: {
  service: PaymentService;
  handle: string;
  url: string | null;
  /** Shown only when there's no Pay button. */
  hint: string;
  onUse?: () => void;
}) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(handle).catch(() => {});
    haptic();
    setCopied(true);
    onUse?.();
    setTimeout(() => setCopied(false), 2000);
  };
  // Opened with the system, not the in-app browser, so a phone with the
  // Venmo or PayPal app opens it there.
  const open = (link: string) => {
    onUse?.();
    Linking.openURL(link).catch(() => {});
  };
  return (
    <View
      style={{
        gap: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <PaymentMark service={service} height={24} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {service}
          </Text>
          <Text variant="subhead" tone="secondary" selectable>
            {handle}
          </Text>
          {url ? null : (
            <Text variant="caption" tone="tertiary">
              {hint}
            </Text>
          )}
        </View>
        <Button
          title={copied ? "Copied" : "Copy"}
          icon={copied ? "check" : "copy"}
          variant="secondary"
          size="small"
          accessibilityLabel={copied ? `Copied ${service} handle` : `Copy ${service} handle`}
          onPress={copy}
        />
      </View>
      {url ? (
        <Button title={`Pay with ${service}`} icon="external" variant="secondary" size="medium" onPress={() => open(url)} />
      ) : null}
    </View>
  );
}
