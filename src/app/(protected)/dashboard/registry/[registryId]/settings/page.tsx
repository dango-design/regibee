import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LinkCodeInAddress } from "@/components/link-code-in-address";
import { RegistrySettingsView } from "@/components/registry-settings-view";
import { openGuestPage } from "@/lib/open-guest-page";
import { managedListTitle } from "@/lib/page-titles-server";
import { loadRegistrySettingsPage } from "@/lib/registry-settings-page";
import { getSessionUser } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  const name = await managedListTitle((await params).registryId);
  return { title: name ? `${name} settings` : "List settings" };
}

// The support team's page for a list's settings shows the same view, read only.
export default async function RegistrySettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ registryId: string }>;
  searchParams: Promise<{ link?: string }>;
}) {
  const [{ registryId }, { link }] = await Promise.all([params, searchParams]);
  if (!(await getSessionUser())) redirect("/login");

  const data = await loadRegistrySettingsPage(registryId);
  if (!data) return openGuestPage(registryId, link);

  return (
    <>
      <LinkCodeInAddress slug={data.registry.slug} />
      <RegistrySettingsView registryId={registryId} data={data} />
    </>
  );
}
