// "Needs you" on Home: follow requests to answer, lists with new prices or
// details to review, and the prompt to put a list on the profile. Shows
// nothing when none of them has anything.

import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import type { DashboardData, DashboardDetailReview, DashboardFollowRequest } from "@shared/dashboard-page-types";

import { HomeNote } from "@/components/home/home-note";
import { HomeSection } from "@/components/home/home-section";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunPeopleAction } from "@/lib/people-data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** "3 new prices on Baby Lee", or "2 items to review on Baby Lee". */
function reviewText(review: DashboardDetailReview): string {
  const what = review.pricesOnly
    ? review.items === 1
      ? "1 new price"
      : `${review.items} new prices`
    : review.items === 1
      ? "1 item to review"
      : `${review.items} items to review`;
  return `${what} on ${review.listTitle}`;
}

export function NeedsYou({ data }: { data: DashboardData }) {
  // Older servers send no requests to answer here, only the count. Then the
  // old note sends the person to the Follows screen instead.
  const requests = data.followRequests;
  const reviews = data.detailReviews ?? [];
  const hiddenRequests = requests ? data.followRequestCount - requests.length : 0;
  const hasAny = data.followRequestCount > 0 || reviews.length > 0 || data.showProfilePrompt;
  if (!hasAny) return null;

  return (
    <HomeSection title="Needs you">
      <View style={{ gap: spacing.md }}>
        {requests
          ? requests.map((request) => <FollowRequestCard key={request.publicId} request={request} />)
          : null}
        {!requests && data.followRequestCount > 0 ? (
          <HomeNote
            icon="personAdd"
            tint="blushSoft"
            text={
              data.followRequestCount === 1
                ? "1 person wants to follow you"
                : `${data.followRequestCount} people want to follow you`
            }
            action="Review"
            onPress={() => router.push("/account/follows")}
          />
        ) : null}
        {hiddenRequests > 0 ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/account/follows")}
            style={({ pressed }) => [styles.seeAll, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              See all requests
            </Text>
          </Pressable>
        ) : null}
        {reviews.map((review) => (
          <HomeNote
            key={review.listId}
            icon={review.pricesOnly ? "tag" : "sparkles"}
            tint="sunshineSoft"
            text={reviewText(review)}
            action="Review"
            onPress={() => router.push({ pathname: "/registry/[id]", params: { id: review.listId } })}
          />
        ))}
        {data.showProfilePrompt ? (
          <HomeNote
            icon="link"
            tint="tealSoft"
            text="Give friends one link to all your registries"
            action="Choose"
            onPress={() => router.push("/account/profile")}
          />
        ) : null}
      </View>
    </HomeSection>
  );
}

/**
 * One follow request, with Approve and Decline, the same actions as the
 * Follows screen. Either one reloads Home, which takes the card away.
 */
function FollowRequestCard({ request }: { request: DashboardFollowRequest }) {
  const theme = useTheme();
  const { run } = useRunPeopleAction();
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);

  async function answer(kind: "approve" | "decline") {
    setBusy(kind);
    try {
      await run(kind === "approve" ? "follows.approveFollower" : "follows.removeFollower", request.publicId);
      haptic("success");
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.who}>
        <ProfileAvatar name={request.name} photoUrl={request.photoUrl} size={40} />
        <Text variant="subhead" numberOfLines={2} style={{ flex: 1 }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {request.name}
          </Text>{" "}
          wants to follow you
        </Text>
      </View>
      <View style={styles.buttons}>
        <Button
          title="Approve"
          size="medium"
          style={{ flex: 1 }}
          loading={busy === "approve"}
          disabled={busy === "decline"}
          accessibilityLabel={`Approve ${request.name}`}
          onPress={() => answer("approve")}
        />
        <Button
          title="Decline"
          size="medium"
          variant="secondary"
          style={{ flex: 1 }}
          loading={busy === "decline"}
          disabled={busy === "approve"}
          accessibilityLabel={`Decline ${request.name}`}
          onPress={() => answer("decline")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  who: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  buttons: { flexDirection: "row", gap: spacing.sm },
  seeAll: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs },
});
