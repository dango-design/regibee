// The Follow button on a profile, with a line that says how the two people
// follow each other: the website's FollowButton
// (src/components/follow-button.tsx), in its words. Following happens on the
// tap. Withdrawing a request or unfollowing asks first.

import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { offerPhotoAsk, type PhotoAsk } from "@shared/photo-ask";
import type { ProfilePageData } from "@shared/profile-page-types";

import { PhotoAskLine } from "@/components/photo-ask-line";
import { Button, haptic, Text } from "@/components/ui";
import { rememberReturn } from "@/lib/account-return";
import { errorMessage } from "@/lib/data";
import { useRunPeopleAction } from "@/lib/people-data";

export function FollowControl({
  publicId,
  name,
  path,
  relation,
}: {
  publicId: string;
  name: string;
  /** The profile's path, to come back to after signing in. */
  path: string;
  relation: ProfilePageData["relation"];
}) {
  const { run, isPending } = useRunPeopleAction();
  // Changes at once on a tap. Once the profile has reloaded, the server's answer shows.
  const [tapped, setTapped] = useState<"none" | "pending" | null>(null);
  const state = tapped ?? relation.state;
  const { followsYou } = relation;

  async function change(follow: boolean) {
    setTapped(follow ? "pending" : "none");
    try {
      const result = await run<{ photoAsk?: PhotoAsk } | null>(follow ? "follows.requestFollow" : "follows.cancelFollow", publicId);
      haptic("success");
      if (follow) offerPhotoAsk("profile-follow", result, name);
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    } finally {
      setTapped(null);
    }
  }

  function askToCancel() {
    const withdrawing = state === "pending";
    Alert.alert(
      withdrawing ? `Withdraw your request to follow ${name}?` : `Unfollow ${name}?`,
      withdrawing ? "You can ask again later from their profile." : "You'll stop seeing their private registries.",
      [
        { text: "Cancel", style: "cancel" },
        { text: withdrawing ? "Withdraw" : "Unfollow", style: withdrawing ? "default" : "destructive", onPress: () => change(false) },
      ],
    );
  }

  if (state === "signed-out") {
    return (
      <Button
        title="Follow"
        size="small"
        onPress={() => {
          rememberReturn(path);
          router.push("/sign-in");
        }}
      />
    );
  }
  if (state === "blocked") {
    return (
      <View style={{ alignItems: "center", gap: 4 }}>
        <Button title="Blocked" size="small" variant="secondary" disabled />
        <Text variant="footnote" tone="tertiary">
          You blocked {name}.{" "}
          <Text
            variant="footnote"
            tone="tint"
            style={{ fontWeight: "600" }}
            accessibilityRole="link"
            onPress={() => router.push("/account/follows")}
          >
            Unblock
          </Text>
        </Text>
      </View>
    );
  }

  const hint = {
    none: followsYou ? `${name} follows you.` : null,
    pending: `Waiting for ${name} to approve.`,
    approved: followsYou ? "You follow each other." : null,
  }[state];
  return (
    <View style={{ alignItems: "center", gap: 4 }}>
      <Button
        title={state === "none" ? (followsYou ? "Follow back" : "Follow") : state === "pending" ? "Requested" : "Following"}
        accessibilityLabel={`${state === "none" ? "Follow" : state === "pending" ? "Requested to follow" : "Following"} ${name}`}
        size="small"
        variant={state === "none" ? "primary" : "secondary"}
        loading={isPending}
        onPress={() => (state === "none" ? change(true) : askToCancel())}
      />
      {hint ? (
        <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
          {hint}
          {state === "pending" ? (
            <>
              {" "}
              <Text
                variant="footnote"
                tone="tint"
                style={{ fontWeight: "600" }}
                accessibilityRole="button"
                accessibilityLabel={`Withdraw your request to follow ${name}`}
                onPress={askToCancel}
              >
                Withdraw
              </Text>
            </>
          ) : null}
        </Text>
      ) : null}
      <PhotoAskLine spot="profile-follow" />
    </View>
  );
}
