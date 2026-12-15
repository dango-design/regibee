// A host's emailed request to make a list for their event: the website's
// /list-request/<token> page, from the same loader (loadListRequest in
// src/lib/invite-pages.ts on the website).

import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { listRequestWords } from "@shared/invite-words";

import { DeadInvite, EventCover, InviteCard, InviteError, InviteWaiting, SignInButtons } from "@/components/invites/invite-card";
import { Button, haptic } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useAnswerInvite, useInvitePage } from "@/lib/invites-data";
import { openSite } from "@/lib/web";

export default function ListRequestScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const path = `/list-request/${encodeURIComponent(token)}`;
  const page = useInvitePage("listRequest", token);
  const answer = useAnswerInvite();
  const [error, setError] = useState("");
  const data = page.data;
  if (!data) return <InviteWaiting page={page} path={path} />;

  const words = listRequestWords(data);
  if (data.status === "gone") return <DeadInvite words={words} />;

  const make = async () => {
    setError("");
    try {
      const { registryId } = await answer.run<{ registryId: string }>("events.acceptListRequest", token);
      haptic("success");
      router.replace({ pathname: "/registry/[id]", params: { id: registryId } });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <InviteCard cover={<EventCover event={data.event} />} inviter={data.host} words={words}>
      {data.status === "done" ? (
        <Button title="See the invitation" size="medium" onPress={() => openSite(`/e/${data.eventSlug}`)} />
      ) : data.signedIn ? (
        <Button title={`Make my ${data.noun}`} size="medium" loading={answer.isPending} onPress={make} />
      ) : (
        <SignInButtons path={path} />
      )}
      <InviteError error={error} />
    </InviteCard>
  );
}
