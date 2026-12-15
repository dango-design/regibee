// An invite to help manage a list, from an email or a shared link: the
// website's /invite/<token> page, from the same loader (loadManagerInvite in
// src/lib/invite-pages.ts on the website).

import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import type { ManagerInvitePage } from "@shared/invite-page-types";
import { managerInviteWords } from "@shared/invite-words";

import { DeadInvite, InviteCard, InviteError, InviteWaiting, ListCover, SignInButtons } from "@/components/invites/invite-card";
import { Button, haptic } from "@/components/ui";
import { loadPage } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { useAnswerInvite, useInvitePage } from "@/lib/invites-data";

export default function ManagerInviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const path = `/invite/${encodeURIComponent(token)}`;
  const page = useInvitePage("managerInvite", token);
  const answer = useAnswerInvite();
  const [error, setError] = useState("");
  const data = page.data;
  if (!data) return <InviteWaiting page={page} path={path} />;

  const words = managerInviteWords(data);
  if (data.status === "invalid" || data.status === "expired" || data.status === "used") return <DeadInvite words={words} />;
  const cover = data.look ? <ListCover title={data.listTitle} look={data.look} /> : null;

  if (data.status !== "open") {
    const { registryId } = data;
    return (
      <InviteCard cover={cover} words={words}>
        <Button title="Open the list" size="medium" onPress={() => router.replace({ pathname: "/registry/[id]", params: { id: registryId } })} />
      </InviteCard>
    );
  }

  const accept = async () => {
    setError("");
    try {
      await answer.run("registry.acceptInvite", token);
      haptic("success");
      // Now that they manage the list, the invite's page says which one it is.
      const after = await loadPage<ManagerInvitePage>("managerInvite", token);
      if (after?.status === "manager") router.replace({ pathname: "/registry/[id]", params: { id: after.registryId } });
      else router.replace("/");
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <InviteCard cover={cover} inviter={data.inviter} words={words}>
      {data.signedIn ? (
        <Button title="Accept Invitation" size="medium" loading={answer.isPending} onPress={accept} />
      ) : (
        <SignInButtons path={path} />
      )}
      <InviteError error={error} />
    </InviteCard>
  );
}
