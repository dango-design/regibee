import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportGroupView } from "@/components/support/support-group";
import { loadGroupPageForSupport } from "@/lib/events-page";
import { loadEventFactsForSupport, recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Group" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportGroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const support = await requireSupport();
  const { groupId } = await params;
  if (!UUID.test(groupId)) notFound();

  // The group's page as its owner sees it, from the loader their page uses
  // (src/lib/events-page.ts).
  const loaded = await loadGroupPageForSupport(groupId);
  if (!loaded) notFound();
  const owner = await loadEventFactsForSupport(loaded.ownerId);
  if (!owner) notFound();

  // Recorded before anything is shown, as a look at the owner's account. If
  // it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "account", accountId: loaded.ownerId });

  return <SupportGroupView page={loaded.page} owner={owner} />;
}
