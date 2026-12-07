// "Combine into one invitation", from the guest list's select mode: shows the
// family the chosen guests would make, and what stops working, before the
// host confirms. The website's CombineDialog
// (src/components/event-guest-manager.tsx). The rules are planCombine in
// src/lib/households.ts.

import { useState } from "react";
import { ScrollView, View } from "react-native";

import type { EventGuest } from "@shared/events";
import { planCombine } from "@shared/households";

import { Sheet } from "@/components/sheet";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

export function CombineSheet({
  visible,
  guests,
  onClose,
  onCombine,
}: {
  visible: boolean;
  /** The guests the host chose, in the order the list shows them. */
  guests: EventGuest[];
  onClose: () => void;
  /** Runs events.combineGuests. Throws the website's error. */
  onCombine: () => Promise<unknown>;
}) {
  const theme = useTheme();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  // The guests as they were while it was open. After a combine the host's
  // choice is cleared, and the sheet keeps showing the family as it slides away.
  const [shownGuests, setShownGuests] = useState(guests);
  // The panel makes a new array each time it draws, so compare the guests themselves.
  if (visible && (guests.length !== shownGuests.length || guests.some((g, i) => g !== shownGuests[i]))) setShownGuests(guests);
  const plan = planCombine(shownGuests);

  // Start without an old error each time it opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setError("");
  }

  const close = () => {
    if (!working) onClose();
  };

  const combine = async () => {
    setWorking(true);
    setError("");
    try {
      await onCombine();
      haptic("success");
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  const sentLinks =
    plan.error === null && plan.sentLinks > 0
      ? ` ${plan.sentLinks === 1 ? "1 guest was" : `${plan.sentLinks} guests were`} already sent their own link, which will stop working.`
      : "";

  return (
    <Sheet visible={visible} onClose={close} title="Combine into one invitation">
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
        {plan.error !== null ? (
          <>
            <Text variant="subhead" tone="secondary">
              These guests can&apos;t be combined yet.
            </Text>
            <Text variant="subhead">{plan.error}</Text>
          </>
        ) : (
          <>
            <Text variant="subhead" tone="secondary">
              {`${plan.name} get one link and one RSVP, and pick who's coming.`}
            </Text>
            <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 4 }}>
              {plan.members.map((m) => (
                <Text key={m.id} variant="subhead">
                  {m.name}
                  {m.kid ? <Text variant="subhead" tone="tertiary"> (kid)</Text> : null}
                </Text>
              ))}
            </View>
            <Text variant="footnote" tone="tertiary">
              {(plan.email ? `Invitations go to ${plan.email}.` : "Nobody in it has an email address.") + sentLinks}
            </Text>
          </>
        )}
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button
            title={plan.error === null ? "Cancel" : "Close"}
            variant="secondary"
            size="medium"
            disabled={working}
            onPress={close}
            style={{ flex: 1 }}
          />
          {plan.error === null ? (
            <Button title="Combine" size="medium" loading={working} onPress={combine} style={{ flex: 1 }} />
          ) : null}
        </View>
      </ScrollView>
    </Sheet>
  );
}
