// "Needs you" on Home: invitations to answer, follow requests, co-host
// invitations, guests asking for the person's address, lists with new prices
// or details to review, lists whose gift check-in is due, the gift round-up
// after Christmas or a party, and the prompt to put a list on the profile. Shows nothing when none of them has anything.

import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import type { DashboardData, DashboardDetailReview, DashboardFollowRequest } from "@shared/dashboard-page-types";
import { addressRequestText, hostInvitePath, hostInviteText, plainText } from "@shared/home-feed";
import { addressRequestPath } from "@shared/address-requests";
import { checkInHomeText } from "@shared/gift-checkin";
import { offerPhotoAsk } from "@shared/photo-ask";

import { RoundupCard } from "@/components/gift-history/roundup-card";
import { HomeNote } from "@/components/home/home-note";
import { HomeSection } from "@/components/home/home-section";
import { RsvpRequests } from "@/components/home/rsvp-requests";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage, useDashboard } from "@/lib/data";
import { useRunPeopleAction } from "@/lib/people-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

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
  // Older servers send none, and list these in Coming up instead.
  const rsvpRequests = data.rsvpRequests ?? [];
  // Older servers send no requests to answer here, only the count. Then the
  // old note sends the person to the Follows screen instead.
  const requests = data.followRequests;
  const reviews = data.detailReviews ?? [];
  // Older servers send none.
  const checkIns = data.giftCheckIns ?? [];
  // Older servers send none.
  const hostInvites = data.hostInvites ?? [];
  // Older servers send none.
  const addressRequests = data.addressRequests ?? [];
  const hiddenRequests = requests ? data.followRequestCount - requests.length : 0;
  // An invitation is answered on its own screen, and a co-host invitation or
  // a request for an address on the website's page. Home doesn't hear about
  // it. Coming back to Home after opening one reloads it, so an answered one
  // goes away.
  const { refetch } = useDashboard();
  const openedPage = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!openedPage.current) return;
      openedPage.current = false;
      refetch();
    }, [refetch]),
  );
  const hasAny =
    rsvpRequests.length > 0 ||
    data.followRequestCount > 0 ||
    hostInvites.length > 0 ||
    addressRequests.length > 0 ||
    reviews.length > 0 ||
    checkIns.length > 0 ||
    Boolean(data.giftRoundup) ||
    data.showProfilePrompt;
  if (!hasAny) return null;

  return (
    <HomeSection title="Needs you">
      <View style={{ gap: spacing.md }}>
        <RsvpRequests
          requests={rsvpRequests}
          today={data.today}
          onOpen={() => {
            openedPage.current = true;
          }}
        />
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
        {/* Accepted on the website's page, as from the Events tab. */}
        {hostInvites.map((invite) => (
          <HomeNote
            key={invite.id}
            icon="people"
            tint="tealSoft"
            text={plainText(hostInviteText(invite)) + (invite.dateText ? ` · ${invite.dateText}` : "")}
            action="Open"
            onPress={() => {
              openedPage.current = true;
              openSite(hostInvitePath(invite));
            }}
          />
        ))}
        {addressRequests.map((request) => (
          <HomeNote
            key={request.id}
            icon="location"
            tint="tealSoft"
            text={`${plainText(addressRequestText(request))} · ${request.listTitle}`}
            action="Answer"
            onPress={() => {
              openedPage.current = true;
              openSite(addressRequestPath(request.id));
            }}
          />
        ))}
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
        {/* The list's screen asks (GiftCheckInCard). */}
        {checkIns.map((checkIn) => (
          <HomeNote
            key={checkIn.listId}
            icon="eyeSlash"
            tint="tealSoft"
            text={checkInHomeText(checkIn.listTitle)}
            action="Open"
            onPress={() => router.push({ pathname: "/registry/[id]", params: { id: checkIn.listId } })}
          />
        ))}
        {data.giftRoundup ? <RoundupCard roundup={data.giftRoundup} /> : null}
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
 * Follows screen. Either one reloads Home and the Friends tab, which takes
 * the card away. The Friends tab shows the same card.
 */
export function FollowRequestCard({
  request,
  photoAskSpot = "home",
}: {
  request: DashboardFollowRequest;
  /** Where the screen shows PhotoAskLine after an approval: outside this card, which goes away. */
  photoAskSpot?: string;
}) {
  const theme = useTheme();
  const { run } = useRunPeopleAction();
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);

  async function answer(kind: "approve" | "decline") {
    setBusy(kind);
    try {
      const result = await run(kind === "approve" ? "follows.approveFollower" : "follows.removeFollower", request.publicId);
      // This card goes away, so the screen shows the line.
      if (kind === "approve") offerPhotoAsk(photoAskSpot, result, request.name);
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
