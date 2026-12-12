import { cache } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { DeadLink, EVENT_COVER_COLUMNS, EventCover, InviteCard } from "@/components/invite-card";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { formatEventDate, type EventDetails } from "@/lib/events";
import { getInviter } from "@/lib/inviters-server";
import { eventCardUrl } from "@/lib/share-links-server";
import { getSessionUser } from "@/lib/viewer";
import { readCoHostRole } from "@/lib/event-host-roles";
import { AcceptHostInviteButton } from "./accept-host-invite-button";

/** The invitation and its event, while it can still be accepted. */
const getHostInvite = cache(async (token: string) => {
  const { data: invite } = await supabaseAdmin
    .from("event_host_invites")
    .select("event_id, invited_by, expires_at, role")
    .eq("token", token)
    .maybeSingle();
  if (!invite || Date.parse(invite.expires_at) < Date.now()) return null;
  const { data: event } = await supabaseAdmin
    .from("events")
    .select(EVENT_COVER_COLUMNS)
    .eq("id", invite.event_id)
    .maybeSingle();
  return event ? { invite, event: event as unknown as EventDetails } : null;
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Co-host an event", robots: { index: false, follow: false } };
  const found = await getHostInvite(token);
  if (!found) return base;
  const title = `Co-host ${found.event.title}`;
  return {
    ...base,
    title,
    openGraph: { title, images: [{ url: found.event.image_url || eventCardUrl(found.event) }] },
  };
}

/** Where someone lands from a co-host invitation, by email or a shared link. */
export default async function HostInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [found, user] = await Promise.all([getHostInvite(token), getSessionUser()]);
  const signedIn = Boolean(user && !user.is_anonymous);

  if (!found) {
    return <DeadLink title="This invitation has expired">Ask the host for a new one.</DeadLink>;
  }

  const { invite, event } = found;
  const inviter = await getInviter(invite.invited_by);
  const inviterName = inviter?.name || "Someone";
  const back = encodeURIComponent(`/host-invite/${token}`);

  return (
    <InviteCard
      cover={<EventCover event={event} />}
      inviter={{ name: inviterName, photoUrl: inviter?.photoUrl }}
      inviterHeader={inviter?.header}
      title={`Co-host ${event.title}`}
      logoHref={signedIn ? "/dashboard" : "/"}
    >
      <p className="text-secondary">
        <strong>{inviterName}</strong> asked you to co-host <strong>{event.title}</strong>
        {event.event_date ? ` on ${formatEventDate(event.event_date)}` : ""}.
      </p>
      {readCoHostRole(invite.role) === "view" && (
        <p className="text-sm text-tertiary">You&apos;ll see the guest list and RSVPs, but won&apos;t be able to change the event.</p>
      )}
      {signedIn ? (
        <AcceptHostInviteButton token={token} />
      ) : (
        <>
          <p className="text-sm text-tertiary">Sign in or make a free account to accept.</p>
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
