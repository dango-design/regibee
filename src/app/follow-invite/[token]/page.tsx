import type { Metadata } from "next";
import { FollowInviteCard } from "@/components/follow-invite-card";
import { loadFollowInvite } from "@/lib/invite-pages";
import { listHeader } from "@/lib/list-headers";

export const metadata: Metadata = {
  title: "Follow invite",
  robots: { index: false, follow: false },
};

// Where a follow invite email leads (see sendFollowInvite in
// src/lib/actions/follow-invites.ts). Saying yes makes the inviter a follower
// of whoever is signed in. The phone app's screen loads the same
// (loadFollowInvite).
export default async function FollowInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const page = await loadFollowInvite(token);

  return (
    <FollowInviteCard
      view={page.view}
      inviter={page.inviter}
      inviterPhotoUrl={page.inviterPhotoUrl}
      inviterHeader={listHeader(page.inviterHeader)}
      token={token}
      logoHref={page.signedIn ? "/dashboard" : "/"}
      followingInviter={page.followingInviter}
    />
  );
}
