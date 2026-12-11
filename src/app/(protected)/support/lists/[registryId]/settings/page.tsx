import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RegistrySettingsView } from "@/components/registry-settings-view";
import { SupportSubpage } from "@/components/support/support-subpage";
import { loadListSettingsForSupport, recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "List settings" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportListSettingsPage({ params }: { params: Promise<{ registryId: string }> }) {
  const support = await requireSupport();
  const { registryId } = await params;
  if (!UUID.test(registryId)) notFound();

  // The list's Settings page as its owner sees it, with the data the
  // managers' page loads in the browser.
  const data = await loadListSettingsForSupport(registryId);
  if (!data) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "list", accountId: data.registry.owner_id, registryId });

  return (
    <SupportSubpage back={{ href: `/support/lists/${registryId}`, label: data.registry.title }}>
      <RegistrySettingsView registryId={registryId} initial={data} readOnly />
    </SupportSubpage>
  );
}
