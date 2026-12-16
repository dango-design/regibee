// A guest asked where to send a gift. The list's owner sends them an address,
// or keeps it to themselves: the website's /address-request/<id> page
// (src/components/address-request-card.tsx), from the same loader
// (loadAddressRequest in src/lib/invite-pages.ts on the website), in its
// words. Only the owner sees who asked, so signed out it says only that
// someone did.

import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { addressRequestPath, cleanAddress, MAX_ADDRESS_LENGTH } from "@shared/address-requests";
import type { AddressRequestView } from "@shared/invite-page-types";

import { InviteError, InviteWaiting } from "@/components/invites/invite-card";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Card, EmptyState, Field, haptic, SwitchRow, Text } from "@/components/ui";
import { rememberReturn } from "@/lib/account-return";
import { errorMessage } from "@/lib/data";
import { useAnswerInvite, useInvitePage } from "@/lib/invites-data";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Back to where the request was opened from, or Home when the app opened on it. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export default function AddressRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = addressRequestPath(id);
  const page = useInvitePage("addressRequest", id);
  const data = page.data;
  if (!data) return <InviteWaiting page={page} path={path} />;

  if (!data.request) {
    return data.signedIn ? (
      <EmptyState
        icon="location"
        title="This request isn't here"
        message="It may be for another account, or its list was deleted."
        action={<Button title="Done" size="medium" variant="secondary" onPress={leave} />}
      />
    ) : (
      <EmptyState
        icon="location"
        title="Someone asked for your address"
        message="Sign in to see who, and to answer."
        action={
          <Button
            title="Sign in"
            size="medium"
            onPress={() => {
              rememberReturn(path);
              router.push("/sign-in");
            }}
          />
        }
      />
    );
  }
  // Starts over for another request, so one address never carries into the next.
  return <Answer key={data.request.id} request={data.request} />;
}

function Answer({ request }: { request: AddressRequestView }) {
  const theme = useTheme();
  const answer = useAnswerInvite();
  const [status, setStatus] = useState(request.status);
  const [address, setAddress] = useState(request.address);
  // With an address saved already, a different one may be just for this gift.
  const [save, setSave] = useState(!request.saved);
  const [busy, setBusy] = useState<"send" | "decline" | null>(null);
  const [error, setError] = useState("");
  // The saved address as it is: nothing to save.
  const unchanged = request.saved && cleanAddress(address) === request.address;

  const run = async (kind: "send" | "decline") => {
    setBusy(kind);
    setError("");
    try {
      if (kind === "send") await answer.run("addressRequests.sendAddress", request.id, { address, save: save && !unchanged });
      else await answer.run("addressRequests.declineAddressRequest", request.id);
      haptic("success");
      setStatus(kind === "send" ? "sent" : "declined");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (status === "sent") {
    return (
      <EmptyState
        icon="check"
        title="Address sent"
        message={`${request.name} has it, at ${request.email}.`}
        action={<Button title="Done" size="medium" onPress={leave} />}
      />
    );
  }

  const declined = status === "declined";
  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, paddingBottom: 120 }, 560)}
    >
      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: 4 }}>
          <Text variant="title" accessibilityRole="header">
            {declined ? "Address not sent" : `${request.name} asked where to send you a gift`}
          </Text>
          <Text variant="subhead" tone="secondary">
            {declined ? `${request.name} won't be told. If you change your mind, you can still send it.` : `From ${request.listTitle}`}
          </Text>
        </View>
        <View style={{ borderRadius: radius.md, backgroundColor: theme.surfaceAlt, padding: spacing.md }}>
          <Text variant="subhead" tone="secondary">
            Your address goes only to{" "}
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {request.email}
            </Text>
            . Check that you know them first.
          </Text>
        </View>
        <Field
          label="Your address"
          value={address}
          onChangeText={setAddress}
          placeholder={"Remi & Max Porter\n123 Main Street, Apt 4B\nNew York, NY 10001"}
          multiline
          maxLength={MAX_ADDRESS_LENGTH}
          textContentType="fullStreetAddress"
          autoComplete="street-address"
        />
        {unchanged ? null : (
          // The row has side padding of its own.
          <View style={{ marginHorizontal: -spacing.lg }}>
            <SwitchRow label="Save it to my account for next time" value={save} onValueChange={setSave} />
          </View>
        )}
        <InviteError error={error} />
        <View style={{ gap: spacing.sm }}>
          <Button title="Send address" loading={busy === "send"} disabled={busy !== null || !address.trim()} onPress={() => run("send")} />
          {declined ? null : (
            <Button title="Don't send" variant="secondary" loading={busy === "decline"} disabled={busy !== null} onPress={() => run("decline")} />
          )}
        </View>
      </Card>
    </KeyboardScrollView>
  );
}
