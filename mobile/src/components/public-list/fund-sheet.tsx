// Giving to a gift fund on someone else's list, as a sheet: the website's
// Contribute dialog (src/components/contribute-fund-dialog.tsx) and the
// thank-you it shows after (CelebrationDialog), with their words.
//
// The guest sends the money to the owners themselves, with Venmo, PayPal or
// Zelle, and says how much here. Regibee doesn't handle the money.

import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { NO_CONFIRMATION_EMAIL } from "@shared/account-levels";
import { giftSightText, messageSightText } from "@shared/gift-sight";
import { fundPayAmount, paymentNote } from "@shared/payment-links";
import type { PublicListFund, PublicListPageData } from "@shared/public-list-page-types";

import { AccountPrompt } from "@/components/account-prompt";
import { GuestAgreeToTerms } from "@/components/agree-to-terms";
import { Button, Field, haptic, ProgressBar, Text } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { formatDollars, formatPrice, parsePrice } from "@/lib/format";
import { useContributeToFund, type EventLink } from "@/lib/public-list-data";
import { spacing } from "@/lib/theme";

import { PaymentOptions } from "./payment-options";
import { ErrorLine, SheetFrame } from "./sheet-frame";
import { midSentence } from "@shared/registry-copy";

export function FundSheet({
  fund,
  page,
  given,
  link,
  onClose,
}: {
  fund: PublicListFund;
  page: PublicListPageData;
  /** What this guest already gave, which opens the sheet at the thank-you. */
  given?: number;
  link: EventLink | null;
  onClose: () => void;
}) {
  const { session } = useSession();
  const contribute = useContributeToFund(link);

  // A guest from an event invitation starts with the name and email they
  // gave the host. Anyone else starts with their account's.
  const prefill = page.guestPrefill;
  const sight = page.giftSight ? giftSightText(page.parentName, page.giftSight, { paid: true }) : null;
  // When the owner reads the message, if not with the gift.
  const messageHint = (page.giftSight ? messageSightText(page.parentName, page.giftSight) : null) ?? undefined;
  const [name, setName] = useState(prefill?.name ?? "");
  const [email, setEmail] = useState(prefill?.email || session?.user.email || "");
  const [amountText, setAmountText] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [contributed, setContributed] = useState<number | null>(given ?? null);
  // The confirmation for the last thing saved was over a limit, so it never went.
  const [emailSkipped, setEmailSkipped] = useState(false);
  // They copied a handle or opened a payment app from the form, so the
  // thank-you doesn't tell them to send the money a second time.
  const [startedPaying, setStartedPaying] = useState(false);

  const remaining = fund.goal_amount != null ? Math.max(0, fund.goal_amount - fund.current_amount) : null;

  const submit = () => {
    if (contribute.isPending) return;
    const amount = parsePrice(amountText);
    if (amount == null) {
      setError("Enter an amount above $0.");
      return;
    }
    // The website's field stops at what's left of the goal.
    if (remaining != null && remaining > 0 && amount > remaining) {
      setError(`Enter ${formatPrice(remaining)} or less. That's what's left of the goal.`);
      return;
    }
    if (!name.trim() || !email.trim()) {
      setError("Add your name and email.");
      return;
    }
    setError("");
    contribute.mutate(
      { fundId: fund.id, amount, buyerName: name.trim(), buyerEmail: email.trim(), message: message.trim() },
      {
        onSuccess: (result) => {
          haptic("success");
          setEmailSkipped(Boolean(result?.confirmationSkipped));
          setContributed(amount);
        },
        onError: (e) => {
          haptic("warning");
          setError(errorMessage(e));
        },
      },
    );
  };

  if (contributed != null) {
    const hasMethods = Boolean(page.paymentMethods?.venmo || page.paymentMethods?.paypal || page.paymentMethods?.zelle);
    return (
      <SheetFrame title="Thank you!" onClose={onClose}>
        <View style={{ alignItems: "center" }}>
          <Image source={require("@/assets/images/panda.png")} style={{ width: 96, height: 110 }} contentFit="contain" accessibilityIgnoresInvertColors />
        </View>
        <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
          You contributed {formatPrice(contributed)} to “{fund.title}”! {sight} ❤️
        </Text>
        {emailSkipped ? (
          <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
            {NO_CONFIRMATION_EMAIL}
          </Text>
        ) : null}
        {/* The gift is saved, but the guest still sends the money: a button
            per app opens it with the amount and the fund's name filled in. */}
        {hasMethods ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {startedPaying
                ? "If you haven't sent it yet:"
                : contributed > 0
                  ? `Send ${formatPrice(contributed)} to ${midSentence(page.parentName)}`
                  : `Send it to ${midSentence(page.parentName)}`}
            </Text>
            <PaymentOptions methods={page.paymentMethods} amount={contributed > 0 ? contributed : null} note={paymentNote(fund.title)} parentName={page.parentName} />
          </View>
        ) : null}
        <Button title="Done" onPress={onClose} />
        {/* Signed out: a free account keeps track of this gift. A secret
            giver's gifts are saved without their email, so no account finds them. */}
        {!prefill?.secretGiver ? (
          <AccountPrompt variant="compact" context="gift" returnTo={`/r/${page.registry.slug}`} email={email} name={name} />
        ) : null}
      </SheetFrame>
    );
  }

  return (
    <SheetFrame title={`Contribute to “${fund.title}”`} onClose={onClose}>
      <Text variant="callout" tone="secondary">
        You send the money to them directly.
      </Text>
      {fund.goal_amount != null ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="footnote">{formatDollars(fund.current_amount)} raised</Text>
            <Text variant="footnote">{formatDollars(fund.goal_amount)} goal</Text>
          </View>
          <ProgressBar value={fund.goal_amount > 0 ? fund.current_amount / fund.goal_amount : 0} />
          {remaining != null && remaining > 0 ? (
            <Text variant="caption" tone="tertiary">
              {formatDollars(remaining)} remaining
            </Text>
          ) : null}
        </View>
      ) : null}
      <Field
        label="Amount"
        value={amountText}
        onChangeText={setAmountText}
        placeholder="0.00"
        keyboardType="decimal-pad"
        leading={
          <Text variant="body" tone="tertiary">
            $
          </Text>
        }
      />
      {/* Under the amount, so a Pay button opens with it filled in. */}
      <PaymentOptions
        methods={page.paymentMethods}
        amount={fundPayAmount(parsePrice(amountText), remaining)}
        note={paymentNote(fund.title)}
        parentName={page.parentName}
        onUse={() => setStartedPaying(true)}
      />
      <Field label="Your Name" value={name} onChangeText={setName} placeholder="Alex Kim" autoComplete="name" textContentType="name" returnKeyType="next" />
      <Field
        label="Your Email"
        value={email}
        onChangeText={setEmail}
        placeholder="alex@example.com"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        returnKeyType="next"
      />
      <Field label="Message (optional)" value={message} onChangeText={setMessage} placeholder="Congratulations!" multiline hint={messageHint} />
      <ErrorLine error={error} />
      <Button title="Contribute" loading={contribute.isPending} onPress={submit} />
      <GuestAgreeToTerms by="continuing" />
      <Button title="Cancel" variant="ghost" size="medium" disabled={contribute.isPending} onPress={onClose} />
    </SheetFrame>
  );
}
