// Follow, for a guest with a Regibee account this host may be shown: the
// website's GuestFollowButton (src/components/follow-button.tsx). It's on the
// guest's screen, since the whole row in the guest list is already one button,
// with a link to their profile.

import { useId, useState } from "react";
import { Alert, View } from "react-native";

import type { EventGuest } from "@shared/events";
import { offerPhotoAsk } from "@shared/photo-ask";

import { Button, haptic, Text } from "@/components/ui";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { spacing } from "@/lib/theme";
import { openSite } from "@/lib/web";

type Props = { guest: EventGuest; follow: NonNullable<EventGuest["follow"]> };

export function GuestFollow({ guest, follow }: Props) {
  return (
    <View style={{ gap: spacing.sm, alignItems: "flex-start" }}>
      <Text
        variant="footnote"
        tone="tint"
        style={{ fontWeight: "600" }}
        accessibilityRole="link"
        accessibilityLabel={`See ${guest.name}'s profile`}
        onPress={() => openSite(follow.path)}
      >
        See profile
      </Text>
      <FollowState guest={guest} follow={follow} />
    </View>
  );
}

function FollowState({ guest, follow }: Props) {
  const { run } = useRunEventAction();
  const [state, setState] = useState(follow.state);
  const [busy, setBusy] = useState(false);
  const spot = useId();

  async function go(action: string, next: typeof state) {
    setBusy(true);
    try {
      const result = await run(action, follow.publicId);
      haptic("success");
      offerPhotoAsk(spot, result, guest.name);
      setState(next);
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (state === "approved") {
    return (
      <Text variant="footnote" tone="secondary">
        {follow.followsYou ? "You follow each other." : `You follow ${guest.name}.`}
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
      <Button
        size="small"
        variant="secondary"
        loading={busy}
        title={state === "pending" ? "Requested" : follow.followsYou ? "Follow back" : "Follow"}
        accessibilityLabel={`${state === "pending" ? "Requested" : follow.followsYou ? "Follow back" : "Follow"} ${guest.name}`}
        onPress={() => {
          if (state === "none") go("follows.requestFollow", "pending");
          else
            Alert.alert(`Withdraw your request to follow ${guest.name}?`, undefined, [
              { text: "Keep it", style: "cancel" },
              { text: "Withdraw", style: "destructive", onPress: () => go("follows.cancelFollow", "none") },
            ]);
        }}
      />
      <Text variant="footnote" tone="tertiary" style={{ flexShrink: 1 }}>
        {state === "pending" ? `Waiting for ${guest.name} to approve.` : `${guest.name} approves every follower.`}
      </Text>
      <PhotoAskLine spot={spot} style={{ width: "100%" }} />
    </View>
  );
}
