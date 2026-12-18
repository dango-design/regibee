// An emailed invite to let someone follow you: the website's
// /follow-invite/<token> page (src/components/follow-invite-card.tsx), from
// the same loader (loadFollowInvite in src/lib/invite-pages.ts on the
// website). After a yes it offers to follow them back.

import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { followInviteWords } from "@shared/invite-words";
import { offerPhotoAsk, type PhotoAsk } from "@shared/photo-ask";
import { displayName, profilePath } from "@shared/profile-link";

import { DeadInvite, InviteCard, InviteError, InviteWaiting, PersonCover, SignInButtons } from "@/components/invites/invite-card";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { Button, haptic, Pill, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useAnswerInvite, useInvitePage } from "@/lib/invites-data";
import { spacing } from "@/lib/theme";
import { openSite } from "@/lib/web";

const SPOT = "follow-invite";

export default function FollowInviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const path = `/follow-invite/${encodeURIComponent(token)}`;
  const page = useInvitePage("followInvite", token);
  const answer = useAnswerInvite();
  // What the screen turns into once it's answered, over what the page loaded.
  const [answered, setAnswered] = useState<"accepted" | "declined" | null>(null);
  const [followedBack, setFollowedBack] = useState(false);
  const [working, setWorking] = useState<"yes" | "no" | "back" | null>(null);
  const [error, setError] = useState("");
  const data = page.data;
  if (!data) return <InviteWaiting page={page} path={path} />;

  const { inviter } = data;
  const view = answered ?? data.view;
  const name = inviter ? displayName(inviter) : "Someone";
  const words = followInviteWords(view, name);
  if (view === "invalid" || view === "expired" || view === "answered") return <DeadInvite words={words} />;

  const run = async (kind: "yes" | "no" | "back", action: string, arg: string, done: () => void) => {
    setWorking(kind);
    setError("");
    try {
      offerPhotoAsk(SPOT, await answer.run<{ photoAsk?: PhotoAsk } | null>(action, arg), name);
      haptic("success");
      done();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(null);
    }
  };
  const following = followedBack ? "pending" : data.followingInviter;

  return (
    <InviteCard
      cover={<PersonCover header={data.inviterHeader} />}
      inviter={{ name, photoUrl: data.inviterPhotoUrl, header: data.inviterHeader }}
      // Before they answer, so they can check who's asking. It opens signed out too.
      onOpenProfile={inviter && (view === "signed-out" || view === "open") ? () => openSite(profilePath(inviter)) : undefined}
      words={words}
    >
      {view === "signed-out" ? <SignInButtons path={path} /> : null}
      {view === "open" ? (
        <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
          <Button
            title={`Let ${name} follow me`}
            size="medium"
            loading={working === "yes"}
            disabled={working !== null}
            onPress={() => run("yes", "followInvites.acceptFollowInvite", token, () => setAnswered("accepted"))}
          />
          <Button
            title="No thanks"
            size="medium"
            variant="secondary"
            loading={working === "no"}
            disabled={working !== null}
            onPress={() => run("no", "followInvites.declineFollowInvite", token, () => setAnswered("declined"))}
          />
        </View>
      ) : null}
      {view === "accepted" && inviter ? (
        <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
          {following === "approved" ? (
            <View style={{ flexDirection: "row", justifyContent: "center" }}>
              <Pill label="Friends" tone="tint" icon="people" />
            </View>
          ) : following === "pending" ? (
            <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
              Requested
            </Text>
          ) : (
            <Button
              title="Follow back"
              size="medium"
              loading={working === "back"}
              onPress={() => run("back", "follows.requestFollow", inviter.public_id, () => setFollowedBack(true))}
            />
          )}
          <Button title="Choose lists" size="medium" variant="secondary" onPress={() => router.push("/account/profile")} />
          <Button title={`See ${name}'s profile`} size="medium" variant="secondary" onPress={() => openSite(profilePath(inviter))} />
        </View>
      ) : null}
      {view === "declined" ? <Button title="Done" size="medium" variant="secondary" onPress={leave} /> : null}
      <PhotoAskLine spot={SPOT} />
      <InviteError error={error} />
    </InviteCard>
  );
}

/** Back to where the link was opened, or Home when the app opened on it. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
