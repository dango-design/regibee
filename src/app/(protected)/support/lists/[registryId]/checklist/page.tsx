import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChecklistManager } from "@/components/checklist-manager";
import { SupportSubpage } from "@/components/support/support-subpage";
import { loadChecklistPageForSupport } from "@/lib/checklist-page";
import { recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Checklist" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportChecklistPage({ params }: { params: Promise<{ registryId: string }> }) {
  const support = await requireSupport();
  const { registryId } = await params;
  if (!UUID.test(registryId)) notFound();

  // The checklist as its managers see it (src/lib/checklist-page.ts). Only
  // baby registries have one.
  const loaded = await loadChecklistPageForSupport(registryId);
  if (!loaded) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "list", accountId: loaded.ownerId, registryId });

  return (
    <SupportSubpage back={{ href: `/support/lists/${registryId}`, label: loaded.page.registry.title }}>
      <ChecklistManager data={loaded.page} readOnly />
    </SupportSubpage>
  );
}
