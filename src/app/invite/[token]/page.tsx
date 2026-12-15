import Link from "next/link";
import type { Metadata } from "next";
import { DeadLink, InviteCard, InviteText, ListCover } from "@/components/invite-card";
import { Button } from "@/components/ui/button";
import { findInvitedList, findManagerInvite, inviteExpired, inviteUsedUp, loadManagerInvite } from "@/lib/invite-pages";
import { managerInviteWords } from "@/lib/invite-words";
import { listHeader } from "@/lib/list-headers";
import { listCardUrl } from "@/lib/share-links-server";
import { AcceptInviteButton } from "./accept-invite-button";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Help manage a list", robots: { index: false, follow: false } };
  const invite = await findManagerInvite(token);
  const registry = invite && !inviteExpired(invite) && !inviteUsedUp(invite) ? await findInvitedList(invite.registry_id) : null;
  if (!registry) return base;
  const title = `Help manage ${registry.title}`;
  return {
    ...base,
    title,
    openGraph: {
      title,
      // A private list's picture opens for nobody (src/app/api/list-card).
      images: [
        {
          url: registry.is_private
            ? "/opengraph-image"
            : listCardUrl({ ...registry, settings: { header: registry.header, design: registry.design } }),
        },
      ],
    },
  };
}

// Where an invitation to help manage a list leads, by email or a shared link.
// The phone app's screen loads the same (loadManagerInvite).
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const page = await loadManagerInvite(token);
  const words = managerInviteWords(page);

  if (page.status === "invalid" || page.status === "expired" || page.status === "used") {
    return (
      <DeadLink title={words.title}>
        <InviteText parts={words.body} />
      </DeadLink>
    );
  }
  const cover = page.look ? <ListCover title={page.listTitle} look={page.look} /> : null;

  if (page.status !== "open") {
    return (
      <InviteCard cover={cover} logoHref="/dashboard" title={words.title}>
        <p className="text-secondary">
          <InviteText parts={words.body} />
        </p>
        <Button asChild>
          <Link href={`/dashboard/registry/${page.registryId}`}>Open the list</Link>
        </Button>
      </InviteCard>
    );
  }

  const redirect = encodeURIComponent(`/invite/${token}`);
  return (
    <InviteCard
      cover={cover}
      inviter={page.inviter}
      inviterHeader={listHeader(page.inviter.header)}
      logoHref={page.signedIn ? "/dashboard" : "/"}
      title={words.title}
    >
      <p className="text-secondary">
        <InviteText parts={words.body} />
      </p>
      {page.signedIn ? (
        <AcceptInviteButton token={token} />
      ) : (
        <>
          <p className="text-sm text-tertiary">{words.note}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href={`/login?redirect=${redirect}`}>Sign in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/signup?redirect=${redirect}`}>Create account</Link>
            </Button>
          </div>
        </>
      )}
    </InviteCard>
  );
}
