import { cache } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { DeadLink, EVENT_COVER_COLUMNS, EventCover, InviteCard } from "@/components/invite-card";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { formatEventDate, type EventDetails, type EventType } from "@/lib/events";
import { getInviter } from "@/lib/inviters-server";
import { occasionFor } from "@/lib/occasions";
import { eventCardUrl } from "@/lib/share-links-server";
import { getSessionUser } from "@/lib/viewer";
import { MakeListButton } from "./make-list-button";

const getListRequest = cache(async (token: string) => {
  const { data: request } = await supabaseAdmin
    .from("event_list_requests")
    .select("event_id, requested_by, name, registry_id, fulfilled_at")
    .eq("token", token)
    .maybeSingle();
  if (!request) return null;
  const { data: event } = await supabaseAdmin
    .from("events")
    .select(`${EVENT_COVER_COLUMNS}, slug`)
    .eq("id", request.event_id)
    .maybeSingle();
  return event ? { request, event: event as unknown as EventDetails } : null;
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Make your list", robots: { index: false, follow: false } };
  const found = await getListRequest(token);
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
 * make a gift list (see startPlan and acceptListRequest).
 */
export default async function ListRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [found, user] = await Promise.all([getListRequest(token), getSessionUser()]);
  const signedIn = Boolean(user && !user.is_anonymous);

  if (!found) {
    return (
      <DeadLink title="This link doesn't work anymore">
        The event may have been deleted. Ask the host to send it again.
      </DeadLink>
    );
  }

  const { request, event } = found;
  const host = await getInviter(request.requested_by);
  const hostName = host?.name || "Your host";
  const noun = occasionFor(event.event_type as EventType).list.noun;
  const back = encodeURIComponent(`/list-request/${token}`);

  return (
    <InviteCard
      cover={<EventCover event={event} />}
      inviter={{ name: hostName, photoUrl: host?.photoUrl }}
      inviterHeader={host?.header}
      title={`Make your ${noun}`}
      logoHref={signedIn ? "/dashboard" : "/"}
    >
      <p className="text-secondary">
        <strong>{hostName}</strong> is planning <strong>{event.title}</strong>
        {event.event_date ? ` on ${formatEventDate(event.event_date)}` : ""} and asked you to make a {noun}.
      </p>
      {request.fulfilled_at ? (
        <>
          <p className="text-sm text-tertiary">A list was already made from this link, and it&apos;s on the invitation.</p>
          <Button asChild>
            <Link href={`/e/${event.slug}`}>See the invitation</Link>
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-tertiary">
            It goes on the invitation when you make it. {hostName} can&apos;t change it.
          </p>
          {signedIn ? (
            <MakeListButton token={token} label={`Make my ${noun}`} />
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
        </>
      )}
    </InviteCard>
  );
}
