import { cache } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { DeadLink, InviteCard, ListCover } from "@/components/invite-card";
import { Button } from "@/components/ui/button";
import { getInviter } from "@/lib/inviters-server";
import { listLook } from "@/lib/list-look";
import { listCardUrl } from "@/lib/share-links-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";
import { AcceptInviteButton } from "./accept-invite-button";

// Where an invitation to help manage a list leads, by email or a shared link.
// Read with the service-role client, filtered by the token in the link.

const getInvite = cache(async (token: string) => {
  const { data } = await supabaseAdmin
    .from("registry_invites")
    .select("id, registry_id, invited_by, email, max_uses, use_count, expires_at")
    .eq("token", token)
    .maybeSingle();
  return data;
});

const getRegistry = cache(async (id: string) => {
  // `header` and `design` take only the list's look out of the settings,
  // which also hold the owner's address.
  const { data } = await supabaseAdmin
    .from("registries")
    .select("id, slug, title, parent_names, registry_type, event_type, photo_url, is_private, header:settings->header, design:settings->design")
    .eq("id", id)
    .maybeSingle();
  return data as {
    id: string;
    slug: string;
    title: string;
    parent_names: string | null;
    registry_type: string | null;
    event_type: string | null;
    photo_url: string | null;
    is_private: boolean | null;
    header: unknown;
    design: unknown;
  } | null;
});

type Invite = NonNullable<Awaited<ReturnType<typeof getInvite>>>;

function isExpired(invite: Invite) {
  return new Date(invite.expires_at) < new Date();
}

function isUsedUp(invite: Invite) {
  return invite.max_uses !== null && invite.use_count >= invite.max_uses;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const base: Metadata = { title: "Help manage a list", robots: { index: false, follow: false } };
  const invite = await getInvite(token);
  const registry = invite && !isExpired(invite) && !isUsedUp(invite) ? await getRegistry(invite.registry_id) : null;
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

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInvite(token);

  if (!invite) {
    return <DeadLink title="This invite doesn't work">The link may be wrong, or the invite was taken back.</DeadLink>;
  }

  // Guests who reserved a gift have an anonymous session. That isn't an
  // account, so they count as signed out here and get the sign-in links.
  const [user, registry, inviter] = await Promise.all([
    getViewer(),
    getRegistry(invite.registry_id),
    getInviter(invite.invited_by),
  ]);

  const registryTitle = registry?.title || "a registry";
  const ownerName = registry?.parent_names || inviter?.name || "Someone";
  const card = {
    cover: registry ? (
      <ListCover title={registry.title} look={listLook({ ...registry, settings: { header: registry.header, design: registry.design } })} />
    ) : null,
    inviter: { name: inviter?.name ?? ownerName, photoUrl: inviter?.photoUrl },
    inviterHeader: inviter?.header,
    logoHref: user ? "/dashboard" : "/",
  };

  // Someone who already manages the registry doesn't need the invite. The
  // dashboard accepts emailed invites for the signed-in address, which uses
  // up a one-use invite before the person clicks the link in the email. So
  // check this before the expiry and use count.
  const { data: membership } = user
    ? await supabaseAdmin
        .from("registry_managers")
        .select("role")
        .eq("registry_id", invite.registry_id)
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };

  if (membership) {
    return (
      <InviteCard
        {...card}
        inviter={null}
        title={membership.role === "owner" ? "This is your list" : "You already help manage this"}
      >
        <p className="text-secondary">
          {membership.role === "owner" ? (
            <>
              <strong>{registryTitle}</strong> is yours, so there&apos;s nothing to accept.
            </>
          ) : (
            <>
              You already help manage <strong>{registryTitle}</strong>, so there&apos;s nothing to accept.
            </>
          )}
        </p>
        <Button asChild>
          <Link href={`/dashboard/registry/${invite.registry_id}`}>Open the list</Link>
        </Button>
      </InviteCard>
    );
  }

  if (isExpired(invite)) {
    return <DeadLink title="This invite has expired">Ask {ownerName} to send a new one.</DeadLink>;
  }

  if (isUsedUp(invite)) {
    return <DeadLink title="This invite was already used">Ask {ownerName} to send a new one.</DeadLink>;
  }

  const redirect = encodeURIComponent(`/invite/${token}`);
  return (
    <InviteCard {...card} title="You're invited!">
      <p className="text-secondary">
        <strong>{ownerName}</strong> invited you to help manage <strong>{registryTitle}</strong>.
      </p>
      {user ? (
        <AcceptInviteButton token={token} />
      ) : (
        <>
          <p className="text-sm text-tertiary">Sign in or create an account to accept.</p>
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
