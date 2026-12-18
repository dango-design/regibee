// An invitation to co-host an event, from an email or a shared link: the
// website's /host-invite/<token> page, from the same loader (loadHostInvite
// in src/lib/invite-pages.ts on the website).

import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { HOST_SIGN_IN_NOTE, hostInviteRoleNote, hostInviteWords } from "@shared/invite-words";

import { DeadInvite, EventCover, InviteCard, InviteError, InviteWaiting, SignInButtons } from "@/components/invites/invite-card";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useAnswerInvite, useInvitePage } from "@/lib/invites-data";

export default function HostInviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const path = `/host-invite/${encodeURIComponent(token)}`;
  const page = useInvitePage("hostInvite", token);
  const answer = useAnswerInvite();
  const [error, setError] = useState("");
  const data = page.data;
  if (!data) return <InviteWaiting page={page} path={path} />;

  const words = hostInviteWords(data);
  if (data.status === "expired") return <DeadInvite words={words} />;
  const roleNote = hostInviteRoleNote(data);

  const accept = async () => {
    setError("");
    try {
      const { eventId } = await answer.run<{ eventId: string }>("events.acceptCoHostInvite", token);
      haptic("success");
      router.replace({ pathname: "/events/[eventId]", params: { eventId } });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <InviteCard cover={<EventCover event={data.event} />} inviter={data.inviter} words={words}>
      {roleNote ? (
        <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
          {roleNote}
        </Text>
      ) : null}
      {data.signedIn ? (
        <Button title="Co-host this event" size="medium" loading={answer.isPending} onPress={accept} />
      ) : (
        <>
          <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
            {HOST_SIGN_IN_NOTE}
          </Text>
          <SignInButtons path={path} />
        </>
      )}
      <InviteError error={error} />
    </InviteCard>
  );
}
