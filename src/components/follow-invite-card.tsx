"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DeadLink, InviteCard, PersonCover } from "@/components/invite-card";
import { FollowBackButton } from "@/components/follow-button";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { acceptFollowInvite, declineFollowInvite } from "@/lib/actions/follow-invites";
import { requestFollow } from "@/lib/actions/follows";
import type { PersonSummary } from "@/lib/follows";
import { listHeader, type ListHeader } from "@/lib/list-headers";
import { offerPhotoAsk } from "@/lib/photo-ask";
import { displayName, profilePath } from "@/lib/profile-link";

export type FollowInviteView = "signed-out" | "open" | "own" | "answered" | "expired" | "invalid";

/** What someone sees when they open a follow invite from an email. */
export function FollowInviteCard({
  view: initialView,
  inviter,
  inviterPhotoUrl = null,
  inviterHeader = listHeader(),
  token,
  logoHref = "/",
  acceptAction = acceptFollowInvite,
  declineAction = declineFollowInvite,
  followingInviter = null,
  followAction = requestFollow,
}: {
  view: FollowInviteView;
  /** Null when the link doesn't match an invite. */
  inviter: PersonSummary | null;
  inviterPhotoUrl?: string | null;
  /** The band on the inviter's profile. */
  inviterHeader?: ListHeader;
  token: string;
  logoHref?: string;
  acceptAction?: typeof acceptFollowInvite;
  declineAction?: typeof declineFollowInvite;
  /** How the signed-in person follows the inviter already: null when they don't. */
  followingInviter?: "pending" | "approved" | null;
  /** Follows the inviter back. */
  followAction?: typeof requestFollow;
}) {
  const [view, setView] = useState<FollowInviteView | "accepted" | "declined">(initialView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const name = inviter ? displayName(inviter) : "Someone";
  const returnTo = encodeURIComponent(`/follow-invite/${token}`);

  const answer = async (action: typeof acceptAction, next: "accepted" | "declined") => {
    setBusy(true);
    setError("");
    const result = await action(token);
    if (result?.error) {
      setError(result.error);
    } else {
      setView(next);
      offerPhotoAsk("follow-invite", result, name);
    }
    setBusy(false);
  };

  let title = `${name} wants to follow you`;
  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;

  switch (view) {
    case "signed-out":
      body = (
        <>
          If you say yes, they&apos;ll see the lists you show on your profile.
        </>
      );
      actions = (
        <>
          <Button asChild>
            <Link href={`/signup?redirect=${returnTo}`}>Create account</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/login?redirect=${returnTo}`}>Log in</Link>
          </Button>
        </>
      );
      break;
    case "open":
      body = (
        <>
          If you say yes, they&apos;ll see the lists you show followers on your profile. You can
          remove them anytime.
        </>
      );
      actions = (
        <>
          <Button disabled={busy} onClick={() => answer(acceptAction, "accepted")}>
            Let {name} follow me
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => answer(declineAction, "declined")}>
            No thanks
          </Button>
        </>
      );
      break;
    case "accepted":
      title = `${name} follows you now`;
      body = (
        <>
          They&apos;ll see your birthday and the lists you show on your profile.
        </>
      );
      actions = (
        <>
          {inviter && (
            <FollowBackButton
              publicId={inviter.public_id}
              name={name}
              status={followingInviter}
              requestAction={followAction}
              photoAskSpot="follow-invite"
            />
          )}
          <Button variant="outline" asChild>
            <Link href="/dashboard/account#profile-registries">Choose lists</Link>
          </Button>
          {inviter && (
            <Button variant="outline" asChild>
              <Link href={profilePath(inviter)}>See {name}&apos;s profile</Link>
            </Button>
          )}
        </>
      );
      break;
    case "declined":
      title = "Invite declined";
      body = <>We won&apos;t tell {name}.</>;
      actions = (
        <Button variant="outline" asChild>
          <Link href="/dashboard">Go to your dashboard</Link>
        </Button>
      );
      break;
    case "own":
      title = "This is your invite";
      body = <>Send the link to the person you invited.</>;
      break;
    case "answered":
      title = "This invite has been answered";
      body = <>Each invite link works once.</>;
      break;
    case "expired":
      title = "This invite has expired";
      body = <>Invites last 30 days. Ask {name} to send a new one.</>;
      break;
    case "invalid":
      title = "This invite link doesn't work";
      body = <>Check that you copied the whole link.</>;
      break;
  }

  // A link that leads nowhere any more has nobody to show.
  if (view === "invalid" || view === "expired" || view === "answered") {
    return <DeadLink title={title}>{body}</DeadLink>;
  }

  return (
    <InviteCard
      cover={<PersonCover header={inviterHeader} />}
      inviter={{ name, photoUrl: inviterPhotoUrl }}
      inviterHeader={inviterHeader}
      title={title}
      logoHref={logoHref}
    >
      {body && <p className="text-secondary">{body}</p>}
      {actions && <div className="flex flex-wrap justify-center gap-3">{actions}</div>}
      <PhotoAskLine spot="follow-invite" />
      {error && <p className="text-sm text-error-primary">{error}</p>}
    </InviteCard>
  );
}
