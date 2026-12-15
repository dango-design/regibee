import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { DeadLink, EventCover, InviteCard, InviteText } from "@/components/invite-card";
import { findListRequest, loadListRequest } from "@/lib/invite-pages";
import { listRequestWords } from "@/lib/invite-words";
import { listHeader } from "@/lib/list-headers";
import { eventCardUrl } from "@/lib/share-links-server";
import { MakeListButton } from "./make-list-button";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Make your list", robots: { index: false, follow: false } };
  const found = await findListRequest(token);
  if (!found) return base;
  return {
    ...base,
    openGraph: {
      title: `Make your list for ${found.event.title}`,
      images: [{ url: found.event.image_url || eventCardUrl(found.event) }],
    },
  };
}

/**
 * Where the person an event is for lands from the host's emailed request to
 * make a gift list (see startPlan and acceptListRequest). The phone app's
 * screen loads the same (loadListRequest).
 */
export default async function ListRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await loadListRequest(token);
  const words = listRequestWords(page);

  if (page.status === "gone") {
    return (
      <DeadLink title={words.title}>
        <InviteText parts={words.body} />
      </DeadLink>
    );
  }

  const back = encodeURIComponent(`/list-request/${token}`);
  return (
    <InviteCard
      cover={<EventCover event={page.event} />}
      inviter={page.host}
      inviterHeader={listHeader(page.host.header)}
      title={words.title}
      logoHref={page.signedIn ? "/dashboard" : "/"}
    >
      <p className="text-secondary">
        <InviteText parts={words.body} />
      </p>
      <p className="text-sm text-tertiary">{words.note}</p>
      {page.status === "done" ? (
        <Button asChild>
          <Link href={`/e/${page.eventSlug}`}>See the invitation</Link>
        </Button>
      ) : page.signedIn ? (
        <MakeListButton token={token} label={`Make my ${page.noun}`} />
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href={`/signup?redirect=${back}`}>Create account</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/login?redirect=${back}`}>Sign in</Link>
          </Button>
        </div>
      )}
    </InviteCard>
  );
}
