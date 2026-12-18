import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { DeadLink, EventCover, InviteCard, InviteText } from "@/components/invite-card";
import { findHostInvite, loadHostInvite } from "@/lib/invite-pages";
import { HOST_SIGN_IN_NOTE, hostInviteRoleNote, hostInviteWords } from "@/lib/invite-words";
import { listHeader } from "@/lib/list-headers";
import { eventCardUrl } from "@/lib/share-links-server";
import { AcceptHostInviteButton } from "./accept-host-invite-button";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Co-host an event", robots: { index: false, follow: false } };
  const found = await findHostInvite(token);
  if (!found) return base;
  const title = `Co-host ${found.event.title}`;
  return {
    ...base,
    title,
    openGraph: { title, images: [{ url: found.event.image_url || eventCardUrl(found.event) }] },
  };
}

// Where someone lands from a co-host invitation, by email or a shared link.
// The phone app's screen loads the same (loadHostInvite).
export default async function HostInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await loadHostInvite(token);
  const words = hostInviteWords(page);

  if (page.status === "expired") {
    return (
      <DeadLink title={words.title}>
        <InviteText parts={words.body} />
      </DeadLink>
    );
  }

  const roleNote = hostInviteRoleNote(page);
  const back = encodeURIComponent(`/host-invite/${token}`);
  return (
    <InviteCard
      cover={<EventCover event={page.event} />}
      inviter={page.inviter}
      inviterHeader={listHeader(page.inviter.header)}
      title={words.title}
      logoHref={page.signedIn ? "/dashboard" : "/"}
    >
      <p className="text-secondary">
        <InviteText parts={words.body} />
      </p>
      {roleNote && <p className="text-sm text-tertiary">{roleNote}</p>}
      {page.signedIn ? (
        <AcceptHostInviteButton token={token} />
      ) : (
        <>
          <p className="text-sm text-tertiary">{HOST_SIGN_IN_NOTE}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href={`/login?redirect=${back}`}>Sign in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/signup?redirect=${back}`}>Create account</Link>
            </Button>
          </div>
        </>
      )}
    </InviteCard>
  );
}
