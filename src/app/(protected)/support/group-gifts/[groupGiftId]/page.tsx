import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportGroupGiftView } from "@/components/support/support-group-gift";
import { groupGiftUrl } from "@/lib/group-gifts";
import { loadEventFactsForSupport, loadGroupGiftForSupport, recordSupportView, requireSupport } from "@/lib/support";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const metadata: Metadata = { title: "Group gift" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportGroupGiftPage({ params }: { params: Promise<{ groupGiftId: string }> }) {
  const support = await requireSupport();
  const { groupGiftId } = await params;
  if (!UUID.test(groupGiftId)) notFound();

  // The group gift as its organizer sees it (src/lib/group-gifts-server.ts).
  const found = await loadGroupGiftForSupport(groupGiftId);
  if (!found) notFound();
  const { view, viewer, loaded } = found;
  const [organizer, { data: listOwner }] = await Promise.all([
    loadEventFactsForSupport(loaded.gift.organizer_id),
    supabaseAdmin.from("profiles").select("full_name").eq("id", loaded.registry.owner_id).maybeSingle(),
  ]);
  if (!organizer) notFound();

  // Recorded before anything is shown, as a look at the list it's on, under
  // the organizer's account. If it can't be saved, the page fails.
  await recordSupportView({
    supportUserId: support.id,
    what: "list",
    accountId: loaded.gift.organizer_id,
    registryId: loaded.registry.id,
  });

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return (
    <SupportGroupGiftView
      view={view}
      viewer={viewer}
      shareUrl={groupGiftUrl(siteUrl, loaded.gift.token)}
      organizer={organizer}
      list={{
        id: loaded.registry.id,
        title: loaded.registry.title,
        ownerId: loaded.registry.owner_id,
        ownerName: (listOwner?.full_name as string | null) ?? null,
      }}
      eventId={loaded.gift.event_id}
    />
  );
}
