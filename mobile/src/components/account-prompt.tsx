// Offers a signed-out guest a free account after they RSVP or give a gift,
// like the website's AccountPrompt (src/components/account-prompt.tsx). What
// it says, and why each line is true, is in @shared/account-prompt.
//
// Closing the card hides it for good on this phone, under the same key the
// website keeps in the browser. Signing up or logging in from it comes back
// to the page it was on (src/lib/account-return.ts).

import { router } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import {
  ACCOUNT_PROMPT_CLOSED_KEY,
  accountOffer,
  accountPromptEmailHint,
  offerSource,
  type AccountPromptContext,
} from "@shared/account-prompt";

import { Icon } from "@/components/icon";
import { Button, IconButton, Text } from "@/components/ui";
import { rememberReturn } from "@/lib/account-return";
import { trackOffer } from "@/lib/analytics";
import { useSession } from "@/lib/auth";
import { kvStorage } from "@/lib/kv-storage";
import { radius, spacing, useTheme } from "@/lib/theme";

// Hidden until the phone's answer is read, so someone who closed it never
// sees it flash. Shared by every card, so closing one closes them all.
let closed: boolean | null = null;
let reading = false;
const listeners = new Set<() => void>();

function setClosed(value: boolean) {
  closed = value;
  listeners.forEach((listener) => listener());
}

function useClosed(): boolean {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => closed,
    () => closed,
  );
  useEffect(() => {
    if (closed !== null || reading) return;
    reading = true;
    kvStorage
      .getItem(ACCOUNT_PROMPT_CLOSED_KEY)
      .then((saved) => setClosed(saved === "1"))
      .catch(() => setClosed(false))
      .finally(() => {
        reading = false;
      });
  }, []);
  return value !== false;
}

function closeForGood() {
  setClosed(true);
  kvStorage.setItem(ACCOUNT_PROMPT_CLOSED_KEY, "1").catch(() => {});
}

export interface AccountPromptProps {
  context: AccountPromptContext;
  /** How many gifts the guest has on the page, for a gift's title. One when left out. */
  giftCount?: number;
  /** The page the guest is on, as a website path such as "/e/<slug>?g=<token>". Logging in comes back to it. */
  returnTo: string;
  /** The email the guest gave, filled in on the sign-up screen. */
  email?: string | null;
  /** The name the guest gave, filled in on the sign-up screen. */
  name?: string | null;
  /**
   * "card" is a section of its own, with an X to close it for good.
   * "compact" sits in a gift's thank-you step, which its Done button closes.
   */
  variant?: "card" | "compact";
  style?: StyleProp<ViewStyle>;
}

/** Shows only to someone signed out, and not in the demo. */
export function AccountPrompt({ context, giftCount, returnTo, email, name, variant = "card", style }: AccountPromptProps) {
  const theme = useTheme();
  const { session, demo } = useSession();
  const isClosed = useClosed();
  const hidden = Boolean(session) || demo || isClosed;
  // Counted when it's drawn: the phone doesn't say whether it has been scrolled to.
  useEffect(() => {
    if (!hidden) trackOffer("account_offer_seen", { context });
  }, [context, hidden]);
  if (hidden) return null;

  const compact = variant === "compact";
  const offer = accountOffer(context, giftCount);
  const hint = accountPromptEmailHint(context, email);
  const trimmedEmail = email?.trim() || "";
  const trimmedName = name?.trim() || "";

  return (
    <View
      accessibilityLabel={compact ? offer.title : undefined}
      style={[
        { gap: spacing.md, borderRadius: radius.lg, padding: spacing.lg },
        compact
          ? { backgroundColor: theme.surfaceAlt }
          : { borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <Text variant={compact ? "subhead" : "headline"} accessibilityRole="header" style={{ flex: 1, fontWeight: "600" }}>
          {offer.title}
        </Text>
        {!compact ? (
          <IconButton
            icon="close"
            size={18}
            color={theme.textTertiary}
            accessibilityLabel="Close"
            onPress={() => {
              trackOffer("account_offer_closed", { context });
              closeForGood();
            }}
          />
        ) : null}
      </View>
      <View style={{ gap: 6 }}>
        {offer.benefits.map((line) => (
          <View key={line} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            <Icon name="check" size={15} color={theme.tint} />
            <Text variant={compact ? "footnote" : "callout"} tone="secondary" style={{ flex: 1 }}>
              {line}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Button
          title={offer.action}
          size="medium"
          variant={compact ? "secondary" : "primary"}
          onPress={() => {
            const next = offer.startAt ?? returnTo;
            trackOffer("account_offer_clicked", { context, choice: "sign_up" });
            rememberReturn(next, offerSource(context));
            router.push({ pathname: "/sign-up", params: { email: trimmedEmail, name: trimmedName, returnTo: next } });
          }}
        />
        <Button
          title="Log in"
          size="medium"
          variant="ghost"
          onPress={() => {
            trackOffer("account_offer_clicked", { context, choice: "log_in" });
            rememberReturn(returnTo, offerSource(context));
            // Back to the sign-in screen under this page, or in its place.
            router.dismissTo({ pathname: "/sign-in", params: { email: trimmedEmail } });
          }}
        />
      </View>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
